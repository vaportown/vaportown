/**
 * The site-analytics rules both the browser and the proxy apply: the browser,
 * OS and device names the site sends, the campaign tags it keeps, the routes
 * it publishes, and how a referrer is reduced. Kept apart from
 * ./telemetry-events, the proxy's full allowlist, so the client bundle carries
 * only these.
 */

/** posthog-js browser names the site sends (apps/web/src/lib/attribution.ts). */
export const BROWSER_NAMES = [
  "Bot", "Microsoft Edge", "Opera", "Samsung Internet", "Chrome iOS", "Firefox iOS", "Firefox", "Chrome", "Safari", "Mobile Safari", "Unknown",
] as const;
export const OS_NAMES = ["iOS", "Android", "Windows", "Chrome OS", "Mac OS X", "Linux", "Unknown"] as const;
export const DEVICE_TYPES = ["Desktop", "Mobile", "Tablet"] as const;
/** Low-cardinality product surface labels attached to website telemetry events. */
export const SITE_SURFACES = [
  "marketing",
  "docs",
  "blog",
  "news",
  "tools",
  "forum",
  "lab",
  "member",
  "music",
  "error_page",
  "other",
] as const;
export type SiteSurface = (typeof SITE_SURFACES)[number];
/** The campaign tags the site keeps from a landing page. */
export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign"] as const;
export const UTM_VALUE_RE = /^[A-Za-z0-9._ +-]{1,64}$/;

// Published interactive Music pages (parity with MUSIC_STUDIO_SLUGS enforced by tests).
const MUSIC_STUDIO_PATHS = [
  "piano-roll", "midi-editor", "synth", "chord-generator", "circle-of-fifths",
  "tap-tempo", "808-drum-machine", "minor-pentatonic-scale", "a-minor-pentatonic-scale",
  "e-minor-pentatonic-scale", "major-pentatonic-scale", "dorian-scale", "piano-scales",
  "common-chord-progressions", "piano-chords", "sad-chord-progressions",
  "jazz-chord-progressions", "royal-road-chord-progression",
].map((slug) => `/music/${slug}`);

const MEMBER_PATH = "/account";
const STATIC_SITE_PATHS = new Set([
  "/", "/404", MEMBER_PATH, "/app", "/auth", "/auth/verify", "/blog", "/browser", "/changelog", "/compare",
  "/cumulus", "/vapor-spec", "/developers", "/device", "/directory", "/dispatch", "/docs", "/download", "/forum", "/harness", "/lab", "/lab/icons",
  "/lab/sessions", "/models", "/news", "/pricing", "/privacy", "/vlint", "/vlint/docs", "/router",
  "/templates", "/tools", "/updates", "/vapor-browser", "/vocab", "/workflows",
  "/music", "/music/docs", "/music/play", "/music/transfer", "/music/legacy",
  ...MUSIC_STUDIO_PATHS,
]);
// Match the route shape. A slug can pass even when its page is missing.
const SLUG_PREFIXES = [
  "/blog/", "/browser/", "/compare/", "/docs/", "/forum/", "/models/", "/news/", "/vlint/docs/", "/templates/", "/tools/",
  "/vocab/", "/vocab/compare/", "/vocab/defects/", "/workflows/",
];
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/;

/**
 * Keep static paths and recognized slug shapes. Group other Music paths
 * under `/music/score` and other unknown paths under `/other`.
 */
export function normalizeSitePath(pathname: string): string {
  const bare = (pathname.split(/[?#]/)[0] ?? "/").replace(/\/+$/, "") || "/";
  const path = /^\/music(?:\/|$)/i.test(bare) ? bare.toLowerCase() : bare;
  if (STATIC_SITE_PATHS.has(path)) return path;
  if (path.startsWith("/music/")) return "/music/score";
  for (const prefix of SLUG_PREFIXES) {
    if (path.startsWith(prefix) && SLUG_RE.test(path.slice(prefix.length))) return path;
  }
  return "/other";
}

/** Classify a website path into one low-cardinality surface bucket. */
export function surfaceForPath(pathname: string): SiteSurface {
  const path = normalizeSitePath(pathname);
  if (path === "/404") return "error_page";
  if (path === "/other") return "other";
  if (path === "/music" || path.startsWith("/music/")) return "music";
  if (path === "/blog" || path.startsWith("/blog/")) return "blog";
  if (path === "/news" || path.startsWith("/news/")) return "news";
  if (path === "/forum" || path.startsWith("/forum/")) return "forum";
  if (path === "/lab" || path.startsWith("/lab/")) return "lab";
  if (path === MEMBER_PATH || path === "/auth" || path.startsWith("/auth/") || path === "/device") return "member";
  if (
    path === "/docs" || path.startsWith("/docs/") ||
    path === "/vlint/docs" || path.startsWith("/vlint/docs/") ||
    path === "/workflows" || path.startsWith("/workflows/") ||
    path === "/templates" || path.startsWith("/templates/") ||
    path === "/vocab" || path.startsWith("/vocab/")
  ) return "docs";
  if (
    path === "/tools" || path.startsWith("/tools/") ||
    path === "/compare" || path.startsWith("/compare/") ||
    path === "/models" || path.startsWith("/models/")
  ) return "tools";
  return "marketing";
}

// A score URL can contain parentheses, apostrophes, and a mix query.
// Reduce the whole link before a text scrubber splits it at punctuation.
export function maskMusicPaths(text: string): string {
  return text.replace(/\/music[/?#][^\s"<>]*/gi, normalizeSitePath);
}

/** The site's own hosts (vapor.town and its mirror). */
export const SITE_HOSTS: ReadonlySet<string> = new Set(["vapor.town", "www.vapor.town", "vaportown.co", "www.vaportown.co"]);

/**
 * The referrer the site reports: `$direct` when there is none; a vapor.town
 * page as origin and published route; any other site as its origin only (a
 * path can name a person, a message, or a private document). Never a query,
 * fragment, or login. Used by the site before sending and by the proxy again.
 */
export function telemetryReferrer(value: string): string | undefined {
  if (value === "" || value === "$direct") return "$direct";
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
  const host = url.hostname.toLowerCase();
  if (SITE_HOSTS.has(host)) return `${url.origin}${normalizeSitePath(url.pathname)}`;
  return url.origin;
}
