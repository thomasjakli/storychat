const originalFetch = self.fetch.bind(self);
let recognizer;
self.onmessage = async ({ data }) => {
  const { id, action, audio, language } = data;
  try {
    if (action === 'load') {
      const began = performance.now();
      const { pipeline, env } = await import('/speech-assets/runtime/transformers.min.js');
      env.allowRemoteModels = false;
      env.allowLocalModels = true;
      env.localModelPath = '/speech-assets/models/';
      env.useBrowserCache = false;
      env.useCustomCache = true;
      env.customCache = await caches.open('storychat-speech-v1');
      self.fetch = async (input, init) => {
        const url = new URL(typeof input === 'string' ? input : input.url, self.location.href);
        if (url.origin !== self.location.origin || !url.pathname.startsWith('/speech-assets/'))
          throw Error('External speech fetch refused');
        return (await env.customCache.match(url.href)) || originalFetch(input, init);
      };
      env.backends.onnx.wasm.wasmPaths = '/speech-assets/runtime/';
      env.backends.onnx.wasm.numThreads = 1;
      env.backends.onnx.wasm.proxy = false;
      recognizer = await pipeline('automatic-speech-recognition', 'whisper-tiny', {
        device: 'wasm',
        dtype: 'q8',
        progress_callback: (p) =>
          postMessage({ id, type: 'progress', stage: p.status, file: p.file }),
      });
      postMessage({ id, type: 'ready', milliseconds: performance.now() - began });
    } else if (action === 'transcribe') {
      if (!recognizer) throw Error('Model not loaded');
      const began = performance.now();
      const result = await recognizer(audio, {
        language: language === 'de' ? 'german' : 'english',
        task: 'transcribe',
        max_new_tokens: 128,
        return_timestamps: false,
      });
      postMessage({
        id,
        type: 'result',
        text: result.text,
        milliseconds: performance.now() - began,
      });
    }
  } catch {
    postMessage({
      id,
      type: 'error',
      message: 'Local recognition failed. Your audio was not uploaded.',
    });
  }
};
