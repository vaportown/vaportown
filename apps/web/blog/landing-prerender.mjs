// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Build-time semantic HTML pre-renderer for the top 5 landing routes:
 * `/`, `/harness`, `/download`, `/browser`, and `/pricing`.
 *
 * Emits clean, accessible markup styled with the existing `vapor.css`
 * classes inside `<div id="root">` so non-JS crawlers (GPTBot, ClaudeBot,
 * PerplexityBot, Googlebot) read full page copy, install commands, and
 * internal links immediately, and browsers paint hero content before JS
 * boots. `createRoot(rootEl).render(...)` cleanly replaces the static
 * subtree on mount with zero duplicate H1s or hydration warnings.
 */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BOOKING_PATH, BOOKING_REQUIREMENT, COMMERCIAL_LICENSING, PORTAL_PATH, ENTERPRISE_BEN, ENTERPRISE_PRICE, ENTERPRISE_STEPS } from "../src/data/enterprise.ts";

export const PRERENDERED_LANDING_ROUTES = new Set([
  "/",
  "/harness",
  "/developers",
  "/cumulus",
  "/download",
  "/browser",
  "/pricing",
]);

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderTerminal(caption, commands) {
  const lines = commands
    .map((cmd) => {
      const isComment = cmd.trimStart().startsWith("#");
      const prompt = isComment ? " " : "$";
      return `<div class="term-line"><span class="term-prompt" aria-hidden="true">${prompt}</span><code>${esc(cmd)}</code></div>`;
    })
    .join("");
  return [
    `<figure class="term-frame code-frame has-caption">`,
    `<figcaption class="code-caption">${esc(caption)}</figcaption>`,
    `<pre class="term-body">${lines}</pre>`,
    `</figure>`,
  ].join("");
}

function renderCards(cards, gridClass = "cols-3") {
  const items = cards
    .map(
      (card) =>
        `<article class="col-card"><h3>${esc(card.title)}</h3><p>${esc(card.body)}</p>${
          card.href
            ? `<div class="col-meta"><a href="${esc(card.href)}" class="sl-link">${esc(card.cta)}</a></div>`
            : ""
        }</article>`,
    )
    .join("");
  return `<div class="${gridClass}">${items}</div>`;
}

function renderLinksNav(ariaLabel, links) {
  const items = links
    .map(([label, href]) => `<a href="${esc(href)}" class="sl-link">${esc(label)}</a>`)
    .join(" · ");
  return `<nav aria-label="${esc(ariaLabel)}" class="ps-note" style="margin-top:20px">${items}</nav>`;
}

