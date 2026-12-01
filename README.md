# StoryChat

A private, Android-first storytelling app with persistent, inspectable character memory.

## Features

- Separate character/persona libraries with private pictures, search and import/export.
- Independent stories with source-linked facts, promises, relationships and editable/pinned memories.
- Chat with latest-turn editing/regeneration, fictional thoughts, story lore and fictional chronology.
- Independent tone, narrative detail and response-length controls.
- English/German interface, narration formatting, adjustable reading size and saved drafts/reading position.
- One owner login and one server-side ChatGPT connection; explicit fake mode for development.
- Docker deployment, media-aware exports and offline recovery. No in-app payments or feature gates.

## Try it locally

Use **Node 24** from the repository root:

```sh
npm ci --ignore-scripts --include=optional
npm run build
npm run preview
```

Open [the synthetic preview](http://127.0.0.1:8808/) with password
`synthetic-preview-password`. Stories are in memory and reset on restart; inference
is fake. It does not open production storage or provider credentials.

For normal source startup, build first, configure an owner password and provider,
then run `npm start`. See [runtime setup and deployment](deploy/README.md).
Published containers already include the compiled frontend.

## Check and recover

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:prototype
npm run test:browser
```

Playwright runs browser checks on both platforms: it controls installed Edge on
Windows and downloaded Chromium on Linux. On Linux, install the test browser
with `npx playwright install --with-deps chromium`. Ordinary tests use synthetic
providers. See [backup/restore](deploy/README.md#backup-and-restore) before upgrades;
verify restoration in separate storage with fake inference.

[Project context and architecture](project.md) · [Outstanding work](planned.md) ·
[Coding-agent rules](AGENTS.md) · [Provider setup](prototype/README.md) ·
[Local speech prototype](speech-spike/README.md)
