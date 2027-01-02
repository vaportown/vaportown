// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

/**
 * GET /api/update/check: the newest release of a Vapor product, plus the
 * rollout policy committed in ../data/update-policy.json (changed only by
 * pull request).
 *
 * Releases come from the GitHub Releases API for the product's repository:
 * non-draft releases with a `vX.Y.Z` tag, prereleases only on the beta
 * channel. Each repository's list is cached for 10 minutes in the Cache API
 * and kept for a week as a stale copy, which is served whenever GitHub fails
 * or rate-limits this Worker.
 *
 * The answer carries no cookies or ids. The only record is an anonymous
 * count per (product, version, os, arch, install, channel) in Workers
 * Analytics Engine, and only when that binding exists.
 */

// Policy rule for ../data/update-policy.json: never raise vapor-ios
// minSupported above the version live on the App Store. App Review can hold a
// build for days, and a minimum the store cannot deliver locks iPhone users out.
import policyFile from "../data/update-policy.json" with { type: "json" };

export const UPDATE_USER_AGENT = "vapor.town github.com/vaportown/vaportown";
export const RELEASES_FRESH_MS = 10 * 60 * 1000;
const STALE_KEEP_SEC = 7 * 24 * 3600;
const CACHE_ORIGIN = "https://vapor.town/__cache/update-releases/";
const WITHDRAWALS = "application/vnd.vapor.withdrawals+json";

export const UPDATE_PRODUCTS = ["vapor", "vapor-mac", "vapor-browser", "vapor-ios"] as const;
export type UpdateProduct = (typeof UPDATE_PRODUCTS)[number];
const CHANNELS = ["stable", "beta"] as const;
const OSES = ["macos", "linux", "ios"] as const;
const ARCHES = ["x86_64", "aarch64"] as const;
const INSTALLS = ["script", "brew", "npm", "pip", "dmg", "sparkle", "appstore", "testflight", "source", "unknown"] as const;

export interface ProductPolicy {
  readonly repo: string;
  readonly rolloutPercent: number;
  readonly blocked: readonly string[];
  /** For vapor-ios, never above the version live on the App Store. */
  readonly minSupported: string | null;
  readonly critical: readonly string[];
  readonly pinnedLatest: string | null;
  readonly iosPurchaseLinkEnabled?: boolean;
  readonly channels?: Partial<Record<"stable" | "beta", Partial<Omit<ProductPolicy, "repo" | "channels">>>>;
}

export interface UpdatePolicy {
  readonly schema: 1;
  readonly products: Readonly<Record<string, ProductPolicy>>;
}

export const UPDATE_POLICY = policyFile as UpdatePolicy;

export interface ReleaseInfo {
  readonly version: string;
  readonly tag: string;
  readonly publishedAt: string;
  readonly prerelease: boolean;
  readonly manifestAsset: string | null;
  /** Sparkle appcast published with the release (Mac app and Vapor Browser). */
  readonly appcastAsset?: string | null;
}

export interface UpdateCacheLike {
  match(key: string): Promise<Response | undefined>;
  put(key: string, response: Response): Promise<void>;
}

export interface AnalyticsEngineLike {
  writeDataPoint(point: { blobs?: string[]; doubles?: number[]; indexes?: string[] }): void;
}

export interface UpdateCheckDeps {
  readonly analytics?: AnalyticsEngineLike | undefined;
  readonly cache?: UpdateCacheLike | undefined;
  readonly githubToken?: string | undefined;
  readonly fetch: (input: string, init?: RequestInit) => Promise<Response>;
  readonly now: () => number;
}

// ---------------------------------------------------------------------------
// Versions
// ---------------------------------------------------------------------------

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const TAG_RE = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;

export function parseSemver(value: string): { core: [number, number, number]; pre: string[] } | null {
  const m = SEMVER_RE.exec(value);
  if (!m) return null;
  return {
    core: [Number(m[1]), Number(m[2]), Number(m[3])],
    pre: m[4] ? m[4].split(".") : [],
  };
}

