# Writing about Vapor

Help someone make a decision or finish a piece of work. A reader arriving from search may have never heard of Vapor. They should understand the example without opening a source link or knowing our release history.

## Decide what to publish

1. Write the question in the reader’s words. Name what they have, what they need to decide, and what result would answer them.
2. Inventory the site, including articles, docs, comparisons, tools, product pages, redirects, and Markdown versions. Search by concept as well as title. Identify the URL that already comes closest.
3. Run Ahrefs Keywords Explorer for the market and language you intend to serve. Include problem descriptions, product names, alternatives, comparisons, and actions such as calculate, check, or convert. Inspect matching terms, parent topics, and the pages ranking for representative queries. Separate branded navigation from demand for a category. Never add volumes for variants.
4. For an established site, check Google Search Console by query and landing page. Compare complete periods where available. Inspect overlapping URLs, redirects, and pages with impressions but few clicks. Record sparse coverage and withheld queries. A missing row doesn’t establish zero demand.

```sh
node scripts/search-lift.mjs --days=28 --pages --queries --json
```

5. Keep the dated brief in private GTM research. Record market, source, query, estimated volume, difficulty when available, intent, competing URLs, choice, rejected alternatives, and how to judge the result. Keep private metrics and exports out of public files. If an API fails, try the signed-in interface. Label older evidence and unmeasured hypotheses.
6. Choose the smallest set of pages that answers distinct questions. A search estimate can guide language. It cannot prove that a feature ships or that a reader wants it.

| Reader’s next action | Destination | Example |
| --- | --- | --- |
| Fix a problem with a known command | Update the guide in place | Explain how to watch checks without authorizing a merge. |
| Understand a mechanism | Engineering article | Follow a new push that invalidates a passing build. |
| Choose an approach | Comparison | Use one review to compare a workspace, an agent, and subscription routing. |
| Get a result for their own input | Working tool with an example | Link to the cost calculator where the reader needs to vary the cache share. |
| Perform one job and understand a second | Linked pages with independent examples | Let a musician edit a score and a programmer inspect the audio clock. |

Keep an established URL when the reader’s goal stays the same. Split a series only if each installment delivers a useful result on its own. Link from the point where the next question arises. Avoid pages that swap vendor names in a template.

## Explain Vapor through a decision

Lead with a developer running Claude Code, Codex, or Antigravity on a Mac or Linux host. Vapor chooses an eligible subscription. At a Claude Code or Codex limit, it can pass recent context to a fresh session in the same pane. State the conditions beside the promise. Distinguish launch selection, a reset on the current subscription, and a replacement process.

Use “above the harness” as an essay title about responsibility. In industry discussion an agent harness can mean software around a model. In Vapor a harness is one subscription configured on a machine. Define the intended sense before moving between them.

Compare products on decisions a user can observe. OpenCode runs an agent. T3 Code provides a workspace for multiple agents. Paseo manages agents through a daemon with remote clients. Vapor overlaps with both workspaces. Compare how each connects to an agent. For example, Paseo talks to Codex through its [app-server interface](https://paseo.sh/docs/supported-providers/codex). The Vapor terminal wrapper runs Codex in a pseudoterminal and can replace the child process. Show what changes at a quota limit and what persists afterward. Never imply that Vapor controls another workspace, that a competitor lacks a feature, or that a local process runs a model locally without verifying it.

For platform claims, separate the machine running the process from the device showing its state. Distinguish a library build, a simulator run, an internal beta, and a public download. Check Rex server and client availability independently. For forge claims, distinguish tracking, reading checks, requesting a merge, withdrawing it, and confirming the outcome.

## Make the opening stand alone

Give the reader an actor, an action, and a consequence before naming the implementation. Show a command, output, editable example, or decision table early. Use a hypothetical example when it teaches the mechanism without a past incident. Label invented inputs and reproduce the result. Keep resolved defects out of evergreen introductions. For an incident report, date the event, explain who was affected, describe the fix, and give the reader a way to verify current behavior.

For example, “The parser changed at line 179” leaves a reader guessing. “A release drops its Linux build. The install guide points readers to last week’s download.” explains what went wrong and why a reviewer might miss it. Show the sample configuration, the two affected sentences, and a harmless edit that produces no warning.

Put prerequisites before steps and expected output after them. Keep output out of copy controls. Give a read-only inspection command before any example that changes state. Check placeholders, shell quoting, permissions, and what happens on the second run.

## Review the complete reading path

- Open primary sources. Check current releases, vendor documentation, eligibility, and dates. Inspect the implementation where a capability table hides a limit. Cite evidence beside the claim. Give each alternative a reason someone might prefer it. Treat a missing source as unknown.
- Read the opening without links. Ask a reviewer to explain the problem, predict the example’s result, and name a case where the advice fails. Rewrite any answer they had to infer.
- Compare the headline, search result, sharing card, navigation, rendered page, Markdown, feeds, and related pages. Share a source for repeated text. Preserve URLs and useful anchors. Inspect mobile tables, copy buttons, and links in the built site.
- Run the Cumulus and published passage checks in AGENTS.md. Connect recurring claims to their sources and specify what a reviewer must compare. Record the independent reviewer and the scope of the review accurately.
- After enough data accumulates, compare two complete 28-day periods for each intended query and URL. Check whether people reach the example, guide, or tool. Investigate overlap before adding another page.
