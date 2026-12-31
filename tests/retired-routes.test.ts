// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

// Run: node --import tsx --test tests/retired-routes.test.ts
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { macAppcast } from "../apps/site/mac-release.mjs";
import { WORKER_FIRST, retiredAnswer } from "../apps/web/src/server/retired-routes.ts";

const origin = "https://vapor.town";
const addresses = readFileSync("tests/fixtures/old-addresses.txt", "utf8").split("\n").filter(Boolean);
const out = mkdtempSync(join(tmpdir(), "vapor-site-"));
execFileSync(process.execPath, ["apps/site/build.mjs"], { env: { ...process.env, OUT: out }, stdio: "pipe" });
after(() => rmSync(out, { recursive: true, force: true }));

const fileAt = (path: string) => {
  const name = path === "/" ? "/index.html" : path;
  return [name, `${name}.html`].map((file) => join(out, file)).find((file) => existsSync(file) && statSync(file).isFile());
};
const answer = (address: string) => retiredAnswer(new URL(address, origin).pathname);
/** What a visitor ends up with, when the Worker serves a kept address from the built site. */
function statusOf(address: string): number {
  const result = answer(address);
  if (result.kind !== "keep") return result.status;
  return fileAt(new URL(address, origin).pathname) ? 200 : 404;
}

/** Kept addresses that something other than apps/site serves. */
const SERVED_ELSEWHERE = /^\/(music(\/|-|\.md$|$)|llms-full\.txt$|robots\.txt$)/;

/** Every place a redirect may lead. A new one needs the person's approval, then a line here. */
const APPROVED = new Set([
  macAppcast,
  "/blog/rex-and-the-layer-above-the-harness", "/blog/rex-and-the-layer-above-the-harness.md", "/browser#profile", "/browser.md",
  "/", "/blog", "/blog.md", "/#install", "/docs", "/docs.md", "/pricing", "/privacy", "/browser", "/docs/mac-app",
  ...["install", "logins", "opencode", "sessions", "missions", "usage", "update", "remove"].map((id) => `/docs#${id}`),
  "https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh",
  "https://github.com/vaportown/vapor-mac/releases/download/v0.14.114/Vapor-0.14.114-macos.dmg",
  "https://docs.google.com/presentation/d/15IfU0Yo7C-wUXgIh9WW4IImTUCrpU2bywcH2fizRC0k/edit?usp=sharing",
  ...["vapor/releases", "vapor-trail", "cumulus", "vapor-spec", "vlint", "vapor-forum"].map((repo) => `https://github.com/vaportown/${repo}`),
  "https://npc.ing", "https://npc.ing/earth",
  ...["", "/claude", "/codex", "/antigravity"].map((page) => `https://aicharts.io/subscriptions${page}`),
  "https://aicharts.io/api/subscriptions",
]);

