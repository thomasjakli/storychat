import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../store.ts';
import { createApplication } from '../server.ts';

test('production shell serves compiled assets without exposing source, tooling or private paths', async (t) => {
  const app = createApplication({
    store: new Store(':memory:'),
    password: 'synthetic-static-owner',
    provider: {
      name: 'fake',
      generate: async () => {
        throw Error('No inference');
      },
    },
  });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  t.after(() => app.close());
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const shell = await fetch(base + '/');
  assert.equal(shell.status, 200);
  const html = await shell.text();
  const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^\"]+)"/g)].map((m) => m[1]);
  assert.ok(assets.some((a) => a.endsWith('.js')));
  assert.ok(assets.some((a) => a.endsWith('.css')));
  for (const path of assets) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), path.endsWith('.js') ? /javascript/ : /css/);
    assert.match(response.headers.get('content-security-policy'), /script-src 'self'/);
  }
  for (const path of [
    '/frontend/main.ts',
    '/app/server.ts',
    '/shared/contracts.ts',
    '/node_modules/vue/package.json',
    '/@vite/client',
    '/data/storychat/storychat.sqlite',
    '/assets/../../app/server.ts',
    '/assets/missing.js',
  ])
    assert.equal((await fetch(base + path)).status, 404, path);
  assert.doesNotMatch(html, /synthetic-static-owner|frontend\/main\.ts/);
});
