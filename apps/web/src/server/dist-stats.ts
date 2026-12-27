// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Daily distribution counts (cron): download counts from GitHub release
 * assets, npm, and PyPI, sent to PostHog as personless `dist_downloads`
 * events with distinct_id `dist:<source>:<package>`.
 *
 * GitHub counts are cumulative per asset (`window: "cumulative"`); npm and
 * PyPI counts cover the previous day (`window: "last_day"`). An unpublished
 * optional package (HTTP 404) appears in the collection report without
 * contributing a zero to the download counts. Each event's uuid is derived from the UTC
 * day and its key, so a rerun on the same day repeats the same uuids.
 */

import { sendToPostHog, telemetryEnabled, type FetchLike, type SanitizedEvent } from "./telemetry-proxy";

export const DIST_USER_AGENT = "vapor.town github.com/vaportown/vaportown";

/** Add a package by adding a row. */
export const DIST_SOURCES = {
  github: ["vaportown/vapor", "vaportown/vapor-mac", "vaportown/vapor-browser", "vaportown/vapor-trail",
    "vaportown/vapor-grid", "vaportown/vapor-music", "vaportown/vapor-ui"],
  npm: ["vapor-music", "vapor-diagrams"],
  pypi: ["vapor-trail"],
} as const;

// Bound each repository and fail visibly if another page would be needed.
// Never follow a pagination URL with the GitHub credential.
const GITHUB_PAGES = 12;
const MAX_ASSETS = 12_000;
const PUBLIC_NAME = /^[A-Za-z0-9][A-Za-z0-9_.+-]{0,199}$/;
const DAY = 86_400_000;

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

export type SourceStatus = "ok" | "unpublished" | "unavailable" | "invalid" | "partial" | "empty" | "delivery_failed";
export interface SourceReport {
  readonly source: DistCount["source"];
  readonly package: string;
  readonly required: boolean;
  readonly status: SourceStatus;
  readonly collected: number;
  readonly accepted: number;
}

type Collection = { status: "ok"; rows: DistCount[] } | { status: Exclude<SourceStatus, "ok"> };
type Page = { status: "ok"; body: unknown; next: boolean } | { status: "invalid" | "unavailable" | "unpublished" };

