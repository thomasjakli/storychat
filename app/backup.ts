import type { FileHandle } from 'node:fs/promises';
import { readFile, open, lstat, unlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.ts';
import { exportData, importData } from './transfer.ts';
import { MediaStore, MAX_MEDIA_BACKUP_BYTES } from './media.ts';
import { exportBundle, stageBundle } from './media-transfer.ts';
import { acquireRuntimeLock } from '../provider/runtime-lock.ts';
import { protectDirectory } from '../provider/vault.ts';
import { readDiscoveryBackup } from './discovery.ts';
export async function backupDatabase(
  database: string,
  output: string,
  mediaDirectory = process.env.STORYCHAT_MEDIA_DIR,
) {
  database = resolve(database);
  output = resolve(output);
  if (database === output) throw Error('Backup output must differ from database.');
  const sourceStat = await lstat(database);
  if (!sourceStat.isFile() || sourceStat.isSymbolicLink())
    throw Error('Database must be a regular file.');
  const lock = await acquireRuntimeLock(database + '.lock');
  let store: Store | undefined,
    handle: FileHandle | null | undefined,
    created = false;
  try {
    store = new Store(database);
    const data = exportData(store, { includeHistory: true });
    const notebook = await exportBundle(
      data,
      mediaDirectory ? new MediaStore(mediaDirectory) : null,
    );
    const discovery = store.exportDiscovery();
    const bundle =
      discovery.packages.length ||
      discovery.activity.requests.length ||
      discovery.activity.kept.length ||
      discovery.activity.dismissed.length
        ? { format: 'storychat-recovery', version: 1, notebook, discovery }
        : notebook;
    const serialized = JSON.stringify(bundle);
    if (Buffer.byteLength(serialized) > MAX_MEDIA_BACKUP_BYTES) throw Error('Backup too large.');
    handle = await open(output, 'wx', 0o600);
    created = true;
    await handle.writeFile(serialized);
    await handle.sync();
    return { stories: data.stories.length };
  } catch (error) {
    await handle?.close();
    handle = null;
    if (created)
      await unlink(output).catch((e) => {
        if (e.code !== 'ENOENT') throw e;
      });
    throw error;
  } finally {
    await handle?.close();
    store?.close();
    await lock.release();
  }
}
export async function restoreDatabase(
  input: string,
  database: string,
  mediaDirectory = process.env.STORYCHAT_MEDIA_DIR,
) {
  input = resolve(input);
  database = resolve(database);
  const stat = await lstat(input);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_MEDIA_BACKUP_BYTES)
    throw Error('Invalid backup file.');
  const bytes = await readFile(input);
  if (bytes.length > MAX_MEDIA_BACKUP_BYTES) throw Error('Backup too large.');
  const data = JSON.parse(bytes.toString('utf8'));
  const wrapped = data?.format === 'storychat-recovery';
  if (
    wrapped &&
    (data.version !== 1 ||
      Object.keys(data).sort().join(',') !== 'discovery,format,notebook,version')
  )
    throw Error('Invalid recovery envelope.');
  const discovery = wrapped ? readDiscoveryBackup(data.discovery) : null;
  await protectDirectory(dirname(database));
  const lock = await acquireRuntimeLock(database + '.lock');
  let store: Store | null | undefined,
    staged: Awaited<ReturnType<typeof stageBundle>> | undefined,
    created = false;
  try {
    const reservation = await open(database, 'wx', 0o600);
    created = true;
    await reservation.close();
    store = new Store(database);
    staged = await stageBundle(
      wrapped ? data.notebook : data,
      mediaDirectory ? new MediaStore(mediaDirectory) : null,
    );
    if (discovery) store.restoreDiscovery(discovery);
    return importData(store, staged.data);
  } catch (error) {
    await staged?.rollback();
    store?.close();
    store = null;
    if (created) {
      for (const suffix of ['', '-wal', '-shm'])
        await unlink(database + suffix).catch((e) => {
          if (e.code !== 'ENOENT') throw e;
        });
    }
    throw error;
  } finally {
    store?.close();
    await lock.release();
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.umask(0o077);
  const [command, first, second] = process.argv.slice(2);
  Promise.resolve()
    .then(() => {
      if (!first || !second) throw Error();
      if (command === 'backup') return backupDatabase(first, second);
      if (command === 'restore') return restoreDatabase(first, second);
      throw Error();
    })
    .then((result) => console.log(JSON.stringify(result)))
    .catch(() => {
      console.error(
        'Backup operation failed. Check command, private paths, valid backup format and stopped application. Existing destination files are never overwritten.',
      );
      process.exitCode = 1;
    });
}
