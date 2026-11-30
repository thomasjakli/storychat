import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { Store } from '../store.ts';
import { MediaStore } from '../media.ts';
import { createApplication } from '../server.ts';

test('advertised media limits admit an own export over 8 MiB and previews expose only validated thumbnails/status', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'storychat-ux-transfer-'));
  let store = new Store(':memory:'),
    media = new MediaStore(root),
    calls = 0;
  const app = createApplication({
    store,
    media,
    password: 'synthetic-password',
    provider: {
      name: 'fake',
      generate: async () => {
        calls++;
      },
    },
  });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(async () => {
    await app.close();
    await rm(root, { recursive: true, force: true });
  });
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  const req = async (path, method = 'GET', value) => {
    const res = await fetch(origin + path, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: value === undefined ? undefined : JSON.stringify(value),
    });
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return { status: res.status, data: await res.json() };
  };
  assert.equal((await req('/api/transfer-limits')).status, 401);
  await req('/api/login', 'POST', { password: 'synthetic-password' });
  const limits = (await req('/api/transfer-limits')).data;
  assert.equal(limits.notebookBytes, 384 * 1024 * 1024);
  assert.equal(limits.uploadBytes, 8 * 1024 * 1024);
  const draft = store.createCharacter({ name: 'Synthetic draft', definition: '', draft: true });
  const draftPackage = (await req('/api/characters/' + draft.id + '/export')).data;
  const draftPreview = (await req('/api/items/preview', 'POST', draftPackage)).data;
  assert.equal(draftPreview.status, 'draft');
  assert.equal(draftPreview.thumbnail, null);
  store.deleteDefinition('character', draft.id);
  const pixels = Buffer.alloc(2048 * 2048 * 3);
  let seed = 901;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    pixels[i] = seed >>> 24;
  }
  const image = await sharp(pixels, { raw: { width: 2048, height: 2048, channels: 3 } })
    .webp({ quality: 85 })
    .toBuffer();
  for (let i = 0; i < 3; i++) {
    const a = await media.upload(image);
    store.createCharacter({
      name: 'Synthetic noise ' + i,
      definition: 'Original adult character.',
      cover: a.id,
    });
  }
  const chars = store.library().characters;
  const item = (await req('/api/characters/' + chars[0].id + '/export')).data;
  const before = await media.usage();
  const preview = (await req('/api/items/preview', 'POST', item)).data;
  assert.equal(preview.status, 'ready');
  assert.match(preview.thumbnail, /^data:image\/webp;base64,/);
  assert.deepEqual(await media.usage(), before);
  const invalid = structuredClone(item);
  invalid.assets[0].thumbnail = 'AAAA';
  assert.equal((await req('/api/items/preview', 'POST', invalid)).status, 400);
  assert.deepEqual(await media.usage(), before);
  const exported = (await req('/api/export')).data;
  assert.ok(Buffer.byteLength(JSON.stringify(exported)) > 8 * 1024 * 1024);
  assert.ok(Buffer.byteLength(JSON.stringify(exported)) < limits.notebookBytes);
  for (const c of chars) store.deleteDefinition('character', c.id);
  assert.equal((await req('/api/import', 'POST', exported)).status, 201);
  assert.equal(store.library().characters.length, 3);
  assert.equal(calls, 0);
});
