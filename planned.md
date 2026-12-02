# Outstanding work

[project.md](project.md) owns current behavior/decisions; [AGENTS.md](AGENTS.md) owns
coding rules. Entries here are unresolved work, not blanket permission to implement,
access private data, use a provider or deploy. Remove completed details and update
the appropriate root document when work is implemented.

## Private discovery shelf — proposed

The owner reported leaving StoryChat when the library offered only familiar
characters or was empty on a fresh install. The shelf would offer a small selection
of character–scenario packages that are ready to start. The owner should be able
to find an unfamiliar personality, genre or situation without inventing a setup
first. Discovery stays within the sole-owner instance.

### First release

1. Add **Discover** to the existing app navigation and offer **Choose a story**
   alongside **Create your own** in the empty-library flow. Bundle a small,
   hand-authored collection of original starters covering distinct personalities,
   genres and relationship dynamics. Browsing, previewing and creating a story
   from a starter should work without provider setup. Starter content should be
   available on upgrade as well as on a fresh install.
2. Provide an explicit **Find me three new stories** action. One bounded generation
   request proposes three distinct packages for review, with the current shelf
   usable while the request runs or if it fails. Keep a small active selection.
   The owner can preview, keep for later, dismiss or start a package. A refresh
   replaces the previous active generated selection only after success and
   preserves kept packages. Decide the active, kept and dismissal-history limits
   before implementation, including how the UI handles a full kept collection.
3. Keep the card readable on a phone. Show the character hook, premise, genre and
   content expectations, the player's initial role or connection, and the opening
   situation. Offer a labelled spoiler reveal with owner editing before starting.
   Make clear which setup details the player character would already know.
   Keep genre independent of tone, narrative detail and reply length. Localize
   the interface in English and German and preserve authored story text as entered.

### Package and story boundaries

- Give authored and generated packages a common, versioned shape with a stable
  identity, visible teaser, character definition, persona-role suggestion,
  authored intro and playable opening. The opening should ask something of the
  player without deciding their actions, feelings or consent. Include private
  motivations, contradictions, loyalties or secrets and several plausible
  directions. Distinguish fixed background, individual beliefs and possible
  developments. A possible twist stays contingent on play.
- Map character behavior into the character snapshot and setup-specific background
  into bounded story-local lore. Keep optional directions as guidance. Hiding
  details in the preview is a spoiler control for the owner. Specify which
  details the character knows so private lore does not become shared knowledge.
  The package itself supplies no sources for memories, promises, relationships
  or elapsed time. Only later established events can become factual evidence.
- Route **Start story** through the existing independent story creation flow.
  Let the owner choose a persona or use the existing setup flow. Apply the
  suggested role to that story without rewriting the persona library record.
  Snapshot the chosen setup and insert the authored intro before the opening
  without inference. Starting a package should not silently add a reusable
  character to the library. Reopen the same package to start another independent
  story. Later edits, dismissals and starter updates must preserve prior snapshots.
- Persist kept packages, dismissals and successful batches in private instance storage.
  Define how owner edits are saved and how existing starter identities behave
  across upgrades. Include durable discovery data in offline recovery and decide
  whether portable notebook transfer carries the shelf itself. Started stories
  must remain recoverable with their own snapshots even if their source package
  is unavailable.

### Generation and preferences

- Use the existing server-side provider adapter and instance-wide inference slot.
  Before implementation, verify current official documentation for the supported
  subscription route, selected model and structured output. Bound the request and
  response, validate the entire batch before atomic publication, and display
  actionable busy, unavailable and failure states. Use persisted request identity
  and status reads to reconcile dropped acknowledgements. A retry of the same
  identity must not submit another inference request. Interrupted or stale work
  must leave the last accepted shelf intact, with any new attempt initiated by the
  owner. There is no automatic repair call, refill or paid fallback in this scope.
- Start with deliberate, lightweight signals. Use bounded genre, personality and
  premise tags for variety. Use dismissed package identities and recent premise
  summaries to reduce repeats. Let the owner inspect, edit and reset any saved
  preference cues. Keep a broad **Surprise me** option that can explore outside
  familiar genres while respecting explicit exclusions. Limit generation input
  to selected cues and bounded shelf metadata, with no automatic use of story
  transcripts, private thoughts, story memories or persona details.
- Assess follow-ups after the basic shelf is usable. Candidates include **More
  like this** with selected traits, **Something different**, **Keep the character,
  change the premise**, and expanding a one-line idea. Consider optional
  replenishment on opening Discover only after evaluating quality, latency and
  allowance use. Scheduled generation remains a separate owner decision and
  requires applicable authorization.

### Acceptance and open decisions

