import type { Definition, LoreEntry } from '../shared/contracts.ts';
import { DEFINITION_LIMITS } from '../shared/definitions.ts';
import { LORE_LIMITS } from '../shared/lore.ts';
import { alwaysIncludeLoreFits } from './lore.ts';
import type { DefinitionKind, PersistedStory, StoryContext, TransferData } from './domain.ts';
import { normalizeStory } from './story-state.ts';
import type { Store } from './store.ts';
import { validateTimeStep, validateTimelineContext } from './timeline.ts';
import {
  characterFields,
  validateCharacterFields,
  personaFields,
  validatePersonaFields,
} from './store.ts';
// Logical application backups never contain provider configuration or credentials.
// A byte budget bounds parsing/cloning work without imposing a lifetime memory
// count. Larger instances can still use a stopped-instance SQLite file backup.
export const MAX_TRANSFER_BYTES = 64 * 1024 * 1024;
const invalid: () => never = () => {
  throw Object.assign(new Error('Invalid or unsupported story backup.'), { code: 'invalid' });
};
const check: (value: unknown) => asserts value = (value) => {
  if (!value) invalid();
};
function object(value: unknown, keys: readonly string[], required: readonly string[] = keys) {
  check(value && typeof value === 'object' && !Array.isArray(value));
  check(
    Object.keys(value).every((k) => keys.includes(k)) &&
      required.every((k) => Object.hasOwn(value, k)),
  );
}
const text = (v: unknown, max = 2000) => check(typeof v === 'string' && v.length <= max);
const identifier = (v: unknown) =>
  check(typeof v === 'string' && /^[a-zA-Z0-9._:-]{1,100}$/.test(v));
function validateLore(entries: LoreEntry[], maxCharacters: number) {
  check(Array.isArray(entries) && entries.length <= LORE_LIMITS.entries);
  const loreIds = new Set<string>();
  let size = 0;
  for (const entry of entries) {
    object(entry, ['id', 'title', 'text', 'alwaysInclude'], ['id', 'title', 'text']);
    identifier(entry.id);
    check(!loreIds.has(entry.id));
    loreIds.add(entry.id);
    text(entry.title, LORE_LIMITS.titleCharacters);
    text(entry.text, LORE_LIMITS.backgroundCharacters);
    check(entry.title.trim().length > 0 && entry.text.trim().length > 0);
    check(entry.alwaysInclude === undefined || typeof entry.alwaysInclude === 'boolean');
    size += entry.title.length + entry.text.length;
  }
  check(size <= maxCharacters && alwaysIncludeLoreFits(entries));
}
function definition(v: Definition, type: DefinitionKind) {
  object(
    v,
    [
      'id',
      'name',
      'definition',
      'version',
      'createdAt',
      'updatedAt',
      'archived',
      ...(type === 'character' ? [...characterFields, 'draft', 'favorite'] : personaFields),
    ],
    ['id', 'name', 'definition', 'version', 'createdAt'],
  );
  identifier(v.id);
  text(v.name, 100);
  text(v.definition, DEFINITION_LIMITS[type]);
  check(Number.isSafeInteger(v.version) && v.version > 0);
  text(v.createdAt, 100);
  if (v.updatedAt !== undefined) text(v.updatedAt, 100);
  for (const key of ['archived', 'favorite', 'draft'] as const)
    if (v[key] !== undefined) check(typeof v[key] === 'boolean');
  if (type === 'character') validateCharacterFields(v);
  else validatePersonaFields(v);
}

