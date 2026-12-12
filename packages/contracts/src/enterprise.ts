// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export type EnterpriseAction =
  | { readonly action: "request" }
  | { readonly action: "cancel"; readonly requestedAtMs: number }
  | { readonly action: "resend"; readonly attemptedAtMs: number };

export function parseEnterpriseAction(body: Record<string, unknown> | null): EnterpriseAction | null {
  if (body?.action === "request") return { action: "request" };
  if (body?.action === "cancel" && typeof body.requestedAtMs === "number" && Number.isSafeInteger(body.requestedAtMs)) {
    return { action: "cancel", requestedAtMs: body.requestedAtMs };
  }
  if (body?.action === "resend" && typeof body.attemptedAtMs === "number" && Number.isSafeInteger(body.attemptedAtMs)) {
    return { action: "resend", attemptedAtMs: body.attemptedAtMs };
  }
  return null;
}

export type EnterpriseRequest =
  | { readonly state: "waiting"; readonly requestedAtMs: number; readonly attemptedAtMs: null }
  | { readonly state: "sending" | "sent" | "failed"; readonly requestedAtMs: number; readonly attemptedAtMs: number };

/** Only the delivery status crosses the HTTP boundary. */
export type EnterpriseStatus =
  | { readonly state: "idle" | "unavailable" }
  | { readonly state: "waiting"; readonly requestedAtMs: number; readonly expiresAtMs: number }
  | { readonly state: "sending" | "sent" | "failed"; readonly attemptedAtMs: number; readonly canResend: boolean };
