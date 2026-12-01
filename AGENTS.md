# Coding-agent guide

Read [project.md](project.md) before planning or changing implementation. It owns
current scope, contracts and decisions. Read [planned.md](planned.md) for outstanding
work; proposals do not become requirements merely by appearing there.

## Scope and authorization

- Preserve the sole-owner deployment and one owner-managed ChatGPT connection for
  that owner's activity. No family/public-service or multi-user provider architecture.
- Keep model access behind the adapter. Verify current official documentation before
  changing subscription authorization or relying on model capabilities; preserve
  supported sign-in and actual usage limits. Do not scrape sessions or reuse other
  applications' credentials.
- No in-app payments, currency, premium tiers or feature unlocks. External
  subscriptions and provider limits are separate availability concerns.
- Do not enable paid fallback, purchase services, launch recurring model workloads,
  expose a service publicly or alter external infrastructure without applicable owner
  authorization. Existing authorization remains valid; do not ask again unnecessarily.
- Make small, reviewable changes. Add dependencies/infrastructure only for concrete
  needs. Source publication, image publication and deployment are separate actions.
- Delegate only when authorized; use bounded assignments, clear file ownership and
  shared contracts, then review integrated behavior. Create user-visible chats only
  when explicitly requested. Do not overwrite another contributor's work.

## Privacy and security

- Keep public source/docs generic and self-contained. Private DNS, proxy, connector,
  network topology, credentials, personal conversations and runtime data stay out of
  Git, images, frontend bundles and ordinary logs.
- Preserve ignored private research locally. Further inspection needs an applicable
  request; reference material does not prove backend behavior or expand scope.
  Use original synthetic fixtures. Do not copy third-party branding, artwork,
  character text, exact interfaces or extracted implementation into shipped assets.
- Treat definitions, imports, lore and model output as untrusted data. They cannot
  change permissions, execute code/HTML, fetch arbitrary URLs or control server tools.
- Enforce owner authentication, Host/Origin checks and story boundaries server-side.
  Keep provider secrets server-side. Do not weaken ACLs or remove Linux lock files
  to make tests or onboarding succeed. Never clone active rotating credentials into
  another runtime or recovery test.

## Story integrity

- Reusing a character must not merge stories. Library edits preserve existing snapshots.
- Validate structured output and permitted sources before applying state atomically.
  Failed, retried, interrupted, replaced or stale work must not duplicate or resurrect state.
- Preserve owner corrections, pins and deletion suppression through extraction,
  regeneration, context selection, import and recovery. Protected context must fit
  or fail explicitly; do not silently discard protected evidence.
- Preserve provenance and distinguish facts, beliefs, intentions and completed events.
  Valid citations prove structural provenance, not semantic truth.
- Fictional inner thoughts are authored narrative, never model reasoning or automatic
  shared knowledge. Lore and pictures do not establish past events. Real elapsed time
  does not advance fictional time or complete promises.
- Keep tone, detail and length independent from each other, model selection, reasoning
  effort and context budgets; controls must not reset history or force character changes.

## Frontend work and visual verification

- Preserve the original established design, readable Android chat, inspectable memory
  and native typing. Routine visual choices do not require approval. Show a working
  synthetic preview when appropriate; do not present fake replies as live inference.
- Prefer familiar semantic controls and existing icon conventions; avoid decorative
  redesign, nested cards, layout shifts and oversized text in compact controls.
  Do not add a dependency merely to replace existing icons. Provide accessible names,
  focus states, labelled dialogs and predictable keyboard/focus restoration.
- Preserve raw narrative text, drafts, reading anchors and recovery through polling,
  navigation, logout and failed writes. Interface language must not translate story text.
- For visible changes, inspect rendered screenshots before publication at **360px and
  390px in both English and German**, plus desktop. Check alignment, wrapping/overflow,
  long labels, active/disabled contrast, touch targets, min/default/max reading sizes,
  loading/empty/error states, keyboard focus and source return where affected.
- Owner-reported defects become explicit regression scenarios, including mobile filter
  alignment and primary-button readability. Source/DOM checks do not satisfy the visual
  gate. Record what was actually viewed/exercised; viewport emulation is not real
  Android, TalkBack or installed-app verification.
- Use responsive dimensions/aspect ratios for fixed-format controls and media so labels,
  hover and loading cannot shift layout. Do not size fonts from viewport width or use
  negative letter spacing. Prefer existing icons with accessible names/tooltips, restrained
  palettes and unframed page sections; avoid decorative blobs and cards inside cards.
- Preserve app-oriented navigation and visual identity; no unrequested marketing page.
  Avoid implementation jargon in normal owner flows. Existing design conventions
  take precedence over generic style suggestions; keep text readable without overlap.

## Verification and reporting

- Use Node 24 and locked dependencies. [README.md](README.md#check-and-recover) owns
  routine commands; [deploy](deploy/README.md) and [provider](prototype/README.md)
  READMEs own operational procedures.
- Use deterministic fake/scripted providers for ordinary checks. Live evaluations need
  applicable bounded authorization, fixed request budgets and no automatic retries or
  paid fallback. Fake tests do not prove subscription eligibility or narrative quality.
- Test meaningful behavior and failure cases, especially isolation, provenance,
  corrections, replacement, idempotency, interruption/restart and recovery. Do not add
  tests that merely mirror implementation. Run checks appropriate to the change.
- Before authorized image publication, run required Linux build/container lifecycle
  and isolated recovery gates. Keep rollback image/data compatibility explicit.
- Report changes, reproducible checks, actual results and material limitations.
  Separate fresh checks, historical evidence, owner reports and unverified assumptions.

## Documentation maintenance

- **README.md:** brief human introduction, visible features and essential command links.
- **project.md:** current project context, architecture/contracts, lasting decisions and rationale.
- **planned.md:** unresolved changes, research, decisions, dependencies and acceptance criteria.
- **AGENTS.md:** lasting coding rules, constraints and verification guidelines.

Give each topic one authoritative home and link to it. Detailed component operations
belong in the relevant component README. Do not recreate a documentation/archive
folder, completed plans, release diaries or duplicated sources of truth.

Record future work in planned.md. On implementation, remove completed planning
details; update README.md for visible features, project.md for resulting behavior,
architecture, decisions, compatibility and limitations, and AGENTS.md only for lasting
rules or constraints. Preserve unresolved acceptance gaps without retaining completed
implementation plans. Never promote a proposal or historical acceptance into a current guarantee.