function story(v: PersistedStory) {
  object(
    v,
    [
      'id',
      'title',
      'character',
      'persona',
      'controls',
      'revision',
      'scene',
      'messages',
      'memories',
      'threads',
      'relationship',
      'thoughts',
      'summary',
      'generations',
      'suppression',
      'thoughtRequests',
      'lore',
    ],
    [
      'id',
      'title',
      'character',
      'persona',
      'controls',
      'revision',
      'scene',
      'messages',
      'memories',
      'threads',
      'relationship',
      'thoughts',
      'summary',
      'generations',
      'suppression',
    ],
  );
  if (v.lore !== undefined) validateLore(v.lore, LORE_LIMITS.savedCharacters);
  identifier(v.id);
  text(v.title, 120);
  definition(v.character, 'character');
  definition(v.persona, 'persona');
  object(v.controls, ['tone', 'detail', 'length']);
  text(v.controls.tone, 100);
  check(
    ['minimal', 'balanced', 'rich'].includes(v.controls.detail) &&
      ['short', 'medium', 'long'].includes(v.controls.length),
  );
  check(Number.isSafeInteger(v.revision) && v.revision >= 0);
  text(v.summary, 12000);
  check(Array.isArray(v.messages) && v.messages.length <= 20000);
  const ids = new Set<string>();
  for (const m of v.messages) {
    object(
      m,
      [
        'id',
        'role',
        'personaName',
        'text',
        'createdAt',
        'generationId',
        'superseded',
        'kind',
        'sources',
        'origin',
        'provenance',
        'storyTime',
      ],
      ['id', 'role', 'text', 'createdAt'],
    );
    identifier(m.id);
    check(!ids.has(m.id));
    ids.add(m.id);
    check(['user', 'assistant'].includes(m.role));
    if (m.personaName !== undefined) {
      check(m.role === 'user');
      text(m.personaName, 100);
    }
    text(m.text, 12000);
    text(m.createdAt, 100);
    if (m.kind !== undefined)
      check(['intro', 'opening', 'thought'].includes(m.kind) && m.role === 'assistant');
    if (m.generationId !== undefined) identifier(m.generationId);
    if (m.superseded !== undefined) check(typeof m.superseded === 'boolean');
  }
  for (const m of v.messages)
    if (m.kind !== 'thought')
      check((['sources', 'origin', 'provenance'] as const).every((k) => m[k] === undefined));
  const thoughtIds = new Set(v.messages.filter((m) => m.kind === 'thought').map((m) => m.id));
  const messageById = new Map(v.messages.map((m) => [m.id, m])),
    messageOrder = new Map(v.messages.map((m, index) => [m.id, index]));
  for (const m of v.messages)
    if (m.storyTime != null) {
      check(m.kind !== 'thought' && m.kind !== 'intro');
      validateTimeStep(m.storyTime, ids, true);
      check(
        m.storyTime.sources.every(
          (id) => !thoughtIds.has(id) && messageOrder.get(id)! <= messageOrder.get(m.id)!,
        ),
      );
    }
  for (const m of v.messages)
    if (m.kind === 'thought') {
      text(m.text, 2000);
      check(['generated', 'imported'].includes(m.origin!));
      check(
        Array.isArray(m.sources) &&
          m.sources.length <= 16 &&
          m.sources.every(
            (id) =>
              ids.has(id) && !thoughtIds.has(id) && messageOrder.get(id)! < messageOrder.get(m.id)!,
          ),
      );
      if (m.origin === 'generated') check(m.sources.length > 0);
      if (m.provenance !== undefined) {
        object(m.provenance, ['source', 'reference']);
        text(m.provenance.source, 200);
        text(m.provenance.reference, 500);
      }
      if (m.origin === 'imported') check(m.provenance !== undefined);
    }
  if (v.thoughtRequests !== undefined) {
    check(Array.isArray(v.thoughtRequests) && v.thoughtRequests.length <= 10000);
    const seen = new Set<string>();
    for (const r of v.thoughtRequests) {
      object(
        r,
        [
          'requestId',
          'status',
          'revision',
          'createdAt',
          'replaceId',
          'context',
          'messageId',
          'completedAt',
          'error',
        ],
        ['requestId', 'status', 'revision', 'createdAt'],
      );
      text(r.requestId, 100);
      check(!seen.has(r.requestId));
      seen.add(r.requestId);
      check(['completed', 'cancelled', 'failed', 'interrupted'].includes(r.status!));
      check(Number.isSafeInteger(r.revision) && r.revision >= 0 && r.revision <= v.revision);
      text(r.createdAt, 100);
      for (const k of ['replaceId', 'messageId'] as const)
        if (r[k] !== undefined) check(thoughtIds.has(r[k]!));
      for (const k of ['completedAt', 'error'] as const) if (r[k] !== undefined) text(r[k], 100);
      if (r.context !== undefined) {
        object(
          r.context,
          [
            'character',
            'persona',
            'controls',
            'revision',
            'scene',
            'memories',
            'threads',
            'relationship',
            'thoughts',
            'summary',
            'messages',
            'suppression',
            'instructions',
            'sourceIds',
            'timeline',
            'lore',
          ],
          [
            'character',
            'persona',
            'controls',
            'revision',
            'scene',
            'memories',
            'threads',
            'relationship',
            'thoughts',
            'summary',
            'messages',
            'suppression',
            'instructions',
            'sourceIds',
          ],
        );
        check(
          Array.isArray(r.context.sourceIds) &&
            r.context.sourceIds.every((id) => ids.has(id) && !thoughtIds.has(id)),
        );
        check(Buffer.byteLength(JSON.stringify(r.context)) <= 128000);
        validateContext(r.context, v, ids);
      }
    }
  }
  for (const category of ['memories', 'threads', 'relationship', 'thoughts'] as const) {
    check(Array.isArray(v[category]));
    for (const r of v[category]) {
      object(
        r,
        [
          'id',
          'key',
          'text',
          'sources',
          'revision',
          ...(category === 'memories'
            ? ['kind', 'pinned', 'corrected', 'conflict', 'ownerRevision']
            : category === 'threads'
              ? ['status', 'originSources']
              : []),
        ],
        ['id', 'key', 'text', 'sources', 'revision'],
      );
      identifier(r.id);
      text(r.key, 120);
      text(r.text);
      check(Number.isSafeInteger(r.revision) && r.revision >= 0);
      check(
        Array.isArray(r.sources) &&
          r.sources.length > 0 &&
          (category === 'memories' || r.sources.length <= 16) &&
          r.sources.every((s) => ids.has(s) && !thoughtIds.has(s)),
      );
      if (r.ownerRevision !== undefined)
        check(
          Number.isSafeInteger(r.ownerRevision) &&
            r.ownerRevision >= 0 &&
            r.ownerRevision <= v.revision,
        );
      if (category === 'memories') {
        check(['fact', 'belief', 'event'].includes(r.kind!));
        for (const k of ['pinned', 'corrected', 'conflict'] as const)
          if (r[k] !== undefined) check(typeof r[k] === 'boolean');
      }
      if (r.originSources !== undefined)
        check(
          Array.isArray(r.originSources) &&
            r.originSources.length > 0 &&
            r.originSources.length <= 16 &&
            r.originSources.every((id) => ids.has(id) && !thoughtIds.has(id)),
        );
      if (category === 'threads')
        check(['pending', 'completed', 'cancelled', 'superseded'].includes(r.status!));
    }
  }
  if (v.scene !== null) {
    object(v.scene, ['text', 'fictionalTime', 'sources', 'revision']);
    text(v.scene.text);
    text(v.scene.fictionalTime, 200);
    check(Number.isSafeInteger(v.scene.revision));
    check(
      Array.isArray(v.scene.sources) &&
        v.scene.sources.length <= 16 &&
        v.scene.sources.every((s) => ids.has(s) && !thoughtIds.has(s)),
    );
  }
  check(Array.isArray(v.suppression) && v.suppression.length <= 20000);
  for (const s of v.suppression) {
    object(s, ['key', 'text', 'reason']);
    text(s.key, 120);
    text(s.text);
    check(['correction', 'deletion'].includes(s.reason));
  }
  // Export intentionally starts a fresh generation ledger. Historical messages remain.
  check(Array.isArray(v.generations) && v.generations.length <= 10000);
  const generationIds = new Set(v.generations.map((g) => g.id));
  check(generationIds.size === v.generations.length);
  const assistantIds = new Set<string>();
  for (const g of v.generations) {
    object(
      g,
      [
        'id',
        'requestId',
        'userMessageId',
        'assistantMessageId',
        'status',
        'revision',
        'createdAt',
        'completedAt',
        'error',
        'context',
        'baseSnapshot',
        'replaces',
        'replacementFingerprint',
      ],
      ['id', 'requestId', 'userMessageId', 'status', 'revision', 'createdAt'],
    );
    identifier(g.id);
    if (g.assistantMessageId !== undefined) {
      identifier(g.assistantMessageId);
      const reserved = messageById.get(g.assistantMessageId);
      check(
        !reserved ||
          (reserved.role === 'assistant' &&
            reserved.kind === undefined &&
            reserved.generationId === g.id),
      );
      if (g.status === 'completed') check(!!reserved);
      check(!assistantIds.has(g.assistantMessageId));
      assistantIds.add(g.assistantMessageId);
    }
    text(g.requestId, 100);
    check(ids.has(g.userMessageId));
    check(['completed', 'failed', 'interrupted', 'superseded'].includes(g.status));
    check(Number.isSafeInteger(g.revision) && g.revision >= 0);
    text(g.createdAt, 100);
    if (g.completedAt !== undefined) text(g.completedAt, 100);
    if (g.error !== undefined) text(g.error, 100);
    if (g.replaces !== undefined) check(generationIds.has(g.replaces));
    if (g.replacementFingerprint !== undefined) text(g.replacementFingerprint, 9000);
    if (g.baseSnapshot) {
      object(g.baseSnapshot, [
        'scene',
        'memories',
        'threads',
        'relationship',
        'thoughts',
        'summary',
      ]);
      story({ ...v, ...g.baseSnapshot, generations: [], thoughtRequests: [] });
    }
    if (g.context) {
      object(
        g.context,
        [
          'character',
          'persona',
          'controls',
          'revision',
          'scene',
          'memories',
          'threads',
          'relationship',
          'thoughts',
          'summary',
          'messages',
          'suppression',
          'instructions',
          'sourceIds',
          'replySourceId',
          'timeline',
          'lore',
        ],
        [
          'character',
          'persona',
          'controls',
          'revision',
          'scene',
          'memories',
          'threads',
          'relationship',
          'thoughts',
          'summary',
          'messages',
          'suppression',
          'instructions',
          'sourceIds',
        ],
      );
      if (g.context.replySourceId !== undefined)
        check(
          g.assistantMessageId !== undefined && g.context.replySourceId === g.assistantMessageId,
        );
      if (g.assistantMessageId !== undefined)
        check(
          g.context.replySourceId === g.assistantMessageId &&
            g.context.sourceIds.includes(g.assistantMessageId),
        );
      validateContext(g.context, v, ids, g.assistantMessageId);
    }
  }
}
function validateContext(
  c: StoryContext,
  v: PersistedStory,
  ids: Set<string>,
  reservedId?: string,
) {
  const messageById = new Map(v.messages.map((m) => [m.id, m]));
  text(c.instructions, 4000);
  check(Array.isArray(c.messages) && c.messages.length <= 12);
  check(
    Array.isArray(c.sourceIds) &&
      c.sourceIds.length <= Math.max(5000, ids.size + (reservedId ? 1 : 0)) &&
      c.sourceIds.every(
        (id) => (ids.has(id) && messageById.get(id)?.kind !== 'thought') || id === reservedId,
      ),
  );
  if (c.timeline !== undefined) {
    validateTimelineContext(
      c.timeline,
      new Set([...ids].filter((id) => messageById.get(id)?.kind !== 'thought')),
    );
    for (const e of c.timeline.historicalEvidence ?? [])
      check(messageById.get(e.sourceId)?.text.includes(e.text));
  }
  const {
    instructions: _instructions,
    sourceIds: _sourceIds,
    replySourceId: _replySourceId,
    timeline: _timeline,
    ...state
  } = c;
  if (c.lore !== undefined) validateLore(c.lore, LORE_LIMITS.contextCharacters);
  story({
    ...v,
    ...state,
    lore: undefined,
    messages: v.messages,
    generations: [],
    thoughtRequests: [],
  });
  // Legacy six-message contexts could exceed the new budget; preserve historical backups.
  check(
    c.messages.reduce((n, m) => n + (typeof m.text === 'string' ? m.text.length : 0), 0) <=
      (c.replySourceId !== undefined || c.messages.length > 6 ? 24000 : 72000),
  );
  for (const m of c.messages) {
    object(
      m,
      [
        'id',
        'role',
        'text',
        'createdAt',
        'generationId',
        'superseded',
        'kind',
        'sources',
        'origin',
        'provenance',
        'storyTime',
      ],
      ['id', 'role', 'text', 'createdAt'],
    );
    const retained = messageById.get(m.id);
    check(
      retained &&
        m.kind !== 'thought' &&
        (
          [
            'role',
            'text',
            'createdAt',
            'generationId',
            'kind',
            'sources',
            'origin',
            'provenance',
          ] as const
        ).every((k) => JSON.stringify(m[k]) === JSON.stringify(retained[k])),
    );
  }
}
export function validateTransfer(candidate: unknown): TransferData {
  // These types describe candidates only; all runtime guards below remain authoritative.
  const value = candidate as TransferData;
  if (Buffer.byteLength(JSON.stringify(value)) > MAX_TRANSFER_BYTES)
    throw Object.assign(
      new Error(
        'Portable notebook exceeds 64 MiB. Keep the instance stopped and copy its SQLite database and media directory for full recovery.',
      ),
      { code: 'transfer_limit' },
    );
  object(value, ['format', 'version', 'library', 'stories']);
  check(value.format === 'storychat' && value.version === 1);
  check(
    Array.isArray(value.library) &&
      value.library.length <= 2000 &&
      Array.isArray(value.stories) &&
      value.stories.length <= 1000,
  );
  const ids = new Set<string>();
  for (const entry of value.library) {
    object(entry, ['type', 'data']);
    check(['character', 'persona'].includes(entry.type));
    definition(entry.data, entry.type);
    check(!ids.has(entry.data.id));
    ids.add(entry.data.id);
  }
  ids.clear();
  for (const s of value.stories) {
    story(s);
    check(!ids.has(s.id));
    ids.add(s.id);
  }
  return structuredClone(value);
}
export function exportData(store: Store, { includeHistory = false } = {}) {
  return store.transaction(() => {
    const library = store.db
      .prepare('SELECT type,data FROM library')
      .all()
      .map((r) => ({
        type: r.type,
        data: store.definition(
          (JSON.parse(r.data as string) as Definition).id,
          r.type as DefinitionKind,
        ),
      }));
    const stories = store.db
      .prepare('SELECT data FROM stories')
      .all()
      .map((r) => {
        const s = JSON.parse(r.data as string) as PersistedStory;
        delete s.timeline;
        if (
          s.generations.some((g) => g.status === 'pending') ||
          (s.thoughtRequests ?? []).some((r) => r.status === 'pending')
        )
          throw Object.assign(new Error('Wait for the active reply before exporting.'), {
            code: 'conflict',
          });
        if (!includeHistory) {
          s.generations = [];
          s.thoughtRequests = [];
        }
        return s;
      });
    return validateTransfer({ format: 'storychat', version: 1, library, stories });
  });
}
export function importData(store: Store, input: unknown) {
  const data = validateTransfer(input);
  return store.transaction(() => {
    for (const e of data.library)
      if (store.db.prepare('SELECT id FROM library WHERE id=?').get(e.data.id))
        throw Object.assign(
          new Error(
            'Backup conflicts with existing library records. Restore into an empty instance.',
          ),
          { code: 'conflict' },
        );
    for (const s of data.stories)
      if (store.db.prepare('SELECT id FROM stories WHERE id=?').get(s.id))
        throw Object.assign(
          new Error('Backup conflicts with existing stories. Restore into an empty instance.'),
          { code: 'conflict' },
        );
    for (const e of data.library) {
      const record = structuredClone(e.data);
      if (e.type === 'character') {
        const prefs = {
          favorite: record.favorite ?? false,
          draft: record.draft ?? false,
          archived: record.archived ?? false,
        };
        for (const key of ['favorite', 'draft', 'archived'] as const) delete record[key];
        store.db
          .prepare('INSERT INTO character_preferences(id,data) VALUES(?,?)')
          .run(record.id, JSON.stringify(prefs));
      }
      store.db
        .prepare('INSERT INTO library(id,type,data) VALUES(?,?,?)')
        .run(record.id, e.type, JSON.stringify(record));
    }
    for (const s of data.stories) store.save(normalizeStory(s));
    return {
      characters: data.library.filter((e) => e.type === 'character').length,
      personas: data.library.filter((e) => e.type === 'persona').length,
      stories: data.stories.length,
    };
  });
}
