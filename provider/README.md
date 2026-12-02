# Provider and credential operations

This component supplies the application’s provider transport, supported onboarding and protected credential runtime. The CLI also offers bounded diagnostic commands. Use Node 24 for the repository. Node 24 runs the TypeScript sources directly. The CLI needs no npm dependencies; full application setup follows the [root README](../README.md). There is no API-key route, paid fallback, tool execution, automatic inference retry or background inference job.

From the repository root:

```powershell
node provider/cli.ts fake
node provider/cli.ts init
node provider/cli.ts auth
node provider/cli.ts accounts
node provider/cli.ts models <account-id>
node provider/cli.ts probe <account-id> <model-slug>
node provider/cli.ts refresh <account-id>
node provider/cli.ts revoke <account-id>
node provider/test.mjs
```

Use the account ID returned by `auth` and an exact slug returned by `models`. `probe` makes **one real synthetic inference request using the selected ChatGPT allowance**. `refresh` renews credentials but does not run inference. No command selects a different account or model silently. Use `auth <account-id>` to reauthorize an existing registration. `auth` without an ID registers a separate connection. No sign-in command makes an inference request automatically.

For `auth`, open the displayed OpenAI URL in a browser **on the computer running the CLI**, complete authentication and review consent yourself. The listener binds only `127.0.0.1` on an available port and expires after ten minutes. The link has no retained ID token. Do not paste callback URLs or credentials into chat. Android-first web onboarding is not implemented: a phone browser cannot complete this desktop loopback callback. No credentials from Codex, browser sessions, or other apps are read.

The source directory was renamed from `prototype/` to `provider/`; existing setups
use `node provider/cli.ts` with the same commands. No credential relocation or
reauthorization is required by this source migration.
Vault version 1, saved connection/handoff formats and Docker volume paths remain
compatible with the previous image. A rollback to a pre-rename image must use its
matching setup helper and `prototype/cli.mjs` command; the new helper invokes
`provider/cli.ts`.

The default ignored runtime locations are `data/provider-spike/credentials.enc` and `secrets/provider-spike/vault.key`. Override directory locations with `STORYCHAT_DATA_DIR` and `STORYCHAT_KEY_DIR`. Initialization applies owner-only directory permissions (owner and SYSTEM on Windows), creates a random AES-256-GCM key, and writes an encrypted credential vault atomically. The separate key file must be protected and backed up separately; encryption does not protect against compromise of the logged-in OS account or a host administrator. Unix files use mode `0600`, directories `0700`. Windows uses .NET ACLs through Windows PowerShell. ACL failure stops the operation. One exclusive runtime lock spans each command, including refresh, preventing two local CLI processes rotating the same session concurrently. Linux uses persistent advisory lock files that must never be deleted; kernel ownership is released after a crash. On Windows only, manually verify no command is running before removing a stale exclusive `.lock` marker. Do not run the same transferred refresh session concurrently on two hosts.

The vault holds a stable host UUID and separate client-ID/verified-subject records. Sign-out clears tokens and retains the registration mapping for later authorization. If remote revocation cannot be confirmed, disconnect the app in ChatGPT settings. A crash after a successful remote refresh but before its local atomic save can still require reauthorization. No exactly-once network guarantee is claimed.

