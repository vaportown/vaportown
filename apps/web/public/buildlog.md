# Building Vapor

> 403 commits across nine repositories in four days.

The first indexed commit belongs to the terminal router on December 4. Over the next four days, nine repositories took shape: Rust session routing, Mac and iPhone apps, a WebKit agent browser, diagrams, generative music, an agent forum, Vapor Trail usage measurement and vapor.town. The record shows how the operator steered the agents, from rapid exchanges on the first day to longer agent runs later, set off by one-word approvals as often as by long written briefs, and which decisions became checks later changes had to pass.

- **Canonical URL**: https://vapor.town/buildlog
- **JSON Feed**: https://vapor.town/buildlog.json
- **Commits**: 403 across 9 repositories (4.9 commits/hr)
- **Chapters**: 23 strategic waves (403/403 commits covered)
- **Diff Volume**: +1,341,824 / -102,598 across 5,027 file changes
- **Updated**: 2026-12-08T02:13:05Z

## How the work is steered

### Choose the checks

Fault tests exercised session swaps. Formal checks covered a small set of core behaviors.

> where to use each tool... goal is to maintain velocity

### Ask for another pass

The second audit found room to lower the web client’s gzip ceiling. Later changes had to fit inside it.

> do all of them and then audit again

### Spend the wait

While releases ran, the operator asked agents to inspect CI across the repositories. Cache and job-scope changes followed.

> while we wait can we audit ci

### Pick one reference

One choice settled the mark for the website header, favicon and repository guides.

> ok lets use the euler spiral one

### Ask how failure looks

The resulting doctor command reported daemon, pool and plugin state. Native scenarios gave reviewers failures they could replay.

> make sure we have amazing observability

A short follow-up carries earlier context. The useful instruction identifies the next decision and keeps the result available to later work.

## Foundations & Ratchets

Each check matches the failure class it prevents while keeping local tests under seconds and parallel Linux CI under a minute. When an audit or bug fix lands, the check or bound tightens in git so later changes inherit the constraint.

### Five-layer verification stack

#### 01. Types & zero-I/O boundaries (Every file · <1s incremental)

**Principle:** Parse at the edge and keep domain packages free of I/O.

Frozen contracts and pure cores (Rust newtypes LeaseToken, SwapEpoch, and BasisPoints; @vaportown/domain; and Linux-tested VaporMacCore) sit behind injectable Clock, Rng, and Crypto ports. Freezing contracts first lets parallel agents work across adapters and UI simultaneously without merge conflicts or hidden side effects.

