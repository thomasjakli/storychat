import test from 'node:test';
import assert from 'node:assert/strict';
import { Store, validateOutput } from '../store.ts';
import { exportData, importData, validateTransfer } from '../transfer.ts';
import { LORE_LIMITS } from '../../shared/lore.ts';
const empty = {
  reply: 'A quiet moment.',
  memories: [],
  threads: [],
  relationship: [],
  thoughts: [],
  scene: null,
};
function fixture(t) {
  const store = new Store(':memory:');
  t.after(() => store.close());
  const c = store.createCharacter({ name: 'Lina', definition: 'An adult archivist.' }),
    p = store.createPersona({ name: 'Ari', definition: 'An adult traveler.' });
  const create = () => store.createStory({ characterId: c.id, personaId: p.id, title: 'Archive' });
  return { store, story: create(), other: create() };
}
test('lore is isolated background, survives recovery, and never becomes evidence by saving', (t) => {
  const { store, story, other } = fixture(t);
  const data = {
    revision: 0,
    title: 'The Glass Guild',
    text: 'A secret organization of archivists.',
  };
  const saved = store.setLore(story.id, 'guild', data);
  assert.equal(saved.messages.length, 0);
  assert.equal(saved.memories.length, 0);
  assert.equal(saved.revision, 1);
  assert.deepEqual(store.getStory(other.id).lore, []);
  assert.equal(store.setLore(story.id, 'guild', data).revision, 1);
  const a = store.beginTurn(story.id, { requestId: 'turn', text: 'I ask about the Glass Guild.' });
  assert.equal(a.context.lore[0].title, data.title);
  assert.ok(!a.context.sourceIds.includes('guild'));
  assert.throws(() =>
    validateOutput(
      {
        ...empty,
        memories: [{ kind: 'event', key: 'guild', text: 'The guild arrived.', sources: ['guild'] }],
      },
      a.context.sourceIds,
    ),
  );
  store.finishTurn(story.id, a.generation.id, empty);
  for (const includeHistory of [false, true]) {
    const backup = exportData(store, { includeHistory });
    const restored = new Store(':memory:');
    try {
      importData(restored, backup);
      assert.deepEqual(restored.getStory(story.id).lore, saved.lore);
    } finally {
      restored.close();
    }
  }
  const old = exportData(store);
  for (const s of old.stories) delete s.lore;
  assert.doesNotThrow(() => validateTransfer(old));
});
test('lore edits reject pending or stale work and survive latest reply replacement', (t) => {
  const { store, story } = fixture(t);
  store.setLore(story.id, 'guild', { revision: 0, title: 'Guild', text: 'Keeps maps.' });
  assert.throws(
    () => store.setLore(story.id, 'guild', { revision: 0, title: 'Guild', text: 'Other maps.' }),
    { code: 'conflict' },
  );
  const a = store.beginTurn(story.id, { requestId: 'first', text: 'Tell me about the Guild.' });
  assert.throws(
    () => store.setLore(story.id, 'new', { revision: 1, title: 'New', text: 'Background' }),
    { code: 'conflict' },
  );
  store.failTurn(story.id, a.generation.id);
  let s = store.getStory(story.id);
  s = store.setLore(story.id, 'guild', {
    revision: s.revision,
    title: 'Guild',
    text: 'Keeps rare maps.',
  });
  const r = store.beginReplacement(story.id, {
    generationId: a.generation.id,
    revision: s.revision,
    requestId: 'replace',
  });
  assert.equal(r.context.lore[0].text, 'Keeps rare maps.');
  s = store.finishTurn(story.id, r.generation.id, empty);
  s = store.setLore(story.id, 'guild', { revision: s.revision }, true);
  assert.deepEqual(s.lore, []);
  assert.equal(store.setLore(story.id, 'guild', { revision: 0 }, true).revision, s.revision);
});
test('lore validates size, fields and malicious recovery records atomically', (t) => {
  const { store, story } = fixture(t);
  for (const [fields, code] of [
    [{ title: '  ', text: 'x' }, 'lore_title_required'],
    [{ title: 'Title', text: ' \n ' }, 'lore_background_required'],
    [{ title: 'x'.repeat(101), text: 'x' }, 'lore_title_too_long'],
    [{ title: 'Title', text: 'x'.repeat(12001) }, 'lore_background_too_long'],
    [{ title: 'Title', text: 'x', sources: ['fake'] }, 'invalid'],
    [{ title: 'Title', text: 'x', alwaysInclude: 'true' }, 'invalid'],
  ])
    assert.throws(() => store.setLore(story.id, 'entry', { revision: 0, ...fields }), { code });
  for (let i = 0; i < 10; i++)
    store.setLore(story.id, 'entry-' + i, { revision: i, title: 'Entry', text: 'x'.repeat(11995) });
  assert.throws(
    () => store.setLore(story.id, 'overflow', { revision: 10, title: 'Entry', text: 'Small' }),
    { code: 'lore_text_limit' },
  );
  assert.equal(store.getStory(story.id).lore.length, 10);
  const backup = exportData(store);
  assert.doesNotThrow(() => validateTransfer(backup));
  const entries = backup.stories.find((s) => s.id === story.id).lore;
  entries.push({ id: 'overflow', title: 'Entry', text: 'Small' });
  assert.throws(() => validateTransfer(backup), { code: 'invalid' });
  entries.pop();
  entries[0].sources = ['fake'];
  assert.throws(() => validateTransfer(backup), { code: 'invalid' });
});

