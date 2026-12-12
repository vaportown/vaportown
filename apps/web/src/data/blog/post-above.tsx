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
    body: `Consider the same review in [T3 Code](https://github.com/pingdotgg/t3code). A thread can have its own Git worktree, a separate checkout where the agent edits files. You can inspect the diff there, switch agents in the thread, or approve a step from your phone.

[Paseo](https://github.com/getpaseo/paseo) also runs a daemon on the machine doing the work. Its clients connect to that daemon. An agent can create worktrees, launch other agents, and talk to them. That makes Paseo a close comparison for anyone who wants to run several agents on a workstation and follow them remotely.

Vapor also keeps a daemon on the host. One way to use it is to stay in the terminal you picked and put Vapor in charge of which subscription starts the next process. With Vapor installed and your sign-ins imported, inspect the pool before starting a review.

\`\`\`sh
vapor pool status
vapor claude
\`\`\``,
  },
  {
    id: "limit",
    label: "What survives a quota limit",
    body: `Suppose both Claude subscriptions are ready at launch. Vapor considers their quota windows when choosing where to start. During the review, Claude edits a test and hits a limit before running it.

When another eligible Claude subscription is available, Vapor stops the stalled process and confirms it has exited. The replacement starts a **fresh session** in the same pane. A handoff file supplies up to 20 recent turns and the path to the transcript. The test edit remains in the working directory.

The next agent can inspect the diff and run the test. It shouldn’t assume the previous process finished a command, or that a summary preserved every instruction. If the review depends on a decision from much earlier, put that decision in the project’s [Forum](/forum) where another session can find it.

This [automatic handoff](/docs/in-place-rotation) starts with a Claude Code or Codex limit. If the provider has no eligible subscription left, routing policy can allow a switch between them. Vapor can select an Antigravity subscription at launch. Connecting Vapor Browser to OpenCode gives it browser tools, a separate capability from subscription routing.`,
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
