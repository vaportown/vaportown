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
 * - Sends nothing when Do Not Track, Global Privacy Control, or WebDriver automation is on.
 * - Anonymous visitors get a per-tab random id (sessionStorage, no cookies) and
 *   no person profile. When you are signed in, events use your opaque Vapor
 *   user id only (never an email) and build a person profile.
 * - Captures `$exception` events (with structured `$exception_list` frames),
 *   chunk load errors, funnel/failure events, and Navigation Timing page-load vitals.
 * - Sends posthog-js's standard web properties (./attribution.ts): `$referrer`
 *   (a vapor.town route, or another site's origin only) and `$referring_domain`,
 *   the landing page's utm_source, utm_medium and utm_campaign, browser, OS and
 *   device type, plus a per-tab `$session_id`, so PostHog can attribute visits.
 *   The user agent string is never sent; the proxy filters bots by the request header.
 */

import type { BenchmarkAction, Landing, SNAPSHOT } from "../data/aicharts";
import { landingAttribution, userAgentProperties, type LandingAttribution, type UserAgentProperties } from "./attribution";
import { SITE_HOSTS, maskMusicPaths, normalizeSitePath, surfaceForPath } from "../data/site-attribution";

interface AnalyticsConfig {
  readonly enabled: boolean;
  readonly commitSha: string;
}

export type AnalyticsEventName =
  | "chunk_load_recovery_reload"
  | "chunk_load_error"
  | "$exception"
  | "$pageview"
  | "page_load_vitals"
  | "install_command_copied"
  | "download_cta_clicked"
  | "checkout_flow"
  | "auth_flow_failed"
  | "device_pairing_failed";

export interface WebExceptionFrame {
  readonly filename?: string;
  readonly module?: string;
  readonly function?: string;
  readonly lineno?: number;
  readonly colno?: number;
  readonly in_app: boolean;
  readonly platform: "web";
}

export interface WebExceptionEntry {
  readonly type: string;
  readonly value: string;
  readonly mechanism: {
    readonly handled: boolean;
    readonly type: string;
  };
  readonly stacktrace?: {
    readonly type: "raw";
    readonly frames: readonly WebExceptionFrame[];
  };
}

type PropValue = string | number | boolean | null | undefined | readonly WebExceptionEntry[];

const IDENTITY_KEY = "vt_analytics_identity";
const IDENTITY_TTL_MS = 5 * 60 * 1000;
const USER_ID_RE = /^acct_[0-9a-f]{32}$/;
const TELEMETRY_ENDPOINT = "/t/batch";
const MAX_ERRORS_PER_SESSION = 20;
const MAX_STACK_FRAMES = 40;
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

// Store the anonymous ID and visit together. A login is usable only in the
// document that verified it. Another page may have signed out without being
// able to change this tab's storage.
interface Identity {
  anon: string;
  visit: string;
  user: string | null;
  at: number | null;
}

interface Snapshot {
  raw: string | null;
  persistent: boolean;
}

let pageIdentity: string | null = null;
let pendingReset = false;
let identityEpoch = 0;
let inFlight: { snapshot: Snapshot; started: number } | undefined;
let identifiedAnonId: string | null = null;
let verifiedVisit: string | null = null;
let suspended = false;

function retirePageIdentity(): void {
  ++identityEpoch;
  inFlight = undefined;
  identifiedAnonId = null;
  verifiedVisit = null;
  pageIdentity = null;
}

function resetIdentity(): void {
  pendingReset = true;
  pageIdentity = null;
  try {
    const store = window.sessionStorage;
    store.removeItem(IDENTITY_KEY);
    // Discard the separate keys used by older pages in this tab.
    store.removeItem("vt_anon_session_id");
    store.removeItem("vt_session_id");
    pendingReset = false;
  } catch {
    // Retry before the next storage read.
  }
}

function snapshot(): Snapshot {
  if (pendingReset) {
    // Keep the page fallback if the browser continues to deny storage.
    const fallback = pageIdentity;
    resetIdentity();
    if (pendingReset) pageIdentity = fallback;
  }
  if (!pendingReset) {
    try {
      const raw = window.sessionStorage.getItem(IDENTITY_KEY);
      pageIdentity = null;
      return { raw, persistent: true };
    } catch { /* Use only this page's value. */ }
  }
  return { raw: pageIdentity, persistent: false };
}

function saveIdentity(value: Identity, persistent: boolean): Snapshot {
  const raw = JSON.stringify(value);
  if (persistent) {
    try {
      window.sessionStorage.setItem(IDENTITY_KEY, raw);
      return { raw, persistent: true };
    } catch {
      resetIdentity();
    }
  }
  pageIdentity = raw;
  return { raw, persistent: false };
}

function recent(at: number, now: number): boolean {
  return Number.isSafeInteger(at) && at >= 0 && at <= now && now - at < IDENTITY_TTL_MS;
}

function cachedIdentity(raw: string | null, now: number): Identity | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Identity;
    if (typeof v.anon !== "string" || !/^anon_[0-9a-f]{24}$/.test(v.anon) ||
        typeof v.visit !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v.visit) ||
        !(v.user === null || (typeof v.user === "string" && USER_ID_RE.test(v.user))) ||
        !(v.at === null ? v.user === null : recent(v.at, now))) return null;
    return v;
  } catch {
    return null;
  }
}