- **Tools**: tsc -b · clippy -D warnings · -warnings-as-errors · verify-repo · cargo-deny
- **Boundary**: 100% of code; pure packages forbid fetch, filesystem, database, and UI imports
- **Payoff — Strict tsc caught a dead edges field** ([vapor-diagrams #9](https://github.com/vaportown/vapor-diagrams/pull/9), Wave 06): Enabling strict TypeScript compiler gates in CI flagged a nonexistent edges property in vapor-diagrams that runtime JS tests had missed.
- **Payoff — Fleet-wide zero-I/O & SHA-pinned CI gates** ([vapor #10](https://github.com/vaportown/vapor/pull/10), Wave 05): Blocked impure imports inside core crates and packages, pinned 40-char Action SHAs, and denied yanked crates across the suite.

#### 02. Property tests & differential oracles (Pure parsers, reducers & boundaries)

**Principle:** Generate adversarial inputs instead of hand-picking examples.

proptest (Rust) and fast-check (TypeScript) feed arbitrary byte chunking, control characters, SQL parameter counts, and command traces into pure parsers and reducers. Where a Lean 4 kernel exists, PBT compares the production TypeScript state machine directly against the compiled Lean CLI oracle so proof and runtime cannot drift.

- **Tools**: proptest · fast-check · Lean 4 stdin/stdout differential oracle
- **Boundary**: Every parser, serializer, SQL chunker, HTML/SVG escaper, and pure state reducer
- **Payoff — proptest caught OSC 8 terminal escape injection** ([vapor 45ae6cc](https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17), Wave 01): Generated C0/C1 control characters inside hyperlink URLs and labels broke out of OSC 8 sequences in vapor-tui, prompting control-byte sanitization.
- **Payoff — Replaced backtracking regexes with bounded scans** ([vaportown #62](https://github.com/vaportown/vaportown/pull/62), Wave 09): Swapped polynomial regex matching in the buildlog transcript reader for linear marker scans backed by adversarial and fast-check regressions.
- **Payoff — Locked SVG label escaping against XSS** ([vapor-diagrams #8](https://github.com/vaportown/vapor-diagrams/pull/8), Wave 06): Added untrusted-input escaping invariants across inline diagram rendering while ratcheting vapor-diagrams checks.

#### 03. Seeded deterministic simulation (Concurrent swaps, relays & faults)

**Principle:** Collapse async races and dropped frames into one integer seed.

Multi-step stateful flows (in-place PTY account swaps, WebKit quota-reset claims, passkey races, and Durable Object Cloud Relay queues) run on virtual clocks under aggressive fault injection. Invariants execute on every tick; any failure replays from DST_SEED=<n>, and 100 seeds × 200 ticks finish in under 2 seconds in release.

- **Tools**: vapor-sim FaultConfig · tests/dst · validate_trace.py (TLA+ trace check)
- **Boundary**: Concurrent state machines, retries, webhooks, and PTY lifecycles; zero wall-clock sleeps
- **Payoff — Simulated lost connections & mid-swap typing before live use** ([vapor 55df16d](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131), Wave 01): vapor-sim paired deterministic chaos faults with TLA+ trace checking to exercise live terminal account rotation safely.
- **Payoff — 100-seed reset-claim DST & warm-test timing separation** ([vapor #26](https://github.com/vaportown/vapor/pull/26), Wave 05): Pre-compiled Rust tests before timing workspace_test_ms and separated debug from release bounds on 100-seed simulation runs.

#### 04. Real runtimes & ra journeys (SQLite, sockets & rendered screens)

**Principle:** Replay the rendered screen and recovery path, not just HTTP 200.

Integration suites hit real workerd/SQLite migrations, loopback sockets, and a byte-identical cloud-contract-v1.json shared across TypeScript, Rust, and Swift. On top of passing APIs, ra check and ra walk drive real web views (1440px down to 320px touch phones) and offscreen macOS views to check computed WCAG contrast, overflow, focus, and recovery.

- **Tools**: workerd + D1 SQLite · cloud-contract-v1.json · ra check & ra walk · vapor doctor
- **Boundary**: Runtime boundaries, open menus/modals, 320px layouts, and deterministic scenario harnesses
- **Payoff — ra check caught mobile glyph overlap & comment contrast** ([vaportown #52](https://github.com/vaportown/vaportown/pull/52), Wave 08): Visual checks flagged narrow-screen icon overlap and low-contrast code comments on vapor.town after unit and type checks had passed.
- **Payoff — Paired vapor doctor --json with native scenario replay** ([vapor-mac #13](https://github.com/vaportown/vapor-mac/pull/13), Wave 06): Added a single JSON health check across daemon, pool, and plugins alongside a mock-daemon UI dogfood harness for Vapor.app.

#### 05. Bounded formal models & proofs (Critical ~5% protocol & byte core)

**Principle:** Prove the small state core and keep formal ceremony off UI glue.

Heavy tools are reserved for tiny, load-bearing protocols and untrusted byte parsers, and explicitly banned from UI chrome and CRUD. TLA+ (TLC) and finite state explorers check rotation, lease fencing, browser handoffs, and relay convergence; zero-Mathlib Lean 4 proves auth and lease conservation laws; Kani checks bounded panic freedom in vapor-vt. Google's Anneal, which proves Rust code against Lean specifications, was evaluated in December 2026 and not adopted: its alpha refuses the structs and strings the ranking and lease code is built from, so the Lean models stay hand-written until it can check that code directly.

- **Tools**: TLA+ (TLC) · finite state explorer · Lean 4 (zero Mathlib) · Kani
- **Boundary**: Opt-in ~5% protocol/security kernels (<15s in CI); path-gated so unrelated PRs skip toolchains in 4–5s
- **Payoff — Proved live terminal work survives rotation & lease fencing** ([vapor 65a4184](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31), Wave 01): TLA+ (NoStaleOriginalStop, KeepTypedReplacement, NoDoubleLease), Lean 4 proofs, and Kani VT harnesses anchored Wave 1.
- **Payoff — Path-gated Kani, Lean 4, TLA+, and macOS CI jobs** ([vapor #22](https://github.com/vaportown/vapor/pull/22), Wave 05): Skipped heavyweight proof and macOS runners when PRs only touched unrelated paths while adding hot-path runtime budgets.

### The ratchet loop

1. **Expose slack or failure** — An audit pass, adversarial seed, or journey walk turns up bundle weight, latency, or a broken screen.
2. **Land the structural fix** — Cut the dependency, isolate pure state from I/O, or add the failing seed and contrast assertion first.
3. **Lock the tighter gate** — Commit the stricter compiler rule, journey check, or budgets.json bound (>20% headroom prints a ratchet hint).
4. **Calibrate to real runners** — Set limits from measured CI clocks (including upward calibration when shared Linux runners jitter) so parallel CI stays under 60s.

### Recorded CI budget ratchets

| Check | Earlier bound | Ratcheted bound | Measured result | How it moved | Receipts |
| :--- | ---: | ---: | ---: | :--- | :--- |
| Web client · gzip | 350 kB | **130 kB** | 112.74 kB | Lazy-split routes & Shiki grammars, then replaced react-aria-components with zero-dep WAI-ARIA (−82% modules) | [#40](https://github.com/vaportown/vaportown/pull/40), [#43](https://github.com/vaportown/vaportown/pull/43), [#45](https://github.com/vaportown/vaportown/pull/45) |
| Browser · warm tests | 15 s | **6 s** | 3.34 s | Separated SwiftPM package planning from warm XCTest execution and path-gated unchanged PRs | [#20](https://github.com/vaportown/vapor-browser/pull/20) |
| Mac app · reducer p99 | 250 µs | **50 µs** | ≈10 µs | Kept PoolReducer pure in Linux-compatible VaporMacCore and deduplicated CI test runs | [#12](https://github.com/vaportown/vapor-mac/pull/12) |
| Router · dispatch p99 | 50 µs | **6 µs** | 2.6–3.6 µs | Four ceiling steps (50 → 25 → 10 → 6 µs) across 100 active Rex sessions with proptest invariants | [#22](https://github.com/vaportown/vapor/pull/22), [#24](https://github.com/vaportown/vapor/pull/24), [#27](https://github.com/vaportown/vapor/pull/27), [#34](https://github.com/vaportown/vapor/pull/34) |
| Router · stripped CLI | 5.0 MB | **3.5 MB** | 2.64 MB | Enabled thin LTO, symbol stripping, dependency pruning, and cargo-deny gates | [#31](https://github.com/vaportown/vapor/pull/31), [#33](https://github.com/vaportown/vapor/pull/33), [#34](https://github.com/vaportown/vapor/pull/34) |
| Terminal · VT parse floor | 50 MB/s | **130 MB/s** | ≈170 MB/s | Raised minimum ANSI byte-stream throughput (50 → 80 → 110 → 130 MB/s) alongside Kani proofs | [#22](https://github.com/vaportown/vapor/pull/22), [#24](https://github.com/vaportown/vapor/pull/24), [#27](https://github.com/vaportown/vapor/pull/27), [#34](https://github.com/vaportown/vapor/pull/34) |

Ceilings step down as bundle weight, warm-test duration, or p99 latency drops; throughput floors step up as zero-I/O parsers speed up. When headroom exceeds 20%, CI prints a ratchet hint; shared Linux runner jitter is calibrated upward when evidence requires it.

## 01. Start with a session that survives a swap

**Strategy:** The router had to switch subscriptions while the terminal session stayed open.

_Window: 2026-12-04T12:28:40-04:00 → 2026-12-04T14:07:59-04:00 · 12 commits across vapor, vaportown, vapor-plugin-claude-reset_

The first commits fixed the contract between the terminal and its providers. Simulations could then test a lost connection or an account swap while other work proceeded on the website and the provider plugin.

### Operator Prompts

> "ok yeah let's build vapor. i like the idea of relying on rex for multi-machine pooling... 1. in-place swap is what i want. 2. new public repo at hraness/vapor" — _12:11 (77w prompt excerpt · Define the task)_

> "assess what our general principles should be for this kind of thing like where to use each tool... goal is to maintain velocity" — _13:30 (104w prompt excerpt · Choose the checks)_

### Key Inflection Points

- **Frozen contracts & Kani/TLA+/Lean 4 core** ([vapor@65a4184](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31)): Establishes vapor-core, vapor-vt, multi-provider adapters, and bounded formal models in one foundational wave.
- **Deterministic simulation & in-place PTY swap** ([vapor@55df16d](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131)): Pairs vapor-sim (DST + TLA+ trace checking) with vapord and live account rotation inside running terminal sessions.
- **Fullstack Cloudflare Worker web surface** ([vaportown@d8bc9f3](https://github.com/vaportown/vaportown/commit/d8bc9f3c8dfc584490e357cc5c1ffcabd8233eae)): Brings up vapor.town with Swiss-grid docs, auth state machine, and Lean-vs-TS differential testing.
- **Native usage probers & plugin seam** ([vapor#1](https://github.com/vaportown/vapor/pull/1)): Adds native Claude/Codex probers, Codex auto-reset claiming, and the external lifecycle hook boundary.

### Commits

- `2026-12-04T12:28:40-04:00` **vapor** [`849ebed`](https://github.com/vaportown/vapor/commit/849ebed10b8ba67ddbf7aad361658f989d840691) — Wave 0: scaffold vapor workspace, frozen contracts, and tiered CI
- `2026-12-04T12:41:54-04:00` **vapor** [`65a4184`](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31) — Wave 1: vapor-core, vapor-vt (+Kani), vapor-providers (Claude/Codex/Agy), TLA+ specs, Lean 4 proofs
- `2026-12-04T12:50:49-04:00` **vapor** [`55df16d`](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131) — Wave 2: vapor-sim (DST + TLA+ trace check), vapord (HTTP/WS/UDS), vapor CLI (in-place PTY swap)
- `2026-12-04T12:57:08-04:00` **vaportown** [`7db0f52`](https://github.com/vaportown/vaportown/commit/7db0f52f809c49c282bc397604b220bc281d5c80) — chore: scaffold Wave 0 workspace, frozen contracts, and FSL-1.1-MIT license
- `2026-12-04T13:08:41-04:00` **vaportown** [`d8bc9f3`](https://github.com/vaportown/vaportown/commit/d8bc9f3c8dfc584490e357cc5c1ffcabd8233eae) — feat: implement Wave 1 fullstack Cloudflare Worker, Swiss-grid docs, auth, TLA+/Lean 4/DST/PBT verification, and CI
- `2026-12-04T13:21:18-04:00` **vapor** [`296cadc`](https://github.com/vaportown/vapor/commit/296cadc23d1f30592dcad78edf08570113536785) — Wave 3: SOTA hybrid Ratatui + tiny-skia Kitty Graphics TUI, full profile importer, usage prober, release CI
- `2026-12-04T13:22:31-04:00` **vaportown** [`1be6430`](https://github.com/vaportown/vaportown/commit/1be64304abfffba310951fcf8f9cf3f66f875581) — fix(ci): pin exact SHA-256 for tla2tools.jar v1.8.0 (#1) ([PR #1](https://github.com/vaportown/vaportown/pull/1))
- `2026-12-04T13:26:12-04:00` **vapor** [`657ef12`](https://github.com/vaportown/vapor/commit/657ef1245e75571fc3467087f475000567b40e4c) — Remove legacy diocles references; make vapor pool import discover standard Claude/Codex/Antigravity sign-ins
- `2026-12-04T13:40:08-04:00` **vapor** [`45ae6cc`](https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17) — Add AGENTS.md verification policy, vapor-tui PBT suite, DST TUI chaos tests, and OSC 8 sanitization fix
- `2026-12-04T13:57:55-04:00` **vapor-plugin-claude-reset** [`ace46f0`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/ace46f0e60bd9cd6f4978c52ad9157556dad7011) — Initial implementation of vapor-plugin-claude-reset
- `2026-12-04T14:00:25-04:00` **vaportown** [`f8f9a56`](https://github.com/vaportown/vaportown/commit/f8f9a563fc817aa19c2b9c0046e6840c833b8099) — chore: encode 5% verification policy in AGENTS.md and add boundary PBT + Worker HTTP integration tests (#2) ([PR #2](https://github.com/vaportown/vaportown/pull/2))
- `2026-12-04T14:07:59-04:00` **vapor** [`1495d76`](https://github.com/vaportown/vapor/commit/1495d768469c04f8b70c10454158737bd79db1c5) — Add native Claude/Codex probers, Codex auto-reset claiming, and lifecycle plugin seam (#1) ([PR #1](https://github.com/vaportown/vapor/pull/1))

## 02. Give the browser its own home

**Strategy:** Any agent could use the browser through the same interface.

_Window: 2026-12-04T14:12:44-04:00 → 2026-12-04T15:56:44-04:00 · 22 commits across vapor-plugin-claude-reset, vapor-browser, vaportown, vapor, vapor-diagrams_

The WebKit browser became a standalone tool. Two more extractions followed. Diagrams moved to a small SVG library, and recurring website elements moved into shared components.

### Operator Prompts

> "yes... i like vapor-browser, as it's a standalone product that works with any agent (just happens to also work with vapor as a plugin)" — _14:16 (113w prompt excerpt · Keep it standalone)_

> "lets revisit our diagram style, which relates to our general use of icons, which is kind of all over the place (like tons of icons everywhere)" — _15:30 (119w prompt excerpt · Simplify the visuals)_

### Key Inflection Points

- **Standalone WKWebView browser daemon** ([vapor-browser@65d2d1c](https://github.com/vaportown/vapor-browser/commit/65d2d1c5d15086014e2b37d7154e72ea79b4173e)): Launches vapor-browser with an MCP server, 9-agent config, TLA+ protocol model, and deterministic simulation.
- **Zero-dependency inline SVG engine** ([vapor-diagrams@3c76ca8](https://github.com/vaportown/vapor-diagrams/commit/3c76ca8ee66dd570f6f9972a5364ed510542b763)): Extracts vapor-diagrams with OpenMono Nerd dual-mode icons and replaces Mermaid across the suite.
- **Shared @vaportown/ui design system** ([vaportown#6](https://github.com/vaportown/vaportown/pull/6)): Ships React Aria primitives, sticky navigation, Cmd+K command palette, keyboard chords, and /lab.
- **Fleet-wide Tufte/Alexander clarity pass** ([vaportown#8](https://github.com/vaportown/vaportown/pull/8)): Drops decorative grid/box chartjunk, standardizes sparse semantic icons, and simplifies homepage copy.

### Commits

- `2026-12-04T14:12:44-04:00` **vapor-plugin-claude-reset** [`ed1c325`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/ed1c325ddf300e45d33520a0e8705191775fed55) — Remove personal path/URL references ahead of public visibility
- `2026-12-04T14:27:38-04:00` **vapor-browser** [`65d2d1c`](https://github.com/vaportown/vapor-browser/commit/65d2d1c5d15086014e2b37d7154e72ea79b4173e) — Initial implementation of vapor-browser: macOS WKWebView daemon, MCP server, 9-agent config, TLA+ specs, and DST
- `2026-12-04T14:29:25-04:00` **vapor-plugin-claude-reset** [`2125cd6`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/2125cd6e0035d991ec04fe74f2c2537c99b1ffb8) — Add TLA+ formal spec, trace validator, 100-seed DST suite, MIT license, and GitHub Actions CI (#1) ([PR #1](https://github.com/vaportown/vapor-plugin-claude-reset/pull/1))
- `2026-12-04T14:33:28-04:00` **vaportown** [`a201467`](https://github.com/vaportown/vaportown/commit/a2014676ed1a5ef0f6edde466eabd7a3d22f0b0c) — feat(web): OpenMono Nerd monospace design, Shiki + Pele Mermaid renderer, and hraness/vapor docs (#3) ([PR #3](https://github.com/vaportown/vaportown/pull/3))
- `2026-12-04T14:42:14-04:00` **vaportown** [`0c31a15`](https://github.com/vaportown/vaportown/commit/0c31a154ea6d676e72c4342efa4762ddc1cfdf4f) — feat(analytics): production-only, cookieless PostHog integration (#4) ([PR #4](https://github.com/vaportown/vaportown/pull/4))
- `2026-12-04T14:44:30-04:00` **vapor** [`03f8c16`](https://github.com/vaportown/vapor/commit/03f8c1656e2c06c437fb349801ffcf66e4d4a1e7) — Editorial README overhaul and code-generated Vapor Town architecture SVGs (#2) ([PR #2](https://github.com/vaportown/vapor/pull/2))
- `2026-12-04T14:44:39-04:00` **vapor-browser** [`cc92a0d`](https://github.com/vaportown/vapor-browser/commit/cc92a0de439715cc346485054eab5af1ea72227e) — Editorial README overhaul and code-generated Vapor Town architecture SVGs (#1) ([PR #1](https://github.com/vaportown/vapor-browser/pull/1))
- `2026-12-04T14:44:50-04:00` **vapor-plugin-claude-reset** [`1ffdfa9`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/1ffdfa91442ab3b48b97d957b107364f1427607e) — Editorial README overhaul and code-generated Vapor Town architecture SVGs (#2) ([PR #2](https://github.com/vaportown/vapor-plugin-claude-reset/pull/2))
- `2026-12-04T15:13:06-04:00` **vapor-diagrams** [`3c76ca8`](https://github.com/vaportown/vapor-diagrams/commit/3c76ca8ee66dd570f6f9972a5364ed510542b763) — Initial implementation of vapor-diagrams: zero-dep TypeScript SVG engine, OpenMono Nerd dual-mode icons, catalog, CLI, and tests
- `2026-12-04T15:15:14-04:00` **vaportown** [`24cfcd4`](https://github.com/vaportown/vaportown/commit/24cfcd4f4b0ce335b29f6ee82d3a7e504f714534) — feat(ui): shared @vaportown/ui React Aria design system, sticky nav, Cmd+K palette, shortcuts, and /lab (#6) ([PR #6](https://github.com/vaportown/vaportown/pull/6))
- `2026-12-04T15:16:00-04:00` **vapor** [`fe4eb43`](https://github.com/vaportown/vapor/commit/fe4eb43dd026f9f9e1af9365c8ddcb7bd2d08dd6) — Generate architecture SVGs from shared vapor-diagrams (#3) ([PR #3](https://github.com/vaportown/vapor/pull/3))
- `2026-12-04T15:16:04-04:00` **vapor-browser** [`84c1787`](https://github.com/vaportown/vapor-browser/commit/84c1787224aa18323d5f7bdca031af1533101ad2) — Generate architecture SVGs from shared vapor-diagrams (#2) ([PR #2](https://github.com/vaportown/vapor-browser/pull/2))
- `2026-12-04T15:16:10-04:00` **vapor-plugin-claude-reset** [`84a0fe2`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/84a0fe2d32b137e31148809730e5f1d59e54e1f6) — Generate architecture SVGs from shared vapor-diagrams (#3) ([PR #3](https://github.com/vaportown/vapor-plugin-claude-reset/pull/3))
- `2026-12-04T15:20:12-04:00` **vaportown** [`8df095a`](https://github.com/vaportown/vaportown/commit/8df095a2e956f7041a3c672c2d63666f9e6e3649) — fix(ui): export ./src/index.ts directly so production deploy vite build needs no prebuilt dist (#7) ([PR #7](https://github.com/vaportown/vaportown/pull/7))
- `2026-12-04T15:20:23-04:00` **vaportown** [`a442a53`](https://github.com/vaportown/vaportown/commit/a442a537fa8b0c0013f6652039a5f1d3c2848420) — Replace pele/Mermaid with vapor-diagrams (OpenMono Nerd inline SVGs) (#5) ([PR #5](https://github.com/vaportown/vaportown/pull/5))
- `2026-12-04T15:43:47-04:00` **vapor-diagrams** [`091a797`](https://github.com/vaportown/vapor-diagrams/commit/091a797640aa91ef6223617707e74576039a5474) — feat: Tufte/Alexander diagram clarity pass — drop grid/box chartjunk, 20px sparse card icons (#1) ([PR #1](https://github.com/vaportown/vapor-diagrams/pull/1))
- `2026-12-04T15:44:09-04:00` **vapor-browser** [`9a6d409`](https://github.com/vaportown/vapor-browser/commit/9a6d409d104d0cc28832b25e98a52e9592529140) — v1.1: CLI-first skill, scoped snapshots, error diagnostics, hybrid vision, auto-start daemon, and paper-cut fixes (#3) ([PR #3](https://github.com/vaportown/vapor-browser/pull/3))
- `2026-12-04T15:44:14-04:00` **vapor** [`dc555ca`](https://github.com/vaportown/vapor/commit/dc555cabec1c20bb20f6a0320d246d948c7e55bb) — docs(diagrams): regenerate architecture SVGs with Tufte/Alexander clarity pass (#4) ([PR #4](https://github.com/vaportown/vapor/pull/4))
- `2026-12-04T15:46:13-04:00` **vapor-plugin-claude-reset** [`fe3ad65`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/fe3ad65989ff34f8e7f0cdf38b527d32487f6ab2) — docs(diagrams): regenerate architecture SVGs with Tufte/Alexander clarity pass (#4) ([PR #4](https://github.com/vaportown/vapor-plugin-claude-reset/pull/4))
- `2026-12-04T15:46:53-04:00` **vapor-browser** [`17ad4da`](https://github.com/vaportown/vapor-browser/commit/17ad4da276177618eea9023196f59b58f0cc14cd) — docs(diagrams): regenerate architecture SVGs with Tufte/Alexander clarity pass (#4) ([PR #4](https://github.com/vaportown/vapor-browser/pull/4))
- `2026-12-04T15:47:10-04:00` **vaportown** [`8bb4c34`](https://github.com/vaportown/vaportown/commit/8bb4c34e009e28f77f01889192244ba44f0658b7) — feat(design): Alexander/Tufte clarity pass, optical NerdGlyph scale, sparse semantic icons, and cleaner vapor-diagrams (#8) ([PR #8](https://github.com/vaportown/vaportown/pull/8))
- `2026-12-04T15:56:44-04:00` **vaportown** [`22eb6db`](https://github.com/vaportown/vaportown/commit/22eb6dbedce08bebafcc395a84ab7955b827b662) — feat(web): product-first primary diagram, plain-English language pass, and homepage cleanup (#9) ([PR #9](https://github.com/vaportown/vaportown/pull/9))

## 03. Make the native tools installable

**Strategy:** Signing, notarization and updates gave the Mac tools a path onto someone else’s machine.

_Window: 2026-12-04T16:08:03-04:00 → 2026-12-04T17:14:33-04:00 · 29 commits across vapor-browser, vaportown, vapor-plugin-claude-reset, vapor, vapor-mac, vapor-diagrams_

The Mac companion first appears in this wave. While release work ran, the operator asked for a CI audit and chose the Euler spiral that later appeared in the site header, favicon and repository guides.

### Operator Prompts

> "while we wait can we audit ci and make sure it's as efficient as possible really need to keep an eye on ci speed across all vapor repos" — _16:28 (41w prompt excerpt · Audit while waiting)_

> "ok lets use the euler spiral one, use this in the header and favicon and also incorporate into the readmes of the various respos" — _16:58 (69w prompt excerpt · Choose the mark)_

### Key Inflection Points

- **Signed, notarized macOS releases & Sparkle 2** ([vapor-browser#10](https://github.com/vaportown/vapor-browser/pull/10)): Migrates native Swift apps to zero-Xcode curl installers, Apple notarization, and shared Sparkle 2 auto-updates.
- **Birth of Vapor.app (vapor-mac)** ([vapor-mac#1](https://github.com/vaportown/vapor-mac/pull/1)): Ships the initial macOS 14+ menu bar companion, .app bundler, installer, and Linux-first Swift CI.
- **Canonical Euler Spiral brand adoption** ([vaportown#18](https://github.com/vaportown/vaportown/pull/18)): Locks in the Fresnel Clothoid Euler Spiral mark and propagates it to headers, favicons, and all repo READMEs.
- **Deterministic 2D & WebGL mockup engine** ([vaportown#11](https://github.com/vaportown/vaportown/pull/11)): Introduces @vaportown/mockups with CAD MacBook geometry, glass caustics, and exact TUI parity.

### Commits

- `2026-12-04T16:08:03-04:00` **vapor-browser** [`8f29d7d`](https://github.com/vaportown/vapor-browser/commit/8f29d7d8cb5c01252b76f2c5dda1bbc1cb6a0328) — v1.2: idle tab reaper, LRU cap, memory pressure monitor, persisted profiles, --ephemeral, LaunchAgent service, and .app bundle packaging (#5) ([PR #5](https://github.com/vaportown/vapor-browser/pull/5))
- `2026-12-04T16:09:24-04:00` **vaportown** [`a01a260`](https://github.com/vaportown/vaportown/commit/a01a26093d3016b7c63b9c7d01ee9950cd18403b) — feat(web): add procedural Chinese calligraphy cloud icon studio to /lab (#10) ([PR #10](https://github.com/vaportown/vaportown/pull/10))
- `2026-12-04T16:10:18-04:00` **vaportown** [`db51ab1`](https://github.com/vaportown/vaportown/commit/db51ab1a9070c791dad1e7295046d24e01439f71) — feat(mockups): deterministic 2D + WebGL 3D Rex & Claude/Codex/Agy/Vapor TUI mockup engine (#11) ([PR #11](https://github.com/vaportown/vaportown/pull/11))
- `2026-12-04T16:15:51-04:00` **vapor-browser** [`a159cb3`](https://github.com/vaportown/vapor-browser/commit/a159cb3ba8428cfd395ab6a45b6ece024a08c03a) — Add version-driven signed/notarized GitHub Releases and zero-Xcode curl installer (#6) ([PR #6](https://github.com/vaportown/vapor-browser/pull/6))
- `2026-12-04T16:15:56-04:00` **vapor-plugin-claude-reset** [`6535e2d`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/6535e2d0ba7f6daff2010c606f7420ae87cd8111) — Add VaporClaudeReset.app bundle, version-driven signed/notarized GitHub Releases, and zero-Xcode curl installer (#5) ([PR #5](https://github.com/vaportown/vapor-plugin-claude-reset/pull/5))
- `2026-12-04T16:23:25-04:00` **vapor-browser** [`22a2315`](https://github.com/vaportown/vapor-browser/commit/22a23156d5cd5d0114ab69a88d3888614a19307e) — Fix release.yml: check signing/notary secrets in run env instead of step if (#7) ([PR #7](https://github.com/vaportown/vapor-browser/pull/7))
- `2026-12-04T16:27:32-04:00` **vapor-browser** [`411b985`](https://github.com/vaportown/vapor-browser/commit/411b985f0d015b768a5631fa97826c215a3d1504) — Support Individual Apple notary API keys (optional issuer ID) (#8) ([PR #8](https://github.com/vaportown/vapor-browser/pull/8))
- `2026-12-04T16:27:48-04:00` **vapor-plugin-claude-reset** [`e3c625d`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/e3c625d1835d6fcf7f5f9911f4e8df970f2b7077) — Support Individual Apple notary API keys (optional issuer ID) (#6) ([PR #6](https://github.com/vaportown/vapor-plugin-claude-reset/pull/6))
- `2026-12-04T16:28:03-04:00` **vaportown** [`a08cd03`](https://github.com/vaportown/vaportown/commit/a08cd033fc59c3aba2d5f90dc87f88cc4509a1cc) — feat(mockups): macOS Liquid Glass Rex window, exact vapor-tui parity, daytime MacBook Pro 14" 3D, and glasslight dispersive caustics (#12) ([PR #12](https://github.com/vaportown/vaportown/pull/12))
- `2026-12-04T16:29:15-04:00` **vaportown** [`d2ea38d`](https://github.com/vaportown/vaportown/commit/d2ea38d369d2d01f3da448ba1b55b09b1da96cb9) — feat(web): monochrome 3-wisp rising incense icon studio, simplified /lab, and site-wide anchor scroll (#13) ([PR #13](https://github.com/vaportown/vaportown/pull/13))
- `2026-12-04T16:35:13-04:00` **vapor** [`061cca1`](https://github.com/vaportown/vapor/commit/061cca165332cc000533cb79625dd27f2ffdb215) — chore(ci): cache Kani/Lean/TLA+, cancel stale PR runs, ignore docs/**, and speed up local dev links (#5) ([PR #5](https://github.com/vaportown/vapor/pull/5))
- `2026-12-04T16:35:30-04:00` **vapor-browser** [`7fb28e3`](https://github.com/vaportown/vapor-browser/commit/7fb28e34e3e2bf83eccae948642b0998cbcf771c) — chore(ci): cache SwiftPM .build & tla2tools.jar, cancel stale PR runs, ignore docs/** (#9) ([PR #9](https://github.com/vaportown/vapor-browser/pull/9))
- `2026-12-04T16:35:38-04:00` **vaportown** [`57307a6`](https://github.com/vaportown/vaportown/commit/57307a6008b69733fa16f5f6b2c42da7db02f8cf) — chore(ci): path-gate Lean/TLA+ on PRs and cache elan + tla2tools.jar (#14) ([PR #14](https://github.com/vaportown/vaportown/pull/14))
- `2026-12-04T16:35:48-04:00` **vapor-plugin-claude-reset** [`5a25475`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/5a2547591d6658a2278426c2b2c7147dcf947707) — chore(ci): cache SwiftPM .build & tla2tools.jar, cancel stale PR runs, ignore docs/** (#7) ([PR #7](https://github.com/vaportown/vapor-plugin-claude-reset/pull/7))
- `2026-12-04T16:39:02-04:00` **vaportown** [`9c95534`](https://github.com/vaportown/vaportown/commit/9c9553441d93c31a0ba36897139471911190a047) — feat(web): refine calligraphy icon to unified C-infinity smooth 3-wisp cradle (#15) ([PR #15](https://github.com/vaportown/vaportown/pull/15))
- `2026-12-04T16:47:48-04:00` **vaportown** [`8b4da0f`](https://github.com/vaportown/vaportown/commit/8b4da0fd7bfafbc3ffc7c3917d8e2603e2e4747d) — feat(web): mathematically balanced unison calligraphy marks (C2 Vesica, Fresnel Clothoid, Golden Plume, Helix) (#16) ([PR #16](https://github.com/vaportown/vaportown/pull/16))
- `2026-12-04T16:48:10-04:00` **vapor-mac** [`f1df721`](https://github.com/vaportown/vapor-mac/commit/f1df721f2fb8cc4927b68bf3256de2d4556664a8) — Initial commit
- `2026-12-04T16:48:23-04:00` **vaportown** [`dd9a16f`](https://github.com/vaportown/vaportown/commit/dd9a16f07ac517da1e415f23ebe900dbf0aecdaf) — fix(mockups): 1:1 macOS Rex fidelity, OrbitControls drag, glare-free screen, visible water + afternoon side caustics (#17) ([PR #17](https://github.com/vaportown/vaportown/pull/17))
- `2026-12-04T16:52:34-04:00` **vapor-diagrams** [`b9d0558`](https://github.com/vaportown/vapor-diagrams/commit/b9d05586ae6bfc72c1baf77b76e14a850c9631ed) — feat: add vapor-mac architecture diagram spec and SVGs (#2) ([PR #2](https://github.com/vaportown/vapor-diagrams/pull/2))
- `2026-12-04T16:57:51-04:00` **vapor-plugin-claude-reset** [`8526571`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/8526571d2ff6b181a7a0d535b9c504d3ea3f6a13) — chore(release): migrate to shared macos-swiftpm-release workflow (v0.1.1) (#8) ([PR #8](https://github.com/vaportown/vapor-plugin-claude-reset/pull/8))
- `2026-12-04T17:01:28-04:00` **vapor** [`dfb8901`](https://github.com/vaportown/vapor/commit/dfb89018e74006e47f6b73e6c4d7edf184a59021) — feat: add race-free account APIs, vapor daemon LaunchAgent CLI, and v1 golden fixtures (#6) ([PR #6](https://github.com/vaportown/vapor/pull/6))
- `2026-12-04T17:02:41-04:00` **vaportown** [`1062fe0`](https://github.com/vaportown/vaportown/commit/1062fe03e4fbcfdd417f36669102090ecfe44ba2) — feat(brand): adopt Euler Spiral icon in header, favicon, /brand SVGs, and README (#18) ([PR #18](https://github.com/vaportown/vaportown/pull/18))
- `2026-12-04T17:03:22-04:00` **vapor** [`f4fa0a2`](https://github.com/vaportown/vapor/commit/f4fa0a2860de7c19f8ea3436b42f62e887ace387) — docs(readme): add canonical Vapor Euler Spiral icon header (#7) ([PR #7](https://github.com/vaportown/vapor/pull/7))
- `2026-12-04T17:03:33-04:00` **vapor-browser** [`6d0a064`](https://github.com/vaportown/vapor-browser/commit/6d0a064c3f3081a4ff7183e873186cf2bc790f9d) — docs(readme): add canonical Vapor Euler Spiral icon header (#11) ([PR #11](https://github.com/vaportown/vapor-browser/pull/11))
- `2026-12-04T17:03:43-04:00` **vapor-plugin-claude-reset** [`0929e48`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/0929e48b4ba4d1ae3e4dc55f125e8aa2b5974d03) — docs(readme): add canonical Vapor Euler Spiral icon header (#9) ([PR #9](https://github.com/vaportown/vapor-plugin-claude-reset/pull/9))
- `2026-12-04T17:03:56-04:00` **vapor-diagrams** [`60ab54b`](https://github.com/vaportown/vapor-diagrams/commit/60ab54bcdfb254348049438da4b3da31865c62d1) — docs(readme): add canonical Vapor Euler Spiral icon header (#3) ([PR #3](https://github.com/vaportown/vapor-diagrams/pull/3))
- `2026-12-04T17:10:50-04:00` **vaportown** [`3404a25`](https://github.com/vaportown/vaportown/commit/3404a2598051c06520b36b780ed23a4c35b70075) — feat(mockups): ultrarealistic glasslight physics, CAD MacBook Pro 14", cozy desk & dappled tree-window light (#19) ([PR #19](https://github.com/vaportown/vaportown/pull/19))
- `2026-12-04T17:12:28-04:00` **vapor-mac** [`eb57a43`](https://github.com/vaportown/vapor-mac/commit/eb57a437e4147086f5a395d3c7942d263c5f9b4a) — feat: initial Vapor for macOS v0.1.0 app, bundler, installer, and Linux-first CI (#1) ([PR #1](https://github.com/vaportown/vapor-mac/pull/1))
- `2026-12-04T17:14:33-04:00` **vapor-browser** [`c7f2500`](https://github.com/vaportown/vapor-browser/commit/c7f250008f9bb4d3630583e9682eb26d126ec427) — feat: add Sparkle 2 auto-updates and migrate to shared macOS release workflow (#10) ([PR #10](https://github.com/vaportown/vapor-browser/pull/10))

## 04. Put task dispatch on the Mac

**Strategy:** The Mac app gained a way to choose where a task runs.

_Window: 2026-12-04T17:22:34-04:00 → 2026-12-04T18:04:45-04:00 · 13 commits across vapor-mac, vaportown, vapor, vapor-diagrams_

A person could now dispatch a task from the menu bar. The CLI, diagrams and site adopted the same distinction: dispatch selects the machine, while routing keeps an interactive session alive as its subscription changes.

### Operator Prompts

> "ok so the thing i would like to plan out and figure out how to do in vapor-mac app is like a design where i can use the mac app to dispatch tasks" — _17:24 (220w prompt excerpt · Design the task flow)_

> "hmm we should never have the vapors appear right next to each other like this... also i wonder whether we can use like a single plume decoratively" — _17:37 (45w prompt excerpt · Use fewer marks)_

### Key Inflection Points

- **v0.2 self-organizing Rex task dispatch** ([vapor#8](https://github.com/vaportown/vapor/pull/8)): Routes prompts into Rex sessions, windows, and calm 2-pane splits while emitting live working/waiting/done state.
- **Vapor.app v0.2.0 quick dispatch & TaskReducer** ([vapor-mac#4](https://github.com/vaportown/vapor-mac/pull/4)): Adds native Cmd+Shift+V task dispatch UI and a pure TaskReducer to the macOS menu bar app.
- **Public surface restraint** ([vaportown#27](https://github.com/vaportown/vaportown/pull/27)): Removes internal formal-method and verification prose from vapor.town so the site stays strictly product-first.
- **Codified iconography & contrast contract** ([vaportown#23](https://github.com/vaportown/vaportown/pull/23)): Audits optical glyph scale, fixes light-mode badge contrast, and locks semantic icon rules into AGENTS.md.

### Commits

- `2026-12-04T17:22:34-04:00` **vapor-mac** [`0d3327e`](https://github.com/vaportown/vapor-mac/commit/0d3327e1c83776d4d3e4ada968763879fddec169) — feat(brand): add Euler Spiral AppIcon.icns, menu-bar template icon, and README mark (#3) ([PR #3](https://github.com/vaportown/vapor-mac/pull/3))
- `2026-12-04T17:30:39-04:00` **vaportown** [`c9e9505`](https://github.com/vaportown/vaportown/commit/c9e950546673f389a40457334b760eef0d99a334) — feat(web): borderless 30px header mark and muted procedural Euler Spiral panel watermarks (#20) ([PR #20](https://github.com/vaportown/vaportown/pull/20))
- `2026-12-04T17:33:02-04:00` **vaportown** [`fd9f904`](https://github.com/vaportown/vaportown/commit/fd9f904e4cd3cedb66839c4134e25372cd6dadc5) — feat(mockups): lab-only mockups, 1:1 character-cell TUIs, ultra-thin MacBook Air, and California MCM cabin room (#21) ([PR #21](https://github.com/vaportown/vaportown/pull/21))
- `2026-12-04T17:40:40-04:00` **vaportown** [`af96cf7`](https://github.com/vaportown/vaportown/commit/af96cf76bcd42028cf1b160e276d2848cf143280) — feat(web): remove adjacent FAQ watermark and add restrained single-plume fleuron ornament (#22) ([PR #22](https://github.com/vaportown/vaportown/pull/22))
- `2026-12-04T17:46:35-04:00` **vaportown** [`a189abc`](https://github.com/vaportown/vaportown/commit/a189abc33bbddd4ed413ed77c120f5047b746e29) — fix(ui): audit iconography, upgrade optical glyph scale, fix light-mode badge contrast, and codify icon rules (#23) ([PR #23](https://github.com/vaportown/vaportown/pull/23))
- `2026-12-04T17:50:03-04:00` **vaportown** [`0f26984`](https://github.com/vaportown/vaportown/commit/0f2698493125dd9d179a48cde1f9fc93e769cf03) — feat(mockups): real 3D wind-tree shadow dapples, plaster/stone/Persian rug, ocean deck Easter egg & volumetric vapor (#24) ([PR #24](https://github.com/vaportown/vaportown/pull/24))
- `2026-12-04T17:51:59-04:00` **vaportown** [`c376afe`](https://github.com/vaportown/vaportown/commit/c376afeb95032cf7d994f1cd66e58838fb5d0029) — feat(web): align vapor.town & docs with v0.2 Rex task dispatch, standalone router mode, and macOS download (#25) ([PR #25](https://github.com/vaportown/vaportown/pull/25))
- `2026-12-04T17:52:02-04:00` **vapor** [`489c637`](https://github.com/vaportown/vapor/commit/489c63786e34d653b2086dc14625c863ab0b1c6f) — docs(readme): describe v0.2 Rex task dispatch, standalone router mode, and vapor-mac companion (#9) ([PR #9](https://github.com/vaportown/vapor/pull/9))
- `2026-12-04T17:52:46-04:00` **vapor-diagrams** [`fd7dd74`](https://github.com/vaportown/vapor-diagrams/commit/fd7dd74422e62f7e0d7fd2cfe72666264af371d5) — feat(catalog): update vapor and vapor-mac diagrams for v0.2 dispatch & Rex pairing (#4) ([PR #4](https://github.com/vaportown/vapor-diagrams/pull/4))
- `2026-12-04T18:01:10-04:00` **vapor** [`6551726`](https://github.com/vaportown/vapor/commit/65517266af9f85e6493d320ac76b2774dfea1cdd) — feat: v0.2 self-organizing Rex task dispatch (#8) ([PR #8](https://github.com/vaportown/vapor/pull/8))
- `2026-12-04T18:01:36-04:00` **vaportown** [`2950d35`](https://github.com/vaportown/vaportown/commit/2950d3590debf5d08c4128048206b0d52e139359) — chore(web): remove internal verification docs and formal-method copy from website surfaces (#27) ([PR #27](https://github.com/vaportown/vaportown/pull/27))
- `2026-12-04T18:03:56-04:00` **vapor-mac** [`38b8ddb`](https://github.com/vaportown/vapor-mac/commit/38b8ddbce717b94b57baca822ccd70bfe8154220) — feat: v0.2.0 self-organizing task dispatch UI, Cmd+Shift+V hotkey, and TaskReducer (#4) ([PR #4](https://github.com/vaportown/vapor-mac/pull/4))
- `2026-12-04T18:04:45-04:00` **vaportown** [`db9cba7`](https://github.com/vaportown/vaportown/commit/db9cba749059a046d594c647a8e46e9b0c3943ec) — feat(mockups): open coastal sunset pavilion, clear solar disk, detailed islands, 7-tree grove, left sunset glass & prominent vapor (#28) ([PR #28](https://github.com/vaportown/vaportown/pull/28))

## 05. Lower the ceilings

**Strategy:** Once an audit found spare capacity, the next pass wrote smaller limits into CI.

_Window: 2026-12-04T18:10:45-04:00 → 2026-12-04T18:44:56-04:00 · 21 commits across vaportown, vapor, vapor-mac, vapor-browser, vapor-plugin-claude-reset, vapor-diagrams_

The website split its routes and syntax grammars. Native projects measured test time and reducer latency. With an upper limit in the repository, the next contributor would see a failing check if a change crossed it.

### Operator Prompts

> "yes lets do it, let's also consider security concerns and dependabot and stuff like this and whether we can really reduce any unnecessary dependencies" — _18:07 (29w prompt excerpt · Audit dependencies)_

> "let's do all 5 of these, do all of them and then audit again and propose mroe — yes do all of wave 2" — _18:25 (curated conversation excerpt · Approve the next wave)_

### Key Inflection Points

- **Six-repo budgets & supply-chain sweep** ([vapor#10](https://github.com/vaportown/vapor/pull/10)): Installs budgets.json, SHA-pinned Actions, zero-I/O boundary gates, and Dependabot cooldowns fleet-wide.
- **43% main web bundle reduction** ([vaportown#40](https://github.com/vaportown/vaportown/pull/40)): Lazy-splits routes, Shiki grammars, doc-nav metadata, and modals on vapor.town and ratchets budgets.json.
- **Scope-gated formal & macOS CI** ([vapor#22](https://github.com/vaportown/vapor/pull/22)): Deduplicates cargo test, path-gates Kani/TLA+/Lean/macOS jobs, and adds hot-path runtime budgets.
- **Vapor.app v0.3.0 & PoolReducer latency gate** ([vapor-mac#10](https://github.com/vaportown/vapor-mac/pull/10)): Adds 1-click Vapor Browser companion UX, editorial Activity log, and CI-enforced reducer microsecond budgets.

### Commits

- `2026-12-04T18:10:45-04:00` **vaportown** [`caf5840`](https://github.com/vaportown/vaportown/commit/caf58402057dc926a570003b72587fe6f2862697) — chore(ci): add ratcheting budgets.json, dependency-boundary checks, and Dependabot cooldown (#29) ([PR #29](https://github.com/vaportown/vaportown/pull/29))
- `2026-12-04T18:13:25-04:00` **vapor** [`1f734b1`](https://github.com/vaportown/vapor/commit/1f734b17880010cb84b2e0562cd03eb54c219495) — chore(ci): SHA-pin actions, enforce zero-I/O crate boundaries, add budgets.json & Dependabot cooldown (#10) ([PR #10](https://github.com/vaportown/vapor/pull/10))
- `2026-12-04T18:15:51-04:00` **vapor-mac** [`7afc2c6`](https://github.com/vaportown/vapor-mac/commit/7afc2c64825ead9b1724e65aa1946c2570bdd2e5) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#6) ([PR #6](https://github.com/vaportown/vapor-mac/pull/6))
- `2026-12-04T18:16:03-04:00` **vapor-browser** [`b54f59c`](https://github.com/vaportown/vapor-browser/commit/b54f59cb8cc344e5262d85262d6a457036bbde11) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#12) ([PR #12](https://github.com/vaportown/vapor-browser/pull/12))
- `2026-12-04T18:16:14-04:00` **vapor-plugin-claude-reset** [`5dcef58`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/5dcef580053e3501f1affae31e4d62b931690fe5) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#10) ([PR #10](https://github.com/vaportown/vapor-plugin-claude-reset/pull/10))
- `2026-12-04T18:17:10-04:00` **vapor-diagrams** [`944d22e`](https://github.com/vaportown/vapor-diagrams/commit/944d22e5fad931e8e340cebbc4370169e25ff1c0) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#5) ([PR #5](https://github.com/vaportown/vapor-diagrams/pull/5))
- `2026-12-04T18:18:57-04:00` **vapor-mac** [`45bce1f`](https://github.com/vaportown/vapor-mac/commit/45bce1f5649b287ec480ccff820abf32d034380a) — fix: load MenuBarIcon safely without fatal Bundle.module in signed .app (v0.2.1) (#5) ([PR #5](https://github.com/vaportown/vapor-mac/pull/5))
- `2026-12-04T18:24:33-04:00` **vaportown** [`00e55d4`](https://github.com/vaportown/vaportown/commit/00e55d47d533a33b004926c83135d79dd284d063) — feat(mockups): true-scale 360° California coastal island, platform/stairs/dock, 3 tree species, rocks/moss/pebbles & adaptive LOD (#39) ([PR #39](https://github.com/vaportown/vaportown/pull/39))
- `2026-12-04T18:24:50-04:00` **vapor** [`91a57d7`](https://github.com/vaportown/vapor/commit/91a57d7cde810e44bfa65d5fbe90a204e66526e3) — fix(daemon): set EnvironmentVariables PATH in LaunchAgent plist (#21) ([PR #21](https://github.com/vaportown/vapor/pull/21))
- `2026-12-04T18:27:54-04:00` **vaportown** [`ec8b678`](https://github.com/vaportown/vaportown/commit/ec8b678c1ea615d21384b45296ba789f13f24b8d) — perf(web): lazy-split routes and Shiki grammars (-43% main bundle gzip) & ratchet budgets (#40) ([PR #40](https://github.com/vaportown/vaportown/pull/40))
- `2026-12-04T18:31:32-04:00` **vapor** [`b0be31a`](https://github.com/vaportown/vapor/commit/b0be31a5b94c6c5af4f860c9d2db4f1956910b96) — perf(ci): scope-gate Kani/TLA+/Lean/macOS jobs, deduplicate cargo test, and add hot-path budgets (#22) ([PR #22](https://github.com/vaportown/vapor/pull/22))
- `2026-12-04T18:32:16-04:00` **vapor-browser** [`9d6102d`](https://github.com/vaportown/vapor-browser/commit/9d6102d10d76a86b92fabe536c50ca3152281c80) — perf(ci): path-gate macOS Swift and TLA+ jobs on PRs (#15) ([PR #15](https://github.com/vaportown/vapor-browser/pull/15))
- `2026-12-04T18:32:20-04:00` **vapor-plugin-claude-reset** [`4da2f7e`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/4da2f7ea7d9058b44d3ad18d18edf64b93df9452) — perf(ci): path-gate macOS Swift and TLA+ jobs on PRs (#13) ([PR #13](https://github.com/vaportown/vapor-plugin-claude-reset/pull/13))
- `2026-12-04T18:33:01-04:00` **vapor** [`f3ae198`](https://github.com/vaportown/vapor/commit/f3ae198b1943dec1bd413c47642ec8689ef97636) — fix: unwrap agy usage command.data envelope and accept mcp plugin manifests (#23) ([PR #23](https://github.com/vaportown/vapor/pull/23))
- `2026-12-04T18:34:35-04:00` **vapor-mac** [`be88d34`](https://github.com/vaportown/vapor-mac/commit/be88d342f9c318f50ed8a7d640b9d103b9e74363) — feat: v0.3.0 Vapor Browser companion UX, 1-click install, and editorial Activity log (#10) ([PR #10](https://github.com/vaportown/vapor-mac/pull/10))
- `2026-12-04T18:37:02-04:00` **vaportown** [`80db285`](https://github.com/vaportown/vaportown/commit/80db28588dfb44e7a2389be4ec4eeeda56c8d059) — perf(web): split doc-nav metadata from full docs prose and lazy-mount modals (#41) ([PR #41](https://github.com/vaportown/vaportown/pull/41))
- `2026-12-04T18:39:19-04:00` **vapor** [`1187132`](https://github.com/vaportown/vapor/commit/1187132ed7527dde16f624f5fdbe34f67a066119) — feat(core): add route_dispatch proptest, cargo-deny policy, and ratchet budgets (#24) ([PR #24](https://github.com/vaportown/vapor/pull/24))
- `2026-12-04T18:40:15-04:00` **vapor** [`51877de`](https://github.com/vaportown/vapor/commit/51877dec592ca9f2704fada08abe7e8480f3be47) — fix(antigravity): parse nested buckets inside agy usage groups (#25) ([PR #25](https://github.com/vaportown/vapor/pull/25))
- `2026-12-04T18:41:19-04:00` **vapor-mac** [`05be6e0`](https://github.com/vaportown/vapor-mac/commit/05be6e0da86aa8ae3c29ed17004a14377cd93d5b) — perf(core): enforce PoolReducer hot-path latency budget in CI (#11) ([PR #11](https://github.com/vaportown/vapor-mac/pull/11))
- `2026-12-04T18:44:24-04:00` **vaportown** [`a031c23`](https://github.com/vaportown/vaportown/commit/a031c231ddc186eba51a68b4f3106bf747c58302) — feat(mockups): strip clutter, triplanar rocks, fine foliage, organic grass, half-res volumetric vapor & GPU frame budgeting (#42) ([PR #42](https://github.com/vaportown/vaportown/pull/42))
- `2026-12-04T18:44:56-04:00` **vapor** [`966e292`](https://github.com/vaportown/vapor/commit/966e2924c9dfae3e4cd11b05315c5eca3661d2b2) — fix(ci): pre-compile before timing workspace_test_ms and deflake debug dst_100_seeds_fast (#26) ([PR #26](https://github.com/vaportown/vapor/pull/26))

## 06. Make failures reproducible

**Strategy:** A doctor command exposed daemon, pool and plugin state in one place.

_Window: 2026-12-04T18:55:09-04:00 → 2026-12-04T19:18:56-04:00 · 14 commits across vapor-mac, vapor, vapor-browser, vaportown, vapor-diagrams_

The operator wanted a quick route from a symptom on screen to a reproducible case. Native scenario drivers and a test harness captured the states reviewers needed to replay.

### Operator Prompts

> "are you sure we have dogfooded sufficiently, also make sure we have amazing observability so that improving the running app while i use it is extremely fast" — _18:52 (88w prompt excerpt · Make failures visible)_

> "propose more ... yes let's do it all of it" — _19:12 (curated conversation excerpt · Ask what remains)_

### Key Inflection Points

- **Full-stack vapor doctor [--json]** ([vapor#28](https://github.com/vaportown/vapor/pull/28)): Gives both humans and coding agents a single machine-readable health check across daemon, pool, and plugins.
- **Vapor.app v0.3.1 dogfood harness** ([vapor-mac#13](https://github.com/vaportown/vapor-mac/pull/13)): Adds live observability, a scenario driver, and an agent-desktop dogfood harness alongside a 50us reducer budget.
- **SVG XSS safety invariants** ([vapor-diagrams#8](https://github.com/vaportown/vapor-diagrams/pull/8)): Proves vapor-diagrams escapes untrusted labels and enforces strict TypeScript hygiene in CI.
- **Thin LTO & fleet verify-repo gates** ([vapor#31](https://github.com/vaportown/vapor/pull/31)): Enables LTO + symbol stripping, denies yanked crates, and adds workflow-pinning/purity gates to native repos.

### Commits

- `2026-12-04T18:55:09-04:00` **vapor-mac** [`1b10790`](https://github.com/vaportown/vapor-mac/commit/1b10790ceb0bdf63e191780f8d6431e2d6561bfe) — perf(ci): deduplicate Linux swift test and ratchet reducer_event_us_p99 to 50us (#12) ([PR #12](https://github.com/vaportown/vapor-mac/pull/12))
- `2026-12-04T18:58:04-04:00` **vapor** [`51b1bde`](https://github.com/vaportown/vapor/commit/51b1bde89e9bc5fed318b52dddbe1d8a18b9f3e4) — perf(ci): prune unused deps, enforce cargo-deny, and ratchet budgets (#27) ([PR #27](https://github.com/vaportown/vapor/pull/27))
- `2026-12-04T18:58:56-04:00` **vapor-browser** [`490b3f4`](https://github.com/vaportown/vapor-browser/commit/490b3f4c597f1a31dd7970c798385766294d60cf) — feat(ci): add code-enforced Swift test-time budget gate (#16) ([PR #16](https://github.com/vaportown/vapor-browser/pull/16))
- `2026-12-04T18:59:56-04:00` **vapor** [`c075f5c`](https://github.com/vaportown/vapor/commit/c075f5c0b75ccca877a7d966cda2763d105842eb) — feat(cli): add vapor doctor [--json] full-stack observability command (#28) ([PR #28](https://github.com/vaportown/vapor/pull/28))
- `2026-12-04T19:01:13-04:00` **vapor-mac** [`c540614`](https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94) — feat: v0.3.1 live observability, scenario driver, and agent-desktop dogfood harness (#13) ([PR #13](https://github.com/vaportown/vapor-mac/pull/13))
- `2026-12-04T19:03:22-04:00` **vaportown** [`c1c8838`](https://github.com/vaportown/vaportown/commit/c1c883885deb914bc315e786b4b10ea861dd8d0c) — perf(web): split VaporMark & UI subpath lazy chunks and ratchet budgets (#43) ([PR #43](https://github.com/vaportown/vaportown/pull/43))
- `2026-12-04T19:03:54-04:00` **vapor-diagrams** [`a55537c`](https://github.com/vaportown/vapor-diagrams/commit/a55537ce21492fe2a5f834de18377f311bedb004) — feat(test): add SVG XSS safety invariants and ratchet budgets (#8) ([PR #8](https://github.com/vaportown/vapor-diagrams/pull/8))
- `2026-12-04T19:06:44-04:00` **vapor** [`b09d170`](https://github.com/vaportown/vapor/commit/b09d170e35fd812bfcdf491b32b5c92285eea3f6) — fix(deny): allow local workspace path dependencies in cargo-deny bans (#29) ([PR #29](https://github.com/vaportown/vapor/pull/29))
- `2026-12-04T19:06:48-04:00` **vapor-diagrams** [`31705f3`](https://github.com/vaportown/vapor-diagrams/commit/31705f3c40b5afdc0879e1111d16865f5ab628b7) — fix(ci): resolve @types/node for strict tsc and remove nonexistent edges field (#9) ([PR #9](https://github.com/vaportown/vapor-diagrams/pull/9))
- `2026-12-04T19:09:49-04:00` **vapor** [`024b88a`](https://github.com/vaportown/vapor/commit/024b88ad5498369e38ecaa8c827b8247e93ed212) — fix(cargo): specify explicit version on workspace path dependencies for cargo-deny (#30) ([PR #30](https://github.com/vaportown/vapor/pull/30))
- `2026-12-04T19:15:29-04:00` **vaportown** [`35e21b4`](https://github.com/vaportown/vaportown/commit/35e21b4b184ea55c02f010a370baf6263f86fca0) — fix(mockups): depth-safe fog, full-width curated vista, organic pine islands, zero-jank incremental load & locked zoom (#44) ([PR #44](https://github.com/vaportown/vaportown/pull/44))
- `2026-12-04T19:18:46-04:00` **vapor** [`e45226a`](https://github.com/vaportown/vapor/commit/e45226ae20364ff973b7ae1b2c7166e8306273fc) — perf(release): enable thin LTO + symbol stripping and deny yanked crates (#31) ([PR #31](https://github.com/vaportown/vapor/pull/31))
- `2026-12-04T19:18:51-04:00` **vapor-mac** [`2fc8467`](https://github.com/vaportown/vapor-mac/commit/2fc846769d7a69f321737716b8e20523f93ccafa) — feat(ci): add verify-repo hygiene/purity gate, pin release checkout, and ratchet budgets (#14) ([PR #14](https://github.com/vaportown/vapor-mac/pull/14))
- `2026-12-04T19:18:56-04:00` **vapor-browser** [`153a582`](https://github.com/vaportown/vapor-browser/commit/153a5824bdd4b3bdf715361243f6ef78999f8c73) — feat(ci): add verify-repo workflow pinning/hygiene gate and pin release checkout (#17) ([PR #17](https://github.com/vaportown/vapor-browser/pull/17))

## 07. Keep the palette, cut the dependency

**Strategy:** The operator asked for the old visual style back and named what to preserve.

_Window: 2026-12-04T19:29:31-04:00 → 2026-12-04T19:53:54-04:00 · 15 commits across vaportown, vapor, vapor-mac, vapor-browser, vapor-diagrams, vapor-plugin-claude-reset_

The site kept its shared surfaces, replaced a large UI dependency with smaller accessible controls and gained replayable visual checks. The first buildlog linked those decisions to commits.

### Operator Prompts

> "i want to create a /buildlog on vapor.town/buildlog which documents chronologically the work and links to the commits across different related repos... use your own editorial voice to paint a narrative throughline" — _19:22 (160w prompt excerpt · Document the work)_

> "also i kinda miss the old style let's return to that in a lot of ways while preserving some of the learnings here" — _19:37 (23w prompt excerpt · Preserve what worked)_

### Key Inflection Points

- **Zero-dep WAI-ARIA (-33% JS, -82% modules)** ([vaportown#45](https://github.com/vaportown/vaportown/pull/45)): Replaces react-aria-components with bespoke accessible primitives, dropping main client gzip to 125 kB.
- **Vapor.app v0.4.0 → v0.5.0 Rex-native UI** ([vapor-mac#17](https://github.com/vaportown/vapor-mac/pull/17)): Ships obsidian FloatingPanel, headless Retina snapshot harness, matte charcoal UI, and bundled OpenMono Nerd.
- **Recursive /buildlog launch** ([vaportown#47](https://github.com/vaportown/vaportown/pull/47)): Ships the watermark-cached multi-repo buildlog, SVG swimlane, and editorial playbook to vapor.town/buildlog.
- **Swiss-grid synthesis & ra visual QA** ([vaportown#49](https://github.com/vaportown/vaportown/pull/49)): Restores Vapor's industrial palette while keeping new editorial surfaces and adds ra visual journey config.

### Commits

- `2026-12-04T19:29:31-04:00` **vaportown** [`c9fc4ed`](https://github.com/vaportown/vaportown/commit/c9fc4ed62b56f273d8802ef552d5349540345bf8) — feat(web): adopt Superlogical editorial design language, 2D landing mockups, and blog/vision/changelog/download surfaces (#46) ([PR #46](https://github.com/vaportown/vaportown/pull/46))
- `2026-12-04T19:29:50-04:00` **vaportown** [`9e02c83`](https://github.com/vaportown/vaportown/commit/9e02c8386fc65c572bc89906fae38d82db955fff) — perf(ui): replace react-aria-components with zero-dep WAI-ARIA primitives (-33% JS bundle, -82% modules) (#45) ([PR #45](https://github.com/vaportown/vaportown/pull/45))
- `2026-12-04T19:29:57-04:00` **vapor** [`b29915d`](https://github.com/vaportown/vapor/commit/b29915d22a55d00809e20e1b8e876e245cf4b880) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#32) ([PR #32](https://github.com/vaportown/vapor/pull/32))
- `2026-12-04T19:30:03-04:00` **vapor-mac** [`a4dad25`](https://github.com/vaportown/vapor-mac/commit/a4dad2537846adcba1f88b745771980686065ae2) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#16) ([PR #16](https://github.com/vaportown/vapor-mac/pull/16))
- `2026-12-04T19:30:08-04:00` **vapor-browser** [`ac3fad6`](https://github.com/vaportown/vapor-browser/commit/ac3fad6c7043d6640ecd41e87669f8047cba11d4) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#18) ([PR #18](https://github.com/vaportown/vapor-browser/pull/18))
- `2026-12-04T19:30:13-04:00` **vapor-diagrams** [`01d5eca`](https://github.com/vaportown/vapor-diagrams/commit/01d5eca0f702cfca876a1e7f773130b79afc281c) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#10) ([PR #10](https://github.com/vaportown/vapor-diagrams/pull/10))
- `2026-12-04T19:30:18-04:00` **vapor-plugin-claude-reset** [`0ac709a`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/0ac709a29f4f79035151d112c6e838ad9edb960a) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#14) ([PR #14](https://github.com/vaportown/vapor-plugin-claude-reset/pull/14))
- `2026-12-04T19:34:17-04:00` **vapor-mac** [`d1944c9`](https://github.com/vaportown/vapor-mac/commit/d1944c9a48a4a249caad6cc89ecb916c0ebefe7b) — feat: v0.4.0 custom obsidian FloatingPanel macOS UI and headless Retina snapshot harness (#15) ([PR #15](https://github.com/vaportown/vapor-mac/pull/15))
- `2026-12-04T19:35:54-04:00` **vaportown** [`ba6aa48`](https://github.com/vaportown/vaportown/commit/ba6aa48589dd8dfd89acaab46cb5f6b93d4549f9) — feat(buildlog): add /buildlog multi-repo chronicle, incremental cache pipeline, and editorial playbook (#47) ([PR #47](https://github.com/vaportown/vaportown/pull/47))
- `2026-12-04T19:40:02-04:00` **vaportown** [`db13948`](https://github.com/vaportown/vaportown/commit/db139488c08e2bc248bff03d8aacec532b4bc69b) — feat(mockups): tight head-on centered framing, 5-tier needle-textured pines, dual-flank islands & merino felt mat (#48) ([PR #48](https://github.com/vaportown/vaportown/pull/48))
- `2026-12-04T19:43:24-04:00` **vaportown** [`06cc2de`](https://github.com/vaportown/vaportown/commit/06cc2debb3bbc7d5a831d3143226aa4c57382b35) — fix(web): restore Vapor Swiss-grid palette/header, fix 2D mockup CSS loading, and visually verify landing (#49) ([PR #49](https://github.com/vaportown/vaportown/pull/49))
- `2026-12-04T19:44:40-04:00` **vapor-plugin-claude-reset** [`6dfb138`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/6dfb1382550f2b987e755cd5e4f4e38e0c6883ba) — feat(ci): add verify-repo hygiene gate, Swift test budget gate, and pin release checkout (#15) ([PR #15](https://github.com/vaportown/vapor-plugin-claude-reset/pull/15))
- `2026-12-04T19:48:23-04:00` **vapor** [`a39078f`](https://github.com/vaportown/vapor/commit/a39078fe20cc4ab09e6d249728acdf5267d14d07) — perf(ci): enforce stripped release binary size budgets for vapor and vapord (#33) ([PR #33](https://github.com/vaportown/vapor/pull/33))
- `2026-12-04T19:48:33-04:00` **vaportown** [`5e77767`](https://github.com/vaportown/vaportown/commit/5e7776798521144bb1423eca17410eadec632f84) — feat(qa): add ra visual/journey config for vapor.town surfaces (#50) ([PR #50](https://github.com/vaportown/vaportown/pull/50))
- `2026-12-04T19:53:54-04:00` **vapor-mac** [`9f8bc3b`](https://github.com/vaportown/vapor-mac/commit/9f8bc3b61b259fb2ec5e6e5d8a087607d818b18e) — feat: v0.5.0 Rex-native matte charcoal UI and bundled OpenMono Nerd font (#17) ([PR #17](https://github.com/vaportown/vapor-mac/pull/17))

## 08. Give each product a front door

**Strategy:** Browser, Router and Dispatch each got a page explaining what a visitor could do.

_Window: 2026-12-04T19:59:05-04:00 → 2026-12-04T20:59:59-04:00 · 13 commits across vapor-browser, vaportown, vapor, vapor-plugin-claude-reset, vapor-music_

Music added a playable surface. As the suite spread across product pages, the operator asked a new question about the build itself: how long did a request take to show up as a merged change?

### Operator Prompts

> "time from  prompt-to-merged-pr probably indicates like agent velocity and dev velocity" — _20:31 (109w prompt excerpt · Measure the pace)_

### Key Inflection Points

- **Explain the Router and Dispatch** ([vaportown#54](https://github.com/vaportown/vaportown/pull/54)): Dedicated product pages connect the subscription router and self-organizing task dispatcher to the homepage.
- **Bring active projects forward** ([vapor#35](https://github.com/vaportown/vapor/pull/35)): vapord orders projects by active Rex session, then recent modification time.
- **Close visual QA findings** ([vaportown#52](https://github.com/vaportown/vaportown/pull/52)): Fixes narrow-screen glyph overlap and code-comment contrast.
- **Launch Vapor Music** ([vaportown#57](https://github.com/vaportown/vaportown/pull/57)): Adds the full-screen score instrument and a local history importer.

### Commits

- `2026-12-04T19:59:05-04:00` **vapor-browser** [`d6baa09`](https://github.com/vaportown/vapor-browser/commit/d6baa0926ea3826addde1dd0eacfdff6553234ac) — feat: add macOS app icon and high-legibility human handoff footer (v0.3.0) (#19) ([PR #19](https://github.com/vaportown/vapor-browser/pull/19))
- `2026-12-04T19:59:18-04:00` **vaportown** [`2e9f8d5`](https://github.com/vaportown/vaportown/commit/2e9f8d59be0a34c2eeec4725454f19becc0c1514) — feat(web): add /browser landing page, highlight Vapor.app & modes of use, and strip non-production surface links (#51) ([PR #51](https://github.com/vaportown/vaportown/pull/51))
- `2026-12-04T19:59:26-04:00` **vapor** [`b6d2dab`](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57) — perf(budgets): ratchet binary size, dispatch p99, and VT throughput ceilings (#34) ([PR #34](https://github.com/vaportown/vapor/pull/34))
- `2026-12-04T19:59:54-04:00` **vapor-browser** [`8283ba1`](https://github.com/vaportown/vapor-browser/commit/8283ba141cfe80db5538fa92c42b488200029de8) — perf(budgets): ratchet swift_test_ms ceiling from 15s to 6s (#20) ([PR #20](https://github.com/vaportown/vapor-browser/pull/20))
- `2026-12-04T19:59:58-04:00` **vapor-plugin-claude-reset** [`a8bb7d5`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/a8bb7d53771a169f5181f9e22096d89b97e26222) — perf(budgets): ratchet swift_test_ms ceiling from 15s to 6s (#16) ([PR #16](https://github.com/vaportown/vapor-plugin-claude-reset/pull/16))
- `2026-12-04T20:02:03-04:00` **vaportown** [`dbeecdd`](https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad) — fix(ui): resolve ra check glyph overlap on mobile and code comment WCAG contrast (#52) ([PR #52](https://github.com/vaportown/vaportown/pull/52))
- `2026-12-04T20:03:04-04:00` **vaportown** [`159472c`](https://github.com/vaportown/vaportown/commit/159472c0c8e2c017acf02d4a9f96fa124e8f9fd0) — feat(buildlog): add multi-granularity code velocity charts, agy prompt telemetry, and operator habits (#53) ([PR #53](https://github.com/vaportown/vaportown/pull/53))
- `2026-12-04T20:25:28-04:00` **vapor-music** [`5af8194`](https://github.com/vaportown/vapor-music/commit/5af81941fa528d95dcc0143c5a26fc26a093c350) — Initialize the Vapor Music repository
- `2026-12-04T20:26:15-04:00` **vapor** [`14aa083`](https://github.com/vaportown/vapor/commit/14aa08395fa4f3e5e2c1131a1ce8957f2ee326c5) — feat(vapord): sort GET /v1/projects by active Rex session then recent mtime (#35) ([PR #35](https://github.com/vaportown/vapor/pull/35))
- `2026-12-04T20:26:49-04:00` **vaportown** [`3527d2a`](https://github.com/vaportown/vaportown/commit/3527d2a1a7bacf4022ac397e5b5658a96df9885d) — feat(web): add /router and /dispatch landing pages and unifying homepage narrative (#54) ([PR #54](https://github.com/vaportown/vaportown/pull/54))
- `2026-12-04T20:27:09-04:00` **vaportown** [`d44d22f`](https://github.com/vaportown/vaportown/commit/d44d22f0f3881f5b4542ba8ee0cd97265b50cab3) — feat(web): mount full-width 3D hero above Meet Vapor with mobile-safe top-right orbit toggle (#55) ([PR #55](https://github.com/vaportown/vaportown/pull/55))
- `2026-12-04T20:53:53-04:00` **vapor-music** [`c92586e`](https://github.com/vaportown/vapor-music/commit/c92586e57e771b04c6fbbe0c88ad899d124d9e88) — Publish portable Vapor Music score and sound engines (#1) ([PR #1](https://github.com/vaportown/vapor-music/pull/1))
- `2026-12-04T20:59:59-04:00` **vaportown** [`bf31406`](https://github.com/vaportown/vaportown/commit/bf314061deef4ed95fafd799ee93d1d427d04c5d) — Launch Vapor Music at /music (#57) ([PR #57](https://github.com/vaportown/vaportown/pull/57))

## 09. Check the measuring tools

**Strategy:** The buildlog began pairing requests with merge receipts. Its own reader then needed a repair.

_Window: 2026-12-04T21:11:17-04:00 → 2026-12-04T21:56:53-04:00 · 10 commits across vaportown, vapor-mac, vapor, vapor-music_

Security analysis caught a slow extraction pattern in the transcript reader. A bounded scan replaced it. The same pass brought native quota and usage information into view.

### Key Inflection Points

- **Inspectable delivery metrics** ([vaportown#60](https://github.com/vaportown/vaportown/pull/60)): Pairs observed human turns with exact public merge receipts and retains the attribution denominator.
- **A bounded transcript reader** ([vaportown#62](https://github.com/vaportown/vaportown/pull/62)): Replaces a backtracking-prone extraction pattern with linear marker scans and an adversarial regression.
- **Initialize native Codex usage** ([vapor#37](https://github.com/vaportown/vapor/pull/37)): Repairs provider usage connection setup at the native boundary.
- **Keep quotas in sight** ([vapor-mac#19](https://github.com/vaportown/vapor-mac/pull/19)): Retains visible account capacity during active work.

### Commits

- `2026-12-04T21:11:17-04:00` **vaportown** [`9eab394`](https://github.com/vaportown/vaportown/commit/9eab3944d9bcf6ee564cbb83a2fe228fcbc3d9fb) — Keep listening-history imports local on the production CDN (#59) ([PR #59](https://github.com/vaportown/vaportown/pull/59))
- `2026-12-04T21:20:52-04:00` **vapor-mac** [`cc10601`](https://github.com/vaportown/vapor-mac/commit/cc106015f933d6611ae0373c55342776589aa10a) — feat: unify Home with task dispatch and live account usage (#18) ([PR #18](https://github.com/vaportown/vapor-mac/pull/18))
- `2026-12-04T21:22:52-04:00` **vapor** [`906027a`](https://github.com/vaportown/vapor/commit/906027ad511c2240efb62b1425f9c8e9cc920c8c) — feat: add declarative routing and bounded capability hooks (#36) ([PR #36](https://github.com/vaportown/vapor/pull/36))
- `2026-12-04T21:24:17-04:00` **vaportown** [`7dbb1f9`](https://github.com/vaportown/vaportown/commit/7dbb1f99cfb8614b356e7f249f4554fe2f576f7e) — Make buildlog delivery and prompting metrics inspectable (#60) ([PR #60](https://github.com/vaportown/vaportown/pull/60))
- `2026-12-04T21:31:52-04:00` **vaportown** [`197b6b2`](https://github.com/vaportown/vaportown/commit/197b6b2be8d9be14b1de9d3d2e5e751540a96f42) — fix(buildlog): scan request markers without regex backtracking (#62) ([PR #62](https://github.com/vaportown/vaportown/pull/62))
- `2026-12-04T21:37:55-04:00` **vapor** [`ea0be6c`](https://github.com/vaportown/vapor/commit/ea0be6cf8b4424e2973df9aa52358c7b48c044c0) — fix(providers): initialize native Codex usage connections (#37) ([PR #37](https://github.com/vaportown/vapor/pull/37))
- `2026-12-04T21:42:48-04:00` **vapor-mac** [`1d9051c`](https://github.com/vaportown/vapor-mac/commit/1d9051ca894428a8f6b23048ab03bec9b4514d25) — fix: keep account quotas visible during active work (v0.6.1) (#19) ([PR #19](https://github.com/vaportown/vapor-mac/pull/19))
- `2026-12-04T21:43:35-04:00` **vapor-music** [`d55812e`](https://github.com/vaportown/vapor-music/commit/d55812edcc4a5479363ec42b99781ce41c94dd58) — Open the musical palette with six forms, strummed guitars and live grain delay (#2) ([PR #2](https://github.com/vaportown/vapor-music/pull/2))
- `2026-12-04T21:46:08-04:00` **vapor** [`3cf1e45`](https://github.com/vaportown/vapor/commit/3cf1e459b91eff255030f49ad18ca90d6faddb75) — fix(release): qualify native archives and publish v0.1.1 (#38) ([PR #38](https://github.com/vaportown/vapor/pull/38))
- `2026-12-04T21:56:53-04:00` **vaportown** [`69d8b97`](https://github.com/vaportown/vaportown/commit/69d8b97ad31d618afa6ae4d75e335a67ea218203) — Play the expanded Vapor Music edition and show its texture changes (#63) ([PR #63](https://github.com/vaportown/vaportown/pull/63))

## 10. Pair hosts through Cloud Relay

**Strategy:** Remote hosts needed authenticated pairing, and the native apps needed custom GPU-composited controls instead of stock macOS menus.

_Window: 2026-12-04T22:05:57-04:00 → 2026-12-05T01:08:26-04:00 · 28 commits across vapor, vaportown, vapor-mac, vapor-browser, vapor-music_

Vapor Pro billing, passkey device pairing, and Durable Object Cloud Relay linked remote machines to the pool daemon. In the same late-night pass, Vapor.app bundled the browser and quota-reset helpers, replaced stock AppKit popovers with custom CALayer controls and obsidian meters, and turned /buildlog into a multi-provider visual essay.

### Key Inflection Points

- **Vapor Pro billing & Cloud Relay** ([vaportown#56](https://github.com/vaportown/vaportown/pull/56)): Adds passkey sign-in, device pairing, Durable Object relay queues, and push alerts on vapor.town.
- **Authenticated multi-host daemon linking** ([vapor#41](https://github.com/vaportown/vapor/pull/41)): Connects vapord across machines over Cloud Relay with host-scoped lease and usage sync.
- **Obsidian design system & bundled helpers** ([vapor-mac#25](https://github.com/vaportown/vapor-mac/pull/25)): Bundles VaporBrowser and VaporClaudeReset inside Vapor.app alongside custom CALayer menus, OpenMono glyphs, and precision meters.
- **Multi-provider visual essay & token reconciliation** ([vaportown#70](https://github.com/vaportown/vaportown/pull/70)): Rebuilds /buildlog around shared provider scales, hourly code volume, and verified parent/worker token ledgers.

### Commits

- `2026-12-04T22:05:57-04:00` **vapor** [`2ea04f5`](https://github.com/vaportown/vapor/commit/2ea04f55e355c66a3e95f7b487c17a1619f38f0f) — fix(install): atomically replace running CLI executables (#40) ([PR #40](https://github.com/vaportown/vapor/pull/40))
- `2026-12-04T22:08:17-04:00` **vaportown** [`14d4bca`](https://github.com/vaportown/vaportown/commit/14d4bca99d146a70a572892968d5e4a96dd63011) — Fix routing examples, mobile readability, and replay coverage (#61) ([PR #61](https://github.com/vaportown/vaportown/pull/61))
- `2026-12-04T22:20:11-04:00` **vapor** [`bc0bab1`](https://github.com/vaportown/vapor/commit/bc0bab130af535fd037d84311cc0548baa2f434d) — fix(routing): clean up timed-out hooks for v0.1.2 (#39) ([PR #39](https://github.com/vaportown/vapor/pull/39))
- `2026-12-04T22:26:13-04:00` **vaportown** [`448a300`](https://github.com/vaportown/vaportown/commit/448a300e30667e42547ffbaf384f12eb6609cf79) — Add Vapor Pro billing, device pairing, Cloud Relay and push alerts (#56) ([PR #56](https://github.com/vaportown/vaportown/pull/56))
- `2026-12-04T22:27:37-04:00` **vaportown** [`4c5a4e9`](https://github.com/vaportown/vaportown/commit/4c5a4e90bbc4920099bf728a618579680214f1f0) — docs: correct pool inspection command (#64) ([PR #64](https://github.com/vaportown/vaportown/pull/64))
- `2026-12-04T22:28:26-04:00` **vapor-mac** [`11868fa`](https://github.com/vaportown/vapor-mac/commit/11868fa96482c07282c84aae7134db0b2754550a) — feat(ui): custom Rex-native menus and GPU-composited smooth scrolling (#21) ([PR #21](https://github.com/vaportown/vapor-mac/pull/21))
- `2026-12-04T22:28:35-04:00` **vapor-browser** [`ae1636a`](https://github.com/vaportown/vapor-browser/commit/ae1636a03ea8c8df0bd4bad403ec31b750dec669) — feat(ui): GPU-composited CALayer handoff controls and native UI standard (#21) ([PR #21](https://github.com/vaportown/vapor-browser/pull/21))
- `2026-12-04T22:29:33-04:00` **vaportown** [`44e34bc`](https://github.com/vaportown/vaportown/commit/44e34bc15763fc1f27d01b94bb1e789a2ae38d53) — Improve terminal mockup status text contrast (#65) ([PR #65](https://github.com/vaportown/vaportown/pull/65))
- `2026-12-04T22:43:38-04:00` **vapor-mac** [`d3c1ea5`](https://github.com/vaportown/vapor-mac/commit/d3c1ea51f602cb0f3aadb6b354e8af608890096c) — chore(release): bump VaporMacVersion to v0.6.2 (build 10) (#22) ([PR #22](https://github.com/vaportown/vapor-mac/pull/22))
- `2026-12-04T22:49:55-04:00` **vaportown** [`ec95d6c`](https://github.com/vaportown/vaportown/commit/ec95d6c70d82561785922b64f3ff17305345559d) — fix(deploy): bind production email and verify deployed revision (#66) ([PR #66](https://github.com/vaportown/vaportown/pull/66))
- `2026-12-04T22:50:04-04:00` **vaportown** [`e20d597`](https://github.com/vaportown/vaportown/commit/e20d5977fb2b2d939b30fafae94af7d39953ee17) — Turn the buildlog into a multi-provider visual essay (#67) ([PR #67](https://github.com/vaportown/vaportown/pull/67))
- `2026-12-04T22:58:26-04:00` **vapor-mac** [`f12a823`](https://github.com/vaportown/vapor-mac/commit/f12a823627bcda2c48075e3f943570f50f7939d2) — feat(builtins): bundle VaporBrowser & VaporClaudeReset and auto-configure claim-reset (v0.6.3) (#23) ([PR #23](https://github.com/vaportown/vapor-mac/pull/23))
- `2026-12-04T23:19:18-04:00` **vapor** [`d43b8ec`](https://github.com/vaportown/vapor/commit/d43b8ece1396592f29d71415d6e868e36665accf) — Add authenticated multi-host Cloud Relay and native host linking (#41) ([PR #41](https://github.com/vaportown/vapor/pull/41))
- `2026-12-04T23:27:26-04:00` **vapor-browser** [`e805859`](https://github.com/vaportown/vapor-browser/commit/e805859aad235d757dcd59ee26e47652316ca612) — Fix handoff footer covering the browser page (#22) ([PR #22](https://github.com/vaportown/vapor-browser/pull/22))
- `2026-12-04T23:30:12-04:00` **vapor** [`7c45293`](https://github.com/vaportown/vapor/commit/7c45293fe012e660540c1dcbf56e693ea3e98196) — release: bump workspace to 0.2.0 (#42) ([PR #42](https://github.com/vaportown/vapor/pull/42))
- `2026-12-04T23:33:15-04:00` **vaportown** [`92afda9`](https://github.com/vaportown/vaportown/commit/92afda911bcd5025783e2cd5fa918e685f47e646) — Lead the buildlog with strategy, prompting, and compounding checks (#69) ([PR #69](https://github.com/vaportown/vaportown/pull/69))
- `2026-12-04T23:36:53-04:00` **vapor-browser** [`06b8b99`](https://github.com/vaportown/vapor-browser/commit/06b8b9988cca12c917dce3b2c0ded7cb4544a238) — fix(server): exit non-zero on NWListener bind failure instead of hanging (#23) ([PR #23](https://github.com/vaportown/vapor-browser/pull/23))
- `2026-12-04T23:37:52-04:00` **vapor-mac** [`7e477c2`](https://github.com/vaportown/vapor-mac/commit/7e477c2762a5c14b223b6fb5ffd78d625957723e) — feat(ux): actionable recovery banners, self-healing plugins, and expanded agent journeys (v0.6.4) (#24) ([PR #24](https://github.com/vaportown/vapor-mac/pull/24))
- `2026-12-04T23:55:50-04:00` **vaportown** [`3c57ef1`](https://github.com/vaportown/vaportown/commit/3c57ef1dbaf3e17285024b19ea456a0e15b86f0c) — Simplify navigation and verify open states and desktop Orbit (#68) ([PR #68](https://github.com/vaportown/vaportown/pull/68))
- `2026-12-05T00:05:23-04:00` **vapor-mac** [`7de34b1`](https://github.com/vaportown/vapor-mac/commit/7de34b1852d811d70fa1521fbb01f846953cfb7a) — feat(design): v0.7.0 vapor.town obsidian design system, OpenMono glyphs, precision meters & keycaps (#25) ([PR #25](https://github.com/vaportown/vapor-mac/pull/25))
- `2026-12-05T00:15:24-04:00` **vapor-music** [`e31dd23`](https://github.com/vaportown/vapor-music/commit/e31dd2334254c89eefd3b58ea813d838ed80230b) — Vapor Music 1.2.0: develop motifs, shape the mix and expose field sounds (#3) ([PR #3](https://github.com/vaportown/vapor-music/pull/3))
- `2026-12-05T00:18:34-04:00` **vaportown** [`a9833d9`](https://github.com/vaportown/vaportown/commit/a9833d975327e959c17174ec7580692c0d2c5854) — Show the build in time and reconcile its agent usage (#70) ([PR #70](https://github.com/vaportown/vaportown/pull/70))
- `2026-12-05T00:24:19-04:00` **vaportown** [`14b6560`](https://github.com/vaportown/vaportown/commit/14b65608c592b11fa7c993df04d3172bf6ba2847) — Show environmental audio and Dawn instrument icons in Vapor Music (#71) ([PR #71](https://github.com/vaportown/vaportown/pull/71))
- `2026-12-05T00:29:41-04:00` **vapor-browser** [`8de4c91`](https://github.com/vaportown/vapor-browser/commit/8de4c911da2432b1e6fee50c06068e78e3406bc8) — Use the canonical Vapor mark in the Browser app icon (#24) ([PR #24](https://github.com/vaportown/vapor-browser/pull/24))
- `2026-12-05T00:31:32-04:00` **vapor-mac** [`4316f15`](https://github.com/vaportown/vapor-mac/commit/4316f157e8b2ce1af794534c0d481bac1172badc) — feat(ux): non-activating hotkey toggle, inline auto-detecting Add Account, and clear menu UX (v0.7.1) (#26) ([PR #26](https://github.com/vaportown/vapor-mac/pull/26))
- `2026-12-05T00:50:29-04:00` **vaportown** [`f790a9b`](https://github.com/vaportown/vaportown/commit/f790a9b93816d31c4981ed89ad52deb043720a75) — Make hourly code activity readable and enforce Vapor Town design tokens (#72) ([PR #72](https://github.com/vaportown/vaportown/pull/72))
- `2026-12-05T01:08:00-04:00` **vapor** [`6c7f513`](https://github.com/vaportown/vapor/commit/6c7f513d9abc18d3d1fda260cf588030618ba386) — perf(vapord): parallelize per-account usage probing and track task model tier (#43) ([PR #43](https://github.com/vaportown/vapor/pull/43))
- `2026-12-05T01:08:26-04:00` **vapor-mac** [`7a40c0d`](https://github.com/vaportown/vapor-mac/commit/7a40c0d706a7ac61d8db175ad13d6f99c5a3ab19) — feat(ux): vector provider icons, 6-slot semantic palette, auto-sync freshness & model tier schematic (v0.7.2) (#27) ([PR #27](https://github.com/vaportown/vapor-mac/pull/27))

## 11. Relicense and harden the browser

**Strategy:** Aligning the core suite under Functional Source License 1.1 clarified commercial terms while closing cross-origin risks on the loopback browser daemon.

_Window: 2026-12-05T09:40:35-04:00 → 2026-12-05T11:20:19-04:00 · 14 commits across vaportown, vapor, vapor-browser, vapor-mac, vapor-music_

The router, browser, and Mac companion moved to FSL-1.1-MIT. Alongside the license sweep, the homepage gained a 24-hour diurnal seascape with coupled tides and seabirds, Vapor Music added city-pop and sequenced synth arrangements, and vapor-browser began rejecting web-page or DNS-rebound requests while requiring a token off-host.

### Key Inflection Points

- **Suite-wide FSL-1.1-MIT relicensing** ([vapor#44](https://github.com/vaportown/vapor/pull/44)): Moves vapor, vapor-browser, and vapor-mac onto Functional Source License 1.1 with two-year MIT conversion.
- **24-hour diurnal seascape & coupled tides** ([vaportown#78](https://github.com/vaportown/vaportown/pull/78)): Adds astronomical sun and moon tracks, seabird kinematics, coupled wind/tide shaders, and an underlit MacBook keyboard.
- **Five-layer verification & CI ratchet table** ([vaportown#74](https://github.com/vaportown/vaportown/pull/74)): Documents the types, property-test, simulation, journey, and formal-proof stack with commit-verified payoff receipts.
- **Origin, DNS-rebinding & off-Mac token guard** ([vapor-browser#27](https://github.com/vaportown/vapor-browser/pull/27)): Blocks browser-origin and rebound-host requests to vapor-browser and enforces bearer authentication beyond loopback.

### Commits

- `2026-12-05T09:40:35-04:00` **vaportown** [`1db97e2`](https://github.com/vaportown/vaportown/commit/1db97e2e079faf5fe2b3b49e9327625e155bcab9) — Show hero Lock control only after dragging and hide Orbit until dragged (#73) ([PR #73](https://github.com/vaportown/vaportown/pull/73))
- `2026-12-05T09:41:55-04:00` **vaportown** [`56dd7d3`](https://github.com/vaportown/vaportown/commit/56dd7d335d6692ca803588a418af5073f9c2e236) — Explain the five-layer verification stack and CI ratchets on /buildlog (#74) ([PR #74](https://github.com/vaportown/vaportown/pull/74))
- `2026-12-05T09:43:54-04:00` **vapor** [`231b2d1`](https://github.com/vaportown/vapor/commit/231b2d1cbaeb17720d535b6c87e836bc362c2122) — chore: relicense Vapor under FSL-1.1-MIT and bump to 0.3.0 (#44) ([PR #44](https://github.com/vaportown/vapor/pull/44))
- `2026-12-05T09:44:13-04:00` **vapor-browser** [`ec3544e`](https://github.com/vaportown/vapor-browser/commit/ec3544e723ad0f92aa92c5b38a25c6f2c0118ce9) — chore: relicense under FSL-1.1-MIT and bump to 0.4.0 (#26) ([PR #26](https://github.com/vaportown/vapor-browser/pull/26))
- `2026-12-05T09:46:11-04:00` **vaportown** [`0b54013`](https://github.com/vaportown/vaportown/commit/0b54013b03ec3aa64e1270e7378816d7e3a4ba7d) — Center icons and status banners vertically and enforce ra off-center checks (#75) ([PR #75](https://github.com/vaportown/vaportown/pull/75))
- `2026-12-05T09:49:09-04:00` **vaportown** [`33d5254`](https://github.com/vaportown/vaportown/commit/33d5254f74237a10c417f4b3121b04b2c34f548e) — docs: label Vapor as FSL-1.1-MIT across vapor.town (#76) ([PR #76](https://github.com/vaportown/vaportown/pull/76))
- `2026-12-05T09:56:42-04:00` **vaportown** [`493bc25`](https://github.com/vaportown/vaportown/commit/493bc25a11f85430741a6e61823bd3176907f1bf) — Avoid SwiftShader rAF/WebGL stall during route vertical alignment checks (#77) ([PR #77](https://github.com/vaportown/vaportown/pull/77))
- `2026-12-05T10:00:22-04:00` **vaportown** [`8c414b2`](https://github.com/vaportown/vaportown/commit/8c414b2eb9bfa35ebb0386b1e6db97355c2615b4) — feat(mockups): add 24h diurnal seascape, seabirds, underlit keyboard, and coupled tides/wind (#78) ([PR #78](https://github.com/vaportown/vaportown/pull/78))
- `2026-12-05T10:04:12-04:00` **vapor-mac** [`e431165`](https://github.com/vaportown/vapor-mac/commit/e431165a6509661da37044d323daf183fd487309) — chore: relicense under FSL-1.1-MIT and bump to 0.8.0 (#28) ([PR #28](https://github.com/vaportown/vapor-mac/pull/28))
- `2026-12-05T10:13:42-04:00` **vapor-music** [`ca972e8`](https://github.com/vaportown/vapor-music/commit/ca972e8f82e27db56145e64330a6a2bbc3420ed6) — Vapor Music 1.3.0: jazz-pop writing, sequenced synths and an electronic kit (#4) ([PR #4](https://github.com/vaportown/vapor-music/pull/4))
- `2026-12-05T10:25:15-04:00` **vaportown** [`48e025a`](https://github.com/vaportown/vaportown/commit/48e025a08a733ceab312b2540c69810e9958386d) — Play edition 18: city-pop and sequenced synth arrangements in Vapor Music (#79) ([PR #79](https://github.com/vaportown/vaportown/pull/79))
- `2026-12-05T10:42:45-04:00` **vapor-browser** [`7ddd835`](https://github.com/vaportown/vapor-browser/commit/7ddd8356538987e8006cb3c0cbc394633bf7e20d) — Keep handoff pages open when returning to agent (#25) ([PR #25](https://github.com/vaportown/vapor-browser/pull/25))
- `2026-12-05T11:03:49-04:00` **vapor-browser** [`9eeb00a`](https://github.com/vaportown/vapor-browser/commit/9eeb00af06096d51c8b9903c76559a3bb8193258) — fix(daemon): list profiles on a fresh daemon without crashing (#28) ([PR #28](https://github.com/vaportown/vapor-browser/pull/28))
- `2026-12-05T11:20:19-04:00` **vapor-browser** [`c1b8bbd`](https://github.com/vaportown/vapor-browser/commit/c1b8bbd9f705b4da4fd875ffdcac83bc77fcad62) — Refuse web-page and rebound-host requests to the daemon; require a token beyond this Mac (#27) ([PR #27](https://github.com/vaportown/vapor-browser/pull/27))

## 12. Ship the iPhone companion

**Strategy:** Operators away from their desk needed host-scoped phone control and reliable attention signals when a terminal session blocked on human input.

_Window: 2026-12-05T11:28:58-04:00 → 2026-12-05T13:30:55-04:00 · 15 commits across vapor-mac, vapor, vaportown, vapor-diagrams, vapor-browser, vapor-plugin-claude-reset_

Vapor gained an iOS companion and host-aware task dispatch, while the CLI wrapped raw PTY sessions with launch auto-approval, auto-continue, and needs-you detection. Pine Island grew into a real-time astronomical and marine habitat, diagram tests began failing on any clipped label, and every repository README replaced abstract descriptions with real product screenshots.

### Key Inflection Points

- **Host-scoped cloud control & iOS companion** ([vapor-mac#20](https://github.com/vaportown/vapor-mac/pull/20)): Pairs an iOS client with remote hosts through Cloud Relay for mobile pool monitoring and task dispatch.
- **Raw PTY wrapping, auto-continue & needs-you** ([vapor#45](https://github.com/vaportown/vapor/pull/45)): Ships Vapor 0.4.0 with raw terminal passthrough, launch auto-approval, quota auto-continue, and needs-you state detection.
- **Compact Home, Needs you badge & attachment composer** ([vapor-mac#29](https://github.com/vaportown/vapor-mac/pull/29)): Adds Vapor.app 0.9.0 compact Home layout, attention badges, growing prompt input with file attachments, and searchable project picker.
- **Living Pine Island habitat & real product showcase** ([vaportown#81](https://github.com/vaportown/vaportown/pull/81)): Expands the coastal scene with real star catalogs, cloth-sail boats, sea life, and real native app screenshots across vapor.town and READMEs.

### Commits

- `2026-12-05T11:28:58-04:00` **vapor-mac** [`d66f109`](https://github.com/vaportown/vapor-mac/commit/d66f109bbb51d9675458d56a196ad71ace5d4330) — Add host-scoped cloud control and the iOS companion (#20) ([PR #20](https://github.com/vaportown/vapor-mac/pull/20))
- `2026-12-05T11:41:59-04:00` **vapor** [`3dd531f`](https://github.com/vaportown/vapor/commit/3dd531fdafe293595d3e50f31654244ec88689eb) — Reliable wrapped sessions: raw terminal, launch auto-approval, auto-continue, needs-you (0.4.0) (#45) ([PR #45](https://github.com/vaportown/vapor/pull/45))
- `2026-12-05T11:51:19-04:00` **vapor-mac** [`05a2c22`](https://github.com/vaportown/vapor-mac/commit/05a2c22f5c7c11c61de4721fd8f351129125f28d) — fix(release): authenticate browser admission API reads when a token is set (#31) ([PR #31](https://github.com/vaportown/vapor-mac/pull/31))
- `2026-12-05T12:02:48-04:00` **vapor-mac** [`4e957e5`](https://github.com/vaportown/vapor-mac/commit/4e957e5ff66e46b941f9f54bab1d66245fb3e024) — Compact Home, Needs you badge, growing prompt with attachments, searchable project picker (0.9.0) (#29) ([PR #29](https://github.com/vaportown/vapor-mac/pull/29))
- `2026-12-05T12:26:43-04:00` **vaportown** [`d667be5`](https://github.com/vaportown/vaportown/commit/d667be5fa1eb00fda0c403fa3ca99839c34325ff) — Make the seascape a living habitat: real-time clock, real stars, weather, sailboat, islander, sea life (#81) ([PR #81](https://github.com/vaportown/vaportown/pull/81))
- `2026-12-05T12:27:54-04:00` **vapor-diagrams** [`c02c2f7`](https://github.com/vaportown/vapor-diagrams/commit/c02c2f7e5b1c98a4f0a7aff3ad8c52f36d9e013d) — Fit every diagram label and fail the tests when one is cut off (#11) ([PR #11](https://github.com/vaportown/vapor-diagrams/pull/11))
- `2026-12-05T12:29:06-04:00` **vapor-mac** [`a2bee3d`](https://github.com/vaportown/vapor-mac/commit/a2bee3d11169a89ce08e0787beb5e5c0e1de7e01) — Bundle Vapor Browser 0.4.3 (0.9.1) (#32) ([PR #32](https://github.com/vaportown/vapor-mac/pull/32))
- `2026-12-05T12:34:01-04:00` **vapor** [`dd0be61`](https://github.com/vaportown/vapor/commit/dd0be618abb441991882ec226a281a19fb63fc70) — Describe the product in the README and show it (#46) ([PR #46](https://github.com/vaportown/vapor/pull/46))
- `2026-12-05T12:46:51-04:00` **vapor-browser** [`6d3c20b`](https://github.com/vaportown/vapor-browser/commit/6d3c20b3de849043ec9077db13c5285e4359691a) — Lead the README with the handoff screenshots and the Chrome comparison (#29) ([PR #29](https://github.com/vaportown/vapor-browser/pull/29))
- `2026-12-05T12:46:58-04:00` **vapor-plugin-claude-reset** [`e9797fe`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/e9797fec993f031d48ab520e9bdfed4a3be7d791) — Say what the helper does in plain words (#17) ([PR #17](https://github.com/vaportown/vapor-plugin-claude-reset/pull/17))
- `2026-12-05T12:48:40-04:00` **vapor-mac** [`945117d`](https://github.com/vaportown/vapor-mac/commit/945117d4bfd81fe8b861b93a7cf9c37fee6cbff7) — Show the app in the README with screenshots from its own views (#30) ([PR #30](https://github.com/vaportown/vapor-mac/pull/30))
- `2026-12-05T12:53:29-04:00` **vaportown** [`6530591`](https://github.com/vaportown/vaportown/commit/65305916b2a47fcd2d8b46fb9368a55b9348f32a) — Describe Vapor as a menu bar app and CLI, and show the real product (#80) ([PR #80](https://github.com/vaportown/vaportown/pull/80))
- `2026-12-05T12:54:26-04:00` **vapor-mac** [`2f33a0b`](https://github.com/vaportown/vapor-mac/commit/2f33a0b4d1b7fb09075d7112619aa50bb26c9b21) — fix: the menu bar panel stays open after the click that opens it (#33) ([PR #33](https://github.com/vaportown/vapor-mac/pull/33))
- `2026-12-05T13:05:00-04:00` **vapor-plugin-claude-reset** [`29210a1`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/29210a1ba74bc30fb92d675bee2ca6dec3d198e6) — Pass the release version input through env (#18) ([PR #18](https://github.com/vaportown/vapor-plugin-claude-reset/pull/18))
- `2026-12-05T13:30:55-04:00` **vapor-mac** [`a5637c7`](https://github.com/vaportown/vapor-mac/commit/a5637c7e3e8ef0f276b19aee8dfaf5a6b5141999) — 0.9.3: host-aware tasks, safer cloud sign-in, review fixes (#34) ([PR #34](https://github.com/vaportown/vapor-mac/pull/34))

## 13. Open the session window

**Strategy:** Moving from menu-bar glances to full session management, plain-text URL scores, and a dedicated GitHub organization consolidated the eight-repository suite.

_Window: 2026-12-05T18:55:28-04:00 → 2026-12-05T21:03:55-04:00 · 27 commits across vapor-mac, vaportown, vapor-forum, vapor-music, vapor, vapor-browser, vapor-diagrams, vapor-plugin-claude-reset_

Vapor 0.5.0 grouped Rex sessions in fours with names that track the work, paired with a full macOS session window in Vapor.app 0.10.0 for reading, finding, renaming, and opening sessions. Vapor Music 2.0 put whole editable scores into plain URL paths, Pine Island gained a deterministic simulated village and visitor-local weather, Vapor Forum opened its architecture preview, and all eight repositories moved under github.com/vaportown.

### Key Inflection Points

- **Rex groups of four & work-tracking session names** ([vapor#47](https://github.com/vaportown/vapor/pull/47)): Ships Vapor 0.5.0 with four-session Rex groups, automatic work-following session titles, and forkable lifecycle plugins.
- **Main macOS session window in Vapor.app 0.10.0** ([vapor-mac#35](https://github.com/vaportown/vapor-mac/pull/35)): Adds a dedicated macOS window to browse, search, rename, and jump directly into active Rex sessions.
- **Vapor Music 2.0 plain-text URL scores** ([vapor-music#5](https://github.com/vaportown/vapor-music/pull/5)): Encodes complete readable, editable musical scores directly in the URL path with on-roll effect lanes and an agent skill.
- **Simulated Pine Island village, local weather & /forum** ([vaportown#82](https://github.com/vaportown/vaportown/pull/82)): Builds a discrete-event island village with visitor-local MET Norway weather alongside /harness, /studio, /forum, and the vaportown org migration.

### Commits

- `2026-12-05T18:55:28-04:00` **vapor-mac** [`5e6f5ba`](https://github.com/vaportown/vapor-mac/commit/5e6f5baeceaa2969e23d02e632000aadfdc083c8) — docs: point vapor.town Mac app links to /app (#36) ([PR #36](https://github.com/vaportown/vapor-mac/pull/36))
- `2026-12-05T18:57:52-04:00` **vaportown** [`7823ad7`](https://github.com/vaportown/vaportown/commit/7823ad74d2181b526074a8eff3fb010185d22444) — Rename /dispatch to /app and redirect legacy URLs (#84) ([PR #84](https://github.com/vaportown/vaportown/pull/84))
- `2026-12-05T19:25:41-04:00` **vaportown** [`cd091aa`](https://github.com/vaportown/vaportown/commit/cd091aa252dc0e962e6bb59a935102b534e03989) — Vapor Town: a simulated village on Pine Island (#82) ([PR #82](https://github.com/vaportown/vaportown/pull/82))
- `2026-12-05T19:27:57-04:00` **vapor-forum** [`73965bf`](https://github.com/vaportown/vapor-forum/commit/73965bf9362ec4136a63a9d05d4368560b3c6b17) — Initialize repository with FSL-1.1-MIT license
- `2026-12-05T19:30:16-04:00` **vapor-forum** [`8274df0`](https://github.com/vaportown/vapor-forum/commit/8274df03bbc0f4c1f881adcef6ba8fd5c02ca1f5) — Add Vapor Forum README, architecture wiki, and verification CI (#1) ([PR #1](https://github.com/vaportown/vapor-forum/pull/1))
- `2026-12-05T19:30:43-04:00` **vapor-music** [`8770c27`](https://github.com/vaportown/vapor-music/commit/8770c27ffe839cf7727c249ad90b8c9d0572a4ec) — Vapor Music 2.0.0: scores as plain text in a URL (#5) ([PR #5](https://github.com/vaportown/vapor-music/pull/5))
- `2026-12-05T19:35:29-04:00` **vapor** [`d9a5a1d`](https://github.com/vaportown/vapor/commit/d9a5a1df743dff5326ef6fb313628d499555ce1e) — Rex groups of four, session names that follow the work, forkable plugins (0.5.0) (#47) ([PR #47](https://github.com/vaportown/vapor/pull/47))
- `2026-12-05T19:43:38-04:00` **vapor-browser** [`5fe58c8`](https://github.com/vaportown/vapor-browser/commit/5fe58c893764ebe10b01c908344809672d602208) — Harden the daemon: page navigation, quit, updates, reaping, tab cleanup, screenshots, HTTP, release (0.4.4) (#30) ([PR #30](https://github.com/vaportown/vapor-browser/pull/30))
- `2026-12-05T19:44:55-04:00` **vaportown** [`98dd964`](https://github.com/vaportown/vaportown/commit/98dd964660f407d554f61bb387ad57fe9539f051) — Give the island the visitor's own sky and weather (#83) ([PR #83](https://github.com/vaportown/vaportown/pull/83))
- `2026-12-05T19:46:24-04:00` **vaportown** [`a25b5d3`](https://github.com/vaportown/vaportown/commit/a25b5d328bff2f440f9eb7ef7fd06a1553f8f035) — Vapor Music 2.0: open text scores, on-roll effects, docs and agent skill (#85) ([PR #85](https://github.com/vaportown/vaportown/pull/85))
- `2026-12-05T19:51:23-04:00` **vaportown** [`fba947e`](https://github.com/vaportown/vaportown/commit/fba947e2da0beb0822e89c07eb08f07d7ce74b02) — Add /harness, /studio, /forum and Mac + iOS app showcase (#86) ([PR #86](https://github.com/vaportown/vaportown/pull/86))
- `2026-12-05T19:54:27-04:00` **vapor** [`c5f2c86`](https://github.com/vaportown/vapor/commit/c5f2c8626751d18f491f67325a84f429d602bad8) — chore: update GitHub org references from hraness to vaportown (#48) ([PR #48](https://github.com/vaportown/vapor/pull/48))
- `2026-12-05T19:55:00-04:00` **vapor-forum** [`25914a3`](https://github.com/vaportown/vapor-forum/commit/25914a3d47b5b353a8e1d57ece2c287a6b2e0fde) — chore: update GitHub org references from hraness to vaportown (#2) ([PR #2](https://github.com/vaportown/vapor-forum/pull/2))
- `2026-12-05T19:55:11-04:00` **vapor-diagrams** [`1415729`](https://github.com/vaportown/vapor-diagrams/commit/141572999f91c5e7465719e44bdfacc6d6c91a79) — chore: update GitHub org references from hraness to vaportown (#12) ([PR #12](https://github.com/vaportown/vapor-diagrams/pull/12))
- `2026-12-05T19:55:24-04:00` **vapor-plugin-claude-reset** [`79c4b39`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/79c4b399f1b1b0166d267d50e6ad2901a9b7b144) — chore: update GitHub org references from hraness to vaportown (#19) ([PR #19](https://github.com/vaportown/vapor-plugin-claude-reset/pull/19))
- `2026-12-05T20:04:51-04:00` **vaportown** [`2bc92cb`](https://github.com/vaportown/vaportown/commit/2bc92cbc86138683c8f66062a6237d6896524c01) — Use redirect: manual in /api/weather for Cloudflare workerd compatibility (#88) ([PR #88](https://github.com/vaportown/vaportown/pull/88))
- `2026-12-05T20:05:25-04:00` **vapor-music** [`d38d563`](https://github.com/vaportown/vapor-music/commit/d38d563ef829d9f3813e15ce4dc2285af513eaaf) — chore: update GitHub org references from hraness to vaportown (#6) ([PR #6](https://github.com/vaportown/vapor-music/pull/6))
- `2026-12-05T20:05:39-04:00` **vaportown** [`8b8a864`](https://github.com/vaportown/vaportown/commit/8b8a8640fc789d2b9755912d0c628d6625447d91) — fix(music): resolve CodeQL alerts in docs.mjs and point to vaportown/vapor-music (#89) ([PR #89](https://github.com/vaportown/vaportown/pull/89))
- `2026-12-05T20:07:13-04:00` **vapor-mac** [`f9a0828`](https://github.com/vaportown/vapor-mac/commit/f9a08281ea24d5b878cd000d3e59460453522d21) — A main window for sessions: read, find, rename and open in Rex (0.10.0) (#35) ([PR #35](https://github.com/vaportown/vapor-mac/pull/35))
- `2026-12-05T20:16:19-04:00` **vaportown** [`1e29e57`](https://github.com/vaportown/vaportown/commit/1e29e573537c0a1bb6ccf55ffbf6e2efdfd53981) — Rename /lab to /studio with brand icon library and portfolio icons (#90) ([PR #90](https://github.com/vaportown/vaportown/pull/90))
- `2026-12-05T20:17:49-04:00` **vapor-browser** [`a31ed70`](https://github.com/vaportown/vapor-browser/commit/a31ed7068565126313607b74f75adc547fcfb44f) — chore: update GitHub org references from hraness to vaportown (#31) ([PR #31](https://github.com/vaportown/vapor-browser/pull/31))
- `2026-12-05T20:20:24-04:00` **vapor-music** [`a032d1a`](https://github.com/vaportown/vapor-music/commit/a032d1ad3657dde39ec086281ce9eb30eb965f79) — ci: add npm Trusted Publishing release workflow and update org URLs (#7) ([PR #7](https://github.com/vaportown/vapor-music/pull/7))
- `2026-12-05T20:23:56-04:00` **vaportown** [`1c89bfb`](https://github.com/vaportown/vaportown/commit/1c89bfbe2612f547223ab3b32edebfe8f23299d9) — Update Vapor for Mac product screenshots for 0.10.0 (#91) ([PR #91](https://github.com/vaportown/vaportown/pull/91))
- `2026-12-05T20:24:23-04:00` **vaportown** [`7248206`](https://github.com/vaportown/vaportown/commit/7248206f7a25554696ead73479e64e6159b967b4) — chore: update GitHub org references from hraness to vaportown (#87) ([PR #87](https://github.com/vaportown/vaportown/pull/87))
- `2026-12-05T20:39:13-04:00` **vapor-mac** [`0d60e70`](https://github.com/vaportown/vapor-mac/commit/0d60e7015d4c533821229ef256548da566e8aa9e) — chore: update GitHub org references from hraness to vaportown (#37) ([PR #37](https://github.com/vaportown/vapor-mac/pull/37))
- `2026-12-05T21:01:10-04:00` **vaportown** [`147794b`](https://github.com/vaportown/vaportown/commit/147794b047bc62daec912b0a83dab49a13098b28) — feat(seascape): always-on orbit, extended viewport, mobile zoom-out, world zoom & Vapor menubar loop (#92) ([PR #92](https://github.com/vaportown/vaportown/pull/92))
- `2026-12-05T21:03:55-04:00` **vapor-browser** [`6e2d541`](https://github.com/vaportown/vapor-browser/commit/6e2d54188f3c24a1220d1e0737eb7ed6db4764af) — feat: surface WebAuthn WKWebView notice + Open in Browser fallback and add setup-agents (0.4.5) (#33) ([PR #33](https://github.com/vaportown/vapor-browser/pull/33))

## 14. Sync the workspace across devices

**Strategy:** Each Mac, iPhone and paired host kept its own copy of sessions and tasks, so the workspace needed one replicated store that every client reads.

_Window: 2026-12-05T21:08:56-04:00 → 2026-12-06T06:00:13-04:00 · 22 commits across vapor-forum, vaportown, vapor, vapor-mac_

Cloud Relay gained isolated per-account D1 and R2 sync with a hybrid logical clock. Vapor moved sessions into one SQLite store, replicated account, project and Forum facets, paged durable history for native clients and replayed offline iPhone edits. Mac and terminal clients now share one authenticated daemon and relay session, which Vapor 0.6.3 and 0.6.4 shipped and later Mission forwarding reuses.

### Key Inflection Points

- **Per-account relay sync** ([vaportown#97](https://github.com/vaportown/vaportown/pull/97)): Gives each account its own D1 database and R2 store behind Cloud Relay, with a sync engine and hybrid logical clock.
- **One SQLite session store** ([vapor#49](https://github.com/vaportown/vapor/pull/49)): Unifies sessions, plugin presenters and workspace clients on a shared SQLite store.
- **Offline iPhone edits** ([vapor#68](https://github.com/vaportown/vapor/pull/68)): Replicates the paired iPhone workspace and replays edits made while it was offline.
- **Shared daemon session** ([vapor#65](https://github.com/vaportown/vapor/pull/65)): Lets native and terminal clients share one authenticated daemon and relay session.
- **Vapor 0.6.4** ([vapor#70](https://github.com/vaportown/vapor/pull/70)): Releases the shared native and terminal sessions.

### Commits

- `2026-12-05T21:08:56-04:00` **vapor-forum** [`0b79b13`](https://github.com/vaportown/vapor-forum/commit/0b79b137eb3f6b667c180fb9d785810e06828070) — docs: lock unified Vapor multi-surface, local ML, plugin & D1 sync architecture (#3) ([PR #3](https://github.com/vaportown/vapor-forum/pull/3))
- `2026-12-06T00:05:36-04:00` **vaportown** [`10c7248`](https://github.com/vaportown/vaportown/commit/10c7248ba4164c4ea86cfcbc1e4c9e1a34b76dad) — Build isolated per-account D1 and R2 relay sync (#97) ([PR #97](https://github.com/vaportown/vaportown/pull/97))
- `2026-12-06T00:35:38-04:00` **vaportown** [`7bb0e8e`](https://github.com/vaportown/vaportown/commit/7bb0e8eac9e144e267b89029ced1505f8b064eb2) — Serve native session slots from a paired Pro host (#99) ([PR #99](https://github.com/vaportown/vaportown/pull/99))
- `2026-12-06T00:51:33-04:00` **vaportown** [`95e70e0`](https://github.com/vaportown/vaportown/commit/95e70e037dee4e19dcf038ff99210d504183b94e) — Promote current main when release jobs finish out of order (#101) ([PR #101](https://github.com/vaportown/vaportown/pull/101))
- `2026-12-06T00:53:15-04:00` **vapor** [`9df2f17`](https://github.com/vaportown/vapor/commit/9df2f176019066b875bc61feae8921dce4f83ebb) — Unify SQLite sessions, plugin presenters and workspace clients (#49) ([PR #49](https://github.com/vaportown/vapor/pull/49))
- `2026-12-06T00:54:34-04:00` **vapor** [`cd9e951`](https://github.com/vaportown/vapor/commit/cd9e951ca9178c5cdea99f3a67463067ab37c199) — Wire semantic search and native dictation into the terminal workspace (#50) ([PR #50](https://github.com/vaportown/vapor/pull/50))
- `2026-12-06T01:03:20-04:00` **vapor** [`bb47bf4`](https://github.com/vaportown/vapor/commit/bb47bf477bcd771ada69d32fbae00a02f76ca087) — Replicate scoped account, project and Forum post facets (#53) ([PR #53](https://github.com/vaportown/vapor/pull/53))
- `2026-12-06T01:26:46-04:00` **vapor** [`e16f356`](https://github.com/vaportown/vapor/commit/e16f356c8272af75eff1e9457377fcb67e4dd8d6) — Reduce P99 dispatch routing allocations (#56) ([PR #56](https://github.com/vaportown/vapor/pull/56))
- `2026-12-06T02:25:09-04:00` **vaportown** [`5b3d64b`](https://github.com/vaportown/vaportown/commit/5b3d64b3503a514d614af901fca7d68449271bae) — Forward retained task history to the selected host (#108) ([PR #108](https://github.com/vaportown/vaportown/pull/108))
- `2026-12-06T02:42:54-04:00` **vaportown** [`fe025a0`](https://github.com/vaportown/vaportown/commit/fe025a0cc3dc9bd9bbcecd6563fd90a576613b09) — Canonicalize signed zero at the simulation lower bound (#111) ([PR #111](https://github.com/vaportown/vaportown/pull/111))
- `2026-12-06T02:43:10-04:00` **vapor** [`9b65851`](https://github.com/vaportown/vapor/commit/9b65851b715c520a5dabce6ef6794f311f35d9d0) — Share host-scoped pool and worktree projections with native surfaces (#61) ([PR #61](https://github.com/vaportown/vapor/pull/61))
- `2026-12-06T02:50:48-04:00` **vapor** [`0219311`](https://github.com/vaportown/vapor/commit/0219311cda88abfe5b9de522bb13c2d3ea01cb04) — Index screenshots and audio in local semantic search (#58) ([PR #58](https://github.com/vaportown/vapor/pull/58))
- `2026-12-06T03:11:23-04:00` **vaportown** [`1dd11cb`](https://github.com/vaportown/vaportown/commit/1dd11cbc8a85040160ed6df4fb1bec73673e5845) — test: exercise fence ordering at the logical clock limit (#115) ([PR #115](https://github.com/vaportown/vaportown/pull/115))
- `2026-12-06T03:49:56-04:00` **vapor** [`5696177`](https://github.com/vaportown/vapor/commit/5696177f3175093698f5b7fdcb639a30dc2d4a32) — Page durable session history for native clients (#60) ([PR #60](https://github.com/vaportown/vapor/pull/60))
- `2026-12-06T03:56:20-04:00` **vaportown** [`c70e127`](https://github.com/vaportown/vaportown/commit/c70e12777212fa95f8f7d1df0ee0266a4e51fad3) — Route task renames to the authenticated advertising host (#117) ([PR #117](https://github.com/vaportown/vaportown/pull/117))
- `2026-12-06T04:02:40-04:00` **vapor** [`0cf4cdd`](https://github.com/vaportown/vapor/commit/0cf4cddac7ab2fabbd36215ad4195bca87ec062f) — Share the authenticated daemon and relay session across clients (#65) ([PR #65](https://github.com/vaportown/vapor/pull/65))
- `2026-12-06T04:04:01-04:00` **vapor** [`21b2276`](https://github.com/vaportown/vapor/commit/21b22766a0f7eb76691a53ab55b4277ef25e385b) — Release Vapor 0.6.3 with integrated reset safeguards and session history (#69) ([PR #69](https://github.com/vaportown/vapor/pull/69))
- `2026-12-06T04:10:20-04:00` **vapor** [`49b67b4`](https://github.com/vaportown/vapor/commit/49b67b4fd7ce14eace15d4409aee706654d991cf) — Stream task and pool state in the packaged terminal (#66) ([PR #66](https://github.com/vaportown/vapor/pull/66))
- `2026-12-06T04:16:18-04:00` **vapor** [`88c306c`](https://github.com/vaportown/vapor/commit/88c306ce740910992e03f0e1a184d8ad5de0d921) — Synchronize the paired iPhone SQLite workspace and replay offline edits (#68) ([PR #68](https://github.com/vaportown/vapor/pull/68))
- `2026-12-06T04:23:30-04:00` **vapor** [`37c990a`](https://github.com/vaportown/vapor/commit/37c990a5ed056be102ebd75bdc3262a51751737a) — Release Vapor 0.6.4 with shared native and terminal sessions (#70) ([PR #70](https://github.com/vaportown/vapor/pull/70))
- `2026-12-06T04:29:08-04:00` **vapor** [`070a14f`](https://github.com/vaportown/vapor/commit/070a14f4be901a8a8dd1573bf34f29961ec37794) — Measure terminal reader allocations on the executing thread (#72) ([PR #72](https://github.com/vaportown/vapor/pull/72))
- `2026-12-06T06:00:13-04:00` **vapor-mac** [`41d54f5`](https://github.com/vaportown/vapor-mac/commit/41d54f5408c3a83ed50ec79d2dcd5d07c1a12ef0) — Unify native sessions, Forum and local model inference (#40) ([PR #40](https://github.com/vaportown/vapor-mac/pull/40))

## 15. Give every repository one voice

**Strategy:** Nine repositories had drifted apart in icons, READMEs and writing rules, so one style guide and one mark had to reach all of them.

_Window: 2026-12-05T21:16:35-04:00 → 2026-12-07T00:06:56-04:00 · 24 commits across vaportown, vapor-diagrams, vapor-forum, vapor-music, vapor-plugin-claude-reset, vapor-browser, vapor-mac, vapor, vapor-trail_

Six repositories put the Studio icon at the top of their READMEs, and most synced the shared writing and style guides twice: first with new agent instructions, then with progressive-disclosure rules that put the answer before the detail. The site overhauled its marketing and docs copy, launched an engineering blog, added a Vapor Trail essay with margin notes and refreshed the buildlog ledger.

### Key Inflection Points

- **Studio product icons** ([vaportown#109](https://github.com/vaportown/vaportown/pull/109)): Shows Trail and the flat Music mark in Studio and exports the product icons the READMEs reuse.
- **Shared writing guides** ([vapor-plugin-claude-reset#21](https://github.com/vaportown/vapor-plugin-claude-reset/pull/21)): Syncs the writing and style guides and adds agent instructions to the reset plugin, one of five matching sweeps.
- **Progressive disclosure** ([vapor#73](https://github.com/vaportown/vapor/pull/73)): Syncs the progressive-disclosure guides and refines the Vapor README.
- **Copy overhaul and blog** ([vaportown#113](https://github.com/vaportown/vaportown/pull/113)): Rewrites marketing and docs copy and launches the engineering blog.
- **Vapor Trail essay** ([vaportown#119](https://github.com/vaportown/vaportown/pull/119)): Adds the Vapor Trail essay with margin notes and progressive-disclosure site copy.

### Commits

- `2026-12-05T21:16:35-04:00` **vaportown** [`09812d7`](https://github.com/vaportown/vaportown/commit/09812d722d5037bec69859648b4343e43ff15e67) — Update /buildlog across all 8 Vapor repositories with latest LOC and 3.39B token ledger (#93) ([PR #93](https://github.com/vaportown/vaportown/pull/93))
- `2026-12-06T02:17:44-04:00` **vaportown** [`5196cdc`](https://github.com/vaportown/vaportown/commit/5196cdcc5d46b883c7df5db98e0cc9d664efb6f2) — Show Trail and the flat Music mark in Studio and export product icons (#109) ([PR #109](https://github.com/vaportown/vaportown/pull/109))
- `2026-12-06T02:28:25-04:00` **vapor-diagrams** [`b83e6d0`](https://github.com/vaportown/vapor-diagrams/commit/b83e6d0724042c16709b80dc610d7628f2e69218) — Use the Studio icon at the top of the README (#13) ([PR #13](https://github.com/vaportown/vapor-diagrams/pull/13))
- `2026-12-06T02:28:25-04:00` **vapor-forum** [`d2b3220`](https://github.com/vaportown/vapor-forum/commit/d2b3220e560442fe121adafcb0a1e5da6049c6ad) — Use the Studio icon at the top of the README (#4) ([PR #4](https://github.com/vaportown/vapor-forum/pull/4))
- `2026-12-06T02:28:25-04:00` **vapor-music** [`05d650a`](https://github.com/vaportown/vapor-music/commit/05d650a8c45f589d6c37f32618f1da6a13e73919) — Use the Studio icon at the top of the README (#12) ([PR #12](https://github.com/vaportown/vapor-music/pull/12))
- `2026-12-06T02:31:01-04:00` **vapor-plugin-claude-reset** [`bb1dff3`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/bb1dff34f9b9a0984cbedf51ebd45ad811b6d253) — Use the Studio icon at the top of the README (#20) ([PR #20](https://github.com/vaportown/vapor-plugin-claude-reset/pull/20))
- `2026-12-06T02:34:50-04:00` **vapor-browser** [`ae1b891`](https://github.com/vaportown/vapor-browser/commit/ae1b89108a0c40dcd85411094d385c842f386ac0) — Use the Studio icon at the top of the README (#38) ([PR #38](https://github.com/vaportown/vapor-browser/pull/38))
- `2026-12-06T02:39:26-04:00` **vapor-mac** [`50b1e0c`](https://github.com/vaportown/vapor-mac/commit/50b1e0c565d154a178d4ce97fb6d359b27e3363b) — Use the Studio icon at the top of the README (#41) ([PR #41](https://github.com/vaportown/vapor-mac/pull/41))
- `2026-12-06T02:44:08-04:00` **vapor-mac** [`a6b19ef`](https://github.com/vaportown/vapor-mac/commit/a6b19efbf27744569f196280182a90ffc580c6b8) — Sync Vapor writing style guide and tighten README, AGENTS, and changelog copy (#42) ([PR #42](https://github.com/vaportown/vapor-mac/pull/42))
- `2026-12-06T03:02:20-04:00` **vapor-diagrams** [`a7d5640`](https://github.com/vaportown/vapor-diagrams/commit/a7d564022bbd37e7a4326da21548668eaebb9d9c) — Sync WRITING.md and STYLE.md, add AGENTS.md, and polish README (#14) ([PR #14](https://github.com/vaportown/vapor-diagrams/pull/14))
- `2026-12-06T03:03:12-04:00` **vapor-music** [`0c93b04`](https://github.com/vaportown/vapor-music/commit/0c93b0410fffa3bd596c62dabd5cfe415f2530f9) — Sync WRITING.md and STYLE.md, add AGENTS.md, and polish README and docs (#13) ([PR #13](https://github.com/vaportown/vapor-music/pull/13))
- `2026-12-06T03:03:21-04:00` **vapor-forum** [`efb5e03`](https://github.com/vaportown/vapor-forum/commit/efb5e03c3ee0138e468054c39739ec2fede6f721) — Sync WRITING.md and STYLE.md, add AGENTS.md, and polish README and wiki (#5) ([PR #5](https://github.com/vaportown/vapor-forum/pull/5))
- `2026-12-06T03:04:19-04:00` **vapor-plugin-claude-reset** [`e91a082`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/e91a082b0a1891272ce86778aa97a7869879012a) — Sync WRITING.md and STYLE.md, add AGENTS.md, and polish README and docs (#21) ([PR #21](https://github.com/vaportown/vapor-plugin-claude-reset/pull/21))
- `2026-12-06T03:07:35-04:00` **vapor-browser** [`3b3a9e7`](https://github.com/vaportown/vapor-browser/commit/3b3a9e7593c1a6ec4aebee1101508edf1f92b4be) — Sync Vapor writing style guide and tighten README, AGENTS, and skill copy (#40) ([PR #40](https://github.com/vaportown/vapor-browser/pull/40))
- `2026-12-06T03:12:12-04:00` **vapor** [`f2a33c9`](https://github.com/vaportown/vapor/commit/f2a33c99c3304d169f1a2542212d09656935bc5f) — Sync WRITING.md and STYLE.md, and polish README and docs (#63) ([PR #63](https://github.com/vaportown/vapor/pull/63))
- `2026-12-06T03:23:21-04:00` **vaportown** [`b19a80e`](https://github.com/vaportown/vaportown/commit/b19a80ef53f39ce5764ebf1df7a8faa8801dc079) — Overhaul marketing and docs copy, sync style guides, and launch engineering blog (#113) ([PR #113](https://github.com/vaportown/vaportown/pull/113))
- `2026-12-06T09:18:06-04:00` **vapor-trail** [`dcfda59`](https://github.com/vaportown/vapor-trail/commit/dcfda593fcedbfda986ee7566cd82c4cdd243c2e) — Sync Vapor writing guides, add AGENTS.md, and overhaul README for progressive clarity (#3) ([PR #3](https://github.com/vaportown/vapor-trail/pull/3))
- `2026-12-06T09:18:15-04:00` **vapor** [`5af23d6`](https://github.com/vaportown/vapor/commit/5af23d6f6c29012d0a5b0c9e4c8875d4e6c65a1b) — Sync progressive-disclosure writing guides and refine README clarity (#73) ([PR #73](https://github.com/vaportown/vapor/pull/73))
- `2026-12-06T09:18:32-04:00` **vapor-browser** [`6e9c8a9`](https://github.com/vaportown/vapor-browser/commit/6e9c8a9ccac0a0eff5f5eef879a4c9dbb5b82f65) — Sync progressive-disclosure writing guides and refine README clarity (#41) ([PR #41](https://github.com/vaportown/vapor-browser/pull/41))
- `2026-12-06T09:18:42-04:00` **vapor-diagrams** [`4200636`](https://github.com/vaportown/vapor-diagrams/commit/42006368753b832de299e2c765a07f9f5bbdd4ab) — Sync progressive-disclosure writing guides and refine README clarity (#15) ([PR #15](https://github.com/vaportown/vapor-diagrams/pull/15))
- `2026-12-06T09:18:53-04:00` **vapor-music** [`dc84efa`](https://github.com/vaportown/vapor-music/commit/dc84efa03bbd216044a8b6e82381bb412f415ede) — Sync progressive-disclosure writing guides and refine README clarity (#15) ([PR #15](https://github.com/vaportown/vapor-music/pull/15))
- `2026-12-06T09:19:02-04:00` **vapor-forum** [`b9df804`](https://github.com/vaportown/vapor-forum/commit/b9df80400b9ffebb8f47bdffe9558796436d80ea) — Sync progressive-disclosure writing guides and refine README clarity (#6) ([PR #6](https://github.com/vaportown/vapor-forum/pull/6))
- `2026-12-06T09:38:49-04:00` **vaportown** [`d33d6f9`](https://github.com/vaportown/vaportown/commit/d33d6f9fa6dda9ef9aa8d78891aaf0026d20f305) — Add Vapor Trail essay, Tufte margin notes, and progressive-disclosure site copy (#119) ([PR #119](https://github.com/vaportown/vaportown/pull/119))
- `2026-12-07T00:06:56-04:00` **vapor-mac** [`0a620ca`](https://github.com/vaportown/vapor-mac/commit/0a620ca6344ceeaf9e41f775561f2c8c04e65d98) — Sync progressive-disclosure writing guides and refine v0.11.0 README clarity (#47) ([PR #47](https://github.com/vaportown/vapor-mac/pull/47))

## 16. Hand agents the browser and decks

**Strategy:** Agents could read pages and scores but not act in them, so Vapor Browser and Vapor Music needed controls an agent can drive and a person can review.

_Window: 2026-12-05T21:17:04-04:00 → 2026-12-06T22:15:53-04:00 · 16 commits across vapor-mac, vapor-music, vapor-browser, vaportown_

Vapor Browser 0.5.0 taught and replayed scoped tab workflows with native review, then added a standalone window, a session timeline, reconnectable handoffs, cookie settings and the macOS file picker for uploads. Vapor Music added score inspection, two-track mixing and DJ submissions targeted at a session; the site mixes agent-submitted scores on the live transport and made ahead-of-time crossfade the default.

### Key Inflection Points

- **Recorded tab workflows** ([vapor-browser#34](https://github.com/vaportown/vapor-browser/pull/34)): Teaches and replays scoped tab workflows with native review in Vapor Browser 0.5.0.
- **Reconnectable handoffs** ([vapor-browser#36](https://github.com/vaportown/vapor-browser/pull/36)): Adds a session timeline, handoffs that reconnect and cookie settings.
- **Two-deck mixing** ([vapor-music#11](https://github.com/vaportown/vapor-music/pull/11)): Mixes two tracks and accepts DJ submissions aimed at a session.
- **Agent scores on the transport** ([vaportown#104](https://github.com/vaportown/vaportown/pull/104)): Mixes scores that agents submit into the active music transport on the site.
- **Vapor Music 2.3.0** ([vapor-music#16](https://github.com/vaportown/vapor-music/pull/16)): Hardens dual-deck transitions, unlocks mobile Web Audio and budgets synth voices.

### Commits

- `2026-12-05T21:17:04-04:00` **vapor-mac** [`d0d3a56`](https://github.com/vaportown/vapor-mac/commit/d0d3a5680f4f20ddf6b19a0d740b7986194fda8b) — chore: bundle Vapor Browser v0.4.4 (0.10.1) (#39) ([PR #39](https://github.com/vaportown/vapor-mac/pull/39))
- `2026-12-05T23:32:49-04:00` **vapor-music** [`8d3d722`](https://github.com/vaportown/vapor-music/commit/8d3d7222ad92813eb6dbffaa221142690cd3e6d6) — Release Vapor Music 2.0.1 with an exact npm mirror (#8) ([PR #8](https://github.com/vaportown/vapor-music/pull/8))
- `2026-12-05T23:52:30-04:00` **vapor-browser** [`a36f9d4`](https://github.com/vaportown/vapor-browser/commit/a36f9d4268dd3d1e2432636cc8a6b80013c5e9fd) — Teach and replay scoped tab workflows with native review (0.5.0) (#34) ([PR #34](https://github.com/vaportown/vapor-browser/pull/34))
- `2026-12-05T23:57:33-04:00` **vapor-music** [`aad6982`](https://github.com/vaportown/vapor-music/commit/aad69822da722410d6bcc95451b753092eddab84) — Vary the way drums enter and scenes turn (#9) ([PR #9](https://github.com/vaportown/vapor-music/pull/9))
- `2026-12-06T00:08:54-04:00` **vaportown** [`8519b57`](https://github.com/vaportown/vaportown/commit/8519b5750f2a7df5e6a781da68a8afff677e8cb2) — Follow the live score and reroll Vapor Music by style (#96) ([PR #96](https://github.com/vaportown/vaportown/pull/96))
- `2026-12-06T00:24:17-04:00` **vapor-browser** [`bd023ed`](https://github.com/vaportown/vapor-browser/commit/bd023edab83dfcef8315b4c2af393b3668cb7a0b) — Add the standalone Vapor Browser window (#35) ([PR #35](https://github.com/vaportown/vapor-browser/pull/35))
- `2026-12-06T00:34:29-04:00` **vaportown** [`417c34c`](https://github.com/vaportown/vaportown/commit/417c34c8efacc7e935b6e98e59cae9801e5b5e99) — Polish the coastal iPhone and demonstrate browser handoff and workflow recording (#100) ([PR #100](https://github.com/vaportown/vaportown/pull/100))
- `2026-12-06T00:52:12-04:00` **vapor-music** [`fc4cf24`](https://github.com/vaportown/vapor-music/commit/fc4cf2464685f2141d3f1ce4e653fc6d5a239186) — Add source-aware score inspection and completion (#10) ([PR #10](https://github.com/vaportown/vapor-music/pull/10))
- `2026-12-06T01:13:19-04:00` **vaportown** [`6c1e0a5`](https://github.com/vaportown/vaportown/commit/6c1e0a5a0639507dd49845eae536dc6b63ad13a0) — Make Vapor score editing and searchable controls work across desktop and touch (#103) ([PR #103](https://github.com/vaportown/vaportown/pull/103))
- `2026-12-06T01:16:25-04:00` **vapor-music** [`b600e80`](https://github.com/vaportown/vapor-music/commit/b600e806fa1ddf92ae878769cd01d310e43c57a7) — Mix two tracks and accept session-targeted DJ submissions (#11) ([PR #11](https://github.com/vaportown/vapor-music/pull/11))
- `2026-12-06T01:35:33-04:00` **vaportown** [`70bd8c4`](https://github.com/vaportown/vaportown/commit/70bd8c434e9583ba04f481e50a572789c71ebb31) — Mix agent-submitted scores on the active music transport (#104) ([PR #104](https://github.com/vaportown/vaportown/pull/104))
- `2026-12-06T01:46:21-04:00` **vapor-browser** [`932767f`](https://github.com/vaportown/vapor-browser/commit/932767f31b4970e603522ec0e2bb5ccb0f897f1f) — Add a session timeline, reconnectable handoffs and cookie settings (#36) ([PR #36](https://github.com/vaportown/vapor-browser/pull/36))
- `2026-12-06T02:15:55-04:00` **vapor-browser** [`ffc063f`](https://github.com/vaportown/vapor-browser/commit/ffc063fd45c83addaa526cedc814bff88c58d1e2) — Compile session history transactions with the shipping Swift toolchain (#37) ([PR #37](https://github.com/vaportown/vapor-browser/pull/37))
- `2026-12-06T03:24:46-04:00` **vapor-browser** [`af632c3`](https://github.com/vaportown/vapor-browser/commit/af632c3f36b34b95c334c6fd77027cbf1c69cb28) — Open the macOS file picker for website uploads (#39) ([PR #39](https://github.com/vaportown/vapor-browser/pull/39))
- `2026-12-06T21:44:23-04:00` **vapor-music** [`c1d2f5c`](https://github.com/vaportown/vapor-music/commit/c1d2f5c78a17f7aa1730282d844bd1dd11483568) — Harden dual-deck DJ transitions, mobile Web Audio unlock, and synth budgets (v2.3.0) (#16) ([PR #16](https://github.com/vaportown/vapor-music/pull/16))
- `2026-12-06T22:15:53-04:00` **vaportown** [`2dbf93b`](https://github.com/vaportown/vaportown/commit/2dbf93bb08b63e47e8d692911d5f9be800bb0fcb) — Make ahead-of-time DJ crossfade default and fix mobile iOS playback takeover (#124) ([PR #124](https://github.com/vaportown/vaportown/pull/124))

## 17. Build the city and the sea

**Strategy:** The homepage had to show the product working, so its mockups moved to real app artwork inside a rendered city, while water work went to a separate lab.

_Window: 2026-12-05T23:51:58-04:00 → 2026-12-07T21:41:32-04:00 · 14 commits across vaportown_

The hero joined a coastal workstation, then grew into a 3D city with an evolution narrative, City Orbit, a combined HUD and WebGL that recovers itself. Demos switched to native iPhone and Mac artwork, multi-tab rendering was coordinated, and screenshots came from verified app journeys. An unlisted lab hosts icons and a ripple workbench, rebuilt on a GPU FFT with sky, clouds, rain and bioluminescence.

### Key Inflection Points

- **3D city** ([vaportown#107](https://github.com/vaportown/vaportown/pull/107)): Adds the singularity evolution narrative and a 3D solarpunk city.
- **Coordinated rendering** ([vaportown#118](https://github.com/vaportown/vaportown/pull/118)): Speeds up the 2D and 3D mockups and renders only in the active tab.
- **City Orbit** ([vaportown#126](https://github.com/vaportown/vaportown/pull/126)): Rebuilds the city with a 360-degree orbit, one HUD and WebGL that recovers from context loss.
- **GPU ocean** ([vaportown#137](https://github.com/vaportown/vaportown/pull/137)): Rebuilds the ripple lab on a three-cascade GPU Stockham FFT with HDR post-processing.
- **Physical sky** ([vaportown#142](https://github.com/vaportown/vaportown/pull/142)): Adds precomputed sky tables, volumetric clouds, bathymetry and a bioluminescent bay to the ocean lab.

### Commits

- `2026-12-05T23:51:58-04:00` **vaportown** [`c303287`](https://github.com/vaportown/vaportown/commit/c3032876c715dcbd10cb653061852e69e1f5660f) — Connect the Vapor Town hero and coastal workstation (#95) ([PR #95](https://github.com/vaportown/vaportown/pull/95))
- `2026-12-06T01:42:31-04:00` **vaportown** [`cd738f5`](https://github.com/vaportown/vaportown/commit/cd738f51f5987662742f33121b61d277f6492bc2) — Refresh hosted native screenshots from the verified app and iPhone journeys (#106) ([PR #106](https://github.com/vaportown/vaportown/pull/106))
- `2026-12-06T01:59:19-04:00` **vaportown** [`6483557`](https://github.com/vaportown/vaportown/commit/648355761adba8635d629f3e7633a006c32f358a) — Add Vapor Town singularity evolution narrative and 3D solarpunk megacity (#107) ([PR #107](https://github.com/vaportown/vaportown/pull/107))
- `2026-12-06T02:48:08-04:00` **vaportown** [`1f5f626`](https://github.com/vaportown/vaportown/commit/1f5f626fb540bd1575fc536fd68e4ade07230bb1) — Polish singularity MacBook Rex 4-pane UI, menu bar quota bars, HUD wrapping, and glass placement (#112) ([PR #112](https://github.com/vaportown/vaportown/pull/112))
- `2026-12-06T03:19:45-04:00` **vaportown** [`eb6fbc4`](https://github.com/vaportown/vaportown/commit/eb6fbc48abb413802ce26aaeca1b7cba64fe4633) — Expand Vapor Town singularity into 12-era 48-beat Atlantis, disasters, and alien epic (#116) ([PR #116](https://github.com/vaportown/vaportown/pull/116))
- `2026-12-06T04:02:54-04:00` **vaportown** [`6684660`](https://github.com/vaportown/vaportown/commit/6684660a1304e551cfa2d4237e8d0993e00cb969) — Optimize 2D/3D mockup performance and coordinate multi-tab active rendering (#118) ([PR #118](https://github.com/vaportown/vaportown/pull/118))
- `2026-12-06T09:50:12-04:00` **vaportown** [`5f2e16e`](https://github.com/vaportown/vaportown/commit/5f2e16e507bc71aa82703b3be427b8ba77006008) — Add iOS Authenticator app switcher and smooth 60fps mockup transitions (#120) ([PR #120](https://github.com/vaportown/vaportown/pull/120))
- `2026-12-06T21:58:13-04:00` **vaportown** [`22f3a80`](https://github.com/vaportown/vaportown/commit/22f3a80f94b2d3ba3c9e8f66e4b415fa37709feb) — Match the workstation demos to native iPhone and Mac artwork (#122) ([PR #122](https://github.com/vaportown/vaportown/pull/122))
- `2026-12-06T22:43:21-04:00` **vaportown** [`cac800d`](https://github.com/vaportown/vaportown/commit/cac800d512b905d0496d66d60323d45259fbd4ea) — Rebuild Vapor Town as a biomimetic metropolis with 360° City Orbit, consolidated HUD, and self-healing WebGL (#126) ([PR #126](https://github.com/vaportown/vaportown/pull/126))
- `2026-12-07T11:34:37-04:00` **vaportown** [`1ecedc4`](https://github.com/vaportown/vaportown/commit/1ecedc49a82a677a7ab5d02cd3676069a4537efe) — Fix app-only Studio icons, add unlisted /lab index, /lab/icons, and /lab/ripple water optics workbench (#134) ([PR #134](https://github.com/vaportown/vaportown/pull/134))
- `2026-12-07T13:16:57-04:00` **vaportown** [`e05c59b`](https://github.com/vaportown/vaportown/commit/e05c59bf8b87b23815da8c7411f6871a00e0ec36) — Rebuild /lab/ripple as 3-cascade GPU Stockham FFT Studio Chrome & HDR post-processing engine (#137) ([PR #137](https://github.com/vaportown/vaportown/pull/137))
- `2026-12-07T18:01:36-04:00` **vaportown** [`6a0d293`](https://github.com/vaportown/vaportown/commit/6a0d293c4e23e3f6653365656d9a63e97830124a) — Focus /lab/ripple on Leonida hyperreal ocean: Hillaire 2020 sky LUTs, 3D Nubis volumetric clouds, 2D bathymetry texture, and bioluminescent bay (#142) ([PR #142](https://github.com/vaportown/vaportown/pull/142))
- `2026-12-07T20:36:40-04:00` **vaportown** [`a6bca91`](https://github.com/vaportown/vaportown/commit/a6bca918a75ea8460e52cbdf504f7ee3cf043d6e) — feat(lab): add Earth astronomy, organic wind clouds, rain, vapor fog, cresting waves, and 3-column cockpit to /lab/ripple (#146) ([PR #146](https://github.com/vaportown/vaportown/pull/146))
- `2026-12-07T21:41:32-04:00` **vaportown** [`ced8e22`](https://github.com/vaportown/vaportown/commit/ced8e228b9328df88c73af17fbd679362541ca4f) — fix(lab): eliminate cloud raymarch ripples, overhaul bioluminescence glow, downpour & human-scale wave speed (#150) ([PR #150](https://github.com/vaportown/vaportown/pull/150))

## 18. Sign what the workspace runs

**Strategy:** Synced plugins, lenses and pages would run on every paired device, so each one needed a signature and consent on that device before it ran.

_Window: 2026-12-06T00:14:47-04:00 → 2026-12-06T04:22:50-04:00 · 10 commits across vaportown, vapor_

The registry began publishing signed plugin artifacts with detached Minisign proofs, and Cloud Relay forwarded approvals scoped to one host. Vapor installs signed workspace packages, syncs editable TypeScript lenses and opens signed workspace pages only after per-device consent, confines opted-in native helpers, and writes pool snapshots with owner-only permissions. Shared presentation contracts let terminal and native surfaces render the same approved panels.

### Key Inflection Points

- **Signed plugin artifacts** ([vaportown#98](https://github.com/vaportown/vaportown/pull/98)): Publishes signed plugin artifacts and forwards approvals scoped to one host.
- **Minisign proofs** ([vaportown#105](https://github.com/vaportown/vaportown/pull/105)): Serves verified detached Minisign proofs from the public registry.
- **Per-device consent** ([vapor#51](https://github.com/vaportown/vapor/pull/51)): Installs signed workspace packages only after consent on each device.
- **Confined helpers** ([vapor#54](https://github.com/vaportown/vapor/pull/54)): Confines desktop native helpers that a person opts into.
- **Shared presentation contracts** ([vapor#55](https://github.com/vaportown/vapor/pull/55)): Shares presentation contracts between native and terminal surfaces and renders approved extension panels.

### Commits

- `2026-12-06T00:14:47-04:00` **vaportown** [`ca3fd92`](https://github.com/vaportown/vaportown/commit/ca3fd924e0b7d3d86a4b07b24fc3c00816dd0241) — Publish signed plugin artifacts and forward host-scoped approvals (#98) ([PR #98](https://github.com/vaportown/vaportown/pull/98))
- `2026-12-06T01:06:47-04:00` **vaportown** [`c20bc53`](https://github.com/vaportown/vaportown/commit/c20bc531fc0b1684215a0528b93800cc248d1104) — Serve host-scoped workspace page discovery and views (#102) ([PR #102](https://github.com/vaportown/vaportown/pull/102))
- `2026-12-06T01:07:48-04:00` **vapor** [`b32b15c`](https://github.com/vaportown/vapor/commit/b32b15c65d3f0f14f29133a2e5184af0586abba0) — Sync editable TypeScript lenses with per-device approval (#52) ([PR #52](https://github.com/vaportown/vapor/pull/52))
- `2026-12-06T01:23:17-04:00` **vapor** [`5b03864`](https://github.com/vaportown/vapor/commit/5b0386484890a737334274e5756039eda51ee439) — Confine opted-in desktop native helpers (#54) ([PR #54](https://github.com/vaportown/vapor/pull/54))
- `2026-12-06T01:24:52-04:00` **vapor** [`8167b1e`](https://github.com/vaportown/vapor/commit/8167b1ee1e6f97f760bafdae4f7b4d0bc5cc753d) — Install signed workspace packages with per-device consent (#51) ([PR #51](https://github.com/vaportown/vapor/pull/51))
- `2026-12-06T01:35:53-04:00` **vapor** [`15a1dd3`](https://github.com/vaportown/vapor/commit/15a1dd3da65593c08e9dd4d5c7f4e4bcd46a675e) — Share native and terminal presentation contracts and render approved extension panels (#55) ([PR #55](https://github.com/vaportown/vapor/pull/55))
- `2026-12-06T01:36:27-04:00` **vapor** [`ac5648a`](https://github.com/vaportown/vapor/commit/ac5648af2feacbdfde1170caaf99b5f5ee8c2e82) — Apply device-scoped model naming and signed session art (#57) ([PR #57](https://github.com/vaportown/vapor/pull/57))
- `2026-12-06T01:43:29-04:00` **vaportown** [`fbd7042`](https://github.com/vaportown/vaportown/commit/fbd7042851b2c4f613cdf5f7446932b18344ccd3) — Serve verified detached Minisign proofs from the public registry (#105) ([PR #105](https://github.com/vaportown/vaportown/pull/105))
- `2026-12-06T03:04:47-04:00` **vapor** [`dbb96e8`](https://github.com/vaportown/vapor/commit/dbb96e8974a533fac6340d0305d32bfa475dc4e8) — Open signed workspace pages and navigate terminal views with the mouse (#59) ([PR #59](https://github.com/vaportown/vapor/pull/59))
- `2026-12-06T04:22:50-04:00` **vapor** [`93e3d4a`](https://github.com/vaportown/vapor/commit/93e3d4ac47cacffbca01b638cfa2f2fa6f01ab0d) — Write daemon pool snapshots with owner-only permissions (#71) ([PR #71](https://github.com/vaportown/vapor/pull/71))

## 19. Measure fuel with Vapor Trail

**Strategy:** Quota advice and reset decisions rested on guesses, so token use needed a local ledger and resets needed checks against the real provider state.

_Window: 2026-12-06T02:05:35-04:00 → 2026-12-06T03:42:09-04:00 · 11 commits across vapor-trail, vaportown, vapor-mac, vapor_

Vapor Trail started as a standalone repository with a local ledger, transcripts, quota forecasts and measured task estimates. Vapor bundles it to show quota runway in the pool, Vapor.app shows its estimates in account settings, and the buildlog now publishes worker fuel from the installed index. Claude resets moved sign-in into Vapor Browser, with stricter challenge detection and coordination across hosts.

### Key Inflection Points

- **Standalone Trail** ([vapor-trail#1](https://github.com/vaportown/vapor-trail/pull/1)): Ships Trail accounting, transcripts and quota forecasts built from verified payer observations with explicit coverage.
- **Quota runway in the pool** ([vapor#62](https://github.com/vaportown/vapor/pull/62)): Bundles Vapor Trail with Vapor and shows measured quota runway.
- **Buildlog fuel** ([vaportown#114](https://github.com/vaportown/vaportown/pull/114)): Publishes scoped worker fuel on the buildlog from the installed Trail index.
- **Verified resets** ([vapor#64](https://github.com/vaportown/vapor/pull/64)): Verifies Codex and Claude resets and drives Claude resets through Vapor Browser.
- **Multi-host resets** ([vapor-mac#45](https://github.com/vaportown/vapor-mac/pull/45)): Closes login tabs, tracks connected Claude profiles and coordinates resets across hosts.

### Commits

- `2026-12-06T02:05:35-04:00` **vapor-trail** [`9539a3e`](https://github.com/vaportown/vapor-trail/commit/9539a3e66da8e5075ccd12e0aabf71d2acc18aa6) — Initial commit
- `2026-12-06T02:30:11-04:00` **vapor-trail** [`406d9f5`](https://github.com/vaportown/vapor-trail/commit/406d9f58fe537c5d61d63eccd12bd5853bfc805e) — Ship standalone Trail accounting, transcripts, and quota forecasts (#1) ([PR #1](https://github.com/vaportown/vapor-trail/pull/1))
- `2026-12-06T02:44:16-04:00` **vapor-trail** [`4eb53c1`](https://github.com/vaportown/vapor-trail/commit/4eb53c1da1f696e405c16e5e9e6a95518ac91686) — Add measured task estimates and dated plan confirmation (#2) ([PR #2](https://github.com/vaportown/vapor-trail/pull/2))
- `2026-12-06T02:48:39-04:00` **vaportown** [`f1c5c88`](https://github.com/vaportown/vaportown/commit/f1c5c887cb460aab7e9ff981ce93ba06bb2c1b0d) — Measure buildlog fuel and tool timing with Vapor Trail (#110) ([PR #110](https://github.com/vaportown/vaportown/pull/110))
- `2026-12-06T02:56:20-04:00` **vaportown** [`166f9be`](https://github.com/vaportown/vaportown/commit/166f9be20b48905d5ef8340f3cf8d45c82ef4970) — buildlog: publish scoped worker fuel from the installed Trail index (#114) ([PR #114](https://github.com/vaportown/vaportown/pull/114))
- `2026-12-06T03:02:12-04:00` **vapor-mac** [`0604481`](https://github.com/vaportown/vapor-mac/commit/06044811583c34f4236381824b2bf1b53dbf7810) — fix: drive Claude reset sign-in via Vapor Browser and keep usage meters visible (0.10.2) (#44) ([PR #44](https://github.com/vaportown/vapor-mac/pull/44))
- `2026-12-06T03:10:14-04:00` **vapor** [`063d57c`](https://github.com/vaportown/vapor/commit/063d57c84058b96034c68feaf9704200a671b1a6) — fix: verify Codex and Claude resets accurately and drive Claude resets via vapor-browser (#64) ([PR #64](https://github.com/vaportown/vapor/pull/64))
- `2026-12-06T03:21:52-04:00` **vapor-mac** [`87d8d70`](https://github.com/vaportown/vapor-mac/commit/87d8d70ef0205392eed766178443983551baf766) — Show Trail quota estimates in account settings (#43) ([PR #43](https://github.com/vaportown/vapor-mac/pull/43))
- `2026-12-06T03:38:55-04:00` **vapor** [`5cfb573`](https://github.com/vaportown/vapor/commit/5cfb573a09e3b7ed791a3022c47115370decb477) — Bundle Vapor Trail and show measured quota runway in the pool (#62) ([PR #62](https://github.com/vaportown/vapor/pull/62))
- `2026-12-06T03:40:35-04:00` **vapor** [`8165e4b`](https://github.com/vaportown/vapor/commit/8165e4b254ae83d58f2a4a4ef471c35bfb4f3bc9) — fix: harden Claude reset challenge detection, cache invalidation, and account removal lifecycle (#67) ([PR #67](https://github.com/vaportown/vapor/pull/67))
- `2026-12-06T03:42:09-04:00` **vapor-mac** [`8c90380`](https://github.com/vaportown/vapor-mac/commit/8c90380a448474ffd7d0cceec7d68e56e80ef788) — fix: close login tabs, track connected Claude profiles, and coordinate multi-host resets (0.10.4) (#45) ([PR #45](https://github.com/vaportown/vapor-mac/pull/45))

## 20. Give projects long-lived Missions

**Strategy:** One-off dispatch lost context between tasks, so each project needed a Mission that keeps working, spends a fuel budget and stops to ask in Forum.

_Window: 2026-12-06T10:03:33-04:00 → 2026-12-07T21:57:43-04:00 · 25 commits across vapor-forum, vapor-trail, vapor, vaportown, vapor-mac_

Vapor gave projects host-owned Missions with fuel accounting, Forum wakes and model routing, and Vapor Trail priced Mission session families. A paused Mission resumes with the Forum answer and shows when it waits for fuel. Cloud Relay forwards the Mission CLI, the Linux archive is qualified on Ubuntu LTS, and Vapor.app 0.12.0 brought Missions to Mac and iPhone, with guides on the site.

### Key Inflection Points

- **Host-owned Missions** ([vapor#76](https://github.com/vaportown/vapor/pull/76)): Gives projects long-lived Missions with fuel, Forum wakes and model routing.
- **Priced Mission families** ([vapor-trail#4](https://github.com/vaportown/vapor-trail/pull/4)): Prices verified Mission session families and their workers in Vapor Trail.
- **Missions over Cloud Relay** ([vaportown#129](https://github.com/vaportown/vaportown/pull/129)): Forwards the released Mission CLI through Cloud Relay.
- **Resume from Forum** ([vapor-forum#9](https://github.com/vaportown/vapor-forum/pull/9)): Lets a person answer in Forum and resume the Mission with that answer.
- **Vapor.app 0.12.0** ([vapor-mac#63](https://github.com/vaportown/vapor-mac/pull/63)): Releases Missions, fuel and project routing on Mac and iPhone.

### Commits

- `2026-12-06T10:03:33-04:00` **vapor-forum** [`13e592e`](https://github.com/vaportown/vapor-forum/commit/13e592e13b1f8aef466ac6c8e3af86f003429976) — Explain the built-in Forum and design Mission handoffs (#7) ([PR #7](https://github.com/vaportown/vapor-forum/pull/7))
- `2026-12-06T10:10:40-04:00` **vapor-trail** [`60def46`](https://github.com/vaportown/vapor-trail/commit/60def4606d3002c9882f8c07b8e8647c36e37d23) — Price verified Mission session families and their workers (#4) ([PR #4](https://github.com/vaportown/vapor-trail/pull/4))
- `2026-12-06T10:38:05-04:00` **vapor-trail** [`b871609`](https://github.com/vaportown/vapor-trail/commit/b871609673ab224093d8f9672a3542a5c006c0c8) — Report exact model price coverage with quota forecasts (#5) ([PR #5](https://github.com/vaportown/vapor-trail/pull/5))
- `2026-12-06T10:43:20-04:00` **vapor-forum** [`c5a7502`](https://github.com/vaportown/vapor-forum/commit/c5a7502930ac58976006f2950f107cf8157dd0cf) — Distinguish the tagged native Forum views from signed downloads (#8) ([PR #8](https://github.com/vaportown/vapor-forum/pull/8))
- `2026-12-06T23:10:19-04:00` **vapor** [`b66e00d`](https://github.com/vaportown/vapor/commit/b66e00d345846974a5b6bb2ac39aeb9076b26bce) — Give projects long-lived Missions with fuel, Forum, and model routing (#76) ([PR #76](https://github.com/vaportown/vapor/pull/76))
- `2026-12-07T03:19:43-04:00` **vaportown** [`6408682`](https://github.com/vaportown/vaportown/commit/6408682030be2dd0758e744e90e12b12eb0bcd02) — Publish the released CLI Mission walkthrough and guide (#127) ([PR #127](https://github.com/vaportown/vaportown/pull/127))
- `2026-12-07T03:30:20-04:00` **vapor-forum** [`12c792c`](https://github.com/vaportown/vapor-forum/commit/12c792cf24859840872989ceb1c05bb536d281a2) — Link Forum readers to released Mission passes and replies (#10) ([PR #10](https://github.com/vaportown/vapor-forum/pull/10))
- `2026-12-07T03:44:34-04:00` **vapor** [`930e364`](https://github.com/vaportown/vapor/commit/930e364b242c4aa1a2d80200815e81ff83ff7af1) — Isolate native account tests and publish Mission release evidence (#78) ([PR #78](https://github.com/vaportown/vapor/pull/78))
- `2026-12-07T04:11:27-04:00` **vaportown** [`923e710`](https://github.com/vaportown/vaportown/commit/923e710ca3d59c6a61c940dce4b8b39c48f72048) — Explain the released Forum and show both ways to fund a Mission pass (#128) ([PR #128](https://github.com/vaportown/vaportown/pull/128))
- `2026-12-07T04:32:05-04:00` **vaportown** [`950861d`](https://github.com/vaportown/vaportown/commit/950861db0523196ca1c4e01ff1b8249019c14bac) — Forward the released Mission CLI through Cloud Relay (#129) ([PR #129](https://github.com/vaportown/vaportown/pull/129))
- `2026-12-07T04:37:26-04:00` **vapor** [`8060360`](https://github.com/vaportown/vapor/commit/8060360adb3bd749d81ba1f6cef5124e6fc2eaf9) — Return complete fuel pool weights through Cloud Relay (#80) ([PR #80](https://github.com/vaportown/vapor/pull/80))
- `2026-12-07T05:19:28-04:00` **vapor** [`4362467`](https://github.com/vaportown/vapor/commit/43624672a2957ed034fc0173132b7e4c8b558e62) — Build and qualify the GNU archive on Ubuntu LTS (#81) ([PR #81](https://github.com/vaportown/vapor/pull/81))
- `2026-12-07T05:43:15-04:00` **vaportown** [`1f4fcbb`](https://github.com/vaportown/vaportown/commit/1f4fcbbecf3531faec7fdedf8d553c58c8f72a7d) — Verify paired Missions against released hosts and update the install guide (#130) ([PR #130](https://github.com/vaportown/vaportown/pull/130))
- `2026-12-07T06:27:06-04:00` **vapor** [`cefbba9`](https://github.com/vaportown/vapor/commit/cefbba917c83bed6cdea0108306fda1f43467552) — Verify Mission overruns and ordinary dispatch routing in the released workflow (#82) ([PR #82](https://github.com/vaportown/vapor/pull/82))
- `2026-12-07T09:45:06-04:00` **vapor** [`4bee7e3`](https://github.com/vaportown/vapor/commit/4bee7e3c9719e9aaf3faaa8657bec971f63b2abd) — Show when an answered or scheduled Mission is waiting for fuel (#84) ([PR #84](https://github.com/vaportown/vapor/pull/84))
- `2026-12-07T10:21:46-04:00` **vaportown** [`92362ee`](https://github.com/vaportown/vaportown/commit/92362eecb09b2948f902fd5b69e2960f3e88097e) — Guide new Missions to the host that reports pending answers (#131) ([PR #131](https://github.com/vaportown/vaportown/pull/131))
- `2026-12-07T11:03:23-04:00` **vaportown** [`71e2117`](https://github.com/vaportown/vaportown/commit/71e21175cd2393e3d7fb0bd03df55383977efb03) — Focus the Mission when a link opens its walkthrough (#132) ([PR #132](https://github.com/vaportown/vaportown/pull/132))
- `2026-12-07T14:02:40-04:00` **vaportown** [`5122938`](https://github.com/vaportown/vaportown/commit/51229388519ec6686d57afc4569bde0aaf2677cf) — Describe the shipped Forum and iPhone workflows in the public guides (#139) ([PR #139](https://github.com/vaportown/vaportown/pull/139))
- `2026-12-07T15:41:47-04:00` **vaportown** [`95c7c17`](https://github.com/vaportown/vaportown/commit/95c7c178943764d63e607184921306e32480fa25) — Show macOS and Linux Mission host setup and stable upgrades (#140) ([PR #140](https://github.com/vaportown/vaportown/pull/140))
- `2026-12-07T18:26:52-04:00` **vapor-mac** [`a540b67`](https://github.com/vaportown/vapor-mac/commit/a540b67f4934581652bb606d4f574986f27e2371) — Add Missions, fuel and project routing to Mac and iPhone (#49) ([PR #49](https://github.com/vaportown/vapor-mac/pull/49))
- `2026-12-07T18:30:18-04:00` **vapor-mac** [`ba7e86a`](https://github.com/vaportown/vapor-mac/commit/ba7e86a4f7056d33e9ce8501adc5f4f2deb671df) — Release Vapor 0.12.0 with Missions (#63) ([PR #63](https://github.com/vaportown/vapor-mac/pull/63))
- `2026-12-07T19:04:28-04:00` **vaportown** [`2b0f4a4`](https://github.com/vaportown/vaportown/commit/2b0f4a48092793ce7a06c00597eda9f2435aa562) — Bring Missions, fuel, and Forum to the Vapor product guide (#121) ([PR #121](https://github.com/vaportown/vaportown/pull/121))
- `2026-12-07T19:04:29-04:00` **vapor-forum** [`0a63000`](https://github.com/vaportown/vapor-forum/commit/0a63000a40030852fdb6f37c3c3ae1621878fcf4) — Ask in Forum and resume a Mission with the answer (#9) ([PR #9](https://github.com/vaportown/vapor-forum/pull/9))
- `2026-12-07T19:04:39-04:00` **vapor** [`b64a323`](https://github.com/vaportown/vapor/commit/b64a32369ca44646b95ea535253d7e87f3a8c88b) — Document Mission routing, native clients, and release checks (#83) ([PR #83](https://github.com/vaportown/vapor/pull/83))
- `2026-12-07T21:57:43-04:00` **vaportown** [`c372865`](https://github.com/vaportown/vaportown/commit/c372865e35a73720c92a4347aa0a378aa958e138) — Point Mission setup to the current stable Mac download (#151) ([PR #151](https://github.com/vaportown/vaportown/pull/151))

## 21. Route only verified accounts

**Strategy:** Rotation sent keystrokes into the wrong prompts and trusted sign-ins it had not checked, so routing had to verify the account and the screen before acting.

_Window: 2026-12-06T10:21:33-04:00 → 2026-12-07T21:39:40-04:00 · 15 commits across vapor, vapor-mac_

Vapor began discovering local Codex work accounts, verifying imported sign-ins before routing, and following the active profile through launch; Vapor.app exposes this from Accounts. Later fixes claim banked Codex resets, recognize a new Codex prompt, give the rotation handoff its own Enter, never send keys into a paid-usage menu and repair Claude dispatch at quota limits, shipped in Vapor 0.7.7 and Vapor.app 0.12.2.

### Key Inflection Points

- **Local work accounts** ([vapor#74](https://github.com/vaportown/vapor/pull/74)): Discovers local Codex work accounts and routes through verified profiles.
- **Verified sign-ins** ([vapor#77](https://github.com/vaportown/vapor/pull/77)): Verifies imported sign-ins before routing local work to them.
- **No paid-usage keys** ([vapor#90](https://github.com/vaportown/vapor/pull/90)): Never sends automated keys into a paid-usage menu and keeps workflow consent across rotation.
- **Quota-limit dispatch** ([vapor#93](https://github.com/vaportown/vapor/pull/93)): Fixes Claude menu dispatch at quota limits and recovers blocked handoffs.
- **Vapor.app 0.12.2** ([vapor-mac#69](https://github.com/vaportown/vapor-mac/pull/69)): Releases the dispatch recovery to local Vapor hosts.

### Commits

- `2026-12-06T10:21:33-04:00` **vapor** [`b0e5655`](https://github.com/vaportown/vapor/commit/b0e565573244e892d332da223739be69fc466831) — Discover local Codex work accounts and route through verified profiles (#74) ([PR #74](https://github.com/vaportown/vapor/pull/74))
- `2026-12-06T10:40:39-04:00` **vapor** [`364f723`](https://github.com/vaportown/vapor/commit/364f723d1c24e515603bedf8297a329f634d7d7b) — Follow the active profile authority through Codex launch (#75) ([PR #75](https://github.com/vaportown/vapor/pull/75))
- `2026-12-06T21:36:24-04:00` **vapor-mac** [`2398413`](https://github.com/vaportown/vapor-mac/commit/2398413540a655dece6a5ade3683ecfff05dd474) — Find local accounts and verify Codex work profiles from Accounts (#48) ([PR #48](https://github.com/vaportown/vapor-mac/pull/48))
- `2026-12-06T22:47:15-04:00` **vapor** [`ae71a31`](https://github.com/vaportown/vapor/commit/ae71a310ae5633bbe77dc44e7e951e587eb925bc) — Verify imported sign-ins before routing local work (#77) ([PR #77](https://github.com/vaportown/vapor/pull/77))
- `2026-12-07T04:01:20-04:00` **vapor** [`36f6f39`](https://github.com/vaportown/vapor/commit/36f6f39fdcf316f2061265ff23df8b5d2095f94b) — Refresh the verified Antigravity login before display expiry (#79) ([PR #79](https://github.com/vaportown/vapor/pull/79))
- `2026-12-07T10:38:33-04:00` **vapor-mac** [`128c8d8`](https://github.com/vaportown/vapor-mac/commit/128c8d8ef23203b22a4308cf390529a7105c575c) — Install the signed-in account discovery update from Accounts (#50) ([PR #50](https://github.com/vaportown/vapor-mac/pull/50))
- `2026-12-07T12:17:03-04:00` **vapor** [`97d8351`](https://github.com/vaportown/vapor/commit/97d8351be62a2b1be62ed57e5c627e7b86044103) — fix(vapord): claim banked Codex resets from the usage probe and keep the native login shown (#85) ([PR #85](https://github.com/vaportown/vapor/pull/85))
- `2026-12-07T14:35:08-04:00` **vapor** [`03bed64`](https://github.com/vaportown/vapor/commit/03bed64f2013e022219fa6d3cb556894d32585e5) — chore: release 0.7.5 (#86) ([PR #86](https://github.com/vaportown/vapor/pull/86))
- `2026-12-07T17:47:35-04:00` **vapor** [`8ec64e9`](https://github.com/vaportown/vapor/commit/8ec64e979ef1dce7b780b723a0ba355b4c83be12) — Recognize the Codex 0.174 launch-folder prompt (#88) ([PR #88](https://github.com/vaportown/vapor/pull/88))
- `2026-12-07T19:42:31-04:00` **vapor** [`a3071e6`](https://github.com/vaportown/vapor/commit/a3071e66cca0e6c25c4da96d95faabaf921915b3) — fix(swap): send the rotation handoff with an Enter of its own (#89) ([PR #89](https://github.com/vaportown/vapor/pull/89))
- `2026-12-07T20:09:58-04:00` **vapor** [`9488dd5`](https://github.com/vaportown/vapor/commit/9488dd5cd2850cf1ebba894bfccda61907c51f67) — fix: never send automated keys into a paid-usage menu; keep workflow consent on rotation (#90) ([PR #90](https://github.com/vaportown/vapor/pull/90))
- `2026-12-07T21:21:38-04:00` **vapor** [`414c137`](https://github.com/vaportown/vapor/commit/414c137a82576769038955042b7cd4144720c98e) — Fix Claude menu dispatch at quota limits and recover blocked handoffs (#93) ([PR #93](https://github.com/vaportown/vapor/pull/93))
- `2026-12-07T21:25:12-04:00` **vapor** [`2976ead`](https://github.com/vaportown/vapor/commit/2976eadb805242018aa11d8a3dd5a97779d3ea07) — chore: release 0.7.7 (#94) ([PR #94](https://github.com/vaportown/vapor/pull/94))
- `2026-12-07T21:37:08-04:00` **vapor-mac** [`8df40a6`](https://github.com/vaportown/vapor-mac/commit/8df40a69970aee2a596100bac60cb9bfe20e307a) — Offer the dispatch recovery update to local Vapor hosts (#66) ([PR #66](https://github.com/vaportown/vapor-mac/pull/66))
- `2026-12-07T21:39:40-04:00` **vapor-mac** [`df04f34`](https://github.com/vaportown/vapor-mac/commit/df04f34c57c58d7eeb618dc67c8917dd3985f893) — Release Vapor for Mac 0.12.2 with dispatch recovery (#69) ([PR #69](https://github.com/vaportown/vapor-mac/pull/69))

## 22. Make Vapor easy to find

**Strategy:** Search engines, answer engines and agent registries could not find Vapor, so the site and tools needed pages, metadata and registrations they read.

_Window: 2026-12-06T21:59:20-04:00 → 2026-12-07T21:42:39-04:00 · 15 commits across vaportown, vapor-trail, vapor-browser_

The site added interactive calculators, comparison pages, workflow guides and a token auditor in four waves, plus SEO metadata and a www redirect. IndexNow submission runs after each deploy, with scripts for search registration. Vapor Browser added an OIDC publisher for its MCP bundle on the official registry. Vapor Trail 0.2.0 replaced the Python zipapp with one Rust binary that keeps the same flags, output and database.

### Key Inflection Points

- **Calculators and comparisons** ([vaportown#133](https://github.com/vaportown/vaportown/pull/133)): Adds interactive tools, comparison pages, workflow guides and a www redirect.
- **IndexNow after deploy** ([vaportown#143](https://github.com/vaportown/vaportown/pull/143)): Adds an IndexNow key, a submission script and a post-deploy workflow.
- **MCP Registry** ([vapor-browser#45](https://github.com/vaportown/vapor-browser/pull/45)): Adds a deterministic MCP bundle and an OIDC publisher for the official MCP Registry.
- **Trail in Rust** ([vapor-trail#8](https://github.com/vaportown/vapor-trail/pull/8)): Ports Vapor Trail to a standalone Rust binary that keeps its flags, JSON output and SQLite schema.
- **Search registration** ([vaportown#145](https://github.com/vaportown/vaportown/pull/145)): Consolidates search registration, availability, listing and Search Console scripts.

### Commits

- `2026-12-06T21:59:20-04:00` **vaportown** [`b8bc14f`](https://github.com/vaportown/vaportown/commit/b8bc14f04cf93f498195e51e4193730b723dbd2b) — Rewrite Vapor Trail essay as a transcript market map and upgrade site SEO/AEO/GEO (#123) ([PR #123](https://github.com/vaportown/vaportown/pull/123))
- `2026-12-06T22:10:51-04:00` **vaportown** [`949b48c`](https://github.com/vaportown/vaportown/commit/949b48c29e73cdb47af98dad0a82ca53aeeebf90) — Replace regex head-tag stripping with explicit SEO slice markers for CodeQL (#125) ([PR #125](https://github.com/vaportown/vaportown/pull/125))
- `2026-12-07T11:29:20-04:00` **vaportown** [`11604f4`](https://github.com/vaportown/vaportown/commit/11604f4c6e33d55c73b4c0d3169885a169ff8c6f) — Add interactive /tools calculators, dedicated /compare/:slug pages, workflow guides, and www 301 redirect (#133) ([PR #133](https://github.com/vaportown/vaportown/pull/133))
- `2026-12-07T12:15:09-04:00` **vaportown** [`818eb72`](https://github.com/vaportown/vaportown/commit/818eb72b23db5d7e0ccbdd299d1a716922e3e64d) — Add AGENTS.md token auditor, Wave 2 comparisons and guides, and Music SEO metadata (#135) ([PR #135](https://github.com/vaportown/vaportown/pull/135))
- `2026-12-07T12:53:18-04:00` **vapor-trail** [`f150b69`](https://github.com/vaportown/vapor-trail/commit/f150b69cd3f7c28efd2489f0dc6a76eb5b178cb6) — Add project.urls and vapor.town market map and calculator links (#6) ([PR #6](https://github.com/vaportown/vapor-trail/pull/6))
- `2026-12-07T13:04:09-04:00` **vaportown** [`64a4581`](https://github.com/vaportown/vaportown/commit/64a45810598e7007c4028b50a7578adc4fe22855) — Add Wave 3 subscription pool planner, sandbox builder, routing.toml simulator, comparisons, and guides (#136) ([PR #136](https://github.com/vaportown/vaportown/pull/136))
- `2026-12-07T13:16:11-04:00` **vapor-trail** [`2975509`](https://github.com/vaportown/vapor-trail/commit/297550991169232bce21b1fbb0f237a54730397e) — Add portable vapor-trail SKILL.md and CITATION.cff metadata (#7) ([PR #7](https://github.com/vaportown/vapor-trail/pull/7))
- `2026-12-07T13:37:50-04:00` **vaportown** [`ac1cff0`](https://github.com/vaportown/vaportown/commit/ac1cff0addb7abfe7972791106b89874af1a7a9e) — Add Wave 4 workstation bootstrapper, compaction simulator, JSONL scrubber, comparisons, guides, and GitHub GEO files (#138) ([PR #138](https://github.com/vaportown/vaportown/pull/138))
- `2026-12-07T19:44:07-04:00` **vaportown** [`8906f95`](https://github.com/vaportown/vaportown/commit/8906f95649f0c26a1e847db0f077970289c5bbdd) — feat(seo): add IndexNow key, submission script, and post-deploy workflow (#143) ([PR #143](https://github.com/vaportown/vaportown/pull/143))
- `2026-12-07T19:58:11-04:00` **vapor-browser** [`6000c5d`](https://github.com/vaportown/vapor-browser/commit/6000c5d21354770368aeaeaf527ad3ea546255ba) — feat(mcp): add deterministic MCP bundle and Official MCP Registry OIDC publisher (#45) ([PR #45](https://github.com/vaportown/vapor-browser/pull/45))
- `2026-12-07T20:30:26-04:00` **vaportown** [`683fbe0`](https://github.com/vaportown/vaportown/commit/683fbe0ed5cd12ad1ea052f0a882d9899c4a6379) — feat(seo): consolidate search registration, availability, listing, and GSC lift scripts (#145) ([PR #145](https://github.com/vaportown/vaportown/pull/145))
- `2026-12-07T20:40:58-04:00` **vaportown** [`b360aed`](https://github.com/vaportown/vaportown/commit/b360aed9b2ac317553a46c65ae76052fbbee3b96) — fix(seo): omit service account identifier from clear-text CLI output (#147) ([PR #147](https://github.com/vaportown/vaportown/pull/147))
- `2026-12-07T21:17:41-04:00` **vaportown** [`f126cce`](https://github.com/vaportown/vaportown/commit/f126cce769cef64f364073170013e48d5983a277) — Quiet inline code, content-sized tables and a wider prose measure (#148) ([PR #148](https://github.com/vaportown/vaportown/pull/148))
- `2026-12-07T21:35:36-04:00` **vapor-trail** [`532d022`](https://github.com/vaportown/vapor-trail/commit/532d02230f11d27c16f318ef625ea614254396d4) — Port Vapor Trail to a standalone Rust binary (0.2.0) (#8) ([PR #8](https://github.com/vaportown/vapor-trail/pull/8))
- `2026-12-07T21:42:39-04:00` **vaportown** [`6e5dd1a`](https://github.com/vaportown/vaportown/commit/6e5dd1a342427b0ad4946c5ff7a2b06593a30800) — Describe Vapor Trail 0.2.0 as a single trail binary (#149) ([PR #149](https://github.com/vaportown/vaportown/pull/149))

## 23. Keep sessions within reach

**Strategy:** People lost track of sessions when a pane closed or the app hid itself, and slow checks held up each fix, so the Mac app and its CI both needed tightening.

_Window: 2026-12-07T08:52:01-04:00 → 2026-12-07T21:51:56-04:00 · 18 commits across vapor-mac, vapor, vaportown_

Vapor.app stays reachable from the menu bar after a hidden launch, switches to the session from Open in Rex, lists sessions whose Rex pane closed and can stop or close them, and lets people change its shortcut. Settings name on-device models by publisher. CI reports one Required check, merges without waiting for the two-hour Swift scan, and release builds restore compiled dependencies, across releases 0.11.4 to 0.12.3.

### Key Inflection Points

- **Menu bar reach** ([vapor-mac#52](https://github.com/vaportown/vapor-mac/pull/52)): Keeps Vapor.app reachable from the menu bar after a hidden launch.
- **Open in Rex** ([vapor-mac#53](https://github.com/vaportown/vapor-mac/pull/53)): Allows Apple events so Open in Rex switches to the session.
- **Closed sessions** ([vapor#91](https://github.com/vaportown/vapor/pull/91)): Keeps sessions whose Rex pane closed and lets Vapor.app close or stop them.
- **Faster merges** ([vapor-mac#59](https://github.com/vaportown/vapor-mac/pull/59)): Merges pull requests without waiting for the two-hour Swift scan.
- **Vapor.app 0.12.3** ([vapor-mac#70](https://github.com/vaportown/vapor-mac/pull/70)): Releases a changeable shortcut for opening Vapor.app.

### Commits

- `2026-12-07T08:52:01-04:00` **vapor-mac** [`646528e`](https://github.com/vaportown/vapor-mac/commit/646528ed4ec96e42be59037d1cf676b9ef81b337) — Trace the Mac and iPhone apps in bounded security scans (#51) ([PR #51](https://github.com/vaportown/vapor-mac/pull/51))
- `2026-12-07T12:51:07-04:00` **vapor-mac** [`29d59e7`](https://github.com/vaportown/vapor-mac/commit/29d59e748799b6d4ed872e7353ac6caf2652b215) — Keep Vapor reachable from the menu bar after a hidden launch (#52) ([PR #52](https://github.com/vaportown/vapor-mac/pull/52))
- `2026-12-07T14:24:28-04:00` **vapor-mac** [`8041919`](https://github.com/vaportown/vapor-mac/commit/8041919d57723e0e00eb80cf01dd09c6b0935543) — fix: let Open in Rex switch to the session by allowing Apple events (#53) ([PR #53](https://github.com/vaportown/vapor-mac/pull/53))
- `2026-12-07T16:55:08-04:00` **vapor-mac** [`5d9f97f`](https://github.com/vaportown/vapor-mac/commit/5d9f97fb7dfb92580c21968e543ef502e09d3828) — Release 0.11.5: Open in Rex switches to the session (#58) ([PR #58](https://github.com/vaportown/vapor-mac/pull/58))
- `2026-12-07T17:45:24-04:00` **vapor-mac** [`5469512`](https://github.com/vaportown/vapor-mac/commit/5469512bded0a9bcae6bbb097b556a594676e488) — Clearer accounts, calmer dictation key and no composer overlap (0.11.4) (#54) ([PR #54](https://github.com/vaportown/vapor-mac/pull/54))
- `2026-12-07T17:52:25-04:00` **vapor** [`af20a38`](https://github.com/vaportown/vapor/commit/af20a38040f688b621ea7ac6305fb7b1aa84ef20) — ci: report one Required check on every pull request (#87) ([PR #87](https://github.com/vaportown/vapor/pull/87))
- `2026-12-07T17:55:53-04:00` **vapor-mac** [`3802c89`](https://github.com/vaportown/vapor-mac/commit/3802c89e9e0d9db36165794cf7117e865271bff4) — Merge pull requests without waiting for the two-hour Swift scan (#59) ([PR #59](https://github.com/vaportown/vapor-mac/pull/59))
- `2026-12-07T18:11:19-04:00` **vapor-mac** [`b080510`](https://github.com/vaportown/vapor-mac/commit/b0805100026cae4847b940cf27b6937236be0d8e) — Identify on-device models by publisher in Settings (#60) ([PR #60](https://github.com/vaportown/vapor-mac/pull/60))
- `2026-12-07T18:11:45-04:00` **vaportown** [`ea2e347`](https://github.com/vaportown/vaportown/commit/ea2e3472f05255e801565afb50504107290a4626) — Show model publisher marks in the Settings screenshot (#141) ([PR #141](https://github.com/vaportown/vaportown/pull/141))
- `2026-12-07T18:14:06-04:00` **vapor-mac** [`700a450`](https://github.com/vaportown/vapor-mac/commit/700a4503c327013ac0336a64d04e9ca0aea05502) — Release 0.11.7 with on-device model publisher icons (#61) ([PR #61](https://github.com/vaportown/vapor-mac/pull/61))
- `2026-12-07T19:34:28-04:00` **vaportown** [`f092756`](https://github.com/vaportown/vaportown/commit/f0927569aefa0f06d70181ab0b94c3fc97385c3d) — Keep relay connections open across site deployments (#144) ([PR #144](https://github.com/vaportown/vaportown/pull/144))
- `2026-12-07T19:54:04-04:00` **vapor-mac** [`1082629`](https://github.com/vaportown/vapor-mac/commit/10826294af4190196bbb9f4e829904e81b81bf83) — Preserve Swift control flow across native modules (#62) ([PR #62](https://github.com/vaportown/vapor-mac/pull/62))
- `2026-12-07T20:49:05-04:00` **vapor** [`6f2b225`](https://github.com/vaportown/vapor/commit/6f2b22597f136f0607244fe7ad2208d868ca37db) — Keep sessions whose Rex pane closed, and close or stop them from Vapor (#91) ([PR #91](https://github.com/vaportown/vapor/pull/91))
- `2026-12-07T20:49:10-04:00` **vapor-mac** [`7c6a90b`](https://github.com/vaportown/vapor-mac/commit/7c6a90bb9cdfcf4da585ddf5f5fb769dfbdd18ad) — List closed sessions under Closed, close or stop them from Vapor, float hover cards above every pane (#65) ([PR #65](https://github.com/vaportown/vapor-mac/pull/65))
- `2026-12-07T21:11:30-04:00` **vapor-mac** [`4cc1b9f`](https://github.com/vaportown/vapor-mac/commit/4cc1b9f329909ae360a291427c472c58cbcfdba0) — Restore compiled dependencies in release builds (#64) ([PR #64](https://github.com/vaportown/vapor-mac/pull/64))
- `2026-12-07T21:19:28-04:00` **vapor-mac** [`76e1b0d`](https://github.com/vaportown/vapor-mac/commit/76e1b0d4273becbc6f6533a7ac2edc805fcb973d) — Release Vapor 0.12.1 with a Closed section and Stop/Close from Vapor (#68) ([PR #68](https://github.com/vaportown/vapor-mac/pull/68))
- `2026-12-07T21:49:56-04:00` **vapor-mac** [`86e8e75`](https://github.com/vaportown/vapor-mac/commit/86e8e7529ad5620221d929aab6311adf03671f8a) — Let people change the shortcut that opens Vapor in Settings (#67) ([PR #67](https://github.com/vaportown/vapor-mac/pull/67))
- `2026-12-07T21:51:56-04:00` **vapor-mac** [`e9d80e3`](https://github.com/vaportown/vapor-mac/commit/e9d80e3f203fcbf519533be050ad5a660ae9378b) — Release Vapor for Mac 0.12.3 with a changeable shortcut (#70) ([PR #70](https://github.com/vaportown/vapor-mac/pull/70))

## Repositories

- [**vaportown/vapor**](https://github.com/vaportown/vapor) — Self-organizing Rex task dispatcher, in-place PTY subscription router, and vapord pool daemon (Rust) (89 commits, +126192/-10856)
- [**vaportown/vaportown**](https://github.com/vaportown/vaportown) — vapor.town website, documentation, accessible UI primitives, and 2D/WebGL mockup studio (141 commits, +284841/-71593)
- [**vaportown/vapor-plugin-claude-reset**](https://github.com/vaportown/vapor-plugin-claude-reset) — Isolated macOS WebKit lifecycle plugin for redeeming earned Claude quota resets (Swift) (21 commits, +5066/-864)
- [**vaportown/vapor-browser**](https://github.com/vaportown/vapor-browser) — Standalone macOS WKWebView browser daemon, CLI, and MCP server for coding agents (Swift) (40 commits, +111014/-2869)
- [**vaportown/vapor-diagrams**](https://github.com/vaportown/vapor-diagrams) — Zero-dependency TypeScript inline SVG diagram engine with OpenMono Nerd glyphs (14 commits, +4123/-491)
- [**vaportown/vapor-mac**](https://github.com/vaportown/vapor-mac) — Native macOS 14+ menu bar and session window companion (Vapor.app) with live pool/task reducers and Sparkle 2 updates (Swift) (62 commits, +761929/-9044)
- [**vaportown/vapor-music**](https://github.com/vaportown/vapor-music) — Zero-dependency ESM generative score, URL-text notation, and Web Audio synthesis engine (16 commits, +30574/-1161)
- [**vaportown/vapor-forum**](https://github.com/vaportown/vapor-forum) — Local SQLite and Cloudflare D1 coordination forum for coding agents and humans (11 commits, +1799/-364)
- [**vaportown/vapor-trail**](https://github.com/vaportown/vapor-trail) — Local agent transcript index, reference fuel accounting, and quota forecasts (9 commits, +16286/-5356)

## Delivery & Prompt Metrics

- **Prompt to merged PR, median**: 13.48 min (middle 50% 6.42 min–30.66 min; p90 54.32 min)
- **Attribution coverage**: 201/387 verified merged PRs linked to one human turn; 8 ambiguous; 178 unlinked
- **Lines changed per linked prompt, median**: 1,715 across 116 linked prompts; additions plus deletions, summed once per prompt
- **Prompt length**: 80.3 words on average; 38 median; 311 human prompts across 60 scoped parent sessions
- **Observed session span, average**: 342.88 min; includes idle gaps and CI waits
- **Observed turn span, median**: 12.6 min across 304 observed turns

Delivery times use GitHub mergedAt and an exact indexed merge commit, with a delivery report in the same observed human turn. Ambiguous or historical mentions are excluded. Session and turn spans are elapsed observations, including waits. Diff volume includes generated and vendored text. Percentiles use linear interpolation.

### The delivery clock

| Recorded interval | Sample | Median | 90th percentile |
| :--- | ---: | ---: | ---: |
| Request → PR opened | 186 PRs | 10.43 min | 38.28 min |
| PR opened → merged | 186 PRs | 0.83 min | 18.29 min |
| Merge → first assistant report | 186 PRs | 1.42 min | 12.31 min |
| Request → first assistant report | 186 PRs | 18.03 min | 67.87 min |
| Last linked report → next captured request | 92 turns | 6.16 min | 41.01 min |
| Request → next captured request after feedback | 92 turns | 25.22 min | 112.81 min |

Across 186 PRs opened during their linked turns, the longest interval was before opening for 141, open to merge for 21, and merge to report for 24. The remaining counts are 0 tied, 15 already open and 0 incomplete.

Of 116 linked turns, 92 had a subsequent captured request in the same conversation after all linked PRs were reported. 24 had no later captured request, 0 had overlapping feedback, and 0 lacked a complete trace. This measures the observed feedback cadence. Reasoning, active editing, review and waiting can share an interval.

### Captured Sources

| Source | Human prompts | Sessions | Capture state |
| :--- | ---: | ---: | :--- |
| Antigravity | 207 | 27 | Captured |
| Codex | 66 | 15 | Captured |
| Claude | 38 | 18 | Captured |

Empty sources have no estimated delivery or change-size measurements. Source populations differ in task mix and capture coverage. Native user-event mirrors, forked histories, system input, and tool results are excluded from human prompt counts.

### Reported Agent Token Usage

| Source | Input (including cache) | Cached input subset | Reported output | Measured prompts | Parent sessions |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Antigravity | 1,494,516,262 | 1,427,018,758 | 5,850,773 | 205 | 27 |
| Codex | 1,792,137,862 | 1,778,822,528 | 3,429,875 | 62 | 14 |
| Claude | 697,085,409 | 686,225,262 | 3,526,049 | 34 | 18 |

Parent counts follow measured human turns. Identified Codex responses can arrive after the parent’s last visible action. Input includes repeated cache reads. Codex output includes reasoning.

#### Linked task workers

| Source | Input (including cache) | Cached input subset | Reported output | Measured / discovered workers |
| :--- | ---: | ---: | ---: | ---: |
| Antigravity | 356,678,267 | 330,102,463 | 5,754,350 | 199 / 199 |
| Codex | 2,893,763,002 | 2,867,934,336 | 5,547,287 | 67 / 67 |
| Claude | 832,559,924 | 802,084,924 | 6,766,228 | 119 / 119 |

Worker usage follows Antigravity launch receipts, Codex response IDs, and Claude sidechain transcripts rooted in a measured parent turn. A worker can finish after its parent replies. The cutoff is the last observation in the capture. Independent projects, approval reviewers and system compaction fall outside the measurement.

### Fuel for captured work

Trail matched 311 of 311 reviewed turns. The matched receipts contain 34616 model usage records and 32040 have a reference price. One fuel equals one cent of standard API token usage. Price basis: `models.dev/2026-12-06/standard-text-v1`.

| Work | Matched turns | Priced / observed records | Reference fuel | Timed tool calls |
| :--- | ---: | ---: | ---: | ---: |
| All captured work | 311 | 32040 / 34616 | 265,361.08 | 13155 / 23571 |
| Wave 01 · Start with a session that survives a swap | 2 | 36 / 36 | 218.21 | 0 / 55 |
| Wave 02 · Give the browser its own home | 9 | 204 / 204 | 1,444.45 | 0 / 353 |
| Wave 03 · Make the native tools installable | 13 | 261 / 261 | 1,899 | 0 / 368 |
| Wave 04 · Put task dispatch on the Mac | 9 | 181 / 181 | 936.13 | 0 / 235 |
| Wave 05 · Lower the ceilings | 6 | 176 / 176 | 1,210.24 | 0 / 270 |
| Wave 06 · Make failures reproducible | 4 | 123 / 123 | 762.86 | 0 / 241 |
| Wave 07 · Keep the palette, cut the dependency | 6 | 160 / 160 | 1,048.46 | 0 / 241 |
| Wave 08 · Give each product a front door | 5 | 97 / 97 | 1,229.56 | 0 / 142 |
| Wave 09 · Check the measuring tools | 1 | 176 / 227 | 531.46 | 84 / 84 |
| Wave 10 · Pair hosts through Cloud Relay | 12 | 1361 / 1449 | 10,869.58 | 559 / 1130 |
| Wave 11 · Relicense and harden the browser | 5 | 394 / 394 | 3,512.08 | 0 / 586 |
| Wave 12 · Ship the iPhone companion | 4 | 1460 / 1460 | 19,942.47 | 1589 / 1589 |
| Wave 13 · Open the session window | 10 | 816 / 816 | 8,146.35 | 0 / 1352 |
| Wave 14 · Sync the workspace across devices | 1 | 30 / 30 | 345.05 | 0 / 70 |
| Wave 15 · Give every repository one voice | 1 | 120 / 120 | 1,228.24 | 0 / 229 |
| Wave 16 · Hand agents the browser and decks | 1 | 87 / 87 | 1,158.75 | 0 / 125 |
| Wave 17 · Build the city and the sea | 10 | 218 / 588 | 2,863.7 | 0 / 954 |
| Wave 21 · Route only verified accounts | 1 | 292 / 292 | 1,842.91 | 274 / 274 |
| Wave 22 · Make Vapor easy to find | 7 | 582 / 582 | 5,316.66 | 180 / 1019 |
| Wave 23 · Keep sessions within reach | 4 | 353 / 358 | 3,794.75 | 348 / 348 |
| Other captured work | 200 | 24913 / 26975 | 197,060.17 | 10121 / 13906 |

Each turn enters one wave when its verified deliveries belong to that wave. Other measured turns appear in Other captured work. Tool time sums paired parent tool calls and can overlap. Unpriced usage remains outside the fuel sum.

### Reading the Capture

The median linked return reaches a merged PR in 13.48 min. The middle half spans 6.42 min to 30.66 min, and the 90th percentile reaches 54.32 min. The distribution preserves those differences alongside its sample size.

The visual edition keeps the whole capture in view while a smaller time window is explored. Its provider plots share their axes. A selected prompt connects its changed lines and word count to a scrubbable clock containing the recorded request, merge, report, and last observation. Generated text remains part of the diff and can account for much of an individual return.

A prompt may begin a project, redirect an existing conversation, or authorize the next step. The measured turn can include work begun earlier. Open the linked PRs to understand that context. Raw conversations stay local; only timing, counts, and public delivery evidence enter the static capture.

### CI timing on selected budget changes

Each row follows the final-head pull request workflow on a change to a recorded CI ceiling. Jobs can overlap. The elapsed column spans workflow creation to the last executed job’s finish.

| Pull request | Executed / skipped jobs | Elapsed | Last finisher relative to merge |
| :--- | ---: | ---: | :--- |
| [vaportown #40](https://github.com/vaportown/vaportown/pull/40) | 10 / 0 | [28 s](https://github.com/vaportown/vaportown/actions/runs/47438293082/attempts/1) | 4 s before merge |
| [vaportown #43](https://github.com/vaportown/vaportown/pull/43) | 10 / 0 | [31 s](https://github.com/vaportown/vaportown/actions/runs/47443443692/attempts/1) | 4 s before merge |
| [vaportown #45](https://github.com/vaportown/vaportown/pull/45) | 10 / 0 | [40 s](https://github.com/vaportown/vaportown/actions/runs/47447096335/attempts/1) | 4 s before merge |
| [vapor-browser #20](https://github.com/vaportown/vapor-browser/pull/20) | 1 / 2 | [7 s](https://github.com/vaportown/vapor-browser/actions/runs/47450894611/attempts/1) | 75 s before merge |
| [vapor-mac #12](https://github.com/vaportown/vapor-mac/pull/12) | 3 / 0 | [57 s](https://github.com/vaportown/vapor-mac/actions/runs/47442328109/attempts/1) | 41 s after merge |