function renderHome(INSTALL) {
  return [
    `<main data-prerendered-route="/">`,
    `<section class="panel t-dark hero-panel"><div class="panel-inner"><div class="hero-grid" style="margin-top:8px">`,
    `<div class="hero-claim-col">`,
    `<div class="eyebrow-quiet">Mac, iOS, and CLI</div>`,
    `<h1 class="hero-claim">Run your swarm. Open-source. Local-first. Malleable.</h1>`,
    `<p class="hero-sub">Pool Claude Code, Codex, and Antigravity on hardware you own, rotate rate-limited panes in place, and run Fuel-paced Missions overnight. Everything you and your agents know and build lives in local SQLite as your Field: browsable across Mac, terminal, and iPhone, and malleable by conversation.</p>`,
    `<div class="cta-row">`,
    `<a href="/download" class="btn btn-primary">Download Vapor</a>`,
    `<a href="/harness" class="btn">Explore the CLI</a>`,
    `<a href="/app" class="sl-link">See the Mac app</a>`,
    `</div>`,
    `<p class="ps-note" style="margin-top:10px">Free on macOS 14+ (Apple silicon) and Linux · FSL-1.1-MIT · <a href="/vision" class="sl-link">Read the manifesto</a></p>`,
    `</div>`,
    `<div class="hero-term-col">`,
    renderTerminal("Apple silicon, macOS 14+", [
      INSTALL.mac,
      "vapor daemon install",
      "vapor pool import",
    ]),
    `</div>`,
    `</div></div></section>`,
    `<section class="panel t-paper"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">Modular tools</div>`,
    `<div class="section-head"><h2 class="section-title">Run one tool or the full suite</h2>`,
    `<p class="section-lead">Vapor.app and the vapor CLI share one local background service (vapord on 127.0.0.1:7845), keeping usage meters, active sessions, Missions, Forum threads, and multi-forge PRs in sync across macOS, Linux, and paired iOS devices.</p></div>`,
    renderCards(
      [
        {
          title: "Vapor for Mac",
          body: "Dispatch sessions from the menu bar, review Missions and quota meters in the session window, and tile up to four Rex panes per tab.",
          href: "/app",
          cta: "See the Mac app",
        },
        {
          title: "Vapor CLI",
          body: "Start Claude Code, Codex, or Antigravity in Ghostty, Rex, iTerm2, tmux, or SSH. Rotate stalled panes in place and shepherd PRs across 10 Git forges.",
          href: "/harness",
          cta: "Inspect CLI commands",
        },
        {
          title: "Vapor Browser",
          body: "Share named isolated macOS WebKit profiles across concurrent coding agents with --epoch DOM refs and native 2FA handoff windows.",
          href: "/browser",
          cta: "See browser isolation",
        },
        {
          title: "Plans and pricing",
          body: "Free locally ($0, FSL-1.1-MIT) with no sign-up required. Vapor Pro ($10/month) adds multi-machine Cloud Relay and paired iPhone access.",
          href: "/pricing",
          cta: "See pricing",
        },
      ],
      "cols-4",
    ),
    renderLinksNav("Resources", [
      ["Download", "/download"],
      ["CLI", "/harness"],
      ["Mac App", "/app"],
      ["Browser", "/browser"],
      ["Pricing", "/pricing"],
      ["Docs", "/docs/getting-started"],
      ["Workflows", "/workflows"],
      ["Blog", "/blog"],
      ["Compare", "/compare"],
      ["Tools", "/tools"],
      ["Models", "/models"],
      ["Templates", "/templates"],
      ["Developer tools", "/developers"],
      ["Cumulus", "/cumulus"],
      ["vlint", "/vlint"],
      ["Vocab", "/vocab"],
      ["Manifesto", "/vision"],
      ["Buildlog", "/buildlog"],
      ["Privacy", "/privacy"],
      ["Markdown", "/index.md"],
    ]),
    `</div></section>`,
    `</main>`,
  ].join("");
}

