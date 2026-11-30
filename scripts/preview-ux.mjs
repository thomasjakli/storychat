// Isolated synthetic UX review. Never loads provider credentials or production data.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { acquireRuntimeLock } from '../prototype/runtime-lock.mjs';
import { Store } from '../app/store.ts';
import { MediaStore } from '../app/media.ts';
import { createApplication } from '../app/server.ts';
import { exportItem } from '../app/item-transfer.ts';
import { exportBundle } from '../app/media-transfer.ts';
if (Number(process.versions.node.split('.')[0]) < 24) throw Error('Node 24 or later required.');
const root = resolve('data/ux-review'),
  port = Number(process.env.STORYCHAT_UX_PORT || 8796),
  host = process.env.STORYCHAT_UX_BIND_ADDRESS || '127.0.0.1';
if (!Number.isSafeInteger(port) || port < 1024 || port > 65535)
  throw Error('Invalid preview port.');
await mkdir(root, { recursive: true });
const lock = await acquireRuntimeLock(resolve(root, 'preview.sqlite.lock'));
const store = new Store(resolve(root, 'preview.sqlite')),
  media = new MediaStore(resolve(root, 'media'));
await media.init();
if (!store.library().characters.length) {
  const cover = await media.upload(
    await sharp({ create: { width: 600, height: 800, channels: 3, background: '#526b63' } })
      .composite([
        {
          input: Buffer.from(
            '<svg width="600" height="800"><circle cx="300" cy="280" r="160" fill="#e2b48b"/><path d="M80 750Q300 300 520 750" fill="#283b34"/></svg>',
          ),
        },
      ])
      .png()
      .toBuffer(),
  );
  const persona = store.createPersona({
    name: 'Ari — synthetic traveler',
    definition: 'An original adult traveler who is curious and practical.',
    age: 32,
    gender: 'nonbinary',
    likes: 'Maps and quiet gardens',
    dislikes: 'Rushed decisions',
    cover: cover.id,
  });
  for (let i = 0; i < 7; i++) {
    const character = store.createCharacter({
      name: i ? 'Synthetic guide ' + i : 'Rowan — the observatory cartographer',
      definition:
        'Original adult cartographer, reserved and dryly humorous. Respects the traveler choices.',
      intro: 'An original synthetic setting for interface review.',
      opening: 'Good morning. *Rowan puts a map on the table.* Shall we look at the garden route?',
      cover: i % 2 ? '' : cover.id,
      tags: i % 2 ? ['Garden', 'Quiet'] : ['Adventure', 'Maps'],
      category: i % 2 ? 'Slice of life' : 'Adventure',
    });
    const story = store.createStory({
      characterId: character.id,
      personaId: persona.id,
      title: i ? 'Synthetic journey ' + i : 'Long reading review — narration, thoughts and memory',
    });
    store.change(story.id, (s) => {
      const count = i ? 2 : 28;
      for (let n = 0; n < count; n++) {
        const userId = randomUUID();
        s.messages.push({
          id: userId,
          role: 'user',
          text: 'I study the map. *I place a notebook beside the gate.* What do you notice?',
          createdAt: new Date(Date.now() - (count - n) * 60000).toISOString(),
        });
        s.messages.push({
          id: randomUUID(),
          role: 'assistant',
          text:
            'The garden route follows the old wall. *Rowan turns the paper toward the window. The light reveals a faded annotation beside a narrow bridge.* There is a sheltered path here. We could inspect it, or stay with the map a little longer.\n\n' +
            (i
              ? ''
              : 'This longer original synthetic passage is intended to test comfortable reading, wrapping and return position. It contains no actual private conversation. '),
          createdAt: new Date(Date.now() - (count - n) * 60000 + 1000).toISOString(),
        });
        if (n % 7 === 0)
          s.messages.push({
            id: randomUUID(),
            role: 'assistant',
            kind: 'thought',
            origin: 'generated',
            text: 'I can offer a useful next step without assuming what the traveler wants.',
            sources: [userId],
            createdAt: new Date().toISOString(),
          });
      }
      const source = s.messages.find((m) => m.role === 'user').id;
      s.memories.push({
        id: randomUUID(),
        kind: 'fact',
        key: 'review.map',
        text: 'The traveler placed a notebook beside the gate.',
        sources: [source],
        revision: 0,
        pinned: true,
        corrected: false,
      });
    });
  }
  store.createCharacter({
    name: 'Unfinished synthetic character',
    definition: '',
    draft: true,
    cover: cover.id,
  });
  await writeFile(
    resolve(root, 'sample-character.storychat.json'),
    JSON.stringify(
      await exportBundle(exportItem(store, 'character', store.library().characters[0].id), media),
      null,
      2,
    ),
  );
  await writeFile(
    resolve(root, 'sample-persona.storychat.json'),
    JSON.stringify(await exportBundle(exportItem(store, 'persona', persona.id), media), null, 2),
  );
}
const provider = {
  name: 'fake',
  model: 'synthetic-ux-only',
  async generate(context) {
    await new Promise((r) => setTimeout(r, 1200));
    const user = [...context.messages].reverse().find((m) => m.role === 'user');
    if (user?.text.includes('[simulate failure]'))
      throw Object.assign(Error('Synthetic failure'), { code: 'provider_unavailable' });
    return {
      reply:
        'FAKE DEMO — *Rowan unfolds a smaller map.* A sheltered path appears beside the wall. We can examine it when you choose.',
      memories: [],
      threads: [],
      relationship: [],
      thoughts: [],
      scene: null,
    };
  },
  async generateThought(context) {
    await new Promise((r) => setTimeout(r, 4000));
    if (context.messages.some((m) => m.text.includes('[simulate failure]')))
      throw Object.assign(Error('Synthetic failure'), { code: 'provider_unavailable' });
    return {
      text: 'FAKE DEMO — I should offer a practical choice and give the traveler room to decide.',
      sources: [context.sourceIds.find((id) => id !== context.replySourceId)],
    };
  },
};
const app = createApplication({
  store,
  media,
  provider,
  password: 'synthetic-preview-password',
  origin: `http://${host}:${port}`,
});
await new Promise((r, j) => {
  app.server.once('error', j);
  app.server.listen(port, host, r);
});
console.log(
  `Synthetic UX preview: http://${host}:${port}/; password: synthetic-preview-password; data: data/ux-review. Fake inference only.`,
);
for (const sig of ['SIGINT', 'SIGTERM'])
  process.once(sig, () =>
    app.close().then(async () => {
      await lock.release();
      process.exit(0);
    }),
  );
