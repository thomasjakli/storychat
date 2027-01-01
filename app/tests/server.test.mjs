import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
import { createApplication } from '../server.ts';
import { exportData, importData } from '../transfer.ts';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquireRuntimeLock } from '../../provider/runtime-lock.ts';
const password = 'synthetic-test-password';
const blank = (source) => ({
  reply: 'Synthetic reply.',
  memories: [{ kind: 'fact', key: 'lantern', text: 'The lantern is green.', sources: [source] }],
  threads: [],
  relationship: [],
  thoughts: [],
  scene: null,
});
async function fixture(t, generate) {
  const store = new Store(':memory:');
  let calls = 0;
  const provider = {
    name: 'fake',
    model: 'fake-story',
    generate: async (context) => {
      calls++;
      return generate ? generate(context) : blank(context.messages.at(-1).id);
    },
  };
  const app = createApplication({ store, provider, password });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  async function request(path, method = 'GET', data, extra = {}) {
    const response = await fetch(origin + path, {
      method,
      headers: { cookie, 'Content-Type': 'application/json', ...extra },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    if (response.headers.get('set-cookie'))
      cookie = response.headers.get('set-cookie').split(';')[0];
    return { status: response.status, headers: response.headers, data: await response.json() };
  }
  const login = () => request('/api/login', 'POST', { password });
  const c = store.createCharacter({ name: 'Mira', definition: 'An adult mapmaker.' }),
    p = store.createPersona({ name: 'Ivo', definition: 'An adult visitor.' });
  const story = store.createStory({
    characterId: c.id,
    personaId: p.id,
    title: 'Synthetic harbor',
  });
  return { store, app, origin, request, login, story, calls: () => calls };
}
async function complete(f, id) {
  for (let i = 0; i < 100; i++) {
    const s = (await f.request(`/api/stories/${id}`)).data;
    if (s.generations.at(-1)?.status !== 'pending') return s;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error('Timed out.');
}
test('owner login protects story API, cookies and cross-origin mutations', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.request('/api/library')).status, 401);
  assert.equal((await f.request('/api/login', 'POST', { password: 'wrong' })).status, 401);
  const login = await f.login();
  assert.equal(login.status, 200);
  assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  assert.equal((await f.request('/api/library')).status, 200);
  assert.equal(
    (await f.request('/api/stories', 'POST', {}, { Origin: 'https://attacker.invalid' })).status,
    403,
  );
  const rebound = await new Promise((resolve, reject) => {
    const req = http.get(
      f.origin + '/api/library',
      { headers: { Host: 'attacker.invalid' } },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    req.on('error', reject);
  });
  assert.equal(rebound, 403);
  await f.request('/api/logout', 'POST', {});
  assert.equal((await f.request('/api/library')).status, 401);
});
test('async turns commit once, replay is idempotent, state and controls API work', async (t) => {
  const f = await fixture(t);
  await f.login();
  const path = `/api/stories/${f.story.id}`;
  const result = await f.request(path + '/turns', 'POST', {
    requestId: 'same-request',
    text: 'The lantern is green.',
  });
  assert.equal(result.status, 202);
  assert.equal(result.data.generation.context, undefined);
  const story = await complete(f, f.story.id);
  assert.equal(story.memories.length, 1);
  assert.equal(story.messages.length, 2);
  const replay = await f.request(path + '/turns', 'POST', {
    requestId: 'same-request',
    text: 'The lantern is green.',
  });
  assert.equal(replay.status, 202);
  assert.equal(f.calls(), 1);
  assert.equal(
    (await f.request(path + '/turns', 'POST', { requestId: 'same-request', text: 'Different' }))
      .status,
    400,
  );
  const controls = { tone: 'Warm', detail: 'rich', length: 'short' };
  assert.deepEqual(
    (await f.request(path + '/controls', 'PATCH', controls)).data.controls,
    controls,
  );
  const memoryPath = path + '/memories/' + story.memories[0].id;
  assert.equal(
    (await f.request(memoryPath, 'PATCH', { text: 'The lantern is amber.', pinned: true })).data
      .memories[0].corrected,
    true,
  );
  assert.equal((await f.request(memoryPath, 'DELETE')).data.memories.length, 0);
  assert.equal((await f.request(path, 'DELETE')).status, 200);
  assert.equal((await f.request(path)).status, 404);
});
test('instance concurrency bounded, browser request ending does not cancel server work', async (t) => {
  let release;
  const gate = new Promise((r) => {
    release = r;
  });
  const f = await fixture(t, async (context) => {
    await gate;
    return blank(context.messages.at(-1).id);
  });
  await f.login();
  const path = `/api/stories/${f.story.id}`;
  assert.equal(
    (await f.request(path + '/turns', 'POST', { requestId: 'pending', text: 'Test' })).status,
    202,
  );
  assert.equal(
    (await f.request(path + '/turns', 'POST', { requestId: 'second', text: 'Other' })).status,
    409,
  );
  release();
  assert.equal((await complete(f, f.story.id)).generations[0].status, 'completed');
  assert.equal(f.calls(), 1);
});
test('provider exception cannot expose secrets or create partial state', async (t) => {
  const f = await fixture(t, () => {
    throw new Error('SECRET_SENTINEL arbitrary provider body');
  });
  await f.login();
  await f.request(`/api/stories/${f.story.id}/turns`, 'POST', { requestId: 'fail', text: 'Test' });
  const s = await complete(f, f.story.id);
  assert.equal(s.generations[0].status, 'failed');
  assert.equal(s.memories.length, 0);
  assert.equal(s.messages.length, 1);
  assert.ok(!JSON.stringify(s).includes('SECRET_SENTINEL'));
});
test('startup port conflict releases database lock instead of stranding the runtime', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'storychat-startup-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const occupied = http.createServer();
  await new Promise((r) => occupied.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => occupied.close(r)));
  const db = join(directory, 'dedicated', 'story.sqlite');
  const child = spawn(process.execPath, [fileURLToPath(new URL('../server.ts', import.meta.url))], {
    env: {
      ...process.env,
      STORYCHAT_PASSWORD: password,
      STORYCHAT_PROVIDER: 'fake',
      STORYCHAT_DB: db,
      STORYCHAT_HOST: '127.0.0.1',
      STORYCHAT_ORIGIN: '',
      PORT: String(occupied.address().port),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });
  const timeout = setTimeout(() => child.kill(), 10000);
  const [code] = await once(child, 'exit');
  clearTimeout(timeout);
  assert.equal(code, 1);
  assert.match(output, /Startup failed/);
  if (process.platform !== 'linux') await assert.rejects(access(db + '.lock'), { code: 'ENOENT' });
  const recoveredLock = await acquireRuntimeLock(db + '.lock');
  await recoveredLock.release();
  const reopened = new Store(db);
  assert.equal(reopened.library().stories.length, 0);
  reopened.close();
});

