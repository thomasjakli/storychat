/** Server-only provider state. Persisted field names remain compatible with vault version 1. */
export interface Account {
  client_id?: string;
  subject?: string;
  issuer?: string;
  email?: string;
  access_token?: string;
  refresh_token?: string;
  id_token?: string;
  scopes?: string[];
  expires_at?: number;
  token_type?: string;
}
export interface HandoffHeader {
  version: number;
  requestId: string;
  targetHostId: string;
  createdAt: number;
  expiresAt: number;
}
export interface HandoffRequest extends HandoffHeader {
  publicKey: string;
}
export interface HandoffBundle extends HandoffHeader {
  encryptedKey: string;
  iv: string;
  tag: string;
  ciphertext: string;
}
export interface HandoffLedger {
  requests: Record<
    string,
    {
      request: HandoffRequest;
      state: 'pending' | 'consumed';
      bundleHash?: string;
      accountId?: string;
    }
  >;
  exports: Record<string, { accountId: string; requestHash: string; bundle: HandoffBundle }>;
}
export interface VaultData {
  version: number;
  hostId: string;
  accounts: Record<string, Account>;
  handoff?: HandoffLedger;
}
export type Fetcher = typeof fetch;
export interface Model {
  slug: string;
  display_name: string;
}
export interface GenerationInput {
  model: string;
  input: { role: string; content: string }[];
  sourceIds: string[];
  onDelta?: (text: string) => void;
  signal?: AbortSignal;
}
export interface StructuredInput<T> extends GenerationInput {
  instructions: string;
  schema: Record<string, unknown>;
  validate: (text: string, sources: string[]) => T;
}
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export function errorCode(error: unknown): unknown {
  return isRecord(error) ? error.code : undefined;
}
