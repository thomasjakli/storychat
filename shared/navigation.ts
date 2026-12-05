export type Route =
  | { name: 'stories' | 'discover' | 'characters' | 'personas' | 'settings' }
  | { name: 'story' | 'character' | 'persona'; id: string };
export function parseRoute(hash: string): Route {
  const value = hash.replace(/^#/, '');
  const match = /^(story|character|persona)\/(.+)$/.exec(value);
  if (match) {
    try {
      return {
        name: match[1] as 'story' | 'character' | 'persona',
        id: decodeURIComponent(match[2]),
      };
    } catch {
      return { name: 'stories' };
    }
  }
  return {
    name: ['discover', 'characters', 'personas', 'settings'].includes(value)
      ? (value as 'discover' | 'characters' | 'personas' | 'settings')
      : 'stories',
  };
}
/** A response can apply only while the operation's navigation/session is current. */
export function createEpoch() {
  let version = 0;
  return {
    invalidate: () => ++version,
    capture: () => {
      const captured = version;
      return () => version === captured;
    },
  };
}
