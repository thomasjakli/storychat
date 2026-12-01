import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
import { exportData, importData, validateTransfer } from '../transfer.ts';
import { restoreGeneratedState } from '../story-state.ts';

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

test('rollback preserves later owner edits, deletion precedence and independent snapshots', () => {
  const record = (id, key, text, extra = {}) => ({
    id,
    key,
    text,
    sources: ['synthetic-source'],
    revision: 1,
    ...extra,
  });
  const beforeTurn = {
    memories: [
      record('old', 'favorite', 'Old favorite', { kind: 'fact' }),
      record('pin', 'place', 'Quiet garden', { kind: 'fact' }),
      record('deleted', 'removed', 'Removed fact', { kind: 'fact', corrected: true }),
    ],
    threads: [record('plan', 'favorite', 'Old plan', { status: 'pending' })],
    relationship: [record('relation', 'bond', 'Bond from old favorite')],
    thoughts: [record('thought', 'removed', 'Removed thought')],
    scene: { text: 'Old favorite', fictionalTime: 'Morning', sources: ['synthetic-source'] },
    summary: 'Historical summary',
  };
  const current = {
    memories: [
      record('new', 'favorite', 'Corrected favorite', {
        kind: 'fact',
        corrected: true,
        ownerRevision: 3,
      }),
      record('pin', 'place', 'Quiet garden', { kind: 'fact', pinned: true, ownerRevision: 4 }),
      record('generated', 'new', 'Discard this generated fact', { kind: 'fact' }),
    ],
    suppression: [
      { key: 'favorite', text: 'old favorite', reason: 'correction' },
      { key: 'removed', text: 'removed fact', reason: 'deletion' },
    ],
  };
  const inputs = structuredClone({ current, beforeTurn });
  const restored = restoreGeneratedState(current, beforeTurn, 1);
  assert.deepEqual(
    restored.memories.map((m) => m.id),
    ['new', 'pin'],
  );
  assert.equal(restored.memories[0].corrected, true);
  assert.equal(restored.memories[1].pinned, true);
  assert.deepEqual(restored.threads, []);
  assert.deepEqual(restored.relationship, []);
  assert.deepEqual(restored.thoughts, []);
  assert.equal(restored.scene, null);
  assert.deepEqual({ current, beforeTurn }, inputs);
  restored.memories[0].sources.push('local-only');
  assert.deepEqual(current.memories[0].sources, ['synthetic-source']);
  // Deletion also wins over a newer correction to the same key.
  current.suppression.push({ key: 'favorite', text: 'old favorite', reason: 'deletion' });
  assert.deepEqual(
    restoreGeneratedState(current, beforeTurn, 1).memories.map((m) => m.id),
    ['pin'],
  );
});

test('pending requests without context fail atomically through an explicit validation error', () => {
  const store = new Store(':memory:');
  try {
    const data = legacyFixture();
    importData(store, data);
    const id = data.stories[0].id;
    const turn = store.beginTurn(id, { requestId: 'missing-context', text: 'Synthetic evidence.' });
    let story = store.load(id);
    delete story.generations[0].context;
    store.save(story);
    const before = store.getStory(id);
    assert.throws(() => store.finishTurn(id, turn.generation.id, {}), { code: 'invalid' });
    assert.deepEqual(store.getStory(id), before);
    store.failTurn(id, turn.generation.id);
    const thought = store.beginThought(id, { requestId: 'missing-thought-context' });
    story = store.load(id);
    delete story.thoughtRequests[0].context;
    store.save(story);
    const beforeThought = store.getStory(id);
    assert.throws(() => store.finishThought(id, thought.request.requestId, {}), {
      code: 'invalid',
    });
    assert.deepEqual(store.getStory(id), beforeThought);
  } finally {
    store.close();
  }
});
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