async function getJson(deps: DistDeps, url: string, optional: boolean, headers: Record<string, string> = {}): Promise<Page> {
  try {
    const response = await deps.fetch(url, {
      headers: { "user-agent": DIST_USER_AGENT, accept: "application/json", ...headers },
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status !== 200) {
      void response.body?.cancel().catch(() => undefined);
      return { status: optional && response.status === 404 ? "unpublished" : "unavailable" };
    }
    try {
      return {
        status: "ok", body: await response.json(),
        next: /;\s*rel="?next"?/i.test(response.headers.get("link") ?? ""),
      };
    } catch {
      return { status: "invalid" };
    }
  } catch {
    return { status: "unavailable" };
  }
}

function validCount(count: unknown): count is number {
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0;
}

// A repository contributes a complete snapshot or no rows. A partial snapshot
// would look like a decrease and inflate the next day's increase.
async function githubCounts(deps: DistDeps, repo: string): Promise<Collection> {
  const headers: Record<string, string> = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  if (deps.githubToken) headers.authorization = `Bearer ${deps.githubToken}`;
  const rows: DistCount[] = [];
  const tags = new Set<string>();
  let promisedNext = false;
  for (let page = 1; page <= GITHUB_PAGES; page++) {
    const result = await getJson(deps, `https://api.github.com/repos/${repo}/releases?per_page=100&page=${page}`, false, headers);
    if (result.status !== "ok") return { status: page > 1 ? "partial" : result.status };
    const releases = result.body;
    if (!Array.isArray(releases) || releases.length > 100) return { status: "invalid" };
    if (!releases.length && promisedNext) return { status: "partial" };
    for (const release of releases) {
      if (!isRecord(release)) return { status: "invalid" };
      if (release.draft === true) continue;
      const { tag_name: version, assets } = release;
      if (release.draft !== false || typeof version !== "string" || !PUBLIC_NAME.test(version) ||
          !Array.isArray(assets) || tags.has(version)) return { status: "invalid" };
      tags.add(version);
      const names = new Set<string>();
      for (const asset of assets) {
        if (!isRecord(asset) || typeof asset.name !== "string" || !PUBLIC_NAME.test(asset.name) ||
            !validCount(asset.download_count) || names.has(asset.name)) return { status: "invalid" };
        if (rows.length >= MAX_ASSETS) return { status: "partial" };
        names.add(asset.name);
        rows.push({
          source: "github", package: repo.split("/")[1]!, version, asset: asset.name,
          count: asset.download_count, window: "cumulative",
        });
      }
    }
    promisedNext = result.next;
    if (!promisedNext && releases.length < 100) return rows.length ? { status: "ok", rows } : { status: "empty" };
  }
  return { status: "partial" };
}

async function registryCounts(deps: DistDeps, source: "npm" | "pypi", name: string, required: boolean): Promise<Collection> {
  const url = source === "npm"
    ? `https://api.npmjs.org/downloads/point/last-day/${encodeURIComponent(name)}`
    : `https://pypistats.org/api/packages/${encodeURIComponent(name)}/recent`;
  const page = await getJson(deps, url, !required);
  if (page.status !== "ok") return page;
  const { body } = page;
  if (!isRecord(body) || (body.package !== undefined && body.package !== name)) return { status: "invalid" };
  const count = source === "npm" ? body.downloads : isRecord(body.data) ? body.data.last_day : null;
  if (!validCount(count)) return { status: "invalid" };
  return { status: "ok", rows: [{ source, package: name, version: null, asset: null, count, window: "last_day" }] };
}

// Separate release artifacts from manifests, signatures, checksums, and support files.
// Download requests can include CI and automatic updates, even on release artifacts.
export function artifactFor(c: DistCount): string {
  if (c.source !== "github") return "package";
  const name = c.asset ?? "";
  if (c.package === "vapor-music") {
    return /^(Vapor-Music-.+\.(dmg|zip|tar\.gz)|vapor-music-.+\.tgz)$/.test(name) ? "music" : "other";
  }
  if (c.package === "vapor-ui") return /^vapor-ui-v.+\.tar\.gz$/.test(name) ? "ui" : "other";
  if (c.package === "vapor-grid" && /^install\.(sh|ps1)$/.test(name)) return "grid_script";
  if (/^vapor-field-v.+\.tar\.gz$/.test(name)) return "field";
  if (/^vapor-v.+\.tar\.gz$/.test(name)) return "cli";
  if (/^Vapor-.+\.(dmg|zip)$/.test(name)) return c.package === "vapor" ? "desktop" : "mac";
  if (/^VaporBrowser-.+\.zip$/.test(name)) return "browser";
  if (/^vapor-browser-.+\.mcpb$/.test(name)) return "browser_mcp";
  if (/^vapor-grid-(aarch64|x86_64)-[a-z-]+(\.exe)?$/.test(name)) return "grid";
  if (/^trail-(aarch64|x86_64)-[a-z-]+(\.exe)?$/.test(name) ||
      /^vapor_trail-.+\.whl$/.test(name) || name === "vapor-trail.pyz") return "trail";
  return "other";
}

export async function stableUuid(key: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key)));
  const b = Array.from(digest.slice(0, 16));
  b[6] = (b[6]! & 0x0f) | 0x50; // name-based (v5 layout)
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = b.map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export async function distEvents(counts: readonly DistCount[], nowMs: number): Promise<SanitizedEvent[]> {
  const day = new Date(Math.floor(nowMs / DAY) * DAY).toISOString();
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
        artifact: artifactFor(c),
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

export interface DistReport {
  readonly ok: boolean;
  readonly sent: number;
  readonly sources: readonly SourceReport[];
  readonly summaryAccepted: boolean;
}

/** Complete sources survive another source's failure. Retrying repeats the same batch IDs. */
export async function runDistStats(env: DistEnv, deps: DistDeps, nowMs: number): Promise<DistReport> {
  if (!telemetryEnabled(env)) return { sent: 0, ok: false, sources: [], summaryAccepted: false };
  const sources: SourceReport[] = [];
  let sent = 0;
  const post = (events: readonly SanitizedEvent[]) => sendToPostHog(deps.fetch, env.POSTHOG_TOKEN!, events);
  // Read and release one repository at a time to bound peak memory on the Worker.
  for (const source of ["github", "npm", "pypi"] as const) {
    for (const path of DIST_SOURCES[source]) {
      const name = path.split("/").at(-1)!;
      const required = source === "github" || name === "vapor-music";
      const result = source === "github"
        ? await githubCounts(deps, path)
        : await registryCounts(deps, source, name, required);
      const rows = result.status === "ok" ? result.rows : [];
      let accepted = 0;
      for (let i = 0; i < rows.length; i += 100) {
        const batch = await distEvents(rows.slice(i, i + 100), nowMs);
        if (await post(batch)) accepted += batch.length;
      }
      sent += accepted;
      sources.push({
        source, package: name, required, collected: rows.length, accepted,
        status: accepted !== rows.length ? "delivery_failed" : result.status,
      });
    }
  }

  const timestamp = new Date(nowMs).toISOString();
  const summaryAccepted = await post(await Promise.all(sources.map(async (report) => ({
    event: "dist_collection",
    distinct_id: `dist:${report.source}:${report.package}`,
    // A recovered source has a distinct report, even on an exact cron replay.
    uuid: await stableUuid(`collection|${timestamp}|${report.source}|${report.package}|${report.status}|${report.collected}|${report.accepted}`),
    timestamp,
    properties: { ...report, $process_person_profile: false, $geoip_disable: true },
  }))));
  const ok = summaryAccepted && sent > 0 &&
    sources.every(s => s.status === "ok" || (!s.required && s.status === "unpublished"));
  return { sent, sources, ok, summaryAccepted };
}
