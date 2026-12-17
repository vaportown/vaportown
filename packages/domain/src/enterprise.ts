// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { EnterpriseRequest, EnterpriseStatus } from "@vaportown/contracts";

/** A later, unrelated subscription must not trigger an old request. */
export const ENTERPRISE_REQUEST_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const ENTERPRISE_RESEND_DELAY_MS = 5 * 60 * 1000;

export function enterpriseStatus(request: EnterpriseRequest | null, nowMs: number): EnterpriseStatus {
  if (!request) return { state: "idle" };
  if (request.state === "waiting") {
    const expiresAtMs = request.requestedAtMs + ENTERPRISE_REQUEST_TTL_MS;
    return nowMs < expiresAtMs
      ? { state: "waiting", requestedAtMs: request.requestedAtMs, expiresAtMs }
      : { state: "idle" };
  }
  const canResend = nowMs >= request.attemptedAtMs + ENTERPRISE_RESEND_DELAY_MS;
  // A process may stop between provider acceptance and recording success.
  // Let the person request another copy, never repeat that attempt on a webhook.
  const state = request.state === "sending" && canResend ? "failed" : request.state;
  return { state, attemptedAtMs: request.attemptedAtMs, canResend };
}

/** Accept only a Google Calendar booking short link, without query data. */
export function isBookingUrl(value: unknown): value is string {
  return typeof value === "string" && /^https:\/\/calendar\.app\.google\/[a-zA-Z0-9_-]{8,128}$/.test(value);
}
