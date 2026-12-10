// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * ra visual & user-journey configuration for https://vapor.town.
 *
 * Build, then start the fixture server:
 *   npm run build
 *   node scripts/serve-cloud-journeys.mjs
 * Check its printed loopback address:
 *   ra check --url http://127.0.0.1:PORT
 * VAPOR_URL may also point to that externally owned server.
 *
 * Or against the live production deployment:
 *   ra check --url https://vapor.town
 */
import { assertReadableOverlay, assertViewport } from "./scripts/navigation-assertions.mjs";
import { defineConfig } from "@hraness/ra";

const appOrigin = process.env.VAPOR_URL;

export default defineConfig({
  ...(appOrigin ? { app: { url: appOrigin } } : {}),
  timeout: 60000,
  views: ["1728x1080", "desktop", "phone", "phone.dark", "narrow"],
  world: {
    block: ["static.cloudflareinsights.com", "us.i.posthog.com"],
    replies: {
      "GET /api/health": {
        json: { status: "ok", service: "vaportown", timestamp: "2026-12-04T00:00:00.000Z" },
      },
      "GET /api/auth/session": { json: { authenticated: false, authMode: "live", user: null, session: null, passkeys: [] } },
      "GET /api/auth/me": {
        status: 401,
        json: { ok: false, error: "UNAUTHORIZED" },
      },
      "POST /api/analytics": {
        status: 204,
      },
      "GET /api/analytics/config": { json: { enabled: false } },
      "GET /api/weather": { json: { status: "unavailable", reason: "closed-world" } },
      "GET /api/trail/badge.svg": {
        type: "image/svg+xml; charset=utf-8",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="24"><rect width="220" height="24" rx="4" fill="#141414"/><text x="12" y="16" fill="#f2f2f0" font-family="monospace" font-size="11">vapor trail</text></svg>',
      },
      "GET /api/agents-md/badge.svg": {
        type: "image/svg+xml; charset=utf-8",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="24"><rect width="220" height="24" rx="4" fill="#141414"/><text x="12" y="16" fill="#f2f2f0" font-family="monospace" font-size="11">AGENTS.md</text></svg>',
      },
    },
  },
  states: {
    home: "/",
    pricing: "/pricing",
    "pricing-canceled": "/pricing?checkout=canceled",
    account: "/account",
    "account-active": {
      url: "/account?checkout=success",
      ready: ".status-banner-icon",
      world: {
        replies: {
          "GET /api/auth/session": {
            json: {
              authenticated: true,
              authMode: "live",
              user: { id: "u1", email: "pro@vapor.town" },
              session: null,
              passkeys: [],
            },
          },
          "GET /api/billing/status": {
            json: {
              plan: "pro",
              status: "active",
              active: true,
              currentPeriodEndMs: null,
              cancelAtPeriodEnd: false,
              priceMonthlyUsd: 10,
              configured: true,
            },
          },
          "GET /api/devices": {
            json: { devices: [] },
          },
        },
      },
    },
    device: "/device?code=ABCD-EFGH",
    "device-approved": {
      url: "/device?code=BKH8-4E7S",
      ready: "#device-code",
      world: {
        replies: {
          "GET /api/auth/session": {
            json: {
              authenticated: true,
              authMode: "live",
              user: { id: "u1", email: "pro@vapor.town" },
              session: null,
              passkeys: [],
            },
          },
          "POST /api/device/approve": {
            json: {
              ok: true,
              device: { name: "Vapor Drive", kind: "ios" },
            },
          },
        },
      },
      steps: async (page) => {
        await page.getByRole("button", { name: "Approve device" }).click();
        await page.getByText("View connected devices").waitFor({ state: "visible" });
      },
    },
    download: "/download",
    browser: "/browser",
    harness: "/harness",
    app: "/app",
    studio: "/studio",
    forum: "/forum",
    "forum-detail": "/forum/claude-code-429-rate-limit-and-5-hour-window-recovery",
    blog: "/blog",
    "blog-post": "/blog/visual-linting-without-screenshots",
    compare: "/compare",
    "compare-detail": "/compare/codex-vs-claude-code",
    tools: "/tools",
    "tool-detail": "/tools/agent-cost-calculator",
    models: "/models",
    "model-detail": "/models/claude-code-pricing-and-token-rates",
    templates: "/templates",
    "template-detail": "/templates/karpathy-minimal-claude-md-and-agents-md",
    directory: "/directory",
    ra: "/ra",
    "ra-doc": "/ra/docs/findings",
    buildlog: "/buildlog",
    music: "/music",
    lab: "/lab",
    "lab-icons": "/lab/icons",
    "docs-getting-started": "/docs/getting-started",
    "docs-rex-dispatch": "/docs/rex-task-dispatch",
    "docs-rotation": "/docs/in-place-rotation",
    vocab: "/vocab",
    "vocab-term": "/vocab/segmented-control",
    "vocab-compare": "/vocab/compare/popover-vs-tooltip",
    "vocab-defect": "/vocab/defects/horizontal-overflow",
    "vocab-skill": "/vocab/skill",
    auth: "/auth",
    "not-found": { url: "/no-such-coordinate", status: 200 },
    "docs-menu": {
      url: "/harness",
      views: ["desktop", "901x640", "901x420"],
      live: true,
      steps: async (page) => {
        await page.getByRole("navigation", { name: "Primary navigation" })
          .getByRole("button", { name: "Docs", exact: true }).click();
        await page.mouse.move(0, 0);
      },
      expect: async (page) => {
        const overlay = page.locator(".ui-popover");
        await assertViewport(page, overlay);
        await assertReadableOverlay(overlay);
      },
    },
    "appearance-menu": {
      url: "/harness",
      live: true,
      steps: async (page) => {
        await page.getByRole("button", { name: /^Appearance:/ }).click();
        await page.mouse.move(0, 0);
      },
      expect: async (page) => {
        const overlay = page.locator(".ui-appearance-popover");
        await assertViewport(page, overlay);
        await assertReadableOverlay(overlay);
      },
    },
    "mobile-navigation": {
      url: "/harness",
      views: ["phone", "phone.dark", "narrow"],
      live: true,
      steps: async (page) => {
        await page.getByRole("button", { name: "Open navigation menu", exact: true }).click();
      },
      expect: async (page) => {
        const overlay = page.locator(".ui-drawer");
        await assertViewport(page, overlay);
        await assertReadableOverlay(overlay);
      },
    },
    "command-search": {
      url: "/harness",
      live: true,
      steps: async (page) => {
        await page.getByRole("button", { name: "Open command palette", exact: true }).click();
      },
      expect: async (page) => {
        const overlay = page.locator(".ui-command-modal");
        await assertViewport(page, overlay);
        await assertReadableOverlay(overlay);
      },
    },
    "keyboard-shortcuts": {
      url: "/harness",
      live: true,
      steps: async (page) => { await page.keyboard.press("?"); },
      expect: async (page) => {
        const overlay = page.locator(".ui-shortcuts-modal");
        await assertViewport(page, overlay);
        await assertReadableOverlay(overlay);
      },
    },
  },
});
