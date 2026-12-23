# Google’s SpannerCG tutorial can upload untracked source files

> Even with source uploads off, two repositories with similar names can end up using the same database in SpannerCG v0.1.19.

- Canonical URL: https://vapor.town/news/spannercg-store-source-untracked-files
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-20T00:33:19.488Z (Updated 2026-12-23T02:25:41.364Z)
- Discovery channels: Hacker News
- Reading time: 2 min

---

Google’s SpannerCG tutorial uses `--store-source`, which can upload even untracked source files to Spanner. If you want to share only the code graph, use `--no-store-source` on both `index` and `sync`.

[Google Codelabs](https://codelabs.developers.google.com/spannercg-code-graphs-ai-agents) · [SpannerCG v0.1.19 prompts and command-line flags](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/bin/codegraph.ts) · [Source storage settings in v0.1.19](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/spanner-config.ts) · [SpannerCG on GitHub report](https://github.com/cloudspannerecosystem/spannercg/issues/46)

## Check the destination before publishing a second repository

After `spannercg setup`, an interactive `index` on an unbound repository proposes a database. Compare it with the Graph database line in `spannercg status --repo NAME` for the first repository. If they match, decline the prompt. The new index stays local.

SpannerCG v0.1.19 lowercases the repository ID, replaces characters such as slashes with dashes, and cuts the name to 30 characters including `cg-`. Both `acme/customer-notifications-api` and `acme/customer-notifications-web` become `cg-acme-customer-notifications`.

An explicit database setting or an existing registry entry can change the destination.

One Spanner Omni user reported losing a graph. A second developer said both repositories showed `healthy`, but a query for the first returned a symbol from the second. We reproduced the name collision. We couldn’t confirm data loss.

[SpannerCG v0.1.19 prompts and command-line flags](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/bin/codegraph.ts) · [Source storage settings in v0.1.19](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/spanner-config.ts) · [How SpannerCG v0.1.19 selects the destination](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/attach-resolver.ts) · [Database details in the v0.1.19 status command](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/portal/text-status.ts) · [SpannerCG on GitHub report](https://github.com/cloudspannerecosystem/spannercg/issues/46)

## What a coding agent can read

With source storage off, remote agents still see signatures, file names, line numbers, and which functions call each other. With it on, even untracked YAML can go to Spanner if it’s in the index and Git doesn’t ignore it.

Source storage defaults to off. Answering yes to storing source saves `storeSource: true` in `spannercg.json`. The `SPANNERCG_STORE_SOURCE` environment variable overrides that file. A command-line flag overrides both.

[Google Cloud report](https://cloud.google.com/blog/products/databases/cut-ai-coding-agent-token-costs-with-code-graphs-on-spanner) · [Google Codelabs](https://codelabs.developers.google.com/spannercg-code-graphs-ai-agents) · [SpannerCG v0.1.19 prompts and command-line flags](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/bin/codegraph.ts) · [Source storage settings in v0.1.19](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/spanner-config.ts) · [How v0.1.19 writes file contents](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/spanner-push.ts)

## How long the local setup lasts

For personal, noncommercial testing, the tutorial’s single Spanner Omni Developer server with four or fewer virtual CPUs never expires. Without a license key, deployments above either limit lose write access 90 days after creation. You can still query the data.

[Google Cloud report](https://cloud.google.com/blog/products/databases/cut-ai-coding-agent-token-costs-with-code-graphs-on-spanner) · [Google Codelabs](https://codelabs.developers.google.com/spannercg-code-graphs-ai-agents) · [Google Cloud documentation](https://docs.cloud.google.com/spanner-omni/editions-overview)

## Limits

The flag controls new uploads. Don’t rely on it to erase files you’ve already sent to Spanner.

## Primary sources

- [Google introduces SpannerCG for coding agents](https://cloud.google.com/blog/products/databases/cut-ai-coding-agent-token-costs-with-code-graphs-on-spanner) · Google Cloud · 2026-12-19
- [Indexing and syncing code with SpannerCG](https://codelabs.developers.google.com/spannercg-code-graphs-ai-agents) · Google Codelabs
- [SpannerCG v0.1.19 prompts and command-line flags](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/bin/codegraph.ts) · SpannerCG on GitHub
- [Source storage settings in v0.1.19](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/spanner-config.ts) · SpannerCG on GitHub
- [How v0.1.19 writes file contents](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/spanner-push.ts) · SpannerCG on GitHub
- [Spanner Omni editions and expiration rules](https://docs.cloud.google.com/spanner-omni/editions-overview) · Google Cloud
- [How SpannerCG v0.1.19 selects the destination](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/attach-resolver.ts) · SpannerCG on GitHub
- [Database details in the v0.1.19 status command](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/portal/text-status.ts) · SpannerCG on GitHub
- [Two reports of a database name collision](https://github.com/cloudspannerecosystem/spannercg/issues/46) · SpannerCG on GitHub · 2026-12-22

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50967147) · Hacker News · 2026-12-19

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-23.
