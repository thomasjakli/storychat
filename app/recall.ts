import type { BaseContext, StoredEntry } from './domain.ts';

const words = (value: string) =>
  value
    .normalize('NFKC')
    .toLowerCase()
    .match(/\p{L}+/gu) ?? [];
// Deliberately narrow lexical bridge for the observed flower-preference cases.
const flowers = /^(?:flowers?|blooms?|blossoms?|blume[n]?|blüten?|lieblingsblume[n]?)$/;
const preferences =
  /^(?:favou?rites?|prefer(?:s|red)?|likes?|lieblingsblume[n]?|bevorzug\p{L}*|liebt?|mag|liebsten)$/u;
const bouquet = /^(?:bouquets?|blumensträuß\p{L}*|blumenstrauß)$/u;
const firstPerson = /^(?:i|me|my|mine|ich|mir|mich|mein(?:e[nmrs]?)?)$/;

export function flowerPreferenceCue(context: BaseContext, query: string, previous: string) {
  const queryWords = words(query);
  const direct =
    queryWords.some((word) => flowers.test(word)) &&
    queryWords.some((word) => preferences.test(word) || word === 'freude');
  const indirect =
    queryWords.some((word) => bouquet.test(word)) &&
    queryWords.some((word) => firstPerson.test(word));
  const followsFlowerTopic = words(previous).some((word) => flowers.test(word));
  if (!direct && !indirect && !followsFlowerTopic) return () => 0;
  const playerName = words(context.persona.name)[0];
  const characterName = words(context.character.name)[0];
  function named(tokens: string[], name: string | undefined) {
    return !!name && (tokens.includes(name) || tokens.includes(name + 's'));
  }
  function actor(tokens: string[]) {
    const player = named(tokens, playerName);
    const character = named(tokens, characterName);
    return player === character ? undefined : player ? 'player' : 'character';
  }
  const requestedActor =
    actor(queryWords) ?? (queryWords.some((word) => firstPerson.test(word)) ? 'player' : undefined);
  return (entry: StoredEntry & { kind?: string }) => {
    if (entry.kind !== 'fact') return 0;
    const tokens = words(entry.key + ' ' + entry.text);
    if (
      !tokens.some((word) => flowers.test(word)) ||
      !tokens.some((word) => preferences.test(word))
    )
      return 0;
    const owner = actor(tokens);
    if (requestedActor && owner && owner !== requestedActor) return -1;
    if (direct) return owner && owner === requestedActor ? 6 : 3;
    return owner && owner === requestedActor ? 2 : 0;
  };
}
