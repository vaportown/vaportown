// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { essay } from "./essay";
import { TRACES_ARTICLE } from "./manifest";

const opening = `In this example, an agent runs the same search test twice. The first attempt times out. The retry succeeds. Both commands take eight seconds.

You can investigate that retry at your desk. [Open the sample transcript](/examples/search-retry.jsonl) and search for **r18**. That’s the request ID in the second tool result. The conversation tells you the command ran again. Its usage records let you calculate that the retry added 1.96 cents at reference API rates.

The log can’t tell you which part of the search took eight seconds. For that you need a second record, made by the service that answered the request.`;

export const POST_TRACES = essay(TRACES_ARTICLE, "2026-12-13", opening, [
  {
    id: "local",
    label: "Choose a tool for the record you have",
    body: `A coding agent’s transcript is a sequence of messages, tool calls, and results. An application trace records operations inside a running system. A Git annotation can connect a change in a file to the agent that wrote it. People call all three **agent traces**.

For a finished session, first try the client that ran it. For example, [\`claude --resume\`](https://code.claude.com/docs/en/sessions) opens a list of past conversations. If you can find the second command and its result there, you may have all you need.

To find the retry in a long conversation, use the chapter summaries in [Vapor 0.7.29](https://github.com/vaportown/vapor/releases/tag/v0.7.29). Run \`vapor tui\`, press \`1\` for Sessions, select the conversation, and press \`.\` for its menu. If **Read chapters** appears, choose it. Use the left and right arrows to move between chapters and Enter to read the turn summaries. A summary can point you to the retry. To check the exact command and its result, open the transcript.

| Tool | What to look for | Better than Vapor at |
| --- | --- | --- |
| [Agent Timeline](https://github.com/Cerlancism/agent-timeline) | Overlapping work by Claude Code or Codex agents | Replaying calls and inspecting tool results on a timeline |
| [claude-code-transcripts](https://github.com/simonw/claude-code-transcripts) | The conversation around a failed command | Turning a Claude session into a browsable HTML report |
| [Atuin Threads](https://docs.atuin.sh/latest/ai/threads/) | An earlier conversation alongside shell history | Finding and resuming work from the terminal across machines |
| [Agent History](https://github.com/nihen/ah) | A phrase from a forgotten session | Searching multiple agents’ local conversations from one CLI |
| [SpecStory](https://docs.specstory.com/) | A decision made while editing the project | Saving conversations as Markdown next to the code |
| [Letta Trajectory](https://github.com/letta-ai/trajectory) | Tool calls in different native log formats | Converting transcripts to a common representation for other models |

If you need a colleague to see a run, check how the viewer shares data. For example, [tracehouse](https://tracehouse.ai/) offers live collection and public replay links. A single tool result can contain a private path or a customer query. Try a synthetic session before enabling collection on a project.`,
  },
  {
    id: "pricing",
    label: "Reproduce the cost of one retry",
    body: `Vapor Trail indexes local Claude Code, Codex, and Antigravity histories. An **exchange** groups a request with the work that answered it. Our synthetic Claude Code transcript contains two exchanges, each with one test command and two model calls.

Use the Trail companion bundled with the [Vapor CLI](/download). On macOS or Linux with curl and jq, paste the block into a shell. It downloads only the sample, creates a temporary index, and prints the totals for the run and the latest exchange. The parentheses keep the index setting local to this example.

\`\`\`sh
(
  set -e
  work=$(mktemp -d)
  export TRAIL_DB="$work/retry.sqlite3"
  vapor trail --version
  curl -fsSL https://vapor.town/examples/search-retry.jsonl -o "$work/retry.jsonl"
  vapor trail sync --claude "$work/retry.jsonl"
  vapor trail status --since 2026-12-06 --json
  id=$(vapor trail list --limit 1 | jq -er '.exchanges[0].id')
  vapor trail fuel --exchange "$id"
)
\`\`\`

The status report covers four priced calls and one reported tool failure. The last command selects the retry.

The retry cost 1.96 fuel with [standalone Trail 0.6.7](https://github.com/vaportown/vapor-trail/releases/tag/v0.6.7) and the copies bundled with Vapor [0.7.27](https://github.com/vaportown/vapor/releases/tag/v0.7.27), [0.7.28](https://github.com/vaportown/vapor/releases/tag/v0.7.28), and 0.7.29. Trail 0.6.6 in [Vapor 0.7.26](https://github.com/vaportown/vapor/releases/tag/v0.7.26) gave the same result. A different model name can [leave a call unpriced](/blog/subscription-yield-measured-locally#rate-check).

To check that amount, combine the retry’s two calls and use Trail’s [December 6 price table](https://github.com/vaportown/vapor-trail/blob/v0.6.6/data/rates.json) for Claude Opus 5.5.

| Token class | Tokens | USD per million | US cents |
| --- | ---: | ---: | ---: |
| Fresh input | 2,500 | $4.00 | 1.00 |
| Cache reads | 18,000 | $0.20 | 0.36 |
| Cache writes | 0 | $5.00 | 0.00 |
| Output | 300 | $20.00 | 0.60 |
| Total | 20,800 | | 1.96 |

One unit of **fuel** represents one US cent at those rates. Look for 1.96 in \`priced_fuel\` for the last exchange and 3.92 for both. The two attempts have identical token counts by design. No subscription is attached to the sample, so you can measure usage without learning anything about a person’s bill or remaining quota.

A retry inside one exchange takes more care. If the agent reruns the test in the middle of an answer, the cost of that exchange includes the rest of the answer too. You need call-level usage and a way to identify which calls belonged to the retry.`,
  },
  {
    id: "approval-wait",
    label: "How long did the agent wait for approval?",
    body: `Fifteen seconds pass between a permission request and an answer. How much of that time did the agent spend waiting for a person?

The search transcript has no approval record, so try a separate [sample from a fictional checkout](/examples/approval-wait.json). Its two entries describe one request to run \`pytest tests/test_retry.py\`. The clock starts at second 200, when the client asks for permission. At 203 the automated reviewer escalates the decision to a person. Vapor records an answer at 215.

**Twelve seconds elapsed between escalation and answer.** The reviewer used the first three. The record can’t tell us when a notification appeared or what the developer was doing.

Run the example on macOS or Linux with the same CLI and curl. The first command after the download writes the two records to a temporary database. The second reads the timing report.

\`\`\`sh
(
  set -e
  work=$(mktemp -d)
  export TRAIL_DB="$work/wait.sqlite3"
  curl -fsSL https://vapor.town/examples/approval-wait.json -o "$work/wait.json"
  vapor trail record-approvals < "$work/wait.json"
  vapor trail session-waits --session checkout-review
)
\`\`\`

Look for \`person_wait_seconds_observed\`. All four CLI releases returned 12. In a second run we changed the last event to \`withdrawn\` at second 210 and got 7. When we left out the closing event, the result was \`null\`. The log had no end time.

For a session with several requests, [Trail counts overlapping waits once](https://github.com/vaportown/vapor-trail/blob/v0.6.7/README.md#time-spent-waiting-for-you). If a second prompt opens at 205 and closes at 210, the total stays at 12 seconds.`,
  },
  {
    id: "approval-health",
    label: "Why can Trail show a wait when you never answered?",
    body: `A client can withdraw a prompt while you’re reading it. Trail counts the wait up to that point. Look at the counters in the same report to see how the wait ended.

- In the checkout example, \`answered_after_escalation\` is 1.
- With the withdrawal at second 210, \`withdrawn_after_escalation\` is 1 instead.
- With no closing event, both counts are zero and \`unknown_waits\` is 1.

These are session totals. Trail subtracts whole-second timestamps. For a closer look at a short delay, the [local health report](https://github.com/vaportown/vapor/blob/v0.7.28/docs/health.md#find-a-slow-approval) measures stages in milliseconds.

We turned off automatic approval and ran two sessions with Vapor 0.7.28 and a simulated client. In our first run, Trail recorded one second of waiting in each. The health report measured two different intervals.

- We pressed Enter to answer the first prompt. \`person_ms\` recorded 1,228 ms from handoff to answer.
- The client withdrew the second prompt. \`person_ms\` had zero samples. \`withdrawn_ms\` recorded 1,282 ms. That clock starts when Vapor recognizes the request and can include time before the handoff.

We repeated the withdrawal in [Vapor 0.7.29](https://github.com/vaportown/vapor/blob/v0.7.29/docs/health.md#find-a-slow-approval). The report put one request in \`withdrawn_at.after_handoff\`. Vapor had handed the decision to us. The record can’t tell whether we saw it. An \`after_write\` count means Vapor sent Enter and couldn’t confirm that the client accepted it. Check the terminal before sending a second answer.

Importing the sample writes to Trail. The health report measures prompts as they happen. To compare the two, use a new session on the machine that runs Vapor.

Local measurements are off by default. Run \`vapor health development on\` outside a Vapor session, then start a new session. After a permission request, replace \`ID\` in both commands with that session’s \`VAPOR_SESSION_ID\`.

\`\`\`sh Compare one session
vapor trail session-waits --session ID
vapor health --session ID --json
\`\`\`

In \`development.current.approvals\`, check the sample count before you read a median. A count of zero means there was no measurement. Leave out \`--client\` because approval records omit the client version.

Save the figures you need. To stop recording, return to a terminal outside a Vapor session and run \`vapor health development off\`. That command clears the local measurements. Your trails stay intact.`,
  },
  {
    id: "audit-trail",
    label: "What can an AI agent audit trail prove?",
    body: `The checkout sample ends with \`answered\`. Did the tests pass? We don’t even know whether the process started.

For a code review, find the tool call and match its ID to the result. In the search transcript, \`tool-r18\` connects the command to the result, and \`r18\` gives you a request to look up on the server. For a write, go one step further. If an agent says it placed an order, check the order system for a receipt with the same request ID. A successful command can report an order that the server later rolled back.

If you need to explain a delay, share the duration and which events closed the interval. A [local approval record](/docs/coding-agent-pricing-and-quotas#trail-privacy) can include a command and a working directory. You can explain the twelve seconds without disclosing either.`,
  },
  {
    id: "meters",
    label: "Decide whether you need the transcript",
    body: `For a daily total, [ccusage](https://ccusage.com/guide/session-reports) reports usage by session and supports several clients. To see when a quota window resets, try [CodexBar](https://github.com/steipete/CodexBar) on a Mac or [Claude Code Usage Monitor](https://github.com/Maciek-roboblog/Claude-Code-Usage-Monitor) in a terminal.

Use [Vapor Trail](https://github.com/vaportown/vapor-trail) when you want to relate priced exchanges to the subscription that ran them. For new exchanges the default sync leaves out prompt text and final answers. [Earlier imports and approval records](/docs/coding-agent-pricing-and-quotas#trail-privacy) can leave text in the same database.

If a teammate needs two lines of conversation, [preview an excerpt as Markdown](/tools/agent-transcript-markdown-scrubber). Try the Codex sample first. The tool skips the command result. An excerpt that reads well can lose the evidence you need to debug the failure.

Check how many calls Trail priced and how many it could match to a payer. An unknown price can lower the measured total. An unmatched call can count toward the total without contributing to a subscription forecast. The [cost calculator](/tools/agent-cost-calculator) lets you vary the token mix. The [forecast guide](/blog/measuring-ai-subscription-subsidies) explains how to use quota readings.`,
  },
  {
    id: "git",
    label: "Start at the commit when the question is authorship",
    body: `Suppose you find the retry in the code six weeks later. To learn why it was added, you need the conversation behind the commit. A service trace recorded today can show the effect of the retry. It won’t tell you who requested it.

[Entire](https://github.com/entireio/cli) associates agent checkpoints with commits. [Git AI](https://github.com/git-ai-project/git-ai) tracks attribution for code changes. [Agent Trace](https://agent-trace.dev/) is a specification for recording contributions at file or line level. Using a format requires a tool that writes it. Inspect what the repository shares before including prompts or conversation links.`,
  },
  {
    id: "service",
    label: "Trace the request inside the application",
    body: `For the slow search, give each test request an ID that the service also records. An [OpenTelemetry trace](https://opentelemetry.io/docs/concepts/signals/traces/) links timed operations, called spans, for one request. Record the request ID on the server span and preserve trace context as the work crosses services.

Here’s an illustrative trace for r18. The times are offsets from the start of the server request. The sample transcript contains the ID. You’d need instrumentation inside the search service to collect these timings.

| Operation | Start | End | Duration |
| --- | ---: | ---: | ---: |
| Search handler | 0 s | 8 s | 8 s |
| Keyword search | 0 s | 4 s | 4 s |
| Vector search | 0 s | 4 s | 4 s |
| Generate answer | 4 s | 8 s | 4 s |

The child spans add up to 12 seconds. The two searches ran together, so the handler waited four seconds for both. Making one search twice as fast could save **zero** elapsed time if generation has to wait for the other one.

You can also instrument the coding client. [Claude Code](https://code.claude.com/docs/en/monitoring-usage) can export metrics, events, and optional traces. [Codex](https://learn.chatgpt.com/docs/config-file/config-reference) has an \`otel.trace_exporter\` setting. Those records can show a tool call from the outside. They can’t divide up the time inside your search service unless that service reports it.

For new instrumentation, [OpenInference](https://openinf.dev/) supplies OpenTelemetry integrations for AI applications. The [OpenAI Agents SDK](https://openai.github.io/openai-agents-python/tracing/) can trace generations, handoffs, and tool calls. If you only record calls at a gateway such as [Helicone](https://docs.helicone.ai/getting-started/quick-start), you can see requests passing through it. Add spans around retrieval to see the two searches.`,
  },
  {
    id: "systems",
    label: "Choose where to investigate the next failure",
    body: `For these systems, assume you can instrument the application. The table gives a reason to try each with the same request. Several support the same operations.

| Tool | First place to look | Better than Vapor at |
| --- | --- | --- |
| [Langfuse](https://langfuse.com/docs/observability/overview) | Nested observations under the search request | Comparing model inputs, outputs, timing, and cost within a run |
| [LangSmith](https://docs.langchain.com/langsmith/observability) | Related runs in a project | Finding failed requests to turn into an evaluation dataset |
| [Phoenix](https://arize.com/docs/phoenix/tracing/llm-traces) | Retrieval, embedding, and model spans | Exploring an OpenTelemetry trace across AI components |
| [Braintrust](https://www.braintrust.dev/learn/tracing/v0) | Production traces filtered by score | Adding low-scoring examples to regression evaluations |
| [Opik](https://www.comet.com/docs/opik/tracing/log_traces) | A trace with spans around your functions | Recording the start and end of custom operations |
| [MLflow](https://mlflow.org/docs/latest/genai/tracing/) | Inputs, outputs, and metadata at each step | Tracing application calls in an MLflow project |
| [Weave](https://docs.wandb.ai/weave/reference/python-sdk) | Recorded Python operations | Examining function calls and their evaluation scores |
| [Datadog](https://docs.datadoghq.com/llm_observability/) | Application traces and error metrics | Investigating requests across a deployed service |
| [Amazon Bedrock AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/observability.html) | Execution steps and CloudWatch dashboards | Relating a failed step to error rates and duration in AgentCore |
| [Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/observability/how-to/trace-agent-setup) | Server traces in Application Insights | Starting with traces from a hosted agent and adding spans from your code |
| [Google Cloud Observability](https://docs.cloud.google.com/stackdriver/docs/observability/agent-observability) | Agent invocations and step latency | Monitoring resource use and latency in a Google Cloud deployment |`,
  },
  {
    id: "correlate",
    label: "Match the two attempts",
    body: `Search the service records for r17 and r18 separately. If you find only r18, check sampling and whether the first request reached the handler. A missing span alone can’t distinguish a network failure from a dropped trace.

If both arrived, compare their start times and outcomes. A client can time out while its first request is running on the server. Before retrying a write, check whether that first request committed. For example, the [duplicate order test](/blog/above-the-harness#retry) has to count the resulting orders even when the client reports a failure.`,
  },
]);
