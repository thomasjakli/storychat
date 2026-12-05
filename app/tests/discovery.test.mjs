import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication } from '../server.ts';
import { Store } from '../store.ts';
import { exportData, importData } from '../transfer.ts';
import { starters } from '../discovery.ts';
import { randomUUID } from 'node:crypto';

test('starter editions preserve independent edits and share shelf disposition', (t) => {
  const store = new Store(':memory:');
  const restored = new Store(':memory:');
  t.after(() => {
    store.close();
    restored.close();
  });
  const english = store.discoveryShelf().items[0];
  const german = store.discoveryShelf('de').items[0];
  assert.equal(german.title, 'Die Glocke bei Ebbe');
  const { id, version: _version, ...editable } = store.discoveryPackage(german.id);
  store.editDiscoveryPackage(id, { ...editable, opening: 'Ein privater Entwurf.' });
  store.setDiscoveryDisposition(id, 'keep');
  assert.equal(store.discoveryShelf().items[0].kept, true);
  assert.equal(store.discoveryShelf().items[0].id, english.id);
  restored.restoreDiscovery(store.exportDiscovery());
  const start = (id) => restored.startDiscoveryStory(id, { personaId: '', personaName: 'Ari' });
  const de = start(id);
  const en = start(english.id);
  assert.equal(de.messages[1].text, 'Ein privater Entwurf.');
  assert.match(en.messages[1].text, /Mara holds her lantern/);
  restored.setDiscoveryDisposition(english.id, 'dismiss');
  assert.ok(!restored.discoveryShelf('de').items.some((item) => item.id === id));
  assert.equal(restored.getStory(de.id).messages[1].text, 'Ein privater Entwurf.');
});

test('private built-in starters reveal on demand and open independent stories without inference', async (t) => {
  const store = new Store(':memory:');
  const provider = {
    name: 'unavailable fixture',
    unavailable: { code: 'sign_in_required' },
    generate: () => assert.fail('Starter flow invoked inference'),
  };
  const password = 'synthetic-owner-password';
  const app = createApplication({ store, provider, password });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  t.after(() => app.close());
  const request = (path, method = 'GET', value, headers = {}) =>
    fetch(origin + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(value),
    });
  assert.equal((await request('/api/discovery')).status, 401);
  const login = await request('/api/login', 'POST', { password });
  const headers = { cookie: login.headers.get('set-cookie').split(';')[0] };
  assert.equal(
    (
      await request('/api/discovery', 'GET', undefined, {
        ...headers,
        origin: 'https://other.invalid',
      })
    ).status,
    403,
  );
  const { items: summaries, available } = await (
    await request('/api/discovery', 'GET', undefined, headers)
  ).json();
  assert.equal(available, false);
  assert.equal(summaries.length, 3);
  assert.ok(
    summaries.every((item) =>
      ['background', 'opening', 'definition', 'beliefs', 'directions'].every(
        (field) => !(field in item),
      ),
    ),
  );
  const path = '/api/discovery/' + summaries[0].id;
  const { id, version, ...fields } = await (await request(path, 'GET', undefined, headers)).json();
  assert.equal(version, 1);
  assert.ok(id);
  const persona = store.createPersona({ name: 'Ari', definition: 'Keeps a notebook.' });
  const start = () =>
    request(path + '/start', 'POST', { personaId: persona.id, personaName: '' }, headers);
  const firstResponse = await start();
  assert.equal(firstResponse.status, 201);
  const first = await firstResponse.json();
  assert.equal((await request(path, 'PUT', { ...fields, memories: [] }, headers)).status, 400);
  assert.equal(
    (await request(path, 'PUT', { ...fields, background: 'A revised private premise.' }, headers))
      .status,
    200,
  );
  const second = await (await start()).json();
  assert.notEqual(first.id, second.id);
  assert.deepEqual(
    first.messages.map((m) => m.kind),
    ['intro', 'opening'],
  );
  assert.deepEqual(first.memories, []);
  const context = store.buildContext(store.load(first.id));
  assert.equal(context.character.definition, fields.definition);
  assert.ok(context.lore.some((entry) => entry.text === fields.beliefs));
  assert.ok(context.lore.some((entry) => entry.text === fields.directions));
  assert.ok(context.lore.every((entry) => !context.sourceIds.includes(entry.id)));
  assert.deepEqual(second.relationship, []);
  assert.notEqual(first.lore[1].text, second.lore[1].text);
  assert.deepEqual(store.getStory(first.id).lore, first.lore);
  assert.equal(store.library().characters.length, 0);
  assert.deepEqual(store.definition(persona.id, 'persona'), persona);
  const restored = new Store(':memory:');
  t.after(() => restored.close());
  importData(restored, exportData(store));
  assert.deepEqual(restored.getStory(second.id).lore, second.lore);
});

