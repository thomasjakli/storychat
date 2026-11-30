# Architecture and development

This document describes the local Vue/TypeScript modernization branch. It does not establish a deployed upgrade, real-device acceptance, or live-model quality.

## Structure

| Directory | Responsibility |
| --- | --- |
| `frontend/features/` | Vue screens and editors for stories, characters/personas, memory, lore, writing preferences and settings |
| `frontend/components/` | Native dialog, inert narrative text and portrait presentation |
| `frontend/composables/` | Application/session state, navigation coordination, story polling, draft and reading-position lifecycle |
| `frontend/services/` | Typed HTTP boundary, downloads and optional browser installation prompt |
| `shared/` | Public DTOs, error codes, pure navigation/draft/narration utilities and EN/DE translations; no credentials or server imports |
| `app/server.ts`, `app/http/` | Owner authentication, request serialization, typed library routes, static allowlist and HTTP errors |
| `app/config.ts`, `app/generation.ts` | Bounded password-file configuration and browser-independent generation lifecycle |
| `app/model-output.ts` | Strict runtime validation and schemas for model-proposed story changes |
| `app/backup.ts` | Offline lossless backup/restore orchestration |
| `app/store.ts`, `app/domain.ts`, `app/story-state.ts` | SQLite aggregate transitions, private record types, legacy normalization and generated-state snapshots |
| `app/context.ts`, `app/timeline.ts`, `app/narrative-time.ts` | Bounded evidence selection and fictional chronology inference |
| `app/media.ts`, `app/*transfer.ts` | Sanitized image storage, portable notebook and additive item transfer |
| `app/provider.mjs` | Unchanged provider adapter behavior; imports the typed model-output exports through the store |
| `prototype/` | Production provider/setup runtime, retained at its established paths; synthetic tests remain separate |
| `public/` | Original install icons and manifest only |
| `browser-tests/` | Real-browser regression journeys and viewport screenshots against synthetic fixtures |

Vue owns the interface DOM. Components use explicit imports and typed props/events; there are no shared browser globals or legacy script-order dependencies. The existing stylesheet and interface dictionary preserve the visual identity. User-authored text is rendered through interpolation or the bounded narration parser, never `v-html`.

Hash navigation retains existing bookmarks without another routing dependency. Vue refs/composables are sufficient for this owner's state; no external state-management library was added. Epoch checks prevent late network work crossing navigation, closed-editor or session boundaries. Polling only reads persisted state and never automatically resends inference. Unknown sends retain their request ID for explicit replay. `frontend/services/storyUpdates.ts` orders same-story reads and mutation acknowledgements: newer reads invalidate older ones, accepted state never decreases revision, and mutations invalidate outstanding reads while keeping polling scheduled. The API session epoch is checked after JSON decoding before any error or success side effects.

Draft keys, locale and reading/font preferences remain compatible with the previous UI. Logout clears page-memory and persistent private drafts; Vue teardown must not recreate them. Lore drafts remain page-session editor data, separate from saved provider context.

## TypeScript migration boundary

Vue components, shared contracts and application modules (including SQLite, context/chronology, media, transfer and offline backup) use strict TypeScript. `erasableSyntaxOnly` keeps server TypeScript compatible with Node 24's native type stripping; no separate server bundle or runtime loader is required.

`app/domain.ts` distinguishes private persisted records, generation snapshots, selected context, fictional time and media envelopes from public DTOs in `shared/contracts.ts`. Optional fields retain historical-format compatibility. The real typed `Store` implementation replaces the previous handwritten `store.d.mts` boundary. External candidates remain subject to the existing runtime validators; local assertions inside those validators describe the candidate shape, not proof of validity. No database or portable-format migration is needed. `PersistedStory` represents historical records with optional lore/thought-request arrays; `StoredStory` and the public `Story` DTO require those arrays. `normalizeStory` supplies missing arrays when decoding SQLite or installing a validated import. Reads do not rewrite stored JSON, malformed imported fields are still rejected, and historical generation contexts remain unchanged. `snapshotStory` is the single list of generated fields captured/restored for regeneration; lore, transcript and owner suppression are excluded.

