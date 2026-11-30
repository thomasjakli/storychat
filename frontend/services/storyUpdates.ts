import type { Story } from '../../shared/contracts.ts';

/** One ordering boundary for polls, reconnect reads and acknowledged mutations. */
export function createStoryUpdates(
  getStory: () => Story | null,
  setStory: (story: Story) => void,
  valid: () => boolean,
) {
  let epoch = 0;
  function apply(value: Story): boolean {
    const current = getStory();
    if (!valid() || !current || current.id !== value.id || value.revision < current.revision)
      return false;
    setStory(value);
    return true;
  }
  return {
    beginRead() {
      const request = ++epoch;
      const current = () => valid() && request === epoch;
      return {
        current,
        accept: (value: Story) => current() && apply(value),
      };
    },
    mutation(value: Story) {
      // Discard every read started before this acknowledgement, even at equal revisions.
      epoch++;
      return apply(value);
    },
  };
}
