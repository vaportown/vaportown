// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * The telemetry allowlist: every event the vapor.town proxy (`/t/batch`)
 * forwards, and every property it keeps on each event. Anything not listed
 * here is dropped at the edge, before PostHog sees it.
 *
 * Add a client by adding an entry to TELEMETRY_CLIENTS; add an event by adding
 * it to that client's `events`. /privacy says in words what the clients send.
 * Pure data: no I/O, safe in the browser bundle.
 */

import {
  BROWSER_NAMES,
  DEVICE_TYPES,
  OS_NAMES,
  SITE_HOSTS,
  SITE_SURFACES,
  UTM_KEYS,
  UTM_VALUE_RE,
  normalizeSitePath,
  surfaceForPath,
  telemetryReferrer,
} from "../data/site-attribution";

export {
  BROWSER_NAMES,
  DEVICE_TYPES,
  OS_NAMES,
  SITE_HOSTS,
  SITE_SURFACES,
  UTM_KEYS,
  UTM_VALUE_RE,
  normalizeSitePath,
  surfaceForPath,
  telemetryReferrer,
};

/** How one property value is checked. A value that fails its rule is dropped. */
export type TelemetryPropRule =
  | { readonly kind: "enum"; readonly values: readonly string[] }
  | { readonly kind: "version_or_unknown" }
  /** A commit hash, Apple build number or fixed local placeholder. */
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
  | { readonly kind: "exception_list"; readonly allowSiteFilename?: boolean };

