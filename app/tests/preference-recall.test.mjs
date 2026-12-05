import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
import { CONTEXT_BYTES, CONTEXT_CHARACTERS } from '../context.ts';

const en = 'Ari’s favorite flowers are peonies.';
const de = 'Aris Lieblingsblumen sind Pfingstrosen.';
const alternate = 'Ari’s favorite flowers are bluebells.';
const empty = {
  reply: 'We pause.',
  memories: [],
  threads: [],
  relationship: [],
  thoughts: [],
  scene: null,
};
function fixture(t, { fact = en, preceding = [], messages = [], conflict = false } = {}) {
  const store = new Store(':memory:');
  t.after(() => store.close());
  const character = store.createCharacter({ name: 'Mara', definition: 'A meticulous tidekeeper.' });
  const persona = store.createPersona({ name: 'Ari', definition: 'A visitor.' });
  const { id } = store.createStory({
    characterId: character.id,
    personaId: persona.id,
    title: 'Tide stairs',
  });
  const message = (id, text) => ({ id, text, role: 'user', createdAt: '2026-01-01T00:00:00Z' });
  const memory = (id, key, text, revision, sources = [id + '-source']) => ({
    id,
    key,
    text: id.startsWith('filler-') ? text : text + ' ' + '界'.repeat(260),
    kind: 'fact',
    revision,
    sources,
  });
  store.change(id, (s) => {
    s.messages = [
      message('target-source', fact),
      message('other-source', 'Mara’s favorite flowers are daisies.'),
      message('alternative-source', alternate),
      message('protected-source', 'The gate key stays on the hook.'),
      message('promise-source', 'I promise to bring the tide chart.'),
      ...Array.from({ length: 14 }, (_, i) => message('recent-' + i, 'We check the ropes.')),
      ...preceding.map((text, i) => message('preceding-' + i, text)),
      ...messages,
    ];
    s.memories = [
      memory('target', 'ari.preference', fact, 1),
      memory('other', 'mara.preference', 'Mara’s favorite flowers are daisies.', 2),
      { ...memory('protected', 'gate.key', 'The gate key stays on the hook.', 1), pinned: true },
      ...Array.from({ length: 700 }, (_, i) =>
        memory(
          'filler-' + i,
          'gate.' + i,
          `Inspection record ${i} in another district. ` + '界'.repeat(i % 12 === 0 ? 280 : 35),
          i + 10,
          ['recent-0'],
        ),
      ),
    ];
    if (conflict) s.memories.push(memory('alternative', 'ari.preference', alternate, 3));
    s.threads = [
      {
        id: 'promise',
        key: 'tide.chart',
        text: 'Bring the tide chart.',
        status: 'pending',
        sources: ['promise-source'],
      },
    ];
    s.lore = [
      { id: 'lore', title: 'Harbor archive', text: '界'.repeat(5000), alwaysInclude: true },
    ];
  });
  return { store, id };
}
function checkContext(context) {
  assert.ok(!context.messages.some((m) => m.id === 'target-source'));
  assert.ok(context.memories.some((m) => m.id === 'protected'));
  assert.ok(context.threads.some((m) => m.id === 'promise'));
  assert.ok(context.sourceIds.includes('protected-source'));
  assert.ok(context.sourceIds.includes('promise-source'));
  assert.ok(!context.sourceIds.includes('lore'));
  const serialized = JSON.stringify(context);
  assert.ok(serialized.length <= CONTEXT_CHARACTERS);
  assert.ok(Buffer.byteLength(serialized) <= CONTEXT_BYTES);
}
for (const [label, query, options, target] of [
  ['direct English', 'What are my favorite flowers?', {}, true],
  ['paraphrase', 'Which blooms do I like best?', {}, true],
  ['indirect', 'Bring me a bouquet.', {}, true],
  ['direct German', 'Welche Blumen mag ich am liebsten?', { fact: de }, true],
  ['inflected German', 'Mit welchen Blumen würdest du mir eine Freude machen?', { fact: de }, true],
  ['English fact queried in German', 'Was sind meine Lieblingsblumen?', {}, true],
  ['German fact queried in English', 'What are my favorite flowers?', { fact: de }, true],
  [
    'English follow-up',
    'Which ones do I like best?',
    { preceding: ['We were talking about favorite flowers.'] },
    true,
  ],
  [
    'German follow-up',
    'Welche mag ich am liebsten?',
    { fact: de, preceding: ['Das Thema waren Blumen.'] },
    true,
  ],
  ['no cue', 'Which ones do I like best?', {}, false],
  [
    'unrelated previous topic',
    'Which ones do I like best?',
    { preceding: ['We were talking about favorite flowers.', 'Now we are discussing ropes.'] },
    false,
  ],
  ['explicit other actor', 'What are Mara’s favorite flowers?', {}, false],
]) {
  test('preference recall: ' + label, (t) => {
    const { store, id } = fixture(t, options);
    const input = { requestId: 'ask', text: query };
    const start = performance.now();
    const { context } = store.beginTurn(id, input);
    const elapsedMs = performance.now() - start;
    checkContext(context);
    assert.equal(
      context.memories.some((m) => m.id === 'target'),
      target,
    );
    assert.equal(context.sourceIds.includes('target-source'), target);
    assert.equal(
      context.memories.some((m) => m.id === 'other'),
      label === 'explicit other actor',
    );
    assert.equal(context.sourceIds.includes('other-source'), label === 'explicit other actor');
    assert.deepEqual(store.beginTurn(id, input).context, context);
    if (process.env.STORYCHAT_REPORT_RECALL === '1') {
      const serialized = JSON.stringify(context);
      t.diagnostic(
        JSON.stringify({
          label,
          selected: context.memories
            .filter((m) => ['target', 'other'].includes(m.id))
            .map((m) => m.id),
          sources: context.sourceIds.filter((source) =>
            ['target-source', 'other-source'].includes(source),
          ),
          characters: serialized.length,
          bytes: Buffer.byteLength(serialized),
          prepareMs: Math.round(elapsedMs),
        }),
      );
    }
  });
}