test('one scripted batch per identity, atomic replacement, kept items and recovery', async (t) => {
  const store = new Store(':memory:');
  const password = 'synthetic-owner-password';
  let resolveBatch;
  let rejectBatch;
  let resolveTurn;
  const calls = [];
  const app = createApplication({
    store,
    password,
    provider: {
      name: 'scripted',
      generate: () => new Promise((resolve) => (resolveTurn = resolve)),
      generateDiscovery(input) {
        calls.push(input);
        return new Promise((resolve, reject) => {
          resolveBatch = resolve;
          rejectBatch = reject;
        });
      },
    },
  });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    resolveBatch?.({ packages: [] });
    resolveTurn?.({
      reply: 'We pause.',
      memories: [],
      threads: [],
      relationship: [],
      thoughts: [],
      scene: null,
    });
    return app.close();
  });
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  async function send(path, method = 'GET', body) {
    const response = await fetch(origin + path, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (response.headers.get('set-cookie'))
      cookie = response.headers.get('set-cookie').split(';')[0];
    return { status: response.status, data: await response.json() };
  }
  await send('/api/login', 'POST', { password });
  const shelf = async () => (await send('/api/discovery')).data;
  const fixture = (label) => ({
    packages: starters.map(({ id: _id, version: _version, ...item }, i) => ({
      ...item,
      title: `Synthetic ${label} title ${i}`,
      premise: `Synthetic ${label} premise ${i}`,
    })),
  });
  const first = '/api/discovery/batches/' + randomUUID();
  const second = '/api/discovery/batches/' + randomUUID();
  const post = (path) => send(path, 'POST', { language: 'de' });
  assert.equal((await post(first)).status, 202);
  assert.equal((await post(first)).status, 200);
  assert.equal((await post(second)).status, 409);
  const story = store.startDiscoveryStory(starters[0].id, { personaId: '', personaName: 'Ari' });
  const turn = () =>
    send('/api/stories/' + story.id + '/turns', 'POST', {
      requestId: 'concurrent-story-turn',
      text: 'I check the rope.',
    });
  assert.equal((await turn()).status, 409);
  assert.deepEqual(Object.keys(calls[0]).sort(), ['language', 'premises']);
  assert.equal(calls[0].language, 'de');
  assert.equal(calls.length, 1);
  assert.equal((await shelf()).items.length, 3);
  resolveBatch(fixture('first'));
  const successful = await shelf();
  assert.equal(successful.request.status, 'complete');
  assert.equal(successful.items.length, 6);
  const [kept, dismissed] = successful.items;
  for (const [item, action] of [
    [kept, 'keep'],
    [dismissed, 'dismiss'],
  ])
    assert.equal(
      (await send('/api/discovery/' + item.id + '/disposition', 'PUT', { action })).status,
      200,
    );
  assert.equal((await post(second)).status, 202);
  resolveBatch({ packages: fixture('partial').packages.slice(0, 2) });
  const failed = await shelf();
  assert.equal(failed.request.status, 'failed');
  assert.equal(failed.items.length, 5);
  assert.equal((await post(second)).data.request.status, 'failed');
  const timedOut = '/api/discovery/batches/' + randomUUID();
  assert.equal((await post(timedOut)).status, 202);
  rejectBatch(Object.assign(new Error('Synthetic timeout'), { code: 'discovery_timeout' }));
  const afterTimeout = await shelf();
  assert.equal(afterTimeout.request.error, 'discovery_timeout');
  assert.deepEqual(afterTimeout.items, failed.items);
  assert.equal((await post(timedOut)).data.request.status, 'failed');
  const third = '/api/discovery/batches/' + randomUUID();
  assert.equal((await post(third)).status, 202);
  resolveBatch(fixture('replacement'));
  const replaced = await shelf();
  assert.equal(replaced.items.length, 7);
  assert.ok(replaced.items.some((item) => item.id === kept.id && item.kept));
  assert.ok(!replaced.items.some((item) => item.id === dismissed.id));
  assert.equal((await turn()).status, 202);
  assert.equal((await post('/api/discovery/batches/' + randomUUID())).status, 409);
  resolveTurn({
    reply: 'We pause.',
    memories: [],
    threads: [],
    relationship: [],
    thoughts: [],
    scene: null,
  });
  const postIdea = (path, idea) => send(path, 'POST', { language: 'de', idea });
  const ideaPath = '/api/discovery/batches/' + randomUUID();
  assert.equal((await postIdea(ideaPath, '  ')).status, 400);
  assert.equal((await postIdea(ideaPath, 'x'.repeat(601))).status, 400);
  assert.equal((await postIdea(ideaPath, '  Eine stille Uhrmacherin  ')).status, 202);
  assert.deepEqual(calls.at(-1), { language: 'de', idea: 'Eine stille Uhrmacherin' });
  assert.equal((await postIdea(ideaPath, 'Eine stille Uhrmacherin')).status, 200);
  const [ideaPackage] = fixture('idea').packages;
  resolveBatch({ packages: [ideaPackage] });
  const withIdea = await shelf();
  const [ideaItem, ...olderItems] = withIdea.items;
  assert.equal(ideaItem.title, ideaPackage.title);
  assert.equal(Object.hasOwn(ideaItem, 'definition'), false);
  assert.deepEqual(olderItems, replaced.items);

  const badIdea = '/api/discovery/batches/' + randomUUID();
  assert.equal((await postIdea(badIdea, 'Noch eine Uhrmacherin')).status, 202);
  resolveBatch(fixture('wrong idea count'));
  assert.deepEqual((await shelf()).items, withIdea.items);
  assert.equal((await shelf()).request.status, 'failed');

  assert.equal(
    (await send('/api/discovery/' + ideaItem.id + '/disposition', 'PUT', { action: 'keep' }))
      .status,
    200,
  );
  const nextIdea = '/api/discovery/batches/' + randomUUID();
  assert.equal((await postIdea(nextIdea, 'Noch eine Uhrmacherin')).status, 202);
  resolveBatch({ packages: fixture('next idea').packages.slice(0, 1) });
  const [newestIdea] = (await shelf()).items;
  assert.notEqual(newestIdea.id, ideaItem.id);
  const newSurprise = '/api/discovery/batches/' + randomUUID();
  assert.equal((await post(newSurprise)).status, 202);
  assert.ok(calls.at(-1).premises.includes(newestIdea.premise));
  resolveBatch(fixture('new surprise'));
  const afterSurprise = await shelf();
  assert.ok(afterSurprise.items.some(({ id }) => id === newestIdea.id));
  assert.ok(afterSurprise.items.some(({ id, kept }) => id === ideaItem.id && kept));
  const restored = new Store(':memory:');
  t.after(() => restored.close());
  restored.restoreDiscovery(store.exportDiscovery());
  assert.deepEqual(restored.discoveryShelf(), store.discoveryShelf());
  assert.equal(restored.discoveryRequest(first.split('/').at(-1)).status, 'complete');
  assert.equal(calls.length, 8);
});

