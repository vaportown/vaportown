# Storage report

`scripts/storage-report.mjs` shows how many bytes each account holds in its tenant D1 database and in blob storage, and how close each is to the caps in `packages/contracts/src/sync.ts` (500 MiB of D1, 10 GiB of blobs). It reads sizes and counts, never stored values.

It is an operator script, not a route. The relay has no operator authorization, so the script runs on the operator's machine with the operator's own Cloudflare credentials and talks to D1 only. It adds no secret, no route, and no Durable Object request, and it changes nobody's access to data.

## What it prints, and what may be shared

The script prints an **aggregate**, and that aggregate is the only form to share. It never singles out one account:

- Totals, and totals per class. A class is listed only when at least 5 accounts hold it.
- A figure (a total, a class's bytes, a class's item count) is printed only when at least 5 accounts contribute to it, no one account contributes more than half of it, and the two largest together contribute at most three quarters (so the second-largest holder cannot subtract their own figure to find the largest). Otherwise it reads `suppressed`, with no count beside it.
- When any class of a group (rows, projections, blob bytes, blob objects) is left out or suppressed, the group's total reads `at least` the sum of its printed classes, rounded down, never the exact total. So a hidden figure cannot be found by subtracting printed ones.
- Figures tied by an identity of the tenant schema are hidden together: the blob index count (one row per blob, one per referenced blob, one per queued cleanup) with every blob count, and each projected class with its entities class. The list is in `linkedFigures` in `packages/domain/src/storage-report.ts`.
- The median, 90th, and 99th percentile (nearest rank) of D1 bytes, bytes outside rows, and blob bytes. A percentile is printed only when at least 5 accounts lie at or above its rank: the median from 8 accounts, the 90th from 40, the 99th from 400. No maximum is printed.
- How many accounts are over 50% and 80% of each cap and at or over 100%. A count from 1 to 4 is suppressed.

Every figure is rounded to two significant digits and printed with those two digits. A suppressed figure is `null` in JSON and `suppressed` in text; a lower bound is `{"atLeast": n}` in JSON and `at least` in text. With fewer than 5 accounts in all, only the account count is printed. `--json` prints the aggregate as JSON.

Share **one merged aggregate over all accounts per period**: never the aggregate of a single page, and never two aggregates over nearly the same accounts (two days, two page sizes, or a page next to the merge). The difference of two such aggregates is roughly the figures of the accounts in one and not the other: when one account differs, that is one account's storage, to within the rounding. The dominance rule blunts this for large accounts but does not remove it.