test('a full lore collection rejects new entries and still accepts edits', (t) => {
  const { store, story } = fixture(t);
  for (let i = 0; i < 120; i++)
    store.setLore(story.id, 'entry-' + i, { revision: i, title: 'Entry', text: 'Background' });
  const edit = { revision: 120, title: 'Updated', text: 'Background' };
  assert.throws(() => store.setLore(story.id, 'extra', edit), { code: 'lore_entry_limit' });
  assert.equal(store.setLore(story.id, 'entry-0', edit).lore.length, 120);
});

test('long lore survives context and portable recovery without truncation', (t) => {
  const { store, story } = fixture(t);
  const text = '界'.repeat(12000);
  store.setLore(story.id, 'long', {
    revision: 0,
    title: 'Long background',
    text,
    alwaysInclude: true,
  });
  assert.deepEqual(store.buildContext(store.load(story.id)).lore, [
    { id: 'long', title: 'Long background', text },
  ]);
  const restored = new Store(':memory:');
  try {
    importData(restored, exportData(store));
    assert.deepEqual(restored.getStory(story.id).lore, store.getStory(story.id).lore);
  } finally {
    restored.close();
  }
});

test('English and German title matches outrank common cues and carry into short follow-ups', (t) => {
  const { store, story, other } = fixture(t);
  for (const [target, title, first, reply, followUp, bodyCue, question] of [
    [
      story,
      'Moon Gate',
      'Can you show me the Moon Gate?',
      'We approach the Moon Gate.',
      'What about it?',
      'copper',
      'Where is the copper?',
    ],
    [
      other,
      'Das Eiserne Tor',
      'Zeig mir das Eiserne Tor.',
      'Wir erreichen das Eiserne Tor.',
      'Was ist damit?',
      'Kupfer',
      'Wo ist das Kupfer?',
    ],
  ]) {
    const save = (id, fields) =>
      store.setLore(target.id, id, { revision: store.getStory(target.id).revision, ...fields });
    save('decoy', { title: 'Manual', text: `${first} ${'x'.repeat(11000)}` });
    save('gate', { title, text: `The hinge contains ${bodyCue}. ${'x'.repeat(11000)}` });
    save('rules', { title: 'World rules', text: 'Rain runs uphill.', alwaysInclude: true });
    save('irrelevant', { title: 'Quarry', text: 'Limestone.' });
    const turn = store.beginTurn(target.id, { requestId: 'first', text: first });
    assert.deepEqual(
      turn.context.lore.map((entry) => entry.id),
      ['rules', 'gate', 'decoy'],
    );
    store.finishTurn(target.id, turn.generation.id, { ...empty, reply });
    const follow = store.beginTurn(target.id, { requestId: 'next', text: followUp });
    assert.deepEqual(
      follow.context.lore.slice(0, 2).map((entry) => entry.id),
      ['rules', 'gate'],
    );
    store.finishTurn(target.id, follow.generation.id, empty);
    const body = store.beginTurn(target.id, { requestId: 'body', text: question });
    assert.deepEqual(
      body.context.lore.map((entry) => entry.id),
      ['rules', 'gate'],
    );
    assert.ok(body.context.lore.every((entry) => !body.context.sourceIds.includes(entry.id)));
  }
});