Only the established provider adapter/setup runtime remains JavaScript. Its behavior and authorization flow are unchanged; the adapter import follows the renamed store. No disabled TypeScript checks, loader dependency, duplicate implementation or new production dependency was introduced. Runtime validation and deterministic failure/recovery tests remain authoritative for untrusted data and legacy formats.

Transfer envelopes keep notebook data and assets typed as `unknown` until validated. Notebook staging validates the portable data before installing media, including offline restore. Item validation returns an exactly-one-item contract and decoded assets; HTTP preview/import consume that result rather than treating an envelope as proof of validity. Media installation still checks capacity, references and collisions, and database failures retain staged-media rollback.

Application memory entries require a kind and thread entries require a status. Generic state-entry types remain available for shared presentation and evidence selection. Historical request contexts remain optional because completed ledgers may have been compacted; pending-turn/thought completion checks context explicitly before validating output. Compile-only contract tests run with the normal type check.

`restoreGeneratedState` is the pure regeneration policy: it restores a snapshot, reapplies later owner memory edits and pins, and applies correction/deletion suppression without mutating its inputs. It receives only current memories and suppression rules. The store retains transaction ownership, request replay checks, transcript superseding, thought invalidation and generation scheduling.

## Commands

Use Node 24 from the repository root:

```sh
npm ci --ignore-scripts --include=optional
npm run build
npm run preview
```

The isolated preview is available at `http://127.0.0.1:8808/`, with password `synthetic-preview-password`. It uses an in-memory database, original synthetic fixtures and a fake provider. Its generated synthetic media lives under ignored `data/modernization-preview/`; it does not open a provider vault or production database. The database resets on restart. Set `STORYCHAT_PREVIEW_PORT` if needed. For local-network Android testing, set `STORYCHAT_PREVIEW_HOST=0.0.0.0` and `STORYCHAT_PREVIEW_ORIGIN` to the exact HTTP origin of this computer on your LAN, including port 8808. Host/Origin checks and the preview password remain active; open that origin on both devices. The default stays loopback-only. Browser tests also honor `STORYCHAT_PREVIEW_PORT`, allowing an isolated test server while the Android preview remains running.

For application startup with your separately configured owner password/provider, use `npm start`; consult `running.md` for protected runtime paths and onboarding. A source startup requires the production frontend build first.

For frontend development, start a fake-provider application server on port 8787 following the local-demo instructions in `running.md`, then run `npm run dev`. Open the Vite URL printed in the terminal. The development proxy forwards API/speech requests to loopback 8787, rewriting only the dev server's own Origin. Production Host/Origin checks and CSP remain in place. Vite development mode may need its own local development CSP; it is not served through production ingress.

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:prototype
npm run test:browser
```

`npm test` builds the frontend before application tests. Windows browser checks use installed Microsoft Edge. On Linux, run `npx playwright install --with-deps chromium` first. The Playwright configuration starts the isolated preview automatically and writes ignored screenshots/results under `data/browser-tests/`. CI runs the same production-build and browser checks before container verification. `npm run format` applies the formatting policy to maintained code; historical documentation and private/generated directories are excluded.

## Packaging and acceptance

The multi-stage Docker build installs development tools only in its build stage and copies Vite's output to `dist/client/` in the runtime image. The server exposes the shell, install assets, and generated asset names through an explicit allowlist. It does not expose TypeScript sources, node_modules, credentials, databases, development endpoints or test fixtures. The existing container lifecycle/backup checks retain an image file allowlist that includes the compiled UI.

Browser regression scenarios cover safe rendering, authoring, library drafts, stale responses, reading-position recovery, logout, lore and EN/DE layouts at 360px, 390px and desktop. Viewport screenshots are desktop evidence. Real Android keyboard, installation, lifecycle and assistive-technology checks remain separate owner acceptance. Linux amd64 Docker build and the actual isolated container lifecycle/recovery gate passed locally after the engine conversion, including read-only/non-root execution, restart/SIGKILL, interruption, regeneration, synthetic vault/handoff and backup/restore. Windows suites retain their explicitly marked Linux-only skips; this container evidence is distinct from real-device or live-provider acceptance.