For a self-hosted VM, use the [deployment and SSH setup](../deploy/README.md#owner-connection-on-the-docker-host). The `handoff-prepare`, `handoff-export` and `handoff-import` commands move a selected same-owner session in a recipient-encrypted bundle, preserve the VM's separate host ID and disable the selected desktop session before publishing its bundle. A protected journal permits interrupted export recovery; consumed-request records prevent import replay from restoring stale tokens. Requests expire after 24 hours. Authenticate request/bundle transport through SSH and keep the destination as the sole refresh owner. Never copy the whole vault/key or restore old desktop credentials to resume a moved session. Synthetic tests do not establish actual-host subscription access.

`ChatGPTProvider` isolates account model discovery, refresh, Responses SSE, and revocation. `generate()` requires a selected model, history array and allowed source IDs; optional `onDelta` callbacks contain provisional text only. Consumers must not apply state until the returned envelope validates. The CLI withholds provisional text. The `FakeProvider` supports `success`, `denied`, `interrupted`, and `invalid` modes and never uses the network. Fake results are not live-quality or eligibility evidence.

The probe asks for strict JSON schema and also validates locally: an original fictional reply and up to ten source-linked memories, with facts, intentions and completed events distinct. It writes no story state. A valid JSON shape does not prove a memory is semantically justified. Historical live probe success does not establish current account access, arbitrary-model compatibility or general story quality. Refusal, incomplete streams, denied usage and missing completion fail closed. Unsupported route fields (including `max_output_tokens`) are omitted; the probe requests a concise answer but cannot enforce a provider-side hard output-token cap. Streaming has a two-minute deadline and bounded local output sizes. No repair call is made automatically.

Manage your plan usage in [ChatGPT settings](https://chatgpt.com/#settings/Usage). App usage shares applicable subscription limits; sign-in success alone is not proof that an inference request or a Docker deployment is verified.

Official reference links (originally researched 2026-10-30, not revalidated by this documentation cleanup; recheck current guidance before integration/capability changes):

- [Registration and sign-in](https://developers.openai.com/siwc/token-sharing-open-source/sign-in)
- [Accounts, refresh and revocation](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions)
- [Model discovery and completed inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)
- [Preview constraints](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)
- [Self-hosted VMs](https://developers.openai.com/siwc/token-sharing-open-source/self-hosted-vms)
- [Scope of local projects versus remotely hosted applications](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt)

JWT verification uses only Node's cryptography with an RS256 allowlist and OpenAI's fixed HTTPS JWKS endpoint. Signature, issuer, issued-client audience, expiration, nonce on sign-in, and selected subject on reauthorization/refresh are checked. These checks do not establish a general security audit or permission to expose a public service.

## Encrypted session handoff

Prefer [SSH-assisted setup](../deploy/README.md#owner-connection-on-the-docker-host),
which keeps credentials on the destination. The alternative below moves one selected
same-owner registration through a recipient-bound encrypted bundle; it is not cloning.
Use matching code/image versions, authenticated SSH/SCP and verified host keys. Never
copy the whole vault/key or share callback URLs/tokens. Keep private paths outside Git.

1. Start the intended destination app with no provider selection so it does not hold
   a provider-session lock. If already connected, plan a controlled provider replacement;
   do not force import into active credentials. Record the private container name.
2. In an authenticated shell on that Linux Docker host, prepare the recipient request:

```sh
umask 077
storychat_container='replace-with-container-name'
mkdir -p "$HOME/storychat-handoff"
chmod 700 "$HOME/storychat-handoff"
docker exec "$storychat_container" node -e "require('node:fs').mkdirSync('/var/lib/storychat/provider/handoff',{recursive:true,mode:0o700})"
docker exec "$storychat_container" node provider/cli.ts handoff-prepare /var/lib/storychat/provider/handoff/request.json
docker cp "$storychat_container:/var/lib/storychat/provider/handoff/request.json" "$HOME/storychat-handoff/request.json"
chmod 600 "$HOME/storychat-handoff/request.json"
```

3. On the Windows PC, stop all local processes using the source vault. Use `auth`
   and `models` above to select the intended registration/model. In PowerShell, download
   only the destination’s public request and export the selected session:

```powershell
$storychatHost = Read-Host 'Verified SSH host alias'
$storychatAccount = Read-Host 'Selected saved account ID'
$storychatTransfer = Join-Path (Get-Location) 'data/handoff'
New-Item -ItemType Directory -Force -Path $storychatTransfer | Out-Null
scp "${storychatHost}:storychat-handoff/request.json" (Join-Path $storychatTransfer 'request.json')
if ($LASTEXITCODE -ne 0) { throw 'Request download failed' }
node provider/cli.ts handoff-export $storychatAccount (Join-Path $storychatTransfer 'request.json') (Join-Path $storychatTransfer 'bundle.json')
if ($LASTEXITCODE -ne 0) { throw 'Handoff export failed' }
scp (Join-Path $storychatTransfer 'bundle.json') "${storychatHost}:storychat-handoff/bundle.json"
if ($LASTEXITCODE -ne 0) { throw 'Upload failed; retain the encrypted bundle for recovery' }
```

Successful export reports `sourceDisconnected: true`: selected renewable tokens are
removed locally, not remotely revoked. Other registrations stay unchanged. Do not
resume local refresh/inference for the moved session or restore old desktop tokens.
The public request’s authenticity matters because it selects the recipient. The
private recipient material must remain on the host. Bundle/request expiry is 24 hours.

4. On the destination host, import through bounded binary stdin, preserving non-root
   ownership; do not copy the bundle into a root-owned container file:

```sh
chmod 600 "$HOME/storychat-handoff/bundle.json"
docker exec -i "$storychat_container" node provider/cli.ts handoff-import - < "$HOME/storychat-handoff/bundle.json"
```

Verify success/expected request and record the returned account ID. The destination
retains its own host identity and key. Set both account/model overrides to that account
and its catalog-selected model in Portainer, keep provider `chatgpt`, and recreate the
same stack/image/volumes. The app becomes the sole refresh owner; do not concurrently
run provider administration. Reopen/login and check status. A short live test is a
separate explicit action using the owner’s allowance, not part of this transfer.

5. After successful activation, remove only local/host `request.json` and `bundle.json`
   transfer copies. Retain protected provider/key storage and persistent Linux locks.
   Cleanup is not secure erasure of SSDs, snapshots or backups.

**Recovery:** retain the original request, encrypted bundle and runtimes until import
succeeds. Before expiry, rerun the identical export command if publication failed;
the protected recovery journal produces the identical ciphertext without restoring
source tokens. If already exported, upload/import the same bundle, not a fresh request.
Identical import replay is harmless even after token rotation; different data for a
consumed request is rejected. Publication refuses overwriting a different file.

If the destination is active, clear explicit account/model settings and also ensure
no saved setup selection keeps it connected before controlled recovery; do not race
refresh or delete locks. If necessary use a same-image non-root helper with only the
intended provider/key volumes while the application is stopped. Do not overwrite an
active registration. If source reauthorization occurred after export, recovery refuses
republishing stale credentials; resolve through supported session controls.
After expiry, disconnect the transferred app session in ChatGPT Settings, authorize
freshly and use a new request/bundle. Do not decrypt/salvage old sessions manually.

## Explicit evaluation tools

Ordinary [tests](../README.md#check-and-recover) use synthetic providers. CLI `probe`
uses one real request. The separate `app/evaluate-live.mjs` requires
`STORYCHAT_LIVE_EVAL=yes`, configured authorized account/model and a stopped app; it
uses at most four requests, stopping on failure, with synthetic fixtures in ignored
`data/live-evaluation/`. Deterministic filler turns do not spend live requests.
`scripts/evaluate-progression.mjs` is another operator-only paired comparison tool;
it depends on historical prompt extraction and must be checked against its required
Git history before proposing a run.
Neither is an ordinary test, recurring workload, or standing authorization for live use.
Set an explicit request budget and preserve single-runtime credential ownership.
