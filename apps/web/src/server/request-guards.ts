// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Request guards for the vapor.town API: same-origin checks against login
 * and cross-site request forgery, and per-IP rate limits for passkey routes.
 */

import { IPHONE_BETA_API } from "@vaportown/contracts";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Routes that authenticate with their own signature, never a browser cookie. */
const CSRF_EXEMPT_PATHS = new Set(["/api/billing/webhook"]);

function hasCookie(request: Request, name: string): boolean {
  const header = request.headers.get("cookie");
  if (!header) return false;
  return header.split(";").some((part) => part.trim().startsWith(`${name}=`));
}

/**
 * True when a state-changing API request must come from the vapor.town page:
 * every POST under /api/auth/ and the browser-only booking and beta routes, and any
 * other state-changing /api/ request that carries the session cookie without
 * an Authorization header. Bearer clients (CLI, iOS, hosts) are unaffected:
 * a cross-site page cannot attach an Authorization header without a CORS
 * preflight, which this API never grants.
 */
export function requiresSameOriginJson(request: Request, pathname: string, sessionCookieName: string): boolean {
  const method = request.method.toUpperCase();
  if (SAFE_METHODS.has(method)) return false;
  if (!pathname.startsWith("/api/")) return false;
  if (CSRF_EXEMPT_PATHS.has(pathname)) return false;
  if (pathname.startsWith("/api/auth/") || pathname === "/api/account/enterprise" || pathname === IPHONE_BETA_API
      || pathname === "/api/field" || pathname === "/api/field/checkout") return true;
  return hasCookie(request, sessionCookieName) && !request.headers.has("authorization");
}

function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.host}`.toLowerCase();
  } catch {
    return null;
  }
}

export type SameOriginFailure = "ORIGIN_MISMATCH" | "CONTENT_TYPE_NOT_JSON";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isLoopbackOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return (url.protocol === "http:" || url.protocol === "https:") && LOOPBACK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Origin must equal the app origin exactly and the body must be declared JSON.
 * `allowLoopback` (AUTH_MODE=dev only) also accepts any localhost origin, so
 * local dev servers on other ports work.
 */
export function checkSameOriginJson(
  request: Request,
  appOrigin: string,
  options: { readonly allowLoopback?: boolean } = {},
): SameOriginFailure | null {
  const origin = request.headers.get("origin");
  const expected = normalizeOrigin(appOrigin);
  const sameOrigin = Boolean(origin) && origin !== "null" && expected !== null && normalizeOrigin(origin!) === expected;
  const loopback = options.allowLoopback === true && Boolean(origin) && isLoopbackOrigin(origin!);
  if (!sameOrigin && !loopback) return "ORIGIN_MISMATCH";
  const contentType = (request.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (contentType !== "application/json") return "CONTENT_TYPE_NOT_JSON";
  return null;
}

/** Cloudflare Workers rate limiting binding (optional). */
export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export const PASSKEY_RATE_LIMIT = 30;
export const PASSKEY_RATE_WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 10_000;

/**
 * Fixed-window counter used when no rate limiting binding is configured.
 * Entries stay in window-start order (a reset moves the key to the end), so
 * eviction only ever looks at the front of the map: O(1) per request.
 */
export function createFixedWindowLimiter(limit: number, windowMs: number, maxKeys = MAX_TRACKED_KEYS) {
  const windows = new Map<string, { start: number; count: number }>();
  const evict = (nowMs: number) => {
    // Expired windows sit at the front; when full, the oldest live one goes too.
    for (const [k, w] of windows) {
      if (nowMs - w.start < windowMs && windows.size < maxKeys) break;
      windows.delete(k);
    }
  };
  return {
    allow(key: string, nowMs: number): boolean {
      const current = windows.get(key);
      if (!current || nowMs - current.start >= windowMs) {
        windows.delete(key);
        evict(nowMs);
        windows.set(key, { start: nowMs, count: 1 });
        return true;
      }
      current.count += 1;
      return current.count <= limit;
    },
    size: () => windows.size,
  };
}

/** The rate-limit identity of a client address: IPv4 as is, IPv6 by its /64. */
export function clientRateKey(ip: string): string {
  const address = ip.trim().toLowerCase();
  if (!address.includes(":")) return address;
  // Expand "::" so the first four hextets are the /64 prefix.
  const [head = "", tail] = address.split("::");
  const headParts = head ? head.split(":") : [];
  const tailParts = tail !== undefined && tail !== "" ? tail.split(":") : [];
  const missing = tail === undefined ? 0 : Math.max(0, 8 - headParts.length - tailParts.length);
  const parts = [...headParts, ...Array<string>(missing).fill("0"), ...tailParts];
  return `${parts.slice(0, 4).map((p) => (Number.parseInt(p || "0", 16) || 0).toString(16)).join(":")}::/64`;
}

const isolateLimiter = createFixedWindowLimiter(PASSKEY_RATE_LIMIT, PASSKEY_RATE_WINDOW_MS);

export const PASSKEY_ROUTES = new Set([
  "/api/auth/passkey/register/options",
  "/api/auth/passkey/register",
  "/api/auth/passkey/authenticate/options",
  "/api/auth/passkey/verify",
]);

/**
 * Per-IP limit across the four passkey routes. Uses the PASSKEY_RATE_LIMITER
 * binding when configured, otherwise a per-isolate counter. Requests without
 * `cf-connecting-ip` (local development and tests, never Cloudflare traffic)
 * are not limited. The address is used only as a counter key, never logged.
 */
export async function allowPasskeyRequest(
  request: Request,
  nowMs: number,
  binding?: RateLimitBinding,
): Promise<boolean> {
  const ip = request.headers.get("cf-connecting-ip")?.trim();
  if (!ip) return true;
  const key = `passkey:${clientRateKey(ip)}`;
  if (binding) {
    try {
      return (await binding.limit({ key })).success;
    } catch {
      // A failing limiter must not lock everyone out; fall back to the isolate counter.
    }
  }
  return isolateLimiter.allow(key, nowMs);
}

/** Review-code sign-in: a handful of attempts per client address each 15 minutes. */
export const REVIEW_CODE_RATE_LIMIT = 5;
export const REVIEW_CODE_RATE_WINDOW_MS = 15 * 60_000;
const reviewCodeLimiter = createFixedWindowLimiter(REVIEW_CODE_RATE_LIMIT, REVIEW_CODE_RATE_WINDOW_MS);

/**
 * Per-IP limit for `/api/auth/review-code`, applied before the feature is
 * checked so the limit itself reveals nothing. The per-isolate counter always
 * applies; the PASSKEY_RATE_LIMITER binding, when configured, adds a shared
 * per-minute ceiling. Requests without `cf-connecting-ip` share one counter.
 */
export async function allowReviewCodeRequest(
  request: Request,
  nowMs: number,
  binding?: RateLimitBinding,
): Promise<boolean> {
  const ip = request.headers.get("cf-connecting-ip")?.trim();
  const key = `review-code:${ip ? clientRateKey(ip) : "unknown"}`;
  if (!reviewCodeLimiter.allow(key, nowMs)) return false;
  if (!binding) return true;
  try {
    return (await binding.limit({ key })).success;
  } catch {
    return true;
  }
}
