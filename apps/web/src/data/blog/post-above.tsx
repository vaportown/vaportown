// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { ABOVE_ARTICLE } from "./manifest";

const opening = `You start a code review in a terminal. Halfway through, Claude Code reaches its limit. A second subscription has time left. You want the review to continue in the same directory, with enough context to finish the work.

A diff tells you which files changed. A transcript tells you which tests ran. To choose the next subscription, a program also needs to know which sign-ins have quota left.`;

export const POST_ABOVE = essay(ABOVE_ARTICLE, opening, [
  {
    id: "harness",
    label: "Two meanings of agent harness",
    body: `Developers often call the software around a model an **agent harness**. It assembles context, offers tools, asks for permission, and passes results back to the model. [OpenCode](https://opencode.ai/docs/) is a coding agent in that sense. You can connect it to different model providers. Its [server API](https://opencode.ai/docs/server/) lets other programs work with its sessions.

In Vapor, a **harness** is one AI subscription configured on a machine. A session is one conversation with that harness. Two subscriptions for the same coding agent give Vapor two places to start a session. The distinction matters when the agent runs well and its subscription runs out.`,
  },
  {
    id: "workspace",
    label: "Where the work lives",
    body: `Consider the same review in [T3 Code](https://github.com/pingdotgg/t3code). A thread can have its own Git worktree, a separate checkout where the agent edits files. You can inspect the diff there, switch agents in the thread, or approve a step from your phone. T3 Code can [connect to agents](https://github.com/pingdotgg/t3code/blob/main/docs/user/providers-acp.md) through the Agent Client Protocol (ACP).

[Paseo](https://github.com/getpaseo/paseo) also runs a daemon on the machine doing the work. From a phone, you can direct agents in separate worktrees. The daemon talks to [Codex through its app-server interface](https://paseo.sh/docs/supported-providers/codex) and uses [the Claude CLI and Agent SDK](https://paseo.sh/docs/supported-providers/claude-code) for Claude Code. You can also open a terminal in Paseo and run the CLI yourself.

Vapor also runs a daemon on the host. For this review, you can stay in your own terminal. The [Vapor wrapper](https://github.com/vaportown/vapor/blob/v0.7.24/crates/vapor/src/swap.rs) runs the vendor’s CLI in a pseudoterminal. It can replace the process behind the pane when a subscription runs out. With Vapor installed and your sign-ins imported, inspect the pool and start Claude Code.

\`\`\`sh
vapor harness status
vapor claude
\`\`\``,
  },
  {
    id: "limit",
    label: "What survives a quota limit",
    body: `Suppose both Claude subscriptions are ready at launch. Vapor considers their quota windows when choosing where to start. During the review, Claude edits a test and hits a limit before running it.

Vapor starts a **fresh session** on another eligible Claude subscription in the background. When the replacement is ready, Vapor checks the original terminal and transcript again. If the original session has made progress, Vapor can call off the switch.

Suppose the limit holds. Vapor stops the original process and connects the replacement to the same pane. A local JSON handoff file can carry terminal output and up to 20 recent messages from you and the agent. If Vapor finds the Claude transcript, it can also stage a copy. The test edit remains in the working directory.

The next agent can inspect the diff and run the test. It shouldn’t assume the previous process finished a command, or that a summary preserved every instruction. If the review depends on a decision from much earlier, put that decision in the project’s [Forum](/forum) where another session can find it.

If Codex has a banked reset, Vapor tries it first. A successful reset keeps the same session running. If a switch is needed, the [automatic handoff](/docs/in-place-rotation) starts with a Claude Code or Codex limit. If the provider has no eligible subscription left, routing policy can allow a switch between them. Vapor can select an Antigravity subscription at launch. Connecting Vapor Browser to OpenCode gives it browser tools, a separate capability from subscription routing.`,
  },
  {
    id: "choice",
    label: "Choose by the decision you need to make",
    body: `These products overlap. The table compares the entry point for one code review. It doesn’t assume one product runs inside another.

| Tool | Decision it helps you make | Better than Vapor at |
| --- | --- | --- |
| OpenCode | Which model provider should run this agent? | Using one coding client with your choice of model endpoints |
| T3 Code | Which agent should take the next turn on this diff? | Reviewing work in a thread that can switch between agents, including OpenCode |
| Paseo | Which agent should take a second worktree? | Directing OpenCode and other agents from desktop, web, and Android clients |

Vapor’s part of the review starts with a different question. Which eligible subscription can continue this work, and how much more should it spend?

Suppose the tests take an hour and the reviewer wants another pass after they finish. A [Mission](/docs/missions) can carry a brief and a fuel budget across passes. A [trail](/blog/agent-tracing-tools) records the work of one session. The budget belongs to the assignment, so a new session can pick up a review without starting the budget over.

For work that spans days, the unit you care about may be the review itself. [Track the pull request](/blog/multi-forge-pr-shepherd-and-btw-messaging) so a later session can pick up a failed check after the original terminal closes.`,
  },
]);