function renderHarness(INSTALL, REPOS) {
  return [
    `<main data-prerendered-route="/harness">`,
    `<section class="panel t-dark hero-panel"><div class="panel-inner"><div class="hero-grid" style="margin-top:8px">`,
    `<div class="hero-claim-col">`,
    `<div class="eyebrow-quiet">Cross-platform CLI</div>`,
    `<h1 class="hero-claim">Rotate rate-limited agents live in the same pane</h1>`,
    `<p class="hero-sub">Wrap Claude Code, Codex, or Antigravity (agy) in Ghostty, Rex, iTerm2, tmux, or SSH. Vapor picks your least-used login and swaps stalled sessions in place.</p>`,
    `<div class="cta-row">`,
    `<a href="/docs/getting-started" class="btn btn-primary">Read quickstart</a>`,
    `<a href="/app" class="btn">Explore the app</a>`,
    `<a href="${esc(REPOS.vapor)}" class="sl-link">View on GitHub</a>`,
    `</div>`,
    `<p class="ps-note" style="margin-top:10px">Free on macOS (Apple silicon) and Linux (x86_64, ARM64) · FSL-1.1-MIT</p>`,
    `</div>`,
    `<div class="hero-term-col">`,
    renderTerminal("macOS and Linux", [
      INSTALL.cli,
      "vapor daemon install",
      "vapor pool import",
      "vapor claude",
    ]),
    `</div>`,
    `</div></div></section>`,
    `<section class="panel t-paper"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">In-place rotation and 10-forge PR shepherd</div>`,
    `<div class="section-head"><h2 class="section-title">Keep panes moving across quotas and Git forges</h2>`,
    `<p class="section-lead">Detect 5-hour and weekly limits in live terminal output, redeem banked Codex resets, hand off the last 20 turns to the next harness, and land or shepherd PRs across 10 Git forge families including GitHub, GitLab, Bitbucket, Forgejo, Azure DevOps, SourceHut, Gerrit, Phabricator, Tangled, and AWS CodeCommit.</p></div>`,
    renderCards([
      {
        title: "In-place quota rotation",
        body: "Run vapor claude, vapor codex, or vapor agy with credentials kept in each vendor's native directory and Keychain.",
        href: "/docs/in-place-rotation",
        cta: "Read rotation guide",
      },
      {
        title: "Multi-forge PR shepherd and landing",
        body: "Use vapor prs track and vapor land across 10 Git forges so sessions stop polling CI and resume with SQLite ground-truth revival packets.",
        href: "/blog/multi-forge-pr-shepherd-and-btw-messaging",
        cta: "Read multi-forge guide",
      },
      {
        title: "Courteous /btw session messaging",
        body: "Use vapor msg send --mode btw --expect-reply to exchange alerts and answers between live sessions without hijacking active turns.",
        href: "/download",
        cta: "Install Vapor CLI",
      },
    ]),
    renderLinksNav("CLI links", [
      ["Download Vapor", "/download"],
      ["Getting Started", "/docs/getting-started"],
      ["Vapor for Mac", "/app"],
      ["Vapor Browser", "/browser"],
      ["Pricing", "/pricing"],
      ["Compare", "/compare"],
      ["Markdown", "/harness.md"],
    ]),
    `</div></section>`,
    `</main>`,
  ].join("");
}

function renderDownload(INSTALL, REPOS) {
  return [
    `<main data-prerendered-route="/download">`,
    `<section class="panel t-dark"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">macOS and Linux</div>`,
    `<div class="section-head">`,
    `<h1 class="section-title">Install Vapor and import your signed-in logins</h1>`,
    `<p class="section-lead">Choose the Mac app or the CLI. CLI downloads include Trail, which measures the work your Missions do.</p>`,
    `</div>`,
    `<div class="cols-2">`,
    `<article class="col-card"><h2>Mac app and CLI</h2><p>Vapor.app (with Vapor Browser), vapor, and vapord for Apple silicon Macs on macOS 14 or later. Developer ID signed, Apple notarized, and updated via Sparkle 2. <a href="${esc(REPOS.mac)}/releases" class="sl-link">Releases</a></p>${renderTerminal("Apple silicon, macOS 14+", [INSTALL.mac])}</article>`,
    `<article class="col-card"><h2>CLI only</h2><p>vapor and vapord in ~/.local/bin for Apple silicon Macs and Linux on x86_64 or ARM64.</p>${renderTerminal("macOS and Linux", [INSTALL.cli])}</article>`,
    `<article class="col-card"><h2>Vapor Browser</h2><p>Standalone native macOS WebKit agent browser for Apple silicon Macs on macOS 14 or later.</p>${renderTerminal("Standalone Vapor Browser", [INSTALL.browser])}</article>`,
    `<article class="col-card"><h2>From source and first run</h2><p>Build with stable Rust or start the local daemon and import your existing Claude Code, Codex, and Antigravity logins.</p>${renderTerminal("Start Vapor", ["vapor daemon install", "vapor pool import", INSTALL.cargo])}</article>`,
    `</div>`,
    `<p class="ps-note" style="margin-top:20px">Source code is published on GitHub under FSL-1.1-MIT. Optional Claude reset helper: <code>${esc(INSTALL.claudeReset)}</code></p>`,
    `<div class="cta-row" style="margin-top:20px">`,
    `<a href="/docs/getting-started" class="btn btn-primary">Read getting started</a>`,
    `<a href="/app" class="btn">See Mac and iOS apps</a>`,
    `<a href="/browser" class="sl-link">Explore Vapor Browser</a>`,
    `<a href="/pricing" class="sl-link">Plans and pricing</a>`,
    `<a href="/download.md" class="sl-link">Markdown</a>`,
    `</div>`,
    `</div></section>`,
    `</main>`,
  ].join("");
}

