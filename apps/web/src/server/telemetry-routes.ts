// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Entry points the Worker delegates to for the telemetry proxy (`/t/*`), the
 * update check (`/api/update/check`), and the daily distribution counts
 * (cron). Kept apart from worker.ts so those routes live in one place.
 */

import {
  clearClosedCounts, closedRequestCounts, countDistributionRequest,
  distributionHealthy, needsDistributionRetry, recordDistributionHealth,
} from "@vaportown/adapters";
import type { D1DatabaseLike } from "@vaportown/db";
import { runDistStats, stableUuid } from "./dist-stats";
import { sendToPostHog, handleTelemetryRequest, isTelemetryPath, telemetryEnabled, type FetchLike } from "./telemetry-proxy";
import { countableRequest, handleUpdateCheckRequest, type AnalyticsEngineLike, type UpdateCacheLike } from "./update-check";

export interface TelemetryRoutesEnv {
  readonly DB?: D1DatabaseLike;
  readonly POSTHOG_TOKEN?: string;
  /** "false" turns off forwarding and the daily counts (the remote kill switch). */
  readonly TELEMETRY_ENABLED?: string;
  /** Optional Workers Analytics Engine dataset for anonymous update-check counts. */
  readonly UPDATE_CHECKS?: AnalyticsEngineLike;
  /** Optional read-only GitHub token; without it, GitHub's unauthenticated limits apply. */
  readonly GITHUB_RELEASES_TOKEN?: string;
  /** Test-only overrides. */
  readonly __telemetryFetch?: FetchLike;
  readonly __updateCache?: UpdateCacheLike;
  readonly __clock?: { nowMs(): number };
}

export interface WaitUntilContext {
  waitUntil(promise: Promise<unknown>): void;
}

function edgeCache(): UpdateCacheLike | undefined {
  const cache = (globalThis as { caches?: { default?: UpdateCacheLike } }).caches?.default;
  return typeof cache?.match === "function" ? cache : undefined;
}

function deps(env: TelemetryRoutesEnv) {
  return {
    fetch: env.__telemetryFetch ?? ((input: string, init?: RequestInit) => fetch(input, init)),
    now: () => env.__clock?.nowMs() ?? Date.now(),
  };
}

const DAY = 86_400_000;

// No address, account, installation ID, or query string crosses this boundary.
// Counting is best effort. A database outage must never block installation.
export function countRequest(request: Request, path: string, status: number, env: TelemetryRoutesEnv, ctx?: WaitUntilContext) {
  if (!ctx || !env.DB || !countableRequest(request) || !telemetryEnabled(env)) return;
  const route = path === "/install.sh" && status === 302 ? "cli_script"
    : path === "/mac/appcast.xml" && status === 302 ? "desktop_feed"
    : path === "/api/update/check" && status === 200 ? "check_ok"
    : path === "/api/update/check" && status === 503 ? "check_unavailable" : null;
  if (route) ctx.waitUntil(countDistributionRequest(env.DB, Math.floor(deps(env).now() / DAY), route)
    .catch(() => console.warn("Distribution counter unavailable")));
}

async function publishRequests(env: TelemetryRoutesEnv, scheduledMs: number) {
  if (!env.DB) return true;
  const today = Math.floor(scheduledMs / DAY);
  const rows = await closedRequestCounts(env.DB, today);
  const events = await Promise.all(rows.map(async ({ day, route, total }) => ({
    event: "dist_requests", distinct_id: "dist:requests:vapor",
    uuid: await stableUuid("request|" + day + "|" + route),
    timestamp: new Date(day * DAY).toISOString(),
    properties: { source: "vapor.town", package: "vapor", route, count: total, $process_person_profile: false, $geoip_disable: true },
  })));
  if (!await sendToPostHog(deps(env).fetch, env.POSTHOG_TOKEN!, events)) return false;
  await clearClosedCounts(env.DB, today);
  return true;
}

/** Answers telemetry and update-check requests; null for every other path. */
export async function routeTelemetryAndUpdates(
  request: Request,
  env: TelemetryRoutesEnv,
  ctx?: WaitUntilContext,
): Promise<Response | null> {
  const { pathname } = new URL(request.url);
  if (pathname === "/t/health") {
    const headers = { "cache-control": "no-store", "content-type": "application/json" };
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { ...headers, allow: "GET, HEAD" } });
    }
    // No event data, counts, configuration or failure details on the public endpoint.
    const ok = telemetryEnabled(env) && !!env.DB && await distributionHealthy(env.DB, deps(env).now()).catch(() => false);
    return new Response(request.method === "HEAD" ? null : JSON.stringify({ ok }), { status: ok ? 200 : 503, headers });
  }
  if (isTelemetryPath(pathname)) {
    return handleTelemetryRequest(request, env, {
      ...deps(env),
      waitUntil: ctx ? (promise) => ctx.waitUntil(promise) : undefined,
    });
  }
  if (pathname === "/api/update/check") {
    const response = await handleUpdateCheckRequest(request, {
      ...deps(env),
      cache: env.__updateCache ?? edgeCache(),
      analytics: typeof env.UPDATE_CHECKS?.writeDataPoint === "function" ? env.UPDATE_CHECKS : undefined,
      githubToken: env.GITHUB_RELEASES_TOKEN?.trim() || undefined,
    });
    countRequest(request, pathname, response.status, env, ctx);
    return response;
  }
  return null;
}

/** Cron expression scripts/deploy-config.mjs installs in production. */
export const DIST_STATS_CRON = "17 4 * * *";

export const DIST_RETRY_CRON = "7,37 * * * *";

// Only today's slot can be recovered. Yesterday's registry counts cannot
// be reconstructed from today's rolling window. Leave the first attempt
// twenty minutes to finish before trying again.
export function retrySlot(at: number): number | null {
  if (!Number.isSafeInteger(at) || at < 0 || at > 8.64e15) return null;
  const slot = at - at % 86_400_000 + (4 * 60 + 17) * 60_000;
  return at >= slot + 20 * 60_000 ? slot : null;
}

export async function runScheduled(
  controller: { readonly cron: string; readonly scheduledTime: number },
  env: TelemetryRoutesEnv,
): Promise<void> {
  if (!telemetryEnabled(env)) return;
  let scheduledMs = controller.scheduledTime;
  if (controller.cron === DIST_RETRY_CRON) {
    const slot = retrySlot(scheduledMs);
    if (slot === null || !env.DB || !await needsDistributionRetry(env.DB, slot)) return;
    scheduledMs = slot;
  } else if (controller.cron !== DIST_STATS_CRON) return;
  // Use the attempt time for the status dashboard. Download IDs are scoped
  // to the UTC date, and success wins for the same slot in the database.
  const report = await runDistStats(env, {
    fetch: deps(env).fetch,
    githubToken: env.GITHUB_RELEASES_TOKEN?.trim() || undefined,
  }, controller.scheduledTime);
  const requests = await publishRequests(env, scheduledMs).catch(() => false);
  const ok = report.ok && requests;
  console.log(JSON.stringify({ scope: "dist-stats", ...report, requests, ok }));
  if (env.DB) await recordDistributionHealth(env.DB, scheduledMs, ok);
  if (!ok) throw new Error("Distribution collection failed. Inspect the dist-stats summary.");
}