function freshIdentity(anon = randomAnonId()): Identity {
  return { anon, visit: uuidv7(), user: null, at: null };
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
let lastTrackedPath: string | null = null;
let observabilityInstalled = false;
let reportedErrors = 0;
const seenErrorKeys = new Set<string>();

/** Reset module-level state between isolated unit tests. */
export function resetAnalyticsStateForTests(): void {
  retirePageIdentity();
  pendingReset = false;
  suspended = false;
  pageContext = undefined;
  configPromise = null;
  lastTrackedPath = null;
  observabilityInstalled = false;
  reportedErrors = 0;
  seenErrorKeys.clear();
}

/** Do Not Track, Global Privacy Control, or WebDriver automation turns analytics off. */
export function isOptedOut(
  nav: { doNotTrack?: string | null; globalPrivacyControl?: boolean; webdriver?: boolean } | undefined,
): boolean {
  if (!nav) return true;
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true || nav.webdriver === true;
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

// Start the five-minute clock before the request. An expired identity and
// both of its linked IDs are retired before another event can be sent.
function refreshIdentityInBackground() {
  const now = Date.now();
  let saved = snapshot();
  let identity = cachedIdentity(saved.raw, now);
  if (!identity || (identity.user !== null && identity.visit !== verifiedVisit)) {
    identity = freshIdentity();
    saved = saveIdentity(identity, saved.persistent);
  }
  const same = (other: Snapshot) => other.raw === saved.raw && other.persistent === saved.persistent;
  if (identity.at === null && !(inFlight && same(inFlight.snapshot) && recent(inFlight.started, now))) {
    const read = { snapshot: saved, started: now };
    inFlight = read;
    const candidate = identity;
    void fetch("/api/auth/session", { credentials: "same-origin" })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { authenticated?: boolean; user?: { id?: unknown } | null };
        const id = data.authenticated === true ? data.user?.id : null;
        return typeof id === "string" && USER_ID_RE.test(id) ? id : null;
      })
      .catch(() => null)
      .then((user) => {
        if (read !== inFlight) return;
        inFlight = undefined;
        // A different document can sign out or start another visit while
        // this document is suspended in the browser's history cache.
        if (!recent(now, Date.now()) || isDoNotTrackEnabled() || !same(snapshot())) return;
        verifiedVisit = user ? candidate.visit : null;
        saveIdentity({ ...candidate, user, at: now }, saved.persistent);
      });
  }
  return { ...identity, persistent: saved.persistent };
}

/** Separate visits at sign-out. Only a previously anonymous ID can follow a sign-in. */
export function refreshAnalyticsIdentity(change: "signed-in" | "signed-out"): void {
  startVisit(change === "signed-in");
}