- With deterministic fixtures, verify fresh-install and upgrade browsing without
  a provider, spoiler reveal and editing, keeping and dismissing across restart,
  successful and failed refresh, and starting the same package twice. Verify
  intro/opening order, no creation-time inference, independent lore and state,
  preserved prior snapshots, and recovery of saved packages and started stories.
- Verify one inference submission for a successful refresh, at most one per
  request identity, and none for ordinary browsing or automatic resume. Cover malformed or
  oversized output, partial batches, duplicate packages, dropped acknowledgements,
  restart, late responses and contention with story generation. Enforce owner and
  Host/Origin checks on shelf reads and writes. Render all generated text as data
  and reject executable content paths, arbitrary URL fetching and invalid state
  fields. Verify spoiler fields are absent from ordinary shelf summary responses.
- Inspect rendered English and German layouts at 360px, 390px and desktop per
  [AGENTS.md](AGENTS.md). Cover empty, populated, loading and error states, long
  titles, primary-button readability, and keyboard focus on spoiler reveal and
  return to the shelf. Record Android device verification separately.
- Review authored starters for distinct hooks, a meaningful first player choice,
  character depth and room for multiple directions. Fake generation verifies
  behavior and shape. A separately authorized live evaluation would assess variety,
  repetition, early spoiler leakage and character consistency using a fixed request
  budget. Starter count and genre mix, the language choice for authored and
  generated packages, preference controls, and the portable-transfer policy remain
  open before launch.

## Memory recall — selection gap reproduced on current code

The owner reported a forgotten flower preference despite a saved fact. A fresh
Node 24.22.3 in-memory SQLite probe at `1107938` reproduced the earlier selection
gap at `66850d0`. It seeded an old, source-linked peony preference, added unrelated
facts for 2,000 total, and moved the original message outside the recent window.
“What are my favorite flowers?” selected the fact. “Which blooms do I like best?”,
“Bring me a bouquet.” and “Welche Blumen mag ich am liebsten?” did not. “Which ones
do I like best?” also missed with “We were talking about favorite flowers” in the
preceding message. Pinning restored selection for the paraphrase. These are
synthetic selection results. The cause of the deployed incident and live reply
quality remain unknown.

The selector ranks optional evidence by word overlap with the latest message and
scene, with pending-thread priority and recency also affecting the order. The
preceding message can reach the model in the recent transcript without helping
retrieve older facts. Chronology has its own historical lookup. Existing scalable
memory tests already cover direct recall at volume, protected overflow and
provenance. Add coverage for missed and misleading cues using those fixtures.

**Implementation order**

1. **Capture a baseline.** Add deterministic cases for direct English and German
   queries, inflections and compounds, paraphrases, cross-language facts, grounded
   indirect requests and short follow-ups. Include controls with no usable cue,
   an unrelated previous topic, another actor with a similar preference, conflicting
   facts and a corrected or deleted preference. Put target sources outside the
   recent window and force evidence to compete for space. Record target and
   distractor selection, source IDs, character and UTF-8 totals, and selector
   time in the synthetic harness. Keep story text out of ordinary logs.
2. **Improve bounded local ranking.** First test a low-weight query from a small
   number of already selected recent narrative messages for follow-ups. Preserve
   the priority of clear latest-message matches. Separately test conservative
   key/token normalization and small, explicit EN/DE aliases where fixtures show
   a gap. Treat an indirect cue as weak evidence and check actor ambiguity.
   Compare each change against the same positive and negative cases. Start with
   saved structured evidence within the existing context limits and provider call
   count. Reassess broader retrieval only if the fixtures show specific remaining
   gaps worth its cost.
3. **Check the request paths and assess reply quality separately.** Verify ordinary
   replies and replacement select from their actual active history. Dedicated
   thoughts have no new user query and should still use the current scene without
   promoting private thoughts to factual evidence. Replays use the prepared request
   context. Reuse existing restart and recovery tests and extend them where ranking
   changes an observable outcome. If evidence is selected but ignored, investigate
   prompt presentation separately. Any live evaluation needs bounded owner
   authorization and a fixed request budget.

**Acceptance:** retain the direct and pinned baselines and retrieve the expected
fact for supported paraphrase, cross-language and grounded follow-up cases under
pressure. For negative controls, weak hints must not promote stale, unrelated or
wrong-actor evidence ahead of a clearly applicable fact. Keep conflicts together
and preserve corrections, deletion suppression, story isolation and permitted
source IDs. Verify both context caps with long recent messages, populated lore,
chronology and pending promises. Protected evidence must fit or fail before
inference. Selection is deterministic and leaves stored state intact. Live
evaluation, if authorized, scores reply accuracy, uncertainty and invented
history separately from evidence inclusion.

