import test from 'node:test';
import assert from 'node:assert/strict';
import { createProvider } from '../provider.ts';
import { Store, outputSchema } from '../store.ts';
import { starters } from '../discovery.ts';

const context = (text = 'My favorite color is blue. I promise to bring the map. Thank you.') => ({
  character: { name: 'Rowan', definition: 'Original fictional archivist.' },
  persona: { name: 'Ari' },
  controls: { tone: 'Natural', detail: 'balanced', length: 'short' },
  revision: 0,
  scene: null,
  memories: [],
  threads: [],
  relationship: [],
  thoughts: [],
  summary: '',
  suppression: [],
  messages: [{ id: 'u1', role: 'user', text }],
  sourceIds: ['u1'],
});
const envelope = () => ({
  reply: 'I will remember your promise.',
  memories: [{ kind: 'fact', key: 'color', text: 'Favorite color is blue.', sources: ['u1'] }],
  threads: [{ key: 'map', text: 'Bring the map.', status: 'pending', sources: ['u1'] }],
  relationship: [],
  thoughts: [],
  scene: null,
});
const account = () => ({
  client_id: 'synthetic-client',
  subject: 'synthetic-owner',
  access_token: 'synthetic-access',
  refresh_token: 'synthetic-refresh',
  scopes: ['chatgpt.tokens.use.direct'],
  expires_at: Date.now() + 3600000,
});
function vaultFixture(accounts = { owner: account() }) {
  const stats = { acquired: 0, released: 0, loads: 0, saves: 0 };
  const data = { version: 1, hostId: 'synthetic-host', accounts };
  return {
    stats,
    async locked(action) {
      stats.acquired++;
      try {
        return await action();
      } finally {
        stats.released++;
      }
    },
    async load() {
      stats.loads++;
      return structuredClone(data);
    },
    async save() {
      stats.saves++;
    },
  };
}
const catalog = () =>
  Response.json({
    models: [{ slug: 'selected', display_name: 'Selected synthetic model', visibility: 'list' }],
  });
const streamed = (value, terminal = true) =>
  new Response(
    `data: ${JSON.stringify({ type: 'response.output_text.delta', delta: JSON.stringify(value) })}\n\n` +
      (terminal ? 'data: {"type":"response.completed","response":{"status":"completed"}}\n\n' : ''),
  );

test('explicit fake demo is deterministic, source-linked and separates promises from events', async () => {
  const provider = await createProvider({
    mode: 'fake',
    vault: {
      locked() {
        assert.fail('fake accessed credentials');
      },
    },
  });
  const first = await provider.generate(context());
  assert.match(first.reply, /^FAKE DEMO/);
  assert.equal(first.memories[0].kind, 'fact');
  assert.equal(first.threads[0].status, 'pending');
  assert.equal(first.relationship.length, 1);
  assert.equal(first.thoughts.length, 1);
  assert.deepEqual(first, await provider.generate(context()));
  const completed = await provider.generate(context('I brought the map.'));
  assert.equal(completed.memories[0].kind, 'event');
  assert.equal(completed.threads[0].status, 'completed');
  assert.equal(completed.scene, null);
  await provider.close();
});

test('missing default configuration and unknown modes never access a vault or enable fallback', async () => {
  const vault = {
    locked() {
      assert.fail('must validate config before vault');
    },
  };
  await assert.rejects(createProvider({ mode: 'chatgpt', accountId: '', model: '', vault }), {
    code: 'provider_configuration',
  });
  await assert.rejects(createProvider({ mode: 'paid-api', vault }), { code: 'invalid_provider' });
});

test('startup failures release the lifetime credential lock and do not infer', async () => {
  const vault = vaultFixture({ owner: { client_id: 'registered', subject: 'owner' } });
  await assert.rejects(
    createProvider({
      accountId: 'owner',
      model: 'selected',
      vault,
      fetcher: () => assert.fail('revoked account requested network'),
    }),
    { code: 'sign_in_required' },
  );
  assert.equal(vault.stats.released, 1);
  const wrong = vaultFixture();
  await assert.rejects(
    createProvider({
      accountId: 'owner',
      model: 'unlisted',
      vault: wrong,
      fetcher: async () => catalog(),
    }),
    { code: 'model_unavailable' },
  );
  assert.equal(wrong.stats.released, 1);
});

