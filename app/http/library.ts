import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Store } from '../store.ts';
import type { MediaStore } from '../media.ts';
import { body, send, fail } from './request.ts';
/** Called only after owner authentication and mutation serialization. */
export async function libraryRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  store: Store,
  media?: MediaStore,
): Promise<boolean> {
  const path = url.pathname;
  if (req.method === 'GET' && path === '/api/characters') {
    const allowed = [
      'q',
      'category',
      'tag',
      'favorites',
      'archived',
      'gender',
      'sort',
      'offset',
      'limit',
    ];
    if ([...url.searchParams.keys()].some((k) => !allowed.includes(k)))
      throw fail('invalid', 'Unknown filter.');
    const query: Record<string, string | number | boolean> = Object.fromEntries(url.searchParams);
    for (const k of ['offset', 'limit'])
      if (k in query) {
        if (!/^\d+$/.test(String(query[k]))) throw fail('invalid', 'Invalid page.');
        query[k] = Number(query[k]);
      }
    if ('favorites' in query) {
      if (!['true', 'false'].includes(String(query.favorites)))
        throw fail('invalid', 'Invalid filter.');
      query.favorites = query.favorites === 'true';
    }
    send(res, 200, store.queryCharacters(query));
    return true;
  }
  const definition = /^\/api\/(characters|personas)\/([a-zA-Z0-9-]+)(?:\/(duplicate))?$/.exec(path);
  if (definition) {
    const [, category, recordId, operation] = definition,
      type = category === 'characters' ? 'character' : 'persona';
    if (req.method === 'GET' && !operation) {
      send(res, 200, store.definition(recordId, type));
      return true;
    }
    if (req.method === 'POST' && operation === 'duplicate') {
      send(res, 201, store.duplicateDefinition(type, recordId));
      return true;
    }
    if (req.method === 'DELETE' && !operation) {
      store.deleteDefinition(type, recordId);
      send(res, 200, { deleted: true });
      return true;
    }
    if (req.method === 'PATCH' && !operation) {
      const data = await body(req, 131072);
      if (data.cover) {
        if (!media) throw fail('invalid', 'Media unavailable.');
        await media.metadata(data.cover);
      }
      send(res, 200, store.updateDefinition(type, recordId, data));
      return true;
    }
    send(res, 405, { error: { code: 'invalid', message: 'Method not supported.' } });
    return true;
  }
  const creates: Record<string, 'createCharacter' | 'createPersona' | 'createStory'> = {
    '/api/characters': 'createCharacter',
    '/api/personas': 'createPersona',
    '/api/stories': 'createStory',
  };
  if (req.method === 'POST' && creates[path]) {
    const data = await body(req, 131072);
    if (['/api/characters', '/api/personas'].includes(path) && data.cover) {
      if (!media) throw fail('invalid', 'Media unavailable.');
      await media.metadata(data.cover);
    }
    send(res, 201, store[creates[path]](data));
    return true;
  }

  return false;
}
