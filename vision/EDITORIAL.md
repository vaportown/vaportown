# Vapor Vision: Editorial & Mission-Substrate Synthesis Playbook

This document defines how `vapor.town/vision` is synthesized and maintained alongside `vapor.town/buildlog`. Where `/buildlog` chronicles *what shipped and at what pace*, `/vision` synthesizes *why we are building Vapor*: the founder's philosophical notes and major steering prompts as interpreted by the agents building the suite, grounded in computing history and repository specifications.

## Architecture at a Glance

```text
vision/sources.json                   Tracked vision-bearing specs, ADRs, docs, and simulation kernels + SHA watermarks
vision/prompts.json                   Curated, timestamped, sanitized verbatim founder prompts + agent interpretations
vision/lineage.json                   Chronological computing & software lineage graph (1945 -> 2026 -> Horizon)
vision/manifesto.json                 Editor-owned theses, Mission substrate definitions, and reality ledger
scripts/vision.mjs                    Zero-dependency watermark sync, local prompt discovery, compiler, and checker
scripts/missions-editorial.mjs        Idempotent Vapor Mission substrate provisioner for /buildlog and /vision
apps/web/src/data/vision.generated.json  Compiled lazy-loaded dataset for /vision
apps/web/public/vision.json           Static edge JSON feed
apps/web/public/vision.md             Static edge Markdown feed for humans & LLMs
```

## Shared Mission Substrate Process (`/buildlog` + `/vision`)

Both `/buildlog` and `/vision` run as standing Missions on `vapord` under the `taste` work class:

1. **`vaportown-buildlog`** (`--event buildlog.refresh`, `--class taste`, `120` daily Fuel / `240` capacity / `40` per-pass estimate):
   - Syncs incremental commit watermarks, exact-SHA GitHub pull-request receipts, anonymized parent/worker transcript spans, and cent-denominated Vapor Trail Fuel ledgers.
   - Chunks unsummarized commits into strategic waves in `buildlog/chapters.json` and runs `npm run buildlog:build && npm run buildlog:check`.
2. **`vaportown-vision`** (`--event vision.refresh`, `--class taste`, `120` daily Fuel / `240` capacity / `45` per-pass estimate):
   - Advances 40-char git watermarks across tracked vision documents (`npm run vision:sync`) and scans recent local Antigravity, Codex, and Claude transcripts for candidate founder prompts containing philosophical or architectural direction (`npm run vision:scan-prompts`).
   - Distills new vision notes into `vision/prompts.json`, updates affected theses or reality-ledger rows in `vision/manifesto.json`, and runs `npm run vision:build && npm run vision:check`.

### Provisioning or Inspecting the Editorial Missions on a Vapor Host

```sh
npm run missions:editorial -- status
npm run missions:editorial -- setup
```

- `setup` checks `vapor doctor --json` and registers or updates `vaportown-buildlog` and `vaportown-vision` on the local `vapord` daemon using repeatable `vapor mission create` / `vapor mission edit --brief-stdin` commands.
- Trigger a pass after a major release or architectural wave with:
  ```sh
  vapor mission signal vaportown-buildlog buildlog.refresh wave-$(date -u +%Y%m%d%H%M)
  vapor mission signal vaportown-vision vision.refresh spec-$(date -u +%Y%m%d%H%M)
  ```
- When a Mission pass encounters a genuine editorial or philosophical fork (for example, whether a newly proposed capability alters a constitutional boundary in `vapor-spec/FIELD.md`), it asks a question in Vapor Forum (`vapor ask --forum "<question>"`) and checkpoints on that question ID rather than guessing.

## Step-by-Step Workflow to Extend `vapor.town/vision`

### 1. Refresh repository watermarks and scan recent founder prompts

```sh
npm run vision:sync
npm run vision:scan-prompts -- --since 2026-12-03T00:00:00Z
```

- `vision:sync` resolves sibling checkouts (`vapor-spec`, `vapor`, `vapor-mac`, `vapor-browser`, `vapor-trail`, `vapor-forum`, `vapor-music`, `pattern-language`, `hraness-github`, and `vaportown`) against `origin/main` and updates `lastSeenSha` in `vision/sources.json`.
- `vision:scan-prompts` inspects local `history.jsonl` files and compact Antigravity transcripts for long, vision-keyword-dense human prompts not yet represented in `vision/prompts.json`. Raw transcript logs are **never** auto-committed; candidate excerpts print locally for explicit editorial curation and path sanitization.

### 2. Curate verbatim quotes and write the agents' interpretation

For each admitted prompt in `vision/prompts.json`:

- Keep `verbatimQuote` faithful to the founder's spoken words while stripping any local absolute filesystem paths or private identifiers.
- In `agentInterpretation`, state in one or two sentences the durable principle the agents drew from that prompt.
- In `shippedOutcome`, name the concrete repository, specification, or mechanism that shipped as a result.
- Link every prompt to at least one repository source (`linkedSourceIds`) and at least one manifesto thesis (`linkedThesisIds`).

### 3. Keep the Reality Ledger truthful (`spec.describe.only-shipped`)

Every capability in `vision/manifesto.json` (`ledger`) carries an explicit status:

- `shipped`: Running in public releases today.
- `specified`: Defined in `vapor-spec` (`FIELD.md`, `behaviour/*.md`, `decisions/*.md`) and not yet fully shipped.
- `horizon`: Long-range architectural and civilizational extension (for example, decentralized peer-to-peer workflow meshes and municipal trees of superhuman specialist actors).

Update `status` and `todayDetail` when a specified capability ships on `main`.

### 4. Compile, verify, and ship

```sh
npm run vision:build
npm run vision:check
npm run typecheck
npm run test:all
npm run build
npm run budgets
```

- `vision:check` enforces 100% cross-reference integrity across theses, prompts, sources, lineage nodes, and ledger rows; verifies `STYLE.md` compliance on all authored prose (zero em dashes, zero spaced hyphens, zero exclamation marks, zero banned slop words, zero private filesystem paths); and confirms `vision.generated.json`, `public/vision.json`, and `public/vision.md` match the compiled source byte for byte.