test('lore HTTP requires owner authentication and persists without inference', async (t) => {
  const f = await fixture(t);
  const path = `/api/stories/${f.story.id}/lore/guild`,
    entry = { revision: 0, title: 'Guild', text: '界'.repeat(12000), alwaysInclude: true };
  assert.equal((await f.request(path, 'PUT', entry)).status, 401);
  await f.login();
  assert.equal(
    (await f.request(path, 'PUT', entry, { Origin: 'https://attacker.invalid' })).status,
    403,
  );
  const rejected = await f.request(path, 'PUT', { ...entry, title: ' ' });
  assert.equal(rejected.status, 400);
  assert.deepEqual(rejected.data.error, {
    code: 'lore_title_required',
    message: 'Enter a title for this lore entry.',
  });
  const saved = await f.request(path, 'PUT', entry);
  assert.equal(saved.status, 200);
  assert.equal(saved.data.lore.length, 1);
  assert.equal(saved.data.lore[0].alwaysInclude, true);
  const overflow = await f.request(path + '-extra', 'PUT', { ...entry, revision: 1 });
  assert.equal(overflow.status, 400);
  assert.equal(overflow.data.error.code, 'lore_always_include_limit');
  assert.equal(f.calls(), 0);
  assert.equal((await f.request(path, 'PUT', { ...entry, text: 'Changed' })).status, 409);
  assert.equal((await f.request(path, 'DELETE', { revision: 1 })).data.lore.length, 0);
});

