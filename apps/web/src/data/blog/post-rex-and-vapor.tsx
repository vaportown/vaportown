// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  RexEcosystemMapFigure,
  RexHourglassStackFigure,
  RexSwapTimelineFigure,
} from "../../components/blog/RexFigures";
import { essay } from "./essay";
import { REX_ARTICLE } from "./manifest";

const opening = `You start a review in Claude Code. Halfway through a test run, the client reports a usage limit. While a second client starts, the first one writes another turn to its transcript. Which one should get your next keystroke?

Vapor keeps the original attached to the terminal while it prepares a replacement. Before it changes where your input goes, it checks the original again. In this example, the new turn is a reason to stay.

To see where a session would start on your machine, run these commands with [Vapor installed](/docs/getting-started) and your subscriptions imported. The first shows how many harnesses are ready and, when available, a forecast for each subscription. The second starts Claude Code in your current directory.

\`\`\`sh
vapor harness status
vapor claude
\`\`\``;

export const POST_REX_AND_VAPOR = essay(REX_ARTICLE, "2026-12-13", opening, [
  {
    id: "thursday-night-scar",
    label: "What a terminal status badge can tell you",
    note: {
      term: "Pseudoterminal",
      anchor: "The coding client sees a terminal. Vapor sits between that client and the pane you’re looking at.",
      text: "A pseudoterminal, or PTY, gives a program a terminal interface while another process reads and writes the other end.",
    },
    body: `A terminal can tell you that a program wants attention. To decide whether to change subscriptions, you also need to know why.

For example, a coding agent can send a [program status message](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-vt/src/osc7501.rs) in the same stream it uses to draw text. Here’s a simplified message. ESC and BEL stand for control characters.

\`\`\`text
ESC ] 7501 ; state=blocked:app=agent:kind=permission BEL
\`\`\`

This program needs permission. Starting a second client would leave the question unanswered. A quota stop needs different evidence, such as a limit message on the client’s screen.

Even a line containing the words “usage limit” could be part of a log or a test fixture. Vapor reconstructs a grid of terminal cells so it can inspect the surrounding screen. A read from a PTY can end in the middle of a word, a character, or an instruction to move the cursor.`,
  },
  {
    id: "five-layers",
    label: "Find the program that owns the decision",
    note: {
      term: "Process",
      anchor: "A pane, an agent process, and a conversation have separate lifetimes. Keeping one of them alive tells you little about the other two.",
      text: "A process is a running program. The same program can start again in the same directory with a different sign-in.",
    },
    body: `Suppose your SSH connection drops while a test is running. A pane on a [Rex](https://www.superlogical.com/rex/docs/installation) server or a detached [tmux session](https://github.com/tmux/tmux) can keep the command alive. Come back to the same process and read the result. If the process exited, reconnecting to the pane won’t restart it.

A limit poses a different problem. [claude-swap](https://github.com/realiti4/claude-swap) can change the active login. [cux](https://github.com/inulute/cux) can relaunch Claude with a conversation ID. Vapor can start a second process on a different subscription while the original is attached. That overlap creates the risk at the start of this article. Two processes can be waiting for input, and the wrapper has to choose which one should get it.

For the choices around this decision, from worktrees to remote agents, see [Above the harness](/blog/above-the-harness).`,
    figure: RexEcosystemMapFigure,
  },
  {
    id: "rex-loose-coupling",
    label: "When a session needs Rex",
    note: {
      term: "Dispatch",
      anchor: "Starting a command in this pane and asking a daemon to open another pane are different operations.",
      text: "Dispatch asks the host to open a managed pane for a prompt. Vapor also uses managed panes to run Mission passes.",
    },
    body: `The [Rex client in the daemon](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapord/src/rex_client.rs) can list sessions, split a window, and focus a block. A block is the pane Rex identifies within the window. On a Mac, [install Rex on macOS 15 or later](https://www.superlogical.com/rex/docs/installation). On Linux, install the Rex server. Run these checks on the machine that will run the agent.

\`\`\`sh
vapor rex status
vapor doctor
\`\`\``,
    details: [
      {
        id: "rex-version-skew",
        label: "Check which client the host found",
        text: `On a Mac, a shell can find a Rex executable on its search path while a bundled copy ships with the desktop application. [Vapor’s discovery code](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/rex.rs) checks the environment of the process doing the lookup. A working command in one shell is only a first check for a daemon launched by the operating system.`,
      },
      {
        id: "rex-argv-safety",
        label: "Give the new pane its assignment",
        text: `The host can pass a short identifier to the launcher in the new pane. The launcher uses it to find the assignment. This avoids putting a whole prompt, with its newlines and shell punctuation, in a terminal command.`,
      },
      {
        id: "rex-2x2-splits",
        label: "Choose a place for the pane",
        text: `The default layout puts up to four dispatched sessions in a window. Vapor can reuse a pane whose tracked process has exited. If all four are busy, another window can take the fifth. [Dispatch rules](/docs/rex-task-dispatch) let a project group related work.`,
      },
      {
        id: "rex-focus-and-posix",
        label: "Return to the right process",
        text: `When a session needs input, a client can ask the host to focus its block. Switching subscriptions inside that block is a separate operation. The terminal wrapper can do it in a shell without Rex as well. Check [platform support](/blog/cross-platform-rust) before choosing a host or a device to control it.`,
      },
    ],
    figure: RexHourglassStackFigure,
  },
  {
    id: "replay-the-race",
    label: "Reproduce the two ways a switch can go wrong",
    body: `First, let the original make progress after the wrapper starts preparing a new session. The [decision test](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/rotation.rs#L448-L492) starts with one prompt waiting to be sent. It varies one observation at a time. In one run the limit disappears from the screen. In another the transcript advances. In the third, the quota renews. Each time it checks that the original keeps the session and the prompt stays queued.

Next, move the timing problem to the keyboard. A [simulated Claude Code menu](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/tests/e2e_pty_rotation.rs#L4043-L4150) has three choices. The second waits for a reset. The third adds funds. Pressing Down moves the selection from the second choice to the third. An automatic Enter intended for the earlier selection would confirm the wrong action.

With stable Rust in the [0.7.27 checkout](https://github.com/vaportown/vapor/tree/v0.7.27) on macOS or Linux, run these two tests. They use synthetic subscriptions and a substitute terminal program.

\`\`\`sh
cargo test --locked -p vapor-core --lib no_stale_original_stop_withdraws_and_preserves_queued_prompts
cargo test --locked -p vapor --test e2e_pty_rotation -- --ignored limit_menu_yields_to_input
\`\`\`

The \`--ignored\` flag selects the longer terminal tests. The second command exercises two timings. One delivers the key as the limit is reported. The other pauses the redraw before the confirmation line appears. The program must receive the Down key in both runs. It fails on any extra byte. A test that inspected the final picture of the menu would miss that extra input.`,
  },
  {
    id: "seven-pty-problems",
    label: "Seven ways to test a terminal handoff",
    note: {
      term: "Redraw",
      anchor: "A test that pipes a quota message into a parser misses what happens while the client redraws its prompt.",
      text: "A terminal program can clear a region and repaint it over several writes. A partially drawn prompt may look like an empty one.",
    },
    body: `The [terminal integration tests](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/tests/e2e_pty_rotation.rs) start programs under a PTY. That lets a test decide when a prompt appears and inspect which keys the wrapper sends. Here are seven cases worth testing in a wrapper of your own.`,
    details: [
      {
        id: "pty-1-raw-stdin",
        label: "1. Mix terminal replies with typing",
        text: "A terminal can answer a query about its cursor position. Feed the reply and the first letter of a draft in the same read. The letter belongs to the person typing.",
      },
      {
        id: "pty-2-geometry",
        label: "2. Put a limit message in the scrollback",
        text: "Print a previous failure above an active prompt. A search through the raw bytes can find the old error long after the client has continued.",
      },
      {
        id: "pty-3-settled",
        label: "3. Resize during a redraw",
        text: "Make the pane narrower while a menu is being painted. An option that occupied one line can wrap onto two. Wait until the screen reflects the new dimensions before using a row number.",
      },
      {
        id: "pty-4-servo",
        label: "4. Change the selected option",
        text: "Show a different question while the wrapper prepares to press Enter. For a paid usage menu, check that the client receives no automatic confirmation.",
      },
      {
        id: "pty-5-jsonl",
        label: "5. Run two sessions in one directory",
        text: "Let both write transcripts while one reaches a limit. Choosing the file with the most recent write could send the other session’s work to the replacement.",
      },
      {
        id: "pty-6-probes",
        label: "6. Change the quota reading",
        text: "Use a subscription that looked ready during a usage check but reaches its limit on startup. The wrapper should move on without cycling through the same candidates forever.",
      },
      {
        id: "pty-7-shadow",
        label: "7. Let the original recover",
        text: "Hold the second client at its startup screen and have the first one make progress. Check which client remains attached after the second reaches its prompt.",
      },
    ],
  },
  {
    id: "shadow-pty-rotation",
    label: "The last check before a switch",
    note: {
      term: "Transcript position",
      anchor: "The wrapper can remember where a transcript ended when the limit appeared. A new turn during startup changes that position.",
      text: "The file’s identity matters too. Another file can appear at the same path.",
    },
    // claim[cli.rotation]
    body: `The original pane shows a quota message. A second process has drawn a prompt in the background. Is it safe to connect that prompt to your keyboard?

Consider a late question from the replacement. The first time the wrapper looked, the replacement was ready. A moment later it might be asking you to choose a folder. Sending the handoff text into that question would be a mistake.

In the [last check before switching](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/swap.rs#L4124-L4196), the wrapper reads pending output, checks the replacement, and inspects the original again. It checks whether you typed and whether output arrived from either client during the decision. A [test](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/swap.rs#L8360-L8380) sends six kinds of late events, including a draft and a request for input. In all six cases the second check declines to use the replacement.

The keyboard can get ahead of the program reading it. Suppose you press Down and a write to the terminal stalls. The selected option on screen can lag behind your choice. In [this test](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/swap.rs#L7627-L7652), the wrapper reads a key and a click before the program receives them. A decision made while that input was waiting stays out of date after the write finishes. The wrapper has to read the selection again.

A Codex limit can also appear in the [active log](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/swap.rs#L2965-L3008) while the screen offers no recognizable limit message. The wrapper looks for a recent quota failure while Codex is idle, then verifies the same failure before acting. If the handoff recorded a transcript position, it checks whether the file advanced. The [rotation rules](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-core/src/rotation.rs) decide what happens next.

| Observation | What happens to the pane |
| --- | --- |
| The original is making progress again | The switch is withdrawn. The original keeps the pane. |
| The replacement times out or reports a limit | The original stays attached while Vapor looks for another eligible subscription. |
| No replacement is available | The original stays visible with a notice. |
| The replacement is ready and the original remains limited | Vapor stops the original, connects the replacement, and tries to deliver the handoff. |

The two clients can share a working directory. They have separate memory, terminal state, and conversation histories. A local JSON handoff file can supply terminal output and up to 20 recent messages. The [native transcript](/docs/in-place-rotation#what-carries-over) is separate. Vapor can stage a Claude transcript for a replacement. It copies a Codex log only for another Codex session.

Suppose two Codex panes are running in the same directory. A message in the second pane could make its log the newest file for the project. The [wrapper](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/swap.rs#L3995-L4016) passes the path for the active conversation. With no identified log, the [handoff](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor-providers/src/codex.rs#L314-L350) can carry the terminal output with an empty message list. The new client has its own conversation ID. If it can’t accept the handoff, inspect the message in the pane before sending anything again.`,
    figure: RexSwapTimelineFigure,
  },
  {
    id: "non-goals",
    label: "What to check after a handoff",
    body: `Return to the review that opened this article. If the first session wrote another turn, read it before repeating a command. If the pane switched, the new client can inspect the same files. A test that started before the limit may have finished, failed, or stopped without producing a result.

If Codex has a banked reset, Vapor tries it before starting a replacement. Switching from Claude Code to Codex or back requires an eligible subscription and a policy that permits the change. The version tested here, Vapor 0.7.27, picked an Antigravity subscription at launch. See the [rotation guide](/docs/in-place-rotation) for what each path preserves.`,
  },
]);
