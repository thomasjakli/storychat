import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { webcrypto, createHash } from 'node:crypto';
const script = readFileSync(new URL('../../speech-spike/app.js', import.meta.url), 'utf8');
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
};
async function fixture({ cacheFilled = true, hashGate, closeGate } = {}) {
  const bytes = new Uint8Array([1, 2, 3]),
    file = {
      path: 'models/tiny.bin',
      bytes: 3,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    };
  const controls = new Map(),
    requests = [],
    workers = [],
    audioNodes = [],
    contexts = [],
    mic = [];
  let puts = 0;
  const element = (id) => {
    if (!controls.has(id))
      controls.set(id, {
        value: id === 'ui' || id === 'language' ? 'en' : '',
        disabled: ['record', 'stop'].includes(id),
        firstChild: { nodeType: 3, textContent: '' },
        files: [],
        click() {
          return this.onclick?.();
        },
      });
    return controls.get(id);
  };
  const cache = {
    async match() {
      return cacheFilled ? new Response(bytes) : undefined;
    },
    async put() {
      puts++;
    },
  };
  class Worker {
    constructor() {
      workers.push(this);
    }
    postMessage(data) {
      this.sent ??= [];
      this.sent.push(data);
    }
    terminate() {
      this.terminated = true;
    }
  }
  class AudioContext {
    constructor() {
      contexts.push(this);
      this.sampleRate = 16000;
      this.audioWorklet = { addModule: async () => {} };
    }
    createMediaStreamSource() {
      return { connect() {} };
    }
    async close() {
      this.closed = true;
      if (closeGate) await closeGate.promise;
    }
  }
  class AudioWorkletNode {
    constructor() {
      this.port = {};
      audioNodes.push(this);
    }
    connect() {}
    disconnect() {
      this.disconnected = true;
    }
  }
  const env = vm.createContext({
    console,
    Uint8Array,
    Float32Array,
    Blob,
    Response,
    AbortController,
    URL,
    Error,
    Math,
    Worker,
    AudioContext,
    AudioWorkletNode,
    crypto: {
      subtle: {
        async digest(...args) {
          if (hashGate) await hashGate.promise;
          return webcrypto.subtle.digest(...args);
        },
      },
    },
    document: { getElementById: element, documentElement: {}, addEventListener() {} },
    window: { addEventListener() {} },
    navigator: {
      mediaDevices: {
        getUserMedia() {
          const d = deferred();
          mic.push(d);
          return d.promise;
        },
      },
    },
    caches: { open: async () => cache, delete: async () => true },
    fetch: async (url) => {
      requests.push(url);
      return url === '/speech-spike/assets.json'
        ? { json: async () => ({ engine: 'fake-test', model: 'synthetic', files: [file] }) }
        : new Response(bytes);
    },
    setTimeout: () => 1,
    clearTimeout() {},
  });
  await vm.runInContext('(async()=>{' + script + '})()', env);
  return {
    element,
    workers,
    mic,
    audioNodes,
    contexts,
    requests,
    puts: () => puts,
    async load() {
      await element('load').onclick();
      const w = workers.at(-1);
      w.onmessage({ data: { id: w.sent[0].id, type: 'ready', milliseconds: 1 } });
      return w;
    },
  };
}
const stream = () => {
  const track = {
    stopped: 0,
    stop() {
      this.stopped++;
    },
  };
  return { track, getTracks: () => [track] };
};
test('QA local speech prevents duplicate permission requests and stops cancelled late microphone streams', async () => {
  const f = await fixture();
  const worker = await f.load();
  const first = f.element('record').onclick(),
    second = f.element('record').onclick();
  assert.equal(f.mic.length, 1);
  await second;
  await f.element('cancel').onclick();
  const late = stream();
  f.mic[0].resolve(late);
  await first;
  assert.equal(late.track.stopped, 1);
  assert.equal(f.audioNodes.length, 0);
  assert.equal(worker.sent.filter((m) => m.action === 'transcribe').length, 0);
  assert.equal(f.element('result').value, '');
});
test('QA cancelled local model download cannot write cache after delayed checksum', async () => {
  const gate = deferred(),
    f = await fixture({ cacheFilled: false, hashGate: gate });
  const downloading = f.element('download').onclick();
  await new Promise((r) => setImmediate(r));
  await f.element('cancel').onclick();
  gate.resolve();
  await downloading;
  assert.equal(f.puts(), 0);
  assert.ok(f.requests.every((url) => url.startsWith('/speech-')));
  assert.match(f.element('status').textContent, /cancelled/i);
});
test('QA cancellation while stopping discards samples and stale worker results without any send', async () => {
  const closeGate = deferred(),
    f = await fixture({ closeGate });
  const w = await f.load(),
    record = f.element('record').onclick(),
    live = stream();
  f.mic[0].resolve(live);
  await record;
  f.audioNodes[0].port.onmessage({ data: new Float32Array([0.1, 0.2]) });
  const stop = f.element('stop').onclick();
  await f.element('cancel').onclick();
  closeGate.resolve();
  await stop;
  assert.ok(live.track.stopped >= 1);
  assert.equal(w.sent.filter((m) => m.action === 'transcribe').length, 0);
  w.onmessage({ data: { id: w.sent[0].id, type: 'result', text: 'Stale private words' } });
  assert.equal(f.element('result').value, '');
  assert.deepEqual(f.requests, ['/speech-spike/assets.json']);
});
test('QA overlapping model loads create only the current worker', async () => {
  const gate = deferred(),
    f = await fixture({ hashGate: gate });
  const first = f.element('load').onclick(),
    second = f.element('load').onclick();
  await new Promise((r) => setImmediate(r));
  gate.resolve();
  await Promise.all([first, second]);
  assert.equal(f.workers.length, 1);
  assert.equal(f.workers[0].sent[0].action, 'load');
});
