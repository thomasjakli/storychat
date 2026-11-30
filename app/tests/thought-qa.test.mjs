import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Store } from '../store.ts';
import { exportData, importData, validateTransfer } from '../transfer.ts';
const setup = (s) => {
  const c = s.createCharacter({
      name: 'Original astronomer',
      definition: 'A cautious astronomer.',
      opening: 'The observatory is quiet.',
    }),
    p = s.createPersona({ name: 'Visitor', definition: 'An adult visitor.' });
  return s.createStory({ characterId: c.id, personaId: p.id, title: 'Starlight' });
};
test('pending thought survives restart only as interrupted; old ledger-free stories still load', () => {
  const dir = mkdtempSync(join(tmpdir(), 'thought-qa-')),
    path = join(dir, 'story.sqlite');
  let s = new Store(path);
  try {
    const story = setup(s);
    s.beginThought(story.id, { requestId: 'pending' });
    s.close();
    s = new Store(path);
    assert.equal(s.getStory(story.id).thoughtRequests[0].status, 'interrupted');
    assert.equal(s.getStory(story.id).messages.filter((m) => m.kind === 'thought').length, 0);
    assert.throws(() =>
      s.finishThought(story.id, 'pending', { text: 'stale', sources: [story.messages[0].id] }),
    );
    const raw = s.load(story.id);
    delete raw.thoughtRequests;
    s.save(raw);
    assert.equal(s.getStory(story.id).thoughtRequests, undefined);
    assert.ok(s.beginThought(story.id, { requestId: 'new' }).context.sourceIds.length);
  } finally {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test('portable imported story can generate another thought without exposing prior thoughts as factual sources', () => {
  const s = new Store(':memory:'),
    target = new Store(':memory:');
  try {
    const story = setup(s);
    const r = s.beginThought(story.id, { requestId: 'first' });
    const after = s.finishThought(story.id, 'first', {
      text: 'I hope the sky clears.',
      sources: r.context.sourceIds,
    });
    importData(target, exportData(s));
    const second = target.beginThought(story.id, { requestId: 'second' });
    assert.ok(!second.context.sourceIds.includes(after.messages.at(-1).id));
    target.finishThought(story.id, 'second', {
      text: 'The visitor seems patient.',
      sources: second.context.sourceIds,
    });
    const data = exportData(target, { includeHistory: true });
    validateTransfer(data);
    assert.equal(data.stories[0].messages.filter((m) => m.kind === 'thought').length, 2);
  } finally {
    s.close();
    target.close();
  }
});
