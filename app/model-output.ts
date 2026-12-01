import type { TimeStep } from './domain.ts';
import { timeStepSchema, validateTimeStep } from './timeline.ts';
export interface StateProposal {
  key: string;
  text: string;
  sources: string[];
}
export interface ThoughtOutput {
  text: string;
  sources: string[];
}
export interface TurnOutput {
  reply: string;
  memories: (StateProposal & { kind: 'fact' | 'belief' | 'event' })[];
  threads: (StateProposal & { status: 'pending' | 'completed' | 'cancelled' | 'superseded' })[];
  relationship: StateProposal[];
  thoughts: StateProposal[];
  scene: { text: string; fictionalTime: string; sources: string[] } | null;
  storyTime?: TimeStep | null;
}
const kinds = ['fact', 'belief', 'event'],
  statuses = ['pending', 'completed', 'cancelled', 'superseded'];
const normalized = (value: unknown) =>
  text(value).normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
function check(condition: unknown, message = 'Invalid story data.'): asserts condition {
  if (!condition) throw Object.assign(Error(message), { code: 'invalid' });
}
function text(value: unknown, max = 2000): string {
  check(typeof value === 'string' && value.trim().length > 0 && value.length <= max);
  return value.trim();
}
function object(
  value: unknown,
  keys: string[],
  required = keys,
): asserts value is Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value));
  check(
    Object.keys(value).every((key) => keys.includes(key)) &&
      required.every((key) => Object.hasOwn(value, key)),
  );
}
const stringSchema = (maxLength: number) => ({ type: 'string', minLength: 1, maxLength });
const sourcesSchema = { type: 'array', minItems: 1, maxItems: 16, items: stringSchema(100) };
const recordSchema = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});
const common = { key: stringSchema(120), text: stringSchema(2000), sources: sourcesSchema };
const listSchema = (item: unknown) => ({ type: 'array', maxItems: 16, items: item });
export const outputSchema = recordSchema({
  reply: stringSchema(12000),
  memories: listSchema(recordSchema({ kind: { type: 'string', enum: kinds }, ...common })),
  threads: listSchema(recordSchema({ ...common, status: { type: 'string', enum: statuses } })),
  relationship: listSchema(recordSchema(common)),
  thoughts: listSchema(recordSchema(common)),
  scene: {
    anyOf: [
      { type: 'null' },
      recordSchema({
        text: stringSchema(2000),
        fictionalTime: stringSchema(200),
        sources: sourcesSchema,
      }),
    ],
  },
  storyTime: { anyOf: [{ type: 'null' }, timeStepSchema] },
});

export const thoughtOutputSchema = recordSchema({
  text: stringSchema(2000),
  sources: sourcesSchema,
});
export function validateThoughtOutput(output: unknown, sourceIds: string[]): ThoughtOutput {
  object(output, ['text', 'sources']);
  text(output.text);
  check(
    Array.isArray(output.sources) &&
      output.sources.length > 0 &&
      output.sources.length <= 16 &&
      output.sources.every((s) => sourceIds.includes(s)),
    'Unknown thought source.',
  );
  return structuredClone(output) as unknown as ThoughtOutput;
}

export function validateOutput(output: unknown, sourceIds: string[]): TurnOutput {
  object(
    output,
    ['reply', 'memories', 'threads', 'relationship', 'thoughts', 'scene', 'storyTime'],
    ['reply', 'memories', 'threads', 'relationship', 'thoughts', 'scene'],
  );
  text(output.reply, 12000);
  const allowed = new Set(sourceIds);
  const sources = (value: unknown) => {
    check(
      Array.isArray(value) &&
        value.length >= 1 &&
        value.length <= 16 &&
        value.every((source) => typeof source === 'string' && allowed.has(source)),
      'Unknown or missing source message.',
    );
  };
  for (const name of ['memories', 'threads', 'relationship', 'thoughts']) {
    const records = output[name];
    check(Array.isArray(records) && records.length <= 16);
    const seen = new Set();
    for (const record of records) {
      object(record, [
        'key',
        'text',
        'sources',
        ...(name === 'memories' ? ['kind'] : name === 'threads' ? ['status'] : []),
      ]);
      text(record.key, 120);
      text(record.text);
      sources(record.sources);
      if (name === 'memories')
        check(typeof record.kind === 'string' && kinds.includes(record.kind));
      if (name === 'threads')
        check(typeof record.status === 'string' && statuses.includes(record.status));
      const signature = `${record.kind ?? ''}:${record.key}:${normalized(record.text)}`;
      check(!seen.has(signature), 'Duplicate state proposal.');
      seen.add(signature);
    }
  }
  if (output.scene !== null) {
    object(output.scene, ['text', 'fictionalTime', 'sources']);
    text(output.scene.text);
    text(output.scene.fictionalTime, 200);
    sources(output.scene.sources);
  }
  if (output.storyTime != null) validateTimeStep(output.storyTime, sourceIds);
  return structuredClone(output) as unknown as TurnOutput;
}
