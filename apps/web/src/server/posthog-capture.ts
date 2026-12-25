// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Server-side product events for vapor.town account, billing and device flows.
 *
 * Events go to PostHog's batch endpoint with the vapor.town user id as
 * distinct_id. They never carry an email address, an IP address, or free text:
 * properties are fixed enums per event. Delivery runs in `waitUntil`, never
 * blocks a response, and swallows every failure. Nothing is sent when
 * POSTHOG_TOKEN is absent or TELEMETRY_ENABLED=false.
 */

export const POSTHOG_BATCH_URL = "https://us.i.posthog.com/batch/";

export type ServerEventName =
  | "subscription_activated"
  | "device_paired"
  | "subscription_past_due"
  | "account_created"
  | "trial_started"
  | "subscription_canceled"
  | "auth_signed_in"
  | "account_deleted";

/** Allowed property values per event. Anything else is dropped before sending. */
const EVENT_PROPERTIES: Readonly<Record<ServerEventName, Readonly<Record<string, readonly string[]>>>> = {
  account_created: {},
  auth_signed_in: { method: ["magic_link", "passkey", "review_code"] },
  trial_started: { interval: ["month", "year"] },
  subscription_activated: { interval: ["month", "year"] },
  subscription_past_due: {},
  subscription_canceled: {},
  account_deleted: {},
  device_paired: { kind: ["mac", "ios", "cli", "linux", "host", "other"] },
};

export interface WaitUntilLike {
  waitUntil(promise: Promise<unknown>): void;
}

export interface ServerTelemetryEnv {
  readonly POSTHOG_TOKEN?: string | undefined;
  readonly TELEMETRY_ENABLED?: string | undefined;
}

export interface CaptureOptions {
  readonly nowMs: number;
  readonly fetchImpl?: typeof fetch | undefined;
  /** Defaults to crypto.randomUUID(). */
  readonly uuid?: string | undefined;
  /** Send without creating or updating a person profile (used after the person is deleted). */
  readonly withoutPersonProfile?: boolean | undefined;
}

export function serverTelemetryEnabled(env: ServerTelemetryEnv): boolean {
  const token = env.POSTHOG_TOKEN?.trim() ?? "";
  if (!token) return false;
  return (env.TELEMETRY_ENABLED ?? "").trim().toLowerCase() !== "false";
}

/** Normalize a device kind to the enumerated `device_paired.kind` values. */
export function telemetryDeviceKind(kind: string): string {
  const k = kind.trim().toLowerCase();
  return ["mac", "ios", "cli", "linux", "host"].includes(k) ? k : "other";
}

/** Build the PostHog batch body, or null when the event would carry anything unexpected. */
export function buildServerEventBatch(
  token: string,
  event: ServerEventName,
  distinctId: string,
  properties: Readonly<Record<string, string>>,
  timestampMs: number,
  uuid: string,
  withoutPersonProfile = false,
): Record<string, unknown> | null {
  const allowed = EVENT_PROPERTIES[event];
  if (!allowed || !distinctId || distinctId.includes("@")) return null;
  const props: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (Object.hasOwn(allowed, key) && allowed[key]!.includes(value)) props[key] = value;
  }
  return {
    api_key: token,
    batch: [
      {
        event,
        distinct_id: distinctId,
        uuid,
        timestamp: new Date(timestampMs).toISOString(),
        properties: {
          ...props,
          source: "server",
          schema_v: 1,
          $geoip_disable: true,
          $lib: "vaportown-server",
          ...(withoutPersonProfile ? { $process_person_profile: false } : {}),
        },
      },
    ],
  };
}

/**
 * Queue one server event. Returns immediately; delivery runs inside
 * `ctx.waitUntil`. Without a context the event is dropped, so a missing
 * execution context can never delay a response.
 */
export function captureServerEvent(
  env: ServerTelemetryEnv,
  ctx: WaitUntilLike | null | undefined,
  event: ServerEventName,
  distinctId: string,
  properties: Readonly<Record<string, string>>,
  options: CaptureOptions,
): void {
  if (!ctx || !serverTelemetryEnabled(env)) return;
  const body = buildServerEventBatch(
    env.POSTHOG_TOKEN!.trim(),
    event,
    distinctId,
    properties,
    options.nowMs,
    options.uuid ?? crypto.randomUUID(),
    options.withoutPersonProfile === true,
  );
  if (!body) return;
  const fetchImpl = options.fetchImpl ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const send = (async () => {
    try {
      const response = await fetchImpl(POSTHOG_BATCH_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        console.warn(JSON.stringify({ level: "warn", scope: "posthog-capture", msg: "posthog_upstream_error", event, status: response.status }));
      }
    } catch (error) {
      // Product analytics never affect account, billing or device flows.
      const errorType = error instanceof Error ? error.name : "Error";
      console.warn(JSON.stringify({ level: "warn", scope: "posthog-capture", msg: "posthog_network_error", event, errorType }));
    }
  })();
  ctx.waitUntil(send);
}

export interface PostHogPersonDeletionEnv {
  /** Personal API key with person:write on the project. Optional. */
  readonly POSTHOG_PERSONAL_API_KEY?: string | undefined;
  /** Numeric PostHog project id the person lives in. Optional. */
  readonly POSTHOG_PROJECT_ID?: string | undefined;
}

export const POSTHOG_API_BASE = "https://us.posthog.com";

/**
 * Ask PostHog to delete the person (and its events) for a deleted account.
 * Skipped when the key or project id is absent. Never throws: account
 * deletion must not depend on an analytics vendor.
 */
export async function deletePostHogPerson(
  env: PostHogPersonDeletionEnv,
  distinctId: string,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): Promise<"skipped" | "deleted" | "not_found" | "failed"> {
  const key = env.POSTHOG_PERSONAL_API_KEY?.trim();
  const project = env.POSTHOG_PROJECT_ID?.trim();
  if (!key || !project || !/^\d{1,12}$/.test(project) || !distinctId) return "skipped";
  const headers = { authorization: `Bearer ${key}` };
  const base = `${POSTHOG_API_BASE}/api/projects/${project}/persons`;
  const warnDelete = (msg: string, detail: Record<string, string | number>): void => {
    console.warn(JSON.stringify({ level: "warn", scope: "posthog-person-delete", msg, ...detail }));
  };
  try {
    const found = await fetchImpl(`${base}/?distinct_id=${encodeURIComponent(distinctId)}`, { headers });
    if (!found.ok) {
      warnDelete("lookup_failed", { status: found.status });
      return "failed" as const;
    }
    const body = (await found.json()) as { results?: Array<{ id?: unknown }> };
    const ids = (body.results ?? []).map((p) => p.id).filter((id): id is string | number => typeof id === "string" || typeof id === "number");
    if (ids.length === 0) return "not_found";
    let ok = true;
    for (const id of ids) {
      const res = await fetchImpl(`${base}/${encodeURIComponent(String(id))}/?delete_events=true`, { method: "DELETE", headers });
      if (!res.ok && res.status !== 404) {
        warnDelete("delete_failed", { status: res.status });
        ok = false;
      }
    }
    return ok ? "deleted" : "failed";
  } catch (error) {
    const errorType = error instanceof Error ? error.name : "Error";
    console.warn(JSON.stringify({ level: "warn", scope: "posthog-person-delete", msg: "network_error", errorType }));
    return "failed";
  }
}
