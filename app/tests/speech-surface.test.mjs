import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplication } from '../server.ts';
import { Store } from '../store.ts';
import { readFile } from 'node:fs/promises';
test('speech feasibility surface is authenticated read-only and strict asset allowlist', async (t) => {
  const app = createApplication({
    store: new Store(':memory:'),
    password: 'synthetic-speech-owner',
    provider: {
      name: 'fake',
      generate: async () => {
        throw Error('No calls');
      },
    },
  });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  t.after(() => app.close());
  const url = 'http://127.0.0.1:' + app.server.address().port;
  assert.equal((await fetch(url + '/speech-spike/')).status, 401);
  assert.equal((await fetch(url + '/speech-assets/runtime/transformers.web.min.js')).status, 401);
  const login = await fetch(url + '/api/login', {
    method: 'POST',
    body: JSON.stringify({ password: 'synthetic-speech-owner' }),
  });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const request = (path, method = 'GET') => fetch(url + path, { method, headers: { cookie } });
  const page = await request('/speech-spike/');
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /worker-src 'self'/);
  assert.match(await page.text(), /speech/i);
  assert.equal((await request('/speech-assets/not-in-manifest')).status, 404);
  assert.equal((await request('/speech-spike/app.js', 'POST')).status, 405);
  const worker = await readFile(new URL('../../speech-spike/worker.js', import.meta.url), 'utf8');
  assert.match(worker, /allowRemoteModels\s*=\s*false/);
  assert.match(worker, /numThreads\s*=\s*1/);
  assert.doesNotMatch(worker, /SpeechRecognition|https:\/\//);
});
