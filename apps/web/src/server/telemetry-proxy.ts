/**
 * vapor.town telemetry proxy (`/t/*`). Every Vapor client and the site itself
 * send product events here, never to PostHog directly.
 *
 * - `POST /t/batch` (aliases `/t/batch/`, `/t/e`, `/t/i/v0/e` for PostHog SDKs):
 *   keeps only allowlisted events and, on each, only its allowlisted
 *   properties (../data/telemetry-events.ts); deletes `$ip`; sets
 *   `$geoip_disable`; injects the project key; and forwards to PostHog without
 *   the caller's IP address, cookies, or user agent. Always answers 200
 *   `{status:1}` at once: forwarding runs after the response (waitUntil).
 * - `POST /t/flags` (and `/t/decide`): no remote flags.
 * - `GET /t/config`: the remote kill switch clients read once a day.
 *
 * `TELEMETRY_ENABLED=false` accepts and discards every batch.
 */

import {
  PROXY_ADDED_PROPS,
  allowedProps,
  telemetryClientForApp,
  type TelemetryPropRule,
} from "../data/telemetry-events";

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
  readonly event: string;
  readonly distinct_id: string;
  readonly uuid?: string;
  readonly timestamp?: string;
  readonly properties: Record<string, JsonValue>;
}

// ---------------------------------------------------------------------------
// Pure sanitizer
// ---------------------------------------------------------------------------

const TOKEN_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
const VERSION_RE = /^\d{1,6}\.\d{1,6}\.\d{1,6}(?:-[0-9A-Za-z.-]{1,32})?(?:\+[0-9A-Za-z.-]{1,32})?$/;
const OS_VERSION_RE = /^\d{1,4}\.\d{1,4}$/;
const HASH_RE = /^[0-9a-f]{64}$/;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Server-only distinct ids (distribution counts) that clients may not claim. */
const RESERVED_ID_PREFIX = "dist:";
const SITE_HOSTS = new Set(["vapor.town", "www.vapor.town", "vaportown.co", "www.vaportown.co"]);

/**
 * C2 scrubbing: home directories, emails, bearer tokens, API keys, JWTs,
 * `token=` and `password=` values, AWS keys, and URL credentials are removed,
 * then the text is capped.
 */
