# Outstanding work

[project.md](project.md) owns current behavior/decisions; [AGENTS.md](AGENTS.md) owns
coding rules. Entries here are unresolved work, not blanket permission to implement,
access private data, use a provider or deploy. Remove completed details and update
the appropriate root document when work is implemented.

## Memory recall — confirmed problem; remedy proposed

**Goal/evidence:** the owner reported forgotten favorite flowers despite a saved fact.
The affected deployed version/prompt/reply was not inspected; its cause is unknown.
A post-rewrite Node 24.22.3 in-memory selector experiment at `66850d0` reproduced the
omission with 2,000 synthetic facts: “What are my favorite flowers?” includes the old
peony fact; “Which blooms do I like best?”, “Bring me a bouquet.” and “Welche Blumen
mag ich am liebsten?” omit it. Pinning includes it. These are selection observations,
not live answer-quality evidence; fixture-specific record counts are not targets.

**Proposed work:** commit bilingual direct/paraphrased/implicit fixtures and aggregate
selection/budget diagnostics; examine inflections, compound keys, recent-context
references, actor ambiguity, changed preferences and competing threads. Try bounded
recent-conversation queries and small tested normalization/vocabulary improvements
before embeddings, new dependencies or larger prompts. Investigate included-but-ignored
evidence separately through presentation/instructions. Incident attribution needs
available private evidence and applicable authorization, not reconstructed guesses;
old prompts may already be compacted.

**Acceptance:** relevant evidence selected under character/UTF-8 caps with long replies,
chronology, populated lore, distractors and large state. Preserve pins, corrections,
conflicting alternatives, suppression, isolation and source whitelists; exercise normal,
replacement, thought, replay, restart and recovery without selection mutating storage.
Any later bounded authorized live evaluation must score inclusion separately from
answer accuracy, uncertainty and invented history. Do not promise perfect recall.

## Request efficiency — proposed experiments, no allowance-saving claim

**Basis:** the offline synthetic audit rerun at `66850d0` used in-memory SQLite,
500 facts from 100 locally committed seed turns, a pending map promise, empty lore,
a synthetic vault and mocked catalog/Responses fetches. Input component bytes sum
instructions, decoded context JSON and schema format, excluding wire escaping/framing.
Fresh reply measured 16,100 bytes, long reply/regeneration 120,226, dedicated thought
109,379; ordinary instructions 9,431 and long-reply summary 6,074. Each sampled action
made one mock inference POST plus one catalog GET. These are neither actual token
counts, production percentiles nor subscription charges. Chronology increased input;
populated lore can further compete for prompt space. Rebuild reproducible sizing
fixtures from this setup rather than treating historical byte totals as current targets.

**Experiments, in order:**

1. Remove duplicate prompt summary in isolation, retaining identical selected records,
   source whitelist and packing reservations. Fixture suggests about 6 KB/5% less
   long-reply input; verify byte reduction and recall/voice before accepting.
2. Improve recall first, then measure relevance tiers, bounded optional recency fallback
   and a smaller thought evidence budget. Preserve protected conflicts and pending promises.
3. Project model-relevant fields and consolidate repeated instructions; preserve voice,
   identity, persona traits, premise versus enacted opening, narration, thought privacy,
   chronology, lore semantics and legacy snapshots.
4. Add safe status recovery for ambiguous replacement acknowledgements and evaluate
   upstream thought abort. Ordinary same-ID send recovery already exists. Count POSTs
   under dropped acknowledgements/replay/cancel/restart; do not claim abort saves allowance.
5. Calibrate concise state deltas and length with paired samples, preserving independent
   controls, character voice, agency and evidence-based relationships.
6. Only after revalidating official SIWC/model support, consider stable prefixes and
   aggregate usage/cache observation. Metadata is currently discarded; cache hits and
   subscription effects are unknown. Catalog caching reduces GETs, not submissions,
   and separately trades off capability freshness.

**Acceptance/dependencies:** compare identical fresh/medium/long/protected-state-heavy
snapshots in EN/DE across replies, regeneration and thoughts. Record bytes, selected
IDs and POST counts, with medians/worst sampled sizes. Preserve corrections, deletion,
old promises, provenance/isolation and recovery. Fake output verifies shape only;
quality comparisons require separate bounded live authorization, fixed model/settings
and no automatic repair/retry. Do not introduce unsupported route fields or infer
allowance percentages from bytes, reasoning/cache estimates or cancellations.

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
