// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CodeBlock } from "../../components/CodeBlock";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
  TufteScrollTable,
} from "../../components/blog/TuftePrimitives";
import {
  CiClockAndRatchetLedger,
  RotationStateBridgeFigure,
  VerificationFunnelExplorer,
} from "../../components/blog/VerificationFigures";
import type { BlogPostDocument } from "./types";

const CODE_PROPTEST_VT = `proptest! {
    #![proptest_config(ProptestConfig::with_cases(256))]

    #[test]
    fn chunk_boundary_invariance_structured_vt_stream(
        rows in 1usize..=12,
        cols in 1usize..=40,
        max_scrollback in 0usize..=16,
        stream in vt_stream_strategy(),
        chunk_sizes in prop::collection::vec(1usize..=16, 1..=32),
    ) {
        let mut whole = VtScreen::new(rows, cols, max_scrollback);
        whole.feed(&stream);

        let mut chunked = VtScreen::new(rows, cols, max_scrollback);
        feed_in_chunks(&mut chunked, &stream, &chunk_sizes);

        assert_bounds(&whole, rows, cols, max_scrollback);
        assert_bounds(&chunked, rows, cols, max_scrollback);

        prop_assert_eq!(chunked.grid(), whole.grid());
        prop_assert_eq!(chunked.visible_lines(), whole.visible_lines());
        prop_assert_eq!(
            chunked.tail_text(rows + max_scrollback),
            whole.tail_text(rows + max_scrollback)
        );
        prop_assert_eq!(chunked.cursor(), whole.cursor());
        prop_assert_eq!(chunked.screen_epoch, whole.screen_epoch);
        prop_assert_eq!(chunked, whole);
    }
}`;

const CODE_FASTCHECK_D1 = `describe("boundary helpers PBT", () => {
  it("chunkRowsForD1 preserves exact order/elements and never exceeds 100 bound params", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer(), { minLength: 0, maxLength: 400 }),
        fc.integer({ min: 1, max: D1_MAX_BOUND_PARAMS }),
        (rows, columnsPerRow) => {
          const chunks = chunkRowsForD1(rows, columnsPerRow);
          assert.deepEqual(chunks.flat(), rows);
          for (const chunk of chunks) {
            assert.ok(chunk.length > 0, "chunks must never be empty");
            assert.ok(
              chunk.length * columnsPerRow <= D1_MAX_BOUND_PARAMS,
              \`chunk exceeded D1 bound param cap: \${chunk.length} * \${columnsPerRow}\`,
            );
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});`;

const CODE_DFS_RELAY = `function explore(initial, successors, invariant) {
  const pending = [initial], seen = new Set();
  while (pending.length) {
    const state = pending.pop(), key = JSON.stringify(state);
    if (seen.has(key)) continue;
    seen.add(key); invariant(state);
    for (const next of successors(state)) pending.push(next);
  }
  return seen.size;
}

const billing = explore({ canonical: 0, stored: 0, queued: 0, captured: null }, (s) => {
  const next = [];
  if (s.canonical < 2 && s.queued < 2) next.push({ ...s, canonical: s.canonical + 1, queued: s.queued + 1 });
  if (s.queued < 2) next.push({ ...s, queued: s.queued + 1 });
  if (s.queued > 0 && s.captured === null) next.push({ ...s, queued: s.queued - 1, captured: s.canonical });
  if (s.captured !== null) next.push({ ...s, stored: s.captured, captured: null });
  return next;
}, (s) => {
  assert.ok(s.stored <= s.canonical, "stored truth cannot come from the future");
  if (s.captured !== null) assert.ok(s.captured >= s.stored, "serialized reads cannot rewind entitlement");
  if (s.queued === 0 && s.captured === null) assert.equal(s.stored, s.canonical, "drained queue converges");
});`;

const CODE_TLA_ROTATION = `\\* Re-check original child immediately before stopping it (NoStaleOriginalStop).
\\* Only enters swapping_in_place when still_limited /\\ ~transcript_advanced /\\ ~quota_renewed.
OriginalCheckResult(still_limited, transcript_advanced, quota_renewed) ==
    /\\ phase = "confirming_original"
    /\\ pending_lease # NoLease
    /\\ last_check_still_limited' = still_limited
    /\\ last_check_transcript_advanced' = transcript_advanced
    /\\ last_check_quota_renewed' = quota_renewed
    /\\ prev_swap_epoch' = swap_epoch
    /\\ IF still_limited /\\ ~transcript_advanced /\\ ~quota_renewed /\\ swap_epoch < MaxEpoch
       THEN phase' = "swapping_in_place"
       ELSE phase' = "withdrawing"
    /\\ UNCHANGED <<
        swap_epoch, active_lease, pending_lease, next_lease_token,
        queued_prompts, delivered_prompts, all_queued_ever,
        replacement_typed, original_stopped,
        last_replacement_disposition, retired_typed_replacement
       >>

\\* Safety Invariants
NoStaleOriginalStop ==
    original_stopped =>
        (last_check_still_limited /\\ ~last_check_transcript_advanced /\\ ~last_check_quota_renewed)

KeepTypedReplacement ==
    /\\ ~retired_typed_replacement
    /\\ (replacement_typed => last_replacement_disposition # "retired")

NoLostQueuedPrompts ==
    all_queued_ever = (queued_prompts \\cup delivered_prompts)`;

const CODE_LEAN_ORACLE = `fc.assert(
  fc.property(fc.array(cleanStepArb, { minLength: 1, maxLength: 30 }), (steps) => {
    let state = createEmptyAuthState();
    let nowMs = 1_000;
    const tsOutcomes: ("OK" | "ERR")[] = [];
    const lines: string[] = [];

    for (const step of steps) {
      nowMs += step.deltaMs;
      const cmd = step.command(nowMs);
      lines.push(formatLeanCommand(cmd));
      const res = stepAuthMachine(state, cmd, DEFAULT_AUTH_POLICY);
      if (res.ok) {
        state = res.value.state;
        tsOutcomes.push("OK");
      } else {
        tsOutcomes.push("ERR");
      }
    }

    const proc = spawnSync(oraclePath, {
      input: \`\${lines.join("\\n")}\\n\`,
      encoding: "utf8",
      timeout: 5_000,
    });
    assert.equal(proc.status, 0, \`Lean oracle failed: \${proc.stderr}\`);
    const oracleOutcomes = proc.stdout
      .trim()
      .split("\\n")
      .filter((l) => l.length > 0)
      .map((l) => (l.startsWith("OK") ? "OK" : "ERR"));

    assert.deepEqual(oracleOutcomes, tsOutcomes);
  }),
  { numRuns: 40 },
);`;

const CODE_KANI_VT = `#[kani::proof]
#[kani::unwind(5)]
fn proof_arbitrary_byte_feed_invariants() {
    let rows = 2;
    let cols = 2;
    let max_scrollback = 1;

    let mut screen = VtScreen::new(rows, cols, max_scrollback);
    let bytes: [u8; 2] = kani::any();
    let prev_epoch = screen.screen_epoch;
    screen.feed(&bytes);

    assert!(screen.screen_epoch >= prev_epoch);
    assert_invariants(&screen, rows, cols, max_scrollback);
}

#[kani::proof]
#[kani::unwind(5)]
fn proof_csi_cursor_moves_and_erases_invariants() {
    let rows = 2;
    let cols = 3;
    let max_scrollback = 2;

    let mut screen = VtScreen::new(rows, cols, max_scrollback);
    screen.feed_byte(b'X');

    let p0: u16 = kani::any();
    let p1: u16 = kani::any();
    let final_idx: u8 = kani::any();
    kani::assume(final_idx < 13);
    let final_byte = [
        b'A', b'B', b'C', b'D', b'E', b'F', b'G', b'd', b'H', b'f', b'J', b'K', b'm',
    ][usize::from(final_idx)];

    screen.csi.reset();
    screen.csi.params[0] = p0;
    screen.csi.params[1] = p1;
    screen.csi.param_count = 2;

    let prev_epoch = screen.screen_epoch;
    screen.dispatch_csi(final_byte);

    assert!(screen.screen_epoch >= prev_epoch);
    assert_invariants(&screen, rows, cols, max_scrollback);
}`;

const CODE_RUN_LOCALLY = `# 1. TLA+ trace validator + TLC model checking (in vaportown/vapor)
# Place tla2tools.jar at ~/.local/share/tla2tools.jar or set TLA2TOOLS_JAR (auto-cached in CI)
cd vapor && bash specs/check.sh

# 2. 20,000-tick 3-host deterministic simulation (in vaportown/vapor)
cd vapor && cargo test -p vapor-sim --release

# 3. 63-state relay DFS explorer + Lean 4 theorems + CLI differential oracle (in vaportown/vaportown)
cd vaportown && npm run spec:relay && (cd specs/lean && lake build) && npm run test:pbt`;

interface TechniqueCheatRow {
  readonly coverage: string;
  readonly bestFor: string;
  readonly checks: string;
  readonly runsOn: string;
  readonly technique: string;
}

const TECHNIQUE_CHEAT_SHEET: readonly TechniqueCheatRow[] = [
  {
    technique: "Strong types & zero-I/O cores",
    checks: "Illegal states, argument swaps, impure imports",
    coverage: "All compile-time paths",
    runsOn: "Real code (<1s)",
    bestFor: "Every file (100% of targets)",
  },
  {
    technique: "Property-based testing (PBT)",
    checks: "Universal invariants + minimal shrunk reproducers",
    coverage: "Hundreds of randomized inputs",
    runsOn: "Real code (2–4s)",
    bestFor: "Parsers, serializers, SQL chunkers, pure reducers",
  },
  {
    technique: "Differential testing & oracles",
    checks: "Production outputs match a simple or proven model",
    coverage: "Random or recorded histories",
    runsOn: "Prod vs. reference binary (<2s)",
    bestFor: "Auth/state kernels, cross-language parity",
  },
  {
    technique: "Deterministic simulation (DST)",
    checks: "Multi-host races, skewed clocks, packet drops",
    coverage: "100s of seeds × 1,000s of ticks",
    runsOn: "Real core + virtual world (<2s local)",
    bestFor: "Distributed leases, PTY swaps, offline sync, chaos TUI",
  },
  {
    technique: "Explicit-state DFS explorer",
    checks: "Every reachable state of a small bounded protocol",
    coverage: "Exhaustive (10s–100s of states)",
    runsOn: "Short host-language script (<50ms)",
    bestFor: "Webhooks, pairing codes, small queue state machines",
  },
  {
    technique: "TLA+, Everystate & Tamarin",
    checks: "Protocol interleavings, direct traces, Dolev-Yao crypto",
    coverage: "Exhaustive (bounded) + symbolic crypto + mutants",
    runsOn: "Formal specs + JSONL traces (2s to 9m CI)",
    bestFor: "Multi-phase handoffs, sync/group crypto, crash fences",
  },
  {
    technique: "Real-process stateful MBT (evaluated: Tear)",
    checks: "Cross-process races, live DB and browser interleavings",
    coverage: "Seeded concurrent walks + step-framed shrinking",
    runsOn: "Live processes under native OS shims (Rings 0–3)",
    bestFor: "Adapter seams between pure-core DST and scripted L4 tests",
  },
  {
    technique: "Lean 4 (zero Mathlib)",
    checks: "Algebraic laws, total orders, conservation",
    coverage: "Unbounded (all possible inputs)",
    runsOn: "Formal proof + compiled oracle (3s)",
    bestFor: "Ranking comparators, lease counts, auth kernels",
  },
  {
    technique: "Kani (Rust BMC)",
    checks: "Panics, slice bounds, overflows, memory caps",
    coverage: "Exhaustive bit patterns (bounded)",
    runsOn: "Actual Rust code (10–30s CI)",
    bestFor: "Untrusted byte parsers, index & ring-buffer kernels",
  },
  {
    technique: "Real runtimes, ra & budgets",
    checks: "SQL seams, 320px contrast/layout, p99 & size",
    coverage: "Live DBs, browsers, PR metrics",
    runsOn: "Built app & binaries (3–36s)",
    bestFor: "Migrations, open overlays, latency & bundle ratchets",
  },
];

