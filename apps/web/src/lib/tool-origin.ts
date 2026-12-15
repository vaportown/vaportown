// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The builder appends paths to the exact string the reader types. Reject
// path or credential components even if URL would normalize them away.
export function isSiteOrigin(value: string): boolean {
  const origin = value.trim();
  if (!/^https?:\/\/[^/?#@\\\s]+\/?$/i.test(origin)) return false;
  try {
    return new URL(origin).hostname.length > 0;
  } catch {
    return false;
  }
}
