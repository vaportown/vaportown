// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Lightweight, cookieless, privacy-first PostHog analytics & production error
 * observability client for vapor.town.
 *
 * - Zero third-party runtime dependencies (uses native sendBeacon/fetch to PostHog Capture API).
 * - Only activates when the Worker's `/api/analytics/config` reports `enabled: true`
 *   (production origin + valid `phc_` token).
 * - Respects Do Not Track (`navigator.doNotTrack === "1"`).
 * - Uses an ephemeral per-session random `distinct_id` (no cookies, no email/PII).
 * - Captures native PostHog `$exception` events, dynamic-import chunk load errors,
 *   WebGL/landing-stage health telemetry, and Navigation Timing page-load vitals.
 * - Sends posthog-js's standard web properties (./attribution.ts): `$referrer` and
 *   `$referring_domain` (origin and path only), the landing page's `utm_*` tags,
 *   browser, OS, device type and `$raw_user_agent`, plus a per-tab `$session_id`,
 *   so PostHog can attribute visits and filter bots.
 */

import { landingAttribution, userAgentProperties, type LandingAttribution, type UserAgentProperties } from "./attribution";

interface AnalyticsConfig {
  readonly enabled: boolean;
  readonly token: string | null;
  readonly host: string;
  readonly commitSha: string;
}

export type AnalyticsEventName =
  | "$pageview"
  | "$exception"
  | "docs_viewed"
  | "docs_markdown_clicked"
  | "auth_magic_link_requested"
  | "auth_passkey_registered"
  | "auth_signed_in"
  | "chunk_load_error"
  | "chunk_load_recovery_reload"
  | "landing_stage_loaded"
  | "landing_stage_error"
  | "webgl_context_lost"
  | "page_load_vitals";

type PropValue = string | number | boolean | null | undefined;

const SESSION_KEY = "vt_anon_session_id";
const SESSION_ID_KEY = "vt_session_id";
const MAX_ERRORS_PER_SESSION = 20;

let configPromise: Promise<AnalyticsConfig> | null = null;
let lastTrackedPath: string | null = null;
let observabilityInstalled = false;
let reportedErrors = 0;
const seenErrorKeys = new Set<string>();

function isDoNotTrackEnabled(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.doNotTrack === "1";
}

function getAnonymousSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const id = `anon_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
    window.sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return "anon_ephemeral";
  }
}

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

async function loadAnalyticsConfig(): Promise<AnalyticsConfig> {
  if (typeof window === "undefined" || isDoNotTrackEnabled()) {
    return { enabled: false, token: null, host: "https://us.i.posthog.com", commitSha: "dev" };
  }
  if (!configPromise) {
    configPromise = fetch("/api/analytics/config", { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) {
          return { enabled: false, token: null, host: "https://us.i.posthog.com", commitSha: "dev" };
        }
        const data = (await res.json()) as Partial<AnalyticsConfig>;
        return {
          enabled: data.enabled === true && typeof data.token === "string" && data.token.length > 0,
          token: typeof data.token === "string" ? data.token : null,
          host: typeof data.host === "string" ? data.host : "https://us.i.posthog.com",
          commitSha: typeof data.commitSha === "string" ? data.commitSha : "dev",
        };
      })
      .catch(() => ({
        enabled: false,
        token: null,
        host: "https://us.i.posthog.com",
        commitSha: "dev",
      }));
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

export async function trackEvent(
  event: AnalyticsEventName,
  properties: Record<string, PropValue> = {},
): Promise<void> {
  const cfg = await loadAnalyticsConfig();
  if (!cfg.enabled || !cfg.token) return;

  const payload = JSON.stringify({
    api_key: cfg.token,
    event,
    distinct_id: getAnonymousSessionId(),
    properties: {
      $current_url: `${window.location.origin}${window.location.pathname}`,
      $pathname: window.location.pathname,
      $host: window.location.host,
      $lib: "vaportown-web",
      $process_person_profile: false,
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

  const endpoint = `${cfg.host.replace(/\/+$/, "")}/capture/`;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([payload], { type: "application/json" });
      if (navigator.sendBeacon(endpoint, blob)) return;
    }
    await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: payload,
      keepalive: true,
    });
  } catch {
    // Analytics must never interrupt user flows.
  }
}

export function trackPageView(pathname: string): void {
  if (pathname === lastTrackedPath) return;
  lastTrackedPath = pathname;
  void trackEvent("$pageview", { $pathname: pathname });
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
  void loadAnalyticsConfig();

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
