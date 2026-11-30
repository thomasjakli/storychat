import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { ServerResponse } from 'node:http';
const assets = new Set([
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
]);
const types: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  webmanifest: 'application/manifest+json',
  png: 'image/png',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
};
/** Only the shell, install assets, and Vite's generated asset names are public. */
export async function serveStatic(
  path: string,
  res: ServerResponse,
  root: string,
  clientDirectory: string,
): Promise<boolean> {
  let file: string;
  if (path === '/' || path === '/index.html') file = resolve(clientDirectory, 'index.html');
  else if (assets.has(path.slice(1))) file = resolve(root, 'public', path.slice(1));
  else if (/^\/assets\/[A-Za-z0-9._-]+\.(?:js|css|woff2|png|svg)$/.test(path))
    file = resolve(clientDirectory, path.slice(1));
  else return false;
  let bytes: Buffer;
  try {
    bytes = await readFile(file);
  } catch {
    return false;
  }
  res.writeHead(200, {
    'Content-Type': types[file.split('.').pop() ?? ''] ?? 'application/octet-stream',
  });
  res.end(bytes);
  return true;
}