/** Semver precedence: negative when a < b. Unparseable versions sort first. */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return pa ? 1 : pb ? -1 : 0;
  for (let i = 0; i < 3; i++) {
    const d = pa.core[i]! - pb.core[i]!;
    if (d !== 0) return Math.sign(d);
  }
  if (pa.pre.length === 0 || pb.pre.length === 0) return pa.pre.length === pb.pre.length ? 0 : pa.pre.length === 0 ? 1 : -1;
  for (let i = 0; i < Math.max(pa.pre.length, pb.pre.length); i++) {
    const x = pa.pre[i];
    const y = pb.pre[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const nx = /^\d+$/.test(x);
    const ny = /^\d+$/.test(y);
    if (nx && ny) {
      const d = Number(x) - Number(y);
      if (d !== 0) return Math.sign(d);
    } else if (nx !== ny) {
      return nx ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

// ---------------------------------------------------------------------------
// GitHub releases
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeReleases(body: unknown, repoName: string): ReleaseInfo[] {
  if (!Array.isArray(body)) return [];
  const out: ReleaseInfo[] = [];
  for (const raw of body) {
    if (!isRecord(raw) || raw.draft === true) continue;
    const tag = typeof raw.tag_name === "string" ? raw.tag_name : "";
    const m = TAG_RE.exec(tag);
    if (!m || typeof raw.published_at !== "string") continue;
    const assets = Array.isArray(raw.assets) ? raw.assets : [];
    const manifestName = `${repoName}-release.json`;
    const hasManifest = assets.some((asset) => isRecord(asset) && asset.name === manifestName);
    const hasAppcast = assets.some((asset) => isRecord(asset) && asset.name === "appcast.xml");
    out.push({
      version: m[1]!,
      tag,
      publishedAt: raw.published_at,
      prerelease: raw.prerelease === true,
      manifestAsset: hasManifest ? manifestName : null,
      appcastAsset: hasAppcast ? "appcast.xml" : null,
    });
  }
  return out.sort((a, b) => compareSemver(b.version, a.version));
}

interface CachedReleases {
  readonly fetchedAt: number;
  readonly releases: ReleaseInfo[];
}

/** One isolate-wide brake: after GitHub rate-limits us, skip it until its reset time. */
let githubBlockedUntil = 0;
const memory = new Map<string, CachedReleases>();

export function resetUpdateCheckStateForTests(): void {
  githubBlockedUntil = 0;
  memory.clear();
  inFlight.clear();
}

const inFlight = new Map<string, Promise<CachedReleases | null>>();

async function readCache(deps: UpdateCheckDeps, repo: string): Promise<CachedReleases | null> {
  const inMemory = memory.get(repo);
  // A fresh in-memory copy answers alone; a stale one is checked against the
  // Cache API, which another isolate in this location may have refreshed.
  if (inMemory && deps.now() - inMemory.fetchedAt < RELEASES_FRESH_MS) return inMemory;
  if (!deps.cache) return inMemory ?? null;
  try {
    const hit = await deps.cache.match(`${CACHE_ORIGIN}${repo}`);
    if (!hit) return null;
    const data = (await hit.json()) as CachedReleases;
    if (typeof data.fetchedAt !== "number" || !Array.isArray(data.releases)) return inMemory ?? null;
    const newer = inMemory && inMemory.fetchedAt > data.fetchedAt ? inMemory : data;
    memory.set(repo, newer);
    return newer;
  } catch {
    return inMemory ?? null;
  }
}

async function writeCache(deps: UpdateCheckDeps, repo: string, value: CachedReleases): Promise<void> {
  memory.set(repo, value);
  if (!deps.cache) return;
  try {
    await deps.cache.put(
      `${CACHE_ORIGIN}${repo}`,
      new Response(JSON.stringify(value), {
        headers: { "content-type": "application/json", "cache-control": `public, max-age=${STALE_KEEP_SEC}` },
      }),
    );
  } catch {
    // A cache write failure only costs one more GitHub request later.
  }
}

/** Fresh releases, or the stale copy when GitHub fails. Null when neither exists. */
export function loadReleases(deps: UpdateCheckDeps, repo: string): Promise<CachedReleases | null> {
  // Concurrent checks in one isolate share a single lookup.
  const pending = inFlight.get(repo);
  if (pending) return pending;
  const lookup = loadReleasesOnce(deps, repo).finally(() => inFlight.delete(repo));
  inFlight.set(repo, lookup);
  return lookup;
}

async function loadReleasesOnce(deps: UpdateCheckDeps, repo: string): Promise<CachedReleases | null> {
  const now = deps.now();
  const cached = await readCache(deps, repo);
  if (cached && now - cached.fetchedAt < RELEASES_FRESH_MS) return cached;
  if (now < githubBlockedUntil) return cached;

  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "user-agent": UPDATE_USER_AGENT,
    "x-github-api-version": "2022-11-28",
  };
  if (deps.githubToken) headers.authorization = `Bearer ${deps.githubToken}`;
  try {
    const response = await deps.fetch(`https://api.github.com/repos/${repo}/releases?per_page=30`, { headers });
    if (response.status === 403 || response.status === 429) {
      const reset = Number(response.headers.get("x-ratelimit-reset") ?? "0") * 1000;
      const retryAfter = Number(response.headers.get("retry-after") ?? "0") * 1000;
      githubBlockedUntil = Math.max(now + 60_000, reset, now + retryAfter);
      return cached;
    }
    if (!response.ok) return cached;
    const releases = normalizeReleases(await response.json(), repo.split("/")[1] ?? repo);
    const fresh = { fetchedAt: now, releases };
    await writeCache(deps, repo, fresh);
    return fresh;
  } catch {
    return cached;
  }
}

// ---------------------------------------------------------------------------
// Answer
// ---------------------------------------------------------------------------

function pick<T extends readonly string[]>(values: T, raw: string | null, fallback: T[number]): T[number] {
  return raw !== null && (values as readonly string[]).includes(raw) ? (raw as T[number]) : fallback;
}

/** A version for the daily counts: X.Y.Z with at most a short [0-9A-Za-z.] prerelease, else "unknown". */
export function loggableVersion(raw: string): string {
  return /^\d{1,6}\.\d{1,6}\.\d{1,6}(?:-[0-9A-Za-z.]{1,16})?$/.test(raw) ? raw : "unknown";
}

function oneOf(values: readonly string[], raw: string | null): string {
  return raw !== null && values.includes(raw) ? raw : "unknown";
}

export function effectivePolicy(product: UpdateProduct, channel: "stable" | "beta", policy = UPDATE_POLICY): ProductPolicy | null {
  const base = policy.products[product];
  if (!base) return null;
  return { ...base, ...(base.channels?.[channel] ?? {}) };
}

export function selectLatest(releases: readonly ReleaseInfo[], channel: "stable" | "beta", policy: ProductPolicy): ReleaseInfo | null {
  const usable = releases.filter(
    (release) => (channel === "beta" || !release.prerelease) && !policy.blocked.includes(release.version),
  );
  // A pin caps latest at that version: the newest usable release at or below it.
  const pin = policy.pinnedLatest;
  if (pin) return usable.find((release) => compareSemver(release.version, pin) <= 0) ?? null;
  return usable[0] ?? null;
}

function json(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...headers },
  });
}