## Request efficiency — payload baseline refreshed

A Node 24.22.3 offline probe at `1107938` captured request bodies from the actual
adapter using in-memory SQLite, a synthetic vault and mocked fetches. The fresh
English reply was 15,929 bytes on the wire. With 500 facts, a pending promise and
long German messages, replies and regeneration were about 127,600–128,200 bytes,
and thoughts about 116,800–117,600 bytes. Each action made one inference POST and
one catalog GET, in addition to the startup catalog GET. No refresh was needed
with the synthetic credentials. These are fixture sizes and call counts.
Production latency, model tokens and subscription effects remain unmeasured.

Removing only the repeated summary field from the captured long requests would
save 6,217 bytes of decoded context JSON per request with evidence held fixed,
roughly 5% of the sampled long-reply input components before wire escaping.
Adding three lore entries totaling about 18 KB of JSON reduced selected memories
from 231 to 186 in the long reply. Measure what fits alongside payload size.

**Implementation order**

1. **Make the baseline reproducible.** Reuse the adapter's mocked-fetch tests and
   deterministic story fixtures. Capture wire bytes and raw component bytes for
   instructions, context and schema format, with context broken down by recent
   messages, lore, evidence, summary and chronology. Record selected evidence and
   allowed source IDs and count catalog GETs, refresh requests and inference POSTs
   separately. Compare the same fresh, medium, long, lore-heavy and
   protected-state-heavy EN/DE snapshots for reply, regeneration and dedicated
   thought. Keep raw prompts and credentials out of ordinary logs.
2. **Remove duplication before changing what fits.** First test omitting the
   selected summary at the provider boundary. Hold selected records, source
   whitelists and packing reservations fixed for a paired comparison, and maintain
   compatibility with persisted and restored contexts. Next examine app-only
   context fields and instructions repeated across the outer prompt and context.
   Keep each change isolated so byte and quality differences can be attributed.
3. **Tune optional evidence after the memory-recall baseline.** Compare relevance
   ranking and a bounded recency fallback before testing tighter budgets. Give
   dedicated thoughts their own experiment. They already use smaller instructions
   and schema, but still receive the same kind of full context as replies. Protect
   pins, corrections, conflicts, chronology and pending promises. Use a separate
   paired experiment for concise state deltas or reply length if output data
   shows a clear opportunity. Preserve independent writing controls.

**Separate lifecycle and provider follow-ups**

- Exercise dropped acknowledgements before and after acceptance. Ordinary sends
  retain their request ID, and the server already checks identical replacement
  replays. The replacement UI generates an ID per action and does not retain
  the ambiguous attempt. Reuse its original identity and reconcile against
  persisted status before offering another action. Measure inference POSTs under
  replay, cancellation and restart. Dedicated-thought cancellation currently
  blocks commitment while upstream work can continue. Evaluate transport abort
  separately and measure local stream/slot release and late-result rejection.
  Upstream cancellation and allowance effects need independent evidence.
- Defer catalog caching, prompt-cache changes and usage telemetry until there
  is a measured need and current official documentation confirms support for
  the selected route and model. Catalog refresh protects eligibility and
  capability freshness. Fewer catalog GETs affect catalog traffic. Usage/cache
  metadata is currently discarded. Any future measurement should retain only
  the counters needed for the experiment.

**Acceptance:** report paired byte and call-count deltas with the median and
largest sampled sizes, plus any evidence differences. The first trimming change
must preserve selected evidence and the whitelist. Later selection changes must
pass the memory-recall cases and both context caps, including explicit overflow
for protected evidence. Preserve suppression, isolation, recovery, premise versus
enacted history, character voice, player agency and the distinction between fact,
belief and intention. Verify at most one inference POST per admitted request
identity and no automatic retry or fallback. Mocks verify transport and data
behavior. Any live quality comparison requires separate bounded authorization,
fixed model/settings and no automatic repair. Treat subscription allowance as a
separate observation from payload bytes, local abort or cache estimates.

## Composer dictation — confirmed goal; quality gate remains

The owner requires phone-local EN/DE recognition in Android Firefox **and** Chrome,
with no automatic cloud/browser-service/server fallback. An isolated Whisper tiny
prototype is implemented. Owner reports 2–3-second transcription and offline operation
in both browsers, acceptable/improvable English and poor German. Austrian dialect
is a hypothesis, not verified cause. Clip lengths and complete lifecycle/privacy/
selection acceptance remain unverified; this is not a production composer microphone.

