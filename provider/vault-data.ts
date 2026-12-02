import { isRecord } from './contracts.ts';
import type { Account, HandoffHeader, VaultData } from './contracts.ts';

function check(value: unknown): asserts value {
  if (!value) throw new Error('Invalid vault data.');
}
function account(value: unknown): asserts value is Account {
  check(isRecord(value));
  // Historical synthetic/cleared records may omit registration fields. Validate
  // fields when present; operations requiring an identity validate it separately.
  for (const key of [
    'client_id',
    'subject',
    'issuer',
    'email',
    'access_token',
    'refresh_token',
    'id_token',
    'token_type',
  ])
    check(value[key] === undefined || typeof value[key] === 'string');
  check(
    value.expires_at === undefined ||
      (typeof value.expires_at === 'number' && Number.isFinite(value.expires_at)),
  );
  check(
    value.scopes === undefined ||
      (Array.isArray(value.scopes) &&
        value.scopes.every((scope: unknown) => typeof scope === 'string')),
  );
}
function header(value: unknown): asserts value is HandoffHeader {
  check(
    isRecord(value) &&
      value.version === 1 &&
      typeof value.requestId === 'string' &&
      typeof value.targetHostId === 'string' &&
      typeof value.createdAt === 'number' &&
      typeof value.expiresAt === 'number',
  );
}
export function validateVaultData(value: unknown): asserts value is VaultData {
  check(
    isRecord(value) &&
      value.version === 1 &&
      typeof value.hostId === 'string' &&
      value.hostId &&
      isRecord(value.accounts),
  );
  for (const item of Object.values(value.accounts)) account(item);
  if (value.handoff === undefined) return;
  check(
    isRecord(value.handoff) && isRecord(value.handoff.requests) && isRecord(value.handoff.exports),
  );
  for (const entry of Object.values(value.handoff.requests)) {
    check(isRecord(entry));
    header(entry.request);
    check(isRecord(entry.request) && typeof entry.request.publicKey === 'string');
    check(entry.state === 'pending' || entry.state === 'consumed');
    if (entry.state === 'consumed')
      check(typeof entry.bundleHash === 'string' && typeof entry.accountId === 'string');
  }
  for (const entry of Object.values(value.handoff.exports)) {
    check(
      isRecord(entry) &&
        typeof entry.accountId === 'string' &&
        typeof entry.requestHash === 'string',
    );
    header(entry.bundle);
    check(isRecord(entry.bundle));
    for (const key of ['encryptedKey', 'iv', 'tag', 'ciphertext'])
      check(typeof entry.bundle[key] === 'string');
  }
}
