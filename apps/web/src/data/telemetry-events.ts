/**
 * The telemetry allowlist: every event the vapor.town proxy (`/t/batch`)
 * forwards, and every property it keeps on each event. Anything not listed
 * here is dropped at the edge, before PostHog sees it.
 *
 * This table is also the source for the event list on /privacy and in the
 * telemetry docs, so the published list and the enforced list cannot drift.
 * Add a client by adding an entry to TELEMETRY_CLIENTS; add an event by adding
 * it to that client's `events`. Pure data: no I/O, safe in the browser bundle.
 */

/** How one property value is checked. A value that fails its rule is dropped. */
export type TelemetryPropRule =
  | { readonly kind: "enum"; readonly values: readonly string[] }
  /** A short lowercase name such as a subcommand or feature: [a-z0-9_-]{1,32}. Never free text. */
  | { readonly kind: "name" }
  /** A build identifier: [0-9A-Za-z.+-]{1,40}. */
  | { readonly kind: "build" }
  /** A version such as 0.8.0 or 0.8.0-beta.1. */
  | { readonly kind: "version" }
  /** A major.minor OS version. */
  | { readonly kind: "os_version" }
  | { readonly kind: "bool" }
  | { readonly kind: "int"; readonly min: number; readonly max: number }
  | { readonly kind: "number"; readonly min: number; readonly max: number }
  /** An anonymous id: an install id (UUID) or a site tab id (anon_<hex>). */
  | { readonly kind: "anon_id" }
  /** sha256 hex, for grouping keys hashed with the install salt. */
  | { readonly kind: "hash" }
  /** Error text: secrets, emails, and home paths are scrubbed, then capped. */
  | { readonly kind: "text"; readonly max: number }
  /** A vapor.town URL or path: kept as origin and path only, never a query or fragment. */
  | { readonly kind: "site_url" }
  /** The page that linked to the site, reduced by `telemetryReferrer`. */
  | { readonly kind: "referrer" }
  /** A referring host name such as news.ycombinator.com, or `$direct`. */
  | { readonly kind: "host" }
  /** A UUID. */
  | { readonly kind: "uuid" }
  /** A short dotted version such as 17 or 10.15.7. */
  | { readonly kind: "short_version" }
  /** A campaign tag: [A-Za-z0-9._ +-]{1,64}. */
  | { readonly kind: "utm" }
  /** Structured `$exception_list`: types, scrubbed messages, and module/function frames only. */
  | { readonly kind: "exception_list" };

export interface TelemetryEventSpec {
  /** What the event means, in one sentence, for /privacy and the docs. */
  readonly summary: string;
  readonly props: Readonly<Record<string, TelemetryPropRule>>;
}

export interface TelemetryClient {
  readonly id: string;
  readonly label: string;
  /** Values of the `app` property that identify this client. */
  readonly apps: readonly string[];
  /** Properties allowed on every event from this client. */
  readonly common: Readonly<Record<string, TelemetryPropRule>>;
  readonly events: Readonly<Record<string, TelemetryEventSpec>>;
}

const NAME: TelemetryPropRule = { kind: "name" };
const BUILD: TelemetryPropRule = { kind: "build" };
const VERSION: TelemetryPropRule = { kind: "version" };
const BOOL: TelemetryPropRule = { kind: "bool" };
const enumOf = (...values: string[]): TelemetryPropRule => ({ kind: "enum", values });

export const NATIVE_APPS = ["vapor-cli", "vapord", "vapor-mac", "vapor-browser", "vapor-ios"] as const;
export const INSTALL_METHODS = [
  "script",
  "brew",
  "npm",
  "pip",
  "dmg",
  "sparkle",
  "appstore",
  "testflight",
  "source",
  "unknown",
] as const;
const HARNESS = enumOf("claude", "codex", "agy");

