// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Cookieless PostHog analytics and production error reporting for vapor.town.
 *
 * - No third-party runtime dependencies: events go by sendBeacon/fetch to the
 *   site's own telemetry proxy (`/t/batch`), which keeps only allowlisted
 *   events and properties (see ../data/telemetry-events.ts), drops the IP
 *   address, and adds the project key. The browser never talks to PostHog.
 * - Only activates when the Worker's `/api/analytics/config` reports `enabled: true`.
 * - Sends nothing when Do Not Track or Global Privacy Control is on.
 * - Anonymous visitors get a per-tab random id (sessionStorage, no cookies) and
 *   no person profile. When you are signed in, events use your opaque Vapor
 *   user id only (never an email) and build a person profile.
 * - Captures `$exception` events, chunk load errors, landing-stage health, and
 *   Navigation Timing page-load vitals.
 * - Sends posthog-js's standard web properties (./attribution.ts): `$referrer`
 *   (a vapor.town route, or another site's origin only) and `$referring_domain`,
 *   the landing page's utm_source, utm_medium and utm_campaign, browser, OS and
 *   device type, plus a per-tab `$session_id`, so PostHog can attribute visits.
 *   The user agent string is never sent; the proxy filters bots by the request header.
 */

import { landingAttribution, userAgentProperties, type LandingAttribution, type UserAgentProperties } from "./attribution";
import { normalizeSitePath } from "../data/site-attribution";

interface AnalyticsConfig {
  readonly enabled: boolean;
  readonly commitSha: string;
}

export type AnalyticsEventName =
  | "chunk_load_recovery_reload"
  | "webgl_context_lost"
  | "chunk_load_error"
  | "landing_stage_error"
  | "$exception"
  | "landing_stage_loaded"
  | "$pageview"
  | "page_load_vitals";

type PropValue = string | number | boolean | null | undefined;

const SESSION_KEY = "vt_anon_session_id";
const IDENTITY_KEY = "vt_analytics_identity";
const IDENTITY_TTL_MS = 5 * 60 * 1000;
const USER_ID_RE = /^acct_[0-9a-f]{32}$/;
const TELEMETRY_ENDPOINT = "/t/batch";
const SESSION_ID_KEY = "vt_session_id";
const MAX_ERRORS_PER_SESSION = 20;
const DISABLED: AnalyticsConfig = { enabled: false, commitSha: "dev" };

/** A UUIDv7, the `$session_id` format PostHog's web analytics reads. */
function uuidv7(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let ms = Date.now();
  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function getSessionId(): string | undefined {
  try {
    const existing = window.sessionStorage.getItem(SESSION_ID_KEY);
    if (existing) return existing;
    const id = uuidv7();
    window.sessionStorage.setItem(SESSION_ID_KEY, id);
    return id;
  } catch {
    return undefined;
  }
}

// Read once, when this module first loads: the router may rewrite the address
// later, and document.referrer stays the same for the whole page load.
let pageContext: (LandingAttribution & UserAgentProperties) | undefined;
function getPageContext(): LandingAttribution & UserAgentProperties {
  pageContext ??= {
    ...landingAttribution(window.location.href, document.referrer),
    ...userAgentProperties(navigator.userAgent),
  };
  return pageContext;
}
if (typeof window !== "undefined" && typeof document !== "undefined" && typeof navigator !== "undefined") {
  getPageContext();
}

let configPromise: Promise<AnalyticsConfig> | null = null;
let identityPromise: Promise<void> | null = null;
/** The signed-in user id as last read, and when; events never wait for a read. */
let knownUserId: string | null = null;
let knownUserIdAt = 0;
/** Used only when sessionStorage is unavailable: lives for this page load. */
let pageAnonId: string | null = null;
let lastTrackedPath: string | null = null;
let observabilityInstalled = false;
let reportedErrors = 0;
const seenErrorKeys = new Set<string>();
const identifiedThisTab = new Set<string>();

/** Do Not Track or Global Privacy Control: either one turns analytics off. */
export function isOptedOut(nav: { doNotTrack?: string | null; globalPrivacyControl?: boolean } | undefined): boolean {
  if (!nav) return true;
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

function isDoNotTrackEnabled(): boolean {
  return isOptedOut(typeof navigator === "undefined" ? undefined : (navigator as Navigator & { globalPrivacyControl?: boolean }));
}

/** The route reported for a path: published routes only, music scores as /music/score. */
export function reportablePath(pathname: string): string {
  return normalizeSitePath(pathname);
}

function randomAnonId(): string {
  const bytes = new Uint8Array(12);
  try {
    crypto.getRandomValues(bytes);
  } catch {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return `anon_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** The tab's anonymous id, and whether it persists for the tab (only those are ever linked by $identify). */
function anonymousId(): { readonly id: string; readonly persistent: boolean } {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing && /^anon_[0-9a-f]{16,64}$/.test(existing)) return { id: existing, persistent: true };
    const id = randomAnonId();
    window.sessionStorage.setItem(SESSION_KEY, id);
    return { id, persistent: true };
  } catch {
    pageAnonId ??= randomAnonId();
    return { id: pageAnonId, persistent: false };
  }
}

function readCachedIdentity(): void {
  try {
    const cached = window.sessionStorage.getItem(IDENTITY_KEY);
    if (!cached) return;
    const parsed = JSON.parse(cached) as { id: unknown; at: unknown };
    if (typeof parsed.at === "number" && parsed.at > knownUserIdAt) {
      knownUserId = typeof parsed.id === "string" && USER_ID_RE.test(parsed.id) ? parsed.id : null;
      knownUserIdAt = parsed.at;
    }
  } catch {
    // Nothing cached.
  }
}

/**
 * Re-reads the signed-in user id from the site's own session endpoint (which
 * reads the session cookie) when the last read is older than 5 minutes. Only
 * the opaque id is kept. Runs in the background: events use the last value.
 */
function refreshIdentityInBackground(): void {
  if (typeof window === "undefined" || identityPromise) return;
  readCachedIdentity();
  if (Date.now() - knownUserIdAt < IDENTITY_TTL_MS) return;
  identityPromise = fetch("/api/auth/session", { credentials: "same-origin" })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as { authenticated?: boolean; user?: { id?: unknown } | null };
      const id = data.authenticated && typeof data.user?.id === "string" ? data.user.id : null;
      return id && USER_ID_RE.test(id) ? id : null;
    })
    .catch(() => null)
    .then((id) => {
      knownUserId = id;
      knownUserIdAt = Date.now();
      try {
        window.sessionStorage.setItem(IDENTITY_KEY, JSON.stringify({ id, at: knownUserIdAt }));
      } catch {
        // Private mode: keep the in-memory value.
      }
    })
    .finally(() => {
      identityPromise = null;
    });
}

/**
 * Call after signing in (`"signed-in"`) or out (`"signed-out"`) so the next
 * event uses the right identity. Signing out also starts a new anonymous id,
 * so later anonymous events are not linked to the signed-in user id.
 */
export function refreshAnalyticsIdentity(change: "signed-in" | "signed-out"): void {
  knownUserId = null;
  knownUserIdAt = 0;
  try {
    window.sessionStorage.removeItem(IDENTITY_KEY);
    if (change === "signed-out") {
      window.sessionStorage.removeItem(SESSION_KEY);
      window.sessionStorage.removeItem(SESSION_ID_KEY);
    }
  } catch {
    // Nothing cached.
  }
  if (change === "signed-out") {
    pageAnonId = null;
    identifiedThisTab.clear();
  }
  refreshIdentityInBackground();
}

async function loadAnalyticsConfig(): Promise<AnalyticsConfig> {
  if (typeof window === "undefined" || isDoNotTrackEnabled()) return DISABLED;
  if (!configPromise) {
    configPromise = fetch("/api/analytics/config", { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) return DISABLED;
        const data = (await res.json()) as Partial<AnalyticsConfig>;
        return {
          enabled: data.enabled === true,
          commitSha: typeof data.commitSha === "string" ? data.commitSha : "dev",
        };
      })
      .catch(() => DISABLED);
  }
  return configPromise;
}

function cleanProperties(raw: Record<string, PropValue>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null) out[k] = v;
  }
  return out;
}

function newUuid(): string | undefined {
  try {
    return crypto.randomUUID();
  } catch {
    return undefined;
  }
}

async function send(batch: readonly Record<string, unknown>[]): Promise<void> {
  const payload = JSON.stringify({ batch });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon(TELEMETRY_ENDPOINT, blob)) return;
    }
    await fetch(TELEMETRY_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: payload,
      keepalive: true,
      credentials: "omit",
    });
  } catch {
    // Analytics must never interrupt user flows.
  }
}

export async function trackEvent(
  event: AnalyticsEventName,
  properties: Record<string, PropValue> = {},
): Promise<void> {
  const cfg = await loadAnalyticsConfig();
  if (!cfg.enabled) return;

  const anon = anonymousId();
  refreshIdentityInBackground();
  const userId = knownUserId;
  const path = reportablePath(window.location.pathname);
  const batch: Record<string, unknown>[] = [];
  const common = {
    app: "vaportown-web",
    $current_url: `${window.location.origin}${path}`,
    $pathname: path,
    $host: window.location.hostname,
    $lib: "vaportown-web",
    $process_person_profile: userId !== null,
  };
  // Only a tab id that persists is linked; a per-page fallback id never is.
  if (userId && anon.persistent && !identifiedThisTab.has(userId)) {
    identifiedThisTab.add(userId);
    batch.push({
      event: "$identify",
      distinct_id: userId,
      uuid: newUuid(),
      timestamp: new Date().toISOString(),
      properties: { ...common, $anon_distinct_id: anon.id },
    });
  }
  batch.push({
    event,
    distinct_id: userId ?? anon.id,
    uuid: newUuid(),
    properties: {
      ...common,
      $session_id: getSessionId(),
      ...getPageContext(),
      site_id: "vaportown",
      commit_sha: cfg.commitSha,
      viewport_w: typeof window !== "undefined" ? window.innerWidth : 0,
      viewport_h: typeof window !== "undefined" ? window.innerHeight : 0,
      online: typeof navigator !== "undefined" ? navigator.onLine : true,
      ...cleanProperties(properties),
    },
    timestamp: new Date().toISOString(),
  });
  await send(batch);
}

export function trackPageView(pathname: string): void {
  if (pathname === lastTrackedPath) return;
  lastTrackedPath = pathname;
  void trackEvent("$pageview", { $pathname: reportablePath(pathname) });
}

export function isChunkLoadErrorMessage(message: string): boolean {
  return /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk \d+ failed|error loading dynamically imported module|Unable to preload CSS/i.test(
    message,
  );
}

export function extractAssetUrl(message: string): string | undefined {
  const full = message.match(/https?:\/\/[^\s'"]+\.(?:js|mjs|css)(?:\?[^\s'"]*)?/i);
  if (full) return full[0];
  const rel = message.match(/\/assets\/[^\s'"]+\.(?:js|mjs|css)(?:\?[^\s'"]*)?/i);
  return rel?.[0];
}

/**
 * Reports an exception to PostHog (`$exception` + `chunk_load_error` when relevant)
 * with deduplication and per-session rate limiting so bursty failures never flood quota.
 */
export function captureException(
  error: unknown,
  context: {
    readonly source: string;
    readonly handled?: boolean;
    readonly chunkName?: string;
    readonly extra?: Record<string, PropValue>;
  },
): void {
  if (typeof window === "undefined") return;
  if (reportedErrors >= MAX_ERRORS_PER_SESSION) return;

  const errObj = error instanceof Error ? error : null;
  const typeName = errObj?.name || "Error";
  const message = (errObj?.message || String(error ?? "Unknown error")).slice(0, 600);
  const stack = (errObj?.stack || "").slice(0, 2400);
  const dedupeKey = `${context.source}|${typeName}|${message.slice(0, 140)}`;
  if (seenErrorKeys.has(dedupeKey)) return;
  seenErrorKeys.add(dedupeKey);
  reportedErrors += 1;

  const isChunk = isChunkLoadErrorMessage(message);
  const assetUrl = extractAssetUrl(message);

  void trackEvent("$exception", {
    $exception_type: typeName,
    $exception_message: message,
    $exception_stack_trace_raw: stack || undefined,
    $exception_handled: context.handled ?? true,
    $exception_source: context.source,
    is_chunk_error: isChunk,
    asset_url: assetUrl,
    chunk_name: context.chunkName,
    ...context.extra,
  });

  if (isChunk) {
    void trackEvent("chunk_load_error", {
      source: context.source,
      chunk_name: context.chunkName,
      asset_url: assetUrl,
      message,
    });
  }
}

const RELOAD_GUARD_KEY = "vt_chunk_reload_at";
const RELOAD_COOLDOWN_MS = 30_000;

/**
 * Safely performs at most ONE cache-busting reload per 30 seconds when a stale
 * deployment chunk is requested, preventing infinite reload loops while making
 * deploy transitions invisible to visitors.
 */
export function attemptChunkRecoveryReload(reason: string, assetUrl?: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const now = Date.now();
    const last = Number(window.sessionStorage.getItem(RELOAD_GUARD_KEY) || "0");
    if (Number.isFinite(last) && now - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(RELOAD_GUARD_KEY, String(now));
    void trackEvent("chunk_load_recovery_reload", {
      reason,
      asset_url: assetUrl,
    });
    // Small delay lets sendBeacon flush before navigation reload.
    window.setTimeout(() => {
      window.location.reload();
    }, 60);
    return true;
  } catch {
    return false;
  }
}

/**
 * Installs global production error, unhandled-rejection, Vite preload-error,
 * and Navigation Timing telemetry once at app boot.
 */
export function installObservability(): void {
  if (typeof window === "undefined" || observabilityInstalled) return;
  observabilityInstalled = true;

  // Pre-warm analytics config in background so sendBeacon is ready immediately if an error occurs
  void loadAnalyticsConfig().then((cfg) => {
    if (cfg.enabled) refreshIdentityInBackground();
  });

  // 1. Vite module preload failure (classic stale-chunk-after-deploy signal)
  window.addEventListener("vite:preloadError", (event) => {
    const payload = (event as CustomEvent<unknown>).detail ?? (event as unknown as { payload?: unknown }).payload;
    const msg = payload instanceof Error ? payload.message : String(payload ?? "vite:preloadError");
    captureException(payload ?? new Error(msg), {
      source: "vite:preloadError",
      handled: true,
    });
    if (attemptChunkRecoveryReload("vite:preloadError", extractAssetUrl(msg))) {
      event.preventDefault();
    }
  });

  // 2. Global synchronous errors & <script>/<link> asset load errors
  window.addEventListener(
    "error",
    (event) => {
      const target = event.target;
      if (target && target !== window && target instanceof HTMLElement) {
        const tag = target.tagName.toLowerCase();
        const src =
          (target as HTMLScriptElement).src ||
          (target as HTMLLinkElement).href ||
          "";
        if ((tag === "script" || tag === "link") && src) {
          const isAsset = src.includes("/assets/");
          captureException(new Error(`Failed to load ${tag} resource: ${src}`), {
            source: "resource-error",
            handled: false,
            extra: { resource_tag: tag, asset_url: src },
          });
          if (isAsset) {
            attemptChunkRecoveryReload("resource-error", src);
          }
        }
        return;
      }

      const err = event.error ?? new Error(event.message || "Window error");
      captureException(err, {
        source: "window.error",
        handled: false,
        extra: {
          filename: event.filename || undefined,
          lineno: event.lineno || undefined,
          colno: event.colno || undefined,
        },
      });
    },
    true,
  );

  // 3. Unhandled Promise rejections (including stray dynamic imports)
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    const msg = reason instanceof Error ? reason.message : String(reason ?? "Unhandled rejection");
    captureException(reason, {
      source: "window.unhandledrejection",
      handled: false,
    });
    if (isChunkLoadErrorMessage(msg)) {
      attemptChunkRecoveryReload("unhandledrejection", extractAssetUrl(msg));
    }
  });

  // 4. Page-load Navigation Timing vitals (once per page load)
  const reportVitals = () => {
    try {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (!nav) return;
      const paintEntries = performance.getEntriesByType("paint");
      const fcp = paintEntries.find((e) => e.name === "first-contentful-paint");
      void trackEvent("page_load_vitals", {
        ttfb_ms: Math.round(Math.max(0, nav.responseStart - nav.requestStart)),
        dom_content_loaded_ms: Math.round(Math.max(0, nav.domContentLoadedEventEnd)),
        load_ms: Math.round(Math.max(0, nav.loadEventEnd)),
        fcp_ms: fcp ? Math.round(fcp.startTime) : undefined,
        transfer_kb: Math.round((nav.transferSize || 0) / 1024),
        nav_type: nav.type,
      });
    } catch {
      // Ignore unsupported performance APIs.
    }
  };

  if (document.readyState === "complete") {
    window.setTimeout(reportVitals, 250);
  } else {
    window.addEventListener("load", () => window.setTimeout(reportVitals, 250), { once: true });
  }
}
