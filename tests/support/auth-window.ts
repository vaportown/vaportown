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
