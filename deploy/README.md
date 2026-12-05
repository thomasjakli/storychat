# Runtime and deployment operations

This README owns setup, configuration, deployment and recovery procedures. Product
contracts belong in [project.md](../project.md); future work in [planned.md](../planned.md).
Commands are operator instructions, not authorization to access production or run inference.
Use private values for all example hosts, origins, paths and container names.

## Source runtime

Use Node 24 with locked dependencies and a built frontend, as in the
[root quick start](../README.md#try-it-locally). For a persistent fake-provider demo,
run from the repository root in PowerShell:

```powershell
$storychatPassword = Read-Host 'Owner password, 12–256 characters' -AsSecureString
$env:STORYCHAT_PASSWORD = [System.Net.NetworkCredential]::new('', $storychatPassword).Password
$env:STORYCHAT_PROVIDER = 'fake'
node app/server.ts
```

Open `http://127.0.0.1:8787`. Choose dedicated ignored story/media paths if another
instance exists; ordinary startup is persistent, unlike the in-memory quick preview.
Source paths use `STORYCHAT_DB` (default `data/storychat/storychat.sqlite`) and
`STORYCHAT_MEDIA_DIR` (default media beside the database);
`STORYCHAT_MEDIA_MAX_BYTES` controls source-runtime media capacity. Defaults for provider
data/keys and supported overrides are documented in the provider README.
After stopping with Ctrl+C, remove the shell password:

```powershell
Remove-Item Env:STORYCHAT_PASSWORD
$storychatPassword = $null
```

`.env.example` lists supported settings. A private ignored `.env` is loaded only
when requested, for example `node --env-file=.env app/server.ts`. Do not store literal
passwords in shell history. Use either `STORYCHAT_PASSWORD` or the bounded UTF-8
`STORYCHAT_PASSWORD_FILE`, never both; source password-file mode accepts at most
1,024 bytes and strips one trailing newline before validating 12–256 characters.

For live provider setup, stop the app and use [provider operations](../provider/README.md).
Configure both account/model overrides or leave both empty to use saved setup selection,
then start with `STORYCHAT_PROVIDER=chatgpt`. Missing setup keeps stories readable;
there is no paid/fake fallback. Browser app login is separate from provider consent.

For frontend development, run the persistent fake server on 8787 and `npm run dev`
in another terminal. Vite proxies API/speech to loopback 8787, rewriting only its own
Origin. The production Host/Origin checks and CSP remain intact. Development URLs
and CSP are not production ingress configuration.

The in-memory `npm run preview` defaults to loopback 8808. Optional
`STORYCHAT_PREVIEW_PORT`, `STORYCHAT_PREVIEW_HOST` and `STORYCHAT_PREVIEW_ORIGIN`
select a separate port/binding/exact origin. To test over an already authorized LAN
route use the intended host binding and its exact origin, including port. Phone
loopback is not the PC; plain LAN HTTP does not grant secure-context microphone or
installation features. The preview creates only ignored synthetic media under
`data/modernization-preview/`; its database resets on restart. Browser tests honor
the preview port and write ignored artifacts under `data/browser-tests/`.

Other maintained synthetic launchers are `scripts/preview-ux.mjs` (retained SQLite/media
under `data/ux-review/`, default port 8796) and `scripts/preview-redesign.mjs` (default
8801, dedicated ignored preview data). Build the frontend before using either; they
serve current code, not a historical UI. The retained UX launcher also accepts
`STORYCHAT_UX_PORT`/`STORYCHAT_UX_BIND_ADDRESS`, or Windows
`./deploy/start-ux-preview.ps1 -NodeExecutable <node24-path> -Port 8796` with optional
`-BindAddress`. Do not assume a process is running or use private stories for screenshots.

## Local Docker Desktop test instance

Start Docker Desktop in Linux container mode. From the repository root in
PowerShell, create `secrets/local-docker/owner-password.txt` with a unique
12–256-character app password in a private, ignored directory restricted to your
Windows user and SYSTEM. Then build and start the separate local stack:

```powershell
docker --context desktop-linux build --platform linux/amd64 --tag storychat:local-test .
docker --context desktop-linux compose -f compose.local.yaml up -d storychat
```

Open `http://127.0.0.1:8810` on the same PC and use the app password. This stack
uses the `storychat-local-test` Compose project with its own named volumes for
stories, media, encrypted provider records and the key. It uses ChatGPT mode and
leaves inference unavailable until you authorize the connection and choose a model.

To connect or reconnect ChatGPT, run `./deploy/connect-local-chatgpt.ps1` in a
local PowerShell window. Open the link it prints in your browser on this PC,
finish OpenAI consent, then choose a model from the list in PowerShell. The helper
temporarily stops the app to release the provider lock, opens a loopback callback
on port 1456, saves the selection in the local volumes and restarts the app.
Sign in to the app again after restart. Setup does not send an inference request.

After an explicit discovery request, `docker --context desktop-linux compose -f
compose.local.yaml logs storychat` shows the adapter time to first text and validated
completion in milliseconds, plus the streamed JSON character count. First-text time
includes the catalog check and any refresh. These counters omit story contents,
credentials, account IDs and request IDs.

For source updates, rebuild the same image and run the same `up` command. Use
`docker --context desktop-linux compose -f compose.local.yaml stop` to pause it
while retaining the volumes. Keep loopback bindings and the exact local origin.
Use the separate HTTPS deployment below for a remote host.

## Container and Portainer setup

1. Select a verified Linux/amd64 image, `ghcr.io/thomasjakli/storychat:sha-<full-commit>`
   or an immutable digest. The owner-selected rolling `latest` is also available for
   explicit pull/recreation after verifying the intended release; it is not automatic rollout.
2. In the intended Portainer Docker Standalone environment, create a Git stack from
   `https://github.com/thomasjakli/storychat`, reviewed reference (normally
   `refs/heads/master`), Compose path `compose.yaml`. Keep stack name stable and
   automatic updates/webhooks disabled. Configure values in private stack settings.
3. Deploy one app container; check health, HTTPS routing and app login before provider
   consent. Do not scale replicas. Keep all existing volumes during upgrades.

| Setting | Meaning |
| --- | --- |
| `STORYCHAT_IMAGE` | Explicit verified tag/digest; Compose has no implicit latest |
| `STORYCHAT_ORIGIN` | Exact owner-managed trusted HTTPS origin, e.g. `https://stories.example.com`, no path |
| `STORYCHAT_PASSWORD` | Unique 12–256-character app password, distinct from provider consent |
| `STORYCHAT_BIND_ADDRESS` | Private published interface; default host loopback `127.0.0.1` |
| `STORYCHAT_PORT` | Private published port; default/internal application port 8787 |
| `STORYCHAT_PROVIDER` | `chatgpt`, or explicitly labelled `fake` for synthetic testing |
| `STORYCHAT_ACCOUNT_ID`, `STORYCHAT_MODEL` | Both empty for saved SSH setup selection, or an explicit paired override |

Compose uses these private persistent volumes, initialized as UID/GID 1000, mode 0700:

| Volume | Container path | Contents |
| --- | --- | --- |
| `story-data` | `/var/lib/storychat/stories` | SQLite, journal and runtime lock |
| `media-data` | `/var/lib/storychat/media` | Sanitized pictures and thumbnails |
| `provider-data` | `/var/lib/storychat/provider` | Encrypted provider records, host identity and lock |
| `provider-key` | `/var/lib/storychat/keys` | Separately protected encryption key |

Keep normal Docker volume copy-up behavior for fresh volumes. Existing permissions
need explicit administrator preparation; do not run the app as root to bypass them.
The runtime is read-only/non-root with dropped capabilities, no-new-privileges and
bounded tmpfs. It never needs a Docker socket. Compose allows 210 seconds for shutdown,
including the application cleanup window after a discovery deadline of three minutes.
Linux flock inodes remain after exit;
never delete them to bypass a live lock. Provider administration must not race app refresh.

Use the existing ingress to the private HTTP upstream, preserving Host. Its namespace
must actually reach the selected host binding; its own localhost is not another host.
A routed hostname is not an owner-only access policy: verify external allow/deny and
origin protection independently, then verify app authentication/logout. Do not trust
arbitrary identity headers or expose OAuth callback, database, keys or provider paths.
Secure cookies require the configured HTTPS origin. Health calls no model and does
not establish provider access. Do not paste expanded Compose/environment output into logs.

## Owner connection on the Docker host

Prefer SSH-assisted loopback consent from a matching Windows repository checkout,
with authenticated SSH/Docker administration and verified host key:

```powershell
.\deploy\connect-chatgpt.ps1 -HostAlias storychat-host -Container storychat
```

Keep account/model overrides empty. Keep the terminal open, follow the printed OpenAI
link on that PC, complete consent and choose a catalog model. The launcher temporarily
stops the app, runs a non-root same-image helper with only provider/key volumes and
host networking for the loopback callback, saves selection and restarts the app.
The PC forward binds loopback only; nothing is published through ingress. No local
Node or inference request is needed. Optional `-Port 1456` selects another free callback
port; `-Account <id>` reuses registration, `-Account new` creates one. After connection
loss/host failure, check and restart the original container if necessary.

For encrypted session transfer instead, use the
[recipient-bound handoff procedure](../provider/README.md#encrypted-session-handoff).
Do not copy vault/key files or reuse Codex/device-code/browser-session credentials.
One short live test is a separate explicit owner action using their allowance; never
loop on allowance failures or silently activate another provider.

## Backup and restore

Protect private exports and encrypt off-host copies with the owner's backup tools.
Exports refuse while generation is pending. Credentials, app passwords and
infrastructure settings are excluded from story exports.
They require separate recovery; do not resume stale/cloned refresh tokens from backups.

- Authenticated notebook export preserves library, transcript, state, pins, corrections,
  suppression and pictures, but omits generation ledgers/private contexts/rollback
  history. After portable restore, create a new turn before attempting regeneration.
- Offline logical backup retains validated generation history and remaining baselines.
  Old prompt contexts may already be compacted. When a backup contains discovery
  data, use the restore helper from this release or newer. Logical data is bounded at 64 MiB;
  the media-aware envelope is bounded at 384 MiB. The JSON helper has the same logical
  ceiling, so larger data requires a stopped-volume snapshot.
- Native character/persona item import creates fresh identities/pictures. It is not
  notebook recovery, which rejects ID collisions and never overwrites existing records.

Stop every app/helper accessing the source database before offline operations. With
Node 24 from the repository root and dedicated private paths:

```sh
STORYCHAT_MEDIA_DIR=/private/media node app/backup.ts backup /private/stories/storychat.sqlite /private/backups/stories.json
STORYCHAT_MEDIA_DIR=/private/isolated/media node app/backup.ts restore /private/backups/stories.json /private/isolated/stories/storychat.sqlite
```

The environment-assignment examples use a POSIX shell; in PowerShell set
`$env:STORYCHAT_MEDIA_DIR` before running the same Node command. In a one-off container,
mount the story/media volumes and private backup destination explicitly; use UID/GID
1000 and the matching image. The helper takes the normal database lock, refuses
existing destinations and bounds/validates input. The restore parent must be dedicated
to the app because permissions are restricted. Media checksums/references/collisions
are validated before completion; newly staged assets roll back on failed import.

For a stopped-volume snapshot:

1. Stop all app/helper access, retaining volumes. Copy the entire story directory,
   including any SQLite `-wal`/`-shm` sidecars, and the media directory as one backup set.
   Do not copy a live SQLite file alone or remove Linux lock files.
2. Preserve permissions/checksums and a compatible immutable image/Compose reference.
   Keep provider/key storage protected separately; never mount it into a restore test.
3. Restore copies into fresh isolated story/media paths. Start with fake inference,
   a separate app password/port/origin and no production provider/key storage.
4. Check transcript, memory sources, corrections/pins, lore, pictures/checksums and
   regeneration where a baseline is retained; make a clearly labelled fake turn.
   Retain originals until recovery is accepted. Reauthorize the intended sole provider
   instance through supported setup when needed, independently of story recovery.

Before upgrading, keep a stopped-instance story/media backup and prior immutable image.
Explicitly re-pull/recreate the same stack/volumes. Older binaries may reject expanded
records, lore, thought/time fields or larger state: rollback uses the prior image with
**pre-upgrade data in fresh storage**, not image-only rollback over upgraded data.
Do not delete volumes or use `docker compose down --volumes` during ordinary upgrades.
Logical deletion is not secure erasure of SQLite pages, external backups or provider copies.

## Verification and release operations

[Root checks](../README.md#check-and-recover) use synthetic providers and temporary
fixtures. Windows suites have marked Linux-only skips; ACL/loopback tests need an
appropriate runtime and must not weaken permissions to pass. Browser screenshots are
desktop evidence, not Android or assistive-technology acceptance.

Build/verify an isolated review image only when that work is requested:

```sh
docker compose config --quiet
docker build --platform linux/amd64 --tag storychat:review .
STORYCHAT_TEST_IMAGE=storychat:review node deploy/container-smoke.mjs
```

Compose validation needs private settings or synthetic equivalents; never print them.
Docker's multi-stage build installs locked dependencies, builds the Vue UI and pinned
speech assets, then copies only allowed runtime files. No host npm build is required
for that Docker command. The context/runtime allowlists must continue excluding
research, screenshots, tests, live-evaluation tools, Git data, secrets and runtime data.

The smoke harness uses isolated synthetic storage/credentials, network-disabled
containers and per-run labelled resources, not production mounts or inference.
It checks image inventory, non-root/read-only execution, health/authentication,
restart/SIGKILL, replacement/interruption/regeneration, synthetic vault/handoff and
isolated backup/restore. Optional `STORYCHAT_SMOKE_ARTIFACT_DIR` selects its output;
otherwise it uses an OS temporary directory. Cleanup targets only its own resources.

The workflow verifies builds/tests/container recovery before authorized publication,
and independently tests the candidate it pushes. Publication is master-only outside
pull requests and includes `latest` plus immutable commit/digest references; it never
deploys an instance. Keep the prior digest for rollback. See `.github/workflows/container.yml`.

On an actual Android device, separately verify login/logout, libraries/pictures,
new/reused-story isolation, source jumps/return, memory correction/pin/removal, writing
controls, lore, long-message reading, keyboard, text size, language/drafts, installed
launch/icon, background/network recovery and server restart. Verify external allow/deny
and sessions through real ingress. Record browser/device/mode and actual results;
no desktop/container pass implies these checks. Manual recovery gaps remain in
[planned.md](../planned.md#operational-and-acceptance-follow-ups).
