// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Five issuances fill the window. Retry a fresh sixth token one millisecond
// before the oldest request reaches ten minutes, at ten minutes and just after.
export const windowRequests = [
  [1, "MagicLinkIssued"],
  [2, "MagicLinkIssued"],
  [3, "MagicLinkIssued"],
  [4, "MagicLinkIssued"],
  [5, "MagicLinkIssued"],
  [600_000, "RATE_LIMITED"],
  [600_001, "RATE_LIMITED"],
  [600_002, "MagicLinkIssued"],
] as const;

// Each case starts with a new link at 1 ms. Rotation cases redeem it at 2 ms.
// Fix both lifetimes independently of the implementation and of the Lean model.
export const issuedAt = 1;
export const verifiedAt = 2;
export const linkExpiresAt = issuedAt + 15 * 60_000;
export const sessionExpiresAt = verifiedAt + 30 * 24 * 60 * 60_000;
export const expiryCases = [
  { offset: -1, link: "MagicLinkVerified", rotation: "SessionRotated" },
  { offset: 0, link: "EXPIRED_TOKEN", rotation: "SESSION_EXPIRED" },
  { offset: 1, link: "EXPIRED_TOKEN", rotation: "SESSION_EXPIRED" },
] as const;