test('a full kept collection preserves all entries until the owner frees a slot', (t) => {
  const store = new Store(':memory:');
  t.after(() => store.close());
  for (let batch = 0; batch < 5; batch++) {
    const requestId = randomUUID();
    store.beginDiscovery(requestId);
    store.finishDiscovery(requestId, {
      packages: starters.map(({ id: _id, version: _version, ...item }, i) => ({
        ...item,
        title: `Synthetic title ${batch}-${i}`,
        premise: `Synthetic premise ${batch}-${i}`,
      })),
    });
    if (batch < 4)
      for (const { id } of store
        .discoveryShelf()
        .items.filter((item) => !item.kept && item.title.startsWith('Synthetic')))
        store.setDiscoveryDisposition(id, 'keep');
  }
  const before = store.discoveryShelf();
  const incoming = before.items.find((item) => !item.kept && item.title.startsWith('Synthetic'));
  assert.equal(before.items.filter((item) => item.kept).length, 12);
  assert.throws(() => store.setDiscoveryDisposition(incoming.id, 'keep'), {
    code: 'discovery_kept_full',
  });
  assert.deepEqual(store.discoveryShelf(), before);
  store.setDiscoveryDisposition(before.items[0].id, 'unkeep');
  store.setDiscoveryDisposition(incoming.id, 'keep');
  assert.equal(store.discoveryShelf().items.find((item) => item.id === incoming.id).kept, true);
});
