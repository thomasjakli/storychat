/** Public application data only. Provider credentials never belong in these contracts. */
export type LibraryKind = 'characters' | 'personas';
export type Gender = 'unspecified' | 'woman' | 'man' | 'nonbinary' | 'other';
export interface Definition {
  id: string;
  name: string;
  definition: string;
  version: number;
  createdAt: string;
  updatedAt?: string;
  archived?: boolean;
  draft?: boolean;
  favorite?: boolean;
  cover?: string;
  focalPoint?: { x: number; y: number };
  gender?: Gender;
  age?: number | null;
  likes?: string;
  dislikes?: string;
  opening?: string;
  subtitle?: string;
  intro?: string;
  pronouns?: string;
  category?: string;
  tags?: string[];
  origin?: Record<string, string>;
}
export type DefinitionSummary = Pick<Definition, 'id' | 'name' | 'version'> &
  Partial<Omit<Definition, 'id' | 'name' | 'version' | 'definition'>>;
export type DefinitionInput = Omit<Definition, 'id' | 'version' | 'createdAt' | 'updatedAt'>;
export interface WritingControls {
  tone: string;
  detail: 'minimal' | 'balanced' | 'rich';
  length: 'short' | 'medium' | 'long';
}
export interface Message {
  id: string;
  role: 'user' | 'assistant';
  personaName?: string;
  text: string;
  createdAt: string;
  kind?: 'intro' | 'opening' | 'thought';
  superseded?: boolean;
  generationId?: string;
  sources?: string[];
}
export interface StateEntry {
  id: string;
  key: string;
  text: string;
  sources: string[];
  revision: number;
  kind?: 'fact' | 'belief' | 'event';
  status?: 'pending' | 'completed' | 'cancelled' | 'superseded';
  pinned?: boolean;
  corrected?: boolean;
  conflict?: boolean;
}
export interface MemoryEntry extends StateEntry {
  kind: 'fact' | 'belief' | 'event';
}
export interface ThreadEntry extends StateEntry {
  status: 'pending' | 'completed' | 'cancelled' | 'superseded';
}
export type RequestStatus =
  'pending' | 'completed' | 'failed' | 'interrupted' | 'cancelled' | 'superseded';
export interface Generation {
  id: string;
  requestId: string;
  userMessageId: string;
  status: RequestStatus;
  revision: number;
  error?: string;
}
export interface ThoughtRequest {
  requestId: string;
  status: RequestStatus;
  messageId?: string;
  replaceId?: string;
  revision: number;
  error?: string;
}
export interface LoreEntry {
  id: string;
  title: string;
  text: string;
  alwaysInclude?: boolean;
}
export interface Story {
  id: string;
  title: string;
  character: Definition;
  persona: Definition;
  revision: number;
  controls: WritingControls;
  messages: Message[];
  memories: MemoryEntry[];
  threads: ThreadEntry[];
  relationship: StateEntry[];
  thoughts: StateEntry[];
  scene: { text: string; fictionalTime: string; sources: string[] } | null;
  summary: string;
  generations: Generation[];
  thoughtRequests: ThoughtRequest[];
  lore: LoreEntry[];
}
export interface StorySummary {
  id: string;
  title: string;
  character: DefinitionSummary;
  persona: DefinitionSummary;
  revision: number;
  lastActivity: string;
  lastMessage: string;
}
export interface Library {
  characters: DefinitionSummary[];
  personas: DefinitionSummary[];
  stories: StorySummary[];
}
export interface ApiFailure {
  code: string;
  message: string;
}
export interface Session {
  authenticated: boolean;
  provider: string;
  model: string;
  providerError?: ApiFailure | null;
}
export interface CharacterPage {
  items: DefinitionSummary[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}
export interface MediaUsage {
  bytes: number;
  assets: number;
  maxBytes: number;
  unreferenced: { id: string; bytes: number }[];
}
export interface TransferLimits {
  notebookBytes: number;
  itemBytes: number;
  uploadBytes: number;
}
export interface ItemPreview {
  type: 'character' | 'persona';
  data: Definition;
  thumbnail: string | null;
  status: 'draft' | 'ready';
}
export interface TurnAttempt {
  requestId: string;
  text: string;
}
export interface ReplacementAttempt {
  requestId: string;
  generationId: string;
  revision: number;
  text?: string;
}
export function isGenerating(story: Story | null): boolean {
  return (
    !!story &&
    (story.generations.some((g) => g.status === 'pending') ||
      (story.thoughtRequests ?? []).some((r) => r.status === 'pending'))
  );
}
