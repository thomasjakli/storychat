import type {
  StoredStory,
  StoredEntry,
  StoredMemory,
  StoredThread,
  SelectedContext,
  BaseContext,
  TimelinePoint,
} from './domain.ts';
import type { LoreEntry } from '../shared/contracts.ts';
import { LORE_LIMITS } from '../shared/lore.ts';
import { projectLore } from './lore.ts';
// Durable state is not a prompt. Select evidence without mutating stored records.
import { timelineContext, evidenceTimes, RELATIVE_ORIGIN_LABEL } from './timeline.ts';
import { recallTimeEvidence, rankTimeEntries, activityStartSource } from './narrative-time.ts';
import { flowerPreferenceCue } from './recall.ts';
export const CONTEXT_CHARACTERS = 120000;
export const CONTEXT_BYTES = 128000;
const normalize = (value: string) =>
  value.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g, ' ').trim();
const tokens = (value: string) => new Set(normalize(value).match(/[\p{L}\p{N}]{3,}/gu) ?? []);
const stopwords = new Set(
  'the and that this with from have what would about your you our are was were can could should continue next then der die das und ein eine einer einen einem mit von ist sind war wie was wir ich du sie den dem des auch weiter bitte'.split(
    ' ',
  ),
);
const loreStopwords = new Set(
  'about after also and are ask before could from had has have her here him his how into its just know like look more off one only other our out said say see she some tell than that their them there they this those through too want was were what when where which who will with would you your aber als auch auf aus bei bis bitte dann das dem den der des die doch dort durch ein eine einem einen einer etwas für hat hier ich ihm ihn ihr ihre ist kann kein mit noch nur oder sein seine sich sie sind über und uns vom von vor war was wegen weil wenn wer wie wird wir wo zum zur'.split(
    ' ',
  ),
);
const lorePhrase = (value: string) =>
  normalize(value)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const loreWords = (value: string) =>
  [...tokens(value)].filter((word) => !stopwords.has(word) && !loreStopwords.has(word));

function rankLore(entries: LoreEntry[], latest: string, previous: string, scene: string) {
  const cues = [
    { text: latest, exact: 80, title: 12, body: 4 },
    { text: previous, exact: 28, title: 5, body: 2 },
    { text: scene, exact: 22, title: 4, body: 1 },
  ].map(({ text, ...weights }) => ({
    ...weights,
    phrase: ` ${lorePhrase(text)} `,
    words: loreWords(text),
  }));
  return entries
    .filter((entry) => !entry.alwaysInclude)
    .map((entry) => {
      const title = lorePhrase(entry.title);
      const titleWords = new Set(loreWords(title));
      const bodyWords = new Set(loreWords(entry.text));
      let score = 0;
      for (const cue of cues) {
        if (titleWords.size && cue.phrase.includes(` ${title} `)) score += cue.exact;
        score += Math.min(3, cue.words.filter((word) => titleWords.has(word)).length) * cue.title;
        score += Math.min(4, cue.words.filter((word) => bodyWords.has(word)).length) * cue.body;
      }
      return { entry, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ entry }) => entry);
}
const project = <T extends { sources: string[] }>(entry: T) => ({
  ...structuredClone(entry),
  sources: [...new Set(entry.sources)].slice(-16),
});

