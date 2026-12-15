// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// spec[ref view.remote.stills-sealed] The relay sees a bounded message in each
// direction. The native endpoints own the keys, sequence, and tab identity.
export const browserViewFeature = "browser-view-stills-v1";
export const browserViewAudience = "vapor.browser.view.v1";
export const maxBrowserRequest = 16 * 1024;
export const maxBrowserReply = 512 * 1024;
export interface BrowserViewRequest {
  host_id: string;
  envelope: string;
}
export interface BrowserViewReply {
  type: "browser_view_reply";
  request_id: string;
  envelope: string | null;
}

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

// Check the decoded length and unused pad bits without allocating a second
// frame or unwrapping a single byte. Only padded standard Base64 is accepted.
function canonical(value: unknown, limit: number): value is string {
  if (typeof value !== "string" || !value.length || value.length % 4 || value.length > Math.ceil(limit / 3) * 4) {
    return false;
  }
  const pad = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  if (value.length / 4 * 3 - pad > limit) return false;
  const data = value.slice(0, value.length - pad);
  if (/[^a-zA-Z0-9+/]/.test(data)) return false;
  if (pad === 2) return /[AQgw]$/.test(data);
  if (pad === 1) return /[AEIMQUYcgkosw048]$/.test(data);
  return true;
}

export function browserViewRequest(value: unknown): value is BrowserViewRequest {
  return record(value) && Object.keys(value).length === 2 &&
    typeof value.host_id === "string" && value.host_id.length > 0 &&
    value.host_id.trim() === value.host_id && !/[\p{Cc}\p{Cs}]/u.test(value.host_id) &&
    new TextEncoder().encode(value.host_id).length <= 256 &&
    canonical(value.envelope, 8192);
}

export function browserViewReply(value: unknown): value is BrowserViewReply {
  return record(value) && Object.keys(value).length === 3 && value.type === "browser_view_reply" &&
    typeof value.request_id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value.request_id) &&
    (value.envelope === null || canonical(value.envelope, maxBrowserReply));
}
