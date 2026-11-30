import type { IncomingMessage, ServerResponse } from 'node:http';
import { MAX_TRANSFER_BYTES } from '../transfer.ts';
export function fail(code: string, message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}
export async function body(req: IncomingMessage, limit = 32768): Promise<Record<string, unknown>> {
  let bytes = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > limit)
      throw fail(limit >= MAX_TRANSFER_BYTES ? 'transfer_limit' : 'invalid', 'Request too large.');
    chunks.push(chunk);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (!value || Array.isArray(value) || typeof value !== 'object') throw Error();
    return value as Record<string, unknown>;
  } catch {
    throw fail('invalid', 'Expected JSON object.');
  }
}
export function send(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}
