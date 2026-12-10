// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Daily distribution counts (cron): download counts from GitHub release
 * assets, npm, and PyPI, sent to PostHog as personless `dist_downloads`
 * events with distinct_id `dist:<source>:<package>`.
 *
 * GitHub counts are cumulative per asset (`window: "cumulative"`); npm and
 * PyPI counts cover the previous day (`window: "last_day"`). A package the
 * registry does not know (HTTP 404) is skipped, so a package can be listed
 * here before its first publish. Each event's uuid is derived from the UTC
 * day and its key, so a rerun on the same day repeats the same uuids.
 */

import { sendToPostHog, telemetryEnabled, type FetchLike, type SanitizedEvent } from "./telemetry-proxy";

export const DIST_USER_AGENT = "vapor.town github.com/vaportown/vaportown";

/** Add a package by adding a row. */
export const DIST_SOURCES = {
  github: ["vaportown/vapor", "vaportown/vapor-mac", "vaportown/vapor-browser", "vaportown/vapor-trail"],
  npm: ["vapor-music", "vapor-diagrams"],
  pypi: ["vapor-trail"],
} as const;

const GITHUB_PAGES = 3;

export interface DistCount {
  readonly count: number;
  readonly window: "cumulative" | "last_day";
  readonly package: string;
  readonly asset: string | null;
  readonly source: "github" | "npm" | "pypi";
  readonly version: string | null;
}

export interface DistDeps {
  readonly fetch: FetchLike;
  readonly githubToken?: string | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function getJson(deps: DistDeps, url: string, headers: Record<string, string> = {}): Promise<unknown | null> {
  try {
    const response = await deps.fetch(url, { headers: { "user-agent": DIST_USER_AGENT, accept: "application/json", ...headers } });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

export async function githubCounts(deps: DistDeps, repo: string): Promise<DistCount[]> {
  const headers: Record<string, string> = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  if (deps.githubToken) headers.authorization = `Bearer ${deps.githubToken}`;
  const out: DistCount[] = [];
  for (let page = 1; page <= GITHUB_PAGES; page++) {
    const body = await getJson(deps, `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`, headers);
    if (!Array.isArray(body)) break;
    for (const release of body) {
      if (!isRecord(release) || release.draft === true || typeof release.tag_name !== "string") continue;
      const assets = Array.isArray(release.assets) ? release.assets : [];
      for (const asset of assets) {
        if (!isRecord(asset) || typeof asset.name !== "string" || typeof asset.download_count !== "number") continue;
        out.push({
          source: "github",
          package: repo.split("/")[1] ?? repo,
          version: release.tag_name,
          asset: asset.name,
          count: asset.download_count,
          window: "cumulative",
        });
      }
    }
    if (body.length < 100) break;
  }
  return out;
}

export async function npmCounts(deps: DistDeps, name: string): Promise<DistCount[]> {
  const body = await getJson(deps, `https://api.npmjs.org/downloads/point/last-day/${encodeURIComponent(name)}`);
  if (!isRecord(body) || typeof body.downloads !== "number") return [];
  return [{ source: "npm", package: name, version: null, asset: null, count: body.downloads, window: "last_day" }];
}

export async function pypiCounts(deps: DistDeps, name: string): Promise<DistCount[]> {
  const body = await getJson(deps, `https://pypistats.org/api/packages/${encodeURIComponent(name)}/recent`);
  if (!isRecord(body) || !isRecord(body.data) || typeof body.data.last_day !== "number") return [];
  return [{ source: "pypi", package: name, version: null, asset: null, count: body.data.last_day, window: "last_day" }];
}

export async function collectDistCounts(deps: DistDeps): Promise<DistCount[]> {
  const jobs: Promise<DistCount[]>[] = [
    ...DIST_SOURCES.github.map((repo) => githubCounts(deps, repo)),
    ...DIST_SOURCES.npm.map((name) => npmCounts(deps, name)),
    ...DIST_SOURCES.pypi.map((name) => pypiCounts(deps, name)),
  ];
  return (await Promise.all(jobs)).flat();
}

async function stableUuid(key: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  const b = Array.from(digest.slice(0, 16));
  b[6] = (b[6]! & 0x0f) | 0x50; // name-based (v5 layout)
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = b.map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function distEvents(counts: readonly DistCount[], nowMs: number): Promise<SanitizedEvent[]> {
  const day = new Date(Math.floor(nowMs / 86_400_000) * 86_400_000).toISOString();
  return Promise.all(
    counts.map(async (c) => ({
      event: "dist_downloads",
      distinct_id: `dist:${c.source}:${c.package}`,
      uuid: await stableUuid(`${day}|${c.source}|${c.package}|${c.version ?? ""}|${c.asset ?? ""}`),
      timestamp: day,
      properties: {
        source: c.source,
        package: c.package,
        version: c.version,
        asset: c.asset,
        count: c.count,
        window: c.window,
        $process_person_profile: false,
        $geoip_disable: true,
      },
    })),
  );
}

export interface DistEnv {
  readonly POSTHOG_TOKEN?: string;
  readonly TELEMETRY_ENABLED?: string;
}

/** The scheduled job. Does nothing without a PostHog token or with the kill switch off. */
export async function runDistStats(env: DistEnv, deps: DistDeps, nowMs: number): Promise<{ sent: number; ok: boolean }> {
  if (!telemetryEnabled(env)) return { sent: 0, ok: true };
  const events = await distEvents(await collectDistCounts(deps), nowMs);
  let ok = true;
  for (let i = 0; i < events.length; i += 100) {
    ok = (await sendToPostHog(deps.fetch, env.POSTHOG_TOKEN!, events.slice(i, i + 100)).catch(() => false)) && ok;
  }
  return { sent: events.length, ok };
}
