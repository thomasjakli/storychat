import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
import { createApplication } from '../server.ts';
test('thought routes authenticate, deduplicate, cancel stale output and retain global busy slot', async (t) => {
  const store = new Store(':memory:');
  const c = store.createCharacter({
      name: 'Original keeper',
      definition: 'Reserved.',
      opening: 'Welcome.',
    }),
    p = store.createPersona({ name: 'Visitor', definition: 'Adult traveler.' });
  const story = store.createStory({ characterId: c.id, personaId: p.id, title: 'Original garden' });
  let complete,
    calls = 0;
  const app = createApplication({
    store,
    password: 'synthetic-password',
    provider: {
      name: 'fake',
      generate: async () => assert.fail('ordinary inference'),
      generateThought: async (context) => {
        calls++;
        return await new Promise((r) => {
          complete = () =>
            r({ text: 'I wonder about this visitor.', sources: context.sourceIds.slice(-1) });
        });
      },
    },
  });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  const req = async (path, method = 'GET', body) => {
    const r = await fetch(origin + path, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    return { status: r.status, data: await r.json() };
  };
  const route = `/api/stories/${story.id}/thoughts`;
  assert.equal((await req(route, 'POST', { requestId: 'one' })).status, 401);
  await req('/api/login', 'POST', { password: 'synthetic-password' });
  assert.equal((await req(route, 'POST', { requestId: 'one' })).status, 202);
  assert.equal((await req(route, 'POST', { requestId: 'one' })).status, 202);
  assert.equal(calls, 1);
  const polled = (await req(`/api/stories/${story.id}`)).data;
  assert.equal(polled.thoughtRequests[0].context, undefined);
  assert.equal((await req(route + '/cancel', 'POST', { requestId: 'one' })).status, 200);
  assert.equal((await req(route, 'POST', { requestId: 'two' })).status, 409);
  complete();
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 5));
    if (!store.getStory(story.id).messages.some((m) => m.kind === 'thought')) break;
  }
  assert.equal(store.getStory(story.id).messages.filter((m) => m.kind === 'thought').length, 0);
  assert.equal(store.getStory(story.id).thoughtRequests[0].status, 'cancelled');
});

test('successful thought is story-local, replace/delete routes preserve ordinary state and no retry on failure', async (t) => {
  const store = new Store(':memory:');
  const c = store.createCharacter({
      name: 'Guide',
      definition: 'An original guide.',
      opening: 'Welcome.',
    }),
    p = store.createPersona({ name: 'Traveler', definition: 'An adult traveler.' });
  const a = store.createStory({ characterId: c.id, personaId: p.id, title: 'One' }),
    b = store.createStory({ characterId: c.id, personaId: p.id, title: 'Two' });
  let calls = 0,
    broken = false;
  const app = createApplication({
    store,
    password: 'synthetic-password',
    provider: {
      name: 'fake',
      generateThought: async (context) => {
        calls++;
        if (broken) throw Error('synthetic failure');
        return { text: 'I am curious.', sources: context.sourceIds.slice(-1) };
      },
    },
  });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  const req = async (path, method = 'GET', body) => {
    const r = await fetch(origin + path, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
    return { status: r.status, data: await r.json() };
  };
  await req('/api/login', 'POST', { password: 'synthetic-password' });
  const route = `/api/stories/${a.id}/thoughts`;
  const settle = async (id) => {
    for (let i = 0; i < 40; i++) {
      const s = store.getStory(a.id);
      if (s.thoughtRequests.find((r) => r.requestId === id)?.status !== 'pending') return s;
      await new Promise((r) => setTimeout(r, 5));
    }
    assert.fail('request did not settle');
  };
  assert.equal((await req(route, 'POST', { requestId: 'success' })).status, 202);
  let s = await settle('success');
  const message = s.messages.find((m) => m.kind === 'thought');
  assert.ok(message);
  for (const key of ['memories', 'relationship', 'threads', 'scene', 'summary'])
    assert.deepEqual(s[key], a[key]);
  assert.deepEqual(store.getStory(b.id), b);
  assert.equal((await req(`/api/stories/${b.id}/thoughts/${message.id}`, 'DELETE')).status, 404);
  assert.equal((await req(route + '/' + message.id, 'DELETE')).status, 200);
  assert.ok(!store.getStory(a.id).messages.some((m) => m.id === message.id && !m.superseded));
  broken = true;
  assert.equal((await req(route, 'POST', { requestId: 'failed' })).status, 202);
  s = await settle('failed');
  assert.equal(s.thoughtRequests.find((r) => r.requestId === 'failed').status, 'failed');
  assert.equal(calls, 2);
  assert.equal((await req(route, 'POST', { requestId: 'failed' })).status, 202);
  assert.equal(calls, 2);
});
