// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { BLOB_HOLD_MS, TenantStateUnavailable, type createUserD1Store, type DeviceCursor, type UserSyncQuotaRow } from "@vaportown/adapters";
import type { UserBlobStorePort } from "@vaportown/contracts";
import { computeWatermarkSeq, SYNC_OFFLINE_WATERMARK_TTL_MS } from "@vaportown/domain";
import type { SyncBudgetSql } from "./sync-admission";

export interface SyncStorage {
  readonly sql?: SyncBudgetSql;
  transactionSync?<T>(run: () => T): T;
  deleteAll?(): Promise<void>;
  deleteAlarm?(): Promise<void>;
  getAlarm?(): Promise<number | null>;
  setAlarm?(time: number): Promise<void>;
}

export const MAINTENANCE_SLICE_MS = 5 * 60_000;
const MAX_LOG_DELETES = 250;
type Job = { account: string; databaseId: string; due: number };

// Persist the target before modifying the tenant. A DO has one alarm slot.
// Leave another owner's scheduled alarm alone, even when ours is earlier.
export class SyncMaintenance {
  private ready = false;

  constructor(private readonly storage: SyncStorage | undefined) {}

  job(): Job | null {
    if (!this.storage?.sql || !this.storage.getAlarm || !this.storage.setAlarm) return null;
    if (!this.ready) {
      this.storage.sql.exec(`CREATE TABLE IF NOT EXISTS sync_maintenance (
        id INTEGER PRIMARY KEY CHECK(id=1),account TEXT NOT NULL,databaseId TEXT NOT NULL,due INTEGER NOT NULL)`);
      this.ready = true;
    }
    const row = this.storage.sql.exec("SELECT account,databaseId,due FROM sync_maintenance WHERE id=1").toArray()[0];
    return row ? { account: String(row.account), databaseId: String(row.databaseId), due: Number(row.due) } : null;
  }

  async schedule(account: string, databaseId: string, due: number) {
    if (!this.storage?.sql || !this.storage.getAlarm || !this.storage.setAlarm) return;
    const job = this.job();
    const actual = await this.storage.getAlarm();
    if (job && job.account === account && job.databaseId === databaseId && actual === job.due && actual <= due) return;
    this.storage.sql.exec(`INSERT INTO sync_maintenance(id,account,databaseId,due) VALUES(1,?,?,?)
      ON CONFLICT(id) DO UPDATE SET account=excluded.account,databaseId=excluded.databaseId,due=excluded.due`,
      account, databaseId, due);
    if (actual === null || job?.due === actual) await this.storage.setAlarm(due);
  }

  forget() {
    if (this.job()) this.storage!.sql!.exec("DELETE FROM sync_maintenance WHERE id=1");
    // Account deletion can erase the table and lose its acknowledgement.
    // Re-open storage on retry, including retries on a warm actor.
    this.ready = false;
  }
}

export function nextQuotaMonth(nowMs: number) {
  const now = new Date(nowMs);
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
}

// Re-evaluate persisted work on each slice. Saving the watermark is separate
// from trimming, so a restart between them resumes at the oldest surviving row.
export async function maintainTenant(opts: {
  store: ReturnType<typeof createUserD1Store>;
  ledger: UserSyncQuotaRow;
  nowMs: number;
  take(resource: "readRows" | "writeRows" | "blobRequests", units: number): boolean;
  blobs: UserBlobStorePort | null;
  ack: DeviceCursor | null;
}) {
  const { ledger, store, nowMs, take, blobs, ack } = opts;
  const background = ack === null;
  let watermarkSeq = ledger.watermarkSeq;
  let next: number | null = null;
  const schedule = (at: number) => { next = Math.min(next ?? at, at); };
  const limited = () => ({ watermarkSeq, next: nextQuotaMonth(nowMs) });
  // Record a reader even when no history can be trimmed or the scan is
  // over budget. Otherwise let the scan see its new cursor in the same batch.
  const needsScan = watermarkSeq < ledger.headSeq;
  const scan = needsScan && take("readRows", 514);
  if (ack && !scan) await store.upsertDeviceCursor(ack.deviceId, ack.ackedSeq, ack.updatedAtMs);
  if (needsScan) {
    if (!scan) return limited();
    const cursors = await store.recordAndListCursors(ack, nowMs - SYNC_OFFLINE_WATERMARK_TTL_MS, ledger.headSeq);
    if (cursors.length <= 256) {
      const target = computeWatermarkSeq(cursors, ledger.headSeq, nowMs);
      if (!Number.isSafeInteger(target) || target < 0 || target > ledger.headSeq) {
        throw new TenantStateUnavailable();
      }
      if (target > watermarkSeq) {
        if (!take("writeRows", 1)) return limited();
        await store.saveLedger({ ...ledger, watermarkSeq: target }).run();
        watermarkSeq = target;
      }
      for (const cursor of cursors) {
        if (cursor.ackedSeq < ledger.headSeq) schedule(cursor.updatedAtMs + SYNC_OFFLINE_WATERMARK_TTL_MS + 1);
      }
    } else {
      schedule(nowMs + BLOB_HOLD_MS);
    }
  }
  if (watermarkSeq > 1 && (background || watermarkSeq > ledger.watermarkSeq)) {
    if (!take("readRows", MAX_LOG_DELETES * 3 + 1)) return limited();
    const backlog = await store.changelogBacklog(watermarkSeq, MAX_LOG_DELETES);
    if (backlog > 0) {
      const count = Math.min(backlog, MAX_LOG_DELETES);
      if (!take("writeRows", count)) return limited();
      await store.gcChangelog(watermarkSeq, count);
      if (backlog > count) schedule(nowMs + MAINTENANCE_SLICE_MS);
    }
  }
  if (blobs) {
    const count = background ? 4 : 1;
    for (let n = 0; n < count; n++) {
      if (!take("readRows", 24)) return limited();
      const work = await store.nextReleasedBlob(nowMs, { ...ledger, watermarkSeq }, () => take("writeRows", 14));
      if (work.limited) return limited();
      if (work.nextMs === null) break;
      if (work.nextMs > nowMs) { schedule(work.nextMs); break; }
      if (work.object) {
        if (!take("blobRequests", 1)) return limited();
        const { sha256, generation } = work.object;
        try {
          await blobs.delete(ledger.accountId, `${sha256}/${generation}`);
          await store.finishBlobCleanup(ledger, work.object);
        } catch {
          // A persistently unavailable object must not block the rest of the queue.
          const retry = nowMs + 3_600_000;
          await store.deferBlobCleanup(work.object, retry);
          schedule(retry);
        }
      }
      if (n === count - 1) schedule(nowMs + MAINTENANCE_SLICE_MS);
    }
  }
  return { watermarkSeq, next };
}