test('a migrated story accepts a library persona and preserves its history and attribution', async (t) => {
  const f = await fixture(t);
  const persona = f.store.createPersona({ name: 'Sana', definition: 'A harbor gardener.' });
  const migrated = exportData(f.store).stories[0];
  migrated.id = 'migrated-harbor';
  migrated.persona = { ...migrated.persona, id: 'legacy-player', name: 'Player', definition: '' };
  migrated.messages.push(
    { id: 'old-player', role: 'user', text: 'I brought a lantern.', createdAt: '2020-01-01' },
    { id: 'old-reply', role: 'assistant', text: 'It is green.', createdAt: '2020-01-01' },
  );
  migrated.memories.push({
    id: 'green',
    kind: 'fact',
    key: 'lantern',
    text: 'The lantern is green.',
    sources: ['old-player', 'old-reply'],
    revision: 0,
    pinned: true,
  });
  const data = { format: 'storychat', version: 1, library: [], stories: [migrated] };
  assert.equal(importData(f.store, data).stories, 1);
  const path = '/api/stories/migrated-harbor/persona';
  const selection = { personaId: persona.id, revision: 0 };
  assert.equal((await f.request(path, 'PATCH', selection)).status, 401);
  await f.login();
  assert.equal(
    (await f.request(path, 'PATCH', selection, { Origin: 'https://attacker.invalid' })).status,
    403,
  );
  assert.equal(
    (await f.request(path, 'PATCH', { ...selection, personaId: 'missing' })).status,
    404,
  );
  assert.equal(
    (await f.request(path, 'PATCH', { ...selection, personaId: f.story.character.id })).status,
    404,
  );
  const saved = await f.request(path, 'PATCH', selection);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.data.messages, [
    { ...migrated.messages[0], personaName: 'Player' },
    migrated.messages[1],
  ]);
  assert.deepEqual(saved.data.memories, migrated.memories);
  assert.deepEqual(saved.data.persona, persona);
  assert.equal(f.store.getStory(f.story.id).persona.name, 'Ivo');
  assert.equal((await f.request(path, 'PATCH', selection)).data.revision, saved.data.revision);
  assert.equal(f.calls(), 0);

  const renamed = f.store.updateDefinition('persona', persona.id, { name: 'Sana Vale' });
  assert.deepEqual(f.store.getStory(migrated.id).persona, persona);
  assert.equal((await f.request(path, 'PATCH', selection)).status, 409);

  const first = f.store.beginTurn(migrated.id, { requestId: 'new-turn', text: 'I head outside.' });
  assert.deepEqual(first.context.persona, persona);
  assert.equal(
    (await f.request(path, 'PATCH', { ...selection, revision: first.generation.revision })).status,
    409,
  );
  let story = f.store.finishTurn(migrated.id, first.generation.id, blank('old-player'));
  f.store.beginThought(migrated.id, { requestId: 'pending-thought' });
  story = f.store.getStory(migrated.id);
  assert.equal(
    (await f.request(path, 'PATCH', { ...selection, revision: story.revision })).status,
    409,
  );
  story = f.store.cancelThought(migrated.id, 'pending-thought');
  const updated = await f.request(path, 'PATCH', { ...selection, revision: story.revision });
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.data.persona, renamed);
  assert.equal(updated.data.messages[0].personaName, 'Player');
  assert.equal(updated.data.messages.at(-2).personaName, 'Sana');

  for (const includeHistory of [false, true]) {
    const restored = new Store(':memory:');
    try {
      importData(restored, exportData(f.store, { includeHistory }));
      assert.deepEqual(restored.getStory(migrated.id).messages, updated.data.messages);
    } finally {
      restored.close();
    }
  }
  const replacement = f.store.beginReplacement(migrated.id, {
    requestId: 'replace-turn',
    generationId: first.generation.id,
    revision: updated.data.revision,
  });
  assert.deepEqual(replacement.context.persona, renamed);
  assert.equal(f.store.getStory(migrated.id).messages.at(-1).personaName, 'Sana');
});
