import type { PersistedStory, Snapshot, StoredStory } from './domain.ts';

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