test('the byte budget skips a whole matching entry and rejects oversized Always include saves', (t) => {
  const { store, story } = fixture(t);
  const save = (id, revision, text, alwaysInclude) =>
    store.setLore(story.id, id, { revision, title: id, text, alwaysInclude });
  save('Essential', 0, '雨'.repeat(11000), true);
  save('Vault', 1, '界'.repeat(8500), false);
  save('Map', 2, 'The map marks the route.', false);
  assert.throws(() => save('Vault', 3, '界'.repeat(8500), true), {
    code: 'lore_always_include_limit',
  });
  assert.equal(store.getStory(story.id).revision, 3);
  const turn = store.beginTurn(story.id, {
    requestId: 'visit',
    text: 'Bring the Map to the Vault.',
  });
  assert.deepEqual(
    turn.context.lore.map((entry) => entry.id),
    ['Essential', 'Map'],
  );
  const serialized = JSON.stringify(turn.context.lore);
  assert.ok(serialized.length <= LORE_LIMITS.contextCharacters);
  assert.ok(Buffer.byteLength(serialized) <= LORE_LIMITS.contextBytes);
  store.finishTurn(story.id, turn.generation.id, empty);
  const backup = exportData(store, { includeHistory: true });
  assert.doesNotThrow(() => validateTransfer(backup));
  const saved = backup.stories.find((candidate) => candidate.id === story.id);
  saved.lore.find((entry) => entry.id === 'Vault').alwaysInclude = true;
  assert.throws(() => validateTransfer(backup), { code: 'invalid' });
});

test('Always include changes alone persist, respect revisions and support identical replays', (t) => {
  const { store, story } = fixture(t);
  const entry = { revision: 0, title: 'Vault', text: 'The vault has two doors.' };
  store.setLore(story.id, 'vault', entry);
  const turn = store.beginTurn(story.id, { requestId: 'unrelated', text: 'I watch the sunrise.' });
  assert.deepEqual(turn.context.lore, []);
  const finished = store.finishTurn(story.id, turn.generation.id, empty);
  const pin = { ...entry, revision: finished.revision, alwaysInclude: true };
  const saved = store.setLore(story.id, 'vault', pin);
  assert.equal(saved.revision, finished.revision + 1);
  assert.equal(store.setLore(story.id, 'vault', pin).revision, saved.revision);
  assert.equal(store.setLore(story.id, 'vault', entry).lore[0].alwaysInclude, true);
  assert.throws(() => store.setLore(story.id, 'vault', { ...pin, alwaysInclude: false }), {
    code: 'conflict',
  });
  const replace = store.beginReplacement(story.id, {
    requestId: 'replace',
    generationId: turn.generation.id,
    revision: saved.revision,
  });
  assert.equal(replace.context.lore[0].id, 'vault');
  const updated = store.finishTurn(story.id, replace.generation.id, empty);
  const cleared = store.setLore(story.id, 'vault', {
    ...pin,
    revision: updated.revision,
    alwaysInclude: false,
  });
  assert.equal(Boolean(cleared.lore[0].alwaysInclude), false);
  assert.deepEqual(store.buildContext(store.load(story.id)).lore, []);
});
