// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { applyWorkflowFilters, workflowCatalogMarkdown } from "./data/workflow-catalog";
import { FACETS, SYSTEM_PATHS, WORKFLOWS, workflowPath, systemsLlmsSection } from "./data/system-nav";
import {
  PASSKEY_ROUTES,
  allowPasskeyRequest,
  allowReviewCodeRequest,
  checkSameOriginJson,
  isLoopbackOrigin,
  requiresSameOriginJson,
  type RateLimitBinding,
} from "./server/request-guards";
import {
  createCloudflareEmailAdapter,
  enterpriseCalls,
  iphoneBeta,
  createD1AuthStore,
  createSystemClock,
  createWebCryptoAdapter,
  createWebAuthnCryptoAdapter,
  createWebRng,
  type R2BucketLike,
} from "@vaportown/adapters";
import { IPHONE_BETA_API, isMagicLinkIntent, parseIPhoneBetaAction, parseEnterpriseAction, type EnterpriseAction } from "@vaportown/contracts";
import { enterpriseReady, type EnterpriseEnv } from "./server/enterprise";
import type {
  AuthErrorCode,
  AuthStorePort,
  RuntimeConfig,
  ClockPort,
  RngPort,
  UserRecord,
} from "@vaportown/contracts";
import {
  createAuthService,
  enterpriseStatus,
  renderLlmsTxt,
  vocabLlmsSection,
  renderSitemapXml,
} from "@vaportown/domain";
import {
  BLOG_NAV_ITEMS,
  blogLlmsSection,
  blogSitemapPaths,
  suiteLlmsSection,
} from "./data/blog/manifest";
import {
  COMPARE_NAV_ITEMS,
  compareLlmsSection,
  compareSitemapPaths,
} from "./data/compare-nav";
import { BROWSER_SITE_SLUGS, browserSitesSitemapPaths } from "./data/browser-site-slugs";
import { DOC_NAV_ITEMS, SITE_META } from "./data/doc-nav";
import { MAC_DMG_URL } from "./data/product";
import {
  VLINT_NAV_ITEMS,
  getVlintNavItemBySlug,
  vlintLlmsSection,
  vlintSitemapPaths,
  renderVlintStandaloneLlmsTxt,
} from "./data/vlint-nav";
import {
  FORUM_NAV_ITEMS,
  forumLlmsSection,
  forumSitemapPaths,
} from "./data/forum-nav";
import {
  MODEL_DOWNLOADS,
  MODEL_LINKS,
  modelLastModified,
  modelsLlmsSection,
  modelsSitemapPaths,
} from "./data/model-nav";
import {
  TEMPLATE_NAV_ITEMS,
  templatesLlmsSection,
  templatesSitemapPaths,
} from "./data/template-nav";
import {
  TOOL_NAV_ITEMS,
  toolsLlmsSection,
  toolsSitemapPaths,
} from "./data/tool-nav";
import {
  getMusicStudioRoute,
  isIndexedMusicRoute,
  musicDocument,
  musicLlmsSection,
  musicSitemapPaths,
} from "./music-route";
import {
  createD1BillingStore,
  createInMemoryBillingStore,
  graceEndsAtMs,
  isDeviceTokenLive,
  isEntitled,
  isTrialEligible,
  shouldRefreshLastSeen,
  toPublicDeviceView,
  type BillingDeviceStore,
  type DeviceRecord,
} from "./server/billing-store";
import {
  captureServerEvent,
  deletePostHogPerson,
  telemetryDeviceKind,
} from "./server/posthog-capture";
import { createInMemoryAuthStore } from "./server/memory-auth-store";
import {
  createStripePortalSession,
  getStripeEventAccountId,
  BILLING_STATUS_PRICE_TIMEOUT_MS,
  listBillingPlans,
  cachedEmailTrialHistory,
  verifyStripeWebhookSignature,
  type StripeWebhookEvent,
} from "./server/stripe";
import {
  UserPoolDO,
  agentHostId,
  type DurableObjectNamespaceLike,
} from "./server/user-pool-do";
import {
  isAppReviewEmail,
  normalizeReviewEmail,
  resolveAppReviewConfig,
  verifyAppReviewCode,
} from "./server/app-review";
import { handleAgentsBadgeRequest } from "./server/agents-badge";
import { handleNativeSpaces, spacesUnavailable } from "./server/spaces";
import { handleTrailBadgeRequest } from "./server/trail-badge";
import { serveByteRangeAsset } from "./server/byte-range";
import { scrubText } from "./server/telemetry-proxy";
import { normalizeSitePath } from "./data/site-attribution";
import {
  routeTelemetryAndUpdates,
  runScheduled,
  type TelemetryRoutesEnv,
  type WaitUntilContext,
} from "./server/telemetry-routes";

export { UserPoolDO };

export interface AssetsBinding {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv extends TelemetryRoutesEnv, EnterpriseEnv {
  /** Optional Workers rate limiting binding for the passkey routes (per client IP). */
  readonly PASSKEY_RATE_LIMITER?: RateLimitBinding;
  readonly SPACES_RATE_LIMITER?: RateLimitBinding;
  readonly ASSETS?: AssetsBinding;
  readonly USER_BLOBS?: R2BucketLike;
  readonly USER_POOL_DO?: DurableObjectNamespaceLike;
  readonly RELAY_BUILD?: string;
  readonly CF_ACCOUNT_ID?: string;
  readonly CF_D1_API_TOKEN?: string;
  readonly APP_ORIGIN?: string;
  readonly AUTH_MODE?: string;
  readonly COMMIT_SHA?: string;
  readonly POSTHOG_TOKEN?: string;
  readonly STRIPE_SECRET_KEY?: string;
  readonly STRIPE_WEBHOOK_SECRET?: string;
  readonly STRIPE_PRICE_ID?: string;
  /** Optional annual Vapor Pro price. The annual plan is hidden when unset. */
  readonly STRIPE_PRICE_ID_ANNUAL?: string;
  readonly STRIPE_PORTAL_CONFIG_ID?: string;
  /** "false" turns off server-side product events. */
  readonly TELEMETRY_ENABLED?: string;
  /** Optional: lets account deletion also delete the PostHog person. */
  readonly POSTHOG_PERSONAL_API_KEY?: string;
  readonly POSTHOG_PROJECT_ID?: string;
  readonly APNS_KEY_P8?: string;
  readonly APNS_KEY_ID?: string;
  readonly APNS_TEAM_ID?: string;
  readonly APNS_BUNDLE_ID?: string;
  readonly RELAY_REQUIRE_SUBSCRIPTION?: string;
  /** Optional test-only fetch override for Stripe API calls. */
  readonly __fetchImpl?: typeof fetch;
  readonly __clock?: ClockPort;
  readonly __rng?: RngPort;
}

const SESSION_COOKIE_NAME = "vt_session";
/** The single-use link minted after a review code matches lives only for the same request. */
const REVIEW_CODE_LINK_TTL_MS = 60_000;
const DEVICE_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const USER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const APNS_TOKEN_RE = /^[0-9a-fA-F]{32,256}$/;
const CONTENT_SIGNAL = "search=yes, ai-input=yes, ai-train=yes";
const SITEMAP_LASTMOD = "2026-12-11";
const TOKENMAXXING_DECK_URL =
  "https://docs.google.com/presentation/d/15IfU0Yo7C-wUXgIh9WW4IImTUCrpU2bywcH2fizRC0k/edit?usp=sharing";
const MIRROR_HOSTS = new Set(["vaportown.co"]);

export function isMirrorHost(hostname: string): boolean {
  return MIRROR_HOSTS.has(hostname.toLowerCase());
}

const MARKETING_MD_ROUTES = new Set([
  ...SYSTEM_PATHS,
  "/harness",
  "/browser",
  "/developers",
  "/cumulus",
  "/vapor-spec",
  "/vlint",
  "/compare",
  "/tools",
  "/models",
  "/templates",
  "/directory",
  "/forum",
  "/pricing",
  "/privacy",
  "/download",
  "/blog",
  "/news",
]);
const ROOT_MD_FILES = new Set([
  ...SYSTEM_PATHS.map((path) => path + ".md"),
  "/index.md",
  "/fonts/NERD-FONTS.md",
  "/harness.md",
  "/browser.md",
  "/developers.md",
  "/cumulus.md",
  "/vapor-spec.md",
  "/vlint.md",
  "/compare.md",
  "/tools.md",
  "/models.md",
  "/templates.md",
  "/directory.md",
  "/forum.md",
  "/pricing.md",
  "/privacy.md",
  "/download.md",
  "/blog.md",
  "/news.md",
]);
const PRERENDERED_NOINDEX_ROUTES = new Set([
  "/auth",
  "/auth/verify",
  "/account",
  "/device",
  "/lab",
  "/lab/icons",
  "/lab/sessions",
]);

// These client routes have no prerendered document.
const SPA_SHELL_PATHS = new Set(["/changelog", "/dispatch", "/router", "/updates", "/vapor-browser"]);
// The worker handles /*.md before static assets. Only admit Markdown from the
// same immutable directory as the player modules built by music/build.mjs.
const MUSIC_MARKDOWN_ASSET = /^\/music-assets\/\d+\.\d+\.\d+-[a-f0-9]{16}\/(?:docs\/(?:language|composing|vocals|stems|reference|dj|media)|skill\/SKILL|THIRD_PARTY)\.md$/;
const PROTOCOL_OR_ASSET_PATH = /^\/(?:api|t|assets|music-assets)(?:\/|$)/i;

async function canonicalPagePath(url: URL, assets?: AssetsBinding): Promise<string | null> {
  const { pathname } = url;
  const lowercase = pathname.toLowerCase();
  if (lowercase === pathname || PROTOCOL_OR_ASSET_PATH.test(pathname) || ROOT_MD_FILES.has(pathname)) return null;

  if (lowercase === "/music" || lowercase.startsWith("/music/")) {
    // Score paths contain case-sensitive notes, scene names, and signed payloads.
    const document = musicDocument(lowercase);
    const clean = lowercase.replace(/\/$/, "");
    const isScore = !document ||
      (document === "/music/play/" && clean !== "/music/play") ||
      (document === "/music/legacy/" && clean !== "/music/legacy");
    const canonical = isScore ? "/music" + pathname.slice("/music".length) : lowercase;
    return canonical === pathname ? null : canonical;
  }

  if (!/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+(?:\.(?:md|txt|xml))?\/?$/.test(lowercase)) return null;
  const clean = lowercase.replace(/\/$/, "");
  if (SPA_SHELL_PATHS.has(clean) || PRERENDERED_NOINDEX_ROUTES.has(clean) ||
    (!clean.startsWith("/news/") && resolveMarkdownTwin(clean)) ||
    /^\/systems(?:\/|\.md$|$)/.test(clean) || ["/robots.txt", "/vlint/llms.txt"].includes(clean)) {
    return lowercase;
  }

  // Prerendered pages and published text documents also register as assets.
  const candidate = clean.includes(".") ? clean : clean + "/";
  const asset = await assets?.fetch(new URL(candidate, url.origin), { method: "HEAD" });
  return asset?.ok ? lowercase : null;
}

function isPageRequest(request: Request, pathname: string): boolean {
  return !PROTOCOL_OR_ASSET_PATH.test(pathname) &&
    (request.headers.get("sec-fetch-mode") === "navigate" ||
      request.headers.get("accept")?.includes("text/html") ||
      !pathname.split("/").filter(Boolean).at(-1)?.includes("."));
}

async function servePageNotFound(url: URL, method: string, assets?: AssetsBinding): Promise<Response> {
  const page = await assets?.fetch(new URL("/404/", url.origin), { method });
  const headers = new Headers(page?.ok ? page.headers : undefined);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-cache, must-revalidate");
  headers.set("x-robots-tag", "noindex");
  const fallback = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>404 · Page not found | Vapor</title><link rel="stylesheet" href="/styles/vapor-foundation.css?v=2ebc3810d1bd"><main><h1>404 · Page not found</h1><a href="/">Vapor home</a></main></html>';
  return new Response(method === "HEAD" ? null : page?.ok ? page.body : fallback, { status: 404, headers });
}

function prefersMarkdown(request: Request): boolean {
  const accept = request.headers.get("accept");
  if (!accept || !accept.toLowerCase().includes("text/markdown")) return false;
  let mdQ = 0;
  let htmlQ: number | undefined;
  let textQ: number | undefined;
  let xhtmlQ: number | undefined;
  let wildcardQ: number | undefined;
  for (const raw of accept.split(",")) {
    const parts = raw.trim().toLowerCase().split(";");
    const mime = parts[0]?.trim() ?? "";
    let q = 1;
    for (let i = 1; i < parts.length; i++) {
      const m = parts[i]?.trim().match(/^q=([0-9.]+)$/);
      if (m) q = Number.parseFloat(m[1]!);
    }
    if (mime === "text/markdown") mdQ = Math.max(mdQ, q);
    else if (mime === "text/html") htmlQ = Math.max(htmlQ ?? 0, q);
    else if (mime === "application/xhtml+xml" && q > 0) xhtmlQ = Math.max(xhtmlQ ?? 0, q);
    else if (mime === "text/*") textQ = Math.max(textQ ?? 0, q);
    else if (mime === "*/*") wildcardQ = Math.max(wildcardQ ?? 0, q);
  }
  // RFC 9110 §12.5.1 gives the most specific range precedence, even at q=0.
  // Use the browser preference for XHTML only when no range matches HTML.
  const effectiveHtmlQ = htmlQ ?? textQ ?? wildcardQ ?? xhtmlQ ?? 0;
  return mdQ > 0 && mdQ >= effectiveHtmlQ;
}

function resolveMarkdownTwin(pathname: string): string | null {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (clean === "/") return "/index.md";
  if (MARKETING_MD_ROUTES.has(clean)) return `${clean}.md`;
  if (clean === "/vlint/docs") return "/vlint/docs/quickstart.md";
  if (clean.startsWith("/vlint/docs/")) {
    const slug = clean.slice("/vlint/docs/".length);
    const doc = getVlintNavItemBySlug(slug);
    return doc ? doc.mdPath : null;
  }
  if (clean === "/docs") return "/docs/getting-started.md";
  if (clean.startsWith("/docs/")) {
    const slug = clean.slice("/docs/".length);
    return DOC_NAV_ITEMS.some((d) => d.slug === slug) ? `/docs/${slug}.md` : null;
  }
  if (clean.startsWith("/blog/")) {
    const slug = clean.slice("/blog/".length);
    return BLOG_NAV_ITEMS.some((p) => p.slug === slug) ? `/blog/${slug}.md` : null;
  }
  if (clean.startsWith("/browser/")) {
    const slug = clean.slice("/browser/".length);
    return BROWSER_SITE_SLUGS.includes(slug) ? `/browser/${slug}.md` : null;
  }
  if (clean.startsWith("/compare/")) {
    const slug = clean.slice("/compare/".length);
    return COMPARE_NAV_ITEMS.some((c) => c.slug === slug) ? `/compare/${slug}.md` : null;
  }
  if (clean.startsWith("/tools/")) {
    const slug = clean.slice("/tools/".length);
    return TOOL_NAV_ITEMS.some((t) => t.slug === slug) ? `/tools/${slug}.md` : null;
  }
  if (clean.startsWith("/models/")) {
    const slug = clean.slice("/models/".length);
    return MODEL_LINKS.some((m) => m.slug === slug) ? `/models/${slug}.md` : null;
  }
  if (clean.startsWith("/templates/")) {
    const slug = clean.slice("/templates/".length);
    return TEMPLATE_NAV_ITEMS.some((t) => t.slug === slug) ? `/templates/${slug}.md` : null;
  }
  if (clean.startsWith("/forum/")) {
    const slug = clean.slice("/forum/".length);
    return FORUM_NAV_ITEMS.some((f) => f.slug === slug) ? `/forum/${slug}.md` : null;
  }
  if (clean === "/vocab") return "/vocab.md";
  if (clean === "/vocab/skill") return "/vocab/skill.md";
  if (/^\/vocab(?:\/(?:compare|defects))?\/[a-z0-9-]+$/.test(clean)) {
    return `${clean}.md`;
  }
  if (/^\/news\/[a-z0-9-]+$/.test(clean)) {
    return `${clean}.md`;
  }
  return null;
}

function renderRobotsTxt(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const agents = [
    "*",
    "GPTBot",
    "OAI-SearchBot",
    "ChatGPT-User",
    "ClaudeBot",
    "Claude-SearchBot",
    "Claude-User",
    "PerplexityBot",
    "Perplexity-User",
    "Google-Extended",
    "Applebot-Extended",
    "Amazonbot",
    "DuckAssistBot",
  ];
  return [
    "# Vapor robots.txt and AI search indexing policy",
    "# Machine-readable index: /llms.txt and /llms-full.txt",
    "",
    ...agents.map(
      (ua) =>
        `User-agent: ${ua}\n${ua === "*" ? `Content-Signal: ${CONTENT_SIGNAL}\n` : ""}Allow: /\nAllow: /api/trail/badge.svg\nAllow: /api/agents-md/badge.svg\nDisallow: /api/\nDisallow: /auth\nDisallow: /account\nDisallow: /device\nDisallow: /lab\n`,
    ),
    `Sitemap: ${base}/sitemap.xml`,
    "",
  ].join("\n");
}

const devFallbackStore = createInMemoryAuthStore();
const devFallbackBillingStore = createInMemoryBillingStore();

function jsonResponse(
  body: unknown,
  status = 200,
  headers?: HeadersInit,
): Response {
  const merged = new Headers(headers);
  merged.set("content-type", "application/json; charset=utf-8");
  merged.set("cache-control", "no-store");
  return new Response(JSON.stringify(body), { status, headers: merged });
}

function mapErrorStatus(code: AuthErrorCode): number {
  switch (code) {
    case "INVALID_EMAIL":
    case "INVALID_TOKEN":
      return 400;
    case "EXPIRED_TOKEN":
    case "TOKEN_ALREADY_USED":
    case "SESSION_NOT_FOUND":
    case "SESSION_EXPIRED":
    case "SESSION_REVOKED":
    case "PASSKEY_NOT_FOUND":
      return 401;
    case "PASSKEY_CHALLENGE_INVALID":
    case "PASSKEY_VERIFICATION_FAILED":
      return 401;
    case "PASSKEY_COUNTER_REPLAY":
    case "PASSKEY_ALREADY_REGISTERED":
      return 409;
    case "RATE_LIMITED":
      return 429;
    case "EMAIL_DELIVERY_FAILED":
      return 502;
  }
}

function readCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    if (key === name) {
      return decodeURIComponent(trimmed.slice(eqIndex + 1).trim());
    }
  }
  return null;
}

function readBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1]! : null;
}

function buildSessionCookie(
  sessionId: string,
  maxAgeSeconds: number,
  isHttps: boolean,
): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sessionId)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    attrs.push("Secure");
  }
  return attrs.join("; ");
}

function buildClearSessionCookie(isHttps: boolean): string {
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isHttps) {
    attrs.push("Secure");
  }
  return attrs.join("; ");
}

function resolveRuntimeConfig(env: WorkerEnv, requestUrl: URL): RuntimeConfig {
  const authMode: "live" | "dev" =
    env.AUTH_MODE === "live" || env.AUTH_MODE === "production" ? "live" : "dev";
  const appOrigin = isMirrorHost(requestUrl.hostname)
    ? `https://${requestUrl.hostname.toLowerCase()}`
    : env.APP_ORIGIN?.trim() || requestUrl.origin;
  return {
    appOrigin,
    emailFrom: env.EMAIL_FROM?.trim() || "auth@vapor.town",
    authMode,
  };
}

async function resolveAuthStore(
  env: WorkerEnv,
  authMode: "live" | "dev",
): Promise<AuthStorePort> {
  if (!env.DB) {
    if (authMode === "live") {
      throw new Error("D1 binding DB is required when AUTH_MODE=live.");
    }
    return devFallbackStore;
  }

  if (authMode === "dev") {
    try {
      await env.DB.prepare("SELECT 1 FROM users LIMIT 1").first();
      return createD1AuthStore(env.DB);
    } catch {
      // Unmigrated local dev D1 database: fall back gracefully to in-memory store.
      return devFallbackStore;
    }
  }

  return createD1AuthStore(env.DB);
}

async function resolveBillingStore(
  env: WorkerEnv,
  authMode: "live" | "dev",
): Promise<BillingDeviceStore> {
  if (!env.DB) {
    if (authMode === "live") {
      throw new Error("D1 binding DB is required when AUTH_MODE=live.");
    }
    return devFallbackBillingStore;
  }

  if (authMode === "dev") {
    try {
      await env.DB.prepare("SELECT 1 FROM subscriptions LIMIT 1").first();
      return createD1BillingStore(env.DB);
    } catch {
      // Unmigrated local dev D1 database: fall back gracefully to in-memory store.
      return devFallbackBillingStore;
    }
  }

  return createD1BillingStore(env.DB);
}

