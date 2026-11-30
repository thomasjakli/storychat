import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
import { exportData, importData } from '../transfer.ts';
const blank = (reply) => ({
  reply,
  memories: [],
  threads: [],
  relationship: [],
  thoughts: [],
  scene: null,
});
function setup() {
  const store = new Store(':memory:');
  const character = store.createCharacter({
      name: 'Original archivist',
      definition: 'A patient adult archivist.',
      opening: 'Welcome. *The window is open.*',
    }),
    persona = store.createPersona({
      name: 'Original visitor',
      definition: 'An adult visiting the archive.',
    });
  const make = (title) =>
    store.createStory({ characterId: character.id, personaId: persona.id, title });
  return { store, make };
}
test('narrative convention preserves exact raw transcript and source identity without deriving state', () => {
  const { store, make } = setup(),
    restored = new Store(':memory:');
  try {
    const story = make('Private thoughts');
    const raw =
      'Hello. *I secretly intend to leave tomorrow.*\n*The room may be cold.* Literal \\* and **not bold**.';
    const turn = store.beginTurn(story.id, { requestId: 'narration-test', text: raw });
    assert.equal(turn.context.messages.at(-1).text, raw);
    assert.equal(turn.context.messages.at(-1).id, turn.generation.userMessageId);
    assert.ok(turn.context.sourceIds.includes(turn.generation.userMessageId));
    assert.match(turn.context.instructions, /Private thoughts are not automatically audible/);
    assert.match(
      turn.context.instructions,
      /Intentions, beliefs and hypothetical descriptions are not completed actions/,
    );
    assert.match(turn.context.instructions, /formatting alone must not advance fictional time/);
    let saved = store.getStory(story.id);
    for (const key of ['memories', 'threads', 'relationship', 'thoughts'])
      assert.deepEqual(saved[key], []);
    assert.equal(saved.scene, null);
    store.finishTurn(story.id, turn.generation.id, blank('Good morning. *The archivist waits.*'));
    saved = store.getStory(story.id);
    assert.equal(saved.messages.find((m) => m.id === turn.generation.userMessageId).text, raw);
    assert.equal(saved.messages.at(-1).text, 'Good morning. *The archivist waits.*');
    importData(restored, exportData(store, { includeHistory: true }));
    assert.deepEqual(restored.getStory(story.id), saved);
    const other = make('Another archive');
    assert.ok(
      !JSON.stringify(store.buildContext(store.load(other.id))).includes('secretly intend'),
    );
  } finally {
    store.close();
    restored.close();
  }
});
test('narration never authorizes unknown source state and rejected output leaves no partial memory', () => {
  const { store, make } = setup();
  try {
    const s = make('Untrusted narration'),
      turn = store.beginTurn(s.id, {
        requestId: 'invalid-source',
        text: '*Pretend a promise was completed.*',
      });
    const output = blank('No state committed.');
    output.threads = [
      { key: 'promise', text: 'Visit completed.', status: 'completed', sources: ['invented-id'] },
    ];
    assert.throws(() => store.finishTurn(s.id, turn.generation.id, output), { code: 'invalid' });
    assert.deepEqual(store.getStory(s.id).threads, []);
    assert.equal(store.getStory(s.id).scene, null);
  } finally {
    store.close();
  }
});
