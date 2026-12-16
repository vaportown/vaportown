// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { ABOVE_ARTICLE } from "./manifest";

const opening = `A customer clicks **Place order** twice and gets two receipts. You ask a coding agent to write a failing test and fix the bug. It starts the test, hits a usage limit, and stops answering.

A second agent opens the same checkout and runs one command.

\`\`\`text
$ git status --short
 M checkout.py
?? test_double_submit.py
\`\`\`

The test exists. Did it fail before the fix? Did it pass afterward? Was the agent allowed to publish the change?

The test runner might have the results, the conversation might hold your instructions, and the pull request might record who approved the change. The files alone can’t tell the second agent where to pick up.

People often compare coding agents by asking which one could fix this bug. Here’s a different test. **Can you change agents, machines, or subscriptions halfway through and finish the right job?** The tools that keep the assignment together are what we mean by working above the harness.`;

export const POST_ABOVE = essay(ABOVE_ARTICLE, "2026-12-13", opening, [
  {
    id: "harness",
    label: "What the agent can decide",
    body: `An **agent harness** is often the software that gives a model tools, keeps context between calls, and decides when to ask for permission. In the checkout example, it lets the model read the test, run it, and see the result.

If you’re building that loop, [LangChain Deep Agents](https://www.langchain.com/deep-agents) supplies planning, context management, and delegation. If you want to use a coding agent, [OpenCode](https://opencode.ai/docs/) gives you one with a [choice of model providers](https://opencode.ai/docs/providers/). Its [API](https://opencode.ai/docs/build/api) also lets another program operate the agent.

Vapor uses **harness** in a narrower sense. One subscription set up on a machine is a harness. One conversation with it is a session. Two sign-ins for the same coding client can give Vapor two places to start work.

You can change the model answering the next prompt, hand the diff to a different agent, or change the subscription paying for the work. Each choice has a different effect on the session.

Vapor runs the Claude Code, Codex, and Antigravity clients you install on a host. It can choose a subscription for a new session and replace a stopped Claude Code or Codex process in its terminal. A [Mission](/docs/missions) can preserve a project’s instructions across sessions. Products such as T3 Code and Paseo tackle some of the same problems. You can use any of these workspaces independently.`,
  },
  {
    id: "workspace",
    label: "Give another agent the same bug",
    body: `Suppose one reviewer wants to disable the button after the first click. Another wants the server to recognize a repeated order. Give them separate Git worktrees, which are separate checkouts of the same repository. They can edit the same files without overwriting each other.

There’s a catch in the example above. A new worktree made from the last commit omits both the local edit and the untracked test. If you want to compare two fixes, first put the failing test on a shared starting commit. Give both reviewers that commit and the same test command.

The distinction matters even with a button labeled **Move to Cloud**. In [Grok Build](https://docs.grok.com/build/agents-window/help/ai-features/cloud-agents), the conversation can travel to the cloud while the working tree starts from the remote repository. Ask the cloud agent to locate \`test_double_submit.py\` before relying on a result. A test run in a checkout without that file can pass for the wrong reason.

For two local attempts, the choice depends on where you want to look at the results. The comparisons here cover documented workflows. The final column names a reason to try another tool for this review.

| Tool | How to compare the fixes | Better than Vapor at |
| --- | --- | --- |
| [Claude Code agent view](https://code.claude.com/docs/en/agent-view) | Attach to the Claude session that needs a decision | Managing several Claude conversations from inside the CLI |
| [Codex worktrees](https://developers.openai.com/codex/app/worktrees) | Start independent chats from the shared revision | Moving a chat between the local checkout and a worktree |
| [Claude Squad](https://github.com/smtg-ai/claude-squad) and [workmux](https://github.com/raine/workmux) | Use separate terminal workspaces for the two branches | Managing checkouts from a terminal multiplexer |
| [Agent of Empires](https://github.com/agent-of-empires/agent-of-empires) | Start the reviewers in worktrees with their own tmux sessions | Managing worktrees and sandboxes from one session list |
| [cmux](https://github.com/manaflow-ai/cmux) | Open the checkout page beside each terminal | Driving a browser in the same Mac workspace as the CLI |
| [Paradev](https://paradev.com/) | Give each attempt a branch and terminal, then inspect its diff | Reviewing parallel changes and pull requests in the workspace |
| [Vibe Kanban](https://github.com/BloopAI/vibe-kanban) | Assign the issue and open workspaces for the attempts | Tracking work from a board through a pull request |

Even in separate checkouts, both agents could point at the same test database. [Git worktrees](https://git-scm.com/docs/git-worktree) separate files, so give each test its own database or run them one at a time. Otherwise a duplicate order might come from the other reviewer’s test.`,
  },
  {
    id: "remote",
    label: "Close the laptop during the test",
    body: `If the test runs on a workstation at the office, you can put the laptop displaying it to sleep. If it runs on the laptop itself, adding a phone client won’t keep the test running.

Suppose the agent wants permission to run the checkout test. [Claude Code Remote Control](https://code.claude.com/docs/en/remote-control) lets you join the local Claude session from a phone or browser. With [Codex on mobile](https://learn.chatgpt.com/docs/mobile), you can choose a connected Mac or Windows PC in ChatGPT on iPhone and continue the work there. Keep the computer awake and online.

[Happy](https://github.com/slopus/happy) pairs a local session with a mobile client through a relay. A terminal server such as [Rex](https://www.superlogical.com/rex/docs/installation) keeps a pane on the host. Reconnecting to the pane brings you back to whatever program is running in it. That distinction matters if the agent has changed since you left.

[T3 Code](https://github.com/pingdotgg/t3code) lets clients share a thread on a server. You can hand the next turn to another agent while reviewing the same change. Its [Agent Client Protocol integration](https://github.com/pingdotgg/t3code/blob/main/docs/user/providers-acp.md) also connects agents that speak a common [editor protocol](https://agentclientprotocol.com/get-started/introduction).

[Paseo](https://github.com/getpaseo/paseo) overlaps with Vapor on remote control and coordination. Its daemon can let one agent create a worktree, launch another agent, and talk to it. For managed conversations, Paseo uses [Codex’s app-server interface](https://paseo.sh/docs/supported-providers/codex) and [the Claude CLI and Agent SDK](https://paseo.sh/docs/supported-providers/claude-code). You can also run a CLI in its terminal.

Vapor’s [terminal wrapper](https://github.com/vaportown/vapor/blob/v0.7.27/crates/vapor/src/swap.rs) takes a different route into the same clients. It runs the vendor CLI in a pseudoterminal, a terminal that another program can read and write. That lets Vapor change the process connected to your pane. You can run the wrapper directly in a shell. Dispatching a managed pane or starting a Mission pass also requires Rex.

Pick the interaction you want to preserve. For a conversation the reviewers can pass between agents, try T3 Code. To have one agent start and direct the other, try Paseo. If the review is already running in a terminal and a subscription runs out, look at how Vapor handles the process.`,
  },
  {
    id: "limit",
    label: "The test outlasts the subscription",
    body: `If tomorrow is soon enough, wait for the quota to renew. In Claude Code, [\`claude --resume\`](https://code.claude.com/docs/en/sessions) lets you return to a conversation. For a separately authorized claude.ai account, [\`CLAUDE_CONFIG_DIR\`](https://code.claude.com/docs/en/authentication#log-in-with-multiple-accounts) selects another profile. Its history is separate. Opening the same folder under the second profile doesn’t bring the first conversation with it.

To keep working today, check which step a tool automates.

| Tool | What changes | Better than Vapor at |
| --- | --- | --- |
| [CodexBar](https://github.com/steipete/CodexBar) | The usage meter shows how long you might wait | Following reset times across a wider range of providers |
| [claude-swap](https://github.com/realiti4/claude-swap) | Its automatic mode changes the active Claude login at a usage threshold | Switching the login a running Claude client can pick up |
| [ccswap](https://github.com/errhythm/ccswap) | A policy selects the active login. Codex needs a restart. | Scheduling a change of login before a quota stop |
| [cux](https://github.com/inulute/cux) | The wrapper relaunches Claude with the conversation ID | Resuming the same Claude conversation after a switch |
| [Auto](https://auto.sh/subscriptions) | An app connected to Auto can send the next request to a different plan. A reply in progress can stop. | Choosing how requests rotate across connected plans |
| [AgentsRoom](https://agentsroom.dev/features/account-auto-switch) | A quota rule moves conversations between subscriptions | Specifying which agents move at a threshold, including Grok Build |

If you control the API calls, you can make a different choice. [CC Switch](https://github.com/farion1231/cc-switch) manages provider configurations across clients. [Claude Code Router](https://github.com/musistudio/claude-code-router) can direct requests through a local endpoint and retry with another provider. With [LiteLLM](https://docs.litellm.ai/docs/proxy/quick_start) you can operate a proxy for a team. [OpenRouter](https://openrouter.ai/docs/features/provider-routing) offers hosted provider routing. In each case the coding client has to decide what to do about a command it sent before the interruption.

Here’s how to start a review with Vapor on a [configured host](/docs/getting-started). The first command shows the subscriptions available to the second.

\`\`\`sh
vapor harness status
vapor claude
\`\`\`

At a Codex limit, a successful banked reset can keep the original session running. When Claude Code or Codex needs a replacement, Vapor looks for another eligible subscription from the same provider first. In this Claude Code session, it starts a replacement in the background and checks the original again. If the first client has resumed work, Vapor can withdraw the switch. If the stop holds and the replacement is ready, Vapor connects the new process to the same pane.

The replacement starts a **fresh session** in the same directory. A local JSON handoff can include up to 20 recent messages from you and the agent combined, plus up to 80 lines of terminal output. Vapor can also stage a copy of the Claude transcript. Vapor copies a Codex log only for another Codex session, and only when it can identify the active conversation. Treat those files as private.

If no subscription from the same provider is ready, policy can allow a switch between Claude Code and Codex. With no eligible replacement, the original stays visible. Vapor 0.7.27 selected the Antigravity subscription at launch. The [handoff guide](/docs/in-place-rotation) lists what each case preserves.`,
  },
  {
    id: "delegation",
    label: "Let the review leave your machine",
    body: `There’s another way to finish before morning. Push a branch containing the test and let another computer run the review. The important dependency may be your test database. A remote worker needs a way to create one from scratch.

[GitHub Copilot in the cloud](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/cloud-agent/use-cloud-agent-on-github) can take work from GitHub and return a pull request. [Grok Build](https://docs.grok.com/build/agents-window/cloud-agent/capabilities), the [successor to Cursor](https://forum.cursor.com/t/cursor-is-now-grok-build/179623), can attach video of the browser test. [Devin](https://docs.devin.ai/onboard-devin/environment) lets you configure a development environment the agent can use again. With [Conductor Cloud](https://www.conductor.build/), you can prepare a sandbox with the project’s dependencies. [OpenHands](https://github.com/OpenHands/OpenHands) lets you choose local, remote, or hosted execution for agents.

Two reviewers can also divide the work themselves. With [Claude Code agent teams](https://code.claude.com/docs/en/agent-teams), a lead can ask one teammate to inspect the button and another to test the server. The feature is experimental. [Gas Town](https://github.com/steveyegge/gastown) keeps the assignment in a work ledger and uses Git worktrees to preserve work across restarts.

For a queue of such reviews, [Symphony](https://github.com/openai/symphony/blob/main/SPEC.md) describes how to turn issues into workspaces and agent runs. [Agent Orchestrator](https://github.com/OrchestratorInc/agent-orchestrator) can send failed checks and review comments back to the agent handling the branch. If the change is written and needs another reader, [Copilot code review](https://docs.github.com/en/copilot/concepts/agent-capabilities/agent-powered-workflows-and-operations/code-review) and [CodeRabbit](https://docs.coderabbit.ai/getting-started/quickstart) can review the pull request. Ask the reviewer to identify which tests run without a browser.`,
  },
  {
    id: "retry",
    label: "Find the test that decides between the fixes",
    body: `Suppose the test runner reports that both fixes pass. Each reviewer clicked the button twice and counted one order. You need a case where their predictions differ.

What if the customer clicks once, the server saves the order, and the response gets lost? The client retries the request with the same order ID. Disabling a button has no effect on that second delivery.

[Save the Python example](/examples/test_double_submit.py) as \`test_double_submit.py\` in a scratch directory. It models both fixes in memory. From that directory, run it with Python 3.8 or later.

\`\`\`sh
python3 test_double_submit.py
\`\`\`

Each number is the count of orders the server saved. A and B are different order IDs.

| Implementation | Two clicks for A | One click for A and a retry | One click each for A and B |
| --- | ---: | ---: | ---: |
| Original | 2 | 2 | 2 |
| Disable the button | 1 | 2 | 2 |
| Remember the order ID | 1 | 1 | 2 |

The last test makes sure the server accepts a different order. A server that dropped everything after the first order would pass the other two tests. In a live system you also have to test simultaneous requests and server restarts. The example processes each request in turn.`,
  },
  {
    id: "choice",
    label: "Hand the next reviewer a testable claim",
    body: `Go back to the terminal where the first agent stopped. Here’s a handoff the next reviewer can use even if the chat history is gone.

> The double-click test passes with the button disabled. On the test server, send order A twice and order B once. Expect one row for each ID. Attach the revision, command, and row counts to the review. Stop before publishing.

That gives the reviewer a way to disprove the proposed fix. It also preserves the limit on what they can do next.

For a one-off change, put the instruction on the pull request. For repeated checks across releases, a [Vapor Mission](/docs/missions) can keep the brief and a budget across passes. A [trail](/blog/agent-tracing-tools) records a session’s work. A decision in [Forum](/forum) can guide a later pass even after the deciding message has fallen out of the handoff.

To compare tools on your project, [choose the interruption you expect](/compare#limits) and try it with a disposable change. After reconnecting, ask the reviewer to show the tested revision, the result, and the action that needs your approval.`,
  },
]);