/** C2: the CLI, daemon, Mac app, Vapor Browser, and iOS app. */
const NATIVE_CLIENT: TelemetryClient = {
  id: "native",
  label: "Vapor CLI, daemon, and apps",
  apps: NATIVE_APPS,
  common: {
    app: enumOf(...NATIVE_APPS),
    app_version: VERSION,
    build: BUILD,
    channel: enumOf("stable", "beta", "dev"),
    os: enumOf("macos", "linux", "ios"),
    os_version: { kind: "os_version" },
    arch: enumOf("x86_64", "aarch64", "arm64"),
    install_method: enumOf(...INSTALL_METHODS),
    schema_v: { kind: "int", min: 1, max: 1 },
    $process_person_profile: BOOL,
    // Accepted for a client built on a PostHog SDK; they name the SDK, not the user. No current client sends them.
    $lib: NAME,
    $lib_version: VERSION,
  },
  events: {
    install_first_run: { summary: "The first run of a new installation, after the notice is shown.", props: {} },
    app_daily_active: { summary: "At most once per UTC day per app per installation.", props: {} },
    command_run: {
      summary: "A CLI subcommand finished: its name, how it ended, and a coarse duration.",
      props: {
        command: NAME,
        exit_class: enumOf("ok", "user_error", "error", "panic"),
        duration_bucket: enumOf("<1s", "1-10s", "10-60s", ">60s"),
      },
    },
    feature_used: { summary: "A named feature was used.", props: { feature: NAME } },
    update_checked: {
      summary: "An update check finished.",
      props: { result: enumOf("current", "available", "blocked", "error") },
    },
    update_applied: {
      summary: "An update was installed.",
      props: { from_version: VERSION, to_version: VERSION, method: NAME },
    },
    session_started: { summary: "Vapor started a session with a harness.", props: { harness: HARNESS } },
    rotation_performed: { summary: "Vapor moved a session to another harness at a limit.", props: { harness: HARNESS } },
    account_signed_in: { summary: "This installation signed in to a vapor.town account.", props: {} },
    account_signed_out: { summary: "This installation signed out of its vapor.town account.", props: {} },
    $identify: {
      summary: "Links this installation's install id to your vapor.town account id once, at sign-in.",
      props: { $anon_distinct_id: { kind: "anon_id" } },
    },
    $exception: {
      summary: "A crash: its type, a message only when it is a constant in Vapor's source, and stack frames without paths on your machine.",
      props: {
        $exception_list: { kind: "exception_list" },
        $exception_fingerprint: { kind: "hash" },
        crash_app_version: VERSION,
        handled: BOOL,
      },
    },
    // posthog-ios emits this whenever a flag is read; Vapor serves no remote flags, so it carries no user data.
    $feature_flag_called: {
      summary: "Sent by the iOS analytics library when it reads a feature flag; Vapor serves none.",
      props: { $feature_flag: NAME, $feature_flag_response: BOOL },
    },
  },
};

const WEB_URL: TelemetryPropRule = { kind: "site_url" };

/** posthog-js browser names the site sends (apps/web/src/lib/attribution.ts). */
export const BROWSER_NAMES = [
  "Bot", "Microsoft Edge", "Opera", "Samsung Internet", "Chrome iOS", "Firefox iOS", "Firefox", "Chrome", "Safari", "Mobile Safari", "Unknown",
] as const;
export const OS_NAMES = ["iOS", "Android", "Windows", "Chrome OS", "Mac OS X", "Linux", "Unknown"] as const;
export const DEVICE_TYPES = ["Desktop", "Mobile", "Tablet"] as const;
/** The campaign tags the site keeps from a landing page. */
export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign"] as const;
export const UTM_VALUE_RE = /^[A-Za-z0-9._ +-]{1,64}$/;
const MS: TelemetryPropRule = { kind: "int", min: 0, max: 600_000 };

