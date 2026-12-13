// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { TRAIL_CHECK } from "../product";
import { essay } from "./essay";
import { TRACES_ARTICLE } from "./manifest";

const opening = `A coding agent spends ten minutes fixing a failing search test. You want to know which command it ran twice, how much model usage the retry added, and why the search service took eight seconds to answer.

Those questions refer to one incident, but the answers live in different places. The agent’s transcript can show its commands. Usage records can price the model calls. To divide those eight seconds between retrieval and generation, you need timing inside the service.`;

export const POST_TRACES = essay(TRACES_ARTICLE, opening, [
  {
    id: "local",
    label: "Start with the record you have",
    body: `For a completed coding session, first check what the coding client saved. A transcript reader can work after the fact. It can’t recover a missing tool result or measure a database query that the service never recorded.

| Tool | Record it works with | Better than Vapor at |
| --- | --- | --- |
| [claude-code-transcripts](https://github.com/simonw/claude-code-transcripts) | A Claude Code conversation | Turning one session into browsable HTML for a reviewer |
| [Atuin Threads](https://docs.atuin.sh/latest/ai/threads/) | Agent sessions alongside shell history | Finding an earlier conversation from the terminal |
| [Letta Trajectory](https://github.com/letta-ai/trajectory) | Transcripts from different agent runtimes | Converting conversations into a common format for downstream models |
| [Entire](https://github.com/entireio/cli) | Agent work and Git checkpoints | Following the work behind a change from the repository |
| [ccusage](https://ccusage.com/guide/) | Local usage logs | Getting daily and session totals without maintaining a separate ledger |

Before sharing an HTML transcript or a checkpoint, inspect the contents. A useful explanation of a failed test can include a customer query or a private path. If you only need the cost, start with a usage report.`,
  },
  {
    id: "pricing",
    label: "Measure one retry in Vapor Trail",
    body: `Vapor Trail reads local Claude Code, Codex, and Antigravity histories. Use it to compare priced exchanges and tool timings against subscription capacity. Use the Trail companion bundled with the [Vapor CLI](/download) to find the exchange you want to investigate.

\`\`\`sh
${TRAIL_CHECK}
vapor trail list --limit 5
\`\`\`

An exchange groups a request with the work that answered it. The default SQLite index keeps usage and timing metadata and leaves prompt and answer text in the source files. Opting into text indexing changes what stays on disk.

Suppose a call reports 10,000 input tokens, **including** 8,000 cached tokens. That leaves 2,000 fresh tokens. Adding the cache count to the total would bill 18,000 input tokens in your spreadsheet. Another provider may report fresh input and cache reads separately. Subtracting the reads again would also be wrong.

Trail separates fresh input, cache reads, cache writes, and output before applying model rates. One unit of fuel represents one cent at those rates. A retry can consume fuel without changing a subscription invoice. Check the count of priced calls in the status report before comparing two runs. A missing price doesn’t make a call free.

Use the [session cost guide](/blog/measuring-ai-subscription-subsidies) to inspect cache effects or the [cost calculator](/tools/agent-cost-calculator) to try a different mix.`,
  },
  {
    id: "service",
    label: "Trace the request inside the application",
    body: `An [OpenTelemetry trace](https://opentelemetry.io/docs/concepts/signals/traces/) connects operations from one request. Each timed operation is a span. If the search handler records child spans for retrieval and generation, you can see whether they overlap and where the delay occurred.

| Tool | What to inspect in the search example | Better than Vapor at |
| --- | --- | --- |
| [Langfuse](https://langfuse.com/docs/observability/overview) | Nested observations for the retriever and model call | Inspecting inputs, outputs, timing, and cost inside an instrumented application |
| [LangSmith](https://docs.langchain.com/langsmith/observability) | A trace of the run and related runs in the project | Investigating recurring behavior across application requests |
| [Phoenix](https://arize.com/docs/phoenix/tracing/llm-traces) | OpenTelemetry spans for retrieval and generation | Following the path of a request through an AI application |

For example, two concurrent searches that each take four seconds may add about four seconds to elapsed time. Summing their durations would suggest eight. Look at their start and end times before attributing the delay.`,
  },
  {
    id: "correlate",
    label: "Connect the two records",
    body: `Have the test print a request ID that also appears in your service traces. Run it twice against a disposable fixture. Use the transcript to identify each invocation and the request IDs to find the two service calls.

If the transcript shows two commands but the service has one request, check whether the second command reached the server. If both requests arrived and only the second was slow, compare their spans. Trail can help price the extra work either way. It can’t tell you which index the database used.`,
  },
]);
