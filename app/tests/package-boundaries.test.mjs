import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
import { exportData } from '../transfer.ts';
import {
  splitBundle,
  stageBundle,
  validateItemBundle,
  stageItemBundle,
} from '../media-transfer.ts';

function notebook() {
  const store = new Store(':memory:');
  try {
    store.createCharacter({ name: 'Synthetic keeper', definition: 'Original synthetic adult.' });
    return exportData(store);
  } finally {
    store.close();
  }
}

test('notebook and item staging reject invalid data before touching media', async () => {
  let calls = 0;
  const media = {
    restoreAssets: async () => {
      calls++;
      throw Error('Must not stage invalid data.');
    },
  };
  const invalid = {
    format: 'storychat-media',
    version: 1,
    data: { format: 'storychat', version: 1 },
    assets: [],
  };
  for (const stage of [stageBundle, validateItemBundle, stageItemBundle]) {
    await assert.rejects(stage(invalid, media), { code: 'invalid' });
  }
  assert.equal(calls, 0);
  // Item staging is not a general notebook restore, even when that notebook is valid.
  const multiple = notebook();
  multiple.library.push({
    ...multiple.library[0],
    data: { ...multiple.library[0].data, id: 'synthetic-second' },
  });
  await assert.rejects(stageItemBundle(multiple, media), { code: 'invalid' });
  assert.equal(calls, 0);
});

test('plain packages and validated item results are detached from unchecked input', async () => {
  const input = notebook();
  assert.deepEqual(splitBundle(input), { data: input, assets: [] });
  const staged = await stageBundle(input);
  const checked = await validateItemBundle(input);
  input.library[0].data.name = 'Changed after validation';
  assert.equal(staged.data.library[0].data.name, 'Synthetic keeper');
  assert.equal(checked.data.library[0].data.name, 'Synthetic keeper');
  assert.deepEqual(checked.assets, []);
  await staged.rollback();
  for (const assets of [null, {}, [null]]) {
    const envelope = { format: 'storychat-media', version: 1, data: notebook(), assets };
    await assert.rejects(stageBundle(envelope));
    await assert.rejects(validateItemBundle(envelope));
  }
});
