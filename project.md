# StoryChat project reference

## Purpose and confirmed scope

StoryChat is an Android-first collaborative character storytelling app for its sole
owner. Its central outcome is believable continuity across sessions through durable,
inspectable memories, open promises, authored fictional thoughts and evolving relationships.
[README.md](README.md) summarizes features/commands; [AGENTS.md](AGENTS.md) owns coding
rules; [planned.md](planned.md) owns outstanding work and proposals.

The accepted delivery is a Vue browser application with installation guidance and a
Node 24/SQLite server on the owner's Linux/amd64 Docker host, managed with Portainer
and existing owner-managed HTTPS ingress. Browser delivery avoids a separate Android
package while supporting the owner's browser workflow. Public source does not make
instances public. One server-side ChatGPT connection serves that same owner; app login,
ingress policy and provider authorization are separate boundaries. Cloud inference is
allowed; offline story generation is not required. No separately billed API fallback,
public registration, social catalogue or in-app monetization exists.

## Current product behavior

### Libraries and independent stories

Characters have behavior definitions, separate intro/opening, optional identity and
classification metadata, draft/favorite/archive state and managed private pictures.
Personas are separate reusable records with identity, behavior, likes/dislikes and
pictures. Search/filter/sort uses bounded summaries and on-demand details. Start new
and Continue existing story are distinct actions. Incomplete draft definitions cannot
start a story. Native single-item transfer creates fresh library/media identities;
it is not external-format migration or notebook recovery.

Persona details accept up to 16,000 JavaScript string units in the library and
new-story forms, including in story snapshots and transfers. Older builds can
reject transfers and recovery bundles containing persona details over 8,000 units.

Stories snapshot character/persona content and pictures. Later library changes do
not rewrite history. In Story settings, the owner can explicitly copy an active
library persona into an existing story, including one with a migrated placeholder,
or select the same library persona again to apply its latest edits. A save uses
the current story revision and waits for pending story generation to settle.
It makes no inference call and preserves transcript text, source IDs, memories,
relationships, lore and fictional time. Player messages keep their display name
from before each change, including when their latest turn is explicitly replaced.
Future messages use the active persona, which supplies the profile for subsequent
generation. Notebook transfer and recovery preserve these message labels. Older
builds whose transfer validators predate this field can reject such exports.
Reusing one character creates independent memory/relationship
state. A new story inserts authored intro before opening without inference; old
histories do not gain retroactive intros. Metadata/artwork do not imply pronouns,
additional participants or information known to the character.

### Private discovery shelf

Discover offers three original starters in English and German on fresh and upgraded
instances. Changing interface language selects the matching built-in edition.
Editions have independent setup edits and drafts and share keep/dismiss status.
Generated packages and started stories retain the language in which they were written.
Summary reads omit spoiler fields. Explicit reveal opens editable setup, including
character history, behavior, voice, conflicting loyalties, fixed background and
who knows it, character beliefs and possible developments. The generator gives the
character portrait the largest writing budget. It asks for formative experiences
from different life stages, named relationships, everyday behavior and concrete
ways the character speaks, disagrees and repairs harm. Openings leave the first
real choice to the player. These writing targets guide generation and are not
semantic validation rules.
Edits save on the instance under a stable starter ID and override the built-in
version. Unsaved setup edits persist as private browser drafts and clear on logout.
Starting uses the independent story snapshot path with a selected library
persona or a story-only name. It stores the role and setup as Always include story lore and
adds the authored intro and playable opening without inference. Starting does not
add library entries or seed structured memory, promises or relationships.

An explicit search asks the selected adapter for exactly three packages in the
current interface language. The request sends only that language and up to 12
shelf premises. It shares the instance-wide inference slot. The whole batch must
validate before replacing the previous generated selection. The discovery adapter
has a three-minute deadline and never retries automatically. A timed-out batch
leaves the previous selection available. The shelf can keep 12
packages and remembers up to 24 generated dismissals plus dismissed built-ins.
Removing a kept package frees a slot. The request ledger retains up to 1,000
identities and reports capacity instead of forgetting accepted IDs. A pending
request is marked interrupted at startup. Status checks never call inference.
Create from an idea sends only the interface language and the owner's trimmed idea
(up to 600 characters) using the same adapter, request ledger and inference slot.
The provider develops it into one editable starter. A successful idea request
replaces the preceding unkept idea result and leaves the three-story selection in
place. Kept idea stories use the existing collection capacity. The idea text is a
private browser draft and is not stored separately in the server request ledger.
Saved setup, shelf disposition and request history are private SQLite data.
Offline recovery wraps the existing notebook bundle when shelf data is present.
The current restore helper also accepts the prior recovery shape. Older helpers
cannot read the wrapped recovery format or newer fields such as the active idea
result. Portable notebook transfer carries
started story snapshots and lore. The shelf has its own recovery policy.