/** Addresses installed software and READMEs open, with the answer each keeps. */
const IN_USE: Record<string, string> = {
  "/mac/appcast.xml": "302 " + macAppcast,
  "/install.sh": "302 https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh",
  "/download/mac.dmg": "302 https://github.com/vaportown/vapor-mac/releases/download/v0.14.114/Vapor-0.14.114-macos.dmg",
  "/news": "308 /blog",
  "/news.md": "308 /blog.md",
  "/news.json": "410",
  "/news/rss.xml": "410",
  "/app": "302 /docs/mac-app",
  "/app/index.html": "302 /docs/mac-app",
  "/download": "308 /#install",
  "/developers": "308 /docs",
  "/studio": "308 /docs",
  "/harness": "308 /",
  "/cumulus": "308 https://github.com/vaportown/cumulus",
  "/vlint": "308 https://github.com/vaportown/vlint",
  "/vlint/": "308 https://github.com/vaportown/vlint",
  "/vlint/llms.txt": "308 https://github.com/vaportown/vlint",
  "/forum": "308 https://github.com/vaportown/vapor-forum",
  "/tools/agent-cost-calculator": "308 https://github.com/vaportown/vapor-trail",
  "/blog/agent-tracing-tools": "410",
  "/blog/dark-mode-contrast-linting": "410",
  "/blog/visual-linting-without-screenshots": "410",
  "/blog/spec-driven-development-tools": "410",
  "/blog/multi-forge-pr-shepherd-and-btw-messaging": "308 /docs#sessions",
  "/blog/above-the-harness": "308 /blog/rex-and-the-layer-above-the-harness",
  "/blog/above-the-harness.md": "308 /blog/rex-and-the-layer-above-the-harness.md",
  "/blog/agent-browsers-and-vapor-browser": "308 /browser#profile",
  "/blog/agent-browsers-and-vapor-browser.md": "308 /browser.md",
  "/blog/rex-and-the-layer-above-the-harness": "keep",
  "/blog/cross-platform-rust": "410",
  "/blog/measuring-ai-subscription-subsidies": "keep",
  "/blog/documentation-drift": "308 https://github.com/vaportown/cumulus",
  // The subscription benchmarks, in every spelling that the site answered when they moved.
  ...Object.fromEntries(Object.entries({
    "/blog/subscription-yield-measured-locally": "https://aicharts.io/subscriptions",
    "/models/claude-code-usage-limits-max-and-ultra": "https://aicharts.io/subscriptions/claude",
    "/models/codex-usage-limits-chatgpt-pro": "https://aicharts.io/subscriptions/codex",
    "/models/antigravity-quota-google-ai-ultra": "https://aicharts.io/subscriptions/antigravity",
  }).flatMap(([page, home]) => ["", "/", ".md", "/index.html"].map((ending) => [page + ending, `308 ${home}`]))),
  "/examples/harness-windows.json": "308 https://aicharts.io/api/subscriptions",
  "/examples/subscription-usage.json": "308 https://aicharts.io/api/subscriptions",
  "/docs/getting-started": "308 /docs#install",
  "/docs/reset-claiming": "308 /docs#usage",
  "/docs/in-place-rotation": "308 /docs#usage",
  "/docs/coding-agent-pricing-and-quotas": "308 /docs#usage",
  "/docs/cloud-relay": "410",
  "/docs/session-layout": "308 /docs#sessions",
  "/docs/session-layout.html": "308 /docs#sessions",
  "/docs/session-layout/": "308 /docs#sessions",
  "/docs/session-layout.md": "308 /docs.md",
  "/docs/missions": "308 /docs#missions",
  "/docs/vapor-browser": "keep",
  "/docs/vapor-browser-cli-and-mcp": "308 /browser",
  "/docs/opencode-and-oh-my-opencode-setup-with-vapor": "308 /docs#opencode",
  "/workflows/review-a-change?rev=1": "410",
  "/models?model=a&vs=b": "410",
  "/buildlog": "410",
  "/buildlog/index.html": "410",
  "/updates": "308 https://github.com/vaportown/vapor/releases",
  "/vision": "410",
  "/vision.md": "410",
  "/vision.json": "410",
  "/vocab": "410",
  ...Object.fromEntries(`/ /docs /docs/mac-app /pricing /privacy /browser /account /device /auth/verify /spaces/
    /field /field.md /trail /trail.md /docs/git-worktrees-for-coding-agents /docs/git-worktrees-for-coding-agents.md
    /api/update/check /api/health /api/device/start /api/devices /api/billing/status /api/relay/agent/ws /api/native/spaces
    /api/account /api/trail/badge.svg /api/agents-md/badge.svg /t/batch /t/config /models/terminal-bench.json
    /changelog /changelog.md /changelog/rss.xml
    /blog /blog.md /blog/rss.xml /blog/feed.xml /blog/atom.xml
    /music /music/play/ /music/docs /music-updates.json /studio-icons/trail.svg /brand/vapor-mark-dark.svg
    /brand/vapor-mark-light.svg /brand/vapor-music.svg /styles/vapor-foundation.css /theme.js /music-loader.mjs
    /examples/receipt/ /examples/documentation-drift.zip /examples/search-retry.jsonl /og/vapor-default.png /favicon.svg
    /robots.txt /sitemap.xml /llms.txt /llms-full.txt /c4b9e7a1f82d46e0b3519d7c2e6a804f.txt`.split(/\s+/).map((path) => [path, "keep"])),
};

const shown = (address: string) => {
  const result = answer(address);
  if (result.kind === "keep") return "keep";
  return result.kind === "redirect" ? `${result.status} ${result.to}` : String(result.status);
};

