import type { Store } from './store.ts';
import type { DefinitionKind, TransferData } from './domain.ts';
import type { Definition } from '../shared/contracts.ts';
import { validateTransfer } from './transfer.ts';
import { characterFields, personaFields } from './store.ts';

const invalid = () => {
  throw Object.assign(
    new Error(
      'Select a supported package containing exactly one character or persona and no stories.',
    ),
    { code: 'invalid' },
  );
};

// This is the data portion of the existing media-aware notebook envelope.
// Dedicated routes distinguish additive item transfer from collision-safe restore.
export interface ItemTransferData extends Omit<TransferData, 'library' | 'stories'> {
  library: [TransferData['library'][number]];
  stories: [];
}
export function validateItem(input: unknown): ItemTransferData {
  const data = validateTransfer(input);
  if (data.library.length !== 1 || data.stories.length !== 0) invalid();
  const { type, data: record } = data.library[0];
  if (!record.name.trim() || (!record.definition.trim() && !(type === 'character' && record.draft)))
    invalid();
  return { ...data, library: [data.library[0]], stories: [] };
}

export function exportItem(store: Store, type: DefinitionKind, id: string) {
  if (!['character', 'persona'].includes(type)) invalid();
  return validateItem({
    format: 'storychat',
    version: 1,
    library: [{ type, data: store.definition(id, type) }],
    stories: [],
  });
}

export function importItem(store: Store, input: unknown) {
  const { type, data } = validateItem(input).library[0];
  // Library identity/version/timestamps are deliberately fresh. No story is touched.
  const fields =
    type === 'character' ? ([...characterFields, 'draft', 'favorite'] as const) : personaFields;
  const content: Partial<Definition> = { name: data.name, definition: data.definition };
  for (const field of fields)
    if (data[field] !== undefined)
      (content as Record<keyof Definition, unknown>)[field] = structuredClone(data[field]);
  return { type, data: store.createDefinition(type, content) };
}