export function scrubText(input: string, max = MAX_TEXT_BYTES): string {
  let out = input
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+(?::[^/\s@]*)?@/gi, (m) => `${m.slice(0, m.indexOf("://") + 3)}`)
    .replace(/\/Users\/[^/\s'"]+/g, "~")
    .replace(/\/home\/[^/\s'"]+/g, "~")
    .replace(/[A-Za-z]:\\Users\\[^\\\s'"]+/g, "~")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>")
    .replace(/\bBearer\s+[^\s'"]+/gi, "Bearer <redacted>")
    .replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{8,}/g, "<key>")
    .replace(/\b(?:phc|phx|ghp|gho|ghs|ghu|github_pat|xox[abpr])_[A-Za-z0-9_]{8,}/g, "<key>")
    .replace(/\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*/g, "<jwt>")
    .replace(/\b(token|password|passwd|secret|api_key|apikey|access_token)=([^&\s'"]+)/gi, "$1=<redacted>")
    .replace(/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, "<aws-key>");
  if (out.length > max) out = out.slice(0, max);
  return out;
}

function sanitizeSiteUrl(value: string): string | undefined {
  if (value.length > 2048) return undefined;
  if (value.startsWith("/")) {
    const path = value.split(/[?#]/)[0] ?? "";
    return path.length <= 512 ? scrubText(path, 512) : undefined;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    if (!SITE_HOSTS.has(url.hostname)) return undefined;
    const kept = `${url.origin}${url.pathname}`;
    return kept.length <= 512 ? scrubText(kept, 512) : undefined;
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

function sanitizeExceptionList(value: unknown): JsonValue | undefined {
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
      if (typeof raw.mechanism.type === "string" && TOKEN_RE.test(raw.mechanism.type)) {
        mechanism.type = raw.mechanism.type;
      }
      entry.mechanism = mechanism;
    }
    if (isRecord(raw.stacktrace) && Array.isArray(raw.stacktrace.frames)) {
      const frames: JsonValue[] = [];
      for (const rawFrame of raw.stacktrace.frames.slice(0, MAX_FRAMES)) {
        if (!isRecord(rawFrame)) continue;
        const frame: Record<string, JsonValue> = {};
        const module = scrubbedString(rawFrame.module, 256);
        if (module !== undefined) frame.module = module;
        const fn = scrubbedString(rawFrame.function, 256);
        if (fn !== undefined) frame.function = fn;
        if (Number.isInteger(rawFrame.lineno) && (rawFrame.lineno as number) >= 0) frame.lineno = rawFrame.lineno as number;
        if (typeof rawFrame.in_app === "boolean") frame.in_app = rawFrame.in_app;
        if (typeof rawFrame.platform === "string" && TOKEN_RE.test(rawFrame.platform)) frame.platform = rawFrame.platform;
        frames.push(frame);
      }
      entry.stacktrace = { type: "raw", frames };
    }
    out.push(entry);
  }
  return out;
}

/** Applies one rule; undefined means the property is dropped. */
export function sanitizeValue(rule: TelemetryPropRule, value: unknown): JsonValue | undefined {
  switch (rule.kind) {
    case "enum":
      return typeof value === "string" && rule.values.includes(value) ? value : undefined;
    case "token":
      return typeof value === "string" && TOKEN_RE.test(value) && !value.includes("@") ? value : undefined;
    case "version":
      return typeof value === "string" && VERSION_RE.test(value) ? value : undefined;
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
    case "id":
      return typeof value === "string" && ID_RE.test(value) && !value.startsWith(RESERVED_ID_PREFIX) ? value : undefined;
    case "hash":
      return typeof value === "string" && HASH_RE.test(value) ? value : undefined;
    case "text":
      return typeof value === "string" ? scrubText(value, rule.max) : undefined;
    case "site_url":
      return typeof value === "string" ? sanitizeSiteUrl(value) : undefined;
    case "exception_list":
      return sanitizeExceptionList(value);
  }
}

/** Sanitizes one event, or returns null when the event is not allowlisted. */
export function sanitizeEvent(raw: unknown): SanitizedEvent | null {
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
  const distinctId = sanitizeValue({ kind: "id" }, distinctRaw);
  if (typeof distinctId !== "string") return null;

  const properties: Record<string, JsonValue> = {};
  for (const name of allowed) {
    if (!Object.hasOwn(rawProps, name)) continue;
    const rule = Object.hasOwn(spec.props, name) ? spec.props[name] : Object.hasOwn(client.common, name) ? client.common[name] : undefined;
    if (!rule) continue;
    const value = sanitizeValue(rule, rawProps[name]);
    if (value !== undefined) properties[name] = value;
  }
  delete properties.$ip;
  if (event !== "$identify" && properties.$process_person_profile === undefined) {
    properties.$process_person_profile = false;
  }
  properties.$geoip_disable = true;

  const out: { -readonly [K in keyof SanitizedEvent]: SanitizedEvent[K] } = {
    event,
    distinct_id: distinctId,
    properties,
  };
  if (typeof raw.uuid === "string" && UUID_RE.test(raw.uuid)) out.uuid = raw.uuid.toLowerCase();
  const ts = raw.timestamp;
  if (typeof ts === "string" && ts.length <= 40 && Number.isFinite(Date.parse(ts))) {
    out.timestamp = new Date(Date.parse(ts)).toISOString();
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

export function sanitizeBatch(body: unknown): { readonly events: SanitizedEvent[]; readonly dropped: number } {
  const raw = extractRawEvents(body);
  const events: SanitizedEvent[] = [];
  let dropped = Math.max(0, raw.length - MAX_EVENTS);
  for (const item of raw.slice(0, MAX_EVENTS)) {
    const clean = sanitizeEvent(item);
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
        if (windows.size >= maxKeys) windows.clear();
        windows.set(key, { start: nowMs, count: 1 });
        return true;
      }
      current.count++;
      return current.count <= perMinute;
    },
  };
}

const defaultLimiter = createRateLimiter();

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
  const response = await fetchImpl(POSTHOG_BATCH_URL, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "vapor.town telemetry proxy" },
    body: JSON.stringify({ api_key: token.trim(), historical_migration: false, batch: events }),
  });
  return response.ok;
}

// ---------------------------------------------------------------------------
// HTTP handler
// ---------------------------------------------------------------------------

export interface TelemetryEnv {
  readonly POSTHOG_TOKEN?: string;
  readonly TELEMETRY_ENABLED?: string;
}

export interface TelemetryDeps {
  readonly fetch: FetchLike;
  readonly waitUntil?: ((promise: Promise<unknown>) => void) | undefined;
  readonly now: () => number;
  readonly limiter?: RateLimiter;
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

  // The caller's address is used only as an in-memory rate-limit key and never leaves this isolate.
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const limiter = deps.limiter ?? defaultLimiter;
  if (!limiter.allow(ip, deps.now())) return ACCEPTED();

  const body = await readTelemetryBody(request);
  if (body === null) return ACCEPTED();
  if (!telemetryEnabled(env)) return ACCEPTED();

  const { events } = sanitizeBatch(body);
  if (events.length === 0) return ACCEPTED();

  const token = env.POSTHOG_TOKEN!.trim();
  const forward = sendToPostHog(deps.fetch, token, events).catch(() => false);
  if (deps.waitUntil) deps.waitUntil(forward);
  else void forward;
  return ACCEPTED();
}
