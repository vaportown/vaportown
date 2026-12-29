// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import type { D1DatabaseLike } from "@vaportown/db";

const DAY = 86_400_000;

// Attempts belong to a UTC day. Cloudflare's scheduledTime can be past the minute,
// such as 04:17:01, so a first attempt and its retry may not share an instant.
// A late run cannot replace a newer day. Any fully successful attempt on the
// same day wins over an interrupted or failed one.
// D1 binds each number as REAL. The cast keeps the division to whole days.
export async function recordDistributionHealth(db: D1DatabaseLike, scheduledMs: number, ok: boolean): Promise<void> {
  const write = await db.prepare(`
    INSERT INTO distribution_health (singleton, scheduled_ms, succeeded) VALUES (1, CAST(? AS INTEGER), ?)
    ON CONFLICT(singleton) DO UPDATE SET scheduled_ms = excluded.scheduled_ms, succeeded = excluded.succeeded
    WHERE excluded.scheduled_ms / ${DAY} > scheduled_ms / ${DAY}
       OR (excluded.scheduled_ms / ${DAY} = scheduled_ms / ${DAY} AND excluded.succeeded > succeeded)
  `).bind(scheduledMs, Number(ok)).run();
  if (!write.success) throw new Error("Distribution heartbeat write failed.");
}

function heartbeat(db: D1DatabaseLike) {
  return db.prepare("SELECT scheduled_ms, succeeded FROM distribution_health WHERE singleton = 1")
    .first<{ scheduled_ms: number; succeeded: number }>();
}

export async function needsDistributionRetry(db: D1DatabaseLike, slot: number): Promise<boolean> {
  const row = await heartbeat(db);
  if (!row) return true;
  const age = Math.floor(slot / DAY) - Math.floor(row.scheduled_ms / DAY);
  return age > 0 || (age === 0 && row.succeeded === 0);
}

export async function distributionHealthy(db: D1DatabaseLike, nowMs: number): Promise<boolean> {
  const row = await heartbeat(db);
  // At 04:17 UTC daily, allow the next trigger one hour to finish.
  return row?.succeeded === 1 && Number.isSafeInteger(row.scheduled_ms) &&
    row.scheduled_ms <= nowMs && nowMs - row.scheduled_ms < 25 * 3_600_000;
}

export type DistributionRoute = "cli_script" | "desktop_feed" | "check_ok" | "check_unavailable";

export async function countDistributionRequest(db: D1DatabaseLike, day: number, route: DistributionRoute) {
  const write = await db.prepare("INSERT INTO distribution_requests VALUES(?,?,1) ON CONFLICT(day,route) DO UPDATE SET total=total+1")
    .bind(day, route).run();
  if (!write.success) throw new Error("Counter unavailable");
}

// Only closed UTC days are eligible. A failed submission leaves the counters
// available to the next scheduled attempt. Never delete the open day's counts.
export async function closedRequestCounts(db: D1DatabaseLike, today: number) {
  const rows = await db.prepare("SELECT day,route,total FROM distribution_requests WHERE day<? AND day>=?")
    .bind(today, today - 7).all<{ day: number; route: DistributionRoute; total: number }>();
  if (!rows.success) throw new Error("Counter read failed");
  return rows.results;
}

export async function clearClosedCounts(db: D1DatabaseLike, today: number) {
  if (!(await db.prepare("DELETE FROM distribution_requests WHERE day<?").bind(today).run()).success) {
    throw new Error("Counter cleanup failed");
  }
}
