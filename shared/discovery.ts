export const discoveryFields = {
  title: 120,
  characterName: 100,
  hook: 300,
  genre: 80,
  expectations: 240,
  premise: 600,
  role: 400,
  situation: 400,
  definition: 2400,
  intro: 1200,
  opening: 1600,
  background: 1200,
  beliefs: 1200,
  directions: 1200,
} as const;

export type DiscoveryFields = Record<keyof typeof discoveryFields, string>;
export const MAX_DISCOVERY_IDEA_LENGTH = 600;
export type DiscoveryInput = { language: 'en' | 'de' } & (
  { premises: string[]; idea?: never } | { idea: string; premises?: never }
);
export type DiscoveryPackage = DiscoveryFields & { id: string; version: 1 };
export type DiscoverySummary = Pick<
  DiscoveryPackage,
  | 'id'
  | 'title'
  | 'characterName'
  | 'hook'
  | 'genre'
  | 'expectations'
  | 'premise'
  | 'role'
  | 'situation'
>;
export interface DiscoveryRequest {
  id: string;
  status: 'pending' | 'complete' | 'failed' | 'interrupted';
  error?: string;
}
export interface DiscoveryShelf {
  items: (DiscoverySummary & { kept: boolean })[];
  request: DiscoveryRequest | null;
  available: boolean;
}
