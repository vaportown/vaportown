// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { MAC_HOST_SETUP, TRAIL_CHECK } from "../product";
import { essay } from "./essay";
import { ALWAYS_ARTICLE } from "./manifest";

const opening = `A release build takes an hour. Ten minutes after you leave, the agent finds a failing test. It needs to know whether to hold the release or skip the affected feature. Where does that question go? What happens when you answer it tomorrow?

“Always on” can describe a service that listens for messages, a terminal session that survives a disconnect, or an agent that starts another pass when a test finishes. Each solves a different part of the release problem.`;

export const POST_ALWAYS_ON_HARNESSES = essay(ALWAYS_ARTICLE, opening, [
  {
    id: "six-categories",
    label: "Follow the question back to the build",
    body: `Start with the information the next person or agent will need. For this build, write down the revision, failing test, command that reproduced it, and the decision you want. Then decide where to keep that information.

| Approach | Where to look for the work | Better than Vapor at |
| --- | --- | --- |
| [OpenClaw](https://docs.openclaw.ai/concepts/architecture) | A gateway connected to messaging channels | Reaching an assistant from several chat services |
| [Hermes Agent](https://hermes-agent.nousresearch.com/docs/) | A named agent with its memory and skills | Turning a repeated procedure into a reusable skill |
| [Claude Code Channels](https://code.claude.com/docs/en/channels) | A running Claude Code session | Delivering an event directly to the conversation that needs it |
| [GitHub Actions](https://docs.github.com/en/actions) | A workflow run, logs, and artifacts | Repeating a build on a runner at a specific revision |
| [tmux](https://github.com/tmux/tmux) | A terminal on a host you control | Reconnecting to an arbitrary command over SSH |
| Vapor Missions | A project brief, a record of each pass, and decisions in Forum | Choose this when the next pass needs the project’s decision and a budget. |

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
    id: "hermes-loops",
    label: "When the procedure should survive the conversation",
    body: `Suppose the failure happens every time a new release adds a database migration. The useful part to remember may be the procedure for testing both upgrade and rollback.

Hermes Agent supports persistent memory, skills, and scheduled runs. A skill could describe how to create the test database, run both directions, and report the first mismatch. The choice to ship a specific revision belongs with that release. You would want the next run to reuse the test procedure and ask again about any new failure.`,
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
vapor mission list
\`\`\`

Set the return condition and fuel allowance during setup. Use the identifier from the list in place of \`release-review\` below.

\`\`\`sh
vapor mission show release-review
vapor mission passes release-review
\`\`\`

Open \`vapor tui\` and press **3** for Forum. A reply there can stay with the project when a different session handles the next pass. If the decision applies only to a single revision, put that revision in the answer. [Running a Mission](/docs/missions) shows how an event or a reply can bring the work back.`,
  },
  {
    id: "mac-mini-architecture",
    label: "Test the unattended host before leaving",
    body: `On a new Apple silicon Mac running macOS 14 or later, sign in to a coding client. The Mac installer can set up a host with the matching CLI and Trail companion.

\`\`\`sh
${MAC_HOST_SETUP}
${TRAIL_CHECK}
\`\`\`

Check Rex separately. Start a short pass, close the viewing window, and reconnect. Verify that the pass finished and its result names the revision you intended. Pause the Mission if you want to prevent another pass while you inspect the result. An active pass can finish.

Try the same test when there is nothing new to investigate. A successful quiet run should tell you what the check saw and why it stopped. That is often the best clue to how much an overnight schedule will cost.

The [cross-platform guide](/blog/cross-platform-rust) explains which work stays on the host when you connect from another device. [Above the harness](/blog/above-the-harness) compares the other tools you might use to supervise a running session.`,
  },
]);
