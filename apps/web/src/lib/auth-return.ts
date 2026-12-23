// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const KEY = "vapor.auth.return";
const TTL_MS = 10 * 60 * 1000;

/** The pages that a person can come from to sign in. Nothing else counts, so no link can lead to another site. */
export function validAuthReturn(value: unknown): string | null {
  return typeof value === "string" && /^\/(?:account|device(?:\?code=[A-Z2-9]{4}-[A-Z2-9]{4}(?:&client=ios)?)?)$/.test(value) ? value : null;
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
