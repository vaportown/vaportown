// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { D1DatabaseLike } from "@vaportown/db";

// A late run cannot replace a newer day. Any fully successful attempt at the
// same scheduled instant wins over an interrupted or failed duplicate.
export async function recordDistributionHealth(db: D1DatabaseLike, scheduledMs: number, ok: boolean): Promise<void> {
  const write = await db.prepare(`
    INSERT INTO distribution_health (singleton, scheduled_ms, succeeded) VALUES (1, ?, ?)
    ON CONFLICT(singleton) DO UPDATE SET scheduled_ms = excluded.scheduled_ms, succeeded = excluded.succeeded
    WHERE excluded.scheduled_ms > scheduled_ms
       OR (excluded.scheduled_ms = scheduled_ms AND excluded.succeeded > succeeded)
  `).bind(scheduledMs, Number(ok)).run();
  if (!write.success) throw new Error("Distribution heartbeat write failed.");
}

function heartbeat(db: D1DatabaseLike) {
  return db.prepare("SELECT scheduled_ms, succeeded FROM distribution_health WHERE singleton = 1")
    .first<{ scheduled_ms: number; succeeded: number }>();
}

export async function needsDistributionRetry(db: D1DatabaseLike, slot: number): Promise<boolean> {
  const row = await heartbeat(db);
  return !row || row.scheduled_ms < slot || (row.scheduled_ms === slot && row.succeeded === 0);
}

export async function distributionHealthy(db: D1DatabaseLike, nowMs: number): Promise<boolean> {
  const row = await heartbeat(db);
  // At 04:17 UTC daily, allow the next trigger one hour to finish.
  return row?.succeeded === 1 && Number.isSafeInteger(row.scheduled_ms) &&
    row.scheduled_ms <= nowMs && nowMs - row.scheduled_ms < 25 * 3_600_000;
}
