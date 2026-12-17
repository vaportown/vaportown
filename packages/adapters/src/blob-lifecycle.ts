// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { SyncBlobChange, UserD1DatabasePort, UserD1PreparedStatementPort } from "@vaportown/contracts";
import type { UserSyncQuotaRow } from "./user-d1-store.js";
import { TenantStateUnavailable } from "./tenant-state.js";

export const BLOB_HOLD_MS = 86_400_000;
export const BLOB_REPLAY_MS = 30 * BLOB_HOLD_MS;

// Only generations reserved under this protocol can become collectible. No
// backfill from the historical regex counts or ambiguous cleanup queue.
export const BLOB_LIFECYCLE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS _vapor_blob_state (
    sha256 TEXT NOT NULL, generation TEXT NOT NULL, bytes INTEGER NOT NULL CHECK(bytes>=0),
    managed INTEGER NOT NULL, ready INTEGER NOT NULL, hold_until_ms INTEGER NOT NULL,
    next_ms INTEGER, retiring INTEGER NOT NULL DEFAULT 0,
    published_refs INTEGER NOT NULL DEFAULT 0 CHECK(published_refs>=0),
    PRIMARY KEY (sha256,generation)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vapor_blob_due ON _vapor_blob_state(next_ms)
    WHERE managed=1 AND next_ms IS NOT NULL`,
  // One replacement per digest. The original stays pinned and charged even
  // after the active generation changes or is later collected.
  `CREATE TABLE IF NOT EXISTS _vapor_blob_repairs (
    sha256 TEXT PRIMARY KEY, source_generation TEXT NOT NULL,
    replacement_generation TEXT NOT NULL CHECK(replacement_generation != source_generation)
  )`,
] as const;

export interface StoredBlobMetaRow {
  readonly sha256: string;
  readonly bytes: number;
  readonly mime: string;
  readonly generation: string;
  readonly createdAtMs: number;
  readonly ready: boolean | null;
  readonly managed: boolean;
  readonly repairFrom: string | null;
  readonly repairTo: string | null;
  // Damaged counts block mutations. A download can verify the bytes independently.
  readonly refs: number | null;
  readonly holdUntilMs: number;
}

export interface BlobBinding extends SyncBlobChange {
  readonly generation: string;
}

export interface RetiredBlob {
  readonly sha256: string;
  readonly generation: string;
  readonly bytes: number;
}

// Record the count at publication on the exact generation in the same
// transaction as the digest ledger. A partial restore can leave a plausible
// positive count from a different commit. A frozen repair source stays bound.
const validCount = "typeof(r.refs)='integer' AND r.refs BETWEEN 0 AND 9007199254740991";
const matchesPublication = (state: "s" | "old") => `(${validCount}
  AND r.refs=${state}.published_refs AND (r.refs=0)=(${state}.next_ms IS NOT NULL))`;
// The snapshot verifier uses the same m (metadata), r (ledger), s (state),
// and p (repair) joins. A copy must reject every count that blocks publication.
export const blobReferenceCountSql = `CASE
  WHEN s.managed=1 OR p.source_generation=m.generation OR p.replacement_generation=m.generation
    THEN CASE WHEN ${matchesPublication("s")} THEN r.refs END
  WHEN r.refs IS NULL THEN 0 WHEN ${validCount} THEN r.refs END`;
const metadata = `SELECT m.sha256,m.bytes,m.mime,m.generation,m.created_at_ms AS createdAtMs,
  s.ready,s.managed,COALESCE(s.hold_until_ms,0) AS holdUntilMs,${blobReferenceCountSql} AS refs,
  p.source_generation AS repairFrom,p.replacement_generation AS repairTo
  FROM _vapor_blobs_meta m
  LEFT JOIN _vapor_blob_state s ON s.sha256=m.sha256 AND s.generation=m.generation
  LEFT JOIN _vapor_blob_refs r ON r.sha256=m.sha256
  LEFT JOIN _vapor_blob_repairs p ON p.sha256=m.sha256
  WHERE COALESCE(s.retiring,0)=0 AND (s.bytes IS NULL OR s.bytes=m.bytes) AND `;
type Stored = Omit<StoredBlobMetaRow, "ready" | "managed"> & { ready: number | null; managed: number | null };
function decode(row: Stored): StoredBlobMetaRow {
  return { ...row, managed: row.managed === 1, ready: row.ready === null ? null : row.ready === 1 };
}

// The guard is shared between resuming a staged upload and switching the
// active key. A missing or retiring generation never authorizes a PUT.
const pendingRepair = `SELECT p.replacement_generation FROM _vapor_blob_repairs p
  JOIN _vapor_blob_state old ON old.sha256=p.sha256 AND old.generation=p.source_generation
  JOIN _vapor_blob_state fresh ON fresh.sha256=p.sha256 AND fresh.generation=p.replacement_generation
  JOIN _vapor_blob_refs r ON r.sha256=p.sha256 JOIN _vapor_ledger l ON l.id=1
  WHERE p.sha256=_vapor_blobs_meta.sha256 AND p.source_generation=_vapor_blobs_meta.generation
    AND _vapor_blobs_meta.bytes=old.bytes AND _vapor_blobs_meta.mime=?
    AND p.source_generation=? AND p.replacement_generation=?
    AND old.bytes=? AND old.ready=0 AND old.managed=0 AND old.retiring=0
    AND ${matchesPublication("old")}
    AND fresh.bytes=old.bytes AND fresh.ready=0 AND fresh.managed=0 AND fresh.retiring=0
    AND json_extract(l.state,'$.accountId')=? AND json_extract(l.state,'$.d1DatabaseId')=?
    AND json_extract(l.state,'$.r2Bytes')>=2*old.bytes`;

// The actor checks readiness before spending resources on a batch. Recheck
// inside the SQL transaction that publishes entities, history and ledger.
// A mismatched generation or expired hold violates refs NOT NULL, rolling back
// the entire batch. D1 REST supplies bound numbers as decimal strings.
export function blobPublication(
  db: UserD1DatabasePort, links: Record<string, BlobBinding>, nowMs: number, headSeq: number,
): UserD1PreparedStatementPort[] {
  if (!Object.keys(links).length) return [];
  const plan = JSON.stringify(links);
  return [
    db.prepare(`INSERT INTO _vapor_blob_refs(sha256,refs,changed_ms,changed_seq)
      SELECT j.key, CASE
        WHEN m.generation IS NULL OR m.generation!=json_extract(j.value,'$.generation')
          OR s.retiring=1 OR (s.bytes IS NOT NULL AND s.bytes!=m.bytes)
          OR (${blobReferenceCountSql}) IS NULL THEN NULL
        WHEN json_extract(j.value,'$.link') IS NOT NULL AND (
          COALESCE(s.ready,0)!=1 OR (COALESCE(r.refs,0)=0 AND s.hold_until_ms<=?)
          OR m.mime!=json_extract(j.value,'$.link.mime')
          OR m.bytes!=COALESCE(json_extract(j.value,'$.link.bytes'),m.bytes)) THEN NULL
        WHEN s.managed=1 OR p.source_generation=m.generation THEN r.refs+json_extract(j.value,'$.delta')
        ELSE MAX(0,COALESCE(r.refs,0)+json_extract(j.value,'$.delta')) END, ?, ?
      FROM json_each(?) j LEFT JOIN _vapor_blobs_meta m ON m.sha256=j.key
      LEFT JOIN _vapor_blob_state s ON s.sha256=j.key AND s.generation=m.generation
      LEFT JOIN _vapor_blob_repairs p ON p.sha256=j.key
      LEFT JOIN _vapor_blob_refs r ON r.sha256=j.key WHERE 1
      ON CONFLICT(sha256) DO UPDATE SET refs=excluded.refs,changed_ms=excluded.changed_ms,changed_seq=excluded.changed_seq`)
      .bind(nowMs, nowMs, headSeq, plan),
    db.prepare(`UPDATE _vapor_blob_state SET (published_refs,next_ms)=(
      SELECT r.refs,CASE WHEN r.refs=0 THEN MAX(hold_until_ms,CAST(? AS INTEGER)) ELSE NULL END
      FROM _vapor_blob_refs r WHERE r.sha256=_vapor_blob_state.sha256)
      WHERE (sha256,generation) IN (SELECT key,json_extract(value,'$.generation') FROM json_each(?))
        AND retiring=0`)
      .bind(nowMs + BLOB_REPLAY_MS, plan),
  ];
}

export function createBlobLifecycle(
  db: UserD1DatabasePort, ensureSchema: () => Promise<void>, saveLedger: (ledger: UserSyncQuotaRow) => UserD1PreparedStatementPort,
) {
  return {
    async getBlobMeta(hash: string): Promise<StoredBlobMetaRow | null> {
      await ensureSchema();
      const row = await db.prepare(metadata + "m.sha256=?").bind(hash).first<Stored>();
      return row && decode(row);
    },

    async bindBlobChanges(plan: Record<string, SyncBlobChange>, nowMs: number) {
      const bindings: Record<string, BlobBinding> = {};
      const verify: StoredBlobMetaRow[] = [];
      if (Object.keys(plan).length) {
        const rows = await db.prepare(metadata + "m.sha256 IN (SELECT key FROM json_each(?))")
          .bind(JSON.stringify(plan)).all<Stored>();
        const byHash = new Map(rows.results.map(r => [r.sha256, decode(r)]));
        for (const [hash, change] of Object.entries(plan)) {
          const m = byHash.get(hash);
          // Forgetting an unregistered historical link cannot authorize deletion.
          if (!m && !change.link) continue;
          if (!m) return null;
          if (m.refs === null) throw new TenantStateUnavailable();
          if (change.link) {
            if (m.ready === false || (m.refs === 0 && m.holdUntilMs <= nowMs) ||
                m.mime !== change.link.mime || (change.link.bytes !== undefined && m.bytes !== change.link.bytes)) return null;
            verify.push(m);
          }
          bindings[hash] = { ...change, generation: m.generation };
        }
      }
      return { bindings, verify };
    },

    async reserveBlob(
      ledger: UserSyncQuotaRow, sha256: string, generation: string, bytes: number, mime: string, nowMs: number,
    ) {
      await ensureSchema();
      const until = nowMs + BLOB_HOLD_MS;
      // A pre-existing count could refer to history that predates typed roots.
      // Leave such a generation pinned even after successful verification.
      await db.batch([
        saveLedger(ledger),
        db.prepare(`INSERT INTO _vapor_blobs_meta (sha256,bytes,mime,generation,created_at_ms)
          VALUES (?,?,?,?,?)`).bind(sha256, bytes, mime, generation, nowMs),
        db.prepare(`INSERT INTO _vapor_blob_state (sha256,generation,bytes,managed,ready,hold_until_ms,next_ms)
          VALUES (?,?,?,NOT EXISTS(SELECT 1 FROM _vapor_blob_refs WHERE sha256=?),0,?,?)`)
          .bind(sha256, generation, bytes, sha256, until, until),
        db.prepare("INSERT OR IGNORE INTO _vapor_blob_refs(sha256,refs,changed_ms,changed_seq) VALUES (?,0,?,0)")
          .bind(sha256, nowMs),
      ]);
    },

    // Reserve the extra debit and freeze the exact source before storing any
    // bytes. A stale source or ledger violates NOT NULL and aborts the batch.
    async reserveBlobRepair(
      previous: UserSyncQuotaRow, next: UserSyncQuotaRow, source: StoredBlobMetaRow, replacement: string,
    ) {
      const { sha256, generation, bytes, mime } = source;
      await db.batch([
        db.prepare(`INSERT INTO _vapor_blob_repairs(sha256,source_generation,replacement_generation)
          VALUES(?,(SELECT m.generation FROM _vapor_blobs_meta m JOIN _vapor_blob_state s USING(sha256,generation)
            JOIN _vapor_blob_refs r USING(sha256) JOIN _vapor_ledger l ON l.id=1
            WHERE m.sha256=? AND m.generation=? AND m.bytes=? AND m.mime=? AND s.bytes=m.bytes
              AND s.managed=1 AND s.retiring=0 AND s.ready=0 AND ${matchesPublication("s")}
              AND json(l.state)=json(?)
              AND json_extract(l.state,'$.accountId')=? AND json_extract(l.state,'$.d1DatabaseId')=?
              AND json_extract(l.state,'$.r2Bytes')>=m.bytes
              AND json_extract(l.state,'$.r2Bytes')+m.bytes=CAST(? AS INTEGER)),?)`)
          .bind(sha256, sha256, generation, bytes, mime, JSON.stringify(previous), next.accountId,
            next.d1DatabaseId!, next.r2Bytes, replacement),
        db.prepare(`INSERT INTO _vapor_blob_state(sha256,generation,bytes,managed,ready,hold_until_ms,next_ms)
          SELECT sha256,?,bytes,0,0,hold_until_ms,next_ms FROM _vapor_blob_state WHERE sha256=? AND generation=?`)
          .bind(replacement, sha256, generation),
        db.prepare(`UPDATE _vapor_blob_state SET managed=0 WHERE sha256=? AND generation=?`)
          .bind(sha256, generation),
        saveLedger(next),
      ]);
    },

    async hasBlobRepair(ledger: UserSyncQuotaRow, source: StoredBlobMetaRow, replacement: string) {
      const { sha256, generation, bytes, mime } = source;
      return !!await db.prepare(`SELECT 1 FROM _vapor_blobs_meta WHERE sha256=? AND EXISTS (${pendingRepair})`)
        .bind(sha256, mime, generation, replacement, bytes, ledger.accountId, ledger.d1DatabaseId!).first();
    },

    // Only the active generation changes. Link counts, replay deadlines and
    // holds belong to the digest. A repeat cannot activate another generation.
    async swapBlobRepair(ledger: UserSyncQuotaRow, source: StoredBlobMetaRow, replacement: string, nowMs: number) {
      const { sha256, generation, bytes, mime } = source;
      const until = nowMs + BLOB_HOLD_MS;
      await db.batch([
        db.prepare(`UPDATE _vapor_blobs_meta SET generation=(${pendingRepair}),created_at_ms=? WHERE sha256=?`)
          .bind(mime, generation, replacement, bytes, ledger.accountId, ledger.d1DatabaseId!, nowMs, sha256),
        db.prepare(`UPDATE _vapor_blob_state SET managed=1,ready=1,hold_until_ms=MAX(hold_until_ms,CAST(? AS INTEGER)),
          published_refs=(SELECT refs FROM _vapor_blob_refs WHERE sha256=?),
          next_ms=CASE WHEN (SELECT refs FROM _vapor_blob_refs WHERE sha256=?)>0 THEN NULL ELSE
            MAX(CAST(? AS INTEGER),hold_until_ms,COALESCE(next_ms,0),COALESCE((
              SELECT changed_ms+? FROM _vapor_blob_refs WHERE sha256=? AND changed_seq>0),0)) END
          WHERE sha256=? AND generation=? AND managed=0 AND ready=0 AND retiring=0
            AND EXISTS (SELECT 1 FROM _vapor_blobs_meta WHERE sha256=? AND generation=?)`)
          .bind(until, sha256, sha256, until, BLOB_REPLAY_MS, sha256, sha256, replacement, sha256, replacement),
      ]);
    },

    // Mark an exact generation. Legacy rows can be verified but never adopted
    // for collection. A successful repeated PUT also renews the publication hold.
    async setBlobReady(hash: string, generation: string, ready: boolean, holdUntilMs = 0) {
      await db.prepare(`INSERT INTO _vapor_blob_state(sha256,generation,bytes,managed,ready,hold_until_ms)
        SELECT sha256,generation,bytes,0,?,? FROM _vapor_blobs_meta WHERE sha256=? AND generation=?
        ON CONFLICT(sha256,generation) DO UPDATE SET ready=excluded.ready,
          hold_until_ms=MAX(hold_until_ms,excluded.hold_until_ms),
          next_ms=MAX(next_ms,excluded.hold_until_ms)
        WHERE retiring=0`).bind(Number(ready), holdUntilMs, hash, generation).run();
    },

    // A late page can leave the actor just as its last replay root expires.
    // Grant its reader a download window without granting publication rights.
    async holdBlobReads(hashes: string[], nowMs: number) {
      if (!hashes.length) return;
      await db.prepare(`UPDATE _vapor_blob_state SET next_ms=?
        WHERE sha256 IN (SELECT value FROM json_each(?))
          AND managed=1 AND retiring=0 AND next_ms < ?`)
        .bind(nowMs + BLOB_HOLD_MS, JSON.stringify(hashes), nowMs + BLOB_HOLD_MS).run();
    },

    // A retirement intent and removal of the active binding commit together.
    // The same digest can be reserved again under a different immutable key.
    async nextReleasedBlob(nowMs: number, ledger: UserSyncQuotaRow, permit: () => boolean):
        Promise<{ nextMs: number | null; object?: RetiredBlob; limited?: boolean }> {
      const candidate = await db.prepare(`SELECT sha256,generation,bytes,next_ms,retiring
        FROM _vapor_blob_state WHERE managed=1 AND next_ms IS NOT NULL ORDER BY next_ms LIMIT 1`)
        .first<RetiredBlob & { next_ms: number; retiring: number }>();
      if (!candidate || candidate.next_ms > nowMs) return { nextMs: candidate?.next_ms ?? null };
      if (!permit()) return { nextMs: null, limited: true };
      const { sha256, generation } = candidate;
      const authorized = `EXISTS (SELECT 1 FROM _vapor_ledger WHERE id=1
        AND json_extract(state,'$.accountId')=? AND json_extract(state,'$.d1DatabaseId')=?
        AND json_extract(state,'$.r2Bytes')>=_vapor_blob_state.bytes)`;
      if (!candidate.retiring) {
        await db.batch([
          db.prepare(`UPDATE _vapor_blob_state SET retiring=1 WHERE sha256=? AND generation=?
            AND managed=1 AND retiring=0 AND published_refs=0 AND next_ms<=? AND hold_until_ms<=?
            AND EXISTS (SELECT 1 FROM _vapor_blob_refs r JOIN _vapor_blobs_meta m ON m.sha256=r.sha256
              WHERE r.sha256=_vapor_blob_state.sha256 AND m.generation=_vapor_blob_state.generation
                AND m.bytes=_vapor_blob_state.bytes AND r.refs=0
                AND (r.changed_seq=0 OR (r.changed_seq<=? AND r.changed_ms<=?)))
            AND ${authorized}`)
            .bind(sha256, generation, nowMs, nowMs, ledger.watermarkSeq, nowMs - BLOB_REPLAY_MS,
              ledger.accountId, ledger.d1DatabaseId!),
          db.prepare(`DELETE FROM _vapor_blob_refs WHERE sha256=? AND refs=0 AND EXISTS (
            SELECT 1 FROM _vapor_blob_state s JOIN _vapor_blobs_meta m USING(sha256,generation)
            WHERE s.sha256=? AND s.generation=? AND s.managed=1 AND s.retiring=1)`)
            .bind(sha256, sha256, generation),
          db.prepare(`DELETE FROM _vapor_blobs_meta WHERE sha256=? AND generation=? AND EXISTS (
            SELECT 1 FROM _vapor_blob_state WHERE sha256=? AND generation=? AND managed=1 AND retiring=1)`)
            .bind(sha256, generation, sha256, generation),
          // Cursors that block an old release must not starve a later due upload.
          db.prepare(`UPDATE _vapor_blob_state SET next_ms=? WHERE sha256=? AND generation=?
            AND managed=1 AND retiring=0 AND next_ms<=?`).bind(nowMs + BLOB_HOLD_MS, sha256, generation, nowMs),
        ]);
      }
      const object = await db.prepare(`SELECT sha256,generation,bytes FROM _vapor_blob_state
        WHERE sha256=? AND generation=? AND managed=1 AND retiring=1 AND published_refs=0 AND ${authorized} AND NOT EXISTS (
          SELECT 1 FROM _vapor_blobs_meta WHERE sha256=? AND generation=?)`)
        .bind(sha256, generation, ledger.accountId, ledger.d1DatabaseId!, sha256, generation).first<RetiredBlob>();
      return object ? { nextMs: nowMs, object } : { nextMs: nowMs };
    },

    async deferBlobCleanup(object: RetiredBlob, due: number) {
      await db.prepare(`UPDATE _vapor_blob_state SET next_ms=?
        WHERE sha256=? AND generation=? AND managed=1 AND retiring=1`)
        .bind(due, object.sha256, object.generation).run();
    },

    async finishBlobCleanup(ledger: UserSyncQuotaRow, object: RetiredBlob) {
      const { sha256, generation, bytes } = object;
      // Never write back a stale ledger snapshot. The exact retiring generation
      // owns the debit until storage confirms deletion. A repeat is a no-op.
      const intent = "sha256=? AND generation=? AND bytes=? AND managed=1 AND retiring=1";
      await db.batch([
        db.prepare(`UPDATE _vapor_ledger SET state=CASE WHEN json_extract(state,'$.accountId')=?
          AND json_extract(state,'$.d1DatabaseId')=? AND json_extract(state,'$.r2Bytes')>=CAST(? AS INTEGER)
          THEN json_set(state,'$.r2Bytes',json_extract(state,'$.r2Bytes')-?) ELSE NULL END
          WHERE id=1 AND EXISTS(SELECT 1 FROM _vapor_blob_state WHERE ${intent})`)
          .bind(ledger.accountId, ledger.d1DatabaseId!, bytes, bytes, sha256, generation, bytes),
        db.prepare(`DELETE FROM _vapor_blob_state WHERE ${intent} AND EXISTS(SELECT 1 FROM _vapor_ledger WHERE id=1)`)
          .bind(sha256, generation, bytes),
      ]);
    },
  };
}