async function parseJsonObject(
  request: Request,
): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function generateUserCode(rng: RngPort): string {
  const hex = rng.randomTokenHex(8);
  const bytes = Uint8Array.from(hex.match(/../g)!, (part) => Number.parseInt(part, 16));
  let raw = "";
  for (let i = 0; i < 8; i++) {
    raw += USER_CODE_ALPHABET[bytes[i]! % USER_CODE_ALPHABET.length]!;
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

function normalizeUserCode(input: string): string | null {
  const cleaned = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length !== 8) return null;
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4, 8)}`;
}

interface AuthenticatedActor {
  readonly device: DeviceRecord | null;
  readonly accountId: string;
  readonly user: UserRecord | null;
  readonly kind: "session" | "device";
}

const DYNAMIC_API_COLLECTIONS = new Set(["devices", "spaces", "blobs", "hosts", "threads", "posts", "files"]);

function sanitizeApiLogPath(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean);
  const out = segments.slice(0, 4).map((seg, idx) => {
    if (idx === 0) return seg; // "api"
    if (idx === 2 && DYNAMIC_API_COLLECTIONS.has(segments[1] ?? "")) return ":id";
    if (idx >= 3) return ":id";
    if (/^[0-9a-f]{16,}$/i.test(seg) || /^[0-9a-f-]{36}$/i.test(seg) || /^\d{4,}$/.test(seg) || seg.includes("@")) {
      return ":id";
    }
    const scrubbed = scrubText(seg, 32);
    return scrubbed === seg ? seg : ":id";
  });
  return ("/" + out.join("/")).slice(0, 128);
}

function logWorkerError(
  scope: "fetch" | "scheduled",
  error: unknown,
  context: { readonly method?: string; readonly pathname?: string; readonly cron?: string },
): void {
  const err = error instanceof Error ? error : null;
  const errorType = err?.name || "Error";
  const message = scrubText(err?.message || String(error ?? "Unknown error"), 300);
  const entry: Record<string, string> = {
    level: "error",
    service: "vaportown-worker",
    scope,
    errorType,
    message,
  };
  if (context.method) entry.method = context.method;
  if (context.pathname) {
    entry.path = context.pathname.startsWith("/api/")
      ? sanitizeApiLogPath(context.pathname)
      : normalizeSitePath(context.pathname).slice(0, 128);
  }
  if (context.cron) entry.cron = context.cron;
  console.error(JSON.stringify(entry));
}

async function handleFetch(request: Request, env: WorkerEnv, ctx?: WaitUntilContext): Promise<Response> {
    const url = new URL(request.url);
    // spec[impl shared-space.separate+2]
    // Never redirect a native request carrying a device token or space address.
    const nativeSpaces = url.pathname === "/api/native/spaces";
    if (nativeSpaces) {
      const live = env.AUTH_MODE === "live" || env.AUTH_MODE === "production";
      if (url.origin !== env.APP_ORIGIN?.trim().replace(/\/+$/, "") || isMirrorHost(url.hostname)
        || url.hostname.startsWith("www.") || (live ? url.protocol !== "https:" : !isLoopbackOrigin(url.origin))) {
        return spacesUnavailable();
      }
    }
    if (
      url.hostname === "www.vapor.town" ||
      (url.hostname === "vapor.town" && url.protocol === "http:")
    ) {
      const canonical = new URL(request.url);
      canonical.protocol = "https:";
      canonical.hostname = "vapor.town";
      canonical.port = "";
      return Response.redirect(canonical.toString(), 301);
    }
    if (
      url.hostname === "www.vaportown.co" ||
      (url.hostname === "vaportown.co" && url.protocol === "http:")
    ) {
      const mirror = new URL(request.url);
      mirror.protocol = "https:";
      mirror.hostname = "vaportown.co";
      mirror.port = "";
      return Response.redirect(mirror.toString(), 301);
    }
    const mirrorHost = isMirrorHost(url.hostname);
    const { pathname } = url;
    const method = request.method.toUpperCase();
    const isRead = method === "GET" || method === "HEAD";
    if (isRead && /^\/app(?:\/(?:index\.html)?|\.md)?$/.test(pathname)) {
      url.pathname = pathname === "/app.md" || prefersMarkdown(request) ? "/download.md" : "/download";
      return new Response(null, { status: 308, headers: { location: url.href, vary: "Accept" } });
    }
    // Old tabs treat 404 as disabled. Keep recovery independent of sign-in and analytics.
    if (pathname === "/api/spaces") return jsonResponse({ ok: false, error: "disabled" }, 404);
    if (/^\/(?:buildlog|prompts|vision)(?:\/index\.html|\/|\.md|\.json)?$/i.test(pathname)) {
      return new Response(method === "HEAD" ? null : "This page has retired. Browse /blog.", {
        status: 410,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    if (isRead) {
      if (pathname === "/spaces" || pathname === "/spaces/index.html") {
        return Response.redirect(new URL("/spaces/", url), 308);
      }
      if (pathname === "/spaces/") {
        const page = await env.ASSETS?.fetch(new URL("/spaces/", url), { method });
        if (!page?.ok) return servePageNotFound(url, method, env.ASSETS);
        const headers = new Headers(page.headers);
        headers.set("cache-control", "no-store");
        headers.set("referrer-policy", "no-referrer");
        headers.set("x-content-type-options", "nosniff");
        headers.set("content-security-policy", "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
        return new Response(page.body, { headers });
      }
      if (pathname === "/npc" || pathname.startsWith("/npc/")) {
        return Response.redirect("https://npc.ing/" + url.search + url.hash, 308);
      }
      if (pathname === "/world/characters" || pathname.startsWith("/world/characters/")) {
        return Response.redirect("https://npc.ing/" + url.search + url.hash, 308);
      }
      if (pathname === "/world" || pathname.startsWith("/world/")) {
        if (
          (pathname === "/world" || pathname === "/world/" || pathname === "/world/index.html") &&
          url.searchParams.get("model") === "scan"
        ) {
          return Response.redirect("https://npc.ing/" + url.search + url.hash, 308);
        }
        return Response.redirect("https://npc.ing/earth" + url.search + url.hash, 308);
      }
      if (/^\/(?:town|lab\/(?:town|ripple|nanite))(?:\/index\.html|\/)?$/i.test(pathname)) {
        return Response.redirect(new URL("/lab", url), 308);
      }
      // Subscription benchmarking moved to aicharts.io/subscriptions.
      if (/^\/blog\/subscription-yield-measured-locally(?:\/index\.html|\/|\.md)?$/i.test(pathname)) {
        return Response.redirect("https://aicharts.io/subscriptions", 308);
      }
      if (/^\/models\/claude-code-usage-limits-max-and-ultra(?:\/index\.html|\/|\.md)?$/i.test(pathname)) {
        return Response.redirect("https://aicharts.io/subscriptions/claude", 308);
      }
      if (/^\/models\/codex-usage-limits-chatgpt-pro(?:\/index\.html|\/|\.md)?$/i.test(pathname)) {
        return Response.redirect("https://aicharts.io/subscriptions/codex", 308);
      }
      if (/^\/models\/antigravity-quota-google-ai-ultra(?:\/index\.html|\/|\.md)?$/i.test(pathname)) {
        return Response.redirect("https://aicharts.io/subscriptions/antigravity", 308);
      }
      if (pathname === "/examples/harness-windows.json" || pathname === "/examples/subscription-usage.json") {
        return Response.redirect("https://aicharts.io/api/subscriptions", 308);
      }
      // Studio bookmarks open the product choices in Getting started, including Markdown readers.
      if (/^\/studio(?:\/index\.html|\/|\.md)?$/i.test(pathname)) {
        const markdown = /\.md$/i.test(pathname) || prefersMarkdown(request);
        url.pathname = markdown ? "/docs/getting-started.md" : "/docs/getting-started";
        return new Response(null, { status: 308, headers: { Location: url.href, Vary: "Accept" } });
      }
      if (pathname === "/install.sh") {
        return Response.redirect(
          "https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh",
          302,
        );
      }
      if (pathname === "/download/mac.dmg") {
        return Response.redirect(MAC_DMG_URL, 302);
      }
      if (/^\/tokenmaxxing\/?$/i.test(pathname)) {
        return Response.redirect(TOKENMAXXING_DECK_URL, 302);
      }
      if (pathname === "/404" || pathname === "/404/" || pathname === "/404.html") {
        return servePageNotFound(url, method, env.ASSETS);
      }
      if (/^\/ra(?:\/|\.md$|$)/i.test(pathname)) {
        const target = pathname.toLowerCase().replace(/^\/ra/, "/vlint").replace(/\/+$/, "");
        const guide = /^\/vlint\/docs\/([a-z0-9-]+)(\.md)?$/.exec(target);
        const doc = guide && getVlintNavItemBySlug(guide[1]!);
        url.pathname = doc ? (guide[2] ? doc.mdPath : doc.path) : target;
        return Response.redirect(url, 308);
      }
      const canonicalPath = await canonicalPagePath(url, env.ASSETS);
      if (canonicalPath) {
        url.pathname = canonicalPath;
        return Response.redirect(url, 308);
      }
    }

    const isHttps = url.protocol === "https:";
    const siteForOrigin = {
      ...SITE_META,
      url: mirrorHost ? SITE_META.url : env.APP_ORIGIN?.trim() || url.origin,
    };

    const documentPath = pathname.replace(/\/+$/, "");
    if (documentPath === "/systems" || documentPath === "/systems.md" || documentPath.startsWith("/systems/")) {
      return new Response(method === "HEAD" ? null : "This library has retired. Browse /workflows.", {
        status: 410, headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    if (documentPath.startsWith("/workflows/") || documentPath === "/workflows" || documentPath === "/workflows.md") {
      if (method !== "HEAD" && method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
      const known = SYSTEM_PATHS.some(path => path === documentPath || path + ".md" === documentPath);
      const item = WORKFLOWS.find(entry => workflowPath(entry) === documentPath.replace(/\.md$/, ""));
      const revision = url.searchParams.get("rev");
      if (!known) return servePageNotFound(url, method, env.ASSETS);
      if (revision !== null && revision !== item?.revision) {
        return new Response(method === "HEAD" ? null :
          `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Workflow unavailable | Vapor</title><link rel="stylesheet" href="/styles/vapor-foundation.css?v=2ebc3810d1bd"><main><h1>Workflow unavailable</h1><p>This workflow revision is unavailable.</p><a href="/workflows">Browse Workflows</a></main></html>`,
          { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
      }
      if (item && documentPath === workflowPath(item) && url.searchParams.get("view") === "embed") {
        if (!env.ASSETS) return new Response(null, { status: 503 });
        const asset = await env.ASSETS.fetch(new URL(documentPath + "/diagram.txt", url.origin));
        if (!asset.ok || !asset.headers.get("content-type")?.startsWith("text/plain")) return new Response(null, { status: 503 });
        return new Response(method === "HEAD" ? null : asset.body, { headers: {
          "content-type": "text/html; charset=utf-8", "cache-control": "no-cache, no-transform",
          "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'",
          "referrer-policy": "no-referrer", "x-content-type-options": "nosniff", "x-robots-tag": "noindex",
        } });
      }
    }

    if (pathname === "/music" || pathname.startsWith("/music/")) {
      if (method !== "GET" && method !== "HEAD") {
        return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
      }
      // Keep the score catalog in static assets. A missing file or a fallback HTML response cannot redirect.
      const demo = /^\/music\/s\/([a-f0-9]{64})$/.exec(pathname);
      if (demo && env.ASSETS) {
        const file = await env.ASSETS.fetch(new URL("/music-assets/scores/" + demo[1] + ".txt", url.origin));
        if (file.ok) {
          const score = await file.text();
          if (score.startsWith("v19.") && await createWebCryptoAdapter().sha256Hex(score) === demo[1]) {
            // Keep long published scores out of both the redirect header
            // and the request line. The player verifies the asset on load.
            const route = "/music/" + score;
            const target = route.length <= 6144 ? route : "/music/play/?published=" + demo[1];
            return Response.redirect(new URL(target, url.origin), 308);
          }
        }
      }
      const studioRoute = getMusicStudioRoute(pathname);
      const negotiatedMusicMd = studioRoute && prefersMarkdown(request);
      const documentPath = negotiatedMusicMd ? studioRoute.mdPath : musicDocument(pathname, url.searchParams);
      if (!documentPath) {
        return isPageRequest(request, pathname)
          ? servePageNotFound(url, method, env.ASSETS)
          : new Response(method === "HEAD" ? null : "Not found", { status: 404 });
      }
      if (!env.ASSETS) return new Response("Music assets unavailable", { status: 503 });
      const transfer = documentPath === "/music/transfer/";
      const page = await env.ASSETS.fetch(new URL(documentPath, url.origin));
      const headers = new Headers(page.headers);
      const embedded = documentPath === "/music/embed/";
      // A player URL may contain a score or a prompt. Prevent the edge from
      // injecting analytics and keep the URL out of subsequent Referer headers.
      const player = documentPath === "/music/play/" || documentPath === "/music/legacy/";
      headers.set("cache-control", transfer || embedded || player ? "no-cache, no-transform" : "no-cache");
      if (embedded || player) headers.set("referrer-policy", "no-referrer");
      if (embedded) {
        // A read-only player for third-party pages. The score arrives in the fragment.
        headers.set("content-security-policy", "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; worker-src 'self'; img-src 'self'; media-src data:; base-uri 'none'; form-action 'none'");
      }
      if (transfer) {
        // A history file is verified and saved on this device, even on a CDN that injects analytics.
        headers.set("content-security-policy", "script-src 'self'; connect-src 'none'; form-action 'none'");
      }
      const indexedMusic = isIndexedMusicRoute(pathname, documentPath);
      if (!indexedMusic) {
        headers.set("x-robots-tag", "noindex");
      } else if (mirrorHost) {
        const canonicalMusicPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
        headers.append("link", `<${SITE_META.url}${canonicalMusicPath}>; rel="canonical"`);
      }
      if (documentPath.endsWith(".md")) {
        headers.set("content-type", "text/markdown; charset=utf-8");
        headers.set("access-control-allow-origin", "*");
        if (documentPath !== "/music/skill.md") {
          headers.set("content-signal", CONTENT_SIGNAL);
        }
        if (negotiatedMusicMd) headers.set("vary", "Accept");
      } else if (studioRoute) {
        headers.set("vary", "Accept");
        headers.set("content-signal", CONTENT_SIGNAL);
        headers.append("link", `<${studioRoute.mdPath}>; rel="alternate"; type="text/markdown"`);
      }
      return new Response(method === "HEAD" ? null : page.body, { status: page.status, headers });
    }

    // Telemetry proxy (/t/*) and update check (/api/update/check).
    const telemetryOrUpdate = await routeTelemetryAndUpdates(request, env, ctx);
    if (telemetryOrUpdate) return telemetryOrUpdate;

    if (pathname === "/api/trail/badge.svg") {
      return handleTrailBadgeRequest(request);
    }
    if (pathname === "/api/agents-md/badge.svg") {
      return handleAgentsBadgeRequest(request);
    }

    // 1. Health Check & Production-Only Analytics Config
    if (pathname === "/api/health" && method === "GET") {
      const authMode = resolveRuntimeConfig(env, url).authMode;
      const emailBindingReady = typeof env.SEND_EMAIL?.send === "function";
      const healthy = authMode === "dev" || emailBindingReady;
      return jsonResponse({
        status: healthy ? "ok" : "degraded",
        service: "vaportown",
        timestamp: new Date().toISOString(),
        commitSha: env.COMMIT_SHA ?? "dev",
        ...(env.RELAY_BUILD ? { relayBuild: env.RELAY_BUILD } : {}),
        auth: { mode: authMode, emailBindingReady },
        enterpriseBookingReady: Boolean(env.USER_POOL_DO && enterpriseReady(env)),
      }, healthy ? 200 : 503);
    }

    if (pathname === "/api/analytics/config" && method === "GET") {
      const origin = env.APP_ORIGIN?.trim().replace(/\/+$/, "") ?? "";
      const token = env.POSTHOG_TOKEN?.trim() ?? "";
      const isProductionHost =
        origin === "https://vapor.town" && (url.hostname === "vapor.town" || mirrorHost);
      const validToken = /^phc_[A-Za-z0-9_]+$/.test(token);
      // Same switch as the /t/* proxy: false, 0, or off.
      const killed = ["false", "0", "off"].includes(env.TELEMETRY_ENABLED?.trim().toLowerCase() ?? "");
      const enabled = isProductionHost && validToken && !killed;
      // The browser sends to /t/batch, which adds the project key; it never needs the key itself.
      return jsonResponse(
        {
          enabled,
          commitSha: env.COMMIT_SHA ?? "dev",
        },
        200,
        { "cache-control": "public, max-age=300" },
      );
    }

    // 2. Machine-Readable Docs, Crawl Policy, & Markdown Content Negotiation
    if (pathname === "/robots.txt" && (method === "GET" || method === "HEAD")) {
      const robots = renderRobotsTxt(siteForOrigin.url);
      return new Response(method === "HEAD" ? null : robots, {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "public, max-age=300",
          "content-signal": CONTENT_SIGNAL,
        },
      });
    }

    if (pathname === "/vlint/llms.txt" && (method === "GET" || method === "HEAD")) {
      const body = renderVlintStandaloneLlmsTxt(siteForOrigin.url);
      return new Response(method === "HEAD" ? null : body, {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "public, max-age=300",
          "content-signal": CONTENT_SIGNAL,
          "access-control-allow-origin": "*",
        },
      });
    }

    if (pathname === "/vocab/llms.txt" && (method === "GET" || method === "HEAD")) {
      if (!env.ASSETS) return new Response("Assets unavailable\n", { status: 503 });
      const assetRes = await env.ASSETS.fetch(new URL("/vocab/llms.txt", url.origin));
      if (!assetRes.ok) return new Response("Not Found\n", { status: 404 });
      let text = await assetRes.text();
      if (siteForOrigin.url !== SITE_META.url) {
        text = text.replaceAll(SITE_META.url, siteForOrigin.url);
      }
      return new Response(method === "HEAD" ? null : text, {
        status: 200,
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "public, max-age=300",
          "content-signal": CONTENT_SIGNAL,
          "access-control-allow-origin": "*",
        },
      });
    }

    if (isRead && (pathname === "/llms.txt" || pathname === "/llms-full.txt")) {
      const headers = new Headers({
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "public, max-age=300",
        "content-signal": CONTENT_SIGNAL,
      });
      if (pathname === "/llms-full.txt") headers.set("access-control-allow-origin", "*");
      if (mirrorHost) headers.append("link", `<${SITE_META.url}${pathname}>; rel="canonical"`);

      // The build includes the vocabulary catalog and counts reviewed by Cumulus.
      // A missing published file must stay visible as an error.
      if (env.ASSETS) {
        const asset = await env.ASSETS.fetch(new URL(pathname, url.origin), { method });
        if (!asset.ok) {
          const missing = asset.status === 404;
          return new Response(method === "HEAD" ? null : missing ? "Not Found\n" : "Assets unavailable\n", {
            status: missing ? 404 : 503,
          });
        }
        if (method === "HEAD") return new Response(null, { headers });
        if (siteForOrigin.url === SITE_META.url) return new Response(asset.body, { headers });
        const text = (await asset.text()).replaceAll(SITE_META.url, siteForOrigin.url);
        return new Response(text, { headers });
      }

      // A standalone Worker can list the navigation links without bundling the catalog.
      if (pathname === "/llms-full.txt") return new Response(method === "HEAD" ? null : "Assets unavailable\n", { status: 503 });
      if (method === "HEAD") return new Response(null, { headers });
      const body = [
        renderLlmsTxt(DOC_NAV_ITEMS, siteForOrigin).trimEnd(),
        "",
        suiteLlmsSection(siteForOrigin.url).trimEnd(),
        "",
        vlintLlmsSection(siteForOrigin.url).trimEnd(),
        "",
        vocabLlmsSection(siteForOrigin.url).trimEnd(),
        "",
        toolsLlmsSection(siteForOrigin.url).trimEnd(),
        "",
        modelsLlmsSection(siteForOrigin.url).trimEnd(),
        "",
        systemsLlmsSection(siteForOrigin.url),
        "",
        templatesLlmsSection(siteForOrigin.url).trimEnd(),
        "",
        compareLlmsSection(siteForOrigin.url).trimEnd(),
        "",
        forumLlmsSection(siteForOrigin.url).trimEnd(),
        "",
        blogLlmsSection(siteForOrigin.url).trimEnd(),
        "",
        musicLlmsSection(siteForOrigin.url).trimEnd(),
        "",
      ].join("\n");
      return new Response(body, { headers });
    }

    if (isRead && pathname === "/sitemap.xml") {
      if (env.ASSETS) {
        const assetRes = await env.ASSETS.fetch(new URL("/sitemap.xml", url.origin));
        if (assetRes.ok) {
          let xml = await assetRes.text();
          if (xml.includes("<urlset")) {
            if (siteForOrigin.url !== SITE_META.url) {
              xml = xml.replaceAll(SITE_META.url, siteForOrigin.url);
            }
            return new Response(method === "HEAD" ? null : xml, {
              status: 200,
              headers: {
                "content-type": "application/xml; charset=utf-8",
                "cache-control": "no-cache",
              },
            });
          }
        }
      }
      return new Response(
        method === "HEAD" ? null : renderSitemapXml(
          DOC_NAV_ITEMS,
          siteForOrigin,
          [
            "/",
            "/index.md",
            "/pricing",
            "/pricing.md",
            "/privacy",
            "/privacy.md",
            "/harness",
            "/harness.md",
            "/forum",
            "/forum.md",
            ...forumSitemapPaths(),
            ...musicSitemapPaths(),
            "/browser",
            "/browser.md",
            ...browserSitesSitemapPaths(),
            "/developers", "/developers.md", "/cumulus", "/cumulus.md", "/vapor-spec", "/vapor-spec.md",
            ...vlintSitemapPaths(),
            "/vocab",
            "/vocab.md",
            "/vocab/skill",
            "/vocab/skill.md",
            "/vocab/llms.txt",
            "/compare",
            "/compare.md",
            ...compareSitemapPaths(),
            ...toolsSitemapPaths(),
            ...modelsSitemapPaths(),
            ...SYSTEM_PATHS,
            ...templatesSitemapPaths(),
            "/directory",
            "/directory.md",
            "/download",
            "/download.md",
            "/news",
            "/blog.md",
            ...blogSitemapPaths(),
            "/llms.txt",
            "/llms-full.txt",
          ],
          SITEMAP_LASTMOD,
          path => path === "/news" ? "" : modelLastModified(path),
        ),
        {
          status: 200,
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "no-store",
          },
        },
      );
    }

    const dataset = MODEL_DOWNLOADS.find(file => file.path === pathname);
    if (dataset && (method === "GET" || method === "HEAD")) {
      if (!env.ASSETS) return new Response("Dataset unavailable\n", { status: 503 });
      const asset = await env.ASSETS.fetch(new URL(pathname, url.origin));
      if (!asset.ok) return new Response("Not Found\n", { status: 404 });
      return new Response(method === "HEAD" ? null : asset.body, {
        headers: {
          "content-type": dataset.type + "; charset=utf-8",
          "cache-control": "public, max-age=300",
          "access-control-allow-origin": "*",
          "content-signal": CONTENT_SIGNAL,
          "x-content-type-options": "nosniff",
          "link": `<${SITE_META.url}${dataset.path}>; rel="canonical"`,
        },
      });
    }

    const serveMarkdownAsset = async (
      assetPath: string,
      negotiated: boolean,
    ): Promise<Response> => {
      if (!env.ASSETS) {
        return new Response("Markdown assets unavailable\n", { status: 503 });
      }
      const assetRes = await env.ASSETS.fetch(new URL(assetPath, url.origin));
      if (!assetRes.ok) {
        return new Response("Not Found\n", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      let text = assetPath === "/workflows.md" && FACETS.some(([field]) => url.searchParams.has(field))
        ? workflowCatalogMarkdown(url.searchParams) : await assetRes.text();
      const packaged = MUSIC_MARKDOWN_ASSET.test(assetPath);
      if (!packaged && siteForOrigin.url !== SITE_META.url) {
        text = text.replaceAll(SITE_META.url, siteForOrigin.url);
      }
      const headers = new Headers({
        "content-type": "text/markdown; charset=utf-8",
        "cache-control": packaged ? "public, max-age=31536000, immutable" : "public, max-age=300",
        "access-control-allow-origin": "*",
        "content-signal": CONTENT_SIGNAL,
        "x-markdown-tokens": String(Math.max(1, Math.ceil(text.length / 4))),
      });
      if (negotiated) headers.set("vary", "Accept");
      const systemPath = SYSTEM_PATHS.find((path) => path + ".md" === assetPath);
      const modelPath = assetPath === "/models.md" ? "/models" : MODEL_LINKS.find(item => item.mdPath === assetPath)?.path;
      const newsPath = /^\/news(?:\/[a-z0-9-]+)?\.md$/.test(assetPath) ? assetPath.slice(0, -3) : undefined;
      const canonical = systemPath ?? modelPath ?? newsPath ?? (mirrorHost ? assetPath : undefined);
      if (canonical) headers.append("link", `<${SITE_META.url}${canonical}>; rel="canonical"`);
      return new Response(method === "HEAD" ? null : text, { status: 200, headers });
    };

    if (
      /^\/(?:blog|news)\/(?:rss|feed|atom)\.xml$/.test(pathname) &&
      (method === "GET" || method === "HEAD")
    ) {
      if (!env.ASSETS) return new Response("Feed assets unavailable\n", { status: 503 });
      const assetRes = await env.ASSETS.fetch(new URL(pathname, url.origin));
      if (!assetRes.ok) return new Response("Not Found\n", { status: 404 });
      const contentType =
        pathname.endsWith("/atom.xml")
          ? "application/atom+xml; charset=utf-8"
          : "application/rss+xml; charset=utf-8";
      const feedHeaders = new Headers({
        "content-type": contentType,
        "cache-control": "public, max-age=300",
        "access-control-allow-origin": "*",
      });
      if (mirrorHost) {
        feedHeaders.append("link", `<${SITE_META.url}${pathname}>; rel="canonical"`);
      }
      return new Response(method === "HEAD" ? null : assetRes.body, {
        status: 200,
        headers: feedHeaders,
      });
    }

    if (
      pathname.startsWith("/og/") &&
      pathname.endsWith(".mp4") &&
      (method === "GET" || method === "HEAD")
    ) {
      if (!env.ASSETS) return new Response("Assets unavailable\n", { status: 503 });
      const assetRes = await env.ASSETS.fetch(new URL(pathname, url.origin));
      const assetType = assetRes.headers.get("content-type") ?? "";
      if (!assetRes.ok || assetType.includes("text/html")) {
        return new Response("Not Found\n", { status: 404 });
      }
      const ranged = await serveByteRangeAsset(request, assetRes, "video/mp4");
      const mediaHeaders = new Headers(ranged.headers);
      mediaHeaders.set("cache-control", "public, max-age=86400");
      mediaHeaders.set("access-control-allow-origin", "*");
      return new Response(ranged.body, {
        status: ranged.status,
        headers: mediaHeaders,
      });
    }

    if (pathname.endsWith(".md") && (method === "GET" || method === "HEAD")) {
      let validMd = ROOT_MD_FILES.has(pathname) || MUSIC_MARKDOWN_ASSET.test(pathname);
      if (!validMd && pathname.startsWith("/blog/")) {
        const slug = pathname.slice("/blog/".length, -".md".length);
        validMd = BLOG_NAV_ITEMS.some((item) => item.slug === slug);
      } else if (!validMd && pathname.startsWith("/vlint/docs/")) {
        const slug = pathname.slice("/vlint/docs/".length, -".md".length);
        validMd = VLINT_NAV_ITEMS.some((item) => item.slug === slug);
      } else if (!validMd && pathname.startsWith("/docs/")) {
        const slug = pathname.slice("/docs/".length, -".md".length);
        validMd = DOC_NAV_ITEMS.some((item) => item.slug === slug);
      } else if (!validMd && pathname.startsWith("/browser/")) {
        const slug = pathname.slice("/browser/".length, -".md".length);
        validMd = BROWSER_SITE_SLUGS.includes(slug);
      } else if (!validMd && pathname.startsWith("/compare/")) {
        const slug = pathname.slice("/compare/".length, -".md".length);
        validMd = COMPARE_NAV_ITEMS.some((item) => item.slug === slug);
      } else if (!validMd && pathname.startsWith("/tools/")) {
        const slug = pathname.slice("/tools/".length, -".md".length);
        validMd = TOOL_NAV_ITEMS.some((item) => item.slug === slug);
      } else if (!validMd && pathname.startsWith("/models/")) {
        const slug = pathname.slice("/models/".length, -".md".length);
        validMd = MODEL_LINKS.some((item) => item.slug === slug);
      } else if (!validMd && pathname.startsWith("/templates/")) {
        const slug = pathname.slice("/templates/".length, -".md".length);
        validMd = TEMPLATE_NAV_ITEMS.some((item) => item.slug === slug);
      } else if (!validMd && pathname.startsWith("/forum/")) {
        const slug = pathname.slice("/forum/".length, -".md".length);
        validMd = FORUM_NAV_ITEMS.some((item) => item.slug === slug);
      } else if (
        !validMd &&
        (pathname === "/vocab.md" ||
          /^\/vocab(?:\/(?:compare|defects))?\/[a-z0-9-]+\.md$/.test(pathname) ||
          /^\/news\/[a-z0-9-]+\.md$/.test(pathname))
      ) {
        validMd = true;
      }
      if (!validMd) {
        return new Response("Not Found\n", {
          status: 404,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      return serveMarkdownAsset(pathname, false);
    }

    const mdTwin =
      (method === "GET" || method === "HEAD") ? resolveMarkdownTwin(pathname) : null;
    if (mdTwin && prefersMarkdown(request)) {
      return serveMarkdownAsset(mdTwin, true);
    }

    // Shared runtime services for /api/* routes
    const createApiContext = async () => {
      const config = resolveRuntimeConfig(env, url);
      const authStore = await resolveAuthStore(env, config.authMode);
      const billingStore = await resolveBillingStore(env, config.authMode);
      const cryptoAdapter = createWebCryptoAdapter();
      const rng = env.__rng ?? createWebRng();
      const clock = env.__clock ?? createSystemClock();
      const authService = createAuthService({
        store: authStore,
        email: createCloudflareEmailAdapter(env.SEND_EMAIL, config.authMode),
        clock,
        rng,
        crypto: cryptoAdapter,
        config,
        webauthn: createWebAuthnCryptoAdapter(),
      });

      const getSessionUser = async (): Promise<UserRecord | null> => {
        const sessionId = readCookie(request, SESSION_COOKIE_NAME);
        if (!sessionId) return null;
        const result = await authService.getSessionUser(sessionId);
        return result.ok ? result.value.user : null;
      };

      // A bearer token is valid iff not revoked and used within the idle window.
      // Every authenticated use refreshes last_seen, at most once an hour.
      let bearerExpired = false;
      const getBearerDevice = async (): Promise<DeviceRecord | null> => {
        const token = readBearerToken(request);
        if (!token) return null;
        const hash = await cryptoAdapter.sha256Hex(token);
        const device = await billingStore.getDeviceByTokenHash(hash);
        if (!device) return null;
        const nowMs = clock.nowMs();
        if (!isDeviceTokenLive(device, nowMs)) {
          bearerExpired = true;
          return null;
        }
        if (shouldRefreshLastSeen(device, nowMs)) {
          await billingStore.touchDeviceLastSeen(device.id, nowMs);
          return { ...device, lastSeenAtMs: nowMs };
        }
        return device;
      };

      /** 401 for a request whose credentials did not authenticate. */
      const unauthorized = (message = "Authentication required."): Response =>
        bearerExpired
          ? jsonResponse(
              {
                ok: false,
                error: {
                  code: "DEVICE_TOKEN_EXPIRED",
                  message: "This device has not been used for 90 days. Pair it again.",
                },
              },
              401,
            )
          : jsonResponse({ ok: false, error: { code: "UNAUTHORIZED", message } }, 401);

      const authenticateAny = async (): Promise<AuthenticatedActor | null> => {
        const bearerDevice = await getBearerDevice();
        if (bearerDevice) {
          const user = await authStore.getUserById(bearerDevice.accountId);
          return {
            kind: "device",
            accountId: bearerDevice.accountId,
            user,
            device: bearerDevice,
          };
        }
        const sessionUser = await getSessionUser();
        if (sessionUser) {
          return {
            kind: "session",
            accountId: sessionUser.id,
            user: sessionUser,
            device: null,
          };
        }
        return null;
      };

      return {
        config,
        authStore,
        billingStore,
        cryptoAdapter,
        rng,
        clock,
        authService,
        getSessionUser,
        getBearerDevice,
        authenticateAny,
        unauthorized,
      };
    };

    if (nativeSpaces) return handleNativeSpaces(request, env, createApiContext);

    const emit = (
      event: Parameters<typeof captureServerEvent>[2],
      distinctId: string,
      properties: Readonly<Record<string, string>> = {},
    ) => {
      captureServerEvent(env, ctx, event, distinctId, properties, {
        nowMs: env.__clock?.nowMs() ?? Date.now(),
        fetchImpl: env.__fetchImpl,
      });
    };

    const relayDevBypass = (authMode: "live" | "dev"): boolean =>
      authMode === "dev" &&
      env.RELAY_REQUIRE_SUBSCRIPTION !== "true" &&
      !env.STRIPE_SECRET_KEY?.trim();

    // The App Review account is entitled from configuration (see server/app-review.ts).
    const appReview = resolveAppReviewConfig(env);
    const isReviewAccount = async (
      accountId: string,
      authStore: AuthStorePort,
      email?: string | null,
    ): Promise<boolean> => {
      if (!appReview) return false;
      const known = email ?? (await authStore.getUserById(accountId))?.email;
      return isAppReviewEmail(appReview, known);
    };
    const reviewAccountBilling = (): Response =>
      jsonResponse(
        {
          ok: false,
          error: {
            code: "BILLING_NOT_AVAILABLE",
            message: "This account already includes Vapor Pro, so there is no subscription to manage.",
          },
        },
        409,
      );

    const subscriptionRequired = (origin: string, message: string): Response =>
      jsonResponse(
        {
          ok: false,
          error: {
            code: "SUBSCRIPTION_REQUIRED",
            message,
            upgradeUrl: `${origin.replace(/\/+$/, "")}/pricing`,
            // Clients on app stores decide by storefront whether to show upgradeUrl.
            storefrontSafe: true,
          },
        },
        402,
      );

    const revalidateRelay = async (accountId: string): Promise<void> => {
      if (!env.USER_POOL_DO) return;
      const stub = env.USER_POOL_DO.get(env.USER_POOL_DO.idFromName(accountId));
      await stub.fetch(new Request("https://relay.internal/internal/revalidate", {
        method: "POST", headers: { "x-vapor-account-id": accountId },
      }));
    };

    // State-changing browser requests must come from the vapor.town page itself.
    if (requiresSameOriginJson(request, pathname, SESSION_COOKIE_NAME)) {
      const runtime = resolveRuntimeConfig(env, url);
      const failure = checkSameOriginJson(request, runtime.appOrigin, { allowLoopback: runtime.authMode === "dev" });
      if (failure) {
        return jsonResponse(
          { ok: false, error: { code: "CROSS_SITE_REQUEST_REJECTED", message: "Send this request from the vapor.town page as JSON." } },
          403,
        );
      }
    }

    const updateBooking = async (user: UserRecord, action: EnterpriseAction): Promise<Response> => {
      if (!env.USER_POOL_DO || !enterpriseReady(env) || isAppReviewEmail(appReview, user.email)) {
        return jsonResponse({ state: "unavailable" }, 503);
      }
      const stub = env.USER_POOL_DO.get(env.USER_POOL_DO.idFromName(user.id));
      return stub.fetch(new Request("https://relay.internal/internal/enterprise", {
        method: "POST",
        headers: { "content-type": "application/json", "x-vapor-account-id": user.id },
        body: JSON.stringify(action),
      }));
    };

    // 3. Auth API Routes
    if (pathname.startsWith("/api/auth/")) {
      const { config, authStore: store, authService, clock, rng, cryptoAdapter } = await createApiContext();

      if (PASSKEY_ROUTES.has(pathname) && !(await allowPasskeyRequest(request, clock.nowMs(), env.PASSKEY_RATE_LIMITER))) {
        return jsonResponse(
          { ok: false, error: { code: "RATE_LIMITED", message: "Too many passkey attempts. Wait a minute and try again." } },
          429,
          { "retry-after": "60" },
        );
      }

      // App Review sign-in: the configured email plus the review code, instead of
      // an emailed link. Every failure, including the feature being off, gives the
      // same answer. A match mints a single-use sign-in link and verifies it at
      // once, so the account and session come from the magic-link path.
      if (pathname === "/api/auth/review-code" && method === "POST") {
        const rejected = () =>
          jsonResponse(
            { ok: false, error: { code: "REVIEW_CODE_REJECTED", message: "That email and review code do not match." } },
            401,
          );
        if (!(await allowReviewCodeRequest(request, clock.nowMs(), env.PASSKEY_RATE_LIMITER))) {
          return jsonResponse(
            { ok: false, error: { code: "RATE_LIMITED", message: "Too many attempts. Wait 15 minutes and try again." } },
            429,
            { "retry-after": "900" },
          );
        }
        const body = await parseJsonObject(request);
        const email = typeof body?.["email"] === "string" ? body["email"].slice(0, 320) : "";
        const code = typeof body?.["code"] === "string" ? body["code"].slice(0, 256) : "";
        if (!(await verifyAppReviewCode(appReview, email, code))) return rejected();

        const token = rng.randomTokenHex(32);
        const nowMs = clock.nowMs();
        await store.insertMagicLink({
          tokenHash: await cryptoAdapter.sha256Hex(token),
          email: normalizeReviewEmail(email),
          createdAtMs: nowMs,
          expiresAtMs: nowMs + REVIEW_CODE_LINK_TTL_MS,
          consumedAtMs: null,
        });
        const result = await authService.verifyMagicLink(token);
        if (!result.ok) return rejected();
        if (result.value.createdUser) emit("account_created", result.value.user.id);
        emit("auth_signed_in", result.value.user.id, { method: "review_code" });

        const maxAgeSeconds = Math.max(
          60,
          Math.floor((result.value.session.expiresAtMs - Date.now()) / 1000),
        );
        const headers = new Headers();
        headers.set("set-cookie", buildSessionCookie(result.value.session.id, maxAgeSeconds, isHttps));
        return jsonResponse(
          { ok: true, user: result.value.user, session: result.value.session, createdUser: result.value.createdUser },
          200,
          headers,
        );
      }

      if (pathname === "/api/auth/magic-link" && method === "POST") {
        const body = await parseJsonObject(request);
        const email = typeof body?.["email"] === "string" ? body["email"] : "";
        const intent = isMagicLinkIntent(body?.intent) ? body.intent : undefined;
        if (intent === "enterprise" && (!env.USER_POOL_DO || !enterpriseReady(env))) {
          return jsonResponse({ ok: false, error: { code: "BOOKING_UNAVAILABLE",
            message: "Booking email is unavailable. Try again later or sign in from your account." } }, 503);
        }
        const result = await authService.requestMagicLink(email, intent);
        if (!result.ok) {
          return jsonResponse(
            { ok: false, error: result.error },
            mapErrorStatus(result.error.code),
          );
        }

        const payload: Record<string, unknown> = {
          ok: true,
          message:
            config.authMode === "dev"
              ? "Magic link created in dev mode."
              : "If that address is valid, a sign-in link has been sent.",
          expiresAtMs: result.value.expiresAtMs,
        };
        if (result.value.devToken && result.value.devMagicLinkUrl) {
          payload["devPreview"] = {
            token: result.value.devToken,
            verifyUrl: result.value.devMagicLinkUrl,
            expiresAtMs: result.value.expiresAtMs,
          };
        }
        return jsonResponse(payload, 200);
      }

      // A GET never signs anyone in (a link or image on another site could
      // otherwise log a browser into someone else's account). Old links land
      // on the sign-in page, which verifies the token with a same-origin POST.
      if (pathname === "/api/auth/verify" && (method === "GET" || method === "HEAD")) {
        const token = url.searchParams.get("token") ?? "";
        const target = new URL("/auth/verify", url.origin);
        if (token) target.searchParams.set("token", token);
        return new Response(null, { status: 303, headers: { location: target.pathname + target.search, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
      }

      if (pathname === "/api/auth/verify" && method === "POST") {
        const body = await parseJsonObject(request);
        const token = typeof body?.["token"] === "string" ? body["token"] : "";

        const result = await authService.verifyMagicLink(token);
        if (!result.ok) {
          return jsonResponse(
            { ok: false, error: result.error },
            mapErrorStatus(result.error.code),
          );
        }
        if (result.value.createdUser) emit("account_created", result.value.user.id);
        emit("auth_signed_in", result.value.user.id, { method: "magic_link" });

        // Only the consumed token can carry a request through verification.
        // Preserve the session if booking fails. The account page offers a retry.
        const { intent } = result.value;
        if (intent === "enterprise") {
          try {
            const response = await updateBooking(result.value.user, { action: "request" });
            await response.body?.cancel();
          } catch {
            console.warn(JSON.stringify({ event: "enterprise_call_request_failed" }));
          }
        }

        const maxAgeSeconds = Math.max(
          60,
          Math.floor((result.value.session.expiresAtMs - Date.now()) / 1000),
        );
        const headers = new Headers();
        headers.set(
          "set-cookie",
          buildSessionCookie(result.value.session.id, maxAgeSeconds, isHttps),
        );

        return jsonResponse(
          {
            ok: true,
            user: result.value.user,
            session: result.value.session,
            createdUser: result.value.createdUser,
            ...(intent ? { intent } : {}),
          },
          200,
          headers,
        );
      }

      if (pathname === "/api/auth/session" && method === "GET") {
        const sessionId = readCookie(request, SESSION_COOKIE_NAME);
        if (!sessionId) {
          return jsonResponse({
            authenticated: false,
            authMode: config.authMode,
            user: null,
            session: null,
            passkeys: [],
          });
        }

        const result = await authService.getSessionUser(sessionId);
        if (!result.ok) {
          return jsonResponse({
            authenticated: false,
            authMode: config.authMode,
            user: null,
            session: null,
            passkeys: [],
          });
        }

        const passkeys = (await store.listPasskeysByAccount(result.value.user.id)).map((pk) => ({
          credentialId: pk.credentialId,
          label: pk.label,
          counter: pk.counter,
          createdAtMs: pk.createdAtMs,
          lastUsedAtMs: pk.lastUsedAtMs,
          // Passkeys registered before WebAuthn verification cannot sign in.
          verified: typeof pk.verifiedAtMs === "number",
        }));
        return jsonResponse({
          authenticated: true,
          authMode: config.authMode,
          user: result.value.user,
          session: result.value.session,
          passkeys,
        });
      }

      if (pathname === "/api/auth/logout" && method === "POST") {
        const sessionId = readCookie(request, SESSION_COOKIE_NAME);
        if (sessionId) {
          await authService.revokeSession(sessionId);
        }
        const headers = new Headers();
        headers.set("set-cookie", buildClearSessionCookie(isHttps));
        return jsonResponse({ ok: true }, 200, headers);
      }

      const passkeySessionUser = async () => {
        const sessionId = readCookie(request, SESSION_COOKIE_NAME);
        if (!sessionId) return null;
        const sessionResult = await authService.getSessionUser(sessionId);
        return sessionResult.ok ? sessionResult.value.user : null;
      };
      // Passkey failures share one answer; the specific reason is logged, never returned.
      const passkeyFailure = (
        ceremony: "registration" | "sign_in",
        error: { readonly code: string; readonly message: string },
      ): Response => {
        console.warn(JSON.stringify({ event: `passkey_${ceremony}_failed`, code: error.code, reason: error.message }));
        if (ceremony === "registration" && error.code === "PASSKEY_ALREADY_REGISTERED") {
          return jsonResponse({ ok: false, error }, 409);
        }
        return ceremony === "sign_in"
          ? jsonResponse({ ok: false, error: { code: "PASSKEY_SIGN_IN_FAILED", message: "Passkey sign-in failed. Try again, or use an email sign-in link." } }, 401)
          : jsonResponse({ ok: false, error: { code: "PASSKEY_REGISTRATION_FAILED", message: "The passkey could not be added. Try again." } }, 400);
      };
      const passkeySignInRequired = () =>
        jsonResponse(
          { ok: false, error: { code: "SESSION_NOT_FOUND", message: "Sign in before registering a passkey." } },
          401,
        );

      if (pathname === "/api/auth/passkey/register/options" && method === "POST") {
        const user = await passkeySessionUser();
        if (!user) return passkeySignInRequired();
        const options = await authService.beginPasskeyRegistration(user.id);
        if (!options.ok) {
          return jsonResponse({ ok: false, error: options.error }, mapErrorStatus(options.error.code));
        }
        return jsonResponse({ ok: true, options: options.value });
      }

      if (pathname === "/api/auth/passkey/register" && method === "POST") {
        const user = await passkeySessionUser();
        if (!user) return passkeySignInRequired();
        const body = await parseJsonObject(request);
        const label = typeof body?.["label"] === "string" ? body["label"] : "Passkey";
        const registered = await authService.finishPasskeyRegistration(user.id, body?.["credential"], label);
        if (!registered.ok) return passkeyFailure("registration", registered.error);
        return jsonResponse(
          {
            ok: true,
            passkey: {
              credentialId: registered.value.credentialId,
              label: registered.value.label,
              createdAtMs: registered.value.createdAtMs,
              verified: true,
            },
          },
          201,
        );
      }

      if (pathname === "/api/auth/passkey/authenticate/options" && method === "POST") {
        const options = await authService.beginPasskeySignIn();
        if (!options.ok) {
          return jsonResponse({ ok: false, error: options.error }, mapErrorStatus(options.error.code));
        }
        return jsonResponse({ ok: true, options: options.value });
      }

      if (pathname === "/api/auth/passkey/verify" && method === "POST") {
        const body = await parseJsonObject(request);
        const verified = await authService.finishPasskeySignIn(body?.["credential"]);
        if (!verified.ok) return passkeyFailure("sign_in", verified.error);

        // The new session replaces any session this browser already had.
        const replacedSessionId = readCookie(request, SESSION_COOKIE_NAME);
        if (replacedSessionId && replacedSessionId !== verified.value.session.id) {
          await authService.revokeSession(replacedSessionId);
        }
        emit("auth_signed_in", verified.value.user.id, { method: "passkey" });

        const maxAgeSeconds = Math.max(
          60,
          Math.floor((verified.value.session.expiresAtMs - Date.now()) / 1000),
        );
        const headers = new Headers();
        headers.set(
          "set-cookie",
          buildSessionCookie(verified.value.session.id, maxAgeSeconds, isHttps),
        );

        return jsonResponse(
          {
            ok: true,
            user: verified.value.user,
            session: verified.value.session,
            passkey: { credentialId: verified.value.passkey.credentialId, label: verified.value.passkey.label },
          },
          200,
          headers,
        );
      }

      return jsonResponse(
        { ok: false, error: { code: "INVALID_TOKEN", message: "Unknown auth endpoint." } },
        404,
      );
    }

    // 4. Stripe Billing API Routes
    if (pathname.startsWith("/api/billing/")) {
      const { config, authStore, billingStore, clock, getSessionUser, authenticateAny, unauthorized } =
        await createApiContext();
      const monthlyPriceId = env.STRIPE_PRICE_ID?.trim();
      const priceIds = monthlyPriceId
        ? { monthly: monthlyPriceId, annual: env.STRIPE_PRICE_ID_ANNUAL?.trim() || null }
        : null;

      // Public plan list for the pricing page. Amounts come from Stripe Prices
      // through the per-isolate cache, so visitors never trigger a Stripe call each.
      if (pathname === "/api/billing/plans" && method === "GET") {
        const plans = await listBillingPlans({ secretKey: env.STRIPE_SECRET_KEY?.trim(), priceIds, nowMs: clock.nowMs(), fetchImpl: env.__fetchImpl });
        return jsonResponse({ ok: true, plans }, 200, { "cache-control": "public, max-age=300" });
      }

      if (pathname === "/api/billing/status" && method === "GET") {
        const actor = await authenticateAny();
        if (!actor) return unauthorized();

        const nowMs = clock.nowMs();
        const sub = await billingStore.getSubscriptionByAccountId(actor.accountId);
        const reviewAccount = !isEntitled(sub, nowMs) &&
          (await isReviewAccount(actor.accountId, authStore, actor.user?.email));
        const status = reviewAccount ? "active" : (sub?.status ?? "inactive");
        const entitled = reviewAccount || isEntitled(sub, nowMs);
        // "pro" only while entitled, so no client can read a lapsed plan as access.
        const plan = entitled ? "pro" : "free";
        const secretKey = env.STRIPE_SECRET_KEY?.trim();
        const configured = Boolean(secretKey && priceIds);
        // Never block account status on Stripe: both lookups answer from their
        // caches after one short wait, in parallel.
        const waitUntil = ctx ? (p: Promise<unknown>) => ctx.waitUntil(p) : undefined;
        const email = actor.user?.email;
        // Same rule as checkout: no trial for an email that already subscribed
        // (for example under a deleted account). Unknown in time means no trial.
        const [plans, hadSubscription] = await Promise.all([
          listBillingPlans({ secretKey, priceIds, nowMs, fetchImpl: env.__fetchImpl, timeoutMs: BILLING_STATUS_PRICE_TIMEOUT_MS, waitUntil }),
          configured && secretKey && email && !reviewAccount && isTrialEligible(sub)
            ? cachedEmailTrialHistory({ secretKey, email, nowMs, fetchImpl: env.__fetchImpl, timeoutMs: BILLING_STATUS_PRICE_TIMEOUT_MS, waitUntil })
            : Promise.resolve(true),
        ]);
        const monthly = plans.find((p) => p.id === "monthly");
        const trialEligible = hadSubscription === false;

        return jsonResponse({
          plan,
          status,
          active: entitled,
          currentPeriodEndMs: sub?.currentPeriodEndMs ?? null,
          cancelAtPeriodEnd: sub?.cancelAtPeriodEnd ?? false,
          // Kept for older clients; derived from the Stripe monthly price.
          priceMonthlyUsd: monthly && monthly.currency === "usd" ? monthly.amountCents / 100 : null,
          configured,
          trialEligible,
          trialEndsAtMs: status === "trialing" ? (sub?.trialEndsAtMs ?? null) : null,
          interval: sub?.billingInterval ?? null,
          graceEndsAtMs: graceEndsAtMs(sub),
          plans,
        });
      }

      if (pathname === "/api/billing/checkout" && method === "POST") {
        const user = await getSessionUser();
        if (!user) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to subscribe." } },
            401,
          );
        }

        if (isAppReviewEmail(appReview, user.email)) return reviewAccountBilling();

        const secretKey = env.STRIPE_SECRET_KEY?.trim();
        if (!secretKey || !priceIds) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "BILLING_NOT_CONFIGURED",
                message: "Stripe billing is not configured on this environment.",
              },
            },
            503,
          );
        }

        const checkoutBody = await parseJsonObject(request);
        const requestedPlan = checkoutBody?.["plan"] ?? "monthly";
        if (requestedPlan !== "monthly" && requestedPlan !== "annual") {
          return jsonResponse({ ok: false, error: { code: "INVALID_PLAN", message: "plan must be monthly or annual." } }, 400);
        }
        if (requestedPlan === "annual" && !priceIds.annual) {
          return jsonResponse({ ok: false, error: { code: "PLAN_UNAVAILABLE", message: "The annual plan is not available." } }, 400);
        }
        if (!env.USER_POOL_DO) return jsonResponse({ ok: false, error: { code: "RELAY_UNAVAILABLE" } }, 503);
        const stub = env.USER_POOL_DO.get(env.USER_POOL_DO.idFromName(user.id));
        return stub.fetch(new Request("https://relay.internal/internal/checkout", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-vapor-account-id": user.id,
            "x-vapor-app-origin": config.appOrigin,
          },
          body: JSON.stringify({ email: user.email, plan: requestedPlan }),
        }));
      }

      if (pathname === "/api/billing/portal" && method === "POST") {
        const user = await getSessionUser();
        if (!user) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to manage billing." } },
            401,
          );
        }
        if (isAppReviewEmail(appReview, user.email)) return reviewAccountBilling();

        const secretKey = env.STRIPE_SECRET_KEY?.trim();
        if (!secretKey) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "BILLING_NOT_CONFIGURED",
                message: "Stripe billing is not configured on this environment.",
              },
            },
            503,
          );
        }

        const sub = await billingStore.getSubscriptionByAccountId(user.id);
        if (!sub?.stripeCustomerId) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "NO_BILLING_ACCOUNT",
                message: "No Stripe billing profile exists for this account yet.",
              },
            },
            400,
          );
        }

        const portalRes = await createStripePortalSession({
          secretKey,
          customerId: sub.stripeCustomerId,
          appOrigin: config.appOrigin,
          portalConfigId: env.STRIPE_PORTAL_CONFIG_ID,
          fetchImpl: env.__fetchImpl,
        });
        if (!portalRes.ok) {
          return jsonResponse(
            { ok: false, error: { code: "STRIPE_ERROR", message: portalRes.error.message } },
            502,
          );
        }

        return jsonResponse({ ok: true, url: portalRes.url });
      }

      if (pathname === "/api/billing/webhook" && method === "POST") {
        const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim();
        if (!webhookSecret) {
          return jsonResponse(
            {
              ok: false,
              error: {
                code: "WEBHOOK_NOT_CONFIGURED",
                message: "Stripe webhook secret is not configured.",
              },
            },
            503,
          );
        }

        const rawBody = await request.text();
        const sigHeader = request.headers.get("stripe-signature");
        const valid = await verifyStripeWebhookSignature(
          rawBody,
          sigHeader,
          webhookSecret,
          Math.floor(clock.nowMs() / 1000),
        );
        if (!valid) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_SIGNATURE", message: "Invalid Stripe signature." } },
            400,
          );
        }

        let event: StripeWebhookEvent;
        try {
          event = JSON.parse(rawBody) as StripeWebhookEvent;
        } catch {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_JSON", message: "Malformed webhook JSON." } },
            400,
          );
        }

        if (!event || typeof event.id !== "string" || typeof event.type !== "string" ||
            !Number.isSafeInteger(event.created) || event.created <= 0) {
          return jsonResponse({ ok: false, error: { code: "INVALID_EVENT", message: "Invalid Stripe event." } }, 400);
        }
        if (!env.STRIPE_SECRET_KEY?.trim() || !priceIds) {
          return jsonResponse({ ok: false, error: { code: "BILLING_NOT_CONFIGURED" } }, 503);
        }
        const accountId = await getStripeEventAccountId(event, billingStore);
        if (!accountId) return jsonResponse({ ok: true, received: true, handled: false });
        if (!env.USER_POOL_DO) return jsonResponse({ ok: false, error: { code: "RELAY_UNAVAILABLE" } }, 503);
        const stub = env.USER_POOL_DO.get(env.USER_POOL_DO.idFromName(accountId));
        return stub.fetch(new Request("https://relay.internal/internal/reconcile", {
          method: "POST", headers: { "content-type": "application/json", "x-vapor-account-id": accountId },
          body: JSON.stringify(event),
        }));
      }

      return jsonResponse(
        { ok: false, error: { code: "NOT_FOUND", message: "Unknown billing endpoint." } },
        404,
      );
    }

    if (pathname === IPHONE_BETA_API && (method === "GET" || method === "POST")) {
      const { getSessionUser, unauthorized, clock } = await createApiContext();
      const id = readCookie(request, SESSION_COOKIE_NAME);
      if (!id || request.headers.has("authorization")) return unauthorized();
      const unavailable = () => jsonResponse({ ok: false, error: { code: "BETA_UNAVAILABLE" } }, 503);
      if (!env.DB) return unavailable();
      try {
        const user = await getSessionUser();
        if (!user) return unauthorized();
        const action = method === "POST" ? parseIPhoneBetaAction(await parseJsonObject(request)) : undefined;
        if (action === null) return jsonResponse({ ok: false, error: { code: "INVALID_ACTION" } }, 400);
        const expected = action?.userId ?? request.headers.get("x-vapor-user-id");
        if (expected !== user.id) {
          return jsonResponse({ ok: false, error: { code: "SESSION_CHANGED" } }, 409);
        }
        const status = await iphoneBeta(env.DB, { id, userId: user.id }, clock.nowMs(), action);
        return status ? jsonResponse(status) : unauthorized();
      } catch {
        return unavailable();
      }
    }

    if (pathname === "/api/account/enterprise" && (method === "GET" || method === "POST")) {
      const { getSessionUser, unauthorized, clock } = await createApiContext();
      const user = await getSessionUser();
      if (!user) return unauthorized();
      if (method === "GET") {
        if (!env.USER_POOL_DO || !enterpriseReady(env) || isAppReviewEmail(appReview, user.email)) {
          return jsonResponse({ state: "unavailable" });
        }
        const row = await enterpriseCalls(env.DB, user.id).read();
        return jsonResponse(enterpriseStatus(row, clock.nowMs()));
      }
      const body = await parseJsonObject(request);
      const action = parseEnterpriseAction(body);
      if (!action || body?.accountId !== user.id) {
        return jsonResponse({ state: "unavailable" }, 400);
      }
      return updateBooking(user, action);
    }

    // 4b. Account deletion (session cookie or device bearer token)
    if (pathname === "/api/account" && method === "DELETE") {
      const { authStore, authenticateAny, unauthorized } = await createApiContext();
      const actor = await authenticateAny();
      if (!actor) return unauthorized();
      const user = actor.user ?? (await authStore.getUserById(actor.accountId));
      if (!user) return unauthorized();
      const body = await parseJsonObject(request);
      const confirm = typeof body?.["confirm"] === "string" ? body["confirm"].trim().toLowerCase() : "";
      if (!confirm || confirm !== user.email.toLowerCase()) {
        return jsonResponse(
          { ok: false, error: { code: "CONFIRMATION_MISMATCH", message: "Type your account email to confirm deletion." } },
          400,
        );
      }
      if (!env.USER_POOL_DO) {
        return jsonResponse({ ok: false, error: { code: "RELAY_UNAVAILABLE", message: "Account deletion is unavailable here." } }, 503);
      }
      const stub = env.USER_POOL_DO.get(env.USER_POOL_DO.idFromName(user.id));
      const deletion = await stub.fetch(new Request("https://relay.internal/internal/delete-account", {
        method: "POST",
        headers: { "content-type": "application/json", "x-vapor-account-id": user.id },
        body: JSON.stringify({ email: user.email }),
      }));
      if (!deletion.ok) return deletion;
      const nowMs = env.__clock?.nowMs() ?? Date.now();
      if (ctx) {
        // Delete the analytics person first, then record the deletion without re-creating it.
        ctx.waitUntil((async () => {
          await deletePostHogPerson(env, user.id, env.__fetchImpl);
          captureServerEvent(env, ctx, "account_deleted", user.id, {}, {
            nowMs, fetchImpl: env.__fetchImpl, withoutPersonProfile: true,
          });
        })());
      }
      const headers = new Headers();
      headers.set("set-cookie", buildClearSessionCookie(isHttps));
      return jsonResponse({ ok: true }, 200, headers);
    }

    // 5. Device Auth & Device Management Routes
    if (pathname.startsWith("/api/device/") || pathname === "/api/devices" || pathname.startsWith("/api/devices/")) {
      const {
        config,
        authStore,
        billingStore,
        cryptoAdapter,
        rng,
        clock,
        getSessionUser,
        getBearerDevice,
        authenticateAny,
        unauthorized,
      } = await createApiContext();

      if (pathname === "/api/device/start" && method === "POST") {
        const body = await parseJsonObject(request);
        const deviceName =
          typeof body?.["deviceName"] === "string" ? body["deviceName"].trim() : "";
        const kind =
          typeof body?.["kind"] === "string" ? body["kind"].trim().toLowerCase() : "";
        const hostId =
          typeof body?.["hostId"] === "string" && body["hostId"].trim().length > 0
            ? body["hostId"].trim().slice(0, 128)
            : null;

        if (!deviceName || deviceName.length > 120) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_DEVICE_NAME", message: "deviceName is required (1-120 chars)." } },
            400,
          );
        }
        if (!kind || kind.length > 32) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_DEVICE_KIND", message: "kind is required (e.g. mac, ios, cli)." } },
            400,
          );
        }

        const nowMs = clock.nowMs();
        const expiresAtMs = nowMs + DEVICE_CODE_TTL_MS;
        const deviceCode = rng.randomTokenHex(32);
        const deviceCodeHash = await cryptoAdapter.sha256Hex(deviceCode);
        const userCode = generateUserCode(rng);

        await billingStore.insertDeviceAuthCode({
          deviceCodeHash,
          userCode,
          deviceName,
          deviceKind: kind,
          hostId,
          accountId: null,
          status: "pending",
          createdAtMs: nowMs,
          expiresAtMs,
        });

        const origin = config.appOrigin.replace(/\/+$/, "");
        return jsonResponse({
          ok: true,
          deviceCode,
          userCode,
          verificationUrl: `${origin}/device?code=${encodeURIComponent(userCode)}`,
          expiresAtMs,
          intervalSecs: 3,
        });
      }

      if (pathname === "/api/device/approve" && method === "POST") {
        const user = await getSessionUser();
        if (!user) {
          return jsonResponse(
            { ok: false, error: { code: "UNAUTHORIZED", message: "Sign in to approve a device." } },
            401,
          );
        }

        const body = await parseJsonObject(request);
        const rawCode =
          typeof body?.["userCode"] === "string" ? body["userCode"] : "";
        const normalized = normalizeUserCode(rawCode);
        if (!normalized) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_USER_CODE", message: "Enter a valid 8-character code (XXXX-XXXX)." } },
            400,
          );
        }

        const result = await billingStore.approveDeviceAuthCode(
          normalized,
          user.id,
          clock.nowMs(),
        );
        if (!result.ok) {
          const status =
            result.reason === "NOT_FOUND"
              ? 404
              : result.reason === "EXPIRED"
                ? 410
                : 409;
          return jsonResponse(
            { ok: false, error: { code: result.reason, message: `Device code is ${result.reason.toLowerCase()}.` } },
            status,
          );
        }

        return jsonResponse({
          ok: true,
          device: {
            name: result.record.deviceName,
            kind: result.record.deviceKind,
            hostId: result.record.hostId,
          },
        });
      }

      if (pathname === "/api/device/poll" && method === "POST") {
        const body = await parseJsonObject(request);
        const deviceCode =
          typeof body?.["deviceCode"] === "string" ? body["deviceCode"].trim() : "";
        if (!deviceCode) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_DEVICE_CODE", message: "deviceCode is required." } },
            400,
          );
        }

        const nowMs = clock.nowMs();
        const hash = await cryptoAdapter.sha256Hex(deviceCode);
        const token = `vpt_${rng.randomTokenHex(32)}`;
        const tokenHash = await cryptoAdapter.sha256Hex(token);
        const consumed = await billingStore.redeemDeviceAuthCode(hash, rng.randomId("dev"), tokenHash, nowMs);

        if (!consumed.ok) {
          if (consumed.reason === "PENDING") {
            return jsonResponse({ ok: true, status: "pending" });
          }
          const status =
            consumed.reason === "NOT_FOUND"
              ? 404
              : 410;
          return jsonResponse(
            { ok: false, error: { code: consumed.reason, message: `Device code is ${consumed.reason.toLowerCase()}.` } },
            status,
          );
        }

        const deviceRecord = consumed.device;
        const accountId = deviceRecord.accountId;

        const [user, sub] = await Promise.all([
          authStore.getUserById(accountId),
          billingStore.getSubscriptionByAccountId(accountId),
        ]);
        const subActive = isEntitled(sub, nowMs) || isAppReviewEmail(appReview, user?.email);
        const subStatus = isEntitled(sub, nowMs) || !subActive ? (sub?.status ?? "inactive") : "active";
        const subPlan = subActive ? "pro" : "free";
        emit("device_paired", accountId, { kind: telemetryDeviceKind(deviceRecord.kind) });

        return jsonResponse({
          ok: true,
          status: "approved",
          token,
          device: {
            id: deviceRecord.id,
            name: deviceRecord.name,
            kind: deviceRecord.kind,
            hostId: deviceRecord.hostId,
          },
          user: {
            id: accountId,
            email: user?.email ?? "",
          },
          subscription: {
            active: subActive,
            plan: subPlan,
            status: subStatus,
          },
        });
      }

      if (pathname === "/api/devices" && method === "GET") {
        const actor = await authenticateAny();
        if (!actor) return unauthorized();

        const nowMs = clock.nowMs();
        const list = await billingStore.listActiveDevicesByAccount(actor.accountId);
        return jsonResponse({
          ok: true,
          devices: list.filter((d) => isDeviceTokenLive(d, nowMs)).map(toPublicDeviceView),
        });
      }

      if (pathname === "/api/devices/push-token" && method === "POST") {
        const device = await getBearerDevice();
        if (!device) return unauthorized("Valid device Bearer token required.");

        // spec[impl vapor-pro.hosted.required+2]
        // Push alerts are a Vapor Pro feature.
        const pushSub = await billingStore.getSubscriptionByAccountId(device.accountId);
        if (!isEntitled(pushSub, clock.nowMs()) && !relayDevBypass(config.authMode) &&
            !(await isReviewAccount(device.accountId, authStore))) {
          return subscriptionRequired(config.appOrigin, "Vapor Pro is required for push alerts.");
        }

        const body = await parseJsonObject(request);
        const apnsToken =
          typeof body?.["apnsToken"] === "string" ? body["apnsToken"].trim() : "";
        const rawEnv =
          typeof body?.["environment"] === "string"
            ? body["environment"].trim().toLowerCase()
            : "production";

        if (!APNS_TOKEN_RE.test(apnsToken)) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_APNS_TOKEN", message: "apnsToken must be a valid hex string." } },
            400,
          );
        }
        if (rawEnv !== "production" && rawEnv !== "sandbox") {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_ENVIRONMENT", message: "environment must be 'production' or 'sandbox'." } },
            400,
          );
        }

        await billingStore.updateDevicePushToken(
          device.id,
          device.accountId,
          apnsToken.toLowerCase(),
          rawEnv,
          clock.nowMs(),
        );

        return jsonResponse({
          ok: true,
          deviceId: device.id,
          environment: rawEnv,
        });
      }

      if (pathname === "/api/device/current" && method === "GET") {
        const device = await getBearerDevice();
        if (!device) return unauthorized();
        const user = await authStore.getUserById(device.accountId);
        return jsonResponse({ ok: true, device: toPublicDeviceView(device), user: { id: device.accountId, email: user?.email ?? "" } });
      }

      if (pathname === "/api/device/current" && method === "DELETE") {
        const device = await getBearerDevice();
        if (!device) return unauthorized();
        await billingStore.revokeDevice(device.id, device.accountId, clock.nowMs());
        await revalidateRelay(device.accountId);
        return jsonResponse({ ok: true, id: device.id });
      }

      const deleteDeviceMatch = pathname.match(/^\/api\/devices\/([^/]+)$/);
      if (deleteDeviceMatch && method === "DELETE") {
        const actor = await authenticateAny();
        if (!actor) return unauthorized();

        const deviceId = decodeURIComponent(deleteDeviceMatch[1]!);
        const revoked = await billingStore.revokeDevice(
          deviceId,
          actor.accountId,
          clock.nowMs(),
        );
        if (!revoked) {
          return jsonResponse(
            { ok: false, error: { code: "DEVICE_NOT_FOUND", message: "Device not found." } },
            404,
          );
        }

        await revalidateRelay(actor.accountId);
        return jsonResponse({ ok: true, id: deviceId });
      }

      return jsonResponse(
        { ok: false, error: { code: "NOT_FOUND", message: "Unknown device endpoint." } },
        404,
      );
    }

    // 6. Cloud Relay API & WebSocket Routes (Durable Object: UserPoolDO)
    // spec[impl vapor-pro.hosted.required+2]
    if (pathname.startsWith("/api/relay/")) {
      const { config, authStore, billingStore, clock, getBearerDevice, unauthorized } = await createApiContext();
      const syncRoute = pathname.startsWith("/api/relay/v1/sync/") || pathname.startsWith("/api/relay/v1/blobs/");
      const device = await getBearerDevice();
      if (!device) return unauthorized("Valid device Bearer token required.");

      if (pathname === "/api/relay/v2/browser-view" && (device.kind !== "ios" || device.hostId !== null)) {
        return jsonResponse({ kind: "unavailable" }, 403);
      }
      if (pathname === "/api/relay/agent/ws") {
        if (!["mac", "host", "linux", "cli"].includes(device.kind) || !agentHostId(url.searchParams, device.hostId)) {
          return jsonResponse({ ok: false, error: { code: "HOST_IDENTITY_MISMATCH", message: "This device is not authorized for that host." } }, 403);
        }
      }

      if (!syncRoute) {
        const sub = await billingStore.getSubscriptionByAccountId(device.accountId);
        if (!isEntitled(sub, clock.nowMs()) && !relayDevBypass(config.authMode) &&
            !(await isReviewAccount(device.accountId, authStore))) {
          return subscriptionRequired(config.appOrigin, "Vapor Pro is required for Cloud Relay.");
        }
      }

      if (!env.USER_POOL_DO) {
        return jsonResponse(
          {
            ok: false,
            error: {
              code: "RELAY_UNAVAILABLE",
              message: "Cloud Relay Durable Object binding is not configured.",
            },
          },
          503,
        );
      }

      const doId = env.USER_POOL_DO.idFromName(device.accountId);
      const stub = env.USER_POOL_DO.get(doId);
      const forwardHeaders = new Headers(request.headers);
      forwardHeaders.set("x-vapor-account-id", device.accountId);
      forwardHeaders.set("x-vapor-device-id", device.id);
      forwardHeaders.set("x-vapor-host-id", device.hostId ?? "");
      forwardHeaders.delete("authorization");

      const forwarded = new Request(request, { headers: forwardHeaders });
      return stub.fetch(forwarded);
    }

    // 7. Static Assets + SPA Fallback (resolve prerendered folder indexes directly to avoid 307 trailing-slash redirects)
    if (env.ASSETS) {
      const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
      const isHashedAsset = pathname.startsWith("/assets/");
      const isNoindexHtml = PRERENDERED_NOINDEX_ROUTES.has(cleanPath);
      const isPrerenderedHtml =
        (method === "GET" || method === "HEAD") &&
        (mdTwin !== null || isNoindexHtml);
      const assetTarget = isPrerenderedHtml
        ? new URL(cleanPath === "/" ? "/" : `${cleanPath}/`, url.origin)
        : isRead && SPA_SHELL_PATHS.has(cleanPath) ? new URL("/", url.origin) : request;
      const assetRes = await env.ASSETS.fetch(assetTarget);
      if (isRead && assetRes.status === 404 && isPageRequest(request, pathname)) {
        return servePageNotFound(url, method, env.ASSETS);
      }
      const contentType = assetRes.headers.get("content-type") ?? "";
      // Never serve an HTML SPA fallback for a missing hashed JS/CSS chunk — return a clean uncached 404.
      if (isHashedAsset && (!assetRes.ok || contentType.includes("text/html"))) {
        return new Response("Asset Not Found", {
          status: 404,
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "no-store",
          },
        });
      }
      const isHtml = contentType.includes("text/html");
      if (!mdTwin && !isNoindexHtml && !isHtml) return assetRes;
      const headers = new Headers(assetRes.headers);
      if (isHtml) {
        // Always revalidate HTML shells so deploys never serve stale index.html pointing at replaced chunk hashes.
        headers.set("cache-control", "no-cache, must-revalidate");
      }
      if (mdTwin) {
        headers.set("vary", "Accept");
        headers.set("content-signal", CONTENT_SIGNAL);
        headers.append("link", `<${mdTwin}>; rel="alternate"; type="text/markdown"`);
      }
      if (isNoindexHtml) {
        headers.set("x-robots-tag", "noindex, nofollow");
      } else if (mirrorHost && isHtml && (method === "GET" || method === "HEAD")) {
        const canonicalPath = cleanPath === "/docs" ? "/docs/getting-started"
          : cleanPath === "/vlint/docs" ? "/vlint/docs/quickstart" : cleanPath;
        headers.append("link", `<${SITE_META.url}${canonicalPath}>; rel="canonical"`);
      }
      if (cleanPath === "/workflows" && isHtml && FACETS.some(([field]) => url.searchParams.has(field))) {
        headers.delete("content-length");
        headers.delete("content-encoding");
        headers.delete("etag");
        const html = method === "HEAD" ? null : applyWorkflowFilters(await assetRes.text(), url.searchParams);
        return new Response(html, { status: assetRes.status, headers });
      }
      return new Response(method === "HEAD" ? null : assetRes.body, {
        status: assetRes.status,
        headers,
      });
    }

    if (isRead && isPageRequest(request, pathname)) return servePageNotFound(url, method);
    return new Response(method === "HEAD" ? null : "Not Found", { status: 404 });
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx?: WaitUntilContext): Promise<Response> {
    try {
      return await handleFetch(request, env, ctx);
    } catch (error) {
      let pathname = "/other";
      try {
        pathname = new URL(request.url).pathname;
      } catch {
        // Ignore malformed URLs during error logging.
      }
      logWorkerError("fetch", error, { method: request.method.toUpperCase(), pathname });
      if (pathname.startsWith("/api/")) {
        return jsonResponse({ ok: false, error: { code: "INTERNAL_ERROR", message: "Internal server error." } }, 500);
      }
      return new Response(request.method.toUpperCase() === "HEAD" ? null : "Internal Server Error", {
        status: 500,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }
  },

  async scheduled(controller: { readonly cron: string; readonly scheduledTime: number }, env: WorkerEnv): Promise<void> {
    try {
      await runScheduled(controller, env);
    } catch (error) {
      logWorkerError("scheduled", error, { cron: controller.cron });
      throw error;
    }
  },
};
