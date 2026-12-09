/**
 * Request guards for the vapor.town API: same-origin checks against login
 * and cross-site request forgery, and per-IP rate limits for passkey routes.
 */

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
 * every POST under /api/auth/ (sign-in included, against login CSRF), and any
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
  if (pathname.startsWith("/api/auth/")) return true;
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

/** Origin must equal the app origin exactly and the body must be declared JSON. */
export function checkSameOriginJson(request: Request, appOrigin: string): SameOriginFailure | null {
  const origin = request.headers.get("origin");
  const expected = normalizeOrigin(appOrigin);
  if (!origin || origin === "null" || expected === null || normalizeOrigin(origin) !== expected) {
    return "ORIGIN_MISMATCH";
  }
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

/** Fixed-window counter used when no rate limiting binding is configured. */
export function createFixedWindowLimiter(limit: number, windowMs: number, maxKeys = MAX_TRACKED_KEYS) {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    allow(key: string, nowMs: number): boolean {
      const current = windows.get(key);
      if (!current || nowMs - current.start >= windowMs) {
        if (!current && windows.size >= maxKeys) {
          // Drop expired windows first; if none, drop the oldest entry.
          for (const [k, w] of windows) if (nowMs - w.start >= windowMs) windows.delete(k);
          if (windows.size >= maxKeys) windows.delete(windows.keys().next().value!);
        }
        windows.set(key, { start: nowMs, count: 1 });
        return true;
      }
      current.count += 1;
      return current.count <= limit;
    },
  };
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
  const key = `passkey:${ip}`;
  if (binding) {
    try {
      return (await binding.limit({ key })).success;
    } catch {
      // A failing limiter must not lock everyone out; fall back to the isolate counter.
    }
  }
  return isolateLimiter.allow(key, nowMs);
}
