// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

// Measures the built pages at five sizes: text that is cut off, covered, or too pale, and pages that scroll sideways.
// Run: npm run build && node scripts/serve-built-site.mjs -- npx --no-install vlint check
import { defineConfig, type Config, type StateSpec } from "@vaportown/vlint";
import { checkSelection } from "./apps/site/tests/segments.mjs";

const url = process.env.VAPOR_URL;
const signedIn = {
  "GET /api/auth/session": { json: { user: { id: "u1", email: "someone.with.a.long.address@example.test" } } },
  "GET /api/field": { json: { ok: true, userId: "u1", boards: [] } },
  "GET /api/billing/status": { json: { userId: "u1", hasCustomer: false, hasArchive: false } },
  "GET /api/devices": { json: { devices: [{ id: "d1", name: "A computer with a long name in the office", lastSeenAtMs: 1797350400000 }, { id: "d2", name: "iPhone", lastSeenAtMs: 1797350400000 }] } },
  "GET /api/iphone-beta": { json: { userId: "u1", requestedAtMs: 1797350400000 } },
};

/** A page counts as ready when its own heading stands there and the static copy of an app page has left. */
const pages = (states: Record<string, string | StateSpec>): Config["states"] => Object.fromEntries(
  Object.entries(states).map(([name, state]) => [name, { ready: "main:not(:has([data-static])) h1", ...(typeof state === "string" ? { url: state } : state) }]),
);

function macPreview(view: "window" | "menu"): StateSpec {
  return {
    url: "/#mac-preview",
    views: ["440x940", "narrow", "phone.dark", "desktop"],
    async steps(page) {
      if (view === "menu") await page.locator(".views label").last().click();
      await page.locator(`.views input[value="${view}"]:checked`).waitFor({ state: "attached" });
    },
    expect: page => checkSelection(page.getByRole("radiogroup", { name: "Mac preview" })),
  };
}

