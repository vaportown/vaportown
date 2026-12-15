// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const IPHONE_BETA_API = "/api/iphone-beta";

export type IPhoneBetaAction =
  | { readonly action: "request"; readonly userId: string }
  | { readonly action: "withdraw"; readonly userId: string; readonly requestedAtMs: number };

export interface IPhoneBetaStatus {
  readonly userId: string;
  readonly requestedAtMs: number | null;
}

function timestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 8_640_000_000_000_000;
}

export function parseIPhoneBetaAction(body: Record<string, unknown> | null): IPhoneBetaAction | null {
  if (!body || typeof body.userId !== "string" || !body.userId.trim()) return null;
  const { action, userId, requestedAtMs } = body;
  const size = Object.keys(body).length;
  if (action === "request" && size === 2) return { action, userId };
  if (action === "withdraw" && size === 3 && timestamp(requestedAtMs)) return { action, userId, requestedAtMs };
  return null;
}

export function isIPhoneBetaStatus(value: unknown): value is IPhoneBetaStatus {
  return typeof value === "object" && value !== null && "userId" in value &&
    typeof value.userId === "string" && Boolean(value.userId.trim()) &&
    "requestedAtMs" in value && (value.requestedAtMs === null || timestamp(value.requestedAtMs));
}