/** The vapor.town site itself (apps/web/src/lib/analytics.ts). */
const WEB_CLIENT: TelemetryClient = {
  id: "web",
  label: "vapor.town website",
  apps: ["vaportown-web"],
  common: {
    app: enumOf("vaportown-web"),
    $current_url: WEB_URL,
    $pathname: WEB_URL,
    $host: enumOf("vapor.town", "vaportown.co"),
    $lib: enumOf("vaportown-web"),
    $process_person_profile: BOOL,
    site_id: enumOf("vaportown"),
    commit_sha: BUILD,
    viewport_w: { kind: "int", min: 0, max: 10_000 },
    viewport_h: { kind: "int", min: 0, max: 10_000 },
    online: BOOL,
    // Visit attribution (apps/web/src/lib/attribution.ts): the referring page as
    // origin and path only, the landing page's utm_* tags, and the browser.
    $session_id: { kind: "uuid" },
    $referrer: { kind: "referrer" },
    $referring_domain: { kind: "host" },
    utm_source: { kind: "utm" },
    utm_medium: { kind: "utm" },
    utm_campaign: { kind: "utm" },
    $browser: enumOf(...BROWSER_NAMES),
    $browser_version: { kind: "number", min: 0, max: 100_000 },
    $os: enumOf(...OS_NAMES),
    $os_version: { kind: "short_version" },
    $device_type: enumOf(...DEVICE_TYPES),
  },
  events: {
    $pageview: { summary: "A page was opened: its path, never its query string.", props: {} },
    $identify: {
      summary: "Links a browser tab to your vapor.town account id once, when you are signed in.",
      props: { $anon_distinct_id: { kind: "anon_id" } },
    },
    $exception: {
      summary: "A script error on the site: type, scrubbed message, and stack.",
      props: {
        $exception_type: { kind: "text", max: 128 },
        $exception_message: { kind: "text", max: 1024 },
        $exception_stack_trace_raw: { kind: "text", max: 2400 },
        $exception_handled: BOOL,
        $exception_source: { kind: "text", max: 128 },
        is_chunk_error: BOOL,
        asset_url: WEB_URL,
        chunk_name: { kind: "text", max: 128 },
        resource_tag: enumOf("script", "link"),
        filename: WEB_URL,
        lineno: { kind: "int", min: 0, max: 10_000_000 },
        colno: { kind: "int", min: 0, max: 10_000_000 },
        component_stack: { kind: "text", max: 800 },
      },
    },
    chunk_load_error: {
      summary: "A script chunk failed to load after a deployment.",
      props: {
        source: { kind: "text", max: 128 },
        chunk_name: { kind: "text", max: 128 },
        asset_url: WEB_URL,
        message: { kind: "text", max: 1024 },
      },
    },
    chunk_load_recovery_reload: {
      summary: "The page reloaded once to recover from a stale chunk.",
      props: { reason: { kind: "text", max: 128 }, asset_url: WEB_URL },
    },
    landing_stage_loaded: {
      summary: "The home page's 3D scene finished loading: renderer, load time, local hour, and whether live weather matched.",
      props: {
        stage_type: NAME,
        load_ms: MS,
        webgl_renderer: { kind: "text", max: 120 },
        weather_matched: BOOL,
        cloud_formation: NAME,
        hour_local: { kind: "number", min: 0, max: 24 },
      },
    },
    landing_stage_error: {
      summary: "The home page's 3D scene could not start.",
      props: { stage_type: NAME, reason: NAME },
    },
    webgl_context_lost: { summary: "The browser dropped the 3D scene's graphics context.", props: { stage_type: NAME } },
    page_load_vitals: {
      summary: "Page load timings from the browser's Navigation Timing API.",
      props: {
        ttfb_ms: MS,
        dom_content_loaded_ms: MS,
        load_ms: MS,
        fcp_ms: MS,
        transfer_kb: { kind: "int", min: 0, max: 1_000_000 },
        nav_type: enumOf("navigate", "reload", "back_forward", "prerender"),
      },
    },
  },
};

export const TELEMETRY_CLIENTS: readonly TelemetryClient[] = [NATIVE_CLIENT, WEB_CLIENT];

