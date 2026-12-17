// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { EnterpriseRequest } from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";

/** Serialized with billing and deletion by the account object. The conditional
 * claim also survives a restart or redelivery of a reconciled Stripe event. */
export function enterpriseCalls(db: D1DatabaseLike, accountId: string) {
  return {
    read: () => db.prepare(`SELECT delivery AS state, requested_at_ms AS requestedAtMs,
        attempted_at_ms AS attemptedAtMs FROM enterprise_calls WHERE account_id = ?`)
      .bind(accountId).first<EnterpriseRequest>(),

    request: (nowMs: number, expiredBeforeMs: number) => db.prepare(
      `INSERT INTO enterprise_calls (account_id, requested_at_ms)
       SELECT id, ? FROM users WHERE id = ?
       ON CONFLICT(account_id) DO UPDATE SET requested_at_ms = excluded.requested_at_ms
       WHERE delivery = 'waiting' AND requested_at_ms <= ?`,
    ).bind(nowMs, accountId, expiredBeforeMs).run(),

    cancel: (requestedAtMs: number) => db.prepare(
      "DELETE FROM enterprise_calls WHERE account_id = ? AND requested_at_ms = ? AND delivery = 'waiting'",
    ).bind(accountId, requestedAtMs).run(),

    claim: (request: EnterpriseRequest, nowMs: number) => db.prepare(
      `UPDATE enterprise_calls SET delivery = 'sending', attempted_at_ms = ?
       WHERE account_id = ? AND requested_at_ms = ? AND delivery = ? AND attempted_at_ms IS ?
       RETURNING account_id`,
    ).bind(nowMs, accountId, request.requestedAtMs, request.state, request.attemptedAtMs).first(),

    finish: (attemptedAtMs: number, sent: boolean) => db.prepare(
      `UPDATE enterprise_calls SET delivery = ?
       WHERE account_id = ? AND attempted_at_ms = ? AND delivery = 'sending'`,
    ).bind(sent ? "sent" : "failed", accountId, attemptedAtMs).run(),
  };
}
