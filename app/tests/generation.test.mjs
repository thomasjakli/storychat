import test from 'node:test';
import assert from 'node:assert/strict';
import { createGenerationQueue } from '../generation.ts';
test('generation queue bounds inference, commits once, and records failures without retries', async () => {
  const queue = createGenerationQueue(() => 'provider_unavailable');
  let release,
    calls = 0,
    commits = 0;
  const gate = new Promise((r) => (release = r));
  queue.start(
    async () => {
      calls++;
      await gate;
      return 'validated';
    },
    (output) => {
      assert.equal(output, 'validated');
      commits++;
    },
    () => assert.fail('Unexpected failure'),
  );
  assert.equal(queue.active, true);
  assert.throws(
    () =>
      queue.start(
        async () => {},
        () => {},
        () => {},
      ),
    { code: 'conflict' },
  );
  release();
  await Promise.all([...queue.jobs]);
  assert.equal(queue.active, false);
  assert.equal(calls, 1);
  assert.equal(commits, 1);
  let code;
  queue.start(
    async () => {
      throw Error('SECRET_SENTINEL');
    },
    () => assert.fail('Must not commit'),
    (value) => (code = value),
  );
  await Promise.all([...queue.jobs]);
  assert.equal(code, 'provider_unavailable');
  assert.equal(queue.active, false);
});
test('failure persistence errors produce safe diagnostics and release the generation slot', async (t) => {
  const original = console.error,
    logs = [];
  console.error = (...args) => logs.push(args.join(' '));
  t.after(() => (console.error = original));
  const queue = createGenerationQueue(() => 'generation_failed');
  queue.start(
    async () => {
      throw Error('PRIVATE_STORY');
    },
    () => {},
    () => {
      throw Object.assign(Error('PRIVATE_CREDENTIAL'), { code: 'SQLITE_IOERR' });
    },
  );
  await Promise.all([...queue.jobs]);
  assert.equal(queue.active, false);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /persist generation failure/);
  assert.doesNotMatch(logs[0], /PRIVATE/);
});
