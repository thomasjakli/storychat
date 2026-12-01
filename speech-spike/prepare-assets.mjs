// Build-time only. Browser never fetches these remote sources.
import { readFile, mkdir, writeFile, rm, mkdtemp } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const manifest = JSON.parse(await readFile(new URL('./assets.json', import.meta.url)));
const destination = process.argv[2] || 'data/speech-assets';
const temp = await mkdtemp(join(tmpdir(), 'storychat-speech-'));
const tarball = 'https://registry.npmjs.org/@huggingface/transformers/-/transformers-3.8.1.tgz';
const integrity =
  'tsTk4zVjImqdqjS8/AOZg2yNLd1z9S5v+7oUPpXaasDRwEDhB+xnglK1k5cad26lL5/ZIaeREgWWy0bs9y9pPA==';
async function download(url, limit) {
  const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw Error('Speech asset download failed');
  const reader = r.body.getReader(),
    chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw Error('Speech asset exceeds bound');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}
try {
  let tar;
  for (const f of manifest.files) {
    let bytes;
    try {
      bytes = await readFile(join(destination, f.path));
    } catch {}
    if (bytes && createHash('sha256').update(bytes).digest('hex') === f.sha256) continue;
    if (f.path.startsWith('runtime/')) {
      if (!tar) {
        tar = await download(tarball, 60000000);
        if (createHash('sha512').update(tar).digest('base64') !== integrity)
          throw Error('Speech runtime integrity failed');
        await writeFile(join(temp, 'runtime.tgz'), tar);
      }
      const name = f.path.slice(8);
      execFileSync('tar', ['-xzf', join(temp, 'runtime.tgz'), '-C', temp, 'package/dist/' + name]);
      bytes = await readFile(join(temp, 'package/dist', name));
    } else
      bytes = await download(
        'https://huggingface.co/onnx-community/whisper-tiny/resolve/' +
          manifest.revision +
          '/' +
          f.path.replace('models/whisper-tiny/', ''),
        f.bytes + 1,
      );
    if (bytes.length !== f.bytes || createHash('sha256').update(bytes).digest('hex') !== f.sha256)
      throw Error('Speech asset integrity failed');
    await mkdir(dirname(join(destination, f.path)), { recursive: true });
    await writeFile(join(destination, f.path), bytes);
  }
  console.log('Pinned local speech assets verified.');
} finally {
  await rm(temp, { recursive: true, force: true });
}
