// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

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

import { BENCHMARK_ACTIONS, CALCULATOR_MODELS, COMPARISON_MODELS, PLACEMENTS, SNAPSHOT } from "./aicharts";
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
} from "./site-attribution";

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
  | { readonly kind: "exception_list"; readonly allowSiteFilename?: boolean };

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
      summary: "Can link earlier events from this installation to your user ID after you sign in.",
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
    $feature_flag_called: {
      summary: "Accepted for SDK compatibility. Vapor serves no remote feature flags.",
      props: { $feature_flag: NAME, $feature_flag_response: BOOL },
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
    $pageview: { summary: "The page URL omits the query string. Campaign tags can appear in separate fields.", props: {} },
    $identify: {
      summary: "Links a browser tab to your vapor.town account ID when you sign in.",
      props: { $anon_distinct_id: { kind: "anon_id" } },
    },
    $exception: {
      summary: "A script error on the site: type, scrubbed message, and structured stack frames.",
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
    page_load_vitals: {
      summary: "Page load timings from the browser's Navigation Timing, Paint Timing, LCP, and CLS APIs.",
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
    aicharts_action: {
      summary: "A link from aicharts opened matching models, a reader changed a workload, or a launch command copied successfully. Each event uses a fresh anonymous ID and omits entered values and copied text.",
      props: {
        action: enumOf(...BENCHMARK_ACTIONS),
        placement: enumOf(...PLACEMENTS),
        model: enumOf(...new Set([...CALCULATOR_MODELS, ...COMPARISON_MODELS])),
        other_model: enumOf(...COMPARISON_MODELS),
        layout: enumOf("narrow", "wide"),
        snapshot: enumOf(SNAPSHOT),
      },
    },
    install_command_copied: {
      summary: "Some Copy buttons report the command’s target and language after a successful copy. They omit the copied text.",
      props: {
        install_target: NAME,
        lang: NAME,
      },
    },
    download_cta_clicked: {
      summary: "A download or install call-to-action link was clicked: its placement and destination target.",
      props: {
        cta_location: NAME,
        cta_target: NAME,
      },
    },
    checkout_flow: {
      summary: "A billing checkout or portal step started, failed, was canceled, or had trial eligibility declined.",
      props: {
        action: enumOf("started", "failed", "canceled", "trial_declined", "portal_failed"),
        plan: enumOf("monthly", "annual", "unknown"),
        reason: NAME,
      },
    },
    auth_flow_failed: {
      summary: "A browser sign-in or passkey step failed: its method and a fixed failure category.",
      props: {
        method: enumOf("magic_link", "verify", "passkey_signin", "passkey_register", "review_code"),
        reason: NAME,
      },
    },
    device_pairing_failed: {
      summary: "Approving a device pairing code failed: a fixed failure category only.",
      props: {
        reason: NAME,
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
  { event: "device_paired", summary: "A device was paired. Vapor records the kind as mac, ios, cli, linux, host, or other." },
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
  if (event === "aicharts_action") {
    return new Set(["app", "site_id", "$lib", "$process_person_profile", ...Object.keys(spec.props)]);
  }
  return new Set([...Object.keys(client.common), ...Object.keys(spec.props)]);
}
