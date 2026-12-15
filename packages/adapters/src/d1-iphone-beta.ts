// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { IPhoneBetaAction, IPhoneBetaStatus } from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";

const active = "s.id = ? AND s.account_id = ? AND s.revoked_at_ms IS NULL AND s.expires_at_ms > ?";

/** Recheck the session in the write itself. A stale tab cannot withdraw a newer request. */
export async function iphoneBeta(
  db: D1DatabaseLike,
  session: { readonly id: string; readonly userId: string },
  nowMs: number,
  action?: IPhoneBetaAction,
): Promise<IPhoneBetaStatus | null> {
  if (action && action.userId !== session.userId) return null;
  const scope = [session.id, session.userId, nowMs];
  if (action?.action === "request") {
    await db.prepare(`INSERT INTO iphone_beta_requests (account_id, requested_at_ms)
      SELECT s.account_id, ? FROM sessions s WHERE ${active}
      ON CONFLICT(account_id) DO NOTHING`).bind(nowMs, ...scope).run();
  } else if (action?.action === "withdraw") {
    await db.prepare(`DELETE FROM iphone_beta_requests
      WHERE account_id = ? AND requested_at_ms = ? AND EXISTS (SELECT 1 FROM sessions s WHERE ${active})`)
      .bind(session.userId, action.requestedAtMs, ...scope).run();
  }
  const row = await db.prepare(`SELECT s.account_id AS userId, b.requested_at_ms AS requestedAtMs
    FROM sessions s LEFT JOIN iphone_beta_requests b ON b.account_id = s.account_id WHERE ${active}`)
    .bind(...scope).first<IPhoneBetaStatus>();
  return row && { ...row };
}
