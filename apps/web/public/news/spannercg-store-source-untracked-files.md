# Google’s SpannerCG tutorial can upload untracked source files

> The indexer parses code locally. One flag in the tutorial also sends file contents to Spanner so remote agents can read snippets.

- Canonical URL: https://vapor.town/news/spannercg-store-source-untracked-files
- By [Vapor News](https://vapor.town/news#reporting)
- Published: 2026-12-20T00:33:19.488Z
- Discovery channels: Hacker News
- Reading time: 1 min

---

Google’s SpannerCG tutorial uses `--store-source`, which can upload even untracked source files to Spanner. If you want to share only the code graph, use `--no-store-source` on both `index` and `sync`.

[Google Codelabs](https://codelabs.developers.google.com/spannercg-code-graphs-ai-agents) · [SpannerCG v0.1.19 prompts and command-line flags](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/bin/codegraph.ts)

## What a coding agent can read

SpannerCG parses your repository locally. With source storage off, remote agents can still see symbol signatures, file names, line numbers and which functions call each other.

With storage on, agents can read snippets without cloning the repository. Even an untracked YAML file can go to Spanner if it’s part of the index and Git doesn’t ignore it.

[Google Cloud report](https://cloud.google.com/blog/products/databases/cut-ai-coding-agent-token-costs-with-code-graphs-on-spanner) · [Google Codelabs](https://codelabs.developers.google.com/spannercg-code-graphs-ai-agents) · [SpannerCG v0.1.19 prompts and command-line flags](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/bin/codegraph.ts) · [How v0.1.19 writes file contents](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/spanner-push.ts)

## Check what the indexer saved

SpannerCG v0.1.19 leaves source storage off by default. If `index` asks whether to store source code, answering yes saves `storeSource: true` in `spannercg.json`.

The `SPANNERCG_STORE_SOURCE` environment variable overrides that file. An explicit command-line flag takes precedence over both.

[SpannerCG v0.1.19 prompts and command-line flags](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/bin/codegraph.ts) · [Source storage settings in v0.1.19](https://github.com/cloudspannerecosystem/spannercg/blob/v0.1.19/src/db/spanner-config.ts)

## How long the local setup lasts

Google’s announcement mentions 90 days. For personal, noncommercial testing, the tutorial’s single Spanner Omni Developer server with four or fewer virtual CPUs never expires.

Without a license key, deployments above either limit lose write access 90 days after creation, even if you started small. You can still query the data.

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

## Discussion and episodes

- [Reader discussion](https://news.ycombinator.com/item?id=50967147) · Hacker News · 2026-12-19

---

Vapor News drafted this brief with Gemini 4 Neon and Codex. AI review by an independent Codex agent. Primary sources checked on 2026-12-20.
