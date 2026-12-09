# Storage report

`scripts/storage-report.mjs` shows how many bytes each account holds in its tenant D1 database and in blob storage, and how close each is to the caps in `packages/contracts/src/sync.ts` (500 MiB of D1, 10 GiB of blobs). It reads sizes and counts, never stored values.

It is an operator script, not a route. The relay has no operator authorization, so the script runs on the operator's machine with the operator's own `wrangler login` and talks to D1 only. It adds no secret, no route, and no Durable Object request, and it changes nobody's access to data.

## Run it

1. Run `node --import tsx scripts/storage-report.mjs --dry-run`. It builds fixture accounts in memory with the relay's tenant schema and reports on them, with no credentials and no network.
2. Check the login with `npx --no-install wrangler whoami`. Set `CLOUDFLARE_ACCOUNT_ID` so wrangler does not look the Cloudflare account up on every call.
3. Run `node --import tsx scripts/storage-report.mjs --control-db <control database name or id> --out page-1.json`. It reads up to 25 registrations (`--limit`, at most 200) from `user_sync_databases`, then each tenant database in turn, and prints a summary and the next cursor.
4. Repeat with `--cursor <next cursor> --out page-2.json` until the next cursor is `none`.
5. Combine the pages with `--merge page-1.json page-2.json`. Add `--json` to print the page itself rather than the summary.

`--account <id>` reports one account under its id. Every other run labels accounts `acct-` and 16 hex digits of an HMAC-SHA-256 of the account id, under a key made for that run and never saved, so a label means nothing outside its run.

Each page gives, per account: D1 file size and its share of the cap, row and byte counts per class, blob bytes and object counts and their share of the cap, the three largest classes, tombstones, and this month's writes and blob puts from the quota ledger. Across the accounts of the page (or of merged pages) it gives totals per class, the median, 90th and 99th percentile (nearest rank), and maximum of D1 and blob bytes, and how many accounts are over 50% and 80% of each cap and at or over 100%.

## What it reads

Per tenant database, `COUNT(*)`, `SUM(length(CAST(column AS BLOB)))`, and `SUM` of the stored size columns (`_vapor_blobs_meta.bytes`, `_vapor_blob_cleanup.bytes`), grouped into a fixed list of classes (`STORAGE_CLASS_NAMES`):

| Class | Source |
| --- | --- |
| `entities:<row class>` | `_vapor_entities`, the latest state of each synced row |
| `changelog:<row class>` | `_vapor_changelog`, changes kept until devices acknowledge them |
| `relay.blob_index`, `relay.devices`, `relay.plugin_schemas`, `relay.ledger` | The relay's own tables in the tenant database |
| `blobs.referenced`, `blobs.unreferenced`, `blobs.cleanup_queued` | Blob objects by reference count, from the blob index |

A row class comes from a fixed mapping of namespace and table to a literal: `core.tasks`, `core.record_facets`, `core.plugins`, the five Forum tables (`forum.threads`, `forum.posts`, `forum.tasks`, `forum.questions`, `forum.decisions`), and `core.other`, `forum.other`, or `plugin.other` for any other table. The mapping runs inside the statement, so a table name never leaves the database.

From the quota ledger it reads four numbers (`d1Bytes`, `r2Bytes`, `monthlyWriteOps`, `monthlyBlobPuts`) and whether the ledger's month is the current one. The file size is D1's `meta.size_after`. From the control database it reads the row number, account id, and database id of each registration, to address the tenant database and make the label; the output holds neither id.

## What it never reads

Row values, primary keys, clocks, device ids, blob digests, MIME types, plugin schemas, and times stay in the database: a statement names them only inside `length()`. The script sends no request to R2 or to a Durable Object, so it never reads a blob body.

Every result row is checked before use, and every page before it is printed or saved: a field must be a number, a class from the fixed list, or a label. `tests/integration/storage-report.test.ts` parses every statement and fails if one selects a value column, and checks that the output does not change when stored values change but keep their lengths.

## Limits of the figures

- Row bytes are UTF-8 lengths of text columns plus 8 bytes per integer column. The rest of the file size is indexes, plugin projection tables, and free pages.
- Blob bytes come from the blob index in D1, not from listing the bucket, so an object without an index row is not counted.
- The admission counters in each account's Durable Object are not read.
- A failed account is counted under `failedAccounts` and not described.

## Bounds and cost

Accounts are read one at a time. Each tenant table is read in rowid windows of 20,000 rows (`--window`), so no statement scans more than one window of one table. The script checks the time before each call and the rows read after it. An account that crosses `--max-rows` (default 5,000,000) or `--max-seconds` (default 600) is dropped from the page, which ends with the cursor before that account; the next run reads it again. A page whose first account alone crosses a budget stops with an error that names the budget to raise. Every statement is a single `SELECT`, and the local runner also switches SQLite to `query_only`.

A full run reads each stored row once:

- every row of `_vapor_entities`, `_vapor_changelog`, `_vapor_blob_refs`, and `_vapor_blob_cleanup`;
- each `_vapor_blobs_meta` row twice, once with its reference count;
- the device and plugin schema rows, and the ledger row three times;
- `limit + 1` control rows per page.

It writes no rows. It makes one wrangler call per account for the fixed statements and one per window, and each call is a D1 query request plus a database lookup. At Cloudflare's D1 price of $0.001 per million rows read beyond the 25 billion included each month, a run over 100 million stored rows costs at most $0.10. The `Cost` line of each page counts the statements and rows read for that page.
