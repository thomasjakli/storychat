import { libraryRoutes } from './http/library.ts';
import { readOwnerPassword } from './config.ts';
export { readOwnerPassword } from './config.ts';
import { publicFailure, failureStatus } from './http/errors.ts';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { StoryProvider } from './provider-contract.ts';
import type { ApplicationOptions } from './server-options.ts';
import { body, send, fail } from './http/request.ts';
import { serveStatic } from './http/static.ts';
import { createGenerationQueue } from './generation.ts';
import { failureCode } from '../shared/errors.ts';
import { MAX_DISCOVERY_IDEA_LENGTH } from '../shared/discovery.ts';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.ts';
import {
  exportBundle,
  stageBundle,
  validateItemBundle,
  stageValidatedItemBundle,
} from './media-transfer.ts';
import {
  MediaStore,
  MAX_UPLOAD_BYTES,
  MAX_MEDIA_BACKUP_BYTES,
  collectMediaReferences,
} from './media.ts';
import { exportData, importData, MAX_TRANSFER_BYTES } from './transfer.ts';
import { exportItem, importItem } from './item-transfer.ts';
import { createProvider } from './provider.ts';
import { protectDirectory } from '../provider/vault.ts';
import { acquireRuntimeLock } from '../provider/runtime-lock.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
/** Injectable store/provider make HTTP tests deterministic without live credentials. */
export function createApplication({
  store,
  provider,
  password,
  origin,
  secureCookies = false,
  shutdownTimeoutMs = 195_000,
  media,
  clientDirectory = resolve(root, 'dist/client'),
}: ApplicationOptions) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 256)
    throw new Error('Set STORYCHAT_PASSWORD to a unique password of 12–256 characters.');
  const salt = randomBytes(32),
    hash = scryptSync(password, salt, 32);
  const sessions = new Map<string, number>(),
    failures = new Map<string, { count: number; until: number }>();
  const queue = createGenerationQueue((error) => publicFailure(error).code),
    jobs = queue.jobs;
  let importing = false,
    mutationTail: Promise<void> = Promise.resolve();
  let stopping = false,
    closing: Promise<void> | undefined;
  const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    if (stopping)
      return send(res, 503, {
        error: {
          code: 'shutting_down',
          message: 'The server is stopping. Your saved story is preserved.',
        },
      });
    let releaseMutation: (() => void) | undefined;
    try {
      const url = new URL(req.url ?? '/', 'http://localhost'),
        path = url.pathname;
      const expectedOrigin =
        origin ||
        `http://${(server.address() as AddressInfo).address === '::1' ? '[::1]' : '127.0.0.1'}:${(server.address() as AddressInfo).port}`;
      // Installed-app launches and external links can be cross-site top-level
      // navigations. Permit only the public application shell in that context;
      // APIs, assets, framed documents and every mutation retain the strict rule.
      const shellNavigation =
        req.method === 'GET' &&
        ['/', '/index.html'].includes(path) &&
        req.headers['sec-fetch-mode'] === 'navigate' &&
        req.headers['sec-fetch-dest'] === 'document';
      if (
        req.headers.host !== new URL(expectedOrigin).host ||
        (req.headers.origin && req.headers.origin !== expectedOrigin) ||
        (req.headers['sec-fetch-site'] === 'cross-site' && !shellNavigation)
      )
        return send(res, 403, {
          error: { code: 'forbidden', message: 'Use the configured application origin.' },
        });
      if (req.method === 'GET' && path === '/health') return send(res, 200, { status: 'ok' });
      const token = /(?:^|;\s*)storychat=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
      const authenticated = !!token && (sessions.get(token) ?? 0) > Date.now();
      if (token && !authenticated) sessions.delete(token!);
      const cookie = (value: string) =>
        `storychat=${value}; Path=/; HttpOnly; SameSite=Strict; ${secureCookies ? 'Secure; ' : ''}Max-Age=${value ? 28800 : 0}`;
      if (req.method === 'GET' && path === '/api/session')
        return send(res, 200, {
          authenticated,
          provider: provider.name,
          model: provider.model || '',
          providerError: provider.unavailable ? publicFailure(provider.unavailable) : null,
        });
      if (req.method === 'POST' && path === '/api/login') {
        const key = req.socket.remoteAddress ?? 'unknown',
          recent = failures.get(key);
        if (recent && recent.until > Date.now() && recent.count >= 10)
          return send(res, 429, {
            error: { code: 'rate_limited', message: 'Too many login attempts. Wait five minutes.' },
          });
        const data = await body(req),
          supplied =
            typeof data.password === 'string' && data.password.length <= 256 ? data.password : '';
        if (!timingSafeEqual(hash, scryptSync(supplied, salt, 32))) {
          failures.set(key, {
            count: (recent?.until ?? 0) > Date.now() ? (recent?.count ?? 0) + 1 : 1,
            until: Date.now() + 300000,
          });
          return send(res, 401, {
            error: { code: 'unauthorized', message: 'Password not accepted.' },
          });
        }
        failures.delete(key);
        for (const [id, expiry] of sessions) if (expiry <= Date.now()) sessions.delete(id);
        if (sessions.size >= 20) sessions.delete(sessions.keys().next().value!);
        const id = randomBytes(32).toString('hex');
        sessions.set(id, Date.now() + 28800000);
        res.setHeader('Set-Cookie', cookie(id));
        return send(res, 200, { authenticated: true });
      }
      if (path.startsWith('/speech-spike') || path.startsWith('/speech-assets/')) {
        if (!authenticated)
          return send(res, 401, {
            error: { code: 'unauthorized', message: 'Sign in to Storychat first.' },
          });
        if (req.method !== 'GET')
          return send(res, 405, { error: { code: 'invalid', message: 'Read only.' } });
        const pages = [
          'index.html',
          'app.js',
          'style.css',
          'worker.js',
          'capture.js',
          'assets.json',
          'TRANSFORMERS-LICENSE.txt',
          'WHISPER-LICENSE.txt',
        ];
        const name =
          path === '/speech-spike/' || path === '/speech-spike'
            ? 'index.html'
            : path.slice('/speech-spike/'.length);
        let file;
        if (path.startsWith('/speech-assets/')) {
          const manifest = JSON.parse(
            await readFile(resolve(root, 'speech-spike/assets.json'), 'utf8'),
          );
          const asset = path.slice('/speech-assets/'.length);
          if (!manifest.files.some((f: { path: string }) => f.path === asset))
            throw fail('not_found', 'Unknown speech asset.');
          file = resolve(
            process.env.STORYCHAT_SPEECH_ASSETS || resolve(root, 'data/speech-assets'),
            asset,
          );
        } else {
          if (!pages.includes(name)) throw fail('not_found', 'Unknown speech page.');
          file = resolve(root, 'speech-spike', name);
        }
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self'; worker-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        );
        const mime: Record<string, string> = {
          html: 'text/html; charset=utf-8',
          js: 'text/javascript',
          mjs: 'text/javascript',
          css: 'text/css',
          json: 'application/json',
          wasm: 'application/wasm',
        };
        let bytes;
        try {
          bytes = await readFile(file);
        } catch {
          throw fail('not_found', 'Speech assets not prepared.');
        }
        res.writeHead(200, {
          'Content-Type': mime[file.split('.').pop() ?? ''] || 'application/octet-stream',
        });
        return res.end(bytes);
      }
      if (path.startsWith('/api/')) {
        if (!authenticated)
          return send(res, 401, {
            error: { code: 'unauthorized', message: 'Owner sign-in required.' },
          });
        if (req.method !== 'GET' || req.url?.split('?')[0] === '/api/export') {
          const previous = mutationTail;
          mutationTail = new Promise<void>((resolve) => {
            releaseMutation = resolve;
          });
          await previous;
        }

        if (importing && req.method !== 'GET') throw fail('conflict', 'Import in progress.');
        if (req.method === 'POST' && path === '/api/logout') {
          sessions.delete(token);
          res.setHeader('Set-Cookie', cookie(''));
          return send(res, 200, { authenticated: false });
        }
        if (req.method === 'GET' && path === '/api/transfer-limits')
          return send(res, 200, {
            notebookBytes: media ? MAX_MEDIA_BACKUP_BYTES : MAX_TRANSFER_BYTES,
            itemBytes: media ? MAX_MEDIA_BACKUP_BYTES : MAX_TRANSFER_BYTES,
            uploadBytes: MAX_UPLOAD_BYTES,
          });
        if (await libraryRoutes(req, res, url, store, media)) return;
        if (path === '/api/media' && req.method === 'GET') {
          if (!media) throw fail('not_found', 'Media unavailable.');
          const usage = await media.usage(),
            refs = collectMediaReferences(exportData(store, { includeHistory: true })),
            unreferenced = [];
          for (const entry of await readdir(media.directory, { withFileTypes: true }))
            if (
              entry.isDirectory() &&
              /^[0-9a-f-]{36}$/.test(entry.name) &&
              !refs.has(entry.name)
            ) {
              const meta = await media.metadata(entry.name);
              unreferenced.push({ id: meta.id, bytes: meta.bytes });
            }
          return send(res, 200, { ...usage, maxBytes: media.maxBytes, unreferenced });
        }
        if (path === '/api/media' && req.method === 'POST') {
          if (!media) throw fail('invalid', 'Media storage unavailable.');
          let size = 0;
          const chunks = [];
          for await (const chunk of req) {
            size += chunk.length;
            if (size > MAX_UPLOAD_BYTES) throw fail('invalid', 'Image too large.');
            chunks.push(chunk);
          }
          return send(res, 201, { asset: await media.upload(Buffer.concat(chunks)) });
        }
        const assetMatch = /^\/api\/media\/([a-zA-Z0-9-]+)(\/thumbnail)?$/.exec(path);
        if (assetMatch && req.method === 'DELETE' && !assetMatch[2]) {
          if (!media) throw fail('not_found', 'Media unavailable.');
          return send(
            res,
            200,
            await media.remove(
              assetMatch[1],
              collectMediaReferences(exportData(store, { includeHistory: true })),
            ),
          );
        }
        if (assetMatch && req.method === 'GET') {
          if (!media) throw fail('not_found', 'Media unavailable.');
          const asset = await media.get(assetMatch[1], { thumbnail: !!assetMatch[2] });
          res.writeHead(200, { 'Content-Type': asset.mime });
          return res.end(asset.bytes);
        }
        if (req.method === 'GET' && path === '/api/discovery')
          return send(res, 200, {
            ...store.discoveryShelf(url.searchParams.get('language') === 'de' ? 'de' : 'en'),
            available: !!provider.generateDiscovery && !provider.unavailable,
          });
        const discoveryBatch = /^\/api\/discovery\/batches\/([a-f0-9-]+)$/.exec(path);
        if (discoveryBatch) {
          const requestId = discoveryBatch[1];
          const existing = store.discoveryRequest(requestId);
          if (req.method === 'GET') return send(res, 200, { request: existing ?? null });
          if (req.method === 'POST') {
            if (existing) return send(res, 200, { request: existing });
            const data = await body(req);
            const fromIdea = Object.hasOwn(data, 'idea');
            if (
              Object.keys(data).length !== (fromIdea ? 2 : 1) ||
              (data.language !== 'en' && data.language !== 'de')
            )
              throw fail('invalid', 'Choose a supported discovery language.');
            const idea = typeof data.idea === 'string' ? data.idea.trim() : '';
            if (fromIdea && (!idea || idea.length > MAX_DISCOVERY_IDEA_LENGTH))
              throw fail('invalid', 'Enter a short story idea.');
            if (provider.unavailable) throw provider.unavailable;
            if (!provider.generateDiscovery)
              throw fail('provider_unavailable', 'Discovery unavailable.');
            if (queue.active) throw fail('discovery_busy', 'Another request is running.');
            const language = data.language;
            const { request, premises } = store.beginDiscovery(requestId, language);
            queue.start(
              () =>
                provider.generateDiscovery!(fromIdea ? { language, idea } : { language, premises }),
              (output) => store.finishDiscovery(requestId, output, fromIdea ? 1 : 3),
              (code) => store.failDiscovery(requestId, code),
            );
            return send(res, 202, { request });
          }
        }
        const discovery = /^\/api\/discovery\/([a-z0-9-]+)(?:\/(start|disposition))?$/.exec(path);
        if (discovery) {
          const [, packageId, action] = discovery;
          if (action === 'start' && req.method === 'POST')
            return send(res, 201, store.startDiscoveryStory(packageId, await body(req)));
          if (action === 'disposition' && req.method === 'PUT') {
            const data = await body(req);
            store.setDiscoveryDisposition(packageId, data.action);
            return send(res, 200, { saved: true });
          }
          if (!action && req.method === 'GET')
            return send(res, 200, store.discoveryPackage(packageId));
          if (!action && req.method === 'PUT')
            return send(res, 200, store.editDiscoveryPackage(packageId, await body(req, 65536)));
        }
        if (req.method === 'GET' && path === '/api/library')
          return send(
            res,
            200,
            store.library({ summary: url.searchParams.get('summary') === 'true' }),
          );
        if (req.method === 'GET' && path === '/api/export') {
          if (queue.active)
            throw fail('conflict', 'Wait for generation to finish before exporting.');
          res.setHeader('Content-Disposition', 'attachment; filename="storychat-export.json"');
          return send(res, 200, await exportBundle(exportData(store), media));
        }
        if (req.method === 'POST' && path === '/api/import') {
          if (queue.active)
            throw fail('conflict', 'Wait for generation to finish before importing.');
          importing = true;
          try {
            const value = await body(req, media ? MAX_MEDIA_BACKUP_BYTES : MAX_TRANSFER_BYTES);
            const staged = await stageBundle(value, media);
            try {
              return send(res, 201, importData(store, staged.data));
            } catch (e) {
              await staged.rollback();
              throw e;
            }
          } finally {
            importing = false;
          }
        }
        const itemExport = /^\/api\/(characters|personas)\/([a-zA-Z0-9-]+)\/export$/.exec(path);
        if (req.method === 'GET' && itemExport) {
          const type = itemExport[1] === 'characters' ? 'character' : 'persona';
          res.setHeader('Content-Disposition', `attachment; filename="storychat-${type}.json"`);
          return send(res, 200, await exportBundle(exportItem(store, type, itemExport[2]), media));
        }
        if (req.method === 'POST' && ['/api/items/preview', '/api/items/import'].includes(path)) {
          const value = await body(req, media ? MAX_MEDIA_BACKUP_BYTES : MAX_TRANSFER_BYTES);
          const bundle = await validateItemBundle(value, media);
          if (path.endsWith('/preview')) {
            const entry = bundle.data.library[0],
              asset = bundle.assets.find(
                (a: { meta: { id: string }; thumbnail: string }) => a.meta.id === entry.data.cover,
              );
            return send(res, 200, {
              type: entry.type,
              data: entry.data,
              thumbnail: asset ? 'data:image/webp;base64,' + asset.thumbnail : null,
              status:
                entry.type === 'character' && (entry.data.draft || !entry.data.definition.trim())
                  ? 'draft'
                  : 'ready',
            });
          }
          if (queue.active)
            throw fail('conflict', 'Wait for generation to finish before importing.');
          const staged = await stageValidatedItemBundle(bundle, media);
          try {
            return send(res, 201, importItem(store, staged.data));
          } catch (error) {
            await staged.rollback();
            throw error;
          }
        }
        const match =
          /^\/api\/stories\/([a-zA-Z0-9-]+)(?:\/(controls|persona|turns|memories|thoughts|lore)(?:\/([a-zA-Z0-9-]+))?)?$/.exec(
            path,
          );
        if (!match)
          return send(res, 404, { error: { code: 'not_found', message: 'Route not found.' } });
        const [, id, action, memoryId] = match;
        if (req.method === 'GET' && !action) return send(res, 200, store.getStory(id));
        if (req.method === 'DELETE' && !action) {
          if (queue.active) throw fail('conflict', 'A generation is pending.');
          store.deleteStory(id);
          return send(res, 200, { deleted: true });
        }
        if (req.method === 'PATCH' && action === 'controls')
          return send(res, 200, store.setControls(id, await body(req)));
        if (req.method === 'PATCH' && action === 'persona' && !memoryId)
          return send(res, 200, store.setPersona(id, await body(req)));
        if (action === 'lore' && memoryId && ['PUT', 'DELETE'].includes(req.method ?? ''))
          return send(
            res,
            200,
            store.setLore(id, memoryId, await body(req, 65536), req.method === 'DELETE'),
          );
        if (action === 'memories' && memoryId && req.method === 'PATCH')
          return send(res, 200, store.editMemory(id, memoryId, await body(req)));
        if (action === 'memories' && memoryId && req.method === 'DELETE')
          return send(res, 200, store.deleteMemory(id, memoryId));
        if (action === 'thoughts') {
          if (req.method === 'POST' && memoryId === 'cancel') {
            const data = await body(req);
            if (!data || Object.keys(data).join(',') !== 'requestId')
              throw fail('invalid', 'Invalid cancellation.');
            return send(res, 200, store.cancelThought(id, data.requestId));
          }
          if (req.method === 'DELETE' && memoryId)
            return send(res, 200, store.deleteThought(id, memoryId));
          if (req.method === 'POST' && !memoryId) {
            const data = await body(req);
            const previous = (store.getStory(id).thoughtRequests || []).find(
              (r) => r.requestId === data.requestId,
            );
            if (previous) {
              store.beginThought(id, data);
              return send(res, 202, { request: previous });
            }
            if (queue.active) throw fail('conflict', 'The instance is already generating.');
            if (provider.unavailable)
              return send(res, 503, { error: publicFailure(provider.unavailable) });
            if (typeof provider.generateThought !== 'function')
              throw fail('invalid', 'Thought generation is unavailable.');
            const { request, context } = store.beginThought(id, data);
            queue.start(
              () => provider.generateThought!(context),
              (output) => store.finishThought(id, request.requestId, output),
              (code) => store.failThought(id, request.requestId, code),
            );
            return send(res, 202, {
              request: store
                .getStory(id)
                .thoughtRequests.find((r) => r.requestId === request.requestId),
            });
          }
        }
        if (req.method === 'POST' && action === 'turns' && (!memoryId || memoryId === 'replace')) {
          const data = await body(req);
          const begin = () =>
            memoryId === 'replace' ? store.beginReplacement(id, data) : store.beginTurn(id, data);
          const previous = store
            .getStory(id)
            .generations.find((g) => g.requestId === data.requestId);
          if (previous) {
            begin();
            return send(res, 202, { generation: previous });
          }
          if (queue.active) throw fail('conflict', 'The instance is already generating.');
          if (provider.unavailable)
            return send(res, 503, { error: publicFailure(provider.unavailable) });
          const { generation, context } = begin();
          queue.start(
            () => provider.generate(context, {}),
            (output) => store.finishTurn(id, generation.id, output),
            (code) => store.failTurn(id, generation.id, code),
          );
          const safeGeneration = store
            .getStory(id)
            .generations.find((item) => item.id === generation.id);
          return send(res, 202, { generation: safeGeneration });
        }
        return send(res, 405, { error: { code: 'invalid', message: 'Method not supported.' } });
      }
      if (req.method === 'GET' && (await serveStatic(path, res, root, clientDirectory))) return;
      return send(res, 404, { error: { code: 'not_found', message: 'Not found.' } });
    } catch (error) {
      if (!res.headersSent) send(res, failureStatus(error), { error: publicFailure(error) });
      else res.end();
    } finally {
      releaseMutation?.();
    }
  });
  server.requestTimeout = 30000;
  return {
    server,
    close() {
      if (closing) return closing;
      stopping = true;
      // Stop accepting first, including keepalive clients, while existing generation
      // jobs continue. Never release the vault/store beneath unfinished work.
      const connectionsClosed = new Promise<void>((resolveClose) =>
        server.close(() => resolveClose()),
      );
      server.closeIdleConnections();
      let timer: ReturnType<typeof setTimeout>;
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          server.closeAllConnections();
          reject(
            fail(
              'shutdown_timeout',
              'Shutdown deadline reached. The next startup will mark unfinished turns interrupted.',
            ),
          );
        }, shutdownTimeoutMs);
      });
      const cleanup = (async () => {
        await connectionsClosed;
        await Promise.allSettled([...jobs]);
        await provider.close?.();
        store.close();
      })();
      closing = Promise.race([cleanup, deadline]).finally(() => clearTimeout(timer));
      return closing;
    },
  };
}