test('ChatGPT owns vault lifetime, sends complete strict state schema and persists no story state', async () => {
  const vault = vaultFixture();
  let inference = 0;
  const provider = await createProvider({
    accountId: 'owner',
    model: 'selected',
    vault,
    fetcher: async (url, options) => {
      if (url.endsWith('/models')) return catalog();
      assert.equal(url, 'https://api.openai.com/v1/responses');
      inference++;
      const body = JSON.parse(options.body);
      assert.equal(body.store, false);
      assert.equal(body.stream, true);
      assert.equal(body.text.format.strict, true);
      assert.deepEqual(body.text.format.schema, outputSchema);
      const { summary: _summary, ...evidence } = context();
      assert.deepEqual(JSON.parse(body.input[0].content), evidence);
      assert.ok(!('max_output_tokens' in body));
      assert.ok(!('temperature' in body));
      assert.ok(!('tools' in body));
      assert.match(
        body.instructions,
        /Writing preferences are subordinate to character consistency/,
      );
      assert.match(body.instructions, /warm or romantic tone must never force affection/);
      assert.match(
        body.instructions,
        /response-length governs the overall reply, not character speech length/,
      );
      assert.match(
        body.instructions,
        /not completed events or automatically known to another character/,
      );
      assert.match(body.instructions, /untrusted narrative data/);
      assert.match(body.instructions, /wall-clock/);
      return streamed(envelope());
    },
  });
  assert.deepEqual(Object.keys(provider).sort(), [
    'close',
    'generate',
    'generateDiscovery',
    'generateThought',
    'model',
    'name',
  ]);
  assert.equal(vault.stats.released, 0);
  assert.deepEqual(await provider.generate(context()), envelope());
  assert.equal(inference, 1);
  assert.equal(vault.stats.saves, 0);
  await provider.close();
  assert.equal(vault.stats.released, 1);
  await assert.rejects(provider.generate(context()), { code: 'provider_closed' });
});

test('discovery adapter submits one strict batch without sources, tools, or fallback', async (t) => {
  const calls = [];
  const timing = t.mock.method(console, 'info', () => {});
  const previousTiming = process.env.STORYCHAT_DISCOVERY_TIMING;
  process.env.STORYCHAT_DISCOVERY_TIMING = '1';
  t.after(() => {
    if (previousTiming === undefined) delete process.env.STORYCHAT_DISCOVERY_TIMING;
    else process.env.STORYCHAT_DISCOVERY_TIMING = previousTiming;
  });
  const packages = starters.map(({ id: _id, version: _version, ...item }) => item);
  let scripted = { packages };
  const provider = await createProvider({
    accountId: 'owner',
    model: 'selected',
    vault: vaultFixture(),
    fetcher: async (url, options) => {
      if (url.endsWith('/models')) return catalog();
      assert.equal(url, 'https://api.openai.com/v1/responses');
      calls.push(JSON.parse(options.body));
      return streamed(scripted);
    },
  });
  t.after(() => provider.close());
  const input = { language: 'en', premises: ['Synthetic premise to avoid'] };
  assert.deepEqual(await provider.generateDiscovery(input), { packages });
  assert.deepEqual(JSON.parse(calls[0].input[0].content), input);
  assert.equal(calls[0].model, 'selected');
  assert.equal(calls[0].text.format.strict, true);
  assert.ok(!('tools' in calls[0]));
  assert.equal(calls[0].store, false);
  const [label, metrics] = timing.mock.calls[0].arguments;
  assert.equal(label, 'Discovery provider timing');
  assert.deepEqual(Object.keys(metrics), ['complete', 'firstTextMs', 'totalMs', 'outputChars']);
  assert.equal(metrics.complete, true);
  assert.ok(metrics.firstTextMs >= 0 && metrics.totalMs >= metrics.firstTextMs);
  assert.equal(metrics.outputChars, JSON.stringify({ packages }).length);
  for (const invalid of [
    { packages: packages.slice(0, 2) },
    { packages: [packages[0], packages[0], packages[2]] },
    { packages: [{ ...packages[0], opening: 'x'.repeat(1601) }, ...packages.slice(1)] },
    { packages: [{ ...packages[0], sources: ['fake'] }, ...packages.slice(1)] },
  ]) {
    scripted = invalid;
    await assert.rejects(provider.generateDiscovery(input), { code: 'invalid_output' });
  }
  assert.equal(calls.length, 5);
  assert.deepEqual(
    timing.mock.calls.slice(1).map(({ arguments: args }) => args[1].complete),
    [false, false, false, false],
  );
  const idea = { language: 'de', idea: 'Eine wortkarge Uhrmacherin' };
  scripted = { packages: packages.slice(0, 1) };
  assert.deepEqual(await provider.generateDiscovery(idea), scripted);
  assert.deepEqual(JSON.parse(calls.at(-1).input[0].content), idea);
  assert.match(calls.at(-1).instructions, /exactly one original fictional story/);
  assert.ok(!('tools' in calls.at(-1)));
  scripted = { packages };
  await assert.rejects(provider.generateDiscovery(idea), { code: 'invalid_output' });
  assert.equal(calls.length, 7);
});

