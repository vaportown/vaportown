// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * vlint visual & user-journey configuration for https://vapor.town.
 *
 * Build, then start the fixture server:
 *   npm run build
 *   node scripts/serve-cloud-journeys.mjs
 * Check its printed loopback address:
 *   vlint check --url http://127.0.0.1:PORT
 * VAPOR_URL may also point to that externally owned server.
 *
 * Or against the live production deployment:
 *   vlint check --url https://vapor.town
 */
import {
  assertGuide,
  assertDenseTable,
  assertModelComparison,
  assertNoOverflow,
  assertReadableOverlay,
  assertSyntaxHighlighting,
  assertViewport,
} from "./scripts/navigation-assertions.mjs";
import { defineConfig, type Config, type StateSpec } from "@vaportown/vlint";

const appOrigin = process.env.VAPOR_URL;
const memberPath = "/account";

// AppShell mounts the navigation and footer before the route chunk resolves.
// A screenshot of the empty main region can pass every visual check.
function routes(states: Config["states"]): Config["states"] {
  return Object.fromEntries(Object.entries(states).map(([name, state]) => {
    const route = typeof state === "string" ? { url: state } : state;
    return [name, { ready: "main:not([data-prerendered-route]) h1", ...route }];
  }));
}

function overlayState(selector: string, open: NonNullable<StateSpec["steps"]>): StateSpec {
  return {
    url: "/harness",
    live: true,
    steps: open,
    expect: async page => {
      const overlay = page.locator(selector);
      await overlay.waitFor({ state: "visible" });
      await assertViewport(page, overlay);
      await assertReadableOverlay(overlay);
    },
  };
}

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
      "GET /api/billing/plans": { json: { plans: [
        { id: "monthly", amountCents: 1000, interval: "month", currency: "usd" },
        { id: "annual", amountCents: 9600, interval: "year", currency: "usd" },
      ] } },
      "GET /api/account/enterprise": { json: { state: "idle" } },
      "GET /api/iphone-beta": { json: { userId: "u1", requestedAtMs: null } },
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
  states: routes({
    home: "/",
    pricing: { url: "/pricing", ready: ".plan-pro button.btn-primary:enabled" },
    "pricing-canceled": {
      url: "/pricing?checkout=canceled",
      ready: '[role="status"] ~ .plan-grid .plan-pro button.btn-primary:enabled',
    },
    account: { url: memberPath, ready: "#account-email" },
    "enterprise-signup": { url: "/account?enterprise=1", ready: ".section-head .plan-price" },
    "enterprise-no-prices": {
      url: "/account?enterprise=1",
      ready: ".section-head button",
      world: { replies: { "GET /api/billing/plans": { json: { plans: [] } } } },
    },
    "account-active": {
      url: "/account?checkout=success",
      ready: ".status-ok",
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
    device: { url: "/device?code=ABCD-EFGH", ready: "#device-email" },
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
    download: {
      url: "/download",
      expect: (page) => assertSyntaxHighlighting(page, "download"),
    },
    browser: "/browser",
    harness: "/harness",
    app: "/app",
    developers: {
      url: "/developers",
      ready: ".dev-row .code-copy",
      expect: (page) => assertSyntaxHighlighting(page, "developers"),
    },
    cumulus: {
      url: "/cumulus",
      ready: ".dev-row .code-copy",
      expect: (page) => assertSyntaxHighlighting(page, "cumulus"),
    },
    "vapor-spec": {
      url: "/vapor-spec",
      ready: "#ask-your-agent .code-copy",
      expect: (page) => assertSyntaxHighlighting(page, "vapor-spec"),
    },
    vlint: {
      url: "/vlint",
      ready: "#ask-your-agent .code-copy",
      expect: (page) => assertSyntaxHighlighting(page, "vlint"),
    },
    forum: "/forum",
    "forum-detail": {
      url: "/forum/claude-code-429-rate-limit-and-5-hour-window-recovery",
      expect: (page) => assertSyntaxHighlighting(page, "forum-detail"),
    },
    blog: "/blog",
    "blog-post": {
      url: "/blog/visual-linting-without-screenshots",
      expect: (page) => assertSyntaxHighlighting(page, "blog-post"),
    },
    news: {
      url: "/news",
      ready: ".vn-edition .vn-story",
      expect: (page) => assertNoOverflow(page, "news"),
    },
    "news-brief": {
      url: "/news/gravity-linux-m4-macs-vulkan-1-4",
      ready: ".vn-table",
      expect: (page) => assertNoOverflow(page, "news-brief"),
    },
    "blog-worktree-rust": {
      url: "/blog/claude-code-worktree-rust-disk-space",
      expect: (page) => assertSyntaxHighlighting(page, "blog-worktree-rust"),
    },
    compare: {
      url: "/compare",
      ready: ".compare-results a",
      expect: page => assertNoOverflow(page, "compare"),
    },
    "compare-group": {
      url: "/compare#routing",
      ready: ".compare-group table",
      expect: page => assertNoOverflow(page, "compare-group"),
    },
    "compare-recovery": {
      url: "/compare?q=no-such-tool-pair",
      ready: ".compare-empty button",
      expect: page => assertNoOverflow(page, "compare-recovery"),
    },
    "compare-detail": {
      url: "/compare/codex-vs-claude-code",
      expect: (page) => assertSyntaxHighlighting(page, "compare-detail"),
    },
    tools: {
      url: "/tools",
      ready: ".vt-tool-link",
      expect: page => assertNoOverflow(page, "tools"),
    },
    "tool-detail": {
      url: "/tools/agent-cost-calculator",
      ready: 'button[data-select-for="calc-model"]',
      expect: page => assertNoOverflow(page, "tool-detail"),
    },
    models: {
      url: "/models",
      ready: ".vt-model-picker .ui-select-trigger",
      expect: assertModelComparison,
    },
    "model-picker": {
      ...overlayState(".ui-select-popup", page =>
        page.getByRole("button", { name: /^First model:/ }).click()),
      url: "/models",
      ready: ".vt-model-picker .ui-select-trigger",
    },
    "model-choice": {
      url: "/models/codex-models",
      ready: ".vt-choice-data tbody",
      expect: (page) => assertSyntaxHighlighting(page, "model-choice"),
    },
    "model-detail": {
      url: "/models/claude-code-pricing-and-token-rates",
      expect: (page) => assertSyntaxHighlighting(page, "model-detail"),
    },
    templates: { url: "/templates", ready: "main .cols-3 .col-card" },
    "template-detail": {
      url: "/templates/karpathy-minimal-claude-md-and-agents-md",
      expect: (page) => assertSyntaxHighlighting(page, "template-detail"),
    },
    directory: "/directory",
    "legacy-vlint-redirect": "/ra",
    "vlint-doc": {
      url: "/vlint/docs/findings",
      expect: (page) => assertGuide(page, "vlint-doc"),
    },
    buildlog: { url: "/buildlog", ready: "#velocity h1" },
    prompts: {
      url: "/prompts",
      ready: "#prompt-search",
      expect: page => assertNoOverflow(page, "prompts"),
    },
    music: "/music",
    lab: { url: "/lab", ready: ".lab-index-grid .lab-exp-card" },
    "lab-sessions": {
      url: "/lab/sessions",
      ready: ".ss-map [aria-pressed=true]",
      expect: page => assertNoOverflow(page, "lab-sessions"),
    },
    "lab-icons": "/lab/icons",
    "docs-getting-started": {
      url: "/docs/getting-started",
      expect: (page) => assertGuide(page, "docs-getting-started"),
    },
    "docs-rex-dispatch": {
      url: "/docs/rex-task-dispatch",
      expect: (page) => assertGuide(page, "docs-rex-dispatch"),
    },
    "docs-rotation": {
      url: "/docs/in-place-rotation",
      expect: (page) => assertGuide(page, "docs-rotation"),
    },
    vocab: "/vocab",
    "vocab-term": "/vocab/segmented-control",
    "vocab-compare": "/vocab/compare/popover-vs-tooltip",
    "vocab-defect": "/vocab/defects/horizontal-overflow",
    "vocab-skill": {
      url: "/vocab/skill",
      expect: (page) => assertSyntaxHighlighting(page, "vocab-skill"),
    },
    auth: "/auth",
    "not-found": { url: "/no-such-coordinate", status: 404 },
    "docs-menu": {
      ...overlayState(".ui-popover", async page => {
        await page.getByRole("navigation", { name: "Primary navigation" })
          .getByRole("button", { name: "Docs", exact: true }).click();
        await page.mouse.move(0, 0);
      }),
      views: ["desktop", "901x640", "901x420"],
    },
    "appearance-menu": overlayState(".ui-appearance-popover", async page => {
      await page.getByRole("button", { name: /^Appearance:/ }).click();
      await page.mouse.move(0, 0);
    }),
    "mobile-navigation": {
      ...overlayState(".ui-drawer", page =>
        page.getByRole("button", { name: "Open navigation menu", exact: true }).click()),
      views: ["phone", "phone.dark", "narrow"],
    },
    "command-search": overlayState(".ui-command-modal", page =>
      page.getByRole("button", { name: "Open command palette", exact: true }).click()),
    "keyboard-shortcuts": overlayState(".ui-shortcuts-modal", page => page.keyboard.press("?")),
    "blog-weekly-limits": {
      url: "/blog/subscription-yield-measured-locally",
      ready: "#weekly-meter input",
      expect: async (page) => {
        await assertNoOverflow(page, "Weekly limits");
        await assertDenseTable(page);
      },
    },
    workflows: {
      url: "/workflows",
      ready: ".wf-attempt",
      expect: page => assertNoOverflow(page, "workflows"),
    },
    "workflow-filters": {
      url: "/workflows?purpose=Documentation&mode=Program%20example",
      ready: "#workflow-empty:not([hidden])",
      expect: page => assertNoOverflow(page, "workflow-filters"),
    },
    "workflow-step": {
      url: "/workflows/check-a-guide#step-check",
      ready: '#step-check[aria-current="location"]',
      expect: page => assertNoOverflow(page, "workflow-step"),
    },
    "workflow-batch": {
      url: "/workflows/compare-items",
      ready: ".wf-exercise output",
      expect: page => assertNoOverflow(page, "workflow-batch"),
    },
    "workflow-editorial": {
      url: "/workflows/editorial-missions",
      ready: ".wf-node[aria-current]",
      expect: page => assertNoOverflow(page, "workflow-editorial"),
    },
    "workflow-review": {
      url: "/workflows/review-a-change",
      ready: ".wf-exercise output",
      expect: page => assertNoOverflow(page, "workflow-review"),
    },
    // Append new states to preserve the existing distribution across CI shards.
    "iphone-beta": { url: `${memberPath}?ios=1`, ready: ".member-sign-in .input" },
    "iphone-requested": {
      url: `${memberPath}?ios=1`,
      ready: ".member-receipt",
      world: { replies: {
        "GET /api/auth/session": { json: { authenticated: true, authMode: "live", user: { id: "u1", email: "fixture@example.test" } } },
        "GET /api/iphone-beta": { json: { userId: "u1", requestedAtMs: 1797350400000 } },
      } },
    },
    "pricing-unavailable": {
      url: "/pricing",
      ready: '.plan-pro [role="alert"] a',
      world: { replies: { "GET /api/billing/plans": { status: 503, json: { ok: false } } } },
    },
  }),
});