describe("old addresses", () => {
  it("answers all 703 with a page, one redirect, or 410", () => {
    assert.equal(addresses.length, 703);
    const pages: Record<string, number> = {};
    for (const address of addresses) {
      const result = answer(address);
      const kind = result.kind === "keep" ? "keep" : String(result.status);
      assert.notEqual(kind, "404", address);
      if (!address.endsWith(".md")) pages[result.kind] = (pages[result.kind] ?? 0) + 1;
      if (result.kind === "keep" && !SERVED_ELSEWHERE.test(address)) {
        assert.ok(fileAt(address), `${address} is kept, but the built site has no file for it`);
      }
    }
    assert.deepEqual(pages, { keep: 37, redirect: 62, gone: 287 });
  });

  it("gives a Markdown copy the answer of its page", () => {
    for (const address of addresses.filter((a) => a.endsWith(".md") && a !== "/index.md" && a !== "/pricing.md")) {
      const page = answer(address.slice(0, -3));
      if (page.kind === "redirect" && (page.to.startsWith("/blog/") || page.to === "/browser#profile")) {
        assert.deepEqual(answer(address), { ...page, to: page.to.split("#")[0] + ".md" }, address);
      } else {
        assert.deepEqual(answer(address), page, address);
      }
    }
  });

  it("redirects once, to an approved page that exists", () => {
    for (const address of [...addresses, ...Object.keys(IN_USE), "/Docs/", "/Docs/Missions/", "/PRICING.md", "/vapor-browser", "/world"]) {
      const result = answer(address);
      if (result.kind !== "redirect") continue;
      assert.ok(APPROVED.has(result.to), `${address} leads to ${result.to}`);
      const target = new URL(result.to, origin);
      if (target.origin !== origin) continue;
      assert.equal(answer(target.pathname).kind, "keep", `${address} leads to another redirect or a removed page`);
      const file = fileAt(target.pathname);
      assert.ok(file, `${address} leads to ${result.to}, which is not built`);
      const id = target.hash.slice(1);
      if (id) assert.ok(readFileSync(file, "utf8").includes(`id="${id}"`), `${result.to} has no such part`);
    }
    // /studio#trail keeps its part through the redirect, so /docs needs it too.
    assert.ok(readFileSync(join(out, "docs.html"), "utf8").includes('id="trail"'));
  });

  it("keeps the answer at every address that software uses", () => {
    for (const [address, expected] of Object.entries(IN_USE)) assert.equal(shown(address), expected, address);
  });

  it("keeps every file of the new site", () => {
    const special = ["404.html", "removed.html", "workflows-ended.html"];
    for (const file of readdirSync(out, { recursive: true, encoding: "utf8" })) {
      if (special.includes(file) || !statSync(join(out, file)).isFile()) continue;
      assert.equal(answer(`/${file}`).kind, "keep", file);
    }
  });

  it("runs the Worker first wherever it answers instead of a file", () => {
    const entries = WORKER_FIRST.map((entry) => new RegExp(`^${entry.split("*").map((part) => part.replace(/[\\^$.+?()[\]{}|]/g, "\\$&")).join(".*")}$`));
    for (const address of [...addresses, ...Object.keys(IN_USE), "/404", "/removed", "/workflows-ended"]) {
      const path = new URL(address, origin).pathname;
      if (answer(address).kind !== "keep") assert.ok(entries.some((entry) => entry.test(path)), address);
    }
    assert.ok(WORKER_FIRST.length < 80, "Cloudflare allows 100 entries, and the Worker's own routes need some");
  });
});

describe("unknown and hostile addresses", () => {
  it("answers 404 for an address that never existed", () => {
    for (const path of ["/nothing", "/docsx", "/pricing/extra", "/a/b/c", "/wp-login.php", "/.env", "/404", "/404.html"]) {
      assert.equal(statusOf(path), 404, path);
    }
  });

  it("never leads off the approved list", () => {
    const long = "a".repeat(100_000);
    const hostile = [
      "//evil.example", "//evil.example/docs", "///docs", "/\\evil.example", "\\\\evil.example",
      "/https://evil.example", "/docs%2f..%2faccount", "/blog/%2F%2Fevil.example", "/browser/%2e%2e/%2e%2e/x",
      "/docs/../../etc/passwd", "/%00", "/<script>alert(1)</script>", `/${long}`, `/blog/${long}`, `/${"/".repeat(100_000)}x`,
      "https://evil.example//evil.example",
    ];
    const started = performance.now();
    for (const path of hostile) {
      // Once as typed, and once as a browser and the Worker would see it.
      for (const result of [retiredAnswer(path), answer(path)]) {
        if (result.kind === "redirect") assert.ok(APPROVED.has(result.to), path);
        if (result.kind === "gone") assert.ok(["/404", "/removed", "/workflows-ended"].includes(result.page), path);
      }
    }
    assert.ok(performance.now() - started < 1000);
    assert.equal(retiredAnswer("//evil.example/").kind, "gone");
  });

  it("keeps the path out of the pages for 404 and 410", () => {
    for (const name of ["404", "removed", "workflows-ended"]) {
      const html = readFileSync(join(out, `${name}.html`), "utf8");
      assert.doesNotMatch(html, /<script|location\./);
      assert.match(html, /content="noindex"/);
      for (const link of ['href="/"', 'href="/docs"', 'href="https://github.com/vaportown/vapor"']) assert.ok(html.includes(link), link);
    }
  });
});
