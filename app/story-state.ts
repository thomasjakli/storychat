import type { PersistedStory, Snapshot, StoredStory, StoredEntry } from './domain.ts';

/** State derived from memories must obey the same correction/deletion policy. */
export function filterDerivedState(state: Snapshot, keep: (entry: StoredEntry) => boolean): void {
  state.threads = state.threads.filter(keep);
  state.relationship = state.relationship.filter(keep);
  state.thoughts = state.thoughts.filter(keep);
}

/** Called after import validation or when decoding trusted application SQLite records. */
export function normalizeStory(story: PersistedStory): StoredStory {
  return {
    ...story,
    lore: story.lore === undefined ? [] : story.lore,
    thoughtRequests: story.thoughtRequests === undefined ? [] : story.thoughtRequests,
  };
}

/** Only generated state rolls back; lore, transcript and owner suppression stay outside it. */
export function snapshotStory(story: Snapshot): Snapshot {
  return structuredClone({
    scene: story.scene,
    memories: story.memories,
    threads: story.threads,
    relationship: story.relationship,
    thoughts: story.thoughts,
    summary: story.summary,
  });
}

/** Restore generated state without undoing later owner corrections, pins or deletions. */
export function restoreGeneratedState(
  current: Pick<StoredStory, 'memories' | 'suppression'>,
  beforeTurn: Snapshot,
  turnRevision: number,
): Snapshot {
  const restored = snapshotStory(beforeTurn);
  const normalized = (value: string) =>
    value.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
  const ownerMemories = current.memories
    .filter((m) => m.ownerRevision && m.ownerRevision > turnRevision)
    .map((m) => structuredClone(m));
  for (const memory of ownerMemories) {
    restored.memories = restored.memories.filter(
      (m) =>
        m.id !== memory.id && !(memory.corrected && normalized(m.key) === normalized(memory.key)),
    );
    restored.memories.push(memory);
  }
  const matches = (
    entry: { key: string; text: string },
    rule: StoredStory['suppression'][number],
  ) => normalized(entry.key) === normalized(rule.key) || normalized(entry.text).includes(rule.text);
  const suppressed = (entry: { key: string; text: string }) =>
    current.suppression.some((rule) => matches(entry, rule));
  // Corrections survive old-value suppression; explicit deletion always wins.
  restored.memories = restored.memories.filter(
    (m) =>
      !current.suppression.some((rule) => rule.reason === 'deletion' && matches(m, rule)) &&
      (m.corrected || !suppressed(m)),
  );
  filterDerivedState(restored, (entry) => !suppressed(entry));
  if (
    restored.scene &&
    current.suppression.some((rule) =>
      normalized(restored.scene!.text + ' ' + restored.scene!.fictionalTime).includes(rule.text),
    )
  )
    restored.scene = null;
  return restored;
}