**Next work:** compare controlled standard-German/dialect samples before choosing a
larger/different local model. Revalidate exact engine/model files, licensing, transfer
size, latency and phone memory; consider an alternative only for a demonstrated gap.
Do not ship multiple engines merely to avoid deciding. Keep pinned same-origin assets,
checksummed cache/download consent and no persistent audio. Full procedure is in
[speech-spike/README.md](speech-spike/README.md).

**Proposed integration/acceptance:** short explicit recording with Stop, editable
review and Insert/Discard, never auto-send. Insert once at the saved selection only
if story/draft revision still matches; otherwise preserve for deliberate insertion.
Typing/narration must remain usable. Fake-controller tests plus real EN/DE microphone,
network/offline, storage eviction, denial/cancel, background/lock, stale callbacks,
restart and available home-screen modes must pass separately in both browsers.
Proposed usability target: five consecutive 10-second clips yield editable results
within 10 seconds after stop without crash/unresponsive UI. Threshold/model choice
remain proposals; failure must not silently activate remote recognition.

## Scene media — explicitly deferred pending provider discussion

Uploaded character/persona pictures are implemented. Message-linked generated images,
short video/sound, attachments/gallery, scene briefs and generation controls remain
shelved. Historical integration research does not establish current image/video access
through the selected subscription route. Reopen only with an owner-approved backend,
verified capabilities/access/cost and applicable authorization; no billed route is selected.

**Retained proposal:** a separate capability-based media adapter, source-message/
revision-linked immutable requests and a bounded durable SQLite job queue. Explicit
submission, idempotency, unknown-outcome reconciliation, supported cancellation and
restart recovery must not duplicate charges or attach late output to replacement text.
Media never establishes story facts, elapsed time or relationships. Provider selection,
host GPU/memory if relevant, supported duration/resolution/reference/audio modes,
quotas, visual style and sound expectations remain open decisions.

**Acceptance if reopened:** authenticated validated bounded assets, no arbitrary URL
fetches or active uploads, safe decoder/download limits, private storage, checksummed
backup/restore and reference-aware deletion/tombstones. Test retry/interruption/source
replacement/isolation with fake jobs, then separately verify a bounded authorized real
result and Android playback. Preserve player agency and original assets; no autoplay
sound or unsupported settings substitutions. No queue/provider/UI implementation is
currently authorized by this deferred entry.

## External catalogue and private story migration — deferred

Native library transfer does not implement external-format import or complete story
migration. If reopened, begin with one owner-selected private character, field-mapping
preview and explicit acceptance before expanding. Preserve source language/attribution,
mark missing fields unknown and require an owner-approved behavior definition; intro,
artwork and partial screenshots cannot reveal hidden prompts or missing history.

An optional offline catalogue preview/selective import remains a proposal, not automatic
mirroring or remote artwork fetching. External IDs are provenance, not route ownership.
Proposed collision handling is skip/new copy; explicit updates create a new library
version without rewriting old story snapshots. Existing-story migration requires a
complete transcript/export and reviewable role/order/time/source mapping, including
private thoughts; never invent citations, turns or memories. Acceptance covers isolated
fresh-story preview, missing fields, pictures, intro/opening order, no creation-time
inference, snapshot independence, restart and export/recovery, keeping all private
third-party content out of source, tests, images and ordinary logs.

## Operational and acceptance follow-ups

- **Owner-deferred, non-blocking:** finish actual-host export/import and backup/restore.
  The owner partially tested recovery but did not specify the completed subset. Verify
  an isolated fake restored instance, transcript/state/media checksums, latest-turn
  regeneration where history is retained, and provider reauthorization separately.
- **Needs verification:** independently assess actual ingress allow/deny and origin
  protection; owner-reported access/logout success is not an external-policy audit.
  Keep topology/storage/backup destinations private; do not alter infrastructure implicitly.
- **Needs verification:** real Android Firefox/Chrome keyboard, selection/undo, reading,
  install-icon/installed launch, background/reconnect and accessibility/TalkBack for
  the rewritten UI and later features. Historical acceptance does not close newer
  gaps. Record actual device/browser/mode and meaningful journey results separately.
- **Quality follow-up:** bounded, separately authorized live evaluation of long-story
  recall, progression/repetition, writing controls, lore disclosure and temporal answer
  compliance; retain synthetic/live distinctions and no recurring workloads.
- **Owner decisions:** source license and final identity. Public visibility alone is
  not an open-source license. Do not infer publication or deployment status.

## Optional ideas — not selected requirements

Saved scene keepsakes, suggested replies, novel-style reading, multiple participants,
deeper rewind/branching, native packaging, notifications and live calls remain ideas
for separate assessment when requested. They introduce no payment/progression gates
and do not authorize providers, infrastructure or recurring inference.
