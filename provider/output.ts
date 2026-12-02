import { isRecord } from './contracts.ts';
import { ProviderError } from './errors.ts';

export interface Envelope {
  reply: string;
  memories: { kind: 'fact' | 'intention' | 'completed_event'; text: string; source: string }[];
}
export const envelopeSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'memories'],
  properties: {
    reply: { type: 'string' },
    memories: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'text', 'source'],
        properties: {
          kind: { type: 'string', enum: ['fact', 'intention', 'completed_event'] },
          text: { type: 'string' },
          source: { type: 'string' },
        },
      },
    },
  },
};
export function validateEnvelope(text: string, allowedSources: string[]): Envelope {
  function fail(): never {
    throw new ProviderError(
      'invalid_output',
      'Completed output failed validation; no state was applied.',
    );
  }
  if (typeof text !== 'string' || text.length > 65536) fail();
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    fail();
  }
  const exact = (v: unknown, keys: string[]): v is Record<string, unknown> =>
    isRecord(v) && Object.keys(v).sort().join(',') === keys.sort().join(',');
  if (
    !exact(value, ['reply', 'memories']) ||
    typeof value.reply !== 'string' ||
    !value.reply.trim() ||
    value.reply.length > 16000 ||
    !Array.isArray(value.memories) ||
    value.memories.length > 10
  )
    fail();
  for (const memory of value.memories) {
    if (
      !exact(memory, ['kind', 'text', 'source']) ||
      typeof memory.kind !== 'string' ||
      !['fact', 'intention', 'completed_event'].includes(memory.kind) ||
      typeof memory.text !== 'string' ||
      !memory.text.trim() ||
      memory.text.length > 2000 ||
      typeof memory.source !== 'string' ||
      !allowedSources.includes(memory.source)
    )
      fail();
  }
  return value as unknown as Envelope;
}
