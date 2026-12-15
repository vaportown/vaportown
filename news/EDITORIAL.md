# Vapor News discovery, ranking, and editorial guide

`vapor.town/news` publishes technical topic briefs synthesized from three complementary discovery streams: **TBPN** (episode chapters and transcripts captured as soon as full episodes publish), **Hacker News** (`topstories`, `newstories`, and Algolia cross-references), and the owner's signed-in **X home feed** (deep read-only scroll in `vapor-browser`). Every published brief rests on verified primary sources, is calibrated against **Ahrefs Keywords Explorer** and **Google Search Console** query intent, is drafted with **Gemini 4 Neon** (`gemini-4-neon-high`), and passes deterministic `STYLE.md` and structured-data checks.

## Architecture at a glance

<!-- watch[news.provenance] -->
```text
news/config.json                      Interest pillars, MMR diversity weights, and engagement floors
news/watermarks.json                  Incremental TBPN episode and Hacker News sync watermarks
news/mission.json                     Declarative vaportown-news Mission specification for vapord
news/topics.json                      Checked-in primary-source topic briefs and review provenance
packages/contracts/src/news.ts        Zero-I/O TypeScript contracts for candidates, rankings, and briefs
packages/domain/src/news.ts           Pure MMR + serendipity bandit ranker, STYLE.md auditor, and renderers
scripts/news-x-scan.mjs               Read-only deep X home-feed collector via vapor-browser (--profile x)
scripts/news-seo.mjs                  Ahrefs Keywords Explorer (API + Vapor Browser fallback) & GSC researcher
scripts/news.mjs                      End-to-end sync, rank, Gemini 4 Neon synthesis, compiler, and checker
apps/web/src/routes/NewsPage.tsx      Lazy-loaded /news index and /news/$slug topic brief view
apps/web/src/data/news.generated.json Compiled dataset loaded lazily by NewsPage
apps/web/public/news.json             Static edge JSON feed
apps/web/public/news.md               Static edge Markdown index twin
apps/web/public/news/<slug>.md        Per-topic Markdown twins (served via .md and Accept: text/markdown)
apps/web/public/news/rss.xml          Static RSS 2.0 feed (mirrored at /news/feed.xml)
```

Private captures (raw X timeline rows, raw Ahrefs volume and difficulty numbers, and dated search briefs) stay strictly outside git under `~/.local/state/vapor/missions/vaportown-news/`.

## Why `vapor.town/news` differs from `rough.day`

`rough.day` builds a single daily digest page of `<90`-word blurbs across Tech, World, and Finance. Auditing its live output surfaced four structural limits for a builder audience:

