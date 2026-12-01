import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
function fixture(t) {
  const store = new Store(':memory:');
  t.after(() => store.close());
  const c = store.createCharacter({ name: 'A', definition: 'Adult archivist', opening: 'Hello' }),
    p = store.createPersona({ name: 'B', definition: 'Adult visitor' });
  return {
    store,
    c,
    p,
    story: store.createStory({ characterId: c.id, personaId: p.id, title: 'Synthetic' }),
  };
}
const output = (source, text = 'blue') => ({
  reply: 'Synthetic reply ' + text,
  memories: [{ kind: 'fact', key: 'color', text, sources: [source] }],
  threads: [{ key: 'map', text: 'Bring map', status: 'pending', sources: [source] }],
  relationship: [{ key: 'trust', text: 'Shared moment', sources: [source] }],
  thoughts: [{ key: 'thought', text: 'I remember', sources: [source] }],
  scene: { text: 'Library', fictionalTime: 'Day one', sources: [source] },
});
test('library mutations version definitions without mutating snapshots; archive/delete retain existing stories', (t) => {
  const { store, c, story } = fixture(t);
  assert.equal(
    store.updateDefinition('character', c.id, { name: 'New', archived: true }).version,
    2,
  );
  assert.equal(store.getStory(story.id).character.name, 'A');
  assert.throws(() =>
    store.createStory({ characterId: c.id, personaId: story.persona.id, title: 'Blocked' }),
  );
  const duplicate = store.duplicateDefinition('character', c.id);
  assert.notEqual(duplicate.id, c.id);
  assert.ok(!duplicate.archived);
  store.deleteDefinition('character', c.id);
  assert.equal(store.getStory(story.id).character.name, 'A');
});
test('replacement rolls back all derived state, preserves corrected pinned facts and replay idempotency', (t) => {
  const { store, story } = fixture(t);
  const first = store.beginTurn(story.id, { requestId: 'one', text: 'Blue' });
  store.finishTurn(story.id, first.generation.id, output(first.generation.userMessageId));
  let state = store.getStory(story.id);
  store.editMemory(story.id, state.memories[0].id, { text: 'green', pinned: true });
  state = store.getStory(story.id);
  const request = {
    requestId: 'replace',
    generationId: first.generation.id,
    revision: state.revision,
    text: 'Actually green',
  };
  const replacement = store.beginReplacement(story.id, request);
  assert.equal(replacement.context.relationship.length, 0);
  assert.equal(replacement.context.threads.length, 0);
  assert.equal(replacement.context.scene, null);
  assert.equal(replacement.context.memories[0].text, 'green');
  assert.equal(replacement.context.memories[0].pinned, true);
  assert.ok(replacement.context.messages.every((m) => !m.superseded));
  assert.equal(store.beginReplacement(story.id, request).generation.id, replacement.generation.id);
  assert.throws(() =>
    store.finishTurn(story.id, first.generation.id, output(first.generation.userMessageId)),
  );
  store.finishTurn(story.id, replacement.generation.id, {
    ...output(replacement.generation.userMessageId),
    memories: [],
  });
  state = store.getStory(story.id);
  const again = store.beginReplacement(story.id, {
    requestId: 'again',
    generationId: replacement.generation.id,
    revision: state.revision,
  });
  assert.equal(again.context.memories[0].text, 'green');
  assert.equal(again.context.memories[0].pinned, true);
  assert.ok(!('baseSnapshot' in store.getStory(story.id).generations[0]));
});
test('deleted state stays suppressed, stale revision and legacy replacement fail without mutation', (t) => {
  const { store, story } = fixture(t);
  const first = store.beginTurn(story.id, { requestId: 'one', text: 'Blue' });
  store.finishTurn(story.id, first.generation.id, output(first.generation.userMessageId));
  let state = store.getStory(story.id);
  store.deleteMemory(story.id, state.memories[0].id);
  state = store.getStory(story.id);
  assert.throws(() =>
    store.beginReplacement(story.id, {
      requestId: 'stale',
      generationId: first.generation.id,
      revision: 0,
    }),
  );
  const next = store.beginReplacement(story.id, {
    requestId: 'replace',
    generationId: first.generation.id,
    revision: state.revision,
  });
  store.finishTurn(story.id, next.generation.id, output(next.generation.userMessageId));
  assert.equal(store.getStory(story.id).memories.length, 0);
  const raw = store.load(story.id);
  delete raw.generations.at(-1).baseSnapshot;
  store.save(raw);
  const before = store.getStory(story.id);
  assert.throws(
    () =>
      store.beginReplacement(story.id, {
        requestId: 'legacy',
        generationId: next.generation.id,
        revision: before.revision,
      }),
    /predates/,
  );
  assert.deepEqual(store.getStory(story.id), before);
});