/** Events vapor.town records itself, about your account, keyed by the Vapor user id. */
export const SERVER_TELEMETRY_EVENTS: readonly { readonly event: string; readonly summary: string }[] = [
  { event: "account_created", summary: "A Vapor account was created." },
  { event: "auth_signed_in", summary: "A sign-in completed, and whether it used a magic link, a passkey, or an app review code." },
  { event: "trial_started", summary: "A Vapor Pro trial started." },
  { event: "subscription_activated", summary: "A Vapor Pro subscription started, monthly or yearly." },
  { event: "subscription_past_due", summary: "A Vapor Pro payment failed." },
  { event: "subscription_canceled", summary: "A Vapor Pro subscription ended." },
  { event: "account_deleted", summary: "A Vapor account was deleted." },
  { event: "device_paired", summary: "A device was paired, and its kind (Mac, Linux host, or iPhone)." },
];

/** Properties the proxy adds itself. */
export const PROXY_ADDED_PROPS = ["$geoip_disable"] as const;

export function telemetryClientForApp(app: unknown): TelemetryClient | undefined {
  if (typeof app !== "string") return undefined;
  return TELEMETRY_CLIENTS.find((client) => client.apps.includes(app));
}

/** The complete set of property names an event may keep for a client. */
export function allowedProps(client: TelemetryClient, event: string): ReadonlySet<string> | undefined {
  if (!Object.hasOwn(client.events, event)) return undefined;
  const spec = client.events[event]!;
  return new Set([...Object.keys(client.common), ...Object.keys(spec.props)]);
}

const STATIC_SITE_PATHS = new Set([
  "/", "/account", "/app", "/auth", "/auth/verify", "/blog", "/browser", "/buildlog", "/changelog", "/compare",
  "/device", "/directory", "/dispatch", "/docs", "/download", "/forum", "/harness", "/lab", "/lab/icons",
  "/lab/nanite", "/lab/ripple", "/lab/town", "/models", "/pricing", "/privacy", "/ra", "/ra/docs", "/router",
  "/studio", "/templates", "/tools", "/town", "/updates", "/vapor-browser", "/vision",
  "/music", "/music/docs", "/music/transfer", "/music/legacy",
]);
/** Routes whose last segment is a page the site publishes (a slug), never user content. */
const SLUG_PREFIXES = ["/blog/", "/compare/", "/docs/", "/forum/", "/models/", "/ra/docs/", "/templates/", "/tools/"];
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,119}$/;

/**
 * Reduces a site path to a route the site publishes. A music score (the path
 * is the score itself) becomes `/music/score`; anything else unknown becomes
 * `/other`. Used by the site before sending and by the proxy again.
 */
export function normalizeSitePath(pathname: string): string {
  const path = (pathname.split(/[?#]/)[0] ?? "/").replace(/\/+$/, "") || "/";
  if (STATIC_SITE_PATHS.has(path)) return path;
  if (path.startsWith("/music/")) return "/music/score";
  for (const prefix of SLUG_PREFIXES) {
    if (path.startsWith(prefix) && SLUG_RE.test(path.slice(prefix.length))) return path;
  }
  return "/other";
}

/** The site's own hosts (vapor.town and its mirror). */
export const SITE_HOSTS: ReadonlySet<string> = new Set(["vapor.town", "www.vapor.town", "vaportown.co", "www.vaportown.co"]);

/** Referring sites whose page path is public and worth keeping (a story, a thread, a post). */
const REFERRER_PATH_HOSTS: ReadonlySet<string> = new Set([
  "news.ycombinator.com", "reddit.com", "www.reddit.com", "old.reddit.com", "x.com", "twitter.com",
]);

/**
 * The referrer the site reports: `$direct` when there is none; a vapor.town
 * page as origin and published route; one of a few public link sites as
 * origin and path; any other site as its origin only. Never a query,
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
  if (REFERRER_PATH_HOSTS.has(host) && /^[A-Za-z0-9/._~-]{0,200}$/.test(url.pathname)) {
    return `${url.origin}${url.pathname.replace(/\/+$/, "") || "/"}`;
  }
  return url.origin;
}
