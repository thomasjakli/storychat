// Isolated synthetic preview. Never opens a production database or provider vault.
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { Store } from '../app/store.ts';
import { MediaStore } from '../app/media.ts';
import { createApplication } from '../app/server.ts';

const port = Number(process.env.STORYCHAT_PREVIEW_PORT ?? 8808);
const host = process.env.STORYCHAT_PREVIEW_HOST || '127.0.0.1';
const origin = process.env.STORYCHAT_PREVIEW_ORIGIN;
const store = new Store(':memory:');
const media = new MediaStore(resolve('data/modernization-preview/media'));
const image = await sharp({
  create: { width: 400, height: 520, channels: 3, background: '#667e70' },
})
  .png()
  .toBuffer();
const cover = await media.upload(image);
const character = store.createCharacter({
  name: 'Rowan — synthetic cartographer',
  definition: 'An original adult cartographer. Reserved and practical.',
  subtitle: 'Maps, quiet gardens, and unfinished journeys',
  cover: cover.id,
  intro: 'A synthetic observatory above a quiet garden.',
  opening: 'Good morning. *Rowan unfolds a map.* Where shall we begin?',
  gender: 'nonbinary',
  tags: ['Maps', 'Gardens'],
  category: 'Adventure',
});
const persona = store.createPersona({
  name: 'Ari — synthetic traveler',
  definition: 'An original adult traveler.',
  age: 32,
  likes: 'Maps',
  dislikes: 'Rushed decisions',
  cover: cover.id,
});
const story = store.createStory({
  characterId: character.id,
  personaId: persona.id,
  title: 'The observatory garden',
});
store.createStory({
  characterId: character.id,
  personaId: persona.id,
  title: 'An independent journey',
});
store.change(story.id, (s) => {
  for (let i = 0; i < 35; i++)
    s.messages.push({
      id: randomUUID(),
      role: i % 2 ? 'assistant' : 'user',
      text:
        i % 2
          ? '*Rowan turns the paper toward the light.* A faded route follows the old wall. We can inspect it, or stay with the map a little longer.\n\nOriginal synthetic text for reading, scroll and navigation checks.'
          : 'I examine the garden map and ask about the route beside the old wall.',
      createdAt: new Date().toISOString(),
    });
  const source = s.messages.find((m) => m.role === 'user').id;
  for (let i = 0; i < 73; i++)
    s.memories.push({
      id: randomUUID(),
      key: 'garden.' + i,
      text: 'Synthetic garden fact ' + i + ': the traveler carries a notebook.',
      kind: 'fact',
      sources: [source],
      revision: 0,
      pinned: i === 0,
      corrected: false,
    });
  s.messages.push({
    id: randomUUID(),
    role: 'assistant',
    kind: 'thought',
    origin: 'generated',
    text: 'I can offer a useful next step without assuming the traveler wants to follow.',
    sources: [source],
    createdAt: new Date().toISOString(),
  });
});
const provider = {
  name: 'fake',
  model: 'synthetic-preview',
  async generate(context) {
    await new Promise((r) => setTimeout(r, 700));
    if (context.messages.at(-1)?.text.includes('[simulate failure]'))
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
    await new Promise((r) => setTimeout(r, 1000));
    return {
      text: 'FAKE DEMO — I should offer a practical choice and leave the traveler room to decide.',
      sources: [context.sourceIds[0]],
    };
  },
};
const app = createApplication({
  store,
  media,
  provider,
  origin,
  password: 'synthetic-preview-password',
});
await new Promise((resolveListen, reject) => {
  app.server.once('error', reject);
  app.server.listen(port, host, resolveListen);
});
console.log(
  `Synthetic Vue preview: ${origin || `http://${host}:${port}`}/ — password: synthetic-preview-password`,
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.once(signal, () => app.close().then(() => process.exit(0)));
