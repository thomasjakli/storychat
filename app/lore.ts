import type { LoreEntry } from '../shared/contracts.ts';
import { LORE_LIMITS } from '../shared/lore.ts';

export function projectLore({ id, title, text }: LoreEntry) {
  return { id, title, text };
}

export function alwaysIncludeLoreFits(entries: readonly LoreEntry[]): boolean {
  const serialized = JSON.stringify(
    entries.filter((entry) => entry.alwaysInclude).map(projectLore),
  );
  return (
    serialized.length <= LORE_LIMITS.contextCharacters &&
    Buffer.byteLength(serialized) <= LORE_LIMITS.contextBytes
  );
}