export function selectContext(
  story: StoredStory,
  base: BaseContext,
  replySourceId?: string,
): SelectedContext {
  const clock = timelineContext(story);
  const savedLore = story.lore ?? [];
  const lore = savedLore.filter((entry) => entry.alwaysInclude).map(projectLore);
  const context: SelectedContext = {
    ...base,
    lore,
    sourceIds: [],
    timeline: {
      current: clock.current,
      evidence: [],
      evidenceLimit: 64,
      coverage: 'narrative-day-inference',
      historicalEvidence: recallTimeEvidence(story, clock, base.messages.at(-1)?.text ?? ''),
    },
  };
  const storedEntries = new Map(
    (['threads', 'memories', 'relationship'] as const).flatMap((k) =>
      story[k].map((e) => [e.id, e]),
    ),
  );
  while (Buffer.byteLength(JSON.stringify(context.timeline.historicalEvidence)) > 8000)
    context.timeline.historicalEvidence.pop();
  context.timeline.activityStartSourceId = activityStartSource(
    context.timeline.historicalEvidence,
    context.messages.at(-1)?.text ?? '',
  );
  const thoughtIds = new Set(story.messages.filter((m) => m.kind === 'thought').map((m) => m.id));
  context.memories = [];
  context.threads = [];
  context.relationship = [];
  context.thoughts = [];
  // The stored summary is a legacy, first-record excerpt. Selected structured
  // evidence is authoritative; repeating the excerpt would reintroduce stale facts.
  context.summary = '';
  if (context.scene) context.scene = project(context.scene);
  if (replySourceId) context.replySourceId = replySourceId;
  // A conventional relative origin contains no selected narrative evidence and
  // must not authorize citing an otherwise unselected historical message.
  const timeSources = (point: TimelinePoint | null) =>
    point?.label === RELATIVE_ORIGIN_LABEL ? [] : (point?.sources ?? []);
  const refreshSources = () => {
    context.timeline.evidence = evidenceTimes(
      rankTimeEntries(
        [...context.threads, ...context.memories, ...context.relationship].map(
          (e) => storedEntries.get(e.id) ?? e,
        ),
        context.messages.at(-1)?.text ?? '',
      ),
      clock,
    );
    while (Buffer.byteLength(JSON.stringify(context.timeline.evidence)) > 8000)
      context.timeline.evidence.pop();
    context.sourceIds = [
      ...new Set([
        ...context.messages.map((m) => m.id),
        ...(['memories', 'threads', 'relationship', 'thoughts'] as const).flatMap((key) =>
          context[key].flatMap((m) => m.sources),
        ),
        ...(context.scene?.sources ?? []),
        ...timeSources(clock.current),
        ...context.timeline.evidence.flatMap((e) => (e.sourceId ? [e.sourceId] : [])),
        ...context.timeline.evidence.flatMap((e) => timeSources(e.firstEvidencedAt)),
        ...context.timeline.historicalEvidence.map((e) => e.sourceId),
      ]),
    ].filter((id) => !thoughtIds.has(id));
    if (replySourceId) context.sourceIds.push(replySourceId);
  };
  const fits = () => {
    refreshSources();
    const serialized = JSON.stringify(context);
    return (
      serialized.length <= CONTEXT_CHARACTERS && Buffer.byteLength(serialized) <= CONTEXT_BYTES
    );
  };
  const mandatory = new Set(story.memories.filter((m) => m.pinned || m.corrected));
  // Keep alternative facts alongside protected conflicting facts.
  const protectedKeys = new Set(
    [...mandatory].filter((m) => m.kind === 'fact').map((m) => normalize(m.key)),
  );
  for (const m of story.memories)
    if (m.kind === 'fact' && protectedKeys.has(normalize(m.key))) mandatory.add(m);
  context.memories.push(...[...mandatory].map(project));
  if (!fits())
    throw Object.assign(
      new Error(
        'Protected story context exceeds the request budget. Export a backup, then review oversized pinned/corrected facts, suppression records or character/persona definitions; nothing was removed.',
      ),
      { code: 'context_limit' },
    );
  const initial = JSON.stringify(context);
  // Reserve room for a compact, deterministic excerpt of selected evidence.
  let remainingCharacters = CONTEXT_CHARACTERS - initial.length - 12000;
  let remainingBytes = CONTEXT_BYTES - Buffer.byteLength(initial) - 24000;

  const latest = replySourceId ? context.messages.at(-1) : undefined;
  const previousLoreMessage = context.messages.at(replySourceId ? -2 : -1);
  const rankedLore = rankLore(
    savedLore,
    latest?.text ?? '',
    previousLoreMessage?.text.slice(-500) ?? '',
    context.scene?.text ?? '',
  );
  const initialLore = JSON.stringify(lore);
  let loreCharacters = LORE_LIMITS.contextCharacters - initialLore.length;
  let loreBytes = LORE_LIMITS.contextBytes - Buffer.byteLength(initialLore);
  for (const entry of rankedLore) {
    const projected = projectLore(entry);
    const addition = (lore.length ? ',' : '') + JSON.stringify(projected);
    const characters = addition.length;
    const bytes = Buffer.byteLength(addition);
    if (
      characters > Math.min(loreCharacters, remainingCharacters) ||
      bytes > Math.min(loreBytes, remainingBytes)
    )
      continue;
    lore.push(projected);
    loreCharacters -= characters;
    loreBytes -= bytes;
    remainingCharacters -= characters;
    remainingBytes -= bytes;
  }

  const query = tokens(latest?.text ?? '');
  for (const word of stopwords) query.delete(word);
  // Only short, explicitly referential questions borrow the immediately
  // preceding topic. Other turns keep the latest cue and scene ranking.
  const followsTopic =
    latest?.role === 'user' &&
    /^(?:which (?:ones?|of those)\b|(?:welche|welches|welchen) (?:mag|möchte|davon)\b)/i.test(
      latest.text.trimStart(),
    ) &&
    latest.text.length <= 120;
  const previous = followsTopic ? context.messages.at(-2) : undefined;
  const previousText =
    previous?.kind === 'intro' || previous?.kind === 'opening'
      ? ''
      : (previous?.text.slice(-320) ?? '');
  const previousTopic = new Set([...tokens(previousText)].slice(-12));
  for (const word of stopwords) previousTopic.delete(word);
  const preferenceCue = flowerPreferenceCue(context, latest?.text ?? '', previousText);
  const sceneTokens = tokens(context.scene?.text ?? '');
  const score = (entry: StoredEntry) => {
    const preference = preferenceCue(entry);
    if (preference < 0) return 0;
    const words = tokens(`${entry.key} ${entry.text}`);
    let value = preference;
    for (const word of query) if (words.has(word)) value += 8;
    let followUpMatches = 0;
    for (const word of previousTopic) if (!query.has(word) && words.has(word)) followUpMatches++;
    value += Math.min(followUpMatches, 3);
    for (const word of sceneTokens) if (!stopwords.has(word) && words.has(word)) value += 1;
    return value;
  };
  type Candidate = (
    | { category: 'memories'; entry: StoredMemory }
    | { category: 'threads'; entry: StoredThread }
    | { category: 'relationship' | 'thoughts'; entry: StoredEntry }
  ) & { index: number; score: number; pending: boolean };
  const rank = <T extends StoredEntry>(entry: T, index: number) => ({
    entry,
    index,
    score: score(entry),
    pending: false,
  });
  const candidates: Candidate[] = [
    ...story.memories
      .map((entry, index) => ({
        ...rank(entry, index),
        category: 'memories' as const,
      }))
      .filter(({ entry }) => !mandatory.has(entry)),
    ...story.threads.map((entry, index) => ({
      ...rank(entry, index),
      category: 'threads' as const,
      pending: entry.status === 'pending',
    })),
    ...story.relationship.map((entry, index) => ({
      ...rank(entry, index),
      category: 'relationship' as const,
    })),
    ...story.thoughts.map((entry, index) => ({
      ...rank(entry, index),
      category: 'thoughts' as const,
    })),
  ];
  for (const m of story.messages
    .filter((m) => m.kind === 'thought' && !m.superseded && m.sources?.length)
    .slice(-8)) {
    const entry = {
      id: m.id,
      key: 'thought.' + m.id,
      text: m.text,
      sources: m.sources!,
      revision: story.revision,
    };
    candidates.push({
      category: 'thoughts',
      entry,
      index: story.thoughts.length + candidates.length,
      score: score(entry),
      pending: false,
    });
  }
  // Relevant evidence first; unresolved plans outrank unrelated historic records.
  candidates.sort(
    (a, b) =>
      Number(b.score > 0) - Number(a.score > 0) ||
      Number(b.pending) - Number(a.pending) ||
      b.score - a.score ||
      (b.entry.revision ?? 0) - (a.entry.revision ?? 0) ||
      b.index - a.index,
  );
  const selected = new Set<StoredEntry>(mandatory);
  const factGroups = new Map<string, StoredMemory[]>();
  for (const m of story.memories)
    if (m.kind === 'fact') {
      const key = normalize(m.key);
      if (!factGroups.has(key)) factGroups.set(key, []);
      factGroups.get(key)!.push(m);
    }
  const selectEntries = <T extends StoredEntry>(entries: T[], target: T[]) => {
    const projected = entries.map(project);
    // Conservative additive accounting includes every possible new whitelist ID,
    // even duplicates. Avoid serializing the full prompt for every stored record.
    const addition = projected
      .map(
        (entry) =>
          JSON.stringify(entry) +
          ',' +
          entry.sources.map((id) => JSON.stringify(id) + ',').join(''),
      )
      .join(',');
    const characters = addition.length,
      bytes = Buffer.byteLength(addition);
    if (characters > remainingCharacters || bytes > remainingBytes) return;
    target.push(...projected);
    remainingCharacters -= characters;
    remainingBytes -= bytes;
    for (const entry of entries) selected.add(entry);
  };
  for (const candidate of candidates) {
    if (selected.has(candidate.entry)) continue;
    if (candidate.category === 'memories') {
      const entries =
        candidate.entry.kind === 'fact'
          ? factGroups.get(normalize(candidate.entry.key))!.filter((entry) => !selected.has(entry))
          : [candidate.entry];
      selectEntries(entries, context.memories);
    } else if (candidate.category === 'threads') {
      selectEntries([candidate.entry], context.threads);
    } else {
      selectEntries([candidate.entry], context[candidate.category]);
    }
  }
  context.summary = [
    ...context.memories.map((m) => `[${m.kind}${m.conflict ? ', conflicting' : ''}] ${m.text}`),
    ...context.threads.map((m) => `[${m.status}] ${m.text}`),
    ...context.relationship.map((m) => `[relationship] ${m.text}`),
  ]
    .join('\n')
    .slice(0, 6000);
  refreshSources();
  // Mandatory evidence may leave less than the summary reservation. The excerpt
  // is redundant with selected structured state and may be shortened safely.
  while (!fits() && context.summary.length)
    context.summary = context.summary.slice(0, Math.floor(context.summary.length / 2));
  if (!fits())
    throw Object.assign(
      new Error(
        'Protected story context exceeds the request budget; review protected facts and definitions after exporting a backup. Nothing was removed.',
      ),
      { code: 'context_limit' },
    );
  return structuredClone(context);
}
