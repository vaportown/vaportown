// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Report-only preflight over trusted, same-cut local SQLite snapshots. Reads no
// entity payloads, writes no source data, and never opens a provider connection.
//   node scripts/audit-blob-storage.mjs --control directory.db --at-ms 1893456000000 \
//     [--inventory keys.ndjson] tenant1.db tenant2.db
// Optional NDJSON starts with {"prefix":"users/","complete":true}, followed by
// {"key":"users/<account>/blobs/<digest>/<generation>","size":8502} per R2 key.
// An inventory shows presence and size only. Counts cannot authorize erasure.
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";

function snapshot(path, read) {
  const db = new DatabaseSync(path, { readOnly: true, allowExtension: false });
  try {
    db.exec("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF; BEGIN");
    return read(db);
  } finally { db.close(); }
}

function requireSnapshot(ok) {
  if (!ok) throw new Error("Incomplete or inconsistent snapshot");
}

async function report() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { control: { type: "string" }, "at-ms": { type: "string" }, inventory: { type: "string" } },
  });
  const now = Number(values["at-ms"]);
  requireSnapshot(values.control && Number.isSafeInteger(now) && now >= 0 && positionals.length);
  const accounts = new Set();
  const databases = new Set();
  const expected = new Map();
  const counts = {
    snapshots: 0, activeGenerations: 0, heldGenerations: 0, legacyGenerations: 0,
    stagedGenerations: 0, overdueGenerations: 0, retiringGenerations: 0, protectedRepairGenerations: 0,
    unboundReferenceDigests: 0, ambiguousLegacyIntents: 0, unmatchedDebits: 0,
  };
  snapshot(values.control, directory => {
    const lookup = directory.prepare("SELECT database_id FROM user_sync_databases WHERE account_id=?");
    for (const path of positionals) snapshot(path, db => {
      const ledger = JSON.parse(db.prepare("SELECT state FROM _vapor_ledger WHERE id=1").get().state);
      const { accountId, d1DatabaseId } = ledger;
      requireSnapshot(typeof accountId === "string" && /^[a-z0-9_-]{1,54}$/.test(accountId)
        && typeof d1DatabaseId === "string" && d1DatabaseId.length > 0
        && !accounts.has(accountId) && !databases.has(d1DatabaseId)
        && lookup.get(accountId)?.database_id === d1DatabaseId);
      accounts.add(accountId);
      databases.add(d1DatabaseId);
      counts.snapshots++;
      counts.unboundReferenceDigests += db.prepare(`SELECT count(*) AS n FROM _vapor_blob_refs r
        LEFT JOIN _vapor_blobs_meta m ON m.sha256=r.sha256 WHERE r.refs>0 AND m.sha256 IS NULL`).get().n;
      counts.ambiguousLegacyIntents += db.prepare("SELECT count(*) n FROM _vapor_blob_cleanup").get().n;
      const tracked = !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='_vapor_blob_state'").get();
      const repairs = !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='_vapor_blob_repairs'").get();
      let debit = 0;
      function record(row, readable) {
        const key = `users/${accountId}/blobs/${row.sha256}/${row.generation}`;
        requireSnapshot(!expected.has(key) && Number.isSafeInteger(row.bytes) && row.bytes >= 0);
        debit += row.bytes;
        if (values.inventory) expected.set(key, { bytes: row.bytes, readable });
      }
      const status = tracked ? "s.managed,s.ready,s.hold_until_ms,s.next_ms,s.retiring,s.published_refs" : "0 managed";
      const join = (tracked ? "LEFT JOIN _vapor_blob_state s USING(sha256,generation)" : "")
        + (repairs ? " LEFT JOIN _vapor_blob_repairs p USING(sha256)" : "");
      const repaired = repairs ? "m.generation IN (p.source_generation,p.replacement_generation)" : "0";
      for (const row of db.prepare(`SELECT m.*,r.refs,${status},${repaired} AS repaired FROM _vapor_blobs_meta m
          LEFT JOIN _vapor_blob_refs r USING(sha256) ${join}`).iterate()) {
        requireSnapshot(!row.retiring);
        if (row.managed === 1 || row.repaired) {
          requireSnapshot(Number.isSafeInteger(row.refs) && row.refs >= 0 && row.refs === row.published_refs);
          requireSnapshot((row.refs === 0) === (row.next_ms !== null));
        }
        counts.activeGenerations++;
        if (row.managed !== 1) counts.legacyGenerations++;
        if (row.ready === 0) counts.stagedGenerations++;
        if (row.managed === 1 && row.refs === 0 && row.hold_until_ms <= now && row.next_ms !== null && row.next_ms <= now) {
          counts.overdueGenerations++;
        } else counts.heldGenerations++;
        record(row, row.ready !== 0);
      }
      if (tracked) {
        for (const row of db.prepare("SELECT sha256,generation,bytes FROM _vapor_blob_state WHERE retiring=1").iterate()) {
          counts.retiringGenerations++;
          record(row, false);
        }
        if (repairs) {
          // Account for a staged replacement or a protected original exactly
          // once, excluding the active and retiring generations counted above.
          for (const row of db.prepare(`SELECT s.sha256,s.generation,s.bytes FROM _vapor_blob_state s
              JOIN _vapor_blob_repairs p ON s.sha256=p.sha256 AND s.generation IN (p.source_generation,p.replacement_generation)
              LEFT JOIN _vapor_blobs_meta m ON m.sha256=s.sha256 AND m.generation=s.generation
              WHERE s.managed=0 AND s.retiring=0 AND m.sha256 IS NULL`).iterate()) {
            counts.protectedRepairGenerations++;
            record(row, false);
          }
        }
      }
      if (debit !== ledger.r2Bytes) counts.unmatchedDebits++;
    });
  });
  let inventory = null;
  if (values.inventory) {
    let header = false;
    inventory = { missingReadableGenerations: 0, sizeMismatches: 0, unregisteredObjects: 0 };
    const lines = createInterface({ input: createReadStream(values.inventory), crlfDelay: Infinity });
    for await (const line of lines) {
      const entry = JSON.parse(line);
      if (!header) {
        requireSnapshot(entry.prefix === "users/" && entry.complete === true);
        header = true;
        continue;
      }
      requireSnapshot(typeof entry.key === "string" && Number.isSafeInteger(entry.size) && entry.size >= 0);
      const match = /^users\/([^/]+)\/blobs\//.exec(entry.key);
      if (!match || !accounts.has(match[1])) continue;
      const registered = expected.get(entry.key);
      if (!registered) inventory.unregisteredObjects++;
      else {
        if (registered.bytes !== entry.size) inventory.sizeMismatches++;
        expected.delete(entry.key);
      }
    }
    requireSnapshot(header);
    for (const { readable } of expected.values()) if (readable) inventory.missingReadableGenerations++;
  }
  return { ...counts, inventory };
}

try {
  console.log(JSON.stringify(await report()));
} catch {
  // Even filesystem and SQLite errors can include account identifiers.
  console.error("Blob audit failed. Check the snapshot set, directory identities, timestamp, and inventory format.");
  process.exitCode = 1;
}
