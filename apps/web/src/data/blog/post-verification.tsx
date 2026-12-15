// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SplitByteExperiment } from "../../components/blog/VerificationFigures";
import { essay } from "./essay";
import { VERIFICATION_ARTICLE } from "./manifest";

const opening = `Suppose you ask a coding agent to switch subscriptions when a terminal shows a usage limit. It writes the handoff and a test. The test displays a limit, starts a replacement, and checks that work resumes in the same pane.

Try changing one thing. Let the original session produce another answer while the replacement starts.

The first test would pass even if the handoff discarded that answer. A better test must distinguish a session that stopped from one that looked stopped a moment ago. We can find the gap by changing a single condition in Vapor’s handoff model and asking a model checker to show us what breaks.`;

export const POST_VERIFICATION = essay(VERIFICATION_ARTICLE, "2026-12-15", opening, [
  {
    id: "why-velocity-breaks-manual-qa",
    label: "Write down what would count as a failure",
    note: {
      term: "Independent test",
      anchor: "Give the reviewer the failure condition before showing them the implementation. A test copied from a branch in the code tends to preserve the author’s assumptions.",
      text: "One useful review question is which line you could remove and have every proposed test pass.",
    },
    body: `The missing rule is that Vapor must leave the original running if its transcript advances during a handoff. A second rule protects anyone who has begun typing into the replacement. Cancelling the handoff must preserve that input.

Each rule depends on what the terminal showed, what the session did next, and which process received the keystroke. We use five kinds of checks to separate those questions.

| Check | Question it can answer | What it can miss |
| --- | --- | --- |
| Types and examples | Is this a valid transition with the expected result? | An ordering nobody included |
| Property tests | Does splitting the input change the final screen? | A mistake shared by both paths |
| Deterministic simulation | Which sequence of events lost a prompt? | Events the simulator never generates |
| Process and browser tests | Which program actually received the key? | A race that occurs on a different schedule |
| Models and proofs | Does a rule hold across the cases the model describes? | A difference between model and implementation |

The examples use the [Vapor 0.7.24 source](https://github.com/vaportown/vapor/tree/v0.7.24). Run the Rust commands at its root on macOS or Linux. The small decoder experiment also runs in a browser console.`,
  },
  {
    id: "zero-io-cores-and-types",
    label: "Turn the handoff into a sequence of decisions",
    note: {
      term: "Two counters",
      anchor: "A lease identifies a reservation on a subscription. A swap counter records how many handoffs have committed. Rust gives the two numbers different types.",
      text: "Passing a lease token where the function expects a swap counter fails to compile. Passing yesterday’s lease token is a different error.",
    },
    body: `The [Rust state machine](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-core/src/rotation.rs) does zero I/O. The terminal wrapper reads the clock and watches the processes. It passes events into the core, which decides whether to switch sessions. The wrapper carries out that decision. A test can supply the same events and inspect the decision without starting a process or waiting for a timer.

\`\`\`sh
cargo test --locked -p vapor-core --lib no_stale_original_stop
cargo test --locked -p vapor-core --lib keep_typed_replacement
\`\`\`

The first test queues a prompt, detects a limit at second 100, obtains a replacement at 101, and admits it at 102. At 103 it tries three reasons to withdraw. The limit disappeared, the transcript advanced, or quota returned. In each case the test checks the original lease, the queued prompt, and the absence of a swap.

The second test adds a keystroke to the replacement. If the handoff falls through, Vapor releases that session to continue independently. Retiring an unused replacement would be safe in the first test and wrong in the second.`,
  },
  {
    id: "property-based-testing",
    label: "Split one character across two reads",
    note: {
      term: "Read boundary",
      anchor: "A terminal program gets bytes. The user sees characters, some of which occupy several bytes. The break between two reads can fall anywhere.",
      text: "Property tests generate examples and try to shrink failures. Keeping the smallest failing input makes the regression easier to understand.",
    },
    body: `The square \`■\` takes three bytes in UTF-8. The operating system can return one byte and leave the other two for later. Here’s the smallest experiment we use to explain why a decoder needs memory.

\`\`\`js
const bytes = new TextEncoder().encode("■")
for (const cut of [1, 2, 3]) {
  const a = bytes.slice(0, cut), b = bytes.slice(cut)
  const d = new TextDecoder()
  console.log(cut, d.decode(a) + d.decode(b),
    d.decode(a, { stream: true }) + d.decode(b))
}
\`\`\`

With all three bytes together the two results agree. After the first byte, separate decoding produces three replacement characters. The streaming decoder waits and returns one square. The comparison uses the browser’s decoder to isolate the problem. Vapor implements its terminal in Rust.

\`\`\`sh
cargo test --locked -p vapor-vt --lib utf8_across_chunks
cargo test --locked -p vapor-vt --test proptest_vt chunk_boundary
\`\`\`

The first test feeds the message one byte at a time and checks the expected text. The [two properties](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-vt/tests/proptest_vt.rs) compare a single read with a series of reads across generated terminal instructions and arbitrary bytes. They inspect the grid, cursor, scrollback, and internal state. If both paths lost the square in exactly the same way, the properties could agree and the first test would fail.`,
    figure: SplitByteExperiment,
  },
  {
    id: "deterministic-simulation",
    label: "Replay a session switch with deterministic simulation",
    note: {
      term: "Seed 42",
      anchor: "At tick 59 the replacement is ready. One tick later the original session produces more output. Should Vapor switch? Try the same timing twice, once with the reply check removed in a test copy and once with it restored.",
      text: "Keep the seed, simulator revision, and fault settings together. A change to the event generator can give the same seed a different meaning.",
    },
    body: `![Seed 42 reproduces a reply at tick 60. Skipping the check cuts it off. Restoring the check cancels the switch.](https://vapor.town/diagrams/verification/simulation-replay.svg)

In deterministic simulation testing (DST), the simulator supplies the clock readings and network events to the same Rust code that runs in the terminal. A seed determines when faults occur. An agent can replay a failure after an edit without waiting for two processes to race again.

The [simulation suite](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-sim/tests/dst_suite.rs) includes seed 42 in its first test. With aggressive faults enabled, the original session hits a limit at tick 52. At tick 60, the transcript has advanced even though the limit remains visible. Vapor keeps the original running.

\`\`\`sh
cargo test --locked -p vapor-sim --test dst_suite dst_100_seeds_fast
cargo test --locked -p vapor-sim --test dst_suite dst_determinism_same_seed
cargo test --locked -p vapor-sim --test dst_suite dst_traces_pass
\`\`\`

The first runs 100 seeds for 200 ticks each. It checks that events such as dropped messages, expired leases, committed swaps, and withdrawals occurred. Otherwise a change could turn off fault injection and make every test pass.

The second runs a separate seed twice and compares the recorded events and serialized output. The third sends traces from three scenarios to an independent [Python validator](https://github.com/vaportown/vapor/blob/v0.7.24/specs/validate_trace.py). It also gives the validator a broken input and expects rejection. That last check tests the test runner itself.`,
  },
  {
    id: "ratchets-and-visual-journeys",
    label: "Find out who received the key",
    note: {
      term: "Process input",
      anchor: "The timing of a redraw changes when the user can intervene. The test has to send input before the final line arrives.",
      text: "These tests use a scripted client. They need a local pseudoterminal and spend time waiting for input, so they run separately from the fast suite.",
    },
    body: `A state machine can request the right action while a wrapper sends a key to the wrong process. The [terminal tests](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor/tests/e2e_pty_rotation.rs) attach a scripted program to a pseudoterminal, the same operating system interface a terminal emulator uses.

\`\`\`sh
cargo test --locked -p vapor --test e2e_pty_rotation -- --ignored limit_menu_yields_to_input
\`\`\`

The program draws a limit menu and waits for the Down arrow. In one case it draws the menu in a single pass. In the other it pauses before writing “Enter to confirm.” It expects the three bytes of the arrow key and fails if it gets an extra key. Both cases passed in our run. They test delivery at the process boundary. A vendor changing its menu calls for a new fixture.

A browser has a similar boundary. A DOM assertion can find the right label while a fixed header covers it. The [visual linting exercise](/blog/visual-linting-without-screenshots) measures a rendered page. For performance, we separate the [budget](https://github.com/vaportown/vapor/blob/v0.7.24/budgets.json) from the observation. A six-microsecond ceiling on the 99th percentile of routing across 100 active Rex sessions tells you what fails CI. It tells you nothing about how long a model takes to answer.`,
  },
  {
    id: "tla-model-checking",
    label: "Model a session switch in TLA+",
    note: {
      term: "Counterexample",
      anchor: "Seed 42 gave us one ordering of events. Could any ordering allowed by the handoff rules cut off a reply? TLC, the TLA+ model checker, explores every reachable state within the bounds we set. If a rule fails, TLC shows the steps that led there.",
      text: "Change the condition that permits the action. Leave the condition that judges the result alone. Changing both could make the test agree with the mistake.",
    },
    body: `![Vapor stays with the original session if its reply resumes. TLC finds no violations in 5,073 states. Removing the reply check exposes a failing sequence.](https://vapor.town/diagrams/verification/model-checking.svg)

The [handoff model](https://github.com/vaportown/vapor/blob/v0.7.24/specs/InPlaceRotation.tla) describes the allowed actions in TLA+. A separate invariant says that if the original has stopped, the last check must have found a limit, an unchanged transcript, and no quota renewal.

Run this experiment with Java 21, Python 3, and a network connection for the project’s checksum-pinned TLC download. The commands copy the model to a temporary folder. The **second command that runs TLC is supposed to fail**.

\`\`\`sh
(
  set -e
  work=$(mktemp -d)
  jar=$(python3 specs/tla2tools.py --install "$work/tla2tools.jar")
  cp specs/InPlaceRotation.cfg specs/InPlaceRotation.tla "$work"
  cd "$work"
  java -cp "$jar" tlc2.TLC -workers 1 InPlaceRotation
  sed '/IF still_limited/s/~transcript_advanced/TRUE/' InPlaceRotation.tla > trial
  mv trial InPlaceRotation.tla
  java -cp "$jar" tlc2.TLC -workers 1 InPlaceRotation
)
\`\`\`

The [configuration](https://github.com/vaportown/vapor/blob/v0.7.24/specs/InPlaceRotation.cfg) supplies two prompt IDs and bounds the swap counter at two and the lease token at four. The original run found 5,073 distinct states and no violation. The edit substitutes \`TRUE\` for the condition that the transcript hasn’t advanced. It leaves the invariant intact.

Here’s the failing path, with the source positions removed.

\`\`\`text
1  Initial state
2  LimitDetected
3  ReplacementLeased
4  ReplacementAdmitted
5  OriginalCheckResult(TRUE, TRUE, FALSE)
6  CommitSwap
\`\`\`

Read the three values on line five in order. The limit is present. The transcript **has advanced**. Quota hasn’t renewed. Line six commits anyway. TLC reports that \`NoStaleOriginalStop\` failed.

There is no need for a dropped packet or a second user. One session doing useful work a little later than expected is enough. That six-state path gives us the case to preserve in the Rust tests.`,
  },
  {
    id: "lean-proofs-and-oracles",
    label: "Compare Lean and Rust at exactly 90%",
    note: {
      term: "Ranking rule",
      anchor: "Two subscriptions have used 89% and 90% of their five-hour quotas. The first should rank higher even if the second has more weekly quota left. Lean is a proof assistant. We use it to prove that ordering for every pair of readings on opposite sides of the cutoff.",
      text: "One basis point is 0.01 percentage points. Rust and Lean both represent 90% as 9,000 basis points.",
    },
    body: `![At exactly 90%, the Lean model lowers priority. Changing the Rust comparison from ≥ to > keeps normal priority.](https://vapor.town/diagrams/verification/lean-ranking.svg)

The [Lean proof](https://github.com/vaportown/vapor/blob/v0.7.24/proofs/VaporProofs/Ranking.lean) covers the ranking model. To check the [Rust implementation](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-core/src/ranking.rs), we compile the Lean definitions into a program, give both programs the same inputs, and compare their rankings. This is differential testing.

With the repository’s Lean toolchain installed, run the proof and agreement checks.

\`\`\`sh
bash proofs/check.sh
\`\`\`

Try changing \`>=\` to \`>\` in the Rust comparison in a scratch copy. At 89.99% both versions keep normal priority. At 90.01% both lower it. Exactly 90% is where they disagree. Giving the agent that input tells it which boundary to inspect and what to keep as a regression test.`,
  },
  {
    id: "kani-and-scope-bans",
    label: "Check the bounds on a parser claim",
    body: `[Kani](https://model-checking.github.io/kani/tutorial-first-steps.html) is a bounded model checker for Rust. It checks the implementation directly within the limits you set. One [terminal proof](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor-vt/src/screen.rs) starts with a two-by-two screen and one line of scrollback. It feeds any two bytes and checks internal bounds and the screen’s change counter.

\`\`\`sh
cargo kani -p vapor-vt
\`\`\`

That describes 65,536 possible byte pairs. It cannot cover even the full three-byte square from our first example in a single run of that proof. A second proof varies the parameters of cursor and erase instructions. A third checks up to four line feeds. They give us reasons to trust specific bounds. The property tests exercise longer streams.`,
  },
  {
    id: "where-these-layers-stop",
    label: "What a passing run leaves open",
    body: `The Rust test depends on someone reporting that the transcript advanced. The TLA+ model accepts that observation as an input. Both can pass if the terminal wrapper misses the update and supplies the wrong value.

To investigate that possibility, capture the original program’s output and the order in which the wrapper observed it. Replay the sequence through the wrapper. Another proof over the same input flag can’t tell you whether the flag arrived on time.`,
  },
  {
    id: "takeaway-verification",
    label: "A review you can repeat",
    body: `For a handoff change, ask the author for two runs that differ in one observation. In one, the original stays blocked and the replacement takes over. In the other, the transcript advances and the original stays alive. Check where the queued prompt went in both runs.

Then take out the guard in a scratch copy. If neither run fails, you’ve learned something useful about the tests before the change reaches a terminal.`,
  },
]);
