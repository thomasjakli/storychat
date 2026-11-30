import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraftStore } from '../../shared/drafts.ts';
test('character and persona drafts retain raw Unicode text and structured fields independently', () => {
  const d = createDraftStore();
  const original = {
    name: ' Ari ',
    definition: ' Draft\ntext 😀 ',
    intro: ' Unfinished ',
    age: 0,
    cover: 'picture',
  };
  d.write('character:one', original);
  d.write('persona:one', { definition: 'Other' });
  assert.deepEqual(d.read('character:one'), original);
  d.clear('persona:one');
  assert.deepEqual(d.read('character:one'), original);
  assert.equal(d.read('persona:one'), null);
});
