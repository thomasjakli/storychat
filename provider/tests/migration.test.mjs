import test from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv } from 'node:crypto';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Vault } from '../vault.ts';
import { createProvider } from '../../app/provider.ts';
import { tokenRecord } from '../auth.ts';
import { validateVaultData } from '../vault-data.ts';

test('version-1 encrypted storage and saved selection reconnect without moving or reauthorizing', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'storychat-provider-migration-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  // Original synthetic version-1 layout, written independently of Vault.save.
  const vault = new Vault(
    join(directory, 'data/provider-spike'),
    join(directory, 'secrets/provider-spike'),
  );
  const key = Buffer.alloc(32, 42);
  const id = '0123456789abcdef';
  const legacy = {
    version: 1,
    hostId: 'urn:uuid:synthetic-migration',
    accounts: {
      [id]: {
        client_id: 'synthetic-client',
        subject: 'synthetic-owner',
        access_token: 'SYNTHETIC_ACCESS',
        refresh_token: 'SYNTHETIC_REFRESH',
        expires_at: 4102444800000,
        scopes: ['chatgpt.tokens.use.direct'],
      },
      cleared: { client_id: 'synthetic-cleared', subject: 'synthetic-owner' },
    },
  };
  await vault.locked(async () => {
    await writeFile(vault.keyFile, key, { flag: 'wx', mode: 0o600 });
    const iv = Buffer.alloc(12, 7);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const body = Buffer.concat([cipher.update(JSON.stringify(legacy), 'utf8'), cipher.final()]);
    await writeFile(vault.file, Buffer.concat([iv, cipher.getAuthTag(), body]), { mode: 0o600 });
    await writeFile(
      join(vault.directory, 'connection.json'),
      JSON.stringify({ version: 1, accountId: id, model: 'synthetic-model' }),
      { mode: 0o600 },
    );
    assert.deepEqual(await vault.load(), legacy);
    await vault.save(await vault.load());
    // The rewritten vault can still be decoded using the original binary format.
    const bytes = await readFile(vault.file);
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    assert.deepEqual(
      JSON.parse(
        Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8'),
      ),
      legacy,
    );
  });
  let calls = 0;
  const provider = await createProvider({
    mode: 'chatgpt',
    accountId: '',
    model: '',
    dataDirectory: vault.directory,
    keyDirectory: vault.keyDirectory,
    fetcher: async (url) => {
      calls++;
      assert.equal(url, 'https://api.openai.com/v1/models');
      return Response.json({
        models: [{ slug: 'synthetic-model', display_name: 'Synthetic', visibility: 'list' }],
      });
    },
  });
  try {
    assert.equal(provider.model, 'synthetic-model');
    assert.equal(calls, 1, 'startup must neither refresh nor infer');
  } finally {
    await provider.close();
  }
  assert.deepEqual(await vault.load(), legacy);
  assert.deepEqual(await readFile(vault.keyFile), key);
});

test('untrusted token and persisted vault fields cannot masquerade as typed credentials', () => {
  const valid = {
    access_token: 'SYNTHETIC',
    refresh_token: 'SYNTHETIC',
    expires_in: 3600,
    token_type: 'Bearer',
    scope: 'chatgpt.tokens.use.direct',
  };
  for (const value of [
    null,
    [],
    { ...valid, access_token: {} },
    { ...valid, refresh_token: 7 },
    { ...valid, id_token: [] },
    { ...valid, expires_in: '3600' },
  ])
    assert.throws(() => tokenRecord(value, {}, { sub: 'synthetic' }, 'synthetic-client'), {
      code: 'permission_missing',
    });
  for (const accounts of [
    [],
    { synthetic: null },
    { synthetic: { scopes: [7] } },
    { synthetic: { refresh_token: {} } },
  ])
    assert.throws(
      () => validateVaultData({ version: 1, hostId: 'synthetic', accounts }),
      /Invalid vault data/,
    );
});