function renderBrowser(INSTALL, REPOS) {
  return [
    `<main data-prerendered-route="/browser">`,
    `<section class="panel t-dark hero-panel"><div class="panel-inner"><div class="hero-grid" style="margin-top:8px">`,
    `<div class="hero-claim-col">`,
    `<div class="eyebrow-quiet">Agent browser for Mac</div>`,
    `<h1 class="hero-claim">Share one web sign-in across every coding agent</h1>`,
    `<p class="hero-sub">Sign in once per named WebKit profile on your Mac. Claude Code, Codex, and Antigravity reuse that session, hand you 2FA prompts, and skip Chrome.</p>`,
    `<div class="cta-row">`,
    `<a href="/download" class="btn btn-primary">Install Vapor Browser</a>`,
    `<a href="/docs/vapor-browser" class="btn">Read browser guide</a>`,
    `<a href="${esc(REPOS.browser)}" class="sl-link">GitHub</a>`,
    `</div>`,
    `<p class="ps-note" style="margin-top:10px">Free on Apple silicon Macs (macOS 14+) · Bundled in Vapor.app or standalone</p>`,
    `</div>`,
    `<div class="hero-term-col">`,
    renderTerminal("Apple silicon, macOS 14+", [
      INSTALL.browser,
      "vapor-browser service install",
      "vapor-browser login work https://console.example.com",
    ]),
    `</div>`,
    `</div></div></section>`,
    `<section class="panel t-paper"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">Profile isolation, CLI and MCP</div>`,
    `<div class="section-head"><h2 class="section-title">One local WebKit daemon, named profiles, concurrent agents</h2>`,
    `<p class="section-lead">Each named profile (work, staging, docs) keeps isolated cookies in macOS WKWebsiteDataStore on 127.0.0.1:7846, separated from Safari and Chrome. All 18 actions ship identically on the CLI and over MCP with --epoch Compare-And-Swap DOM refs.</p></div>`,
    renderCards([
      {
        title: "Named isolated WebKit profiles",
        body: "Claude Code, Codex CLI, Antigravity, OpenCode, Cursor, Windsurf, Zed, and Goose share signed-in profiles without Chrome profile locks.",
        href: "/docs/vapor-browser",
        cta: "Read browser guide",
      },
      {
        title: "Explicit 2FA and CAPTCHA handoff",
        body: "Agents never type passwords or bypass CAPTCHAs. vapor-browser show --wait opens a native AppKit window until you click Return to agent.",
        href: "/blog/agent-browsers-and-vapor-browser",
        cta: "Read architecture essay",
      },
      {
        title: "Demonstrated workflows (teach / run)",
        body: "Record a console flow once with vapor-browser teach and let agents inspect capabilities and replay verified workflows with run.",
        href: "/download",
        cta: "Download Vapor",
      },
    ]),
    renderLinksNav("Browser links", [
      ["Download", "/download"],
      ["Browser Guide", "/docs/vapor-browser"],
      ["Vapor for Mac", "/app"],
      ["Vapor CLI", "/harness"],
      ["Compare", "/compare"],
      ["Markdown", "/browser.md"],
    ]),
    `</div></section>`,
    `</main>`,
  ].join("");
}

