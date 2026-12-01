import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { Store } from '../store.ts';
import { createApplication } from '../server.ts';
test('install manifest supplies public PNG sizes and separate opaque maskable icon', async (t) => {
  const store = new Store(':memory:'),
    app = createApplication({
      store,
      password: 'synthetic-icons-password',
      provider: {
        name: 'fake',
        generate: async () => {
          throw Error('No inference');
        },
      },
    });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const manifest = await (await fetch(base + '/manifest.webmanifest')).json();
  for (const icon of manifest.icons) {
    const response = await fetch(base + icon.src);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /image\/png/);
    const bytes = Buffer.from(await response.arrayBuffer()),
      metadata = await sharp(bytes).metadata();
    assert.equal(icon.sizes, `${metadata.width}x${metadata.height}`);
    assert.deepEqual(bytes, await readFile(new URL('../../public' + icon.src, import.meta.url)));
    if (icon.purpose === 'maskable') {
      const { data, info } = await sharp(bytes)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      for (let p = 3; p < data.length; p += info.channels) assert.equal(data[p], 255);
    }
  }
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
});