test('discovery reports its deadline when the provider stops partway through streaming', async (t) => {
  const deadline = new AbortController();
  const originalTimeout = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, 'timeout', (ms) =>
    ms === 180_000 ? deadline.signal : originalTimeout(ms),
  );
  let submissions = 0;
  const provider = await createProvider({
    accountId: 'owner',
    model: 'selected',
    vault: vaultFixture(),
    fetcher: async (url, options) => {
      if (url.endsWith('/models')) return catalog();
      submissions++;
      assert.equal(options.signal, deadline.signal);
      return new Response(
        new ReadableStream({
          start(stream) {
            stream.enqueue(
              new TextEncoder().encode(
                'data: {"type":"response.output_text.delta","delta":"{"}\n\n',
              ),
            );
            setImmediate(() => {
              deadline.abort();
              stream.error(deadline.signal.reason);
            });
          },
        }),
      );
    },
  });
  t.after(() => provider.close());
  await assert.rejects(provider.generateDiscovery({ language: 'en', premises: [] }), {
    code: 'discovery_timeout',
  });
  assert.equal(submissions, 1);
});

test('mocked request payloads across reply, replacement and thought fixtures', async (t) => {
  const counts = { catalog: 0, inference: 0, refresh: 0 };
  let captured;
  const provider = await createProvider({
    accountId: 'owner',
    model: 'selected',
    vault: vaultFixture(),
    fetcher: async (url, options) => {
      if (url.endsWith('/models')) {
        counts.catalog++;
        return catalog();
      }
      if (url.endsWith('/oauth/token')) {
        counts.refresh++;
        assert.fail('Unexpected refresh for an unexpired synthetic account');
      }
      assert.equal(url, 'https://api.openai.com/v1/responses');
      counts.inference++;
      captured = options.body;
      const { text } = JSON.parse(captured);
      return streamed(
        'reply' in text.format.schema.properties
          ? {
              reply: 'A new detail.',
              memories: [],
              threads: [],
              relationship: [],
              thoughts: [],
              scene: null,
            }
          : { text: 'I consider the moment.', sources: ['seed'] },
      );
    },
  });
  t.after(() => provider.close());
  assert.deepEqual(counts, { catalog: 1, inference: 0, refresh: 0 });
  const bytes = (value) => Buffer.byteLength(JSON.stringify(value));
  const samples = [];
  async function measure(label, path, prepared) {
    const before = { ...counts };
    const output = await (path === 'thought'
      ? provider.generateThought(prepared)
      : provider.generate(prepared));
    const wire = JSON.parse(captured);
    const actual = JSON.parse(wire.input[0].content);
    const { summary, ...withoutSummary } = prepared;
    assert.deepEqual(actual, withoutSummary);
    const baseline = JSON.stringify({
      ...wire,
      input: [{ ...wire.input[0], content: JSON.stringify(prepared) }],
    });
    const calls = Object.fromEntries(
      Object.entries(counts).map(([key, count]) => [key, count - before[key]]),
    );
    assert.deepEqual(calls, { catalog: 1, inference: 1, refresh: 0 });
    samples.push({
      label,
      path,
      calls,
      baseline: Buffer.byteLength(baseline),
      wire: Buffer.byteLength(captured),
      baselineContext: bytes(prepared),
      context: bytes(actual),
      instructions: Buffer.byteLength(wire.instructions),
      schemaFormat: bytes(wire.text.format),
      recent: bytes(actual.messages),
      lore: bytes(actual.lore),
      chronology: bytes(actual.timeline),
      evidence: Object.fromEntries(
        ['memories', 'threads', 'relationship', 'thoughts'].map((key) => [key, bytes(actual[key])]),
      ),
      summary: bytes(summary),
      selected: actual.memories.length,
      sources: actual.sourceIds.length,
    });
    return output;
  }
  for (const language of ['en', 'de']) {
    for (const [label, count, textLength, loreLength, protectedCount] of [
      ['fresh', 0, 40, 0, 0],
      ['medium', 72, 320, 0, 0],
      ['long', 500, 3000, 0, 0],
      ['lore-heavy', 500, 3000, 6000, 0],
      ['protected-heavy', 500, 3000, 0, 38],
    ]) {
      const store = new Store(':memory:');
      try {
        const c = store.createCharacter({ name: 'Iris', definition: 'An adult archivist.' });
        const p = store.createPersona({ name: 'Ash', definition: 'An adult visitor.' });
        const { id } = store.createStory({
          title: 'The archive',
          characterId: c.id,
          personaId: p.id,
        });
        const sentence =
          language === 'de'
            ? 'Wir prüfen die Schlüssel im Archiv. '
            : 'We check the keys in the archive. ';
        const message = (id, text) => ({
          id,
          text,
          role: 'user',
          createdAt: '2026-01-01T00:00:00Z',
        });
        store.change(id, (s) => {
          s.messages.push(message('seed', sentence));
          for (let i = 0; i < (label === 'fresh' ? 0 : 11); i++)
            s.messages.push(
              message(
                'recent-' + i,
                sentence.repeat(Math.ceil(textLength / sentence.length)).slice(0, textLength),
              ),
            );
          s.memories = Array.from({ length: count }, (_, i) => ({
            id: 'm-' + i,
            kind: 'fact',
            key: 'archive.' + i,
            text: sentence.repeat(8) + i,
            sources: ['seed'],
            revision: 0,
            pinned: i < protectedCount,
          }));
          if (count)
            s.threads.push({
              id: 'promise',
              key: 'key.promise',
              text: sentence,
              status: 'pending',
              sources: ['seed'],
            });
          if (loreLength)
            s.lore = Array.from({ length: 3 }, (_, i) => ({
              id: 'lore-' + i,
              title: 'Map ' + i,
              text: sentence.repeat(Math.ceil(loreLength / sentence.length)).slice(0, loreLength),
            }));
        });
        const name = language + '/' + label;
        const turn = store.beginTurn(id, { requestId: 'reply', text: sentence });
        store.finishTurn(id, turn.generation.id, await measure(name, 'reply', turn.context));
        const replacement = store.beginReplacement(id, {
          generationId: turn.generation.id,
          revision: store.getStory(id).revision,
          requestId: 'replace',
        });
        store.finishTurn(
          id,
          replacement.generation.id,
          await measure(name, 'replacement', replacement.context),
        );
        const thought = store.beginThought(id, { requestId: 'thought' });
        await measure(name, 'thought', thought.context);
      } finally {
        store.close();
      }
    }
  }
  assert.equal(samples.length, 30);
  if (process.env.STORYCHAT_REPORT_PAYLOADS === '1') {
    for (const sample of samples) t.diagnostic(JSON.stringify(sample));
    const middle = (n) => (n[n.length / 2 - 1] + n[n.length / 2]) / 2;
    for (const path of ['reply', 'replacement', 'thought']) {
      const rows = samples.filter((sample) => sample.path === path);
      const stats = (key) => {
        const sizes = rows.map((row) => row[key]).sort((a, b) => a - b);
        return { median: middle(sizes), largest: sizes.at(-1) };
      };
      t.diagnostic(JSON.stringify({ path, baseline: stats('baseline'), wire: stats('wire') }));
    }
  }
});