### Conversation and reading

Replies appear after complete structured validation; visible incremental streaming
is not currently required. One instance-wide generation slot bounds inference.
Polling reads persisted state rather than resending requests. Ambiguous ordinary
sends preserve request identity for explicit replay. Failed work retains status;
restart interrupts pending work without automatic inference. Latest-turn editing
and regeneration rebuild generated state while preserving later owner changes.
Legacy turns without rollback baselines cannot be regenerated safely.

Tone, narrative detail and response length are independent story preferences.
Character identity, boundaries and established relationships take precedence; length
is a target, not a hard token guarantee. Ordinary replies can author plausible new
scene developments without fabricating shared history or deciding player agency.

Narration uses a bounded parser for paired single-star spans with gray italic,
paragraph-like presentation. Raw text/citations survive editing and transfer;
escaped/unmatched/double stars remain literal. Formatting never creates state.
Dedicated chronological thoughts use typed messages and an explicit short-reaction
request, separate from ordinary state mutation. Their IDs cannot be factual sources.
Cancellation blocks commitment but does not abort upstream work; replacement retains
the previous thought until success. Unsupported imported thought sources remain
provenance rather than model context. Thoughts are authored fiction, not model reasoning.

English/German UI defaults to English independently of browser language; selection
is per browser profile/origin and does not translate stories. Reading size uses
85/100/115/130/150% steps, default 100, preserving `storychat.chatTextSize.v1`.
Only message bodies scale. Hash story routes, reading anchors and source-return paths
preserve older reading positions. Draft keys, locale and reading/font preferences
remain compatible with the earlier UI. Logout clears private drafts without teardown
recreating them. Lore drafts remain page-session data and are lost on reload/logout.

### Memory, lore and chronology

SQLite stores the full transcript and distinct facts, beliefs/events, threads,
relationships, thoughts, scene, summary and suppression rules. Equivalent proposals
merge provenance; conflicting facts stay distinct. The owner can inspect sources,
correct, pin or remove entries. Semantic paraphrases/new keys can evade lexical
suppression; source validation alone cannot prove a claim follows from its citation.

Lore is story-local background held in reserve, not past events/shared knowledge.
Saving makes no inference or memory/time change. Only later established developments
can become evidence; lore IDs are excluded as sources. Saved lore survives regeneration;
deleting it does not erase established events. A story can save 120 entries and
120,000 combined title/body characters, with titles up to 100 and bodies up to
12,000 characters. Always include is an owner-controlled setting. Earlier entries
with no setting use relevance matching. Portable transfer and recovery preserve
the whole collection and the setting. Older builds can reject exports above their
previous limits or containing Always include entries.

Replies and replacements rank lore locally using exact title mentions and title/body
word overlap with the latest message, the preceding message's tail, and the scene.
Thoughts use the scene and latest narrative message. Only matching entries are
eligible alongside Always include entries, and all selected entries are kept whole.
The serialized lore array is capped at 24,000 JavaScript string units and 48,000
UTF-8 bytes within the overall context. If Always include entries alone exceed the
lore budget, saving fails. If they and other required story information exceed the
overall context budget, the request fails before inference. Matching can miss
paraphrases and implicit references. Gradual disclosure depends on model compliance.

Fictional time is source-linked and independent of real timestamps. Version-3 derived
timelines replay active messages/checkpoints at startup/import when needed, without
inference or transcript/revision rewriting. English/German time and sleep/waking/day
cues support estimated day changes as well as explicit dates/minutes. Unknown gaps,
backward references and partial dates preserve uncertainty; first retained evidence
is not necessarily activity onset. Failed/replaced turns and private thoughts cannot
advance time. Heuristics distinguish preparation, start, later phase, plan and progress;
an activity-source pointer is a candidate for the model to verify, not semantic proof.

## Architecture and module boundaries

