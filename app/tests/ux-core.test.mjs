import test from 'node:test';
import assert from 'node:assert/strict';
import { createDraftStore } from '../../shared/drafts.ts';
function memoryStorage() {
  const values = new Map();
  return {
    values,
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
    key: (i) => [...values.keys()][i] ?? null,
    get length() {
      return values.size;
    },
  };
}
test('drafts survive reopen, preserve raw text and stay scoped to each editor', () => {
  const storage = memoryStorage();
  const first = createDraftStore(storage);
  first.write('character:a', { definition: '  Raw *text*\nline  ' });
  first.write('persona:a', { definition: 'Other' });
  const reopened = createDraftStore(storage);
  assert.equal(reopened.read('character:a').definition, '  Raw *text*\nline  ');
  assert.equal(reopened.read('persona:a').definition, 'Other');
});
test('quota and blocked deletions cannot resurrect stale drafts in the page', () => {
  const storage = {
    getItem: () => JSON.stringify({ title: 'Old' }),
    setItem() {
      throw Error('quota');
    },
    removeItem() {
      throw Error('blocked');
    },
  };
  const drafts = createDraftStore(storage);
  assert.equal(drafts.read('a').title, 'Old');
  drafts.write('a', { title: 'New' });
  assert.equal(drafts.read('a').title, 'New');
  drafts.clear('a');
  assert.equal(drafts.read('a'), null);
});
test('corrupt storage is ignored and logout clears both legacy and modern private drafts', () => {
  const storage = memoryStorage();
  storage.setItem('storychat:editor:v1:bad', 'invalid');
  storage.setItem('storychat:draft:story', 'Private');
  storage.setItem('storychat:ui-language', 'de');
  const drafts = createDraftStore(storage);
  assert.equal(drafts.read('bad'), null);
  drafts.write('new-story', { title: 'Private' });
  drafts.clearAll();
  assert.equal(drafts.read('new-story'), null);
  assert.equal(storage.getItem('storychat:draft:story'), null);
  assert.equal(storage.getItem('storychat:ui-language'), 'de');
});