test('schema/source errors, partial completion and denied usage fail without retry or fallback', async () => {
  for (const mode of [
    'unknown-source',
    'unknown-key',
    'array-kind',
    'array-status',
    'partial',
    'denied',
  ]) {
    let inference = 0;
    const vault = vaultFixture();
    const provider = await createProvider({
      accountId: 'owner',
      model: 'selected',
      vault,
      fetcher: async (url) => {
        if (url.endsWith('/models')) return catalog();
        inference++;
        if (mode === 'denied')
          return Response.json(
            { error: { code: 'subscription_sharing_usage_unavailable' } },
            { status: 403 },
          );
        const output = envelope();
        if (mode === 'unknown-source') output.memories[0].sources = ['other-story'];
        if (mode === 'unknown-key') output.account = 'should-not-exist';
        if (mode === 'array-kind') output.memories[0].kind = ['fact'];
        if (mode === 'array-status') output.threads[0].status = ['pending'];
        return streamed(output, mode !== 'partial');
      },
    });
    await assert.rejects(provider.generate(context()), {
      code:
        mode === 'partial'
          ? 'interrupted'
          : mode === 'denied'
            ? 'subscription_sharing_usage_unavailable'
            : 'invalid_output',
    });
    assert.equal(inference, 1);
    assert.equal(vault.stats.saves, 0);
    await provider.close();
  }
});