export interface TelemetryEventSpec {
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

const BUILD: TelemetryPropRule = { kind: "build" };
const VERSION: TelemetryPropRule = { kind: "version" };
const BOOL: TelemetryPropRule = { kind: "bool" };
const enumOf = (...values: string[]): TelemetryPropRule => ({ kind: "enum", values });

export const NATIVE_APPS = ["vapor-cli", "vapord", "vapor-mac", "vapor-desktop", "vapor-browser", "vapor-ios"] as const;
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

// spec[impl telemetry.event.enumerated]
// Includes labels from released versions. Never infer a command from argument text.
export const COMMANDS = [
  "help", "version", "tui", "trail", "event", "notification", "presence", "attention", "ask", "land", "monitor",
  "mission", "claude", "codex", "agy", "opencode", "harness", "harness ls", "harness add", "harness import",
  "harness status", "harness hold", "harness unhold", "harness rm", "harness claim-reset", "harness health",
  "harness resets", "harness switch", "harness login", "harness renew", "daemon", "daemon install", "daemon start",
  "daemon restart", "daemon stop", "daemon uninstall", "daemon status", "rex", "dispatch", "sessions",
  "sessions resume", "sessions approve", "sessions input", "search", "doctor", "update", "telemetry", "unknown",
  "agent", "agent setup", "history", "msg", "prs", "approve-hook", "guide", "view", "settings", "field", "field find", "work",
  "completions", "backup", "workflow", "describe", "facts", "health", "host health", "trigger", "report", "routing",
  "pool", "index-media", "login", "logout", "sync", "cloud", "cloud status", "cloud link", "cloud unlink",
  "plugin", "plugin ls", "plugin install", "plugin inspect", "plugin registry", "plugin reload", "plugin eject",
  "plugin new", "plugin test", "plugin bundle",
  // Vapor Browser.
  "serve", "service", "mcp", "mcp-config", "skill", "setup-agents", "check-updates", "profiles", "tabs", "handoff",
  "open", "navigate", "snapshot", "click", "type", "press", "wait", "back", "reload", "logs", "eval", "screenshot",
  "teach", "capabilities", "run", "close", "show", "other",
] as const;

export const FEATURES = [
  "mission_completed", "trail_launch", "opencode_launch",
  "service_ready", "session_end", "rotation", "home_launch", "home_resume", "home_answer", "home_search",
  "home_mission", "home_settings", "home_usage", "home_view", "home_reconnect", "home_open", "home_stop",
  "home_switch", "home_work", "home_field", "home_login",
  "mac_launch", "mac_setup_shown", "mac_rex_install_started", "mac_rex_installed", "mac_rex_ready", "mac_rex_failed",
  "mac_setup_skipped", "mac_service_ready", "mac_rex_opened", "mac_rex_open_failed", "mac_terminal_started",
  "mac_terminal_failed", "mac_update_available", "mac_update_downloaded", "mac_update_installing", "mac_update_failed",
  "handoff_started", "handoff_done", "handoff_cancelled", "login_handoff", "screenshot", "snapshot", "teach_workflow",
  "run_workflow", "history_search", "mcp_bridge", "desktop_browser", "dispatch", "dictation", "open_in_rex",
  "main_window", "browser_open", "daemon_update", "ios_pair_started", "ios_pair_ready", "ios_pair_failed",
  "ios_recovered", "ios_reply_sent", "ios_reply_failed", "ios_reply_unknown",
] as const;

const UPDATE_METHODS = ["auto", "manual", "rollback"] as const;
const UPDATE_VERSIONS = {
  from_version: { kind: "version_or_unknown" }, to_version: { kind: "version_or_unknown" },
} as const;

export const UPDATE_RESULTS: Readonly<Record<string, readonly string[]>> = {
  attempt: ["started"], install: ["failed", "canceled"], restart: ["ready", "superseded", "expired"],
};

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
  },
  events: {
    install_first_run: { props: {} },
    app_daily_active: { props: {} },
    command_run: {
      props: {
        command: enumOf(...COMMANDS),
        origin: enumOf("interactive", "agent", "automation"),
        exit_class: enumOf("ok", "user_error", "error", "panic"),
        duration_bucket: enumOf("<1s", "1-10s", "10-60s", ">60s"),
      },
    },
    feature_used: {
      props: {
        feature: enumOf(...FEATURES),
        result: enumOf("ok", "error", "user_error", "canceled", "timeout", "started", "ready", "blocked"),
        harness: HARNESS,
      },
    },
    update_checked: {
      props: { result: enumOf("current", "available", "blocked", "error") },
    },
    update_applied: {
      props: { ...UPDATE_VERSIONS, method: enumOf(...UPDATE_METHODS, ...INSTALL_METHODS) },
    },
    update_lifecycle: {
      props: {
        ...UPDATE_VERSIONS,
        method: enumOf(...UPDATE_METHODS),
        stage: enumOf(...Object.keys(UPDATE_RESULTS)),
        result: enumOf(...Object.values(UPDATE_RESULTS).flat()),
      },
    },
    session_started: { props: { harness: HARNESS } },
    rotation_performed: { props: { harness: HARNESS } },
    account_signed_in: { props: {} },
    account_signed_out: { props: {} },
    $identify: {
      props: { $anon_distinct_id: { kind: "anon_id" } },
    },
    $exception: {
      props: {
        $exception_list: { kind: "exception_list" },
        $exception_fingerprint: { kind: "hash" },
        crash_app_version: VERSION,
        handled: BOOL,
      },
    },
  },
};

const WEB_URL: TelemetryPropRule = { kind: "site_url" };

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
    surface: enumOf(...SITE_SURFACES),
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
    $pageview: { props: {} },
    $identify: {
      props: { $anon_distinct_id: { kind: "anon_id" } },
    },
    $exception: {
      props: {
        $exception_list: { kind: "exception_list", allowSiteFilename: true },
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
      props: {
        source: { kind: "text", max: 128 },
        chunk_name: { kind: "text", max: 128 },
        asset_url: WEB_URL,
        message: { kind: "text", max: 1024 },
      },
    },
    chunk_load_recovery_reload: {
      props: { reason: { kind: "text", max: 128 }, asset_url: WEB_URL },
    },
    page_load_vitals: {
      props: {
        ttfb_ms: MS,
        dom_content_loaded_ms: MS,
        load_ms: MS,
        fcp_ms: MS,
        lcp_ms: MS,
        cls: { kind: "number", min: 0, max: 100 },
        transfer_kb: { kind: "int", min: 0, max: 1_000_000 },
        nav_type: enumOf("navigate", "reload", "back_forward", "prerender"),
      },
    },
  },
};

export const TELEMETRY_CLIENTS: readonly TelemetryClient[] = [NATIVE_CLIENT, WEB_CLIENT];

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