The text aggregate holds nothing about the run itself. The stop reason, cursors, and the `Cost` line (calls, statements, and exact rows read, which on a one-account page is that account's exact row count) go to stderr, for the operator only.

The **working page** holds each account's exact figures under a per-run label. It is written only with `--out`, is for the operator's own machine, and is never shared. `--merge` turns saved working pages into the aggregate.

Each run labels accounts `acct-` and 16 hex digits of an HMAC-SHA-256 of the account id, under a key made for that run and never saved, so a label means nothing outside its run. An account's exact figures stay much the same from one run to the next, though, which is why working pages stay private.

`--account <id>` reports one account under its id. Use it only for an account whose owner asked about their own storage, or for a test account made for the purpose. Its page names a person: it cannot be merged, and it is never shared.

## Run it

1. Run `node --import tsx scripts/storage-report.mjs --dry-run`. It builds twelve fixture accounts in memory with the relay's tenant schema and prints their aggregate, with no credentials and no network. `tests/fixtures/storage-report-dry-run.txt` holds the expected output.
2. Run `node --import tsx scripts/storage-report.mjs --print-plan --control-db <control database name or id>`. It prints the exact SQL and the exact argument list of each call a run makes, runs nothing, and needs no credentials.
3. Give wrangler credentials for the deployment's Cloudflare account. An API token limited to D1 (`CLOUDFLARE_API_TOKEN`, with `CLOUDFLARE_ACCOUNT_ID`) is preferable to a full `wrangler login`; see the next section. Wrangler also reads `CLOUDFLARE_*` from the shell and from a `.env` file in this checkout.
4. Make a private folder for working pages outside any git work tree: `mkdir -m 700 ~/storage-report`.
5. Run `node --import tsx scripts/storage-report.mjs --control-db <control database name or id> --out ~/storage-report/page-1.json`. It measures up to 25 accounts (`--limit`, at most 200). It reads the registrations and one extra row from `user_sync_databases`, reads each tenant in turn, and checks the registrations again before returning measurements. If the directory changed, retry from the same cursor.
6. Repeat with `--cursor <next cursor> --out ~/storage-report/page-2.json` until the next cursor is `none`.
7. Supply every page from the same run in cursor order. For two pages, run `node --import tsx scripts/storage-report.mjs --merge ~/storage-report/page-1.json ~/storage-report/page-2.json`. The merge requires consecutive pages from cursor zero to `end` and rejects a page with a `shape` failure. Repeat the run if you have older working pages without `startCursor`.

`--out` writes with mode 0600, refuses to replace an existing file, and refuses any path inside any git work tree (this checkout, another clone, or a linked worktree), found by walking up for `.git` after resolving symlinks. A work tree whose git directory is kept elsewhere (`git --git-dir=... --work-tree=...`, as some dotfile setups do) has no `.git` and is not detected, so keep pages in a folder made for them. `.gitignore` also ignores `storage-report*.json` as a second guard.

## Credentials

On D1, the promise that the report only reads rests on the script's statement check alone: every statement must be a single `SELECT` with no `;`, built from constants. D1's query endpoint runs whatever SQL it is sent. `PRAGMA query_only` applies to the local runner of the dry run and the tests, not to D1.

What Cloudflare's API reference states (checked 2026-12-08, [D1 query](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/)): the query endpoint accepts a token with any one of `D1 Read`, `D1 Write`, or `AI Search Index Engine`. So a token with only `D1 Read` on the one Cloudflare account can call it.

Not verified: whether D1 refuses a write statement sent with a `D1 Read` token (the reference does not say), and whether wrangler's database lookup and account check work with that token alone. Check both on the first production run (step 2 below). If a `D1 Read` token refuses writes, read-only is enforced by Cloudflare as well as by the script.

## What it reads

Per tenant database, `COUNT(*)`, `SUM(length(CAST(column AS BLOB)))`, and `SUM` of the stored size columns (`_vapor_blobs_meta.bytes`, `_vapor_blob_cleanup.bytes`), grouped into a fixed list of classes (`STORAGE_CLASS_NAMES`):

| Class | Source |
| --- | --- |
| `entities:<row class>` | `_vapor_entities`, the latest state of each synced row |
| `changelog:<row class>` | `_vapor_changelog`, changes kept until devices acknowledge them |
| `projected:<row class>` | An estimate of the copy in plugin projection tables: envelope bytes of live rows whose table has a row in `_vapor_plugin_schemas` (an upper bound, since only named columns are projected) |
| `relay.blob_index`, `relay.devices`, `relay.plugin_schemas`, `relay.ledger` | The relay's own tables in the tenant database |
| `blobs.referenced`, `blobs.unreferenced`, `blobs.cleanup_queued` | Blob objects by reference count, from the blob index |

A row class comes from a fixed mapping of namespace and table to a literal: `core.tasks`, `core.record_facets`, `core.plugins`, the five Forum tables (`forum.threads`, `forum.posts`, `forum.tasks`, `forum.questions`, `forum.decisions`), and `core.other`, `forum.other`, or `plugin.other` for any other table. The mapping runs inside the statement, so a table name never leaves the database. Reporting fixed classes rather than each plugin's namespace is deliberate: namespace and table names are chosen by plugins and clients, and the output holds no free text.

Per account, `d1GapBytes` is the file size minus the bytes of the row and relay classes: indexes, plugin projection tables, and free pages. `projectedBytes` estimates how much of that is projection tables.

From the quota ledger it reads four numbers (`d1Bytes`, `r2Bytes`, `monthlyWriteOps`, `monthlyBlobPuts`) and whether the ledger's month is the current one. The file size is D1's `meta.size_after`. From the control database it reads the row number, account id, and database id of each registration, to address the tenant database and make the label; the output holds neither id. A database id must be a UUID.

## What it never reads

Row values, primary keys, clocks, device ids, blob digests, MIME types, plugin schemas, and times stay in the database. A statement names them only inside `SUM(length(...))`, inside the class mapping, or in an equality join between two of the relay's own tables. No statement groups by, filters on, orders by, or compares a value column. It reads no row ages; that is deliberate, since an age is read from a clock value.

The script sends no request to R2 or to a Durable Object, so it never reads a blob body. Every result row is checked before use, and every page and aggregate before it is printed or saved: a field must be a number, a class from the fixed list, a failure category, or a label.

`tests/fixtures/storage-report-statements.sql` holds the exact text of every tenant statement, and `tests/integration/storage-report.test.ts` fails if a statement changes without a reviewed update of that file (`UPDATE_STORAGE_STATEMENTS=1`). The same test checks each statement's structure, and a property test checks that the output does not change when stored values change but keep their lengths.

## Failures

A failed account stops the page before it. The `failure` field can be `auth`, `rate-limit`, `not-found`, `no-schema` (registered, but never synced), `timeout`, `shape` (unexpected data or an invalid database ID), or `other`. The script omits provider messages. It exits with status 2 for a page stopped by a failure. If the first account fails with `auth` or `rate-limit`, it exits with status 1 and writes no page.

`nextCursor` stays before the failed account. For `shape`, resolve the cause and repeat the page from its starting cursor. For other failures, the printed `skipCursor` lets you continue past the failed account.

A registration tagged for a storage trial can point at an active copy and a frozen one, even after rollback. The D1 report stops before reading tenant data if it sees such a registration anywhere in the page or its extra row. It cannot measure the actor copy. Keep the report private and incomplete until both copies can be counted.

## Compare storage trials offline

D1 remains the default. You can compare the monthly cost of keeping a second SQL copy and inspect the evidence a trial needs without connecting to the relay.

```sh
node --import tsx scripts/estimate-sync-cost.mjs --accounts 100 --paying 95
node scripts/qualify-sync-storage.mjs --help
```

The estimate uses synthetic traffic. `trial` serves SQL from the account’s Durable Object and retains D1. `rollback` serves D1 and retains the actor copy. `d1` and `native` model one tenant copy each. All four count one set of uploaded bytes in R2. The model assumes equal SQL file sizes for a full month. Measure copy traffic and physical sizes separately.

The comparison requires a separate target review, paired regional measurements, provider charges, and a recovery drill. See `tests/support/storage-qualification.ts` for the file formats. Use disposable tenants. Interrupt a copy, resume it, write to the destination, and prove those writes survive a reverse copy and an independent restore. After an uncertain switch, check the directory before retrying. A published destination can have newer writes. Verify a reverse copy before returning to the old backend.

A successful comparison leaves `migrationAuthorized` false. The relay exposes no route to start or publish a copy.

## Limits of the figures

- The figures are not one moment's snapshot. An account is read in several calls while it may be syncing. Each window of each table is one statement, so the window's bounds and its figures come from one read; but a change to rows in a window already read is not seen, and rows added above the scan are counted when the scan reaches them.
- Row bytes are UTF-8 lengths of text columns plus 8 bytes per integer column. SQLite stores integers in 1 to 8 bytes, so this overstates integer columns.
- Blob bytes come from the blob index in D1, not from listing the bucket, so an object without an index row is not counted.
- The admission counters in each account's Durable Object are not read.

## Bounds and cost

Accounts are read one at a time. Each tenant table is read in windows of its next 20,000 keys (`--window`, at most 100,000), starting below the smallest key. A pruned table, such as the changelog after devices acknowledge, costs one window per 20,000 rows that exist, whatever its key values. The script checks the time before each call and the rows read after it; rows read by a failed account count too. An account that crosses `--max-rows` (default 5,000,000) or `--max-seconds` (default 600) is dropped from the page, which ends with the cursor before that account; the next run reads it again. A page whose first account alone crosses a budget stops with an error that names the budget to raise.

Each call sends several statements in one `--command`, joined by `;\n`, and each statement is a single `SELECT` (a window is one `SELECT` of `UNION ALL` parts). Per account there is one call for the fixed statements and one per window round, in which every table that still has rows takes its next window. Each call starts wrangler's own entry script with this Node (no `npx`), with wrangler's telemetry off (`WRANGLER_SEND_METRICS=false`), a 120-second timeout, and about two Cloudflare API requests: a database lookup and the query.

A full run reads each row in `_vapor_entities` (twice where a plugin schema exists, for the projection estimate), `_vapor_changelog`, `_vapor_blob_refs`, and `_vapor_blob_cleanup`. It reads each `_vapor_blobs_meta` row about three times and the keys of each window once more to find its end. It also reads the device and plugin schema rows and the ledger row three times. A remote page with measured accounts reads up to `limit + 1` control rows twice. It writes no rows.

At Cloudflare's D1 price of $0.001 per million rows read beyond the 25 billion included each month, a run over 100 million stored rows costs about $0.20. The Cloudflare API allows 1,200 requests per five minutes per user ([limits](https://developers.cloudflare.com/fundamentals/api/reference/limits/)), about 600 calls; past that the API answers 429 for five minutes and the page stops with `rate-limit`. Each page's `Cost` line, on stderr, counts its calls, statements, and rows read.

## The first production run

Do these in order, and do not go on past a step whose result differs from what it says.

1. Run `--print-plan` and read the SQL and arguments that will be sent.
2. Create a test account on the production relay for this purpose alone, and sync a known set of synthetic rows to it: a few core tasks, a few Forum posts (so a projection table exists), two devices, one blob, and one deleted row. Run `--account <test account id> --json` against it only. Check: exit status 0; stdout is one JSON page; `size_after` and `rows_read` are present; the figures match the synthetic rows; `d1Bytes` is close to `ledgerD1Bytes`; the lookup accepts the UUID; nothing in the output but numbers, classes, and the label. With a `D1 Read` token, also check whether D1 refuses a write: send only the no-op `DELETE FROM _vapor_device_cursors WHERE 0`, by hand, to a separate empty scratch database or the test account's database, never another. It changes nothing even if the token allows it.
   Also check that the statements of one call run together: in the test account's output, every window's figures match the synthetic rows, and the D1 dashboard shows one query per call.
3. Force one failure on purpose, for example a wrong `CLOUDFLARE_ACCOUNT_ID`, and check that the script prints only the category and stops.
4. Run one page with `--limit 1`, then one with `--limit 5`, and compare the calls per account with the rows, and the `Cost` line with the rows read in the D1 dashboard. This output is operator-only: the `--limit 1` stderr names one real account's exact row count. Do not share either page's aggregate.
5. Only then run the full paged report, with working pages outside any git work tree, and share only the one merged aggregate.