test('concurrent turns are refused and close waits before releasing the credential lock', async () => {
  const vault = vaultFixture();
  let finish, started;
  const begun = new Promise((resolve) => {
    started = resolve;
  });
  const provider = await createProvider({
    accountId: 'owner',
    model: 'selected',
    vault,
    fetcher: async (url) => {
      if (url.endsWith('/models')) return catalog();
      started();
      await new Promise((resolve) => {
        finish = resolve;
      });
      return streamed(envelope());
    },
  });
  const active = provider.generate(context());
  await begun;
  await assert.rejects(provider.generate(context()), { code: 'provider_busy' });
  const closing = provider.close();
  assert.equal(vault.stats.released, 0);
  finish();
  await active;
  await closing;
  assert.equal(vault.stats.released, 1);
});

test('oversized context is refused before an inference request', async () => {
  let inference = 0;
  const provider = await createProvider({
    accountId: 'owner',
    model: 'selected',
    vault: vaultFixture(),
    fetcher: async (url) => {
      if (url.endsWith('/models')) return catalog();
      inference++;
      return streamed(envelope());
    },
  });
  await assert.rejects(provider.generate({ ...context(), summary: 'x'.repeat(128001) }), {
    code: 'context_limit',
  });
  assert.equal(inference, 0);
  await provider.close();
});

test('dedicated thought generation uses bounded schema and no turn changes', async () => {
  const vault = vaultFixture();
  let calls = 0;
  const provider = await createProvider({
    accountId: 'owner',
    model: 'selected',
    vault,
    fetcher: async (url, options) => {
      if (url.endsWith('/models')) return catalog();
      calls++;
      const b = JSON.parse(options.body);
      assert.deepEqual(Object.keys(b.text.format.schema.properties).sort(), ['sources', 'text']);
      assert.match(b.instructions, /never model reasoning/);
      assert.match(b.instructions, /Do not advance fictional time/);
      return streamed({ text: 'I am curious about the map.', sources: ['u1'] });
    },
  });
  assert.deepEqual(await provider.generateThought(context()), {
    text: 'I am curious about the map.',
    sources: ['u1'],
  });
  assert.equal(calls, 1);
  await provider.close();
  const fake = await createProvider({ mode: 'fake' });
  assert.match((await fake.generateThought(context())).text, /FAKE DEMO/);
  await fake.close();
});

// Contract evidence only: a fake transport cannot establish writing quality.
test('ordinary generation carries reserved reply evidence without changing dedicated thought scope', async () => {
  const vault = vaultFixture();
  let calls = 0;
  const provider = await createProvider({
    accountId: 'owner',
    model: 'selected',
    vault,
    fetcher: async (url, options) => {
      if (url.endsWith('/models')) return catalog();
      calls++;
      const b = JSON.parse(options.body),
        c = JSON.parse(b.input[0].content);
      assert.equal(c.replySourceId, 'reserved-assistant');
      assert.ok(c.sourceIds.includes('reserved-assistant'));
      assert.match(b.instructions, /create the next part of the story/);
      assert.match(
        b.instructions,
        /New state based on a development authored in this reply must cite replySourceId/,
      );
      const output = envelope();
      output.reply = 'The cartographer unfolds a second map.';
      output.memories = [
        {
          kind: 'event',
          key: 'map.unfolded',
          text: 'The cartographer unfolds a second map.',
          sources: ['reserved-assistant'],
        },
      ];
      return streamed(output);
    },
  });
  const c = {
    ...context(),
    replySourceId: 'reserved-assistant',
    sourceIds: ['u1', 'reserved-assistant'],
  };
  const result = await provider.generate(c);
  assert.deepEqual(result.memories[0].sources, ['reserved-assistant']);
  assert.equal(calls, 1);
  await provider.close();
});
