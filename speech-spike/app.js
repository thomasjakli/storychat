const $ = (id) => document.getElementById(id),
  cacheName = 'storychat-speech-v1';
let worker,
  request = 0,
  stream,
  context,
  capture,
  timer,
  chunks = [],
  downloadController;
let loaded = false,
  deadline;
function timeLimit(ms, job) {
  clearTimeout(deadline);
  deadline = setTimeout(() => {
    request++;
    worker?.terminate();
    worker = null;
    loaded = false;
    $('record').disabled = true;
    status('Local engine failure');
  }, ms);
}
const statusDe = {
  'Not loaded.': 'Nicht geladen.',
  'Cancelled. Load recognizer to start again.': 'Abgebrochen. Erkennung zum Neustart laden.',
  'Model cached. Load recognizer next.': 'Modell gespeichert. Jetzt Erkennung laden.',
  'Download failed or cancelled. Retry explicitly; no remote fallback.':
    'Download fehlgeschlagen oder abgebrochen. Erneut versuchen; kein Cloud-Ersatz.',
  'Model cache removed.': 'Modellspeicher entfernt.',
  'Worker failed; no remote fallback.': 'Lokale Erkennung fehlgeschlagen; kein Cloud-Ersatz.',
  'Ready.': 'Bereit.',
  'Review the result. Nothing was sent.': 'Ergebnis prüfen. Es wurde nichts gesendet.',
  'Local engine failure': 'Lokale Erkennung fehlgeschlagen.',
  'Loading local model…': 'Lokales Modell wird geladen…',
  'Complete verified model download required.':
    'Vollständig geprüfter Modelldownload erforderlich.',
  'Transcribing on this device…': 'Transkription auf diesem Gerät…',
  'Recording. Audio stays in memory.': 'Aufnahme. Audio bleibt im Arbeitsspeicher.',
  'Microphone unavailable or permission denied.':
    'Mikrofon nicht verfügbar oder Zugriff verweigert.',
  'No audio captured.': 'Kein Audio aufgenommen.',
  'Use a short original WAV fixture, at most 15 seconds.':
    'Eine eigene WAV-Testdatei mit maximal 15 Sekunden verwenden.',
  'Local recognition failed. Your audio was not uploaded.':
    'Lokale Erkennung fehlgeschlagen. Audio wurde nicht hochgeladen.',
};
let statusText = 'Not loaded.';
const messages = {
  en: {
    download: 'Download local speech model',
    remove: 'Remove model from this browser',
    load: 'Load local recognizer',
    record: 'Record (maximum 15 seconds)',
    stop: 'Stop and transcribe',
    cancel: 'Cancel / discard',
  },
  de: {
    download: 'Lokales Sprachmodell herunterladen',
    remove: 'Modell aus diesem Browser entfernen',
    load: 'Lokale Erkennung laden',
    record: 'Aufnehmen (maximal 15 Sekunden)',
    stop: 'Stoppen und transkribieren',
    cancel: 'Abbrechen / verwerfen',
  },
};
function status(text) {
  statusText = text;
  $('status').textContent = $('ui').value === 'de' ? statusDe[text] || text : text;
}
const staticCopy = {
  heading: ['Local speech feasibility', 'Lokale Spracherkennung testen'],
  intro: [
    'Experimental, not yet accepted on Android Firefox or Chrome. No audio upload or cloud recognition. Short recordings stay in memory. Review the result; this page never sends a story message.',
    'Experimentell, noch nicht auf Android Firefox und Chrome abgenommen. Kein Audio-Upload und keine Cloud-Erkennung. Kurze Aufnahmen bleiben im Arbeitsspeicher. Ergebnis prüfen; diese Seite sendet keine Chatnachrichten.',
  ],
  'language-label': ['Recognition language', 'Erkennungssprache'],
  'fixture-label': [
    'Original synthetic WAV fixture (optional)',
    'Eigene synthetische WAV-Testdatei (optional)',
  ],
  'result-label': ['Review transcription', 'Transkription prüfen'],
  privacy: [
    'Audio and results are not saved by this page. Model assets may be evicted by your browser. Offline recognition is tested only after the page and recognizer are loaded. Close or hide the page to cancel.',
    'Audio und Ergebnisse werden nicht gespeichert. Der Browser kann Modelldateien entfernen. Offline-Erkennung wird erst nach dem Laden von Seite und Erkennung getestet. Schließen oder Ausblenden bricht ab.',
  ],
};
function translate() {
  for (const [id, values] of Object.entries(staticCopy)) {
    const node = $(id);
    if (node.firstChild?.nodeType === 3)
      node.firstChild.textContent = values[$('ui').value === 'de' ? 1 : 0];
  }
  for (const [k, v] of Object.entries(messages[$('ui').value])) $(k).textContent = v;
  document.documentElement.lang = $('ui').value;
  status(statusText);
}
$('ui').onchange = translate;
let manifest;
try {
  manifest = await (await fetch('/speech-spike/assets.json')).json();
  $('pack').textContent =
    `${manifest.engine} · ${manifest.model} · ${(manifest.files.reduce((s, f) => s + f.bytes, 0) / 1048576).toFixed(1)} MiB · EN/DE · model MIT; runtime Apache-2.0`;
} catch {
  status('Speech pack unavailable.');
}
async function digest(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
async function isReady() {
  if (!manifest) return false;
  const cache = await caches.open(cacheName);
  for (const file of manifest.files) {
    const r = await cache.match('/speech-assets/' + file.path);
    if (!r) return false;
    const b = await r.arrayBuffer();
    if (b.byteLength !== file.bytes || (await digest(b)) !== file.sha256) return false;
  }
  return true;
}
$('download').onclick = async () => {
  if (!manifest || downloadController) return;
  downloadController = new AbortController();
  const signal = downloadController.signal;
  try {
    const cache = await caches.open(cacheName);
    let done = 0;
    for (const file of manifest.files) {
      if (signal.aborted) throw Error('Cancelled');
      const url = '/speech-assets/' + file.path;
      let r = await cache.match(url);
      let bytes = r ? await r.arrayBuffer() : null;
      if (!bytes || bytes.byteLength !== file.bytes || (await digest(bytes)) !== file.sha256) {
        r = await fetch(url, { signal, redirect: 'error' });
        if (!r.ok) throw Error('Download failed');
        const reader = r.body.getReader(),
          parts = [];
        let size = 0;
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          size += part.value.length;
          if (size > file.bytes) {
            await reader.cancel();
            throw Error('Oversized asset');
          }
          parts.push(part.value);
        }
        bytes = await new Blob(parts).arrayBuffer();
        if (bytes.byteLength !== file.bytes || (await digest(bytes)) !== file.sha256)
          throw Error('Asset checksum mismatch');
        if (signal.aborted) throw Error('Cancelled');
        await cache.put(
          url,
          new Response(bytes, {
            headers: {
              'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream',
            },
          }),
        );
      }
      done += file.bytes;
      $('progress').value = done / manifest.files.reduce((s, f) => s + f.bytes, 0);
      status('Verified ' + file.path);
    }
    if (signal.aborted) throw Error('Cancelled');
    status('Model cached. Load recognizer next.');
  } catch {
    status('Download failed or cancelled. Retry explicitly; no remote fallback.');
  } finally {
    downloadController = null;
  }
};
async function releaseAudio() {
  clearTimeout(timer);
  timer = null;
  const oldStream = stream,
    oldCapture = capture,
    oldContext = context;
  stream = null;
  capture = null;
  context = null;
  oldStream?.getTracks().forEach((track) => track.stop());
  oldCapture?.disconnect();
  $('stop').disabled = true;
  await oldContext?.close().catch(() => {});
}
async function cancel() {
  clearTimeout(deadline);
  request++;
  downloadController?.abort();
  await releaseAudio();
  chunks = [];
  worker?.terminate();
  worker = null;
  loaded = false;
  $('record').disabled = true;
  $('result').value = '';
  status('Cancelled. Load recognizer to start again.');
}
$('cancel').onclick = cancel;
$('remove').onclick = async () => {
  await cancel();
  await caches.delete(cacheName);
  $('progress').value = 0;
  status('Model cache removed.');
};
$('load').onclick = async () => {
  await cancel();
  const loadSession = ++request;
  try {
    if (!(await isReady())) throw Error('Download required');
    if (loadSession !== request) return;
    const id = loadSession;
    worker = new Worker('/speech-spike/worker.js', { type: 'module' });
    const currentWorker = worker;
    worker.onerror = () => {
      if (worker !== currentWorker) return;
      status('Worker failed; no remote fallback.');
      worker?.terminate();
      loaded = false;
      $('record').disabled = true;
    };
    worker.onmessage = ({ data }) => {
      if (data.id !== request) return;
      if (data.type !== 'progress') clearTimeout(deadline);
      if (data.type === 'progress') {
        status('Loading: ' + (data.file || data.stage));
      } else if (data.type === 'ready') {
        loaded = true;
        $('record').disabled = false;
        status('Ready.');
        $('metrics').textContent = 'Model load: ' + Math.round(data.milliseconds) + ' ms';
      } else if (data.type === 'result') {
        $('result').value = data.text;
        status('Review the result. Nothing was sent.');
        $('metrics').textContent = 'Transcription: ' + Math.round(data.milliseconds) + ' ms';
        $('record').disabled = false;
      } else {
        status(data.message || 'Local engine failure');
        $('record').disabled = !loaded;
      }
    };
    status('Loading local model…');
    timeLimit(120000);
    worker.postMessage({ id, action: 'load' });
  } catch {
    status('Complete verified model download required.');
  }
};
function resample(input, rate) {
  if (rate === 16000) return input;
  const out = new Float32Array(Math.floor((input.length * 16000) / rate));
  for (let i = 0; i < out.length; i++) {
    const at = (i * rate) / 16000,
      left = Math.floor(at),
      fraction = at - left;
    out[i] = (input[left] || 0) * (1 - fraction) + (input[left + 1] || 0) * fraction;
  }
  return out;
}
function transcribe(audio) {
  if (!loaded || !worker) return;
  const id = ++request;
  status('Transcribing on this device…');
  timeLimit(60000);
  $('record').disabled = true;
  worker.postMessage({ id, action: 'transcribe', language: $('language').value, audio }, [
    audio.buffer,
  ]);
}
$('record').onclick = async () => {
  if (!loaded || stream || $('record').disabled) return;
  const id = ++request;
  $('record').disabled = true;
  let acquired, created;
  try {
    acquired = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true },
      video: false,
    });
    if (id !== request) {
      acquired.getTracks().forEach((t) => t.stop());
      return;
    }
    created = new AudioContext();
    await created.audioWorklet.addModule('/speech-spike/capture.js');
    if (id !== request) {
      acquired.getTracks().forEach((t) => t.stop());
      await created.close();
      return;
    }
    stream = acquired;
    context = created;
    capture = new AudioWorkletNode(context, 'speech-capture');
    chunks = [];
    let samples = 0;
    capture.port.onmessage = ({ data }) => {
      if (!stream || id !== request) return;
      samples += data.length;
      if (samples > context.sampleRate * 16) {
        void cancel();
        return;
      }
      chunks.push(data);
    };
    context.createMediaStreamSource(stream).connect(capture);
    capture.connect(context.destination);
    $('stop').disabled = false;
    status('Recording. Audio stays in memory.');
    timer = setTimeout(() => $('stop').click(), 15000);
  } catch {
    acquired?.getTracks().forEach((t) => t.stop());
    await created?.close().catch(() => {});
    if (id === request) {
      await releaseAudio();
      status('Microphone unavailable or permission denied.');
      $('record').disabled = !loaded;
    }
  }
};
$('stop').onclick = async () => {
  if (!context) return;
  const session = request,
    rate = context.sampleRate,
    total = chunks.reduce((s, c) => s + c.length, 0),
    audio = new Float32Array(total);
  let at = 0;
  for (const c of chunks) {
    audio.set(c, at);
    at += c.length;
  }
  await releaseAudio();
  chunks = [];
  if (session !== request) return;
  if (!total) {
    status('No audio captured.');
    $('record').disabled = false;
    return;
  }
  transcribe(resample(audio, rate));
};
$('fixture').onchange = async () => {
  const file = $('fixture').files[0];
  if (!file || !loaded) return;
  if (file.size > 4000000) {
    status('Fixture exceeds limit.');
    return;
  }
  const id = request,
    decoder = new AudioContext();
  try {
    const buffer = await decoder.decodeAudioData(await file.arrayBuffer());
    if (buffer.duration > 15 || id !== request) throw Error('Fixture too long or stale');
    const samples = new Float32Array(buffer.length);
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < samples.length; i++) samples[i] += data[i] / buffer.numberOfChannels;
    }
    transcribe(resample(samples, buffer.sampleRate));
  } catch {
    status('Use a short original WAV fixture, at most 15 seconds.');
  } finally {
    await decoder.close();
    $('fixture').value = '';
  }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) void cancel();
});
window.addEventListener('pagehide', () => {
  void cancel();
});