test('preference recall preserves conflicts, corrections and deletion across replacement', (t) => {
  const { store, id } = fixture(t, { conflict: true });
  const turn = store.beginTurn(id, { requestId: 'ask', text: 'Which blooms do I like best?' });
  assert.ok(turn.context.memories.some((m) => m.id === 'target'));
  assert.ok(turn.context.memories.some((m) => m.id === 'alternative'));
  store.finishTurn(id, turn.generation.id, empty);
  store.editMemory(id, 'target', { text: 'Ari’s favorite flowers are irises.' });
  const repl = store.beginReplacement(id, {
    requestId: 'replacement',
    generationId: turn.generation.id,
    revision: store.getStory(id).revision,
  });
  assert.ok(
    repl.context.memories.some((m) => m.id === 'target' && m.corrected && /irises/.test(m.text)),
  );
  assert.ok(!repl.context.memories.some((m) => m.id === 'alternative'));
  assert.ok(!repl.context.sourceIds.includes('alternative-source'));
  store.finishTurn(id, repl.generation.id, empty);
  store.deleteMemory(id, 'target');
  const { context } = store.beginTurn(id, {
    requestId: 'after-delete',
    text: 'Bring me a bouquet.',
  });
  checkContext(context);
  assert.ok(!context.memories.some((m) => m.id === 'target'));
  assert.ok(!context.sourceIds.includes('target-source'));
  assert.ok(context.suppression.some((rule) => rule.reason === 'deletion'));
});

test('preference recall with long recent messages retains pins, lore, chronology and promises or fails before admission', (t) => {
  const { store, id } = fixture(t);
  store.change(id, (s) => {
    const last = s.messages.at(-1);
    last.text = 'Later that morning, at 09:30, we check the ropes. ' + 'ä'.repeat(7300);
    s.messages.at(-2).text = 'ä'.repeat(7500);
  });
  const turn = store.beginTurn(id, {
    requestId: 'long',
    text: 'Welche Blumen mag ich am liebsten?',
  });
  checkContext(turn.context);
  assert.ok(turn.context.memories.some((m) => m.id === 'target'));
  assert.ok(turn.context.timeline.current);
  assert.equal(turn.context.lore[0].text.length, 5000);
  store.finishTurn(id, turn.generation.id, empty);
  store.change(id, (s) => {
    for (const memory of s.memories.slice(5, 65)) {
      memory.pinned = true;
      memory.text = '界'.repeat(990);
    }
  });
  const before = store.getStory(id);
  assert.throws(() => store.beginTurn(id, { requestId: 'overflow', text: 'Continue.' }), {
    code: 'context_limit',
  });
  assert.deepEqual(store.getStory(id), before);
});