export function countableRequest(request: Request): boolean {
  return request.method === "GET" && request.headers.get("DNT") !== "1" && request.headers.get("Sec-GPC") !== "1";
}

export async function handleUpdateCheckRequest(request: Request, deps: UpdateCheckDeps): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") {
    return json({ error: "method not allowed" }, 405, { allow: "GET, HEAD", "cache-control": "no-store" });
  }
  const params = new URL(request.url).searchParams;
  const productRaw = params.get("product") ?? "";
  if (!(UPDATE_PRODUCTS as readonly string[]).includes(productRaw)) {
    return json({ error: "unknown product" }, 404, { "cache-control": "public, max-age=300" });
  }
  const product = productRaw as UpdateProduct;
  const channel = pick(CHANNELS, params.get("channel"), "stable");
  const policy = effectivePolicy(product, channel);
  if (!policy) return json({ error: "unknown product" }, 404, { "cache-control": "public, max-age=300" });

  const versionRaw = params.get("version") ?? "";
  if (countableRequest(request)) {
    try {
      deps.analytics?.writeDataPoint({
        indexes: [product],
        blobs: [
          product,
          loggableVersion(versionRaw),
          oneOf(OSES, params.get("os")),
          oneOf(ARCHES, params.get("arch")),
          oneOf(INSTALLS, params.get("install")),
          channel,
        ],
        doubles: [1],
      });
    } catch {
      // Statistics must never change the update response.
    }
  }

  // spec[impl update.policy.reviewed]
  // The installer already has a tag. Serve the reviewed list even if GitHub
  // is unreachable. An updater on a script install uses the same URL.
  if (request.headers.get("accept") === WITHDRAWALS) {
    return new Response(method === "HEAD" ? null : JSON.stringify({ blocked: policy.blocked }), {
      headers: { "content-type": WITHDRAWALS, "cache-control": "no-store", vary: "Accept" },
    });
  }

  // The retired companion and iOS share a repository. Never offer the
  // last companion binary or a cached iOS release as a desktop upgrade.
  const loaded = product === "vapor-mac"
    ? { fetchedAt: deps.now(), releases: [] }
    : await loadReleases(deps, policy.repo);
  if (!loaded) {
    // Clients fall back to GitHub's releases/latest when this endpoint cannot answer.
    return json({ error: "release lookup unavailable" }, 503, { "cache-control": "no-store", "retry-after": "300" });
  }
  const latest = selectLatest(loaded.releases, channel, policy);
  const download = latest ? `https://github.com/${policy.repo}/releases/download/${latest.tag}` : "";
  const body: Record<string, unknown> = {
    product,
    channel,
    latest: latest
      ? {
          version: latest.version,
          publishedAt: latest.publishedAt,
          tag: latest.tag,
          // Null when the release has no signed manifest; vapor-ios updates through the App Store.
          manifestUrl:
            product !== "vapor-ios" && latest.manifestAsset
              ? `${download}/${latest.manifestAsset}`
              : null,
          ...(product === "vapor-browser"
            ? { appcastUrl: latest.appcastAsset ? `${download}/${latest.appcastAsset}` : null }
            : {}),
          notesUrl: `https://github.com/${policy.repo}/releases/tag/${latest.tag}`,
          critical: policy.critical.includes(latest.version),
        }
      : null,
    rolloutPercent: Math.max(0, Math.min(100, Math.round(policy.rolloutPercent))),
    blocked: [...policy.blocked],
    minSupported: policy.minSupported,
    checkedAt: new Date(loaded.fetchedAt).toISOString(),
  };
  if (product === "vapor-mac") {
    body.migrationUrl = "https://vapor.town/docs/mac-app#switch";
  }
  if (product === "vapor-ios") {
    // spec[impl identity.free.no-sales]
    body.iosPurchaseLinkEnabled = false;
  }
  return new Response(method === "HEAD" ? null : JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300", vary: "Accept" },
  });
}