| Path | Responsibility |
| --- | --- |
| `frontend/features/` | Vue library, stories, chat, memory, lore, preferences and settings |
| `frontend/components/` | Native dialogs, action disclosures, safe narration and portraits |
| `frontend/composables/` | Application/session/navigation, polling, drafts and reading lifecycle |
| `frontend/services/` | Typed HTTP boundary, same-story update ordering, downloads and installation prompt |
| `shared/` | Public DTOs, errors, translations and pure narration/navigation/draft helpers; no server secrets |
| `app/server.ts`, `app/http/` | Owner sessions, Host/Origin policy, routes, serialization, static allowlist and safe errors |
| `app/config.ts`, `app/generation.ts` | Bounded password configuration and browser-independent generation lifecycle |
| `app/model-output.ts` | Runtime schemas and source/enum validation for untrusted output |
| `app/store.ts`, `app/domain.ts`, `app/story-state.ts` | SQLite aggregates, private types, normalization and regeneration policy |
| `app/context.ts`, `app/timeline.ts`, `app/narrative-time.ts` | Evidence budgets/selection and derived fictional chronology |
| `app/media.ts`, `app/*transfer.ts`, `app/backup.ts` | Private sanitized media, validated transfers and offline recovery |
| `app/provider.ts`, `provider/` | Model adapter, transport, onboarding, encrypted vault and runtime locks |
| `speech-spike/` | Separate authenticated local-recognition prototype, not composer dictation |
| `public/`, `dist/client/` | Install assets and compiled Vite output respectively |
| `browser-tests/`, `app/tests/`, `provider/tests/`, `deploy/container-smoke.mjs` | Synthetic browser, application, provider and actual-container checks |

Vue owns the DOM with explicit imports/props/events, native dialogs and keyed updates;
there are no legacy browser globals or HTML execution from authored content. Hash
navigation preserves bookmarks without another routing dependency. Composables suffice
for this sole-owner app, avoiding a separate state-management service/library.

Application, provider/setup, shared and frontend modules use strict TypeScript.
Node 24 executes erasable server TypeScript directly; there is no server bundle/loader.
Provider/setup commands use the same direct runtime. Runtime validators remain authoritative
for external candidates regardless of static types. Vite compiles the browser app;
Docker builds it in a separate stage, leaving tools out of the runtime image. The
static allowlist serves only shell/install assets/generated files, not sources,
node_modules, private storage or test fixtures. Existing engines were deliberately
retained through migration rather than replacing persistence/provider behavior.
The provider source directory is `provider/`; default private storage remains
`data/provider-spike` and `secrets/provider-spike` for compatibility. Vault version 1,
saved connection, handoff formats and container volume paths are unchanged.

## State and boundary contracts

SQLite transactions own mutations. Prospective requests and bounded context must
prepare successfully before admission persists. Request IDs, revisions and state
checks reject replay conflicts and stale completions. A reserved assistant reply ID
allows newly authored visible events to support state in the same atomic commit.
There is no schema-repair inference loop or automatic provider retry.

Public DTOs live in shared/contracts.ts; private records/context/snapshots in app/domain.ts.
Historical persisted lore/thought-request arrays may be absent. `normalizeStory`
supplies missing arrays on SQLite read or validated import without read-time writes;
malformed imports still fail. Completed compacted contexts may be absent; pending
completion checks context explicitly. `snapshotStory` captures only generated state;
`restoreGeneratedState` reapplies later owner corrections/pins and deletion precedence.
Lore, transcript and owner suppression are not blindly rolled back.

The API session epoch is checked after JSON decoding before side effects. Same-story
reads/mutation acknowledgements share an ordering guard: outdated polls cannot undo
accepted mutations/newer reads or decrease revisions. Discarded reads must not stop polling.
Transfer envelopes stay unknown until validation; notebook validation precedes media
installation, item validation requires exactly one library item/no stories, and staged
media is rolled back on failure. Server ownership and media limits remain authoritative.

## Context and resource limits

Stored evidence is separate from selected prompt context; no lifetime memory/thread/
relationship/thought count cap remains. Practical full-aggregate storage, serialization
and rendering limits still exist. Ceilings remain 20,000 messages and 10,000 attempts
per story; overflow is explicit `story_limit`.

Requests include up to 12 complete recent non-superseded, non-thought messages under
24,000 text characters. Selected context is capped at 120,000 JavaScript string units
and 128,000 UTF-8 bytes, excluding outer instructions/schema/framing. Pins/corrections,
their conflicting fact alternatives, scene and suppression are protected; overflow
fails before inference rather than deleting them. Optional evidence uses latest-query/
scene word overlap, pending-thread priority and recency. A short referential question
can borrow terms from the immediately preceding narrative message. Flower-preference
cues bridge a small English/German vocabulary and use recognizable player/character
names to demote clear wrong-actor matches. Dedicated thoughts use scene ranking
without a new user query. Zero-score records can still fill space.
The prepared context reserves space for the legacy selected summary and retains it
for persistence and recovery. The provider projects it out for replies, replacements
and dedicated thoughts while preserving the other fields. Source
whitelists include only permitted selected provenance and the reserved reply ID;
projections retain at most 16 citations per entry while storage retains all sources.