1. **Aggregator links instead of primary artifacts:** Daily Tech entries routinely resolve to `techmeme.com` summaries rather than primary repositories, papers, release notes, or benchmarks, earning zero search or citation authority.
2. **Manual TBPN folding:** `rough.day` relies on an operator manually checking YouTube RSS after 14:00 PT. `vaportown-news` ingests TBPN's Podcasting 2.0 Transistor feed (`https://feeds.transistor.fm/technology-brother`) automatically when episodes publish, slicing `chapters.json` and `transcription.txt` directly.
3. **No personalized X discovery or filter-bubble defense:** `rough.day` polls five finance handles via the X list API and drops posts without external news links. `vaportown-news` performs deep read-only scrolling across both the `For you` and `Following` tabs in an isolated `vapor-browser` WebKit profile (`--profile x`), weighting bookmark-to-view conviction without clicking posts inside the timeline (which would skew X's recommender).
4. **Dedicated topic URLs built for SEO, AEO, and GEO:** Instead of ephemeral daily blurbs, each selected topic gets a durable `/news/<slug>` route with an intent-matched `<title>`, a 45-to-65-word direct-answer lede, a denominated comparison table, explicit limits, search-backed technical Q&A (`FAQPage` + `NewsArticle` JSON-LD), and a 1:1 Markdown twin indexed in `/llms.txt` and `/sitemap.xml`.

## Preventing content monoculture

Scanning an algorithmic feed naively traps a publication in a feedback loop of the same three model vendors and viral handles. `packages/domain/src/news.ts` enforces diversity across four mechanisms:

- **Bookmark-weighted conviction yield:** X posts compute `convictionYield = (likes + 3*reposts + 4*bookmarks + 1.5*replies) / sqrt(max(views, 500))` and score `18 * sqrt(convictionYield) * (ageHours / 6 + 1)^-0.45 * hostBonus * mediaMultiplier`, so technical demos and saved benchmarks outrank passive viral impressions.
- **Cross-channel corroboration clustering:** Topics surfaced independently across two or all three channels (`TBPN`, `Hacker News`, and `X feed`) merge into one cluster with a `1.25x` (two channels) or `1.45x` (three channels) corroboration multiplier.
- **Submodular Maximal Marginal Relevance (MMR) with rolling cooldowns:** Each candidate is penalized against both the current pass's selections and the rolling 14-day published archive (`mmrLambda = 0.68`), with a 4-day author handle cooldown, a 1-per-batch primary-entity cap, and a 35% rolling pillar ceiling.
- **Reserved 25% exploration quota:** Every multi-topic pass reserves at least one slot (`serendipityQuota = 0.25`) for `serendipity` or the least-represented pillar over the preceding 14 days.

## Standing Mission workflow (`vaportown-news`)

Provision or inspect all three `vapor.town` editorial Missions (`vaportown-buildlog`, `vaportown-vision`, and `vaportown-news`):

<!-- watch[news.schedule] -->
```sh
npm run missions:editorial -- status
npm run missions:editorial -- setup
```

<!-- claim[news.schedule] -->
The News Mission runs on a four-hour schedule. To request an earlier pass, use the editorial helper. It sends a wake request for a periodic Mission and a matching event for a Mission waiting on an event key.

<!-- watch[news.schedule] -->
```sh
npm run missions:editorial -- signal news
```

### Workspace rule for Mission passes

Never modify the primary `vaportown` checkout directly. Start every pass in a fresh temporary worktree off `origin/main`:

```sh
git fetch origin main
git worktree add -b chore/news-$(date -u +%Y%m%d%H%M) /tmp/vaportown-news-$$ origin/main
```

### Step-by-step pass commands

1. **Collect TBPN, Hacker News, and deep X feed candidates:**
   ```sh
   npm run news:sync
   npm run news:scan-x -- --profile x --scrolls 30
   ```
   If the `x` profile in `vapor-browser` is signed out, start a non-blocking handoff (`vapor-browser open https://x.com/i/flow/login --profile x` + `vapor-browser handoff request <tabId> --message "..."`) or ask in Vapor Forum (`vapor ask --forum "..."`), while still allowing TBPN + Hacker News corroborated passes when urgent breaking releases occur.
2. **Rank shortlist with MMR + serendipity bandit:**
   ```sh
   npm run news:rank -- --limit 4
   ```
3. **Fetch primary artifacts and run Ahrefs + GSC keyword substantiation:**
   ```sh
   npm run news:research
   ```
   `scripts/news-seo.mjs` checks `scripts/search-lift.mjs` (Google Search Console), inventories existing `vapor.town` pages to prevent query cannibalization, and queries Ahrefs Keywords Explorer (`ahrefs` CLI when API key units have `>= 50` headroom, automatically falling back to the signed-in `ahrefs` profile in `vapor-browser` when API key units are low). Private search metrics are stored under `~/.local/state/vapor/missions/vaportown-news/briefs/`.
4. **Synthesize with Gemini 4 Neon and verify:**
   ```sh
   npm run news:synthesize
   npm run news:build
   npm run news:check
   npm run verify:public
   npm run build
   npm run budgets
   ```
   `news:synthesize` invokes `agy --disable-slash-commands --model gemini-4-neon-high --output-format json --json-schema ...`, then runs an independent verification pass and `compileNewsDataset` (`STYLE.md`, primary-source host checks, character budgets, and table parity).

5. **Review the published briefs with Cumulus.**

   <!-- watch[news.provenance] -->
   After the build, [review the source and published passages](../docs/engineering/content-review.md) for `news.provenance`. Compare each changed brief with its primary sources before recording the review. Check the titles, links, reviewer, and date in the article and its Markdown copy. Cumulus compares the published files with the archive. The editor assesses the reporting.

   <!-- watch[news.provenance] -->
   ```sh
   npm run content:review -- --pinned
   npm run content:leads -- --route /news --all
   ```