function startVisit(linkAnonymous: boolean): void {
  if (typeof window === "undefined") return;
  retirePageIdentity();
  const epoch = identityEpoch;
  const allowed = !suspended && !isDoNotTrackEnabled();
  const previous = allowed && linkAnonymous ? snapshot() : null;
  const identity = previous?.persistent ? cachedIdentity(previous.raw, Date.now()) : null;
  resetIdentity();
  if (!allowed) return;
  if (identity?.user === null) saveIdentity(freshIdentity(identity.anon), true);
  void loadAnalyticsConfig().then((cfg) => {
    if (cfg.enabled && epoch === identityEpoch && !isDoNotTrackEnabled()) refreshIdentityInBackground();
  });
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

function cleanProperties(
  raw: Record<string, PropValue>,
): Record<string, string | number | boolean | readonly WebExceptionEntry[]> {
  const out: Record<string, string | number | boolean | readonly WebExceptionEntry[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null) {
      out[k] = typeof v === "string" ? maskMusicPaths(v) : v;
    }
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
  if (suspended) return;
  const epoch = identityEpoch;
  const cfg = await loadAnalyticsConfig();
  if (!cfg.enabled || epoch !== identityEpoch || isDoNotTrackEnabled()) return;

  const { user: userId, anon, visit, persistent } = refreshIdentityInBackground();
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
  if (userId && persistent && identifiedAnonId !== anon) {
    identifiedAnonId = anon;
    batch.push({
      event: "$identify",
      distinct_id: userId,
      uuid: newUuid(),
      timestamp: new Date().toISOString(),
      properties: { ...common, $anon_distinct_id: anon },
    });
  }
  batch.push({
    event,
    distinct_id: userId ?? anon,
    uuid: newUuid(),
    properties: {
      ...common,
      $session_id: persistent ? visit : undefined,
      ...getPageContext(),
      site_id: "vaportown",
      surface: surfaceForPath(path),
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

// Use neither the ordinary tab identity nor its page context for this handoff.
// The receiving site only needs aggregate counts for each public selection.
export async function trackBenchmarkAction(
  action: BenchmarkAction,
  landing: Landing,
  snapshot: typeof SNAPSHOT,
): Promise<void> {
  if (suspended || typeof window === "undefined") return;
  const epoch = identityEpoch;
  const cfg = await loadAnalyticsConfig();
  if (!cfg.enabled || epoch !== identityEpoch || suspended || isDoNotTrackEnabled()) return;
  const properties = {
    app: "vaportown-web", $lib: "vaportown-web", site_id: "vaportown", $process_person_profile: false,
    action, placement: landing.placement, model: landing.model, other_model: landing.other,
    layout: window.innerWidth <= 700 ? "narrow" : "wide", snapshot,
  };
  const event = {
    event: "aicharts_action", distinct_id: randomAnonId(), uuid: newUuid(), properties,
    timestamp: new Date().toISOString(),
  };
  try {
    await fetch(TELEMETRY_ENDPOINT, {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer", keepalive: true,
      headers: { "content-type": "application/json" }, body: JSON.stringify({ batch: [event] }),
    });
  } catch {
    // A refused telemetry request must leave the calculation and copy action intact.
  }
}

export function trackPageView(pathname: string): void {
  if (pathname === lastTrackedPath) return;
  lastTrackedPath = pathname;
  void trackEvent("$pageview", {
    $pathname: reportablePath(pathname),
    surface: surfaceForPath(pathname),
  });
}

export function isChunkLoadErrorMessage(message: string): boolean {
  return /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk \d+ failed|error loading dynamically imported module|Unable to preload CSS/i.test(
    message,
  );
}

export function extractAssetUrl(message: string): string | undefined {
  const full = message.match(/https?:\/\/[^\s'"]+\.(?:js|mjs|css)(?:\?[^\s'"]*)?/i);
  if (full) return full[0];
  const rel = message.match(/\/(?:assets\/[^\s'"]+\.(?:js|mjs|css)|theme\.js)(?:\?[^\s'"]*)?/i);
  return rel?.[0];
}

/**
 * Decides whether a DOM resource load error (`<script>` / `<link>`) represents a
 * real first-party app asset failure rather than noise from ad-blocked third-party
 * beacons (e.g., `cloudflareinsights.com`), browser extensions, or aborted preload hints.
 */
export function shouldReportResourceError(
  tag: string,
  rel: string,
  src: string,
  pageOrigin: string,
): boolean {
  if (!src) return false;
  const normalizedTag = tag.toLowerCase();
  if (normalizedTag !== "script" && normalizedTag !== "link") return false;

  // Non-blocking resource hints (preload, prefetch, modulepreload, icon) routinely
  // abort on navigation or mobile connections and are not application crashes.
  if (normalizedTag === "link") {
    const normalizedRel = rel.toLowerCase().trim();
    if (normalizedRel !== "stylesheet") return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(src, pageOrigin);
  } catch {
    return false;
  }
  if (parsed.origin !== pageOrigin) return false;
  return parsed.pathname.startsWith("/assets/") || parsed.pathname === "/theme.js";
}

function normalizeMechanismType(source: string): string {
  const clean = source
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return clean || "onerror";
}

function scrubFrameLocation(
  rawUrl: string,
  pageOrigin?: string,
): { readonly filename?: string; readonly module?: string; readonly inApp: boolean } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { inApp: false };
  try {
    const parsed = new URL(trimmed, pageOrigin && /^https?:\/\//i.test(pageOrigin) ? pageOrigin : "https://vapor.town");
    const isHttp = parsed.protocol === "https:" || parsed.protocol === "http:";
    const isSiteHost = isHttp && (SITE_HOSTS.has(parsed.hostname.toLowerCase()) || (pageOrigin !== undefined && parsed.origin === pageOrigin));
    const base = parsed.pathname.split("/").filter(Boolean).pop();
    const safeModule = base ? base.slice(0, 128) : undefined;
    if (isSiteHost) {
      const isScript = /^\/(?:assets\/[A-Za-z0-9._-]{1,120}|theme\.js)$/.test(parsed.pathname);
      const safePath = isScript ? parsed.pathname : normalizeSitePath(parsed.pathname);
      const filename = SITE_HOSTS.has(parsed.hostname.toLowerCase()) ? `${parsed.origin}${safePath}` : safePath;
      return { filename, ...(safeModule ? { module: safeModule } : {}), inApp: true };
    }
    return { ...(safeModule ? { module: safeModule } : {}), inApp: false };
  } catch {
    const bare = trimmed.split(/[?#]/)[0] ?? "";
    const base = bare.split(/[\\/]/).filter(Boolean).pop();
    return { ...(base ? { module: base.slice(0, 128) } : {}), inApp: false };
  }
}

const V8_FRAME_RE = /^\s*at\s+(?:async\s+)?(?:(.+?)\s+\()?(.*?):(\d+):(\d+)\)?\s*$/;
const SAFARI_FIREFOX_FRAME_RE = /^\s*([^@]*)@(.*?):(\d+):(\d+)\s*$/;
const BARE_URL_FRAME_RE = /^\s*((?:https?:\/\/|\/)[^\s:]+(?::\d+)?(?:\/[^\s:]*)?):(\d+):(\d+)\s*$/;

/** Parse V8/Chrome and Safari/Firefox JS stack traces into PostHog `$exception_list` frames. */
export function parseWebStackFrames(
  stack: string,
  pageOrigin?: string,
  fallback?: { readonly filename?: string; readonly lineno?: number; readonly colno?: number },
): WebExceptionFrame[] {
  const frames: WebExceptionFrame[] = [];
  if (stack) {
    for (const rawLine of stack.split("\n")) {
      if (frames.length >= MAX_STACK_FRAMES) break;
      const line = rawLine.trim();
      if (!line) continue;
      let fn: string | undefined;
      let rawUrl: string | undefined;
      let lineno: number | undefined;
      let colno: number | undefined;

      const v8 = V8_FRAME_RE.exec(line);
      if (v8) {
        fn = v8[1]?.trim() || undefined;
        rawUrl = v8[2]?.trim();
        lineno = Number.parseInt(v8[3]!, 10);
        colno = Number.parseInt(v8[4]!, 10);
      } else {
        const sf = SAFARI_FIREFOX_FRAME_RE.exec(line);
        if (sf) {
          fn = sf[1]?.trim() || undefined;
          rawUrl = sf[2]?.trim();
          lineno = Number.parseInt(sf[3]!, 10);
          colno = Number.parseInt(sf[4]!, 10);
        } else {
          const bare = BARE_URL_FRAME_RE.exec(line);
          if (bare) {
            rawUrl = bare[1]?.trim();
            lineno = Number.parseInt(bare[2]!, 10);
            colno = Number.parseInt(bare[3]!, 10);
          }
        }
      }
      if (!rawUrl || rawUrl === "<anonymous>" || rawUrl === "native") continue;
      const loc = scrubFrameLocation(rawUrl, pageOrigin);
      const frame: WebExceptionFrame = {
        ...(loc.filename ? { filename: loc.filename } : {}),
        ...(loc.module ? { module: loc.module } : {}),
        ...(fn ? { function: fn.slice(0, 200) } : {}),
        ...(lineno !== undefined && Number.isInteger(lineno) && lineno >= 0 ? { lineno } : {}),
        ...(colno !== undefined && Number.isInteger(colno) && colno >= 0 ? { colno } : {}),
        in_app: loc.inApp,
        platform: "web",
      };
      frames.push(frame);
    }
  }
  if (frames.length === 0 && fallback?.filename) {
    const loc = scrubFrameLocation(fallback.filename, pageOrigin);
    frames.push({
      ...(loc.filename ? { filename: loc.filename } : {}),
      ...(loc.module ? { module: loc.module } : {}),
      ...(Number.isInteger(fallback.lineno) && fallback.lineno! >= 0 ? { lineno: fallback.lineno } : {}),
      ...(Number.isInteger(fallback.colno) && fallback.colno! >= 0 ? { colno: fallback.colno } : {}),
      in_app: loc.inApp,
      platform: "web",
    });
  }
  // PostHog / Sentry raw stacktraces list oldest frame first, innermost frame last.
  return frames.reverse();
}

export function buildWebExceptionList(
  typeName: string,
  message: string,
  stack: string,
  options: {
    readonly source: string;
    readonly handled: boolean;
    readonly pageOrigin?: string;
    readonly filename?: string;
    readonly lineno?: number;
    readonly colno?: number;
  },
): WebExceptionEntry[] {
  const frames = parseWebStackFrames(stack, options.pageOrigin, {
    ...(options.filename ? { filename: options.filename } : {}),
    ...(options.lineno !== undefined ? { lineno: options.lineno } : {}),
    ...(options.colno !== undefined ? { colno: options.colno } : {}),
  });
  return [
    {
      type: typeName.slice(0, 128),
      value: maskMusicPaths(message).slice(0, 1024),
      mechanism: {
        handled: options.handled,
        type: normalizeMechanismType(options.source),
      },
      ...(frames.length > 0 ? { stacktrace: { type: "raw", frames } } : {}),
    },
  ];
}

/**
 * Reports an exception to PostHog (`$exception` with structured `$exception_list`
 * + `chunk_load_error` when relevant) with deduplication and per-session rate
 * limiting so bursty failures never flood quota.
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
  const handled = context.handled ?? true;
  const extraFilename = typeof context.extra?.filename === "string" ? context.extra.filename : undefined;
  const extraLineno = typeof context.extra?.lineno === "number" ? context.extra.lineno : undefined;
  const extraColno = typeof context.extra?.colno === "number" ? context.extra.colno : undefined;
  const exceptionList = buildWebExceptionList(typeName, message, stack, {
    source: context.source,
    handled,
    pageOrigin: window.location.origin,
    ...(extraFilename ? { filename: extraFilename } : {}),
    ...(extraLineno !== undefined ? { lineno: extraLineno } : {}),
    ...(extraColno !== undefined ? { colno: extraColno } : {}),
  });

  void trackEvent("$exception", {
    $exception_list: exceptionList,
    $exception_type: typeName,
    $exception_message: message,
    $exception_stack_trace_raw: stack || undefined,
    $exception_handled: handled,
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

  // A page in the history cache can outlive a sign-out on another page.
  // Retire pending requests before suspension. The restored page starts
  // anonymous even if its successor could not erase the previous login.
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) return;
    suspended = true;
    retirePageIdentity();
  });
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    suspended = false;
    startVisit(false);
  });

  const epoch = identityEpoch;
  void loadAnalyticsConfig().then((cfg) => {
    if (cfg.enabled && epoch === identityEpoch && !isDoNotTrackEnabled()) refreshIdentityInBackground();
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
        const rel = tag === "link" ? ((target as HTMLLinkElement).rel || "") : "";
        const src =
          (target as HTMLScriptElement).src ||
          (target as HTMLLinkElement).href ||
          "";
        if (shouldReportResourceError(tag, rel, src, window.location.origin)) {
          captureException(new Error(`Failed to load ${tag} resource: ${src}`), {
            source: "resource-error",
            handled: false,
            extra: { resource_tag: tag, asset_url: src },
          });
          attemptChunkRecoveryReload("resource-error", src);
        }
        return;
      }

      // Preserve null/undefined event.error as a plain string so captureException
      // uses event.filename/lineno/colno instead of a synthetic stack in analytics.ts.
      const err = event.error ?? (event.message || "Window error");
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

  // 4. Page-load Navigation, Paint, LCP, and CLS vitals (once per page load)
  let lcpMs: number | undefined;
  let clsTotal = 0;
  let clsSupported = false;
  let vitalsReported = false;
  let lcpObserver: PerformanceObserver | null = null;
  let clsObserver: PerformanceObserver | null = null;
  let fallbackTimer: number | null = null;

  const consumeLcpEntries = (entries: readonly PerformanceEntry[]) => {
    const last = entries[entries.length - 1];
    if (last && Number.isFinite(last.startTime)) {
      lcpMs = Math.round(last.startTime);
    }
  };

  const consumeClsEntries = (entries: readonly PerformanceEntry[]) => {
    for (const entry of entries) {
      const shift = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
      if (!shift.hadRecentInput && typeof shift.value === "number" && Number.isFinite(shift.value)) {
        clsTotal += shift.value;
      }
    }
  };

  if (typeof PerformanceObserver === "function") {
    try {
      lcpObserver = new PerformanceObserver((list) => consumeLcpEntries(list.getEntries()));
      lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
    } catch {
      lcpObserver = null;
    }
    try {
      clsObserver = new PerformanceObserver((list) => consumeClsEntries(list.getEntries()));
      clsObserver.observe({ type: "layout-shift", buffered: true });
      clsSupported = true;
    } catch {
      clsObserver = null;
    }
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") reportVitals();
  };

  const reportVitals = () => {
    if (vitalsReported) return;
    vitalsReported = true;
    if (fallbackTimer !== null) {
      window.clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    window.removeEventListener("pagehide", reportVitals);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    if (lcpObserver) {
      try {
        consumeLcpEntries(lcpObserver.takeRecords());
        lcpObserver.disconnect();
      } catch {
        // Ignore observer cleanup errors.
      }
    }
    if (clsObserver) {
      try {
        consumeClsEntries(clsObserver.takeRecords());
        clsObserver.disconnect();
      } catch {
        // Ignore observer cleanup errors.
      }
    }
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
        lcp_ms: lcpMs,
        cls: clsSupported ? Math.round(clsTotal * 1000) / 1000 : undefined,
        transfer_kb: Math.round((nav.transferSize || 0) / 1024),
        nav_type: nav.type,
      });
    } catch {
      // Ignore unsupported performance APIs.
    }
  };

  window.addEventListener("pagehide", reportVitals);
  document.addEventListener("visibilitychange", onVisibilityChange);

  const scheduleFallback = () => {
    if (!vitalsReported && fallbackTimer === null) {
      fallbackTimer = window.setTimeout(reportVitals, 2500);
    }
  };

  if (document.readyState === "complete") {
    scheduleFallback();
  } else {
    window.addEventListener("load", scheduleFallback, { once: true });
  }
}
