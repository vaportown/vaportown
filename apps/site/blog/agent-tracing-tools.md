# Why did the agent run the test twice?

Tracing

Two eight-second commands look identical in a timing report. Open a sample transcript and use request IDs to find the failed attempt.

The last line of the session says the search test passed. Your service logged a timeout. Before you file a bug against the test runner, open the [sample transcript](/examples/search-retry.jsonl) and look for **r18**.

That request succeeded. An earlier result in the same file tells a different story. Search for **r17**.

## Read both sides of a tool call {#local}

Here’s a shortened timeline from the sample. Times are in UTC. Both attempts run the same Python command.

```text
12:00:01  tool-r17 starts
12:00:09  r17 times out
12:00:16  tool-r18 starts
12:00:24  r18 succeeds
```

Each command occupied eight seconds. The first start and the last result are 23 seconds apart. Calling that a 23-second search charges seven seconds to the service without evidence.

The tool ID joins a request from the agent to a result in the conversation. The request ID in the result gives you a separate place to look in the service logs. In this example the identifiers look alike because the sample pairs them on purpose. A service can return an unrelated ID.

## Who asked for the retry? {#approval-wait}

Read the user message at 12:00:15. The second command followed a new instruction. A report grouped by command name would make it easy to mistake a requested retry for an automatic one.

Remove that message from your reasoning. The same times would then be consistent with several explanations, including waiting for permission. A gap tells you where to investigate. You need another event to explain it.

## Where the transcript runs out {#audit-trail}

To answer “What did the agent do next?” a search in this small file is enough. For longer sessions, [Vapor Trail](/trail#start) can show the exchanges and tool timing.

To answer “Did the first search finish on the server?” follow r17 into a service log or a trace with the same request ID. A timeout tells you when the caller stopped waiting. The server might have finished a moment later. That distinction is worth checking before you retry anything that creates an order.
