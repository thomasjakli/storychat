import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { Store } from '../store.ts';
import { MediaStore } from '../media.ts';
import { createApplication } from '../server.ts';
const password = 'synthetic-media-owner';

test('full media storage returns an actionable capacity error and can recover without inference', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'storychat-media-capacity-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const app = await instance(t, root);
  await app.login();
  const image = await sharp({
    create: { width: 20, height: 30, channels: 3, background: '#567890' },
  })
    .png()
    .toBuffer();
  app.media.maxBytes = 1;

  const full = await app.req('/api/media', 'POST', image, true);
  assert.equal(full.status, 409);
  assert.equal(full.data.error.code, 'capacity');
  assert.match(full.data.error.message, /storage is full.*unused images/i);
  assert.doesNotMatch(full.data.error.message, /provider|ChatGPT/i);
  assert.equal((await app.media.usage()).assets, 0);

  app.media.maxBytes = 1024 * 1024;
  assert.equal((await app.req('/api/media', 'POST', image, true)).status, 201);
  assert.equal((await app.media.usage()).assets, 1);
  assert.equal(app.calls(), 0);
});

async function instance(t, path) {
  const store = new Store(':memory:'),
    media = new MediaStore(path);
  let calls = 0;
  const app = createApplication({
    store,
    media,
    password,
    provider: {
      name: 'fake',
      model: 'fake',
      generate: async () => {
        calls++;
        throw Error('Unexpected inference');
      },
    },
  });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  const origin = 'http://127.0.0.1:' + app.server.address().port;
  let cookie = '';
  return {
    store,
    media,
    calls: () => calls,
    async req(path, method = 'GET', body, raw = false, authenticated = true) {
      const r = await fetch(origin + path, {
        method,
        headers: {
          ...(authenticated ? { cookie } : {}),
          'Content-Type': raw ? 'image/png' : 'application/json',
        },
        body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
      });
      if (r.headers.get('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0];
      return {
        status: r.status,
        headers: r.headers,
        data: r.headers.get('content-type')?.includes('json')
          ? await r.json()
          : Buffer.from(await r.arrayBuffer()),
      };
    },
    async login() {
      await this.req('/api/login', 'POST', { password });
    },
  };
}
test('online cover authorization, portable restoration and collision rollback', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'storychat-online-media-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const a = await instance(t, join(root, 'a')),
    b = await instance(t, join(root, 'b'));
  const image = await sharp({
    create: { width: 80, height: 100, channels: 3, background: '#81709a' },
  })
    .png()
    .toBuffer();
  assert.equal((await a.req('/api/media', 'POST', image, true, false)).status, 401);
  await a.login();
  await b.login();
  const upload = await a.req('/api/media', 'POST', image, true);
  assert.equal(upload.status, 201);
  const id = upload.data.asset.id;
  const usage = await a.req('/api/media');
  assert.equal(usage.status, 200);
  assert.equal(usage.data.assets, 1);
  assert.equal(usage.data.unreferenced[0].id, id);
  assert.equal((await a.req('/api/media/' + id, 'GET', undefined, false, false)).status, 401);
  const created = await a.req('/api/characters', 'POST', {
    name: 'Synthetic cloud keeper',
    definition: 'An original patient gardener.',
    intro: 'A quiet greeting.',
    opening: 'The courtyard waits.',
    cover: id,
  });
  assert.equal(created.status, 201);
  assert.equal((await a.req('/api/media/' + id, 'DELETE')).status, 409);
  assert.equal((await a.req('/api/media')).data.unreferenced.length, 0);
  const exported = await a.req('/api/export');
  assert.equal(exported.status, 200);
  assert.equal(exported.data.format, 'storychat-media');
  assert.equal((await b.req('/api/import', 'POST', exported.data)).status, 201);
  assert.deepEqual((await b.req('/api/media/' + id)).data, (await a.req('/api/media/' + id)).data);
  assert.equal(b.store.library().characters[0].intro, 'A quiet greeting.');
  // Arrange a genuine database ID collision after staging a new, valid asset.
  const extra = await a.req('/api/media', 'POST', image, true);
  const collision = structuredClone(exported.data);
  const extraAssets = await a.media.exportAssets(new Set([extra.data.asset.id]));
  collision.assets = extraAssets;
  collision.data.library[0].data.cover = extra.data.asset.id;
  assert.equal((await b.req('/api/import', 'POST', collision)).status, 409);
  await assert.rejects(b.media.get(extra.data.asset.id), { code: 'not_found' });
  assert.equal(b.store.library().characters.length, 1);
  assert.equal(a.calls() + b.calls(), 0);
});
test('concurrent create/delete cannot remove a newly referenced cover; errors release mutation queue', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'storychat-media-race-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const a = await instance(t, root);
  await a.login();
  const image = await sharp({
    create: { width: 20, height: 30, channels: 3, background: '#567890' },
  })
    .png()
    .toBuffer();
  const {
    data: { asset },
  } = await a.req('/api/media', 'POST', image, true);
  const metadata = a.media.metadata.bind(a.media);
  let entered, release;
  const reached = new Promise((r) => (entered = r)),
    gate = new Promise((r) => (release = r));
  a.media.metadata = async (id) => {
    const result = await metadata(id);
    entered();
    await gate;
    return result;
  };
  const creating = a.req('/api/characters', 'POST', {
    name: 'Synthetic race guard',
    definition: 'An original test character.',
    cover: asset.id,
  });
  await reached;
  const deleting = a.req('/api/media/' + asset.id, 'DELETE');
  release();
  assert.equal((await creating).status, 201);
  assert.equal((await deleting).status, 409);
  assert.equal((await a.req('/api/characters', 'POST', { name: '' })).status, 400);
  assert.equal(
    (
      await a.req('/api/characters', 'POST', {
        name: 'After invalid input',
        definition: 'A synthetic recovery check.',
      })
    ).status,
    201,
  );
  assert.equal((await a.req('/api/media/' + asset.id)).status, 200);
});
