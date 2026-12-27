// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * vapor.town telemetry proxy (`/t/*`). Every Vapor client and the site itself
 * send product events here, never to PostHog directly.
 *
 * - `POST /t/batch` (aliases `/t/batch/`, `/t/e`, `/t/i/v0/e` for PostHog SDKs):
 *   keeps only allowlisted events and, on each, only its allowlisted
 *   properties (./telemetry-events.ts); deletes `$ip`; sets
 *   `$geoip_disable`; injects the project key; and forwards to PostHog without
 *   the caller's IP address, cookies, or user agent. By default answers 200
 *   `{status:1}` at once: forwarding runs after the response (waitUntil).
 *   With X-Vapor-Confirm: 1, a native spool waits for upstream acceptance.
 * - `POST /t/flags` (and `/t/decide`): no remote flags.
 * - `GET /t/config`: the remote kill switch clients read once a day.
 *
 * `TELEMETRY_ENABLED=false` accepts and discards every batch.
 */

import { maskMusicPaths } from "../data/site-attribution";
import {
  PROXY_ADDED_PROPS,
  allowedProps,
  SITE_HOSTS,
  UPDATE_RESULTS,
  UTM_VALUE_RE,
  normalizeSitePath,
  telemetryClientForApp,
  telemetryReferrer,
  type TelemetryPropRule,
} from "./telemetry-events";

export const POSTHOG_BATCH_URL = "https://us.i.posthog.com/batch/";
export const MAX_BODY_BYTES = 256 * 1024;
/** Cap on a decompressed body, so a small gzip body cannot expand without bound. */
export const MAX_DECODED_BYTES = 1024 * 1024;
export const MAX_EVENTS = 100;
const MAX_TEXT_BYTES = 1024;
const MAX_EXCEPTIONS = 8;
const MAX_FRAMES = 64;

const BATCH_PATHS = new Set(["/t/batch", "/t/batch/", "/t/e", "/t/e/", "/t/i/v0/e", "/t/i/v0/e/"]);
const FLAGS_PATHS = new Set(["/t/flags", "/t/flags/", "/t/decide", "/t/decide/"]);
const CONFIG_PATHS = new Set(["/t/config", "/t/config/"]);

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };

export interface SanitizedEvent {
  readonly uuid?: string;
  readonly timestamp?: string;
  readonly event: string;
  readonly properties: Record<string, JsonValue>;
  readonly distinct_id: string;
}

// ---------------------------------------------------------------------------
// Pure sanitizer
// ---------------------------------------------------------------------------

