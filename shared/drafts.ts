export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}
/** Memory wins after quota/permission failures, including failed deletions. */
export function createDraftStore(storage?: StorageLike) {
  const memory = new Map<string, unknown>();
  const prefix = 'storychat:editor:v1:';
  return {
    read<T>(key: string): T | null {
      if (memory.has(key)) return (memory.get(key) as T | null) ?? null;
      try {
        return JSON.parse(storage?.getItem(prefix + key) ?? 'null') as T | null;
      } catch {
        return null;
      }
    },
    write<T>(key: string, value: T): void {
      memory.set(key, value);
      try {
        storage?.setItem(prefix + key, JSON.stringify(value));
      } catch {
        /* In-memory draft remains available. */
      }
    },
    clear(key: string): void {
      memory.set(key, null);
      try {
        storage?.removeItem(prefix + key);
      } catch {
        /* Tombstone prevents stale storage resurrection. */
      }
    },
    clearAll(): void {
      for (const key of memory.keys()) memory.set(key, null);
      try {
        for (let i = (storage?.length ?? 0) - 1; i >= 0; i--) {
          const key = storage?.key?.(i);
          if (key?.startsWith('storychat:draft:') || key?.startsWith(prefix))
            storage?.removeItem(key);
        }
      } catch {
        /* Logout still clears all page-memory drafts. */
      }
    },
  };
}
