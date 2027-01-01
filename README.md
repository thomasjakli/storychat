# StoryChat

A private, Android-first storytelling app with persistent, inspectable character memory.

## Features

- Separate character/persona libraries with private pictures, search and import/export. Persona details support up to 16,000 characters.
- Independent stories with source-linked facts, promises, relationships and editable/pinned memories.
- Assign a library persona to an existing story in **Story settings → Player persona**, including migrated stories. Earlier messages keep their labels.
- Private discovery shelf with English and German starters, editable spoiler previews, three-story discovery batches and single stories from short ideas.
- Chat with latest-turn editing/regeneration, fictional thoughts, locally matched story lore, and fictional chronology. Mark essential lore **Always include**.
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
`synthetic-preview-password`. Stories are in memory and reset on restart. Replies
and discovery batches are scripted. The preview uses isolated storage.

For normal source startup, build first, configure an owner password and provider,
then run `npm start`. See [runtime setup and deployment](deploy/README.md).
Published containers already include the compiled frontend.

## Check and recover

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:provider
npm run test:browser
```

Playwright runs browser checks on both platforms: it controls installed Edge on
Windows and downloaded Chromium on Linux. On Linux, install the test browser
with `npx playwright install --with-deps chromium`. Ordinary tests use synthetic
providers. See [backup/restore](deploy/README.md#backup-and-restore) before upgrades;
verify restoration in separate storage with fake inference.

Run `node --test app/tests/preference-recall.test.mjs app/tests/provider.test.mjs`
for the offline recall and request-payload fixtures. Set
`STORYCHAT_REPORT_RECALL=1` or `STORYCHAT_REPORT_PAYLOADS=1` to print the
corresponding measurements.

[Project context and architecture](project.md) · [Outstanding work](planned.md) ·
[Coding-agent rules](AGENTS.md) · [Provider setup](provider/README.md) ·
[Local speech prototype](speech-spike/README.md)
