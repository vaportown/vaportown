// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { BOOKING_PATH, PORTAL_PATH } from "../data/enterprise";

const KEY = "vapor.auth.return";
export const IPHONE_BETA_PATH = `${PORTAL_PATH}?ios=1`;
const TTL_MS = 10 * 60 * 1000;

export function validAuthReturn(value: unknown): string | null {
  if (value === PORTAL_PATH || value === BOOKING_PATH || value === IPHONE_BETA_PATH || value === "/pricing?checkout=resume" ||
      value === "/pricing?checkout=resume&plan=monthly" || value === "/pricing?checkout=resume&plan=annual") return value;
  if (typeof value === "string" && /^\/device\?code=[A-Z2-9]{4}-[A-Z2-9]{4}(?:&client=ios)?$/.test(value)) return value;
  return null;
}

export function rememberAuthReturn(path: string): void {
  const safe = validAuthReturn(path);
  if (!safe) return;
  try { localStorage.setItem(KEY, JSON.stringify({ path: safe, createdAt: Date.now() })); } catch { /* private mode can disallow storage */ }
}

export function consumeAuthReturn(): string | null {
  try {
    const raw = localStorage.getItem(KEY); localStorage.removeItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as { path?: unknown; createdAt?: unknown };
    if (typeof value.createdAt !== "number" || Date.now() - value.createdAt > TTL_MS || value.createdAt > Date.now()) return null;
    return validAuthReturn(value.path);
  } catch { return null; }
}