The mocked adapter harness covers 30 English/German cases across five fixture sizes.
With summary projection, reply and replacement wire medians fell from 127,228.5
to 121,009 bytes and the largest from 134,858 to 128,673 bytes. Thought medians
fell from 116,418 to 110,198.5 bytes and the largest from 124,325 to 118,266 bytes.
Selected records and source IDs matched exactly within each pair. The synthetic
account made one catalog GET and one inference POST per action, plus one startup
catalog GET, and zero refresh calls. [Checks](README.md#check-and-recover) reproduce
the measurement. Production tokens, latency, quality and allowance remain unmeasured.

Temporal evidence for up to 64 selected records and up to six older transcript
excerpts has separate 8,000-byte caps within the overall budget. This specialized
historical retrieval is not a general semantic memory lookup. Character/persona
snapshots and selected lore also consume the shared context budget. Always include
lore is protected and matched lore uses the space available after protected context.
Obsolete terminal prompts/rollback snapshots are compacted when new requests prepare;
only the latest eligible ordinary-turn baseline is retained, including across thought
requests. Transcript/source evidence remains; old prompts are not permanent audit archives.

Private image upload accepts JPEG/PNG/WebP (8 MiB, 24 million pixels), rejects animation/
active formats, strips metadata and re-encodes WebP up to 2048×2048 with thumbnails.
Capacity defaults to 256 MiB including thumbnails; reference checks protect retained
story/library pictures. Unreferenced uploads count toward capacity until explicitly
deleted. No arbitrary remote artwork is fetched. Logical JSON transfer/
backup is capped at 64 MiB; media envelopes at 384 MiB. Portable exports omit generation
contexts/rollback history; offline recovery retains validated, un-compacted history.
Portable restores need a new turn before latest-turn regeneration is available.
[deploy/README.md](deploy/README.md#backup-and-restore) owns recovery procedures.

## Provider and hosting decisions

The supported SIWC adapter uses explicit account-catalog model selection, OAuth
refresh/revocation, server-side encrypted credentials and a separate protected key.
SSH-forwarded loopback setup authorizes on the Docker host; encrypted same-owner handoff
is an alternative. Neither reuses Codex/device-code/browser-session credentials.
Phone-only authorization is not implemented. Missing configuration leaves inspection
available with an actionable provider error; it never enables fallback.

Each ordinary reply/replacement/explicit thought normally uses one inference POST
plus a catalog GET (and refresh traffic when needed). State extraction shares the
reply call; summaries and chronology rebuild locally. The transport uses streamed
Responses with `store:false`, waits for successful completion and validates full JSON;
usage/cache metadata is currently discarded. Thought cancellation does not propagate
upstream abort. Exact usage accounting, model eligibility and route capabilities need
current official verification before integration changes; historical success is no
unlimited-allowance guarantee. [Provider operations](provider/README.md) owns commands.
Discovery uses the same configured model, catalog check and strict structured
transport. [Sign in with ChatGPT inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference)
documents catalog selection and the OAuth Responses route.
[Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
documents schema format for compatible models.

Containers are Linux/amd64, non-root/read-only, using four private volumes for stories,
media, provider data and keys. Linux advisory locks survive process death without
removing lock files. Sessions reset on restart; story storage persists. Owner-managed
ingress must preserve Host and enforce its own policy; app login remains required.
The local Docker Desktop test stack uses a separate build, volumes, app password and
ChatGPT registration. Its application and setup callback are published on host loopback.
Verified publication is separate from owner-triggered rollout. The owner selected rolling
`latest` after verification plus immutable commit/digest references for rollback.
[deploy/README.md](deploy/README.md) owns setup, configuration and rollout procedures.

## Known limitations and verification boundaries

General paraphrased/implicit/cross-language recall can omit stored facts; pinning
provides inclusion or explicit overflow, not guaranteed model use. Citation/schema
validation does not establish semantic truth, character fidelity or long-term pacing.
Chronology cannot recover unstated dates/onsets. Lore disclosure and writing controls
depend on model compliance. Actionable follow-ups belong in [planned.md](planned.md).

Synthetic application/provider/browser tests and isolated Linux container/recovery
checks are recorded as passing in prior work, including migration follow-ups. Earlier
bounded live scenarios support only tested quality/access cases. The owner reported
deployed ChatGPT, Android Firefox, continuity, restart/isolation and installation/logout
acceptance of earlier releases, plus later preview acceptance; agents did not independently
observe those device checks. Such acceptance does not verify the rewritten version.
German speech remains inadequate by owner report in both Android browsers. Real-device
keyboard/background/installation, assistive-technology, external-policy auditing and
actual-host recovery coverage are incomplete or separately reported. Remaining owner
recovery was explicitly deferred and non-blocking for the accepted personal MVP.
No current production state, remote release, live model or device check is established
by this documentation reorganization. Source license and final identity remain undecided.