const VERIFICATION_MARKDOWN_BODY = `When a coding agent writes both a feature and its three example unit tests, both share the model's blind spots. The pull request turns green, and the bug ships anyway. A double-clicked button charges twice, a mobile tab drops offline edits on wake, or a batch insert crashes on row 101.

That risk multiplies when parallel agents merge code all day. During the 32-hour build in /buildlog, agents landed 233 commits across eight Vapor repositories (323,155 insertions and 54,448 deletions, or 7.2 merges per hour). Across Rust, Swift, TypeScript, and SQLite, manual diff review misses rare harness-handoff races and multi-byte characters split across kernel reads.

Most engineering teams skip formal verification for sound practical reasons. Heavy theorem provers stall everyday refactors, stretch CI from two minutes to forty, and leave behind academic specifications that drift away from production code within months.

The flip side is what makes agent velocity work: coding agents are unusually effective at iterating against crisp, automated, adversarial feedback. Give an agent a compile error, a 3-byte shrunk counterexample, or a single simulation seed that replays a multi-host race in milliseconds, and it usually lands the exact fix on the first try. Strong verification is not a speed bump for agents; it is what makes high velocity safe.

Vapor treats verification as a strict wall-clock budget where every check pays for its runtime. Local Rust workspace tests finish in under five seconds, and ten-job Linux CI runs finish in 28 to 40 seconds ([vaportown #40](https://github.com/vaportown/vaportown/actions/runs/47438293082) and [vaportown #45](https://github.com/vaportown/vaportown/actions/runs/47447096335)). Unrelated UI or docs pull requests skip formal and macOS runners via path gating in 4 to 7 seconds ([vapor-browser #20](https://github.com/vaportown/vapor-browser/actions/runs/47450894611)).

> **Why this matters if you ship with AI:** Catch agent bugs before merge without a 40-minute CI pipeline.
> - Strong types and zero-I/O cores catch illegal states in under a second and let parallel agents work without stepping on each other.
> - Property tests and seeded simulations turn flaky edge cases into shrunk reproducers and single-seed replays agents can fix in one turn.
> - Saving explicit-state DFS, TLA+, Lean 4, and Kani for the ~5% critical core keeps fast formal CI jobs under four seconds and bridges every spec back to real code.

## Why agent velocity breaks example-based testing

A traditional unit test checks one scenario its author pictured while writing the function. You pass \`"alice@example.com"\` into an email parser, assert it returns Ok, pass an empty string to check the error branch, and move on. When the same engineer or agent writes both the code and the examples, both share the same blind spots: neither tests an unescaped control byte or an expired harness lock (lease token).

Across Vapor's 30 build targets (8 Rust crates, 12 TypeScript packages and apps, and 10 Swift/C targets across eight repositories), those blind spots compound across process and machine boundaries:

- **Terminal byte streams (vapor-vt):** Inside a pseudo-terminal (\`PTY\`), kernel \`read()\` syscalls slice escape sequences and four-byte UTF-8 glyphs at arbitrary byte offsets. Meanwhile, \`vapord\` classifies whether Claude Code, Codex, or Antigravity hit a quota limit.
- **In-place session rotation (vapor-core):** When a harness hits a rate limit inside Superlogical's Rex app or any macOS or Linux terminal, vapord boots a backup harness in a hidden shadow PTY. Your original session stays open while quota windows reset, transcripts advance, or you type keystrokes mid-handoff.
- **Multi-device sync and leases (vaportown and vapor-mac):** Laptops sleep with active lease tokens, and plugins emit bursts of edits under skewed clocks. Phones stay offline for weeks past the server's garbage-collection watermark (the oldest sync sequence number kept before history compaction).

> **Note (PTY (pseudo-terminal)):** An operating-system byte pipe pairing a terminal app (Ghostty, iTerm2, or Superlogical's Rex) with a CLI process (\`claude\` or \`codex\`). Keystrokes flow in; text and escape codes flow out.

Instead of running one heavy tool everywhere, we route changes through a five-layer funnel. Sub-second compiler checks cover 100% of targets (30/30). Exhaustive formal proofs touch roughly 5% of source lines across 5/30 critical state and parser kernels where a single bug would kill live work or corrupt auth state.

### Summary of the 5-layer verification funnel (30 build targets across 8 repositories)

| Layer | Target & surface share | Warm clock | Primary toolchains | Explicitly banned scope |
| --- | --- | ---: | --- | --- |
| L1. Strict types & zero-I/O cores | 100% (30/30 targets) | <1s | \`tsc -b\`, \`clippy -D warnings\`, \`cargo-deny\`, \`verify-repo.sh\` | Nightly-only Rust proof compilers (Verus, Flux) |
| L2. Property tests & CLI oracles | ~68% (20/30 targets) | 2-4s | \`proptest\` (49 blocks / 41 files), \`fast-check\` (49 suites), \`vaportown-oracle\`, vapor-trail parity fuzzer | Unmapped IEEE-754 float bit generators on periodic math |
| L3. Deterministic simulation (DST) | ~44% (13/30 targets) | <2s local / 19s CI | \`vapor-sim\` (\`ChaCha8Rng\`), \`tests/dst\` (4 shards), Swift \`SplitMix64\`, vapor-kernel rule mutants | Real \`sleep()\` timers, OS thread races, system RNGs |
| L4. Real runtimes & \`ra\` journeys | 30% (9/30 targets) | 3.3s-17s | \`workerd\`, \`node:sqlite\`, \`ra check\`, \`ra walk\`, \`vapor doctor\`, vapor-spec | Mocked SQL dialects; HTTP-only UI tests |
| L5. Bounded formal models & proofs | ~5% LOC (5/30 kernels) | 2s–4s fast / 8–9m sync+mission | 31 TLA+ specs (TLC + Everystate, 402 liar/witness configs), Tamarin Prover, 63-state DFS, 25 Lean 4 theorems (zero Mathlib), 3 Kani harnesses | UI rendering crates (\`vapor-tui\`) and Lean's Mathlib |

### How the verification tools differ at a glance

Engineers who have not worked with formal methods often hear PBT, DST, DFS, TLA+, Lean, and Kani lumped together as one fuzzy category. Each one answers a distinct question and covers a different input space:

| Technique | What it checks | Coverage | Runs on | Best used for |
| --- | --- | --- | --- | --- |
| Strong types & zero-I/O cores | Illegal states, argument swaps, impure imports | All compile-time paths | Real code (<1s) | Every file (100% of targets) |
| Property-based testing (PBT) | Universal invariants + minimal shrunk reproducers | Hundreds of randomized inputs | Real code (2–4s) | Parsers, serializers, SQL chunkers, pure reducers |
| Differential testing & oracles | Production outputs match a simple or proven model | Random or recorded histories | Prod vs. reference binary (<2s) | Auth/state kernels, cross-language parity |
| Deterministic simulation (DST) | Multi-host races, skewed clocks, packet drops | 100s of seeds × 1,000s of ticks | Real core + virtual world (<2s local) | Distributed leases, PTY swaps, offline sync, chaos TUI |
| Explicit-state DFS explorer | Every reachable state of a small bounded protocol | Exhaustive (10s–100s of states) | Short host-language script (<50ms) | Webhooks, pairing codes, small queue state machines |
| TLA+, Everystate & Tamarin | Protocol interleavings, direct traces, Dolev-Yao crypto | Exhaustive (bounded) + symbolic crypto + mutants | Formal specs + JSONL traces (2s to 9m CI) | Multi-phase handoffs, sync/group crypto, crash fences |
| Real-process stateful MBT (evaluated: Tear) | Cross-process races, live DB and browser interleavings | Seeded concurrent walks + step-framed shrinking | Live processes under native OS shims (Rings 0–3) | Adapter seams between pure-core DST and scripted L4 tests |
| Lean 4 (zero Mathlib) | Algebraic laws, total orders, conservation | Unbounded (all possible inputs) | Formal proof + compiled oracle (3s) | Ranking comparators, lease counts, auth kernels |
| Kani (Rust BMC) | Panics, slice bounds, overflows, memory caps | Exhaustive bit patterns (bounded) | Actual Rust code (10–30s CI) | Untrusted byte parsers, index & ring-buffer kernels |
| Real runtimes, \`ra\` & budgets | SQL seams, 320px contrast/layout, p99 & size | Live DBs, browsers, PR metrics | Built app & binaries (3–36s) | Migrations, open overlays, latency & bundle ratchets |

## Strong types and zero-I/O state cores

Every deeper verification layer shares two prerequisites: **make invalid states unrepresentable** at compile time, and **isolate pure state machines from I/O**. You cannot exhaustively test a state machine if every branch opens a TCP socket, queries the OS clock, or spawns a child process.

Layer 1 enforces a hard architectural boundary across all eight repositories. Core packages (vapor-proto, vapor-core, vapor-vt, @vaportown/domain, and VaporMacCore) are pure state machines driven by data structs and swappable clock, random-number, and crypto interfaces. Freezing those contracts first also lets parallel coding agents work across adapters and UI simultaneously without merge conflicts. In the vapor repository, \`scripts/verify-repo.sh\` inspects \`cargo metadata\` and fails CI if async I/O, HTTP, or PTY crates (\`tokio\`, \`axum\`, \`reqwest\`, or \`portable-pty\`) ever enter the three Rust core crates ([vapor commit 1f734b17](https://github.com/vaportown/vapor/commit/1f734b17880010cb84b2e0562cd03eb54c219495)).

Within those pure cores, we push bugs from runtime into the compiler using ordinary Rust and TypeScript types:

- **Domain newtypes:** Identifiers and units use distinct single-field structs over integers and strings, including \`LeaseToken\`, \`SwapEpoch\` (the handoff counter), \`HostId\`, \`SessionId\`, and \`BasisPoints\`. Swapping two \`u64\` arguments fails at compile time instead of corrupting a lease table at runtime.
- **Closed state enums:** Lifecycle states like \`RotationPhase\` (\`Running | StagingReplacement | AwaitingAdmission | ConfirmingOriginal | SwappingInPlace | Withdrawing\`) and \`OscStatus\` (\`Idle | Working | Blocked | Done | Error\`) attach state-specific transitions directly to closed variants and force exhaustive \`match\` handling. Adding a new phase lights up every call site immediately.
- **Fixed-point integer scoring:** Account pool ranking uses \`u128\` and \`i128\` fixed-point arithmetic scaled by 10^12 instead of IEEE-754 floating-point numbers, guaranteeing deterministic sort order across architectures.

> **Note (Make invalid states unrepresentable):** Parse untrusted bytes, JSON, or flags at the edge into narrow domain types ("parse, don't validate"). If a type cannot hold a negative quota or a half-initialized lease, neither a human nor an agent can construct one downstream.

> **Note (Basis points & fixed-point math):** One basis point equals 0.01%, so 10,000 basis points represent 100.00% without decimals. Scaling scores by 10^12 in 128-bit integers prevents floating-point NaN bugs and rounding cycles where A beats B, B beats C, yet C beats A.

Every build target also compiles under strict checks. TypeScript runs \`tsc -b\` with strict null checks, Rust runs \`cargo clippy --workspace --all-targets -- -D warnings\`, and Swift treats warnings as errors. Turning on strict TypeScript gates in vapor-diagrams ([commit 31705f3c](https://github.com/vaportown/vapor-diagrams/commit/31705f3c40b5afdc0879e1111d16865f5ab628b7)) caught a nonexistent \`edges\` property that runtime JavaScript tests had missed.

Keeping runtime crates on stable Rust lets coding agents refactor structs at full speed while standalone Lean 4, TLA+, and bounded Kani suites verify core invariants externally.

> **Note (Why stable Rust):** Nightly-only Rust proof compilers (Verus, Flux, and Creusot) pin nightly rustc builds and add ghost variables (compile-time proof annotations) to structs. That extra ceremony slows ordinary edits across crates that do not need mathematical proof.

## Shrinking adversarial inputs with property tests

Property-Based Testing (PBT) replaces hand-picked input examples with universal laws paired with an automated adversary.

Example tests couple *what must be true* to *which inputs the author remembered to test*. PBT decouples the two: instead of asserting \`parse("hello") == "hello"\`, you write a rule that holds for **every** valid input. For a terminal parser, chopping a byte stream into arbitrary slices must yield the same screen as feeding the whole buffer. Across 49 proptest blocks in 41 Rust files and 49 fast-check suites in TypeScript, generators synthesize empty slices, emoji, control codes, \`u16::MAX\` coordinates, and 400-row SQL batches. When a generated input breaks an assertion, a **shrinker** deletes bytes and lowers integers until it isolates the smallest counterexample, giving an agent a minimal reproducer it can fix in a single turn.

Where a simple reference model or compiled formal specification exists, PBT also powers **differential testing**: feeding identical randomized inputs to both the production code and the independent oracle, and asserting identical outputs on every step. Beyond \`vaportown-oracle\` below, the vapor-trail parity fuzzer runs synthetic and mutated coding transcripts step by step against both the Rust \`trail\` binary and the Python Trail reference, comparing every SQLite table and CLI exit code.

### Byte-chunk invariance and false-swap resistance in vapor-vt

When an agent runs inside a PTY, the OS kernel delivers output in unpredictable \`read()\` chunks. A three-byte UTF-8 box glyph (■), a curly apostrophe (’), or CSI and OSC escape sequences like \`\\x1b[12;34H\` and OSC 7501 can split across two \`read()\` calls.

> **Note (CSI & OSC escape sequences):** In-band terminal control codes mixed into text output. CSI (\`ESC [\`) moves cursors, erases lines, and sets colors. OSC (\`ESC ]\`) updates window titles, wraps clickable OSC 8 links, and emits OSC 7501 agent status frames.

In the vapor-vt property tests, proptest generates composite streams mixing raw bytes, CJK text, prompt glyphs, CSI commands, and OSC 7501 frames. Each stream feeds into two screen instances, one whole and one sliced into cycling 1 to 16 byte chunks:

\`\`\`rust
${CODE_PROPTEST_VT}
\`\`\`

A second suite for the screen readers prevents false harness swaps. When a coding agent debugs a test or reads logs, it frequently prints quoted text containing \`Usage limit reached\`. Grepping the screen buffer for rate-limit text would rotate your harness whenever an agent quoted an error log. The property suite proves two paired rules. First, every rate-limit banner fixture **is** detected when drawn at the active bottom of the terminal, confirming the generator produces real limit screens. Second, placing up to 40 rate-limit and folder-trust lines **above** a live prompt composer (❯) never classifies the session as rate-limited.

Property generators also catch injection bugs that code reviewers overlook. In [vapor commit 45ae6cc8](https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17), proptest generated non-printing C0 and C1 control bytes (ESC, BEL, and U+009C) inside OSC 8 terminal hyperlink labels. Those bytes broke out of the hyperlink escape sequence in vapor-tui, prompting \`sanitize_osc8_field\`.

### Catching Cloudflare D1's 100-parameter ceiling

Example tests miss database limits because hand-written fixtures are small. A unit test inserting three rows with ten columns binds 30 SQL parameters and passes, whereas twelve rows hit Cloudflare D1's 100-bound-parameter ceiling in production.

> **Note (Cloudflare D1 parameter cap):** Cloudflare D1 is managed edge SQLite for Workers. Each prepared SQL statement accepts at most 100 bound \`?\` parameters. Inserting twelve 10-column rows (120 parameters) throws a runtime error unless split into chunks.

In the D1 property test, fast-check checks \`chunkRowsForD1\` across 300 random batch shapes from 0 to 400 rows and 1 to 100 columns per row:

\`\`\`ts
${CODE_FASTCHECK_D1}
\`\`\`

Generator distributions matter whenever floating-point math enters a test. Default IEEE-754 \`fc.double()\` generators sample uniformly across 64-bit bit patterns instead of uniformly across the number line. Half of all IEEE-754 floats carry negative binary exponents between -1022 and -1, packing half of naive bit draws into tiny fractions near 0. In the seascape simulation property test, we map integer draws uniformly across [0, 1] so every hour of the 24-hour solar and tidal cycle receives equal testing.

Companion suites for sync and quota limits check multi-device sync envelopes across forward, reversed, Fisher-Yates shuffled, and duplicated batches. Every permutation converges through HLCs, CRDTs, and monotonic fencing tokens while rejecting stale worker writes (\`fence < highFence\`).

> **Note (HLCs, CRDTs, & fencing tokens):** Hybrid Logical Clocks (HLCs) pair wall-clock milliseconds with a counter so skewed clocks preserve edit order. Conflict-Free Replicated Data Types (CRDTs) merge concurrent edits to identical state regardless of arrival order. Monotonic fencing tokens reject delayed writes carrying an older lease number.

## Collapsing multi-machine chaos into one integer seed

Property tests typically exercise single-process parsers and reducers in isolation, while distributed bugs hide in **long-lived, stateful message interleavings** across machines and simulated time. Picture three workstations sharing eight harnesses while packets drop and a laptop wakes from sleep with an expired 120-second lease. At the same moment, a backup harness hits a quota wall during boot while you type mid-swap.

Testing those races with containers and 500ms sleep timers yields ten-minute test suites that fail non-deterministically once a week, and coding agents cannot debug flaky tests. Deterministic Simulation Testing (DST), popularized by FoundationDB and TigerBeetle, replaces wall-clock sleeps, OS sockets, and system entropy with virtual clocks and seeded pseudo-random number generators (PRNGs).

Each runtime in Vapor pairs a virtual clock with an explicit deterministic PRNG. Rust's simulator uses \`ChaCha8Rng\` and a simulated clock backed by an atomic 64-bit counter, while Swift's suites (vapor-mac, vapor-browser, and the Claude reset plugin) use \`SplitMix64\`. TypeScript's suites use a seeded 32-bit linear congruential generator for multi-device sync and Mulberry32 for auth.

> **Note (Seeded PRNGs):** A pseudo-random number generator initialized from one integer (such as seed 171) produces the identical number sequence everywhere. That sequence replays the same packet drops, virtual clock jumps, and byte splits on demand.

Driving every scheduling choice, packet drop, clock jump, and byte read from one integer seed buys three properties:

1. **Zero idle waiting:** Advancing a virtual clock by 31 days is one integer addition (\`clock_ms += 2_678_400_000\`). Twenty thousand multi-host ticks execute in memory in under two seconds.
2. **Omniscient invariant checks:** All simulated hosts step inside one single-threaded process, so the runner checks global invariants across every node, lease table, and terminal buffer after every tick.
3. **Single-seed replay & regression-first fixes:** When CI shard 3 fails on seed 171, running \`DST_SEED=171 npm run test:dst\` locally replays the exact failure step for step in milliseconds. Every bug fix across Vapor pins the failing seed or shrunk test *before* touching production code, preventing an agent from papering over a race by weakening an assertion.

In the vapor-sim crate, \`FaultConfig::aggressive()\` models a three-host session mesh (mac-laptop, mac-mini, and linux-dev) competing over eight harnesses ([vapor commit 55df16db](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131)). Simultaneous faults inject 18% RPC drops, 15% 1..180s clock jumps, 22% replacement boot limits, 25% mid-swap typing, and 85% 1..7 byte fragmentation. Running 100 seeds × 200 ticks (20,000 mesh ticks) finishes in under two seconds in release builds, and a companion DST chaos suite drives live \`SimWorld\` rotations straight into \`vapor-tui\` while firing seeded keystrokes and resizing down to 8×4 terminal frames. On vapor-mac, VaporMacCore runs a 500 seeds × 50 steps = 25,000 reducer simulation directly on Linux CI.

In the multi-device sync simulation, Mac (0ms), Linux (-1200ms skew), and iPhone (+950ms skew) clients sync through SQLite and \`UserPoolDO\` (each account's single-threaded Cloudflare Durable Object coordinator). Mid-run, the Linux client floods 520 \`plugin:runaway\` operations, tripping the 500-op per-namespace quota while proving the Mac's core workspace edit commits unimpeded. The iPhone then disconnects for +31 days past the garbage-collection watermark, reconnects via snapshot fallback, and satisfies \`assert.deepEqual(iphoneState, macState)\`. Across vaportown, 250 multi-fault seeds run across four parallel Linux CI shards in 17 to 21 seconds.

## Exhausting protocol races with DFS, TLA+, and trace checks

Deterministic simulation samples thousands of paths quickly, yet random walks remain probabilistic. When a state corruption bug requires four low-probability events to fire in one exact order, 20,000 random ticks can miss the sequence.

Exhaustive model checking closes that gap by visiting **every reachable state** within small finite bounds. You do not always need a heavy external toolchain to start.

### Starting small: a 10-line explicit-state DFS explorer

For small bounded protocols with tens or hundreds of states, a ten-line depth-first search (DFS) written in your repository's own language checks every reachable state in milliseconds, with zero Java runtime or new syntax to learn. In \`vaportown/specs/protocols/relay-admission.mjs\`, a 59-line Node script pops states from a stack, deduplicates visited states in a \`Set\`, and asserts invariants across all 63 Durable Object relay states in under 50ms: 38 out-of-order Stripe billing states (\`captured >= stored\`), 4 pairing states, and 21 R2/D1 sync states:

> **Note (Explicit-state DFS):** Depth-First Search over a protocol's finite state graph. Starting from an initial state, a tiny loop explores every legal transition while recording visited states in a set, giving TLA+-style exhaustive checking in <50ms when a protocol is small.

\`\`\`js
${CODE_DFS_RELAY}
\`\`\`

### Scaling up to TLA+ and TLC for multi-phase protocols

When a protocol spans multiple interacting actors, queues, and temporal step properties, **TLA+ (Temporal Logic of Actions)** and its model checker, **TLC**, act like a chess endgame tablebase for concurrent state machines. You declare state variables, atomic transitions, **safety invariants** that hold in every reachable state, and **temporal step properties** governing allowed \`x\` to \`x'\` transitions. Within small finite bounds (2 queued prompts, 3 swap epochs, and 4 lease tokens), TLC checks **every reachable interleaving** and prints the shortest counterexample trace.

Across the Vapor suite, the original six TLA+ specifications have grown to **31 TLA+ specs** paired with the 63-state relay DFS explorer and **Tamarin Prover** cryptographic proofs:

1. **In-place rotation:** Checks in-place PTY harness rotation across seven phases (running through swapping_in_place and withdrawing).
2. **Pool leases:** Checks \`NoDoubleLease\` and \`FencingMonotonic\` so a laptop waking from sleep with stale token 1 cannot overwrite or decrement a session owned by token 2.
3. **Authentication protocol and relay admission:** Checks that magic links are single-use, revoked sessions never rotate, and passkey counters only increase, paired with the 63-state DFS relay explorer above.
4. **Browser session:** Checks that a stale reference is never acted on (an agent click targeting element \`@e1\` from page snapshot version 2, passed as \`--epoch 2\`, fails closed once navigation advances the tab to epoch 3) and that profiles stay isolated.
5. **Engram execution:** Checks that confirmed writes are safe and that no write is dispatched twice (\`sends <= 1\`), holding an indeterminate crash fence until DOM or API read-back verifies whether an interrupted write landed.
6. **Reset claim:** Checks that the journal is written before the click, proving every clicked reset was logged to disk first (\`clicked \\subseteq journal\`), alongside at-most-once reset per window.
7. **Mission actors, device sync, notifications, DJ sessions, and Tamarin crypto:** Thirteen mission specs cover actor claims, batching, and carries. Nine sync specs cover group chains, recovery, clock repair, and file garbage collection. One notification spec and two Everystate DJ session specs (DJ session ownership and dual-deck transitions) complete the 31 TLA+ models. Three Tamarin Prover models verify device join MACs, group epoch sealing, and recovery key domain separation against a symbolic Dolev-Yao network adversary.

Every formal model also runs **mutation checks ("liars" and witnesses)**: across vapor, 402 TLA+ config files pair reachability witnesses with intentionally broken guard mutants that must fail TLC. Tamarin's check script and the vapor-kernel and vapor-device rule-disable tests apply the same rule: if turning off a guard leaves CI green, the test suite is not checking that rule.

### Anatomy of NoStaleOriginalStop and KeepTypedReplacement

Consider the race window during an in-place terminal swap. Child A hits a provider usage limit, so vapord leases Harness B and boots Shadow Child B in a hidden PTY. Booting Child B and waiting for its prompt composer takes roughly two seconds. At 1.9 seconds, Child A's quota window can reset or emit delayed output, or you can type into Shadow Child B before the swap aborts.

The in-place rotation spec interposes a mandatory \`confirming_original\` re-check phase immediately before stopping Child A ([vapor commit 65a41845](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31)), enforcing three safety invariants across every reachable state.

> **Note (Reading TLA+ notation):** Key TLA+ symbols here: \`/\\\` means AND and \`~\` means NOT. \`#\` means not-equal and \`=>\` means implies. \`\\subseteq\` means subset and \`\\cup\` means union. Primed names like \`phase'\` denote the next state, and \`UNCHANGED\` holds listed variables constant.

\`\`\`text
${CODE_TLA_ROTATION}
\`\`\`

### Closing the disconnected-spec gap with trace validation

The classic failure mode of TLA+ in production is the **disconnected spec**. An author checks a TLA+ model in January, and in March a refactor changes the Rust \`match\` arms without updating the spec. Both CI jobs stay green while live sessions break.

We close that gap with two trace-checking mechanisms. Production Rust (the in-place rotation step function in vapor-core) and production Swift (the browser session ledger in vapor-browser) emit structured JSONL trace events recording the step, phase before and after, swap epoch, active and pending leases, queued count, and input during simulation runs. Inside \`cargo test\` and \`swift test\`, Python trace validators replay every emitted step against the transition guards and safety invariants. Hand-maintained Python validators can still drift from the TLA+ file. For our newer DJ session specs (DJ session ownership and dual-deck transitions), we switched to **Everystate**, which verifies recorded JavaScript traces directly against the TLA+ specification alongside \`Without*.cfg\` guard mutants.

## Proving unbounded laws in Lean 4 without Mathlib

TLA+ and DFS explorers check every reachable state inside **small finite bounds** (\`MaxLeaseToken = 4\`). Arithmetic edge cases, comparator cycles, or conservation bugs that surface only at token 50,000 or 9,999 basis points need **unbounded** proof.

Interactive theorem provers like **Lean 4** close that horizon by proving laws across **all possible inputs forever**: every natural number, every list length, and every basis-point tuple simultaneously. Instead of enumerating states, you write a pure functional specification and construct a deductive mathematical proof by induction and case analysis that Lean's small kernel checks from axioms.

Across vapor and vaportown, **25 Lean 4 theorems** compile with zero \`sorry\` placeholders (Lean's keyword for an unproven assumption):

- **Ranking (13 theorems):** Proves that \`rankLt\` and \`rankLe\` form a consistent total order on rank keys: no account outranks itself, rankings never cycle, and every pair is comparable. Passing a non-transitive comparator into Rust's \`slice::sort_by\` can panic or produce input-order-dependent rankings. Lean also proves \`demoted_always_after_healthy\` (under 9,000 basis points, or under 90% 5-hour usage, strictly outranks 9,000 bp and above) and \`spare_beats_short\`.
- **Leases (6 theorems):** Proves that acquiring a lease keeps tokens unique, that releasing a live token decrements active sessions by 1 (releasing an expired or duplicate token is a no-op), and that the frontier cap is preserved.
- **Authentication (6 theorems):** Proves single-use magic links, monotonic session rotation, and passkey replay rejection across unbounded command sequences.

### Differential testing against vaportown-oracle

Where trace validation connects TLA+ to Rust, a **differential oracle** named \`vaportown-oracle\` (built from the proven Lean model with \`lake build\`) connects our authentication specification directly to production TypeScript. Instead of trusting that the TypeScript rewrite matches the proof, we run both side by side on the same inputs and require identical results.

> **Note (Lean 4 & differential oracles):** Lean 4 is both an interactive theorem prover and a compiled functional language. Compiling the proven Lean state machine into a standalone CLI binary lets property tests compare random inputs against production TypeScript step for step.

In the auth property test, fast-check generates 40 random command histories of up to 30 magic-link, passkey, rotation, and revocation steps each. Each run steps the TypeScript state machine, pipes the same tab-separated history to vaportown-oracle over stdin and stdout, and asserts identical outcomes:

\`\`\`ts
${CODE_LEAN_ORACLE}
\`\`\`

We also evaluated Google's Anneal (which proves Rust code directly against Lean specifications) in December 2026 and chose not to adopt it yet: its alpha rejects the structs and strings our ranking and lease code depend on, so the Lean models stay hand-written and bridged to production code via differential testing until direct Rust-to-Lean checking matures.

### Why we ban Mathlib

Lean 4 CI jobs that take ten minutes almost always spend that time fetching or compiling Mathlib, Lean's sprawling mathematics archive covering topology and Galois theory. Protocol invariants need only natural numbers, integers, lists, options, \`simp\` (equational rewriting), and \`omega\` (Lean's built-in solver for linear integer inequalities), all of which ship in the standard toolchain. Banning Mathlib keeps cold builds around ten seconds and cached CI runs at **3 seconds** ([vaportown #45](https://github.com/vaportown/vaportown/actions/runs/47447096335)).

## Proving byte bounds in Kani and banning UI proofs

Specifications and differential oracles guard state transitions, while low-level Rust parsers face memory and arithmetic hazards inside the implementation itself: \`usize\` underflows, out-of-bounds slice indexing, and integer overflows.

**Kani** fills the exact gap between property tests and separate formal specs. Unlike PBT (which samples hundreds of random inputs), Kani checks Rust code **symbolically** across every possible bit pattern within a loop bound. Unlike TLA+ or Lean (which verify a separate specification), Kani runs directly on your **actual production Rust code**, leaving zero spec-to-code gap. Writing \`let p0: u16 = kani::any();\` introduces an unconstrained 16-bit variable representing all 65,536 values simultaneously. In the harness below, \`#[kani::unwind(5)]\` bounds loop unrolling depth and \`kani::assume(final_idx < 13)\` restricts symbolic indices to the 13 valid CSI final bytes.

> **Note (Kani, CBMC, & SAT bit-blasting):** Kani lowers compiled Rust MIR (typed control-flow blocks) into CBMC, which bit-blasts integer math and slice bounds into Boolean logic circuits. A SAT solver then searches mathematically for any bit pattern that triggers a panic.

In the vapor-vt screen module, three \`#[kani::proof]\` harnesses verify the terminal screen model on 2×2 and 2×3 grids:

\`\`\`rust
${CODE_KANI_VT}
\`\`\`

Together with a proof that the scrollback cap holds under repeated line feeds, Kani verifies all 65,536 two-byte feeds and all 65,536 × 65,536 × 13 CSI parameter combinations (55.8 billion symbolic inputs). Across every combination, the screen never panics, cursor coordinates stay inside the grid, scrollback respects \`max_scrollback\`, and \`screen_epoch\` never decreases.

### Why formal tools are banned on vapor-tui

Seeing Kani verify 55 billion inputs in seconds tempts teams to mandate \`#[kani::proof]\` everywhere. Yielding to that temptation turns verification into theater.

Across Vapor, we exclude UI crates such as vapor-tui from Kani, Lean 4, and TLA+. The vapor-tui crate renders capacity gauges and sparklines via tiny-skia (32-bit float cubic Bezier math) and pulls in transitive PNG DEFLATE encoders (the png and flate2 crates). Bit-blasting 32-bit floating-point multipliers and Huffman tables into Boolean SAT clauses exhausts solver memory without catching layout regressions. Restricting formal proofs to the ~5% protocol and parser core keeps CI fast ([vapor commit b0be31a5](https://github.com/vaportown/vapor/commit/b0be31a5b94c6c5af4f860c9d2db4f1956910b96)).

## Code-enforced hygiene, visual journeys, and CI ratchets

Passing every state invariant leaves open visual, performance, supply-chain, and runtime-boundary regressions. Unreadable muted text on warm paper, colliding icons on a 320px phone, an unpinned GitHub Action, or a client bundle creeping from 112 kB to 350 kB all slip past unit tests.

The practical rule for coding agents is simple: **if a standard lives only in a markdown prompt or review checklist, a fast agent will eventually violate it.** Layer 4 and repository-wide automated gates turn those rules into code:

- **Code-enforced hygiene & supply-chain gates:** Across Vapor, \`scripts/verify-repo.sh\` fails CI if any pure crate imports async/network/PTY runtimes, if any GitHub Action is not pinned to a 40-hex commit SHA, or if a workflow omits top-level \`permissions:\`. \`cargo-deny\` (\`deny.toml\`) blocks vulnerability advisories, disallowed licenses, yanked crates, and wildcard dependencies, while integration tests invoke runtime self-checks such as \`PoolLedger::verify_invariants()\`.
- **Rendered visual journeys with ra:** \`ra check\` and \`ra walk\` boot browser viewports from 1440px desktops down to 320px phones, open menus, and measure WCAG contrast and horizontal overflow (scrollWidth <= innerWidth). In [vaportown commit dbeecddf](https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad), \`ra check\` caught narrow-screen glyph overlap and low-contrast code comments after unit tests passed. On macOS, [vapor-mac commit c540614f](https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94) pairs \`vapor doctor --json\` with offscreen native scenarios, and CI runs \`--legacy-menu-buttons\` as a negative control.
- **Parallel CI clocks under 40 seconds (and path-gating heavier specs):** On [vaportown #45](https://github.com/vaportown/vaportown/actions/runs/47447096335), ten Linux x86_64 jobs run concurrently and finish in 40s wall-clock (28s on [vaportown #40](https://github.com/vaportown/vaportown/actions/runs/47438293082)). TLA+ (2s) and Lean 4 (3s) finish inside the four DST shards (17s to 21s) and static build (36s). Unrelated PRs skip formal and macOS runners via path gating in 4s ([vapor-browser #20](https://github.com/vaportown/vapor-browser/actions/runs/47450894611)). As vapor's TLA+ suite grew to 25 files and 402 configs, its required mission and sync legs grew to 8 to 9 minutes when touched. Another 24 non-required deep state-space sets take 4 to 38 minutes, confirming why path gating and splitting PR-blocking models from deep suites are mandatory.
- **Specification and naming ratchets with vapor-spec:** Six Vapor repositories pin vapor-spec in CI (131 glossary terms and 1,249 behavioral statements in vaportown's pinned snapshot). It blocks retired-name regressions and validates \`spec[impl/verify/ref]\` citations on every pull request.
- **Enforced budget ratchets:** Latency, throughput, and binary limits in \`budgets.json\` fail CI on regression. The 6 µs p99 ceiling on route dispatch ratcheted down three times from 50 µs ([vapor commit b6d2dabc](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57)). When headroom exceeds 20%, the runner prints a ratchet hint so the bound tightens and performance gains lock in permanently.

### Enforced budget ratchets across Vapor CI

| Metric | Runner & sample denominator | Gate | Initial | Enforced | Measured | Receipt |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Web client gzip bundle | Vite prod · Linux x86_64 CI | ceiling | 350 kB | <= 130 kB | 112.74 kB | [vaportown 9e02c838](https://github.com/vaportown/vaportown/commit/9e02c8386fc65c572bc89906fae38d82db955fff) |
| Router \`route_dispatch\` p99 | Linux x86_64 release · n = 100 sessions | ceiling | 50 µs | <= 6 µs | 2.6-3.6 µs | [vapor b6d2dabc](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57) |
| \`vapor-vt\` ANSI throughput | Linux x86_64 release · mixed UTF-8/CSI | floor | 50 MB/s | >= 130 MB/s | 170 MB/s | [vapor b6d2dabc](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57) |
| Stripped \`vapor\` CLI binary | Linux x86_64 thin-LTO (2.31 MB macOS) | ceiling | 5.0 MB | <= 3.5 MB | 2.64 MB | [vapor b6d2dabc](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57) |
| \`VaporMacCore\` reducer p99 | Linux x86_64 Swift · n = 1,000 events | ceiling | 250 µs | <= 35 µs | 7.29 µs | [vapor-mac 2fc84676](https://github.com/vaportown/vapor-mac/commit/2fc846769d7a69f321737716b8e20523f93ccafa) |
| \`vapor-browser\` warm XCTest | macOS arm64 CI · Foundation core suite | ceiling | 15.0 s | <= 6.0 s | 3.34 s | [vapor-browser 8283ba14](https://github.com/vaportown/vapor-browser/commit/8283ba141cfe80db5538fa92c42b488200029de8) |

## Real-process simulation at the Layer 3 and Layer 4 seam

In December 2026 we reassessed our five-layer funnel by auditing [Tear](https://github.com/anomalyco/tear) (v0.3.1, MIT), Anomaly's multi-language toolkit for stateful model-based testing and property testing across TypeScript, Rust, and Swift. The audit exposed a concrete seam inside our own stack.

Our Layer 3 simulators run 20,000 multi-host ticks in under two seconds because they execute **zero-I/O pure cores** wired to hand-built virtual clocks and networks. Our Layer 4 integration tests run live workerd, \`node:sqlite\`, and PTYs, yet they execute **fixed scripted scenarios**. Between those two layers sits a distinct bug class: concurrent action interleavings across adapters, Unix sockets, SQLite transactions, and browser-to-Worker boundaries. Pure-core simulations never touch adapter glue, and scripted Layer 4 tests never explore arbitrary concurrent orderings.

Tear attacks that seam from the opposite architectural direction. Instead of isolating state machines from I/O, Tear runs unmodified applications across live processes and pushes ambient determinism below the process boundary using a **four-ring model**:

> **Note (Tear's four rings & TEAR_SHM):** Rings 0 to 2 handle ambient physics natively below the process through a shared 4 KiB \`TEAR_SHM\` page holding virtual time, PRNG counters, and virtual PIDs. Linux uses unshare namespaces, LD_PRELOAD, vDSO patching, seccomp traps, and RDTSC trapping. macOS uses DYLD_INSERT_LIBRARIES, Objective-C swizzling, and Seatbelt; Windows uses Detours, paired with stock V8, JavaScriptCore, Swift, and Chromium CDP flags. Ring 3 stays inside the host runtime solely for active scheduling, fault injection, and engine internals that bypass syscalls.

- **Active concurrency scheduling (PCT) and wire proxies:** Inside Ring 3, Tear drives concurrent rounds with uniform random or **Burckhardt PCT** (\`pct:depth\`) scheduling across fiber queues and its in-band network switch. For MySQL 8.4.3+, a wire proxy probes \`performance_schema\` locks to interleave SQL statements across live connections.
- **Step-framed choice tapes and multi-bug shrinking:** Our integer-seed simulators replay a 200-tick failure verbatim, leaving an engineer or agent to read the trace and isolate the trigger. Tear frames each step's choices and schedule deviations separately, then runs a 6-pass shrinker to collapse a long race into a 3-step reproducer. It also harvests up to four distinct secondary failures mid-shrink, serializes the counterexample into a \`tpbt1_\` replay token, and exports a standalone regression test.
- **One PBT core across three languages:** Tear compiles one I/O-free Rust PBT engine (tear-pbt-core) natively for Rust, to WebAssembly for TypeScript, and as a static C-ABI library for Swift (TearPBT), verified against 1,727 conformance fixtures.

> **Note (Burckhardt PCT scheduling):** Probabilistic Concurrency Testing picks \`d - 1\` random priority change points across concurrent threads or async fibers. For bugs of low scheduling depth \`d\`, PCT finds the failing interleaving with a mathematical lower bound on probability instead of waiting on uniform random coin flips.

Despite its repository summary mentioning code verification, Tear contains zero formal proofs, symbolic execution, SMT solvers, or exhaustive model checking. It is dynamic randomized and guided testing, so it complements TLA+, Everystate, Tamarin, Lean 4, and Kani rather than replacing them.

### Why we kept Tear as a reference design instead of a dependency

As with our earlier evaluation of Google's Anneal, we decided not to add Tear as a core dependency across Vapor repositories for four technical reasons:

1. **Pre-1.0 churn and narrow upstream CI:** Tear is at v0.3.1 and changes APIs directly without compatibility shims by design. Its GitHub Actions workflow runs only TypeScript host checks and Rust clippy on two Linux crates, leaving \`cargo test\`, Swift, macOS, Windows, and PBT conformance to local runs. Taking a required CI dependency on it across eight repositories would destabilize our merge pipeline.
2. **Runtime and storage mismatches:** Tear's TypeScript stateful tests require Bun on \`PATH\`, and its Cloudflare adapter emulates Workers and Durable Objects over \`bun:sqlite\` instead of running workerd. Its wire-level database gating targets MySQL 8.4.3+ rather than SQLite or Cloudflare D1.
3. **macOS platform asymmetry:** Vapor's desktop app, browser, and local daemon rely on Darwin, where native interposition is weaker than on Linux. macOS lacks Linux namespaces and seccomp, and SIP strips \`DYLD_INSERT_LIBRARIES\` from system and hardened-runtime binaries. Seatbelt relies on Apple's deprecated private \`sandbox_init()\`, and macOS Chromium rejects \`HeadlessExperimental.beginFrame\`.
4. **Zero-I/O cores stay non-negotiable:** Native OS shims pay off most when retrofitting I/O-coupled services without refactoring them. Vapor's pure cores already give us 20,000-tick simulations in under two seconds without OS-shim fragility, and they are the prerequisite for Lean 4, TLA+, Tamarin, and Kani.

### Four upgrades from our reassessment

Auditing Tear alongside our own repositories surfaced four upgrades we are folding into Vapor's verification stack:

1. **Step-framed shrinking for Layer 3 DST:** Add choice-tape framing and failure-identity shrinking onto vapor-sim and our TypeScript and Swift simulators so a failing multi-hundred-tick seed reduces to a minimal sequence and writes a pinned regression test.
2. **PCT scheduling alongside random seeds:** Add bounded-depth PCT scheduling to our multi-actor and async concurrency harnesses so low-depth races surface reliably in fewer trials.
3. **Closing remaining Layer 5 spec-to-code bridges:** Compile a Lean 4 differential oracle for vapor's Rust ranking and lease proofs (matching \`vaportown-oracle\` in vaportown) and migrate our remaining Python-restated TLA+ trace validators onto direct TLA+ checking like Everystate.
4. **Extending planted-bug checks to Layers 2 to 4:** Carry the mutation discipline we already enforce on TLA+, Tamarin, vapor-kernel, and our ra navigation journey (\`--legacy-menu-buttons\`) into simulation and property harnesses so every check is seen to fail. We are also tracking TearPBT as a candidate shrinking PBT engine for Swift once Tear stabilizes.

### Where these five layers stop

Formal models and deterministic simulations do not prove a program free of all defects, leaving three explicit boundaries:

- **External vendor TUI changes:** The terminal parser proves chunk invariance and false-swap resistance against current Claude Code, Codex, and Antigravity terminal layouts. When a provider redesigns its rate-limit banner or trust prompt, screen classifiers require updated fixture captures.
- **Bounded model-checking horizons:** TLC checks the in-place rotation spec at small constants (\`MaxLeaseToken = 4\`) and Kani verifies the screen model on 2×2 and 2×3 grids. Bugs that trigger only at larger buffer dimensions outside Lean-proven laws rely on randomized property tests with shrinking instead of exhaustive proof.
- **Adapter SQL and runtime seams:** Proving a pure state machine in the domain package or vapor-core does not prove a SQL query in the database package binds columns in order. Layer 4 exists specifically to test workerd and \`node:sqlite\` migrations without mocks.

Every specification, trace validator, Lean proof, and simulation suite above runs locally from a fresh checkout without cloud credentials:

\`\`\`bash
${CODE_RUN_LOCALLY}
\`\`\``;