async function main() {
  process.umask(0o077);
  const password = await readOwnerPassword();
  const host = process.env.STORYCHAT_HOST || '127.0.0.1',
    origin = process.env.STORYCHAT_ORIGIN;
  if (host !== '127.0.0.1' && host !== '::1' && (!origin || new URL(origin).protocol !== 'https:'))
    throw new Error('Remote binding requires STORYCHAT_ORIGIN with trusted HTTPS ingress.');
  const db = process.env.STORYCHAT_DB || resolve(root, 'data/storychat/storychat.sqlite');
  await protectDirectory(dirname(db));
  const lock = await acquireRuntimeLock(db + '.lock');
  let provider: StoryProvider | undefined,
    app: ReturnType<typeof createApplication> | undefined,
    store: Store | undefined;
  try {
    try {
      provider = await createProvider({});
    } catch (error) {
      provider = {
        name: 'chatgpt',
        model: process.env.STORYCHAT_MODEL || '',
        unavailable: error,
        generate: async () => {
          throw error;
        },
      };
      console.error(publicFailure(error).message);
    }
    store = new Store(db);
    const media = new MediaStore(process.env.STORYCHAT_MEDIA_DIR || resolve(dirname(db), 'media'), {
      maxBytes: Number(process.env.STORYCHAT_MEDIA_MAX_BYTES || 268435456),
    });
    app = createApplication({
      store,
      provider,
      password,
      origin,
      media,
      secureCookies: !!origin?.startsWith('https:'),
    });
    await new Promise<void>((resolveListen, rejectListen) => {
      const failed = (error: Error) => rejectListen(error);
      app!.server.once('error', failed);
      app!.server.listen(Number(process.env.PORT || 8787), host, () => {
        app!.server.removeListener('error', failed);
        resolveListen();
      });
    });
    let stopping = false;
    for (const event of ['SIGINT', 'SIGTERM'])
      process.once(event, () => {
        if (stopping) return;
        stopping = true;
        app!
          .close()
          .then(async () => {
            await lock.release();
            process.exit(0);
          })
          .catch(() => {
            console.error(
              'Shutdown deadline or cleanup failure. Stopping; unfinished turns recover as interrupted on next startup.',
            );
            process.exit(1);
          });
      });
    // Readiness is observable across processes; install cleanup before announcing it.
    console.log(
      `Storychat: ${origin || `http://${host === '::1' ? '[::1]' : host}:${(app.server.address() as AddressInfo).port}`} (${provider.name}${provider.unavailable ? ', sign-in/configuration needed' : ''})`,
    );
  } catch (error) {
    if (app) await app.close();
    else {
      await provider?.close?.();
      store?.close();
    }
    await lock.release();
    throw error;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error) => {
    const code = failureCode(error) ?? 'startup_failed';
    const safe = [
      'startup_configuration',
      'runtime_locked',
      'runtime_permissions',
      'runtime_lock_unavailable',
    ].includes(code)
      ? error instanceof Error
        ? error.message
        : 'Startup failed.'
      : 'Check Node 24, password, runtime permissions, HTTPS origin, provider configuration and whether the port is already in use.';
    console.error(`Startup failed. ${safe}`);
    process.exit(1);
  });
