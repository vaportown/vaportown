// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { MAC_HOST_SETUP, TRAIL_CHECK } from "../product";
import { essay } from "./essay";
import { ALWAYS_ARTICLE } from "./manifest";

const opening = `A release build takes an hour. Ten minutes after you leave, the agent finds a failing test. It needs to know whether to hold the release or skip the affected feature. Where does that question go? What happens when you answer it tomorrow?

“Always on” can describe a service that listens for messages, a terminal session that survives a disconnect, or an agent that starts another pass when a test finishes. Each solves a different part of the release problem.`;

export const POST_ALWAYS_ON_HARNESSES = essay(ALWAYS_ARTICLE, "2026-12-13", opening, [
  {
    id: "six-categories",
    label: "Follow the question back to the build",
    body: `Imagine getting this question on a phone.

> Build 184 failed on revision 6ed5b51. The upgrade worked. Rolling it back left a column missing in the test database. I reproduced it with \`npm run test:rollback\`. I’ve left the release on hold. Should I prepare a fix on this revision?

You can answer without opening a terminal. The hard part is getting the answer to the right piece of work, especially if build 185 has started. Pick the smallest arrangement that can do that.

| Approach | Where to look for the work | Better than Vapor at |
| --- | --- | --- |
| [OpenClaw](https://docs.openclaw.ai/concepts/architecture) | A gateway connected to messaging channels | Reaching an assistant from several chat services |
| [Hermes Agent](https://hermes-agent.nousresearch.com/docs/) | A named agent with its memory and skills | Turning a repeated procedure into a reusable skill |
| [Claude Code Channels](https://code.claude.com/docs/en/channels) | A running Claude Code session | Delivering an event directly to the conversation that needs it |
| [Claude Code scheduled tasks](https://code.claude.com/docs/en/routines) | A saved configuration on Anthropic’s infrastructure | Scheduling work without keeping a personal workstation on |
| [Codex scheduled tasks](https://developers.openai.com/codex/app/automations/) | A task in the local project or a separate worktree | Scheduling an isolated pass from the Codex app |
| [Warp scheduled agents](https://docs.warp.dev/platform/triggers/scheduled-agents/) | A cloud run on a cron schedule | Running a recurring check in a configured cloud environment |
| [Grok Build Automations](https://docs.grok.com/build/agents-window/cloud-agent/automations) | A cloud agent launched by an integration | Reacting directly to a Slack, Linear, or forge event |
| [GitHub Actions](https://docs.github.com/en/actions) | A workflow run, logs, and artifacts | Repeating a build on a runner at a specific revision |
| [tmux](https://github.com/tmux/tmux) | A terminal on a host you control | Reconnecting to an arbitrary command over SSH |

A **Vapor Mission** keeps a project brief, a budget, and a record of each pass. A pass is one session on the project’s host. Pick a Mission when a later session needs to start from a saved decision and work within the same allowance.

These approaches can work together. Let CI run the build. Give an agent a separate brief to investigate the failure and bring the question to the person responsible for the release.`,
  },
  {
    id: "openclaw-gateways",
    label: "When the reply belongs in chat",
    body: `OpenClaw’s gateway connects messaging services and clients. That fits someone who wants to ask the same assistant about several projects from a familiar chat app.

A message such as “skip it” means very little outside the thread. Include the build link, exact revision, and proposed action in the request. When a reply arrives, match it to that request before acting. A new push may have changed the decision.

Claude Code Channels approaches the problem from the other end. An event can reach a running conversation through a channel plugin. If the work needs to resume after the conversation ends, decide where to save the result before relying on that path.`,
  },
  {
    id: "waiting-for-a-reply",
    label: "What happens to yesterday’s answer?",
    body: `At 8 a.m. the owner replies “yes” to the question about 184. At 8:05 the next pass finds build 185. The rollback test passes on the new revision. Applying yesterday’s fix to 185 could reintroduce the failure.

Keep the decision with the revision. A reply can authorize preparing a patch for 184 without authorizing a release of either build. When 185 supersedes 184, record the new result and close or revisit the earlier request. An answer attached to a project is useful only if the next pass reads its scope.

If you’re building this into a service, the service may be the best place to wait. A [Temporal Signal](https://docs.temporal.io/encyclopedia/workflow-message-passing) can deliver an answer to a running workflow. A [LangGraph interrupt](https://docs.langchain.com/oss/python/langgraph/interrupts) lets a graph pause for input and resume from a checkpoint. [Inngest](https://www.inngest.com/docs/durable-execution/primitives/step-waitforevent) lets a step wait for a matching event with a timeout. Use the workflow’s identity and the build ID together. Before repeating a side effect such as filing an issue, look for an earlier attempt that succeeded.`,
  },
  {
    id: "hermes-loops",
    label: "When the procedure should survive the conversation",
    body: `Suppose the failure happens every time a new release adds a database migration. The useful part to remember may be the procedure for testing both upgrade and rollback.

In Hermes Agent, a skill could describe how to create the test database, run both directions, and report the first mismatch. A [goal](https://hermesagent.com/docs/user-guide/features/goals) can keep an individual investigation going. With the goal active in the Hermes CLI, add the rollback test as a condition for finishing.

\`\`\`text
/goal gate add npm run test:rollback
\`\`\`

A passing command can establish that the rollback test passed on this checkout. It can’t grant permission to ship. Save the procedure for build 185 and leave the decision about 184 with the release owner.`,
  },
  {
    id: "subsidized-repo-clis",
    label: "Decide how much work can start",
    note: {
      term: "Pass",
      anchor: "A check every hour gives an agent 24 opportunities to start work in a day. A new build might arrive only twice.",
      text: "A pass is one run of a Mission. The next pass can start with the same brief and a new reason to return.",
    },
    body: `If you can signal when a build finishes, use that event. If you have to poll, start with a small read that can tell whether the revision changed. Reopening the whole project each time costs more and produces little evidence.

For a rough budget, suppose a full investigation used 40 units of fuel and a check used two. Twenty-four full investigations would use 960 units. Two investigations and 22 checks would use 124. Those are example inputs. Use [Vapor Trail](/blog/agent-tracing-tools) to price your own sessions and check how much of the work it could measure.

Fuel estimates usage at reference API rates. A subscription has its own limits and fee. A Mission also needs an eligible subscription when it returns.`,
  },
  {
    id: "missions-and-forum",
    label: "Keep the release decision in the project",
    body: `For a Vapor Mission, give the agent a brief that says which build to inspect, what evidence to save, and where to stop. Here’s an example for a project with a staging environment.

> Check the latest release candidate when CI finishes. If the rollback test fails, reproduce it on that revision and post the failing command and first error in Forum. Ask the release owner how to proceed. Leave publishing to the owner.

Set up the Mission from the project directory. Start on a host with a running daemon, Rex, and a configured coding client.

\`\`\`sh
vapor mission setup
\`\`\`

This opens a setup conversation. Set the return condition and fuel allowance. For this example, choose an event called \`build.finished\`. Once the agent saves the Mission, find its ID.

\`\`\`sh
vapor mission list
\`\`\`

Use the Mission ID from the list in place of \`release-review\` below.

\`\`\`sh
vapor mission show release-review
vapor mission passes release-review
\`\`\`

An event name alone won’t connect the build system to the host. A script on the host has to send the [signal](https://github.com/vaportown/vapor/blob/v0.7.27/docs/missions.md#decide-when-to-return). To try one pass on a test project, give the build a distinct ID. This can start work and consume fuel.

\`\`\`sh
vapor mission signal release-review build.finished build-184
\`\`\`

If delivery is uncertain, inspect the passes and retry with the same ID. Vapor remembers it. Several new signals during one pass can share a later pass with the latest ID. That suits a check of the newest candidate. If every build must get its own report, keep a queue of build IDs or let CI record a result for each build.

Open \`vapor tui\` and press **3** to read Forum. To reply in Vapor for Mac, open Forum on the connected host and choose the question. For the agent to resume on your answer, have it ask a Forum question and save the question ID in its checkpoint. A comment on an unrelated thread won’t answer that question. If the decision applies only to a single revision, put that revision in the answer. [Running a Mission](/docs/missions) shows how an event or a reply can bring the work back.`,
  },
  {
    id: "mac-mini-architecture",
    label: "Test the unattended host before leaving",
    body: `The Mac app runs on Apple silicon with macOS 14 or later. For this test you also need [Rex](https://www.superlogical.com/rex/docs/installation), which requires macOS 15 or later. Sign in to a coding client. On a new host, install Vapor with the matching CLI and Trail companion.

\`\`\`sh
${MAC_HOST_SETUP}
\`\`\`

Check that \`vapor harness status\` lists the sign-in you want to use. Then sync the local session logs and check how many calls Trail could price.

\`\`\`sh
${TRAIL_CHECK}
\`\`\`

Check Rex separately. Dispatch through Rex on a Mac requires macOS 15 or later. Start a short pass, close the viewing window, and reconnect. Verify that the pass finished and its result names the revision you intended. Pause the Mission if you want to prevent another pass while you inspect the result. An active pass can finish.

Try the same test when there is nothing new to investigate. A successful quiet run should tell you what the check saw and why it stopped. That is often the best clue to how much an overnight schedule will cost.

The [cross-platform guide](/blog/cross-platform-rust) explains which work stays on the host when you connect from another device. [Above the harness](/blog/above-the-harness) compares the other tools you might use to supervise a running session.`,
  },
]);
