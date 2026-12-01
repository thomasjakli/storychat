import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Store } from '../store.ts';
import { createApplication } from '../server.ts';
const password = 'synthetic-installed-owner';
async function fixture(t) {
  let calls = 0;
  const app = createApplication({
    store: new Store(':memory:'),
    password,
    provider: {
      name: 'fake',
      generate: async () => {
        calls++;
        throw Error('Unexpected inference');
      },
    },
  });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  const port = app.server.address().port;
  return {
    calls: () => calls,
    request(path, { method = 'GET', headers = {}, body } = {}) {
      return new Promise((resolve, reject) => {
        const req = http.request({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
          let text = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => (text += chunk));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
        });
        req.on('error', reject);
        req.end(body);
      });
    },
  };
}
const navigation = {
  'Sec-Fetch-Site': 'cross-site',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Dest': 'document',
};
test('installed launcher cross-site document navigation opens only the public shell', async (t) => {
  const f = await fixture(t);
  for (const path of ['/', '/index.html', '/?source=homescreen']) {
    const r = await f.request(path, { headers: navigation });
    assert.equal(r.status, 200, path);
    assert.match(r.headers['content-type'], /text\/html/);
    assert.match(r.text, /id="app"/);
    assert.doesNotMatch(r.text, /synthetic-installed-owner/);
  }
  assert.equal(f.calls(), 0);
});
test('launcher exception preserves API, subresource, origin and Host boundaries', async (t) => {
  const f = await fixture(t);
  for (const path of [
    '/api/session',
    '/api/library',
    '/api/export',
    '/health',
    '/app.js',
    '/icon-192.png',
    '/speech-spike/',
  ]) {
    assert.equal((await f.request(path, { headers: navigation })).status, 403, path);
  }
  for (const overrides of [
    { 'Sec-Fetch-Mode': 'cors' },
    { 'Sec-Fetch-Dest': 'iframe' },
    { 'Sec-Fetch-Dest': 'empty' },
    { 'Sec-Fetch-Mode': 'no-cors' },
  ])
    assert.equal((await f.request('/', { headers: { ...navigation, ...overrides } })).status, 403);
  for (const Origin of ['null', 'https://unrelated.example', 'android-app://com.android.chrome'])
    assert.equal(
      (await f.request('/', { headers: { ...navigation, Origin } })).status,
      403,
      Origin,
    );
  assert.equal(
    (await f.request('/', { headers: { ...navigation, Host: 'unrelated.example' } })).status,
    403,
  );
  assert.equal(
    (
      await f.request('/api/login', {
        method: 'POST',
        headers: { ...navigation, 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
    ).status,
    403,
  );
  assert.equal((await f.request('/', { method: 'POST', headers: navigation })).status, 403);
  assert.equal((await f.request('/api/library')).status, 401);
  assert.equal((await f.request('/app.js')).status, 404);
  assert.equal(f.calls(), 0);
});
