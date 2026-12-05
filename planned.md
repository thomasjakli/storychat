# Outstanding work

[project.md](project.md) owns current behavior/decisions; [AGENTS.md](AGENTS.md) owns
coding rules. Entries here are unresolved work, not blanket permission to implement,
access private data, use a provider or deploy. Remove completed details and update
the appropriate root document when work is implemented.

## Private discovery shelf — follow-ups

The owner reported leaving StoryChat when the library offered only familiar
characters or was empty. [Current shelf behavior](project.md#private-discovery-shelf)
covers provider-free starters and explicit batch generation.

- Evaluate deliberate preference cues before adding them. Candidates include
  inspectable and editable genre, personality and premise cues, a reset, and a
  **Surprise me** option that respects explicit exclusions. Keep input separate
  from story transcripts and state. Consider **More like this** after use of the
  single-story idea flow. Live idea generation quality remains to be evaluated.
- Verify Android Firefox/Chrome and TalkBack separately from viewport emulation.
  Add start-action replay protection if ambiguous creation acknowledgements
  prove a problem in device use.
- The owner reported shallow characterization and a long wait. Two runs of the
  revised brief hit the previous two-minute deadline during streaming. One later
  run completed in about 99 seconds and produced longer character profiles.
  In a bounded live comparison when authorized, review depth, variety, early
  disclosure, first choices and whether the profiles
  sustain consistent play. Record first-text and total provider time separately.
  Automatic replenishment and scheduled generation need separate authorization.

## Memory recall — generalization and reply quality

The owner reported a forgotten flower preference. Synthetic regressions reproduce
the retrieval gap and verify the bounded ranking described in
[project.md](project.md#context-and-resource-limits). The cause of the deployed
incident and live reply quality remain unknown.

- Extend the deterministic corpus when new misses are observed. Check named
  actors with ambiguous or overlapping names, longer references, and unrelated
  topics. Evaluate broader retrieval against the existing negative controls before
  adopting it. Keep protected facts and conflicts, chronology, pending promises,
  suppression, story boundaries and permitted sources intact.
- If selected evidence is ignored, investigate prompt presentation. A bounded,
  separately authorized live comparison would score recall accuracy, uncertainty
  and invented history separately from evidence inclusion.
- Evaluate local lore relevance on paraphrases, cross-language references and
  long-running scenes as examples become available. Evaluate model disclosure
  separately from which entries were selected.

## Request efficiency — follow-ups

The mocked baseline and summary-only change are documented in
[project.md](project.md#context-and-resource-limits).

- Compare app-only context fields and instructions repeated across outer prompts
  and context, one change at a time. After the recall gate, compare bounded
  recency fallbacks and tighter optional-evidence budgets. Test dedicated thoughts
  separately. For any packing change, report selected records, source whitelist,
  both context caps, protected overflow and how much lore and chronology fit.
  Consider concise state deltas only if output data shows a clear opportunity.
- Report paired median and largest wire sizes and call counts. Preserve reply
  quality boundaries and independent writing controls. Mocks verify transport
  and data behavior. Any live quality comparison requires separate bounded
  authorization, fixed model/settings and no automatic repair. Treat subscription
  allowance separately from payload bytes, local abort or cache estimates.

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
