import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
import { exportData, importData } from '../transfer.ts';
function fixture() {
  const s = new Store(':memory:');
  const c = s.createCharacter({
      name: 'Archivist',
      definition: 'Reserved adult archivist.',
      opening: 'The door is open.',
    }),
    p = s.createPersona({ name: 'Visitor', definition: 'An adult visitor.' });
  const story = s.createStory({ characterId: c.id, personaId: p.id, title: 'Archive' });
  return { s, story };
}
test('thought requests preserve state, deduplicate, exclude thought evidence and roundtrip', () => {
  const { s, story } = fixture();
  try {
    const before = s.getStory(story.id),
      a = s.beginThought(story.id, { requestId: 'one' });
    assert.equal(s.beginThought(story.id, { requestId: 'one' }).request.status, 'pending');
    assert.throws(() => s.beginTurn(story.id, { requestId: 'turn', text: 'Hello' }));
    const result = s.finishThought(story.id, 'one', {
      text: 'I hope this visit goes well.',
      sources: a.context.sourceIds,
    });
    assert.deepEqual(result.memories, before.memories);
    assert.equal(result.messages.at(-1).kind, 'thought');
    assert.equal(result.thoughtRequests[0].context, undefined);
    assert.ok(!s.buildContext(s.load(story.id)).sourceIds.includes(result.messages.at(-1).id));
    s.finishThought(story.id, 'one', { text: 'ignored', sources: [] });
    assert.equal(s.getStory(story.id).messages.length, result.messages.length);
    for (const includeHistory of [false, true]) {
      const data = exportData(s, { includeHistory }),
        target = new Store(':memory:');
      importData(target, data);
      assert.equal(target.getStory(story.id).messages.at(-1).text, result.messages.at(-1).text);
      target.close();
    }
  } finally {
    s.close();
  }
});
test('cancel, failure, stale completion and deletion do not create thoughts or replace originals', () => {
  const { s, story } = fixture();
  try {
    let a = s.beginThought(story.id, { requestId: 'cancel' });
    s.cancelThought(story.id, 'cancel');
    assert.throws(() =>
      s.finishThought(story.id, 'cancel', { text: 'No', sources: a.context.sourceIds }),
    );
    a = s.beginThought(story.id, { requestId: 'good' });
    let r = s.finishThought(story.id, 'good', {
      text: 'A cautious welcome.',
      sources: a.context.sourceIds,
    });
    const thought = r.messages.at(-1);
    a = s.beginThought(story.id, { requestId: 'replace', replaceId: thought.id });
    s.failThought(story.id, 'replace');
    assert.ok(!s.getStory(story.id).messages.at(-1).superseded);
    s.deleteThought(story.id, thought.id);
    assert.ok(!s.buildContext(s.load(story.id)).thoughts.some((t) => t.text === thought.text));
    assert.throws(() =>
      s.finishThought(story.id, 'replace', { text: 'No', sources: a.context.sourceIds }),
    );
  } finally {
    s.close();
  }
});
test('source turn replacement supersedes dependent chronological thought', () => {
  const { s, story } = fixture();
  try {
    let a = s.beginTurn(story.id, { requestId: 'turn', text: 'I brought a map.' });
    s.finishTurn(story.id, a.generation.id, {
      reply: 'Thank you.',
      memories: [],
      threads: [],
      relationship: [],
      thoughts: [],
      scene: null,
    });
    let t = s.beginThought(story.id, { requestId: 'thought' });
    let r = s.finishThought(story.id, 'thought', {
      text: 'The map may help.',
      sources: [a.generation.userMessageId],
    });
    const thought = r.messages.at(-1);
    s.beginReplacement(story.id, {
      requestId: 'replace',
      generationId: a.generation.id,
      revision: r.revision,
      text: 'I brought tea.',
    });
    assert.ok(s.getStory(story.id).messages.find((m) => m.id === thought.id).superseded);
  } finally {
    s.close();
  }
});