export const POST_VERIFICATION: BlogPostDocument = {
  slug: "formal-verification-and-testing",
  title: "How we verify seven agent commits an hour in 40 seconds of CI",
  dek: "At seven merges an hour across eight repositories, manual diff review misses race conditions. A five-layer funnel from types to TLA+ catches them in 40 seconds.",
  category: "Verification",
  publishedAt: "2026-12-06",
  updatedAt: "2026-12-10",
  readingMinutes: 19,
  indexable: true,
  headings: [
    {
      id: "why-velocity-breaks-manual-qa",
      label: "Why agent velocity breaks example-based testing",
    },
    {
      id: "zero-io-cores-and-types",
      label: "Strong types and zero-I/O state cores",
    },
    {
      id: "property-based-testing",
      label: "Shrinking adversarial inputs with property tests",
    },
    {
      id: "deterministic-simulation",
      label: "Collapsing multi-machine chaos into one integer seed",
    },
    {
      id: "tla-model-checking",
      label: "Exhausting protocol races with DFS, TLA+, and trace checks",
    },
    {
      id: "lean-proofs-and-oracles",
      label: "Proving unbounded laws in Lean 4 without Mathlib",
    },
    {
      id: "kani-and-scope-bans",
      label: "Proving byte bounds in Kani and banning UI proofs",
    },
    {
      id: "ratchets-and-visual-journeys",
      label: "Code-enforced hygiene, visual journeys, and CI ratchets",
    },
    {
      id: "real-process-simulation-and-tear",
      label: "Real-process simulation at the Layer 3 and Layer 4 seam",
    },
  ],
  highlights: [
    "31 TLA+ specs (TLC + Everystate), 402 liar/witness configs, and Tamarin crypto proofs",
    "25 zero-sorry, zero-Mathlib Lean 4 theorems + CLI differential oracle",
    "49 Rust proptest blocks, 49 fast-check suites, and 20,000-tick DST in under 2 seconds",
    "Reassessment of anomalyco/tear: 4-ring determinism, step-framed shrinking, and PCT scheduling",
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "Gemini 4 Neon adversarial verification audit",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-10",
  },
  markdownBody: VERIFICATION_MARKDOWN_BODY,
  renderBody: () => (
    <>
      <p>
        When a coding agent writes both a feature and its three example unit
        tests, both share the model's blind spots. The pull request turns green,
        and the bug ships anyway. A double-clicked button charges twice, a
        mobile tab drops offline edits on wake, or a batch insert crashes on row
        101.
      </p>
      <p>
        That risk multiplies when parallel agents merge code all day. During the
        32-hour build in <a href="/buildlog">/buildlog</a>, agents landed{" "}
        233 commits across eight Vapor repositories (323,155 insertions and
        54,448 deletions, or 7.2 merges per hour). Across Rust, Swift,
        TypeScript, and SQLite, manual diff review misses rare harness-handoff
        races and multi-byte characters split across kernel reads.
      </p>
      <p>
        Most engineering teams skip formal verification for sound practical
        reasons. Heavy theorem provers stall everyday refactors, stretch CI from
        two minutes to forty, and leave behind academic specifications that
        drift away from production code within months.
      </p>
      <p>
        The flip side is what makes agent velocity work: coding agents are
        unusually effective at iterating against crisp, automated, adversarial
        feedback. Give an agent a compile error, a 3-byte shrunk counterexample,
        or a single simulation seed that replays a multi-host race in
        milliseconds, and it usually lands the exact fix on the first try.
        Strong verification is not a speed bump for agents; it is what makes
        high velocity safe.
      </p>
      <p>
        Vapor treats verification as a strict wall-clock budget where every
        check pays for its runtime. Local Rust workspace tests finish in under
        five seconds, and ten-job Linux CI runs finish in 28 to{" "}
        40 seconds (
        <a
          href="https://github.com/vaportown/vaportown/actions/runs/47438293082"
          target="_blank"
          rel="noreferrer"
        >
          vaportown #40
        </a>{" "}
        and{" "}
        <a
          href="https://github.com/vaportown/vaportown/actions/runs/47447096335"
          target="_blank"
          rel="noreferrer"
        >
          vaportown #45
        </a>
        ). Unrelated UI or docs pull requests skip formal and macOS runners via
        path gating in 4 to 7 seconds (
        <a
          href="https://github.com/vaportown/vapor-browser/actions/runs/47450894611"
          target="_blank"
          rel="noreferrer"
        >
          vapor-browser #20
        </a>
        ).
      </p>

      <TakeawayCard
        id="takeaway-verification"
        title="Catch agent bugs before merge without a 40-minute CI pipeline."
        items={[
          <>
            Strong types and zero-I/O cores catch illegal states in under a
            second and let parallel agents work without stepping on each other.
          </>,
          <>
            Property tests and seeded simulations turn flaky edge cases into
            shrunk reproducers and single-seed replays agents can fix in one
            turn.
          </>,
          <>
            Saving explicit-state DFS, TLA+, Lean 4, and Kani for the ~5%
            critical core keeps fast formal CI jobs under four seconds and
            bridges every spec back to real code.
          </>,
        ]}
      />

      <SectionHeading id="why-velocity-breaks-manual-qa">
        Why agent velocity breaks example-based testing
      </SectionHeading>
      <p>
        A traditional unit test checks one scenario its author pictured while
        writing the function. You pass <code>"alice@example.com"</code> into an
        email parser, assert it returns Ok, pass an empty string to check the
        error branch, and move on. When the same engineer or agent writes both
        the code and the examples, both share the same blind spots: neither
        tests an unescaped control byte or an expired harness lock (lease
        token).
      </p>
      <p>
        Across Vapor's 30 build targets (8 Rust crates, 12 TypeScript packages
        and apps, and 10 Swift/C targets across eight repositories), those blind
        spots compound across process and machine boundaries:
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-pty" term="PTY (pseudo-terminal)" number={1}>
            An operating-system byte pipe pairing a terminal app (Ghostty,
            iTerm2, or Superlogical's Rex) with a CLI process (
            <code>claude</code> or <code>codex</code>). Keystrokes flow in; text
            and escape codes flow out.
          </MarginNote>
        }
      >
        <ul>
          <li>
            <strong>Terminal byte streams (vapor-vt):</strong> Inside a{" "}
            <MarginTerm noteId="mn-pty" number={1}>
              pseudo-terminal (PTY)
            </MarginTerm>
            , kernel <code>read()</code> syscalls slice escape sequences and
            four-byte UTF-8 glyphs at arbitrary byte offsets. Meanwhile,{" "}
            <code>vapord</code> classifies whether Claude Code, Codex, or
            Antigravity hit a quota limit.
          </li>
          <li>
            <strong>In-place session rotation (vapor-core):</strong> When a
            harness hits a rate limit inside Superlogical's Rex app or any macOS
            or Linux terminal, vapord boots a backup harness in a hidden shadow
            PTY. Your original session stays open while quota windows reset,
            transcripts advance, or you type keystrokes mid-handoff.
          </li>
          <li>
            <strong>
              Multi-device sync and leases (vaportown and vapor-mac):
            </strong>{" "}
            Laptops sleep with active lease tokens, and plugins emit bursts of
            edits under skewed clocks. Phones stay offline for weeks past the
            server's garbage-collection watermark (the oldest sync sequence
            number kept before history compaction).
          </li>
        </ul>
      </ProseWithNote>

      <p>
        Instead of running one heavy tool everywhere, we route changes through a
        five-layer funnel. Sub-second compiler checks cover 100% of targets
        (30/30). Exhaustive formal proofs touch roughly 5% of source lines
        across 5/30 critical state and parser kernels where a single bug would
        kill live work or corrupt auth state.
      </p>

      <VerificationFunnelExplorer />

      <h3>How the verification tools differ at a glance</h3>
      <p>
        Engineers who have not worked with formal methods often hear PBT, DST,
        DFS, TLA+, Lean, and Kani lumped together as one fuzzy category. Each
        one answers a distinct question and covers a different input space:
      </p>

      <TufteScrollTable>
        <table className="vb-table">
          <caption>
            Field guide to every verification technique used across Vapor: what
            it checks, its input space, what it runs on, and where it pays off.
          </caption>
          <thead>
            <tr>
              <th scope="col">Technique</th>
              <th scope="col">What it checks</th>
              <th scope="col">Coverage</th>
              <th scope="col">Runs on</th>
              <th scope="col">Best used for</th>
            </tr>
          </thead>
          <tbody>
            {TECHNIQUE_CHEAT_SHEET.map((row) => (
              <tr key={row.technique}>
                <td>
                  <strong>{row.technique}</strong>
                </td>
                <td>{row.checks}</td>
                <td>{row.coverage}</td>
                <td>{row.runsOn}</td>
                <td>{row.bestFor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TufteScrollTable>

      <SectionHeading id="zero-io-cores-and-types">
        Strong types and zero-I/O state cores
      </SectionHeading>
      <p>
        Every deeper verification layer shares two prerequisites:{" "}
        <strong>make invalid states unrepresentable</strong> at compile time,
        and <strong>isolate pure state machines from I/O</strong>. You cannot
        exhaustively test a state machine if every branch opens a TCP socket,
        queries the OS clock, or spawns a child process.
      </p>
      <p>
        Layer 1 enforces a hard architectural boundary across all eight
        repositories. Core packages (vapor-proto, vapor-core, vapor-vt,
        @vaportown/domain, and VaporMacCore) are pure state machines driven by
        data structs and swappable clock, random-number, and crypto interfaces.
        Freezing those contracts first also lets parallel coding agents work
        across adapters and UI simultaneously without merge conflicts. In the
        vapor repository, <code>scripts/verify-repo.sh</code> inspects{" "}
        <code>cargo metadata</code> and fails CI if async I/O, HTTP, or PTY
        crates (<code>tokio</code>, <code>axum</code>, <code>reqwest</code>, or{" "}
        <code>portable-pty</code>) ever enter the three Rust core crates (
        <a
          href="https://github.com/vaportown/vapor/commit/1f734b17880010cb84b2e0562cd03eb54c219495"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit 1f734b17
        </a>
        ).
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-unrepresentable"
            term="Make invalid states unrepresentable"
            number={2}
          >
            Parse untrusted bytes, JSON, or flags at the edge into narrow domain
            types ("parse, don't validate"). If a type cannot hold a negative
            quota or a half-initialized lease, neither a human nor an agent can
            construct one downstream.
          </MarginNote>
        }
      >
        <p>
          Within those pure cores, we push bugs from runtime into the compiler
          so{" "}
          <MarginTerm noteId="mn-unrepresentable" number={2}>
            invalid states are unrepresentable
          </MarginTerm>
          , using ordinary Rust and TypeScript types rather than exotic type
          machinery:
        </p>
      </ProseWithNote>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-bps"
            term="Basis points & fixed-point math"
            number={3}
          >
            One basis point equals 0.01%, so 10,000 basis points represent
            100.00% without decimals. Scaling scores by 10^12 in 128-bit
            integers prevents floating-point NaN bugs and rounding cycles where
            A beats B, B beats C, yet C beats A.
          </MarginNote>
        }
      >
        <ul>
          <li>
            <strong>Domain newtypes:</strong> Identifiers and units use distinct
            single-field structs over integers and strings, including{" "}
            <code>LeaseToken</code>, <code>SwapEpoch</code> (the handoff
            counter), <code>HostId</code>, <code>SessionId</code>, and{" "}
            <MarginTerm noteId="mn-bps" number={3}>
              BasisPoints
            </MarginTerm>
            . Swapping two <code>u64</code> arguments fails at compile time
            instead of corrupting a lease table at runtime.
          </li>
          <li>
            <strong>Closed state enums:</strong> Lifecycle states like{" "}
            <code>RotationPhase</code> (
            <code>
              Running | StagingReplacement | AwaitingAdmission |
              ConfirmingOriginal | SwappingInPlace | Withdrawing
            </code>
            ) and <code>OscStatus</code> (
            <code>Idle | Working | Blocked | Done | Error</code>) attach
            state-specific transitions directly to closed variants and force
            exhaustive <code>match</code> handling. Adding a new phase lights up
            every call site immediately.
          </li>
          <li>
            <strong>Fixed-point integer scoring:</strong> Account pool ranking
            uses <code>u128</code> and <code>i128</code> fixed-point arithmetic
            scaled by 10^12 instead of IEEE-754 floating-point numbers,
            guaranteeing deterministic sort order across architectures.
          </li>
        </ul>
      </ProseWithNote>

      <p>
        Every build target also compiles under strict checks. TypeScript runs{" "}
        <code>tsc -b</code> with strict null checks, Rust runs{" "}
        <code>cargo clippy --workspace --all-targets -- -D warnings</code>, and
        Swift treats warnings as errors. Turning on strict TypeScript gates in
        vapor-diagrams (
        <a
          href="https://github.com/vaportown/vapor-diagrams/commit/31705f3c40b5afdc0879e1111d16865f5ab628b7"
          target="_blank"
          rel="noreferrer"
        >
          commit 31705f3c
        </a>
        ) caught a nonexistent <code>edges</code> property that runtime
        JavaScript tests had missed.
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-rust-ghost" term="Why stable Rust" number={4}>
            Nightly-only Rust proof compilers (Verus, Flux, and Creusot) pin
            nightly rustc builds and add ghost variables (compile-time proof
            annotations) to structs. That extra ceremony slows ordinary edits
            across crates that do not need mathematical proof.
          </MarginNote>
        }
      >
        <p>
          Keeping runtime crates on{" "}
          <MarginTerm noteId="mn-rust-ghost" number={4}>
            stable Rust
          </MarginTerm>{" "}
          lets coding agents refactor structs at full speed while standalone
          Lean 4, TLA+, and bounded Kani suites verify core invariants
          externally.
        </p>
      </ProseWithNote>

      <SectionHeading id="property-based-testing">
        Shrinking adversarial inputs with property tests
      </SectionHeading>
      <p>
        Property-Based Testing (PBT) replaces hand-picked input examples with
        universal laws paired with an automated adversary.
      </p>
      <p>
        Example tests couple <em>what must be true</em> to{" "}
        <em>which inputs the author remembered to test</em>. PBT decouples the
        two: instead of asserting <code>parse("hello") == "hello"</code>, you
        write a rule that holds for <strong>every</strong> valid input. For a
        terminal parser, chopping a byte stream into arbitrary slices must yield
        the same screen as feeding the whole buffer. Across 49 proptest blocks
        in 41 Rust files and 49 fast-check suites in TypeScript, generators
        synthesize empty slices, emoji, control codes, <code>u16::MAX</code>{" "}
        coordinates, and 400-row SQL batches. When a generated input breaks an
        assertion, a <strong>shrinker</strong> deletes bytes and lowers integers
        until it isolates the smallest counterexample, giving an agent a minimal
        reproducer it can fix in a single turn.
      </p>
      <p>
        Where a simple reference model or compiled formal specification exists,
        PBT also powers <strong>differential testing</strong>: feeding identical
        randomized inputs to both the production code and the independent
        oracle, and asserting identical outputs on every step. Beyond{" "}
        <code>vaportown-oracle</code> below, the vapor-trail parity fuzzer runs
        synthetic and mutated coding transcripts step by step against both the
        Rust <code>trail</code> binary and the Python Trail reference, comparing
        every SQLite table and CLI exit code.
      </p>

      <h3>Byte-chunk invariance and false-swap resistance in vapor-vt</h3>
      <ProseWithNote
        note={
          <MarginNote
            id="mn-ansi-escapes"
            term="CSI & OSC escape sequences"
            number={5}
          >
            In-band terminal control codes mixed into text output. CSI (
            <code>ESC [</code>) moves cursors, erases lines, and sets colors.
            OSC (<code>ESC ]</code>) updates window titles, wraps clickable OSC
            8 links, and emits OSC 7501 agent status frames.
          </MarginNote>
        }
      >
        <p>
          When an agent runs inside a PTY, the OS kernel delivers output in
          unpredictable <code>read()</code> chunks. A three-byte UTF-8 box glyph
          (■), a curly apostrophe (’), or{" "}
          <MarginTerm noteId="mn-ansi-escapes" number={5}>
            CSI and OSC escape sequences
          </MarginTerm>{" "}
          like <code>\x1b[12;34H</code> and OSC 7501 can split across two{" "}
          <code>read()</code> calls.
        </p>
      </ProseWithNote>

      <p>
        In the vapor-vt property tests, proptest generates composite streams
        mixing raw bytes, CJK text, prompt glyphs, CSI commands, and OSC 7501
        frames. Each stream feeds into two screen instances, one whole and one
        sliced into cycling 1 to 16 byte chunks:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor/crates/vapor-vt/tests/proptest_vt.rs"
        code={CODE_PROPTEST_VT}
      />

      <p>
        A second suite for the screen readers prevents false harness swaps. When
        a coding agent debugs a test or reads logs, it frequently prints quoted
        text containing <code>Usage limit reached</code>. Grepping the screen
        buffer for rate-limit text would rotate your harness whenever an agent
        quoted an error log. The property suite proves two paired rules. First,
        every rate-limit banner fixture <strong>is</strong> detected when drawn
        at the active bottom of the terminal, confirming the generator produces
        real limit screens. Second, placing up to 40 rate-limit and folder-trust
        lines <strong>above</strong> a live prompt composer (❯) never classifies
        the session as rate-limited.
      </p>
      <p>
        Property generators also catch injection bugs that code reviewers
        overlook. In{" "}
        <a
          href="https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit 45ae6cc8
        </a>
        , proptest generated non-printing C0 and C1 control bytes (ESC, BEL, and
        U+009C) inside OSC 8 terminal hyperlink labels. Those bytes broke out of
        the hyperlink escape sequence in vapor-tui, prompting{" "}
        <code>sanitize_osc8_field</code>.
      </p>

      <h3>Catching Cloudflare D1's 100-parameter ceiling</h3>
      <ProseWithNote
        note={
          <MarginNote
            id="mn-d1"
            term="Cloudflare D1 parameter cap"
            number={6}
          >
            Cloudflare D1 is managed edge SQLite for Workers. Each prepared SQL
            statement accepts at most 100 bound <code>?</code> parameters.
            Inserting twelve 10-column rows (120 parameters) throws a runtime
            error unless split into chunks.
          </MarginNote>
        }
      >
        <p>
          Example tests miss database limits because hand-written fixtures are
          small. A unit test inserting three rows with ten columns binds 30 SQL
          parameters and passes, whereas twelve rows hit{" "}
          <MarginTerm noteId="mn-d1" number={6}>
            Cloudflare D1's 100-bound-parameter ceiling
          </MarginTerm>{" "}
          in production.
        </p>
      </ProseWithNote>

      <p>
        In the D1 property test, fast-check checks <code>chunkRowsForD1</code>{" "}
        across 300 random batch shapes from 0 to 400 rows and 1 to 100 columns
        per row:
      </p>

      <CodeBlock
        lang="ts"
        title="vaportown/tests/pbt/boundaries-pbt.test.ts"
        code={CODE_FASTCHECK_D1}
      />

      <p>
        Generator distributions matter whenever floating-point math enters a
        test. Default IEEE-754 <code>fc.double()</code> generators sample
        uniformly across 64-bit bit patterns instead of uniformly across the
        number line. Half of all IEEE-754 floats carry negative binary exponents
        between -1022 and -1, packing half of naive bit draws into tiny
        fractions near 0. In the seascape simulation property test, we map
        integer draws uniformly across [0, 1] so every hour of the 24-hour solar
        and tidal cycle receives equal testing.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-hlc-crdt"
            term="HLCs, CRDTs, & fencing tokens"
            number={7}
          >
            Hybrid Logical Clocks (HLCs) pair wall-clock milliseconds with a
            counter so skewed clocks preserve edit order. Conflict-Free
            Replicated Data Types (CRDTs) merge concurrent edits to identical
            state regardless of arrival order. Monotonic fencing tokens reject
            delayed writes carrying an older lease number.
          </MarginNote>
        }
      >
        <p>
          Companion suites for sync and quota limits check multi-device sync
          envelopes across forward, reversed, Fisher-Yates shuffled, and
          duplicated batches. Every permutation converges through{" "}
          <MarginTerm noteId="mn-hlc-crdt" number={7}>
            HLCs, CRDTs, and monotonic fencing tokens
          </MarginTerm>{" "}
          while rejecting stale worker writes (<code>fence &lt; highFence</code>
          ).
        </p>
      </ProseWithNote>

      <SectionHeading id="deterministic-simulation">
        Collapsing multi-machine chaos into one integer seed
      </SectionHeading>
      <p>
        Property tests typically exercise single-process parsers and reducers in
        isolation, while distributed bugs hide in{" "}
        <strong>long-lived, stateful message interleavings</strong> across
        machines and simulated time. Picture three workstations sharing eight
        harnesses while packets drop and a laptop wakes from sleep with an
        expired 120-second lease. At the same moment, a backup harness hits a
        quota wall during boot while you type mid-swap.
      </p>
      <p>
        Testing those races with containers and 500ms sleep timers yields
        ten-minute test suites that fail non-deterministically once a week, and
        coding agents cannot debug flaky tests. Deterministic Simulation Testing
        (DST), popularized by FoundationDB and TigerBeetle, replaces wall-clock
        sleeps, OS sockets, and system entropy with virtual clocks and seeded
        pseudo-random number generators (PRNGs).
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-prng" term="Seeded PRNGs" number={8}>
            A pseudo-random number generator initialized from one integer (such
            as seed 171) produces the identical number sequence everywhere. That
            sequence replays the same packet drops, virtual clock jumps, and
            byte splits on demand.
          </MarginNote>
        }
      >
        <p>
          Each runtime in Vapor pairs a virtual clock with an explicit{" "}
          <MarginTerm noteId="mn-prng" number={8}>
            deterministic PRNG
          </MarginTerm>
          . Rust's simulator uses <code>ChaCha8Rng</code> and a simulated clock
          backed by an atomic 64-bit counter, while Swift's suites (vapor-mac,
          vapor-browser, and the Claude reset plugin) use{" "}
          <code>SplitMix64</code>. TypeScript's suites use a seeded 32-bit
          linear congruential generator for multi-device sync and Mulberry32 for
          auth.
        </p>
      </ProseWithNote>

      <p>
        Driving every scheduling choice, packet drop, clock jump, and byte read
        from one integer seed buys three properties:
      </p>
      <ol>
        <li>
          <strong>Zero idle waiting:</strong> Advancing a virtual clock by 31
          days is one integer addition (<code>clock_ms += 2_678_400_000</code>).
          Twenty thousand multi-host ticks execute in memory in under two
          seconds.
        </li>
        <li>
          <strong>Omniscient invariant checks:</strong> All simulated hosts step
          inside one single-threaded process, so the runner checks global
          invariants across every node, lease table, and terminal buffer after
          every tick.
        </li>
        <li>
          <strong>Single-seed replay &amp; regression-first fixes:</strong> When
          CI shard 3 fails on seed 171, running{" "}
          <code>DST_SEED=171 npm run test:dst</code> locally replays the exact
          failure step for step in milliseconds. Every bug fix across Vapor pins
          the failing seed or shrunk test <em>before</em> touching production
          code, preventing an agent from papering over a race by weakening an
          assertion.
        </li>
      </ol>
      <p>
        In the vapor-sim crate, <code>FaultConfig::aggressive()</code> models a
        three-host session mesh (mac-laptop, mac-mini, and linux-dev) competing
        over eight harnesses (
        <a
          href="https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit 55df16db
        </a>
        ). Simultaneous faults inject 18% RPC drops, 15% 1..180s clock jumps,
        22% replacement boot limits, 25% mid-swap typing, and 85% 1..7 byte
        fragmentation. Running 100 seeds × 200 ticks (20,000 mesh ticks)
        finishes in under two seconds in release builds, and a companion DST
        chaos suite drives live <code>SimWorld</code> rotations straight into{" "}
        <code>vapor-tui</code> while firing seeded keystrokes and resizing down
        to 8×4 terminal frames. On vapor-mac, VaporMacCore runs a 500 seeds × 50
        steps = 25,000 reducer simulation directly on Linux CI.
      </p>
      <p>
        In the multi-device sync simulation, Mac (0ms), Linux (-1200ms skew),
        and iPhone (+950ms skew) clients sync through SQLite and{" "}
        <code>UserPoolDO</code> (each account's single-threaded Cloudflare
        Durable Object coordinator). Mid-run, the Linux client floods 520{" "}
        <code>plugin:runaway</code> operations, tripping the 500-op
        per-namespace quota while proving the Mac's core workspace edit commits
        unimpeded. The iPhone then disconnects for +31 days past the
        garbage-collection watermark, reconnects via snapshot fallback, and
        satisfies <code>assert.deepEqual(iphoneState, macState)</code>. Across
        vaportown, 250 multi-fault seeds run across four parallel Linux CI
        shards in 17 to 21 seconds.
      </p>

      <SectionHeading id="tla-model-checking">
        Exhausting protocol races with DFS, TLA+, and trace checks
      </SectionHeading>
      <p>
        Deterministic simulation samples thousands of paths quickly, yet random
        walks remain probabilistic. When a state corruption bug requires four
        low-probability events to fire in one exact order, 20,000 random ticks
        can miss the sequence.
      </p>
      <p>
        Exhaustive model checking closes that gap by visiting{" "}
        <strong>every reachable state</strong> within small finite bounds. You
        do not always need a heavy external toolchain to start.
      </p>

      <h3>Starting small: a 10-line explicit-state DFS explorer</h3>
      <ProseWithNote
        note={
          <MarginNote id="mn-dfs" term="Explicit-state DFS" number={9}>
            Depth-First Search over a protocol's finite state graph. Starting
            from an initial state, a tiny loop explores every legal transition
            while recording visited states in a set, giving TLA+-style exhaustive
            checking in &lt;50ms when a protocol is small.
          </MarginNote>
        }
      >
        <p>
          For small bounded protocols with tens or hundreds of states, a
          ten-line{" "}
          <MarginTerm noteId="mn-dfs" number={9}>
            depth-first search (DFS)
          </MarginTerm>{" "}
          written in your repository's own language checks every reachable state
          in milliseconds, with zero Java runtime or new syntax to learn. In{" "}
          <code>vaportown/specs/protocols/relay-admission.mjs</code>, a 59-line
          Node script pops states from a stack, deduplicates visited states in a{" "}
          <code>Set</code>, and asserts invariants across all 63 Durable Object
          relay states in under 50ms: 38 out-of-order Stripe billing states (
          <code>captured &gt;= stored</code>), 4 pairing states, and 21 R2/D1
          sync states:
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="js"
        title="vaportown/specs/protocols/relay-admission.mjs"
        code={CODE_DFS_RELAY}
      />

      <h3>Scaling up to TLA+ and TLC for multi-phase protocols</h3>
      <p>
        When a protocol spans multiple interacting actors, queues, and temporal
        step properties, <strong>TLA+ (Temporal Logic of Actions)</strong> and
        its model checker, <strong>TLC</strong>, act like a chess endgame
        tablebase for concurrent state machines. You declare state variables,
        atomic transitions, <strong>safety invariants</strong> that hold in
        every reachable state, and <strong>temporal step properties</strong>{" "}
        governing allowed <code>x</code> to <code>x'</code> transitions. Within
        small finite bounds (2 queued prompts, 3 swap epochs, and 4 lease
        tokens), TLC checks <strong>every reachable interleaving</strong> and
        prints the shortest counterexample trace.
      </p>
      <p>
        Across the Vapor suite, the original six TLA+ specifications have grown
        to <strong>31 TLA+ specs</strong> paired with the 63-state relay DFS
        explorer and <strong>Tamarin Prover</strong> cryptographic proofs:
      </p>
      <ol>
        <li>
          <strong>In-place rotation:</strong> Checks in-place PTY harness
          rotation across seven phases (running through swapping_in_place and
          withdrawing).
        </li>
        <li>
          <strong>Pool leases:</strong> Checks <code>NoDoubleLease</code> and{" "}
          <code>FencingMonotonic</code> so a laptop waking from sleep with stale
          token 1 cannot overwrite or decrement a session owned by token 2.
        </li>
        <li>
          <strong>Authentication protocol and relay admission:</strong> Checks
          that magic links are single-use, revoked sessions never rotate, and
          passkey counters only increase, paired with the 63-state DFS relay
          explorer above.
        </li>
        <li>
          <strong>Browser session:</strong> Checks that a stale reference is
          never acted on (an agent click targeting element <code>@e1</code>{" "}
          from page snapshot version 2, passed as <code>--epoch 2</code>, fails
          closed once navigation advances the tab to epoch 3) and that profiles
          stay isolated.
        </li>
        <li>
          <strong>Engram execution:</strong> Checks that confirmed writes are
          safe and that no write is dispatched twice (
          <code>sends &lt;= 1</code>), holding an indeterminate crash fence
          until DOM or API read-back verifies whether an interrupted write
          landed.
        </li>
        <li>
          <strong>Reset claim:</strong> Checks that the journal is written
          before the click, proving every clicked reset was logged to disk first
          (<code>clicked \subseteq journal</code>), alongside at-most-once
          reset per window.
        </li>
        <li>
          <strong>
            Mission actors, device sync, notifications, DJ sessions, and Tamarin
            crypto:
          </strong>{" "}
          Thirteen mission specs cover actor claims, batching, and carries. Nine
          sync specs cover group chains, recovery, clock repair, and file
          garbage collection. One notification spec and two Everystate DJ
          session specs (DJ session ownership and dual-deck transitions)
          complete the 31 TLA+ models. Three Tamarin Prover models verify device
          join MACs, group epoch sealing, and recovery key domain separation
          against a symbolic Dolev-Yao network adversary.
        </li>
      </ol>
      <p>
        Every formal model also runs{" "}
        <strong>mutation checks ("liars" and witnesses)</strong>: across vapor,
        402 TLA+ config files pair reachability witnesses with intentionally
        broken guard mutants that must fail TLC. Tamarin's check script and the
        vapor-kernel and vapor-device rule-disable tests apply the same rule: if
        turning off a guard leaves CI green, the test suite is not checking that
        rule.
      </p>

      <h3>Anatomy of NoStaleOriginalStop and KeepTypedReplacement</h3>
      <p>
        Consider the race window during an in-place terminal swap. Child A hits
        a provider usage limit, so vapord leases Harness B and boots Shadow
        Child B in a hidden PTY. Booting Child B and waiting for its prompt
        composer takes roughly two seconds. At 1.9 seconds, Child A's quota
        window can reset or emit delayed output, or you can type into Shadow
        Child B before the swap aborts.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-tla-syntax"
            term="Reading TLA+ notation"
            number={10}
          >
            Key TLA+ symbols here: <code>/\</code> means AND and{" "}
            <code>~</code> means NOT. <code>#</code> means not-equal and{" "}
            <code>=&gt;</code> means implies. <code>\subseteq</code> means
            subset and <code>\cup</code> means union. Primed names like{" "}
            <code>phase'</code> denote the next state, and{" "}
            <code>UNCHANGED</code> holds listed variables constant.
          </MarginNote>
        }
      >
        <p>
          <MarginTerm noteId="mn-tla-syntax" number={10}>
            The in-place rotation spec
          </MarginTerm>{" "}
          interposes a mandatory <code>confirming_original</code> re-check phase
          immediately before stopping Child A (
          <a
            href="https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31"
            target="_blank"
            rel="noreferrer"
          >
            vapor commit 65a41845
          </a>
          ), enforcing three safety invariants across every reachable state.
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="text"
        title="vapor/specs/InPlaceRotation.tla"
        code={CODE_TLA_ROTATION}
      />

      <RotationStateBridgeFigure />

      <h3>Closing the disconnected-spec gap with trace validation</h3>
      <p>
        The classic failure mode of TLA+ in production is the{" "}
        <strong>disconnected spec</strong>. An author checks a TLA+ model in
        January, and in March a refactor changes the Rust <code>match</code>{" "}
        arms without updating the spec. Both CI jobs stay green while live
        sessions break.
      </p>
      <p>
        We close that gap with two trace-checking mechanisms. Production Rust
        (the in-place rotation step function in vapor-core) and production Swift
        (the browser session ledger in vapor-browser) emit structured JSONL
        trace events recording the step, phase before and after, swap epoch,
        active and pending leases, queued count, and input during simulation
        runs. Inside <code>cargo test</code> and <code>swift test</code>, Python
        trace validators replay every emitted step against the transition guards
        and safety invariants. Hand-maintained Python validators can still drift
        from the TLA+ file. For our newer DJ session specs (DJ session ownership
        and dual-deck transitions), we switched to <strong>Everystate</strong>,
        which verifies recorded JavaScript traces directly against the TLA+
        specification alongside <code>Without*.cfg</code> guard mutants.
      </p>

      <SectionHeading id="lean-proofs-and-oracles">
        Proving unbounded laws in Lean 4 without Mathlib
      </SectionHeading>
      <p>
        TLA+ and DFS explorers check every reachable state inside{" "}
        <strong>small finite bounds</strong> (<code>MaxLeaseToken = 4</code>).
        Arithmetic edge cases, comparator cycles, or conservation bugs that
        surface only at token 50,000 or 9,999 basis points need{" "}
        <strong>unbounded</strong> proof.
      </p>
      <p>
        Interactive theorem provers like <strong>Lean 4</strong> close that
        horizon by proving laws across{" "}
        <strong>all possible inputs forever</strong>: every natural number,
        every list length, and every basis-point tuple simultaneously. Instead
        of enumerating states, you write a pure functional specification and
        construct a deductive mathematical proof by induction and case analysis
        that Lean's small kernel checks from axioms.
      </p>
      <p>
        Across vapor and vaportown, <strong>25 Lean 4 theorems</strong> compile
        with zero <code>sorry</code> placeholders (Lean's keyword for an
        unproven assumption):
      </p>
      <ul>
        <li>
          <strong>Ranking (13 theorems):</strong> Proves that{" "}
          <code>rankLt</code> and <code>rankLe</code> form a consistent total
          order on rank keys: no account outranks itself, rankings never cycle,
          and every pair is comparable. Passing a non-transitive comparator into
          Rust's <code>slice::sort_by</code> can panic or produce
          input-order-dependent rankings. Lean also proves{" "}
          <code>demoted_always_after_healthy</code> (under 9,000 basis points,
          or under 90% 5-hour usage, strictly outranks 9,000 bp and above) and{" "}
          <code>spare_beats_short</code>.
        </li>
        <li>
          <strong>Leases (6 theorems):</strong> Proves that acquiring a lease
          keeps tokens unique, that releasing a live token decrements active
          sessions by 1 (releasing an expired or duplicate token is a no-op),
          and that the frontier cap is preserved.
        </li>
        <li>
          <strong>Authentication (6 theorems):</strong> Proves single-use magic
          links, monotonic session rotation, and passkey replay rejection across
          unbounded command sequences.
        </li>
      </ul>

      <h3>Differential testing against vaportown-oracle</h3>
      <ProseWithNote
        note={
          <MarginNote
            id="mn-lean-oracle"
            term="Lean 4 & differential oracles"
            number={11}
          >
            Lean 4 is both an interactive theorem prover and a compiled
            functional language. Compiling the proven Lean state machine into a
            standalone CLI binary lets property tests compare random inputs
            against production TypeScript step for step.
          </MarginNote>
        }
      >
        <p>
          Where trace validation connects TLA+ to Rust, a{" "}
          <MarginTerm noteId="mn-lean-oracle" number={11}>
            differential oracle
          </MarginTerm>{" "}
          named <code>vaportown-oracle</code> (built from the proven Lean model
          with <code>lake build</code>) connects our authentication
          specification directly to production TypeScript. Instead of trusting
          that the TypeScript rewrite matches the proof, we run both side by
          side on the same inputs and require identical results.
        </p>
      </ProseWithNote>

      <p>
        In the auth property test, fast-check generates 40 random command
        histories of up to 30 magic-link, passkey, rotation, and revocation
        steps each. Each run steps the TypeScript state machine, pipes the same
        tab-separated history to vaportown-oracle over stdin and stdout, and
        asserts identical outcomes:
      </p>

      <CodeBlock
        lang="ts"
        title="vaportown/tests/pbt/auth-pbt.test.ts"
        code={CODE_LEAN_ORACLE}
      />

      <p>
        We also evaluated Google's Anneal (which proves Rust code directly
        against Lean specifications) in December 2026 and chose not to adopt it
        yet: its alpha rejects the structs and strings our ranking and lease
        code depend on, so the Lean models stay hand-written and bridged to
        production code via differential testing until direct Rust-to-Lean
        checking matures.
      </p>

      <h3>Why we ban Mathlib</h3>
      <p>
        Lean 4 CI jobs that take ten minutes almost always spend that time
        fetching or compiling Mathlib, Lean's sprawling mathematics archive
        covering topology and Galois theory. Protocol invariants need only
        natural numbers, integers, lists, options, <code>simp</code> (equational
        rewriting), and <code>omega</code> (Lean's built-in solver for linear
        integer inequalities), all of which ship in the standard toolchain.
        Banning Mathlib keeps cold builds around ten seconds and cached CI runs
        at <strong>3 seconds</strong> (
        <a
          href="https://github.com/vaportown/vaportown/actions/runs/47447096335"
          target="_blank"
          rel="noreferrer"
        >
          vaportown #45
        </a>
        ).
      </p>

      <SectionHeading id="kani-and-scope-bans">
        Proving byte bounds in Kani and banning UI proofs
      </SectionHeading>
      <p>
        Specifications and differential oracles guard state transitions, while
        low-level Rust parsers face memory and arithmetic hazards inside the
        implementation itself: <code>usize</code> underflows, out-of-bounds
        slice indexing, and integer overflows.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-kani-cbmc"
            term="Kani, CBMC, & SAT bit-blasting"
            number={12}
          >
            Kani lowers compiled Rust MIR (typed control-flow blocks) into CBMC,
            which bit-blasts integer math and slice bounds into Boolean logic
            circuits. A SAT solver then searches mathematically for any bit
            pattern that triggers a panic.
          </MarginNote>
        }
      >
        <p>
          <MarginTerm noteId="mn-kani-cbmc" number={12}>
            <strong>Kani</strong>
          </MarginTerm>{" "}
          fills the exact gap between property tests and separate formal specs.
          Unlike PBT (which samples hundreds of random inputs), Kani checks Rust
          code <strong>symbolically</strong> across every possible bit pattern
          within a loop bound. Unlike TLA+ or Lean (which verify a separate
          specification), Kani runs directly on your{" "}
          <strong>actual production Rust code</strong>, leaving zero spec-to-code
          gap. Writing <code>let p0: u16 = kani::any();</code> introduces an
          unconstrained 16-bit variable representing all 65,536 values
          simultaneously. In the harness below, <code>#[kani::unwind(5)]</code>{" "}
          bounds loop unrolling depth and{" "}
          <code>kani::assume(final_idx &lt; 13)</code> restricts symbolic
          indices to the 13 valid CSI final bytes.
        </p>
      </ProseWithNote>

      <p>
        In the vapor-vt screen module, three <code>#[kani::proof]</code>{" "}
        harnesses verify the terminal screen model on 2×2 and 2×3 grids:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor/crates/vapor-vt/src/screen.rs"
        code={CODE_KANI_VT}
      />

      <p>
        Together with a proof that the scrollback cap holds under repeated line
        feeds, Kani verifies all 65,536 two-byte feeds and all 65,536 × 65,536 ×
        13 CSI parameter combinations (55.8 billion symbolic inputs). Across
        every combination, the screen never panics, cursor coordinates stay
        inside the grid, scrollback respects <code>max_scrollback</code>, and{" "}
        <code>screen_epoch</code> never decreases.
      </p>

      <h3>Why formal tools are banned on vapor-tui</h3>
      <p>
        Seeing Kani verify 55 billion inputs in seconds tempts teams to mandate{" "}
        <code>#[kani::proof]</code> everywhere. Yielding to that temptation
        turns verification into theater.
      </p>
      <p>
        Across Vapor, we exclude UI crates such as vapor-tui from Kani, Lean 4,
        and TLA+. The vapor-tui crate renders capacity gauges and sparklines via
        tiny-skia (32-bit float cubic Bezier math) and pulls in transitive PNG
        DEFLATE encoders (the png and flate2 crates). Bit-blasting 32-bit
        floating-point multipliers and Huffman tables into Boolean SAT clauses
        exhausts solver memory without catching layout regressions. Restricting
        formal proofs to the ~5% protocol and parser core keeps CI fast (
        <a
          href="https://github.com/vaportown/vapor/commit/b0be31a5b94c6c5af4f860c9d2db4f1956910b96"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit b0be31a5
        </a>
        ).
      </p>

      <SectionHeading id="ratchets-and-visual-journeys">
        Code-enforced hygiene, visual journeys, and CI ratchets
      </SectionHeading>
      <p>
        Passing every state invariant leaves open visual, performance,
        supply-chain, and runtime-boundary regressions. Unreadable muted text on
        warm paper, colliding icons on a 320px phone, an unpinned GitHub Action,
        or a client bundle creeping from 112 kB to 350 kB all slip past unit
        tests.
      </p>
      <p>
        The practical rule for coding agents is simple:{" "}
        <strong>
          if a standard lives only in a markdown prompt or review checklist, a
          fast agent will eventually violate it.
        </strong>{" "}
        Layer 4 and repository-wide automated gates turn those rules into code:
      </p>
      <ul>
        <li>
          <strong>Code-enforced hygiene &amp; supply-chain gates:</strong>{" "}
          Across Vapor, <code>scripts/verify-repo.sh</code> fails CI if any pure
          crate imports async/network/PTY runtimes, if any GitHub Action is not
          pinned to a 40-hex commit SHA, or if a workflow omits top-level{" "}
          <code>permissions:</code>. <code>cargo-deny</code> (
          <code>deny.toml</code>) blocks vulnerability advisories, disallowed
          licenses, yanked crates, and wildcard dependencies, while integration
          tests invoke runtime self-checks such as{" "}
          <code>PoolLedger::verify_invariants()</code>.
        </li>
        <li>
          <strong>Rendered visual journeys with ra:</strong>{" "}
          <code>ra check</code> and <code>ra walk</code> boot browser viewports
          from 1440px desktops down to 320px phones, open menus, and measure
          WCAG contrast and horizontal overflow (scrollWidth &lt;= innerWidth).
          In{" "}
          <a
            href="https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad"
            target="_blank"
            rel="noreferrer"
          >
            vaportown commit dbeecddf
          </a>
          , <code>ra check</code> caught narrow-screen glyph overlap and
          low-contrast code comments after unit tests passed. On macOS,{" "}
          <a
            href="https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94"
            target="_blank"
            rel="noreferrer"
          >
            vapor-mac commit c540614f
          </a>{" "}
          pairs <code>vapor doctor --json</code> with offscreen native
          scenarios, and CI runs <code>--legacy-menu-buttons</code> as a
          negative control.
        </li>
        <li>
          <strong>
            Parallel CI clocks under 40 seconds (and path-gating heavier specs):
          </strong>{" "}
          On{" "}
          <a
            href="https://github.com/vaportown/vaportown/actions/runs/47447096335"
            target="_blank"
            rel="noreferrer"
          >
            vaportown #45
          </a>
          , ten Linux x86_64 jobs run concurrently and finish in 40s wall-clock
          (28s on{" "}
          <a
            href="https://github.com/vaportown/vaportown/actions/runs/47438293082"
            target="_blank"
            rel="noreferrer"
          >
            vaportown #40
          </a>
          ). TLA+ (2s) and Lean 4 (3s) finish inside the four DST shards (17s to
          21s) and static build (36s). Unrelated PRs skip formal and macOS
          runners via path gating in 4s (
          <a
            href="https://github.com/vaportown/vapor-browser/actions/runs/47450894611"
            target="_blank"
            rel="noreferrer"
          >
            vapor-browser #20
          </a>
          ). As vapor's TLA+ suite grew to 25 files and 402 configs, its
          required mission and sync legs grew to 8 to 9 minutes when touched.
          Another 24 non-required deep state-space sets take 4 to 38 minutes,
          confirming why path gating and splitting PR-blocking models from deep
          suites are mandatory.
        </li>
        <li>
          <strong>Specification and naming ratchets with vapor-spec:</strong>{" "}
          Six Vapor repositories pin vapor-spec in CI (131 glossary terms and
          1,249 behavioral statements in vaportown's pinned snapshot). It blocks
          retired-name regressions and validates{" "}
          <code>spec[impl/verify/ref]</code> citations on every pull request.
        </li>
        <li>
          <strong>Enforced budget ratchets:</strong> Latency, throughput, and
          binary limits in <code>budgets.json</code> fail CI on regression. The
          6 µs p99 ceiling on route dispatch ratcheted down three times from 50
          µs (
          <a
            href="https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57"
            target="_blank"
            rel="noreferrer"
          >
            vapor commit b6d2dabc
          </a>
          ). When headroom exceeds 20%, the runner prints a ratchet hint so the
          bound tightens and performance gains lock in permanently.
        </li>
      </ul>

      <CiClockAndRatchetLedger />

      <SectionHeading id="real-process-simulation-and-tear">
        Real-process simulation at the Layer 3 and Layer 4 seam
      </SectionHeading>
      <p>
        In December 2026 we reassessed our five-layer funnel by auditing{" "}
        <a
          href="https://github.com/anomalyco/tear"
          target="_blank"
          rel="noreferrer"
        >
          Tear
        </a>{" "}
        (v0.3.1, MIT), Anomaly's multi-language toolkit for stateful model-based
        testing and property testing across TypeScript, Rust, and Swift. The
        audit exposed a concrete seam inside our own stack.
      </p>
      <p>
        Our Layer 3 simulators run 20,000 multi-host ticks in under two seconds
        because they execute <strong>zero-I/O pure cores</strong> wired to
        hand-built virtual clocks and networks. Our Layer 4 integration tests
        run live workerd, <code>node:sqlite</code>, and PTYs, yet they execute{" "}
        <strong>fixed scripted scenarios</strong>. Between those two layers sits
        a distinct bug class: concurrent action interleavings across adapters,
        Unix sockets, SQLite transactions, and browser-to-Worker boundaries.
        Pure-core simulations never touch adapter glue, and scripted Layer 4
        tests never explore arbitrary concurrent orderings.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-tear-rings"
            term="Tear's four rings & TEAR_SHM"
            number={13}
          >
            Rings 0 to 2 handle ambient physics natively below the process
            through a shared 4 KiB <code>TEAR_SHM</code> page holding virtual
            time, PRNG counters, and virtual PIDs. Linux uses unshare
            namespaces, LD_PRELOAD, vDSO patching, seccomp traps, and RDTSC
            trapping. macOS uses DYLD_INSERT_LIBRARIES, Objective-C swizzling,
            and Seatbelt; Windows uses Detours, paired with stock V8,
            JavaScriptCore, Swift, and Chromium CDP flags. Ring 3 stays inside
            the host runtime solely for active scheduling, fault injection, and
            engine internals that bypass syscalls.
          </MarginNote>
        }
      >
        <p>
          Tear attacks that seam from the opposite architectural direction.
          Instead of isolating state machines from I/O, Tear runs unmodified
          applications across live processes and pushes ambient determinism
          below the process boundary using a{" "}
          <MarginTerm noteId="mn-tear-rings" number={13}>
            four-ring model
          </MarginTerm>
          :
        </p>
      </ProseWithNote>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-pct-scheduling"
            term="Burckhardt PCT scheduling"
            number={14}
          >
            Probabilistic Concurrency Testing picks <code>d - 1</code> random
            priority change points across concurrent threads or async fibers.
            For bugs of low scheduling depth <code>d</code>, PCT finds the
            failing interleaving with a mathematical lower bound on probability
            instead of waiting on uniform random coin flips.
          </MarginNote>
        }
      >
        <ul>
          <li>
            <strong>Active concurrency scheduling (PCT) and wire proxies:</strong>{" "}
            Inside Ring 3, Tear drives concurrent rounds with uniform random or{" "}
            <MarginTerm noteId="mn-pct-scheduling" number={14}>
              Burckhardt PCT
            </MarginTerm>{" "}
            (<code>pct:depth</code>) scheduling across fiber queues and its
            in-band network switch. For MySQL 8.4.3+, a wire proxy probes{" "}
            <code>performance_schema</code> locks to interleave SQL statements
            across live connections.
          </li>
          <li>
            <strong>Step-framed choice tapes and multi-bug shrinking:</strong>{" "}
            Our integer-seed simulators replay a 200-tick failure verbatim,
            leaving an engineer or agent to read the trace and isolate the
            trigger. Tear frames each step's choices and schedule deviations
            separately, then runs a 6-pass shrinker to collapse a long race into
            a 3-step reproducer. It also harvests up to four distinct secondary
            failures mid-shrink, serializes the counterexample into a{" "}
            <code>tpbt1_</code> replay token, and exports a standalone
            regression test.
          </li>
          <li>
            <strong>One PBT core across three languages:</strong> Tear compiles
            one I/O-free Rust PBT engine (tear-pbt-core) natively for Rust, to
            WebAssembly for TypeScript, and as a static C-ABI library for Swift
            (TearPBT), verified against 1,727 conformance fixtures.
          </li>
        </ul>
      </ProseWithNote>

      <p>
        Despite its repository summary mentioning code verification, Tear
        contains zero formal proofs, symbolic execution, SMT solvers, or
        exhaustive model checking. It is dynamic randomized and guided testing,
        so it complements TLA+, Everystate, Tamarin, Lean 4, and Kani rather
        than replacing them.
      </p>

      <h3>Why we kept Tear as a reference design instead of a dependency</h3>
      <p>
        As with our earlier evaluation of Google's Anneal, we decided not to add
        Tear as a core dependency across Vapor repositories for four technical
        reasons:
      </p>
      <ol>
        <li>
          <strong>Pre-1.0 churn and narrow upstream CI:</strong> Tear is at
          v0.3.1 and changes APIs directly without compatibility shims by
          design. Its GitHub Actions workflow runs only TypeScript host checks
          and Rust clippy on two Linux crates, leaving <code>cargo test</code>,
          Swift, macOS, Windows, and PBT conformance to local runs. Taking a
          required CI dependency on it across eight repositories would
          destabilize our merge pipeline.
        </li>
        <li>
          <strong>Runtime and storage mismatches:</strong> Tear's TypeScript
          stateful tests require Bun on <code>PATH</code>, and its Cloudflare
          adapter emulates Workers and Durable Objects over{" "}
          <code>bun:sqlite</code> instead of running workerd. Its wire-level
          database gating targets MySQL 8.4.3+ rather than SQLite or Cloudflare
          D1.
        </li>
        <li>
          <strong>macOS platform asymmetry:</strong> Vapor's desktop app,
          browser, and local daemon rely on Darwin, where native interposition
          is weaker than on Linux. macOS lacks Linux namespaces and seccomp, and
          SIP strips <code>DYLD_INSERT_LIBRARIES</code> from system and
          hardened-runtime binaries. Seatbelt relies on Apple's deprecated
          private <code>sandbox_init()</code>, and macOS Chromium rejects{" "}
          <code>HeadlessExperimental.beginFrame</code>.
        </li>
        <li>
          <strong>Zero-I/O cores stay non-negotiable:</strong> Native OS shims
          pay off most when retrofitting I/O-coupled services without
          refactoring them. Vapor's pure cores already give us 20,000-tick
          simulations in under two seconds without OS-shim fragility, and they
          are the prerequisite for Lean 4, TLA+, Tamarin, and Kani.
        </li>
      </ol>

      <h3>Four upgrades from our reassessment</h3>
      <p>
        Auditing Tear alongside our own repositories surfaced four upgrades we
        are folding into Vapor's verification stack:
      </p>
      <ol>
        <li>
          <strong>Step-framed shrinking for Layer 3 DST:</strong> Add
          choice-tape framing and failure-identity shrinking onto vapor-sim and
          our TypeScript and Swift simulators so a failing multi-hundred-tick
          seed reduces to a minimal sequence and writes a pinned regression
          test.
        </li>
        <li>
          <strong>PCT scheduling alongside random seeds:</strong> Add
          bounded-depth PCT scheduling to our multi-actor and async concurrency
          harnesses so low-depth races surface reliably in fewer trials.
        </li>
        <li>
          <strong>Closing remaining Layer 5 spec-to-code bridges:</strong>{" "}
          Compile a Lean 4 differential oracle for vapor's Rust ranking and
          lease proofs (matching <code>vaportown-oracle</code> in vaportown) and
          migrate our remaining Python-restated TLA+ trace validators onto
          direct TLA+ checking like Everystate.
        </li>
        <li>
          <strong>Extending planted-bug checks to Layers 2 to 4:</strong> Carry
          the mutation discipline we already enforce on TLA+, Tamarin,
          vapor-kernel, and our ra navigation journey (
          <code>--legacy-menu-buttons</code>) into simulation and property
          harnesses so every check is seen to fail. We are also tracking TearPBT
          as a candidate shrinking PBT engine for Swift once Tear stabilizes.
        </li>
      </ol>

      <h3 id="where-these-layers-stop">Where these five layers stop</h3>
      <p>
        Formal models and deterministic simulations do not prove a program free
        of all defects, leaving three explicit boundaries:
      </p>
      <ul>
        <li>
          <strong>External vendor TUI changes:</strong> The terminal parser
          proves chunk invariance and false-swap resistance against current
          Claude Code, Codex, and Antigravity terminal layouts. When a provider
          redesigns its rate-limit banner or trust prompt, screen classifiers
          require updated fixture captures.
        </li>
        <li>
          <strong>Bounded model-checking horizons:</strong> TLC checks the
          in-place rotation spec at small constants (
          <code>MaxLeaseToken = 4</code>) and Kani verifies the screen model on
          2×2 and 2×3 grids. Bugs that trigger only at larger buffer dimensions
          outside Lean-proven laws rely on randomized property tests with
          shrinking instead of exhaustive proof.
        </li>
        <li>
          <strong>Adapter SQL and runtime seams:</strong> Proving a pure state
          machine in the domain package or vapor-core does not prove a SQL query
          in the database package binds columns in order. Layer 4 exists
          specifically to test workerd and <code>node:sqlite</code> migrations
          without mocks.
        </li>
      </ul>

      <p>
        Every specification, trace validator, Lean proof, and simulation suite
        above runs locally from a fresh checkout without cloud credentials:
      </p>

      <CodeBlock
        lang="bash"
        title="Run the formal and simulation suites locally"
        code={CODE_RUN_LOCALLY}
      />
    </>
  ),
};
