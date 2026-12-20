# Editing the buildlog

Help a reader follow one decision from a prompt to a change in a repository. From the website checkout with dependencies installed, run the public checks first.

```sh
npm run buildlog:status
npm run buildlog:check
```

A missing chapter or a stale generated file can fail the check. Passing it tells you the records agree. Read the linked change before describing its effect. A merge date tells you when code reached a branch. Cite a release before telling people they can install it.

Follow the [editorial guide](../docs/editorial/guide.md) when you change the story the page tells. Run fresh Ahrefs research for the brief and inspect Search Console queries and landing pages. Keep the evidence private. Readers looking for a cost estimate need a calculator or a pricing guide. Readers who want to see how this project was built need dates, sources, and a way to inspect a particular change.

## Find the source

```text
buildlog/repos.json                   Tracked repositories, GitHub slugs, layers, and lane colors
buildlog/commits.cache.json           Machine-owned incremental commit cache + per-repo watermarks
buildlog/prompts.cache.json           Machine-owned anonymous provider timing/count telemetry cache
buildlog/tokens.cache.json            Frozen historical provider and worker traffic census
buildlog/trail.cache.json             Scoped normalized receipt, reference fuel, and tool-duration measurements
buildlog/chapters.json                Editor-owned narrative chapters, curated prompt quotes & habits
scripts/buildlog.mjs                  Incremental sync, compiler, and integrity checks
scripts/missions-editorial.mjs        Host status, setup, and signals for the buildlog and News
apps/web/src/data/buildlog.generated.json  Compiled lazy-loaded dataset for /buildlog
apps/web/public/buildlog.json         Static edge JSON feed
apps/web/public/buildlog.md           Static edge Markdown feed for humans & LLMs
```

## The first ten days of prompts

