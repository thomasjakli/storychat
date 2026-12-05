import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../store.ts';
import { exportData, importData } from '../transfer.ts';
import { backupDatabase, restoreDatabase } from '../backup.ts';
import { createProvider } from '../provider.ts';
import { starters } from '../discovery.ts';
import { randomUUID } from 'node:crypto';
test('logical backup restores synthetic state into isolated fake instance and refuses overwrite', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'storychat-backup-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'source.sqlite'),
    target = join(dir, 'restore', 'copy.sqlite'),
    file = join(dir, 'backup.json');
  let store = new Store(source);
  const c = store.createCharacter({
      name: 'Synthetic archivist',
      definition: 'Original adult character.',
    }),
    p = store.createPersona({ name: 'Synthetic visitor', definition: 'Original adult visitor.' }),
    s = store.createStory({ characterId: c.id, personaId: p.id, title: 'Backup fixture' });
  for (const [revision, title] of ['Vault', 'Causeway', 'Tide rules'].entries())
    store.setLore(s.id, 'lore-' + revision, {
      revision,
      title,
      text: '界'.repeat(9000),
      alwaysInclude: revision === 2,
    });
  const savedLore = store.getStory(s.id).lore;
  const turn = store.beginTurn(s.id, { requestId: 'fixture', text: 'My favorite color is green.' });
  const provider = await createProvider({ mode: 'fake' });
  store.finishTurn(s.id, turn.generation.id, await provider.generate(turn.context));
  await provider.close();
  const { id: starterId, version: _version, ...fields } = starters[0];
  store.editDiscoveryPackage(starterId, { ...fields, background: 'A private backup fixture.' });
  store.setDiscoveryDisposition(starterId, 'keep');
  store.setDiscoveryDisposition(starters[1].id, 'dismiss');
  const batchId = randomUUID();
  store.beginDiscovery(batchId);
  store.close();
  await backupDatabase(source, file);
  await restoreDatabase(file, target);
  store = new Store(target);
  assert.equal(store.discoveryRequest(batchId).status, 'interrupted');
  assert.equal(store.discoveryShelf().items[0].kept, true);
  assert.ok(!store.discoveryShelf().items.some((item) => item.id === starters[1].id));
  assert.equal(store.discoveryPackage(starterId).background, 'A private backup fixture.');
  store.finishDiscovery(batchId, {
    packages: starters.map(({ id: _id, version: _version, ...item }) => item),
  });
  assert.equal(store.discoveryRequest(batchId).status, 'interrupted');
  assert.equal(store.discoveryShelf().items.length, 2);
  assert.equal(store.getStory(s.id).memories[0].text, 'Favorite color: green.');
  assert.equal(store.getStory(s.id).messages.length, 2);
  assert.equal(store.getStory(s.id).generations.length, 1);
  assert.deepEqual(store.getStory(s.id).lore, savedLore);
  assert.ok(store.load(s.id).generations[0].baseSnapshot);
  const replaced = store.beginReplacement(s.id, {
    requestId: 'restore-regenerate',
    generationId: store.getStory(s.id).generations[0].id,
    revision: store.getStory(s.id).revision,
  });
  assert.deepEqual(
    replaced.context.lore.map((entry) => entry.id),
    ['lore-2'],
  );
  const replayFake = await createProvider({ mode: 'fake' });
  store.finishTurn(s.id, replaced.generation.id, await replayFake.generate(replaced.context));
  await replayFake.close();
  const next = store.beginTurn(s.id, { requestId: 'restored', text: 'Continue.' });
  const fake = await createProvider({ mode: 'fake' });
  store.finishTurn(s.id, next.generation.id, await fake.generate(next.context));
  await fake.close();
  store.close();
  await assert.rejects(restoreDatabase(file, target));
  await assert.rejects(backupDatabase(source, file));
  assert.ok(!(await readFile(file, 'utf8')).includes('refresh_token'));
});
test('strict imports reject unknown credential fields and collisions without partial changes', () => {
  const a = new Store(':memory:'),
    b = new Store(':memory:');
  try {
    a.createCharacter({ name: 'Synthetic', definition: 'Adult synthetic definition.' });
    const data = exportData(a);
    importData(b, data);
    assert.throws(() => importData(b, data), { code: 'conflict' });
    assert.equal(b.library().characters.length, 1);
    assert.throws(() => importData(b, { ...data, credentials: 'not permitted' }), {
      code: 'invalid',
    });
    assert.equal(b.library().characters.length, 1);
  } finally {
    a.close();
    b.close();
  }
});
test('lossless imports reject hidden context fields and forged transcript copies atomically', () => {
  const a = new Store(':memory:'),
    b = new Store(':memory:');
  try {
    const c = a.createCharacter({ name: 'Synthetic', definition: 'Adult.' }),
      p = a.createPersona({ name: 'Visitor', definition: 'Adult.' }),
      s = a.createStory({ characterId: c.id, personaId: p.id, title: 'Synthetic' }),
      g = a.beginTurn(s.id, { requestId: 'source', text: 'Hello.' });
    a.failTurn(s.id, g.generation.id);
    const data = exportData(a, { includeHistory: true });
    for (const mutate of [
      (x) => {
        x.stories[0].generations[0].context.messages[0].credentials = 'forbidden';
      },
      (x) => {
        x.stories[0].generations[0].context.messages[0].text = 'forged';
      },
    ]) {
      const changed = structuredClone(data);
      mutate(changed);
      assert.throws(() => importData(b, changed), { code: 'invalid' });
      assert.equal(b.library().stories.length, 0);
    }
  } finally {
    a.close();
    b.close();
  }
});
