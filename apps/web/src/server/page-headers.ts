// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * What every page carries. Cloudflare adds its analytics script to HTML unless the page says `no-transform`,
 * and /privacy says that there is none.
 */
export const PAGE_HEADERS = {
  "cache-control": "no-cache, no-transform",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
} as const;
