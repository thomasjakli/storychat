import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
import { exportData, importData, validateTransfer } from '../transfer.ts';

function legacyFixture() {
  const source = new Store(':memory:');
  try {
    const c = source.createCharacter({
      name: 'Synthetic keeper',
      definition: 'Original synthetic adult fixture.',
    });
    const p = source.createPersona({
      name: 'Synthetic visitor',
      definition: 'Original synthetic adult fixture.',
    });
    source.createStory({ characterId: c.id, personaId: p.id, title: 'Synthetic legacy story' });
    const data = exportData(source);
    delete data.stories[0].lore;
    delete data.stories[0].thoughtRequests;
    return data;
  } finally {
    source.close();
  }
}
test('legacy records normalize at SQLite decoding and public DTO boundaries without a read-time write', () => {
  const store = new Store(':memory:');
  try {
    const legacy = legacyFixture().stories[0],
      bytes = JSON.stringify(legacy);
    store.db.prepare('INSERT INTO stories(id,data) VALUES(?,?)').run(legacy.id, bytes);
    const first = store.load(legacy.id);
    assert.deepEqual(first.lore, []);
    assert.deepEqual(first.thoughtRequests, []);
    first.lore.push({ id: 'local-only', title: 'Local', text: 'Not persisted.' });
    const dto = store.getStory(legacy.id);
    assert.deepEqual(dto.lore, []);
    assert.deepEqual(dto.thoughtRequests, []);
    assert.ok(!Object.hasOwn(dto, 'suppression'));
    assert.equal(
      store.db.prepare('SELECT data FROM stories WHERE id=?').get(legacy.id).data,
      bytes,
    );
  } finally {
    store.close();
  }
});
test('validated legacy imports expose normalized arrays and preserve lore through regeneration', () => {
  const store = new Store(':memory:');
  try {
    const legacy = legacyFixture(),
      original = structuredClone(legacy);
    assert.equal(importData(store, legacy).stories, 1);
    assert.deepEqual(legacy, original);
    const id = legacy.stories[0].id;
    const turn = store.beginTurn(id, { requestId: 'synthetic-first', text: 'Synthetic evidence.' });
    const empty = {
      reply: 'Synthetic reply.',
      memories: [],
      threads: [],
      relationship: [],
      thoughts: [],
      scene: null,
    };
    store.finishTurn(id, turn.generation.id, empty);
    const updated = store.setLore(id, 'synthetic-lore', {
      revision: store.getStory(id).revision,
      title: 'Background',
      text: 'Synthetic lore outside rollback state.',
    });
    const replacement = store.beginReplacement(id, {
      requestId: 'synthetic-replacement',
      generationId: turn.generation.id,
      revision: updated.revision,
    });
    store.finishTurn(id, replacement.generation.id, empty);
    assert.deepEqual(store.getStory(id).lore, updated.lore);
    assert.deepEqual(store.getStory(id).thoughtRequests, []);
    assert.deepEqual(validateTransfer(exportData(store)).stories[0].lore, updated.lore);
    for (const field of ['lore', 'thoughtRequests']) {
      const malformed = structuredClone(original);
      malformed.stories[0][field] = null;
      assert.throws(() => validateTransfer(malformed), { code: 'invalid' });
    }
  } finally {
    store.close();
  }
});
