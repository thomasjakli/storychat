/** Persisted application state and bounded provider context. No credentials. */
import type {
  Definition,
  Generation,
  Message,
  StateEntry,
  MemoryEntry,
  ThreadEntry,
  Story,
  ThoughtRequest,
  WritingControls,
  LoreEntry,
} from '../shared/contracts.ts';
export type DefinitionKind = 'character' | 'persona';
export type StateCategory = 'memories' | 'threads' | 'relationship' | 'thoughts';
export interface TimeStep {
  advanceMinutes: number | null;
  date: string | null;
  time: string | null;
  label: string;
  sources: string[];
  origin?: 'model' | 'reconstructed';
}
export interface TimelinePoint {
  segment: string;
  minute: number;
  date: string | null;
  time: string | null;
  label: string;
  sourceId: string;
  sources: string[];
  origin?: 'model' | 'reconstructed';
  storyDay: number;
  daySegment: string;
  dayPhase: string;
  dayConfidence: string;
  dayUncertain: boolean;
}
export interface ClockContext {
  current: TimelinePoint | null;
  byMessage: Map<string, TimelinePoint | null>;
  order: Map<string, number>;
  messageStarts: Map<string, TimelinePoint | { storyDay: number }>;
  invalidUsers: Set<string>;
}
export interface HistoricalEvidence {
  sourceId: string;
  text: string;
  activityRole?: string;
  startStoryDay: number | null;
  endStoryDay: number | null;
  dayChangesSinceEvidence: number | null;
  uncertain: boolean;
}
export interface TimeEvidence {
  recordId: string;
  sourceId: string | null;
  firstEvidencedAt: TimelinePoint | null;
  minutesSinceEvidence: number | null;
  calendarDaysSinceEvidence: number | null;
  narrativeDayChangesSinceEvidence?: number | null;
  dayCountUncertain?: boolean;
}
export interface SelectedTimeline {
  current: TimelinePoint | null;
  evidence: TimeEvidence[];
  evidenceLimit: number;
  coverage: string;
  historicalEvidence: HistoricalEvidence[];
  activityStartSourceId?: string | null;
}
export interface StoredMessage extends Message {
  storyTime?: TimeStep | null;
  origin?: 'generated' | 'imported';
  provenance?: { source: string; reference: string };
}
export interface StoredEntry extends StateEntry {
  ownerRevision?: number;
  originSources?: string[];
}
export type StoredMemory = StoredEntry & MemoryEntry;
export type StoredThread = StoredEntry & ThreadEntry;
export interface Suppression {
  key: string;
  text: string;
  reason: 'correction' | 'deletion';
}
export interface Scene {
  text: string;
  fictionalTime: string;
  sources: string[];
  revision?: number;
}
export interface Snapshot {
  scene: Scene | null;
  memories: StoredMemory[];
  threads: StoredThread[];
  relationship: StoredEntry[];
  thoughts: StoredEntry[];
  summary: string;
}
export interface BaseContext extends Snapshot {
  character: Definition;
  persona: Definition;
  controls: WritingControls;
  revision: number;
  messages: StoredMessage[];
  suppression: Suppression[];
  instructions: string;
  lore?: LoreEntry[];
  sourceIds?: string[];
  timeline?: SelectedTimeline;
  replySourceId?: string;
}
export interface StoryContext extends BaseContext {
  sourceIds: string[];
  timeline?: SelectedTimeline;
}
export interface SelectedContext extends StoryContext {
  timeline: SelectedTimeline;
}
export interface StoredGeneration extends Generation {
  assistantMessageId?: string;
  createdAt: string;
  completedAt?: string;
  context?: StoryContext;
  baseSnapshot?: Snapshot;
  replaces?: string;
  replacementFingerprint?: string;
}
export interface StoredThoughtRequest extends ThoughtRequest {
  createdAt: string;
  completedAt?: string;
  context?: StoryContext;
}
export interface StoredStory
  extends
    Omit<
      Story,
      | 'messages'
      | 'generations'
      | 'thoughtRequests'
      | 'memories'
      | 'threads'
      | 'relationship'
      | 'thoughts'
      | 'scene'
    >,
    Snapshot {
  messages: StoredMessage[];
  generations: StoredGeneration[];
  thoughtRequests: StoredThoughtRequest[];
  suppression: Suppression[];
  timeline?: { version: number; points: TimelinePoint[] };
  characterId?: string;
  personaId?: string;
}
/** Historical SQLite/portable records may predate lore and explicit thought requests. */
export interface PersistedStory extends Omit<StoredStory, 'lore' | 'thoughtRequests'> {
  lore?: LoreEntry[];
  thoughtRequests?: StoredThoughtRequest[];
}
export interface CharacterQuery {
  q?: string;
  category?: string;
  tag?: string;
  favorites?: boolean;
  archived?: string;
  gender?: string;
  sort?: string;
  offset?: number;
  limit?: number;
}
export interface TransferData {
  format: 'storychat';
  version: 1;
  library: { type: DefinitionKind; data: Definition }[];
  stories: PersistedStory[];
}
export interface MediaRecord {
  id: string;
  mime: string;
  width: number;
  height: number;
  bytes: number;
  checksum: string;
  thumbnailChecksum: string;
  createdAt: string;
}
export interface MediaAsset {
  meta: MediaRecord;
  image: string;
  thumbnail: string;
}
/** Image validation does not establish historical metadata timestamps. */
export interface DecodedMediaAsset extends Omit<MediaAsset, 'meta'> {
  meta: Omit<MediaRecord, 'createdAt'> & { createdAt?: unknown };
}
export interface MediaBundle {
  format: 'storychat-media';
  version: 1;
  data: TransferData;
  assets: MediaAsset[];
}
