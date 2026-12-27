// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Entry points the Worker delegates to for the telemetry proxy (`/t/*`), the
 * update check (`/api/update/check`), and the daily distribution counts
 * (cron). Kept apart from worker.ts so those routes live in one place.
 */

import { distributionHealthy, recordDistributionHealth } from "@vaportown/adapters";
import type { D1DatabaseLike } from "@vaportown/db";
import { runDistStats } from "./dist-stats";
import { handleTelemetryRequest, isTelemetryPath, telemetryEnabled, type FetchLike } from "./telemetry-proxy";
import { handleUpdateCheckRequest, type AnalyticsEngineLike, type UpdateCacheLike } from "./update-check";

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
    return handleUpdateCheckRequest(request, {
      ...deps(env),
      cache: env.__updateCache ?? edgeCache(),
      analytics: typeof env.UPDATE_CHECKS?.writeDataPoint === "function" ? env.UPDATE_CHECKS : undefined,
      githubToken: env.GITHUB_RELEASES_TOKEN?.trim() || undefined,
    });
  }
  return null;
}

/** Cron expression scripts/deploy-config.mjs installs in production. */
export const DIST_STATS_CRON = "17 4 * * *";

export async function runScheduled(
  controller: { readonly cron: string; readonly scheduledTime: number },
  env: TelemetryRoutesEnv,
): Promise<void> {
  if (controller.cron !== DIST_STATS_CRON) return;
  if (!telemetryEnabled(env)) return;
  const report = await runDistStats(env, {
    fetch: deps(env).fetch,
    githubToken: env.GITHUB_RELEASES_TOKEN?.trim() || undefined,
  }, controller.scheduledTime);
  console.log(JSON.stringify({ scope: "dist-stats", ...report }));
  if (env.DB) await recordDistributionHealth(env.DB, controller.scheduledTime, report.ok);
  if (!report.ok) throw new Error("Distribution collection failed. Inspect the dist-stats summary.");
}
