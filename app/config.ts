import { open } from 'node:fs/promises';
import { fail } from './http/request.ts';
export async function readOwnerPassword(environment: NodeJS.ProcessEnv = process.env) {
  if (environment.STORYCHAT_PASSWORD && environment.STORYCHAT_PASSWORD_FILE)
    throw fail(
      'startup_configuration',
      'Set only STORYCHAT_PASSWORD or STORYCHAT_PASSWORD_FILE, not both.',
    );
  let password = environment.STORYCHAT_PASSWORD;
  if (environment.STORYCHAT_PASSWORD_FILE) {
    let handle;
    try {
      handle = await open(environment.STORYCHAT_PASSWORD_FILE, 'r');
      if (!(await handle.stat()).isFile()) throw new Error();
      const buffer = Buffer.alloc(1025);
      let size = 0;
      while (size < buffer.length) {
        const { bytesRead } = await handle.read(buffer, size, buffer.length - size, null);
        if (!bytesRead) break;
        size += bytesRead;
      }
      if (size > 1024) throw new Error();
      password = new TextDecoder('utf-8', { fatal: true })
        .decode(buffer.subarray(0, size))
        .replace(/\r?\n$/, '');
    } catch {
      throw fail(
        'startup_configuration',
        'Could not read the bounded UTF-8 owner password file. Check its path, permissions and size.',
      );
    } finally {
      await handle?.close();
    }
  }
  if (!password || password.length < 12 || password.length > 256)
    throw fail(
      'startup_configuration',
      'Set an owner password of 12–256 characters using STORYCHAT_PASSWORD or STORYCHAT_PASSWORD_FILE.',
    );
  return password;
}
