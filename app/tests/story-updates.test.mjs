import test from 'node:test';
import assert from 'node:assert/strict';
import { createStoryUpdates } from '../../frontend/services/storyUpdates.ts';

function fixture() {
  let story = { id: 'synthetic-story', revision: 0, memories: [] };
  let valid = true;
  return {
    get story() {
      return story;
    },
    leave() {
      valid = false;
    },
    updates: createStoryUpdates(
      () => story,
      (value) => {
        story = value;
      },
      () => valid,
    ),
  };
}
test('a delayed read cannot undo a mutation, including equal-revision lifecycle changes', () => {
  const f = fixture(),
    before = f.updates.beginRead(),
    old = structuredClone(f.story);
  const changed = { ...f.story, memories: [{ pinned: true }] };
  assert.equal(f.updates.mutation(changed), true);
  assert.equal(before.accept(old), false);
  assert.deepEqual(f.story, changed);
  assert.equal(f.updates.beginRead().accept({ ...changed, revision: 1 }), true);
});
test('overlapping reads apply the latest request even when revisions are equal', () => {
  const f = fixture(),
    first = f.updates.beginRead(),
    second = f.updates.beginRead();
  const completed = { ...f.story, generations: [{ status: 'completed' }] };
  assert.equal(second.accept(completed), true);
  assert.equal(first.accept({ ...completed, generations: [{ status: 'pending' }] }), false);
  assert.deepEqual(f.story, completed);
});
test('older mutation acknowledgements and lower-revision reads cannot replace newer state', () => {
  const f = fixture(),
    newer = { ...f.story, revision: 3 };
  assert.equal(f.updates.mutation(newer), true);
  assert.equal(f.updates.mutation({ ...newer, revision: 2 }), false);
  assert.equal(f.updates.beginRead().accept({ ...newer, revision: 1 }), false);
  assert.deepEqual(f.story, newer);
});
test('leaving the story rejects outstanding reads and mutations', () => {
  const f = fixture(),
    read = f.updates.beginRead(),
    before = f.story;
  f.leave();
  assert.equal(read.accept({ ...before, revision: 1 }), false);
  assert.equal(f.updates.mutation({ ...before, revision: 2 }), false);
  assert.deepEqual(f.story, before);
});