The [archive](https://vapor.town/prompts) covers December 4–13, 2026 in the buildlog’s UTC−4 calendar. The first day starts with the request to build Vapor. The selection ends with a change of plans for the web forum. The archive also shows daily human-prompt counts after December 13 from the public buildlog. The latest recorded prompt marks the end of that count window.

The source is [prompts.json](../apps/web/src/data/prompts.json). It combines the original [prompt collection](https://github.com/vaportown/vaportown/blob/57fd29120e272390e5f5db1720f6c4499814019b/vision/prompts.json), [buildlog chapters](chapters.json), and reviewed selections from the December 15 Antigravity analysis. Retain the spelling, timestamp, stable excerpt ID and conversation label. Related commits illustrate the work. Each day links to its activity.

The analysis collected human prompts from native records across all three clients. The archive takes the frozen study corpus, restricts recorded timestamps to December 4–13 at UTC−4, and keeps aggregate counts, medians and word-length bands. Opening and follow-up status comes from the original study’s order within each session. The generated editions include the same figures. The buildlog has its own scope and human-prompt filtering.

Keep raw conversations and private identifiers out of the source. The archive has no scheduled refresh. After compiling a buildlog refresh or correcting the selection, run `npm run prompts:build` and `npm run prompts:check`. These commands generate and verify the recent counts and the public JSON and Markdown editions.

### Arrange the topic map

Use [prompt-topics.json](../apps/web/src/data/prompt-topics.json) to assign each published ID one topic and a short label of at most eight characters. Summarize each topic from its excerpts. A label, summary or recent count change needs only the two archive commands above.

When you add an excerpt or change an ID, quote, commit label or topic assignment, run `uv run scripts/prompt-map.py` first. It needs Python 3.12 and a running local Vapor ML service with the EmbeddingGemma 2 generation pinned in the script. It reads only the two public source files. Review the layout and three related links per cell, then rebuild and check the archive. Commit the generated layout, day counts and public editions with the change. The site build and the browser use the checked-in results and need no model.

The script compares each commit label and excerpt together. The three related links rank cosine similarity. For the map, the script adds a small weight for shared topics before projecting the vectors with t-SNE. [ShuffleSnap](https://arxiv.org/abs/2612.06808) assigns one cell to each excerpt. The script tries twelve rotations and keeps the one with the most matches sharing an edge or corner. Only public IDs, model information, grid width and the input digest go into the layout. A gap after filtering preserves a prompt’s place on the map.

## Replay public sessions

The [session lab](https://vapor.town/lab/sessions) replays the public buildlog at 14:45 on December 15, 2026 (UTC−4). It covers 94 sessions that reported 735 merged pull requests by that moment. Keep local titles, transcripts and private identifiers out of this edition.

The script matches a delivery to a human prompt in [the public feed](../apps/web/public/buildlog.json) and checks that the agent reported the pull request during that turn, after the merge and by the cutoff. The repository, merge commit and pull request number identify the buildlog chapter. Group prompts by client and session, then read each session’s changes in merge order. Start a new chapter each time the buildlog chapter changes. Use the latest prompt or report time to order sessions by recent activity.

The status describes what the public record shows. A turn spanning the cutoff counts as in progress. An ended turn that started after the last merge counts as a follow-up. Other ended turns count as reported. A missing end time leaves the status unknown. Moving a session or forking an earlier chapter only changes the open page.

Review the title, short label, topic and last pull request in [session-map.json](session-map.json) for each session. The key comes from the first merged pull request. To change the sample, run `uv run scripts/session-map.py` with the same local model as the prompt map. It compares each title and latest change together. Review the three closest sessions and the grid before committing the generated file. Use `python3 scripts/session-map.py --check` to compare the edition with the public feed without loading a model.

## Inspect an editorial Mission

Run `npm run missions:editorial -- status` to inspect the selected host. The script checks the buildlog and News IDs. Check the host and the full list when a row says `unregistered`. Use `vapor mission show vaportown-buildlog --json` to inspect a matching brief.

With owner authorization, `npm run missions:editorial -- setup --only buildlog --cwd "$PWD"` creates or updates the [buildlog brief](mission.json). Add `--update-only` to require an existing Mission. Omitting `--only` also changes [News](../news/EDITORIAL.md). The Mission wakes once a day at 11:30 UTC. Each pass reads local records and uses fuel. `npm run missions:editorial -- signal buildlog` starts a pass before then.

## Update the record

An editorial change can use the public files alone. The following refresh reads local records. Run it only when the owner authorizes the sources and the new reporting period. For a requested Mission, follow [the host procedure](#inspect-an-editorial-mission).

### 1. Refresh the approved records

```sh
npm run buildlog:sync -- --fetch
```

A repository enters the count when its first commit enters the snapshot. The original eight-repository sample of 233 commits predates the first Vapor Trail release. Compare reports using the same repositories, date range, and event types.

The default `buildlog:sync` command runs `trail sync`, publishes from the local SQLite index, and updates the commit cache. It indexes appended transcript bytes and queries previously reviewed parent turns, including new Trail admissions. `buildlog:sync-trail` refreshes from an existing index. `buildlog:sync-commits` updates only Git metadata. CI checks the exact public export without access to the private database. A digest binds the public export to this capture. The compiler accepts only known anonymous prompt IDs and numeric measurements. Local paths, account IDs, tool names, tool arguments, conversation text and private task history never enter the export. CI and the public site build from the checked-in projection. A short SQLite write lock serializes admission updates and capture replacement. The publisher verifies the scope again under that lock. An interrupted process automatically releases it.

A normal refresh preserves previously matched usage, price and tool-interval coverage. For a reviewed correction that legitimately reduces these counts, first inspect the change in an isolated worktree against the complete private index and retain the previous Git revision. Compute the SHA-256 of the previous ledger with `shasum -a 256 buildlog/trail.cache.json`, then use `npm run buildlog:sync-trail -- --replace-sha256 <exact-previous-ledger-sha256>`. The publisher rejects a different previous file. Verify the changed public values, explain the correction in the PR and rerun the build and check.

To add a completed turn, index its native transcript with `trail sync --project <repo-id>` and the appropriate explicit source path. Review the exchange locally using `trail list --project <repo-id>` and `trail show <exchange-id>`. Run `npm run buildlog:admit-trail -- --repo <repo-id> --exchange <exchange-id>` (repeat `--exchange` for a batch), then refresh Trail and rebuild. Admission requires a published repository, a matching explicit project binding and a completed parent turn. The public file contains anonymous counts and clock boundaries. GitHub merge attribution remains independently evidenced. An Antigravity turn whose final prose is inferred remains eligible for the historical, manually bounded recovery process below. The legacy raw importer also serves historical repairs and native-source delivery references. The archival token census retains its original event membership and digest when new turns are added. A routine refresh needs no full replay of that census.

Fuel uses Trail’s versioned standard API reference prices. One fuel equals USD 0.01. Each observed call contributes its measured fresh input, cache reads/writes, and reported output exactly once. A missing model or price leaves that record unpriced. A measurable zero costs zero fuel, while no priced records display a dash. Codex workers qualify when both parent session and root turn match. Claude and Antigravity workers qualify when launched inside the admitted turn before any human takeover. Timing sums paired parent tool intervals ending inside the admitted turn. Parallel calls may overlap. Each measured turn with verified PRs in one editorial wave appears once in that wave. Unlinked or cross-wave turns stay in Other captured work.


- `buildlog:sync-prompts` scans scoped local Antigravity, Codex, and Claude transcripts incrementally by source watermark, writing **only anonymous timing, counts, and public delivery references** (`sessionKey`, `timestamp`, `words`, `chars`, observed spans, tool-call counts, and repo/PR references) to `buildlog/prompts.cache.json`. Raw transcript bodies are never committed; verbatim quotes are explicitly curated and sanitized in `buildlog/chapters.json`.

- For each repository in `buildlog/repos.json`, `scripts/buildlog.mjs` looks up its cached `lastSeenSha` watermark in `buildlog/commits.cache.json`.
- If `origin/<branch>` matches `lastSeenSha`, the repo is skipped immediately (`[cached]`).
- If `lastSeenSha` is an ancestor of `origin/<branch>`, only `git log <lastSeenSha>..origin/<branch> --numstat` is queried (`[incremental]`).
- New commits are idempotently merged into `buildlog/commits.cache.json` without touching existing entries.
- If your local checkouts live outside the sibling parent directory, pass `--src-root <path>` or set `VAPOR_SRC_ROOT=<path>`.
- Run `npm run buildlog:status` to list commits that need a chapter.

#### Refresh the per-harness windows

The [usage limits article](https://vapor.town/blog/subscription-yield-measured-locally) reads its tables from `apps/web/src/data/blog/harness-windows.json`. Refresh the file on each pass and commit it with the buildlog pull request. A changed file alone is an update to publish.

```sh
npm run buildlog:sync-windows
```

The step runs `trail quota-windows` and merges the result into the published file. A window outside the look-back range of the run keeps its published values. A window with the same harness, meter, and reset replaces the earlier row. When the installed Trail has no `quota-windows` command, the step prints a notice and leaves the file unchanged.

Trail identifies each harness by a SHA-256 of its provider login, which someone could guess from the login. The step maps each one to a letter per provider, such as Claude A or Codex B, in the order Trail first saw it. The mapping lives in `~/.local/state/vaportown/buildlog/harness-labels.json` (mode 0600; set `VAPORTOWN_HARNESS_LABELS` or `XDG_STATE_HOME` to move it). Keep it out of the worktree and back it up with the machine. If the mapping is missing or lacks a published harness, the step stops rather than assign new letters to published harnesses. The public file holds letters, plans, dates, meter readings, call counts, and dollar totals, and a test rejects any 64-character hex string in it.

A window gets a full-window estimate only when at least 20 percentage points of its meter movement fall in spans where every call has a known harness. Until then, the article shows the priced total of the calls tied to each harness. To try a Trail build or a copy of the index, pass `--trail-bin <path>` and set `TRAIL_DB`, or replay saved output with `--input <file>`. With `TRAIL_DB` or `--input` and no `--labels`, the step runs a trial: it writes a fresh mapping and dataset to a new temporary folder, prints its path, and leaves the shared mapping and the published dataset unchanged. Pass `--labels <path>` to refresh the published dataset from that source. When a run sees only the end of a published window, the published row stays.

### 2. Group changes by decision

Start with one question a reader can answer by opening the change. For example, what happened to a session when one subscription reached its limit? A change to that behavior can touch the router, a client, and the guides. Group those commits together. Ten to thirty commits is a useful starting point. A single decision can take more or fewer.

Every `(repo, sha)` in `buildlog/commits.cache.json` must appear once in `buildlog/chapters.json`. Include maintenance work and deletions. Keep the original titles, dates, quotes, and source IDs when revising the explanation of an earlier event. Record a material correction where readers can see it.

### 3. Write a chapter

1. Name the change in `title`. Use `strategy` for the problem that prompted it.
2. In `narrative`, give a short account of the decision, what someone could do afterward, and what remained open. Explain an unfamiliar system before an internal project name.
3. Pick three to five changes that let a reader test the account. In `highlights`, give each one a short label, one sentence of evidence, the repository, the 40-character SHA, and a PR number when available.
4. Set `editor`, `editedAt`, and `meta.updatedAt`. Use ISO 8601 timestamps. Adjust `meta.subtitle` if the scope changes.

### 4. Compile, verify, and ship

```sh
npm run buildlog:build
npm run prompts:build
npm run buildlog:check
npm run prompts:check
npm run typecheck
npm run test:all
npm run build
npm run budgets
```

- `buildlog:build` deterministically compiles `buildlog.generated.json`, `public/buildlog.json`, and `public/buildlog.md`.
- `buildlog:check` enforces 100% commit coverage, zero duplicate assignments, zero dangling SHAs, and verifies that generated artifacts are fresh.
- Never commit personal absolute filesystem paths or secrets; `npm run verify:public` must stay green.

## Add a repository

1. Append the new repository entry to `buildlog/repos.json` with a distinct, high-contrast lane `color`.
2. Run `npm run buildlog:sync-commits -- --fetch` to pull its history once into `buildlog/commits.cache.json`.
3. Assign its commits to existing or new chapters in `buildlog/chapters.json`, then compile and verify the public editions.

## Delivery metrics and transcript evidence

### Read the charts

- The activity charts use the Git author timestamp (`%aI`) of each indexed commit, displayed at the first commit’s UTC offset. A PR counts once per repository and number in each interval. An author date can fall on a different day from the GitHub merge. Use GitHub’s `mergedAt` for the prompt-to-merge interval.
- Each bar or line has its own scale. The daily chart adds each selected value divided by its own maximum to find the combined peak. The solid line counts commits. Read the PR count beside the chart.
- An hour counts once if it contains a commit, a prompt, or a recorded Trail call. A project filter restricts code changes and counts active hours with commits in that project. Prompts and Trail usage span all projects. Scoped v2 Trail receipts bucket tokens and fuel into the UTC hour of each model call, while v1 receipts without hourly buckets fall back to the prompt hour.
- The hourly chart starts with the most changed lines, then the most commits, then the earliest hour. On an unfiltered day with only prompts, compare Trail tokens, then prompt counts, then hour. A filtered day with zero commits has zero active hours.
- A file edited twice in separate commits contributes twice to file changes. Count additions and deletions, including generated files. A large number can reflect a rebuilt feed. Keep the reporting interval and population with the figure. None of these counts measures productivity.

### Link a prompt to a pull request

Collect the pull request records before compiling a new reporting period.

Refresh the source evidence before compiling:

```sh
npm run buildlog:sync -- --fetch
npm run buildlog:sync-pulls
npm run buildlog:build
npm run buildlog:check
```

`npm run buildlog:verify` runs artifact integrity, public-source hygiene, the production build, and bundle budgets together. Run it under the ordinary heavy compute lane; keep it local when the browser replay needs its build outputs.

`buildlog/pull-requests.cache.json` stores public, immutable GitHub receipts: actual `mergedAt`, creation time, merge SHA, PR URL, text additions/deletions and file count. The sync batches only uncached PRs from the indexed manifest. A receipt must match the exact indexed main-branch merge SHA for that repo and PR; an unchanged verified receipt is never queried again.

Prompt projections are refreshed when their transcript mtime, parser version, capture cutoff, or commit-cache watermark changes. A changed projection replaces that session's cached events, so newly available spans and delivery references are retained. Newly discovered sessions must start with an explicit Vapor-scoped human request. Legacy admitted sessions begin contributing at their first explicit Vapor request; known unrelated topic switches suspend scope. System wakeups, subagent instructions, and references in tool output do not count as human prompts or delivery reports. Unrelated transcript fingerprints stay in ignored local state; tracked watermarks cover admitted Vapor sessions only.

A delivery needs a human turn that explicitly reports the public PR in assistant prose, with its real GitHub merge time between the prompt and the observed report/end of that turn. A PR links to at most one prompt. Multiple qualifying turns make it ambiguous and exclude it from latency and change-size distributions. No nearest-prompt or author-time fallback is allowed. This is observational attribution to a reported turn; it does not establish that the turn originated all the PR's work.

Metric definitions:

- Prompt-to-merge: elapsed minutes from the linked human prompt to GitHub `mergedAt`. The distribution is per linked PR. Include slow values; do not silently discard samples over an hour.
- Changed lines per linked prompt: additions plus deletions from all uniquely linked PRs, grouped once per prompt. Unlinked prompts and missing delivery evidence stay outside that denominator.
- Prompt length: whitespace-delimited words in explicit human requests, excluding transport metadata. Report mean and median.
- Observed turn span: prompt to last observed model event before the next human prompt. Includes tools and waits. An unfinished turn is a lower-bound observation; it has no inferred completion time.
- Observed session span: first counted prompt to last observed event in that session, including gaps and waits. This does not measure uninterrupted CPU work or interruption count.
- Code volume: indexed text additions/deletions by commit author time, with empty buckets retained at 5m, 15m, 30m, 1h, and 1d. Generated, vendored, and lockfile text contributes to volume.
- Percentiles use linear interpolation. Unavailable timing or attribution metrics are `null` and display as an em dash.

Raw transcripts and local filesystem paths never enter the public feed. Curated quotes remain an explicit editorial decision. Avoid causal leverage claims such as total repository LOC divided by all prompt words: those populations do not establish that each word produced the counted code.

## Replay the public page

Run `npm run build` and start `node scripts/serve-cloud-journeys.mjs`. Set `VAPOR_URL` to the printed loopback address in the shell running the walk.

```sh
npx --no-install vlint map inspect-buildlog
npx --no-install vlint walk inspect-buildlog
```

Read all seven screenshots and stop the server. Check the daily chart, repository table, hour selection, worker and parent totals, source filters, and 320 px layout. The walk uses the public data first. It then returns a damaged response and a synthetic example on retry. Label those screenshots as examples. The browser reads a versioned JSON file and can fall back to Markdown. It needs no transcript access.

### Read the evidence behind a large change

One 17-word Codex continuation links website PRs [#60](https://github.com/vaportown/vaportown/pull/60) and [#62](https://github.com/vaportown/vaportown/pull/62). Together they changed 14,806 lines. Two generated feeds account for 7,298 lines and the three caches for 4,255. That leaves 3,253 other lines, including the parser repair. Run `git show 7dbb1f99cfb8614b356e7f249f4554fe2f576f7e --numstat` and open #62 to check the arithmetic. A follow-up inherits the work and discussion that came before it.

For a single prompt, use the word count of the recorded request. Mark a composite with `sourceKind: "conversation"` and omit a single-prompt count. Keep the source text intact. Interpret the decision in the accompanying paragraph.

### Historical comparisons

The site explains verification in [the separate article](https://vapor.town/blog/formal-verification-and-testing). The domain tests keep five groups of checks in `packages/domain/src/buildlog-foundations.ts`. These cover type boundaries, generated test cases and independent implementations, repeatable simulation, runtime tests, and selected proofs. Resolve a case against its repository and SHA. A partial or synthetic record cannot inherit an unrelated result.

Keep historical limits and measurements distinct. The following examples use the code at the listed PRs. Look up the active budget before describing a present requirement.

| Repository and PRs | Measure | Change to limit | Observation |
| --- | --- | --- | --- |
| vaportown #40, #43, #45 | Web client gzip bytes | 350 to 130 kB ceiling | 112.74 kB |
| vapor-browser #20 | Warm test time | 15 to 6 s ceiling | 3.34 s |
| vapor-mac #12 | Reducer p99 | 250 to 50 µs ceiling | About 10 µs |
| vapor #22, #24, #27, #31, #33, #34 | `route_dispatch` p99 | 50 to 6 µs ceiling | 2.6 to 3.6 µs |
| Same router series | Stripped CLI | 5.0 to 3.5 MB ceiling | 2.64 MB |
| Same router series | ANSI throughput | 50 to 130 MB/s floor | About 170 MB/s |

For the prompt length analysis in `packages/domain/src/buildlog-effort.ts`, retain all six groups (1, 2–15, 16–40, 41–100, 101–250, and 251+ words). Report sample sizes, medians, and the Spearman rank correlation over the whole sample. Include tool runs and waits in elapsed time. Sum priced calls only. One hundred fuel equals one dollar at the reference API rates. An interval with no priced calls reads “Not priced.” A measured zero is $0.00.

## Frozen parent-agent token ledger

`npm run buildlog:sync-tokens` starts with the existing prompts’ `timestampMs`–`observedEndMs` windows and follows directly identified model receipts to the shared capture endpoint. It does not refresh prompt or commit capture. The version 2 ledger keeps separate aggregate provider rows for parent and worker traffic in `buildlog/tokens.cache.json`, bound to SHA-256 of `JSON.stringify(events)`. Build/check reject stale or malformed ledgers. Refresh the ledger after intentionally refreshing the prompts; a missing source fails without replacing the existing ledger. With no ledger, legacy captures remain valid and token readings stay unavailable.

Antigravity reports per-response fresh-input, cache-read, and output counts. Add fresh input and cache reads once to normalize inclusive input; ignore system compaction and mirrored logs. Distinct calls can reuse a step index. Codex provides per-response usage with a response ID, thread ID and root turn ID. Use the owning thread’s distinct responses when present. For older turns with only cumulative counters, difference monotone snapshots, preserve a preceding baseline across excluded time, ignore repeated snapshots, and leave invalid/reset/originless first costs unclaimed. Input already includes cache; output already includes reasoning. Claude’s prepared reader combines fresh input, cache reads and cache writes, and deduplicates streamed representations by message identity. The [Claude cache accounting definition](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) and [OpenAI token categories](https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens) support those native field relationships.

The original published snapshot covered 108 human turns, with 1,372,713 output tokens and 376,096,749 inclusive input tokens in measured parent turns. The December 4 reconciliation kept the original day, six repositories, Git commit ledger and absolute observation endpoint (22:32:55 UTC−04). It recovered 20 previously omitted human decisions in an existing Antigravity website thread and 11 turns in five Codex parents. One Antigravity request referenced another website as design inspiration and triggered the earlier topic-switch filter. A later, unrelated interval stays excluded. The Codex parents began with generic screenshot handoffs or an ownership check. Their subsequent recorded actions identify the Vapor task. Human replies to a question contribute the submitted answer alone.

The reviewed list in `buildlog/recovered-turns.json` contains only anonymous session aliases and exact request times. Replay locally with `npm run buildlog:sync-prompts -- --recover`, then `npm run buildlog:sync-tokens` and `npm run buildlog:build`. Recovery replays only the listed turns through the fixed upper cutoff and preserves previous published observations. The normal importer also honors the reviewed turns. Local discovery checked active/default, managed-profile and personal-profile Codex and Claude stores. Mixed music-engine, packaging and website work in a shared conversation could not be separated into six-repository token measurements. Account activity elsewhere, deleted histories, compaction, approval reviewers and work after the capture endpoint can add traffic outside the ledger.

An Antigravity worker needs a recorded launch result inside a captured human turn. Its own conversation may continue after the parent replies. Count its distinct model usage through the capture endpoint or its first human takeover, whichever comes first. A Codex worker needs an owning parent thread plus a root turn ID linked to a measured human decision. Each counted response carries the worker’s own thread ID and response ID beyond its native fork boundary. One worker launched after its parent's last visible action and supplied 15 verified responses. A root turn may contain several human steering messages. Stop at an unadmitted human boundary. A turn with native response receipts uses those receipts alone. A Claude sidechain worker (`agent-*.jsonl` with `isSidechain: true`) needs an owning parent `sessionId` and a launch timestamp inside a captured human turn, deduplicating streamed message representations through the shared capture endpoint. Child requests never enter the human prompt count.

The December 4 corrected capture recorded 139 human turns across six repositories (1,183,499,861 combined parent and worker tokens). On December 5 the manifest expanded to all eight Vapor repositories (`vapor`, `vaportown`, `vapor-plugin-claude-reset`, `vapor-browser`, `vapor-diagrams`, `vapor-mac`, `vapor-music`, and `vapor-forum`), canonicalized URLs after the `hraness` → `vaportown` GitHub organization move, and captured active Antigravity, Codex, and Claude parent conversations alongside their linked task workers.

## Native provider readers

`buildlog:sync-prompts` reads Antigravity, native Codex rollouts, and native Claude transcript stores, including supported profile-home locations. `--codex-dir` and `--claude-dir` can select explicit stores; `--since` defines the capture cutoff. Check `scripts/buildlog.mjs` for the exact supported root flags before using a custom layout.

Codex/Claude use provider-prefixed hashed source identities; the existing Antigravity six-character aliases remain for historical quote references. Only explicit human requests and actual tool-call events contribute. Native timestamps are authoritative; a clock quoted inside a prompt cannot replace them. Antigravity’s local-offset representation is accepted only from its transport metadata when it matches the recorded event time. Display all providers through `timestampMs` plus the essay’s fixed display offset.

First native session metadata controls parent/fork admission. Mirrored user events, copied child histories, instructions, tool results, automatic wakes, and resumed-context summaries are excluded. A session qualifies from an explicit first Vapor request or authoritative Vapor checkout context. A global chat can be explicitly admitted with `--admit-codex NATIVE_THREAD_ID` or `--admit-claude NATIVE_SESSION_ID` after its task scope is verified. The source identity and observation horizon stay in ignored, mode-0600 local state. Renew that explicit admission only for authorized continuation work; subsequent unrelated requests must not silently enter the capture.

Projection identity includes the effective cutoff, parser version, commit-cache watermark, and source mtime. Changing the cutoff reprojects cached sources and removes out-of-window events even when a source has disappeared. Private source admissions persist independently of public sample presence, so restoring an earlier cutoff can recover deliberately admitted sessions. Warm cache-only replays preserve public bytes.

A provider’s `ready` status means its reader can accept data and the snapshot has no admitted prompts for it. Report missing measures as unavailable. Test data for a provider belongs in a fixture.

### Historical CI job clocks

`buildlog/ci-examples.json` preserves the final-head CI workflow on the five PRs cited by the three budget examples. Replay the public receipts with `node scripts/verify-buildlog-ci.mjs` and GitHub CLI access. Each job’s URL must appear on its PR’s final-head check rollup. The run must be a pull-request event for the same head SHA and branch. Each job is checked against its exact run attempt. A rerun or a branch-push workflow cannot stand in for a missing receipt. The dataset compiler separately matches the PR’s opening time, merge time and indexed merge SHA.

Each executed job has three clocks from GitHub: creation, start and completion. The creation-to-start interval can include scheduling and dependencies. Skipped jobs appear by name and carry no runtime. Use the interval from the run’s creation to its last executed job’s completion for elapsed time. Concurrent job durations can sum to more than this wall-clock interval. Some jobs finish together. The elapsed interval is evidence about this workflow. Other checks, reviews and waits can run on a different clock. On vapor-mac #12 the CI run crossed the merge timestamp; its remaining work happened after merge.