export default defineConfig({
  ...(url ? { app: { url } } : {}),
  views: ["1728x1080", "desktop", "phone", "phone.dark", "narrow"],
  states: pages({
    home: "/",
    theme: {
      url: "/",
      views: ["440x940", "narrow", "phone.dark", "desktop"],
      async steps(page) {
        await page.locator(".theme summary").click();
        const dark = await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
        await page.getByRole("radio", { name: dark ? "Light" : "Dark" }).check();
      },
      expect: page => checkSelection(page.getByRole("radiogroup", { name: "Theme" })),
    },
    "preview-window": macPreview("window"),
    "preview-menu": macPreview("menu"),
    coral: "/coral",
    "coral-plain": { url: "/coral", javascript: false, ready: "main h1" },
    "coral-studio": {
      url: "/coral#studio", ready: "#coral-app[data-ready=true]",
      async expect(page) {
        if (await page.locator("#studio:target").count())
          throw Error("A late jump to the studio fragment can interrupt typing in WebKit.");
      },
    },
    "coral-return": {
      url: "/coral", views: ["desktop", "narrow"],
      async steps(page) {
        const headerLink = page.locator(".head nav > a:last-child");
        async function expectLink(fragment: string) {
          // The phone header hides absolute HTTPS links. Loopback uses HTTP.
          if (!(await headerLink.isVisible()) || (await headerLink.getAttribute("href")) !== fragment)
            throw Error("Keep the Coral header link visible with a fragment-only href.");
        }
        const selected = page.locator("#cover-3");
        await selected.check();
        const pattern = "#coral=" + await selected.getAttribute("value");
        await expectLink(pattern);
        await page.locator(".bookplate [data-open-coral]").click();
        await page.locator("#coral-app[data-ready=true]").waitFor();
        await expectLink("#cover");
        const recipe = page.url();
        await page.locator(".skip").press("Enter");
        if (page.url() !== recipe || !(await page.locator("#main:focus").count()))
          throw Error("Skipping the header must keep the selected print.");
        const prompt = page.locator("#coral-app .cr-prompt input");
        const previews = page.locator("#coral-app .cr-draft button");
        await prompt.fill("trailing ivy");
        await previews.nth(2).waitFor();
        if (await previews.count() !== 3 || page.url() !== recipe)
          throw Error("Preview three prints without replacing the selected print.");
        await prompt.press("Escape");
        if (await previews.first().isVisible() || page.url() !== recipe)
          throw Error("Escape must dismiss the previews and keep the selected print.");
        await page.locator(".cr-head [data-action=export]").click();
        await page.locator("dialog:modal").waitFor();
        await page.goBack();
        await page.locator(".jacket").waitFor();
        if (await page.locator("dialog:modal").count()) throw Error("Back left a modal open.");
        await expectLink(pattern);
        await page.locator("#cover-2").check();
        await headerLink.click();
        await page.locator("#coral-app[data-ready=true]").waitFor();
        await expectLink("#cover");
        await headerLink.click();
        await page.locator(".jacket").waitFor();
        await expectLink("#coral=" + await page.locator("#cover-2").getAttribute("value"));
      },
    },
    grid: "/grid",
    "grid-plain": { url: "/grid", javascript: false, ready: "main h1" },
    "docs-grid": "/docs/grid",
    "docs-trail": "/docs/trail",
    "docs-field": "/docs/field",
    "docs-browser": "/docs/vapor-browser",
    docs: "/docs",
    field: "/field",
    trail: "/trail",
    worktrees: "/docs/git-worktrees-for-coding-agents",
    "docs-mac-app": "/docs/mac-app",
    browser: "/browser",
    pricing: "/pricing",
    privacy: "/privacy",
    "not-found": { url: "/no-such-page", status: 404 },
    removed: { url: "/compare/an-old-page", status: 410 },
    "workflows-ended": { url: "/workflows", status: 410 },
    changelog: "/changelog",
    "changelog-plain": { url: "/changelog", javascript: false, ready: "main h1" },
    "changelog-browser": {
      url: "/changelog",
      async steps(page) {
        await page.getByRole("radio", { name: "Browser" }).check();
        await page.locator('.change:visible:has(a[href="/changelog/browser-profile-sign-in"]) summary').click();
        await page.locator(".change[open] .explanation").waitFor();
      },
    },
    "changelog-note": "/changelog/browser-profile-sign-in",
    "changelog-limit": "/changelog/mac-chat-history",
    blog: "/blog",
    "blog-post": "/blog/rex-and-the-layer-above-the-harness",
    "blog-missions": "/blog/long-running-coding-agents",
    "blog-reruns": "/blog/github-actions-rerun-attempts",
    "blog-monitors": "/blog/watch-ci-and-schedules-across-usage-limits",
    "blog-field": "/blog/claude-code-memory-project-decisions",
    "blog-trail": "/blog/claude-code-usage-before-reset",
    "blog-shepherd": "/blog/git-worktree-prune-agent-cleanup",
    "blog-browser": "/blog/browser-profiles-for-coding-agents",
    "blog-landing": "/blog/github-merge-queue-after-a-push",
    account: "/account",
    "account-devices": { url: "/account", ready: ".settings", world: { replies: signedIn } },
    "account-recovery": { url: "/account?plan=annual", ready: ".identity", world: { replies: {
      ...signedIn,
      "GET /api/billing/status": { json: { userId: "u1", hasCustomer: true, hasArchive: true } },
    } } },
    auth: "/auth",
    device: "/device?code=ABCD-EFGH",
    "device-signed-in": { url: "/device?code=ABCD-EFGH", ready: "#code", world: { replies: signedIn } },
    // Without its script, a page still shows everything there is to read.
    "home-plain": { url: "/", javascript: false, ready: "main h1" },
    "field-plain": { url: "/field", javascript: false, ready: "main h1" },
    "trail-plain": { url: "/trail", javascript: false, ready: "main h1" },
    "docs-plain": { url: "/docs", javascript: false, ready: "main h1" },
    "pricing-plain": { url: "/pricing", javascript: false, ready: "main h1" },
    "blog-plain": { url: "/blog", javascript: false, ready: "main h1" },
    "blog-post-plain": { url: "/blog/rex-and-the-layer-above-the-harness", javascript: false, ready: "main h1" },
    "blog-missions-plain": { url: "/blog/long-running-coding-agents", javascript: false, ready: "main h1" },
    "blog-reruns-plain": { url: "/blog/github-actions-rerun-attempts", javascript: false, ready: "main h1" },
    "blog-monitors-plain": { url: "/blog/watch-ci-and-schedules-across-usage-limits", javascript: false, ready: "main h1" },
    "blog-field-plain": { url: "/blog/claude-code-memory-project-decisions", javascript: false, ready: "main h1" },
    "blog-trail-plain": { url: "/blog/claude-code-usage-before-reset", javascript: false, ready: "main h1" },
    "blog-shepherd-plain": { url: "/blog/git-worktree-prune-agent-cleanup", javascript: false, ready: "main h1" },
    "blog-browser-plain": { url: "/blog/browser-profiles-for-coding-agents", javascript: false, ready: "main h1" },
    "blog-landing-plain": { url: "/blog/github-merge-queue-after-a-push", javascript: false, ready: "main h1" },
    music: { url: "/music", ready: "main h1" },
  }),
});
