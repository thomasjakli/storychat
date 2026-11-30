import test from 'node:test';
import assert from 'node:assert/strict';
import { createEpoch, parseRoute } from '../../shared/navigation.ts';
import { createApi } from '../../frontend/services/api.ts';
test('navigation and editor epochs reject late work after leave, close, or reopening', () => {
  const e = createEpoch();
  const old = e.capture();
  assert.equal(old(), true);
  e.invalidate();
  assert.equal(old(), false);
  const next = e.capture();
  assert.equal(next(), true);
  e.invalidate();
  assert.equal(next(), false);
});
test('hash routing preserves Unicode IDs and rejects malformed URI components', () => {
  assert.deepEqual(parseRoute('#story/a%20b'), { name: 'story', id: 'a b' });
  assert.deepEqual(parseRoute('#persona/%E2%9C%A6'), { name: 'persona', id: '✦' });
  assert.deepEqual(parseRoute('#story/%xx'), { name: 'stories' });
  assert.deepEqual(parseRoute('#unexpected'), { name: 'stories' });
});
test('late API response cannot cross a logout/session boundary', async () => {
  let complete;
  const api = createApi(
    () => {},
    () => new Promise((r) => (complete = r)),
  );
  const pending = api.request('/api/library');
  api.invalidate();
  complete(Response.json({ private: 'old session' }));
  await assert.rejects(pending, { code: 'stale_session' });
});
test('logout during JSON parsing also rejects the old response', async () => {
  let complete;
  const api = createApi(
    () => {},
    async () => ({ ok: true, json: () => new Promise((r) => (complete = r)) }),
  );
  const pending = api.request('/api/library');
  await new Promise((r) => setImmediate(r));
  api.invalidate();
  complete({ private: 'old session' });
  await assert.rejects(pending, { code: 'stale_session' });
});
test('API errors are allowlisted and unauthorized responses lock the UI', async () => {
  let locked = 0;
  const api = createApi(
    () => locked++,
    async () =>
      Response.json({ error: { code: 'capacity', message: 'SECRET_SENTINEL' } }, { status: 409 }),
  );
  await assert.rejects(
    api.request('/api/media'),
    (e) =>
      e.code === 'capacity' &&
      e.status === 409 &&
      e.message.includes('storage is full') &&
      !e.message.includes('SECRET'),
  );
  const auth = createApi(
    () => locked++,
    async () => Response.json({ error: { code: 'unauthorized' } }, { status: 401 }),
  );
  await assert.rejects(auth.request('/api/library'));
  assert.equal(locked, 1);
});

test('stale unauthorized JSON cannot lock a newly opened session', async () => {
  let complete;
  let locks = 0;
  const api = createApi(
    () => locks++,
    async (path) =>
      path === '/api/old'
        ? { ok: false, status: 401, json: () => new Promise((resolve) => (complete = resolve)) }
        : Response.json({ authenticated: true }),
  );
  const old = api.request('/api/old');
  await new Promise((resolve) => setImmediate(resolve));
  api.invalidate();
  assert.deepEqual(await api.request('/api/session'), { authenticated: true });
  complete({ error: { code: 'unauthorized' } });
  await assert.rejects(old, { code: 'stale_session' });
  assert.equal(locks, 0);
});