function renderPricing(REPOS) {
  return [
    `<main data-prerendered-route="/pricing">`,
    `<section class="panel t-dark"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">Plans and pricing</div>`,
    `<div class="section-head">`,
    `<h1 class="section-title">Run free locally or connect your devices with Vapor Pro</h1>`,
    `<p class="section-lead">Run Missions and switch between your own subscriptions for free on one machine. With Vapor Pro, you can follow that work or answer a Forum question from another paired device.</p>`,
    `</div>`,
    `<div class="cols-3">`,
    `<article class="col-card"><h2>Local · $0</h2><p>No sign-up required. Source available under FSL-1.1-MIT.</p><ul>`,
    `<li>Unlimited local Claude Code, Codex, and Antigravity subscriptions</li>`,
    `<li>Project Missions with editable briefs, fuel allowances, and session history</li>`,
    `<li>In-place harness rotation at 5-hour and weekly limits</li>`,
    `<li>Automatic Codex reset claiming and one-click Claude reset helper</li>`,
    `<li>Vapor for Mac, cross-platform CLI, Vapor Browser, and hot-reloaded plugins</li>`,
    `</ul><div class="cta-row"><a href="/download" class="btn">Download Vapor</a></div></article>`,
    `<article class="col-card"><h2>Vapor Pro</h2><p>First 30 days free for eligible subscribers. <a href="${esc(PORTAL_PATH)}">Choose a plan or manage billing</a>.</p><ul>`,
    `<li>Multi-machine Cloud Relay connecting Macs and Linux hosts over outbound HTTPS with zero open ports</li>`,
    `<li>Paired iPhone companion (Vapor for iOS) to check sessions, quota resets, Missions, and dispatch sessions</li>`,
    `<li>Project Forum on iPhone to read questions and send answers over Cloud Relay</li>`,
    `<li>Vendor credentials stay local in native directories and Keychain on your machines</li>`,
    `</ul><div class="cta-row"><a href="/docs/cloud-relay" class="btn btn-primary">Read Cloud Relay guide</a><a href="/app" class="sl-link">See Mac and iOS apps</a></div></article>`,
    `<article class="col-card" id="enterprise"><h2>Vapor Enterprise</h2><p>${esc(ENTERPRISE_PRICE)}. Get hands-on help adopting the Vapor suite, coaching on managing agent swarms from Vapor creator <a href="${esc(ENTERPRISE_BEN)}">Ben Guo</a>, and priority for feature requests and support.</p>`,
    `<p>${esc(ENTERPRISE_STEPS.join(" "))}</p><a class="btn" href="${esc(BOOKING_PATH)}">Book a call</a></article>`,
    `</div>`,
    `<article class="col-card" id="licensing"><h2>${esc(COMMERCIAL_LICENSING.title)}</h2>`,
    `<p>${esc(COMMERCIAL_LICENSING.description)} <a href="${esc(REPOS.vapor)}/blob/main/LICENSE">${esc(COMMERCIAL_LICENSING.source)}</a>.</p>`,
    `<p>${esc(BOOKING_REQUIREMENT)}</p><a class="btn" href="${esc(BOOKING_PATH)}">${esc(COMMERCIAL_LICENSING.action)}</a></article>`,
    renderLinksNav("Pricing links", [
      ["Download", "/download"],
      ["Vapor for Mac", "/app"],
      ["Vapor CLI", "/harness"],
      ["Vapor Browser", "/browser"],
      ["Privacy", "/privacy"],
      ["Getting Started", "/docs/getting-started"],
      ["Markdown", "/pricing.md"],
    ]),
    `</div></section>`,
    `</main>`,
  ].join("");
}

export function renderLandingRouteHtml(routePath, bundle) {
  const { INSTALL, REPOS } = bundle;
  switch (routePath) {
    case "/":
      return renderHome(INSTALL);
    case "/developers":
    case "/cumulus": {
      const Page = routePath === "/cumulus" ? bundle.CumulusPage : bundle.DeveloperPage;
      return renderToStaticMarkup(createElement("main", { "data-prerendered-route": routePath }, createElement(Page)));
    }
    case "/harness":
      return renderHarness(INSTALL, REPOS);
    case "/download":
      return renderDownload(INSTALL, REPOS);
    case "/browser":
      return renderBrowser(INSTALL, REPOS);
    case "/pricing":
      return renderPricing(REPOS);
    default:
      return null;
  }
}
