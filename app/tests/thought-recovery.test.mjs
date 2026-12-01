import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Store } from '../store.ts';
import { backupDatabase, restoreDatabase } from '../backup.ts';
import { createProvider } from '../provider.mjs';
import { exportData, validateTransfer } from '../transfer.ts';
test('offline thought backup restores canonical blocks and ledger without credential data or inference', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'storychat-thought-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'source.sqlite'),
    target = join(dir, 'restored', 'story.sqlite'),
    file = join(dir, 'backup.json');
  let store = new Store(source);
  const c = store.createCharacter({
      name: 'Keeper',
      definition: 'An original adult keeper.',
      opening: 'Welcome.',
    }),
    p = store.createPersona({ name: 'Visitor', definition: 'Adult visitor.' }),
    s = store.createStory({ characterId: c.id, personaId: p.id, title: 'Garden' });
  const r = store.beginThought(s.id, { requestId: 'original' });
  const fake = await createProvider({ mode: 'fake' });
  store.finishThought(s.id, r.request.requestId, await fake.generateThought(r.context));
  await fake.close();
  const expected = store.getStory(s.id);
  const data = exportData(store, { includeHistory: true });
  for (const mutate of [
    (x) => (x.stories[0].thoughtRequests[0].context.character = { bad: true }),
    (x) => (x.stories[0].thoughtRequests[0].context.messages[0].text = 'forged'),
    (x) => (x.stories[0].thoughtRequests[0].context.memories = 'bad'),
  ]) {
    const invalid = structuredClone(data);
    mutate(invalid);
    assert.throws(() => validateTransfer(invalid), { code: 'invalid' });
  }
  store.close();
  await backupDatabase(source, file);
  await restoreDatabase(file, target);
  store = new Store(target);
  assert.deepEqual(store.getStory(s.id), expected);
  assert.equal(store.load(s.id).thoughtRequests[0].context.messages[0].text, 'Welcome.');
  store.close();
});