const NAME_RE = /^[a-z0-9_-]{1,32}$/;
const BUILD_RE = /^(?:[a-f0-9]{7,40}|[0-9]{1,20}|local|unknown|dev)$/i;
// Mirror vapor-telemetry's version_or_unknown. Arbitrary semver suffixes
// can name a branch, a build machine, or a person.
const PART = "(?:0|[1-9][0-9]{0,8})";
const VERSION_RE = new RegExp(`^${PART}[.]${PART}[.]${PART}(?:-(?:alpha|beta|rc)(?:[.]${PART})?)?$`);
const OS_VERSION_RE = /^\d{1,4}\.\d{1,4}$/;
/** sha256 hex, or the 128-bit prefix the CLI sends as its crash fingerprint. */
const HASH_RE = /^[0-9a-f]{32,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A site tab id (apps/web/src/lib/analytics.ts). */
const ANON_RE = /^anon_[0-9a-f]{16,64}$/;
/** A vapor.town user id (packages/adapters/src/web-crypto.ts randomId("acct")). */
export const USER_ID_RE = /^acct_[0-9a-f]{32}$/;
const MAX_PAST_MS = 7 * 24 * 3600 * 1000;
const MAX_FUTURE_MS = 3600 * 1000;

function isAnonId(value: unknown): value is string {
  return typeof value === "string" && (UUID_RE.test(value) || ANON_RE.test(value));
}

/** The site makes `anon_` tab ids; the native apps make UUID install ids. */
function anonIdFitsClient(clientId: string, value: unknown): boolean {
  return typeof value === "string" && (clientId === "web" ? ANON_RE.test(value) : UUID_RE.test(value));
}

/** A client's distinct id: its own kind of anonymous id, or a vapor.town user id. */
function distinctIdFitsClient(clientId: string, value: string): boolean {
  return USER_ID_RE.test(value) || anonIdFitsClient(clientId, value);
}

/** The only distinct ids a client may send: an anonymous id or a vapor.town user id. */
export function isClientDistinctId(value: unknown): value is string {
  return isAnonId(value) || (typeof value === "string" && USER_ID_RE.test(value));
}

/**
 * URLs become `[url]` except for grouped site routes and asset locations.
 * Absolute and `~` paths become `[path]`. Remove emails, bearer tokens,
 * API keys, JWTs, `token=` and `password=` values, and AWS keys.
 * The result is capped.
 */
export function scrubText(input: string, max = MAX_TEXT_BYTES): string {
  const kept: string[] = [];
  let out = maskMusicPaths(input)
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/[^\s'"<>()]+/gi, (url) => {
      try {
        const parsed = new URL(url);
        const address = siteAddress(parsed, true);
        if (address) {
          kept.push(address);
          return `\u0000${kept.length - 1}\u0000`;
        }
      } catch {
        // Not a URL we can keep.
      }
      return "[url]";
    })
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>")
    .replace(/\bBearer\s+[^\s'"]+/gi, "Bearer <redacted>")
    .replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}/g, "<key>")
    .replace(/\b(?:phc|phx|ghp|gho|ghs|ghu|github_pat|xox[abpr])_[A-Za-z0-9_]{8,}/g, "<key>")
    .replace(/\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*/g, "<jwt>")
    .replace(/\b(token|password|passwd|secret|api_key|apikey|access_token)=([^&\s'"]+)/gi, "$1=<redacted>")
    .replace(/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, "<aws-key>")
    // Absolute, home-relative, and Windows paths.
    .replace(/(^|[\s'"(=:,[])(?:~|[A-Za-z]:)?[\/\\][^\s'"()<>,\]]*/g, (match, lead: string) => {
      const body = match.slice(lead.length);
      return body === "/" || body === "\\" ? match : `${lead}[path]`;
    })
    .replace(/(^|[\s'"(=:,[])~(?=[\s'"),\]]|$)/g, "$1[path]");
  out = out.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => kept[Number(i)] ?? "[url]");
  if (out.length > max) out = out.slice(0, max);
  return out;
}

function siteAddress(url: URL, inStack: boolean): string | undefined {
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  if (!SITE_HOSTS.has(url.hostname) || url.username || url.password) return undefined;
  // Keep source locations in script errors, including their line and column.
  const asset = inStack
    ? /^\/(?:assets\/[A-Za-z0-9._-]{1,120}|theme\.js)(?::\d{1,9}){0,2}$/
    : /^\/(?:assets\/[A-Za-z0-9._-]{1,120}|theme\.js)$/;
  return url.origin + (asset.test(url.pathname) ? url.pathname : normalizeSitePath(url.pathname));
}

function sanitizeSiteUrl(value: string): string | undefined {
  if (value.length > 2048) return undefined;
  if (value.startsWith("/")) return normalizeSitePath(value);
  try {
    return siteAddress(new URL(value), false);
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function scrubbedString(value: unknown, max: number): string | undefined {
  return typeof value === "string" ? scrubText(value, max) : undefined;
}

function sanitizeExceptionList(value: unknown, allowSiteFilename = false): JsonValue | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: JsonValue[] = [];
  for (const raw of value.slice(0, MAX_EXCEPTIONS)) {
    if (!isRecord(raw)) continue;
    const entry: Record<string, JsonValue> = {};
    const type = scrubbedString(raw.type, 128);
    if (type !== undefined) entry.type = type;
    const message = scrubbedString(raw.value, MAX_TEXT_BYTES);
    if (message !== undefined) entry.value = message;
    if (isRecord(raw.mechanism)) {
      const mechanism: Record<string, JsonValue> = {};
      if (typeof raw.mechanism.handled === "boolean") mechanism.handled = raw.mechanism.handled;
      if (typeof raw.mechanism.type === "string" && NAME_RE.test(raw.mechanism.type)) {
        mechanism.type = raw.mechanism.type;
      }
      entry.mechanism = mechanism;
    }
    if (isRecord(raw.stacktrace) && Array.isArray(raw.stacktrace.frames)) {
      const frames: JsonValue[] = [];
      for (const rawFrame of raw.stacktrace.frames.slice(0, MAX_FRAMES)) {
        if (!isRecord(rawFrame)) continue;
        const frame: Record<string, JsonValue> = {};
        // A module that names a file keeps only its base name, never a directory.
        const moduleRaw = typeof rawFrame.module === "string" ? rawFrame.module.split(/[\\/]/).pop()?.replace(/^~/, "") : undefined;
        const module = moduleRaw ? scrubbedString(moduleRaw, 256) : undefined;
        if (module !== undefined) frame.module = module;
        if (allowSiteFilename && typeof rawFrame.filename === "string") {
          const filename = sanitizeSiteUrl(rawFrame.filename);
          if (filename !== undefined) frame.filename = filename;
        }
        const fn = scrubbedString(rawFrame.function, 256);
        if (fn !== undefined) frame.function = fn;
        if (Number.isInteger(rawFrame.lineno) && (rawFrame.lineno as number) >= 0) frame.lineno = rawFrame.lineno as number;
        if (Number.isInteger(rawFrame.colno) && (rawFrame.colno as number) >= 0 && (rawFrame.colno as number) <= 10_000_000) {
          frame.colno = rawFrame.colno as number;
        }
        if (typeof rawFrame.in_app === "boolean") frame.in_app = rawFrame.in_app;
        // Apple crash frames (Vapor for Mac and iOS): the offset in the binary and the
        // binary's build UUID, for symbolication. Neither holds personal data.
        if (typeof rawFrame.instruction_addr === "string" && /^0x[0-9a-f]{1,16}$/i.test(rawFrame.instruction_addr)) {
          frame.instruction_addr = rawFrame.instruction_addr.toLowerCase();
        }
        if (typeof rawFrame.binary_uuid === "string" && UUID_RE.test(rawFrame.binary_uuid)) frame.binary_uuid = rawFrame.binary_uuid.toLowerCase();
        if (typeof rawFrame.platform === "string" && NAME_RE.test(rawFrame.platform)) frame.platform = rawFrame.platform;
        frames.push(frame);
      }
      entry.stacktrace = { type: "raw", frames };
    }
    out.push(entry);
  }
  return out;
}

const HOST_RE = /^[A-Za-z0-9.-]{1,253}(:\d{1,5})?$/;
const SHORT_VERSION_RE = /^\d{1,4}(?:\.\d{1,4}){0,2}$/;

// A whole word (`bot`, `crawler`), or a product token ending in bot (`Googlebot/2.1`);
// never a device model that merely ends in "bot" (Cubot).
const BOT_UA_RE = /\b(?:bot|crawler|spider|crawl|crawling|slurp)\b|[a-z]bot\/|HeadlessChrome|facebookexternalhit|Lighthouse/i;

/** Site events from crawlers and headless browsers are dropped at the edge. */
export function isBotUserAgent(userAgent: string | null): boolean {
  return userAgent !== null && BOT_UA_RE.test(userAgent);
}

/** Applies one rule; undefined means the property is dropped. */
export function sanitizeValue(rule: TelemetryPropRule, value: unknown): JsonValue | undefined {
  switch (rule.kind) {
    case "enum":
      return typeof value === "string" && rule.values.includes(value) ? value : undefined;
    case "version_or_unknown":
      return value === "unknown" ? value : sanitizeValue({ kind: "version" }, value);
    case "build":
      return typeof value === "string" && BUILD_RE.test(value) ? value : undefined;
    case "version":
      return typeof value === "string" && value.length <= 32 && VERSION_RE.test(value) ? value : undefined;
    case "os_version":
      return typeof value === "string" && OS_VERSION_RE.test(value) ? value : undefined;
    case "bool":
      return typeof value === "boolean" ? value : undefined;
    case "int":
      return Number.isInteger(value) && (value as number) >= rule.min && (value as number) <= rule.max
        ? (value as number)
        : undefined;
    case "number":
      return typeof value === "number" && Number.isFinite(value) && value >= rule.min && value <= rule.max
        ? value
        : undefined;
    case "anon_id":
      return isAnonId(value) ? value : undefined;
    case "hash":
      return typeof value === "string" && HASH_RE.test(value) ? value : undefined;
    case "text":
      return typeof value === "string" ? scrubText(value, rule.max) : undefined;
    case "site_url":
      return typeof value === "string" ? sanitizeSiteUrl(value) : undefined;
    case "referrer":
      return typeof value === "string" && value.length <= 2048 ? telemetryReferrer(value) : undefined;
    case "host":
      return typeof value === "string" && (value === "$direct" || HOST_RE.test(value)) ? value.toLowerCase() : undefined;
    case "uuid":
      return typeof value === "string" && UUID_RE.test(value) ? value.toLowerCase() : undefined;
    case "short_version":
      return typeof value === "string" && SHORT_VERSION_RE.test(value) ? value : undefined;
    case "utm":
      return typeof value === "string" && UTM_VALUE_RE.test(value) ? value : undefined;
    case "exception_list":
      return sanitizeExceptionList(value, rule.allowSiteFilename === true);
  }
}

/** Sanitizes one event, or returns null when the event is not allowlisted. */
export function sanitizeEvent(raw: unknown, nowMs: number = Date.now()): SanitizedEvent | null {
  if (!isRecord(raw)) return null;
  const event = raw.event;
  if (typeof event !== "string") return null;
  const rawProps = isRecord(raw.properties) ? raw.properties : {};
  const client = telemetryClientForApp(rawProps.app);
  if (!client) return null;
  const spec = Object.hasOwn(client.events, event) ? client.events[event] : undefined;
  const allowed = allowedProps(client, event);
  if (!spec || !allowed) return null;

  // PostHog SDKs may put distinct_id at the top level or inside properties.
  const distinctRaw = raw.distinct_id ?? rawProps.distinct_id;
  if (!isClientDistinctId(distinctRaw) || !distinctIdFitsClient(client.id, distinctRaw)) return null;
  const distinctId = distinctRaw;
  const identified = USER_ID_RE.test(distinctId);

  const properties: Record<string, JsonValue> = {};
  for (const name of allowed) {
    if (!Object.hasOwn(rawProps, name)) continue;
    const rule = Object.hasOwn(spec.props, name) ? spec.props[name] : Object.hasOwn(client.common, name) ? client.common[name] : undefined;
    if (!rule) continue;
    const value = sanitizeValue(rule, rawProps[name]);
    if (value !== undefined) properties[name] = value;
  }
  // Do not count incomplete outcomes or a new client label the proxy has not reviewed.
  if (event === "command_run" && !properties.command) return null;
  if (event === "feature_used" && !properties.feature) return null;
  if (event === "update_lifecycle") {
    const { app, app_version, stage, result, method, from_version, to_version } = properties;
    if (app !== "vapord" && app !== "vapor-cli") return null;
    if (stage === "restart" && to_version === "unknown") return null;
    if (result === "ready" && (app !== "vapord" || app_version !== to_version)) return null;
    if (typeof stage !== "string" || typeof result !== "string" || !method || !from_version || !to_version ||
        !UPDATE_RESULTS[stage]?.includes(result)) return null;
  }
  // The anonymous id being linked must be the kind this client makes.
  if (properties.$anon_distinct_id !== undefined && !anonIdFitsClient(client.id, properties.$anon_distinct_id)) {
    delete properties.$anon_distinct_id;
  }
  if (event === "$identify" && properties.$anon_distinct_id === undefined) return null;
  delete properties.$ip;
  // Person profiles only for a signed-in user id; anonymous ids never create one.
  if (!identified) {
    if (event === "$identify") return null;
    properties.$process_person_profile = false;
  } else if (event !== "$identify") {
    properties.$process_person_profile = true;
  }
  properties.$geoip_disable = true;

  const out: { -readonly [K in keyof SanitizedEvent]: SanitizedEvent[K] } = {
    event,
    distinct_id: distinctId,
    properties,
  };
  if (typeof raw.uuid === "string" && UUID_RE.test(raw.uuid)) out.uuid = raw.uuid.toLowerCase();
  const ts = raw.timestamp;
  if (typeof ts === "string" && ts.length <= 40) {
    const at = Date.parse(ts);
    // Outside the last week or more than an hour ahead: PostHog uses the receive time instead.
    if (Number.isFinite(at) && at >= nowMs - MAX_PAST_MS && at <= nowMs + MAX_FUTURE_MS) {
      out.timestamp = new Date(at).toISOString();
    }
  }
  return out;
}

/** Accepts `{batch:[...]}`, a bare array, or one event object (capture endpoint). */
export function extractRawEvents(body: unknown): unknown[] {
  if (Array.isArray(body)) return body;
  if (isRecord(body)) {
    if (Array.isArray(body.batch)) return body.batch;
    if (Array.isArray(body.data)) return body.data;
    if (typeof body.event === "string") return [body];
  }
  return [];
}

export function sanitizeBatch(body: unknown, nowMs: number = Date.now()): { readonly events: SanitizedEvent[]; readonly dropped: number } {
  const raw = extractRawEvents(body);
  const events: SanitizedEvent[] = [];
  let dropped = Math.max(0, raw.length - MAX_EVENTS);
  for (const item of raw.slice(0, MAX_EVENTS)) {
    const clean = sanitizeEvent(item, nowMs);
    if (clean) events.push(clean);
    else dropped++;
  }
  return { events, dropped };
}

/** Every property name the proxy may forward for this event (for tests and docs). */
export function forwardablePropsFor(app: string, event: string): ReadonlySet<string> | undefined {
  const client = telemetryClientForApp(app);
  if (!client) return undefined;
  const base = allowedProps(client, event);
  if (!base) return undefined;
  return new Set([...base, ...PROXY_ADDED_PROPS]);
}

// ---------------------------------------------------------------------------
// Rate limit (per isolate; a coarse brake, not an accounting system)
// ---------------------------------------------------------------------------

export interface RateLimiter {
  allow(key: string, nowMs: number): boolean;
}

export function createRateLimiter(perMinute = 120, maxKeys = 10_000): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    allow(key, nowMs) {
      const current = windows.get(key);
      if (!current || nowMs - current.start >= 60_000) {
        windows.delete(key);
        // Maps iterate in insertion order: drop the oldest window first.
        while (windows.size >= maxKeys) {
          const oldest = windows.keys().next().value;
          if (oldest === undefined) break;
          windows.delete(oldest);
        }
        windows.set(key, { start: nowMs, count: 1 });
        return true;
      }
      current.count++;
      return current.count <= perMinute;
    },
  };
}

const defaultLimiter = createRateLimiter();

/** IPv4 addresses limit per address; IPv6 per /64, since one host can hold a whole /64. */
export function rateLimitKey(ip: string | null): string {
  if (!ip) return "unknown";
  if (!ip.includes(":")) return ip;
  const [head = "", tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail !== undefined && tail ? tail.split(":") : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

// ---------------------------------------------------------------------------
// PostHog sender (shared with the daily distribution counts)
// ---------------------------------------------------------------------------

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function validPostHogToken(token: string | undefined): token is string {
  return typeof token === "string" && /^phc_[A-Za-z0-9_]+$/.test(token.trim());
}

/**
 * Sends events to PostHog's batch API. Only the JSON body and a fixed user
 * agent go upstream: no caller IP, cookies, or headers are forwarded.
 */
export async function sendToPostHog(
  fetchImpl: FetchLike,
  token: string,
  events: readonly SanitizedEvent[],
): Promise<boolean> {
  if (events.length === 0) return true;
  try {
    const response = await fetchImpl(POSTHOG_BATCH_URL, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
      headers: { "content-type": "application/json", "user-agent": "vapor.town telemetry proxy" },
      body: JSON.stringify({ api_key: token.trim(), historical_migration: false, batch: events }),
    });
    void response.body?.cancel().catch(() => undefined);
    if (!response.ok) {
      console.warn(JSON.stringify({ level: "warn", scope: "telemetry-proxy", msg: "posthog_upstream_error", status: response.status, count: events.length }));
    }
    return response.ok;
  } catch {
    console.warn(JSON.stringify({ level: "warn", scope: "telemetry-proxy", msg: "posthog_network_error", count: events.length }));
    return false;
  }
}

// ---------------------------------------------------------------------------
// HTTP handler
// ---------------------------------------------------------------------------

export interface TelemetryEnv {
  readonly POSTHOG_TOKEN?: string | undefined;
  readonly TELEMETRY_ENABLED?: string | undefined;
}

export interface TelemetryDeps {
  readonly waitUntil?: ((promise: Promise<unknown>) => void) | undefined;
  readonly limiter?: RateLimiter;
  readonly now: () => number;
  readonly fetch: FetchLike;
}

export function telemetryEnabled(env: TelemetryEnv): boolean {
  const flag = env.TELEMETRY_ENABLED?.trim().toLowerCase();
  if (flag === "false" || flag === "0" || flag === "off") return false;
  return validPostHogToken(env.POSTHOG_TOKEN);
}

export function isTelemetryPath(pathname: string): boolean {
  return pathname === "/t" || pathname.startsWith("/t/");
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

const ACCEPTED = () => json({ status: 1 });

async function readCapped(stream: ReadableStream<Uint8Array>, cap: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Reads the body within the size limits, gunzipping SDK payloads. Null when unreadable or too large. */
export async function readTelemetryBody(request: Request): Promise<unknown | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return null;
  if (!request.body) return null;
  const raw = await readCapped(request.body, MAX_BODY_BYTES);
  if (!raw) return null;
  const url = new URL(request.url);
  const gzip =
    (request.headers.get("content-encoding") ?? "").toLowerCase().includes("gzip") ||
    url.searchParams.get("compression") === "gzip-js";
  let bytes = raw;
  if (gzip) {
    try {
      const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"));
      const decoded = await readCapped(stream, MAX_DECODED_BYTES);
      if (!decoded) return null;
      bytes = decoded;
    } catch {
      return null;
    }
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return null;
  }
}

/** Handles `/t/*`. Returns null for paths outside the proxy. */
export async function handleTelemetryRequest(
  request: Request,
  env: TelemetryEnv,
  deps: TelemetryDeps,
): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  if (!isTelemetryPath(pathname)) return null;
  const method = request.method.toUpperCase();

  if (CONFIG_PATHS.has(pathname)) {
    if (method !== "GET" && method !== "HEAD") return json({ error: "method not allowed" }, 405, { allow: "GET, HEAD" });
    return json(
      { enabled: telemetryEnabled(env), sampleRate: 1.0, minVersion: {} },
      200,
      { "cache-control": "public, max-age=3600" },
    );
  }

  if (FLAGS_PATHS.has(pathname)) {
    if (method !== "POST" && method !== "GET") return json({ error: "method not allowed" }, 405, { allow: "GET, POST" });
    // Drain nothing: the request body (which may carry a distinct id) is never read or stored.
    return json({ featureFlags: {}, featureFlagPayloads: {}, flags: {}, errorsWhileComputingFlags: false });
  }

  if (!BATCH_PATHS.has(pathname)) return json({ error: "not found" }, 404);
  if (method !== "POST") return json({ error: "method not allowed" }, 405, { allow: "POST" });

  // spec[impl telemetry.consent.remote-off]
  if (!telemetryEnabled(env) || request.headers.get("DNT") === "1" || request.headers.get("Sec-GPC") === "1") return ACCEPTED();
  const confirm = request.headers.get("x-vapor-confirm") === "1";
  const retry = (status: number) => json({ status: 0 }, status, { "retry-after": "60" });
  // The caller's address is used only as an in-memory rate-limit key and never leaves this isolate.
  const ip = rateLimitKey(request.headers.get("cf-connecting-ip"));
  const limiter = deps.limiter ?? defaultLimiter;
  if (!limiter.allow(ip, deps.now())) return confirm ? retry(429) : ACCEPTED();

  let body: unknown;
  try {
    body = await readTelemetryBody(request);
  } catch {
    // A broken transport can recover. A malformed or oversize payload cannot.
    return confirm ? retry(503) : ACCEPTED();
  }
  if (body === null) return ACCEPTED();

  const sanitized = sanitizeBatch(body, deps.now());
  // Bots are recognized here from the request's own user agent, which is never forwarded.
  const fromBot = isBotUserAgent(request.headers.get("user-agent"));
  const events = fromBot ? sanitized.events.filter((e) => e.properties.app !== "vaportown-web") : sanitized.events;
  if (events.length === 0) return ACCEPTED();

  const token = env.POSTHOG_TOKEN!.trim();
  const forward = sendToPostHog(deps.fetch, token, events).catch(() => false);
  if (confirm) return (await forward) ? ACCEPTED() : retry(503);
  if (deps.waitUntil) deps.waitUntil(forward);
  else void forward;
  return ACCEPTED();
}
