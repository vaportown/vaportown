// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Build-time HTML for public product pages, essays, docs, comparisons, and tools.
 *
 * Emits clean, accessible markup styled with the existing `vapor.css`
 * classes inside `<div id="root">` so non-JS crawlers (GPTBot, ClaudeBot,
 * PerplexityBot, Googlebot) read full page copy, install commands, and
 * internal links immediately, and browsers paint hero content before JS
 * boots. `createRoot(rootEl).render(...)` cleanly replaces the static
 * subtree on mount with zero duplicate H1s or hydration warnings.
 */

import { BROWSER, BROWSER_COMMANDS, BROWSER_INSTALL_NOTE, BROWSER_SETUP, CLI_HOST_SETUP, CLI, CONTINUATION_NOTE, DOWNLOAD, HANDOFF_SUMMARY, HOME, MAC_HOST_SETUP, ROTATION_CHECK } from "../src/data/product.ts";
import { BROWSER_HANDOFF_NOTE, CLI_DOCTOR_NOTE, CLI_FIRST_SESSION, CLI_STATUS_COMMANDS, CLI_VERSION_NOTE, CLI_LAUNCH_NOTE, HOST_STATUS_NOTE } from "../src/data/terminal-examples.ts";
import { CLI_TERMS, FREE_FEATURES, PRO_FEATURES, TRIAL_SUMMARY } from "../src/data/plan-features.ts";
import { WORK } from "../src/data/work.ts";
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
  "/app",
  "/studio",
  "/vlint",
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

function renderHome() {
  return [
    `<main data-prerendered-route="/">`,
    `<section class="panel t-dark hero-panel"><div class="panel-inner"><div class="hero-grid" style="margin-top:8px">`,
    `<div class="hero-claim-col">`,
    `<div class="eyebrow-quiet">Mac, iOS, and CLI</div>`,
    `<h1 class="hero-claim">${esc(HOME.title)}</h1>`,
    `<p class="hero-sub">${esc(HOME.summary)}</p>`,
    `<div class="cta-row">`,
    `<a href="/download" class="btn btn-primary">Download Vapor</a>`,
    `<a href="/harness" class="btn">Explore the CLI</a>`,
    `<a href="/app" class="sl-link">See the Mac app</a>`,
    `</div>`,
    `<p class="ps-note" style="margin-top:10px">${esc(HOME.terms)} · <a href="/vision" class="sl-link">Read the manifesto</a></p>`,
    `</div>`,
    `<div class="hero-term-col">`,
    renderTerminal("New host on Apple silicon, macOS 14+", MAC_HOST_SETUP.split("\n")),
    `</div>`,
    `</div></div></section>`,
    `<section class="panel t-light" id="mission-introduction"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">Missions</div>`,
    `<div class="section-head"><h2 class="section-title">Start with one prompt</h2>`,
    `<p class="section-lead">${esc(WORK.mission)}</p><a href="/app#missions" class="btn">Walk through a Mission</a></div>`,
    `</div></section>`,
    `<section class="panel t-paper" id="field"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">The Field</div>`,
    `<div class="section-head"><h2 class="section-title">Find the decision behind the work</h2>`,
    `<p class="section-lead">${esc(WORK.field)} When the musician chooses the Lantern preset, keep the answer in the project thread. Find it on the host with <code>vapor search Lantern</code>.</p><a href="/forum" class="btn">See a project discussion</a></div>`,
    `</div></section>`,
    `<section class="panel t-paper" id="pieces"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">Modular tools</div>`,
    `<div class="section-head"><h2 class="section-title">Run one tool or the full suite</h2>`,
    `<p class="section-lead">The Mac app and CLI use the same service to track subscriptions, open sessions, and work that needs your attention.</p></div>`,
    renderCards(
      [
        {
          title: "Vapor for Mac",
          body: "Check quota meters on macOS 14 or later. With Rex on macOS 15 or later, start sessions from the menu bar and tile up to four panes per tab.",
          href: "/app",
          cta: "See the Mac app",
        },
        {
          title: "Vapor CLI",
          body: `Switch harnesses at a Claude Code or Codex usage limit. ${HANDOFF_SUMMARY}`,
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

function renderHarness(REPOS, ForgeTable) {
  return [
    `<main data-prerendered-route="/harness">`,
    `<section class="panel t-dark hero-panel"><div class="panel-inner"><div class="hero-grid" style="margin-top:8px">`,
    `<div class="hero-claim-col">`,
    `<div class="eyebrow-quiet">Cross-platform CLI</div>`,
    `<h1 class="hero-claim">${esc(CLI.title)}</h1>`,
    `<p class="hero-sub">${esc(CLI.summary)}</p>`,
    `<div class="cta-row">`,
    `<a href="/docs/getting-started" class="btn btn-primary">Read quickstart</a>`,
    `<a href="/app" class="btn">Explore the app</a>`,
    `<a href="${esc(REPOS.vapor)}" class="sl-link">View on GitHub</a>`,
    `</div>`,
    `<p class="ps-note" style="margin-top:10px">Free on macOS (Apple silicon) and Linux (x86_64, ARM64) · FSL-1.1-MIT</p>`,
    `</div>`,
    `<div class="hero-term-col">`,
    renderTerminal("New host on macOS or Linux with systemd", [...CLI_HOST_SETUP.split("\n"), ...CLI_STATUS_COMMANDS]),
    `<p>${esc(CLI_VERSION_NOTE)}</p>`,
    renderTerminal("Start Claude Code with manual approvals", [CLI_FIRST_SESSION]),
    `</div>`,
    `</div></div></section>`,
    `<section class="panel t-paper"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">Session handoffs and reviews</div>`,
    `<div class="section-head"><h2 class="section-title">Follow the work across sessions</h2>`,
    `<p class="section-lead">${esc(ROTATION_CHECK)} The host can keep watching a pull request after the original session ends.</p></div>`,
    renderCards([
      {
        title: "In-place quota rotation",
        body: HANDOFF_SUMMARY,
        href: "/docs/in-place-rotation",
        cta: "Read rotation guide",
      },
      {
        title: "Track a code review",
        body: "Use vapor prs track to follow a review across restarts. After pushing, run vapor land --no-merge inside a Vapor session to watch checks without approving a merge.",
        href: "/blog/multi-forge-pr-shepherd-and-btw-messaging",
        cta: "Read multi-forge guide",
      },
      {
        title: "Ask another session",
        body: "Find a session ID with vapor sessions. Use vapor msg to ask another agent a question. Delivery waits while you type.",
        href: "/download",
        cta: "Install Vapor CLI",
      },
    ]),
    `<h3>Starting a client</h3>`,
    `<p>${esc(CLI_LAUNCH_NOTE)} <a href="/docs/claude-code-auto-mode-and-permission-guardrails">Review the flags</a>.</p>`,
    `<h3>Check service status</h3>`,
    `<p><code>vapor doctor --json</code> · ${esc(CLI_DOCTOR_NOTE)}</p>`,
    `<h3>Inspect a second host</h3>`,
    `<p><a href="/docs/pool-and-rex#two-machines">Open an SSH tunnel to read the remote status</a>. ${esc(HOST_STATUS_NOTE)}</p>`,
    `<h3>Interrupted turns</h3>`,
    `<p>${esc(CONTINUATION_NOTE)} Use <code>--no-auto-continue</code> to skip retries. <a href="/docs/coding-agent-outage-and-cross-vendor-failover">Diagnose a stopped session</a>.</p>`,
    `<h2 class="section-title" id="forges">Check support across 10 Git forge families</h2>`,
    renderToStaticMarkup(createElement(ForgeTable)),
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
    `<h1 class="section-title">${esc(DOWNLOAD.title)}</h1>`,
    `<p class="section-lead">${esc(DOWNLOAD.summary)}</p>`,
    `</div>`,
    `<div class="cols-2">`,
    `<article class="col-card"><h2>Mac app and CLI</h2><p>Vapor.app (with Vapor Browser), vapor, and vapord for Apple silicon Macs on macOS 14 or later. Developer ID signed, Apple notarized, and updated via Sparkle 2. <a href="${esc(REPOS.mac)}/releases" class="sl-link">Releases</a></p>${renderTerminal("Apple silicon, macOS 14+", MAC_HOST_SETUP.split("\n"))}</article>`,
    `<article class="col-card"><h2>CLI only</h2><p>vapor and vapord in ~/.local/bin for Apple silicon Macs and Linux on x86_64 or ARM64.</p>${renderTerminal("macOS or Linux with systemd", CLI_HOST_SETUP.split("\n"))}</article>`,
    `<article class="col-card"><h2>Vapor Browser</h2><p>Install the standalone app and start its service on an Apple silicon Mac with macOS 14 or later. ${esc(BROWSER_INSTALL_NOTE)}</p>${renderTerminal("Standalone Vapor Browser", BROWSER_SETUP.split("\n"))}</article>`,
    `<article class="col-card"><h2>Build from source</h2><p>Use stable Rust to build the CLI and daemon from the repository.</p>${renderTerminal("Cargo", [INSTALL.cargo])}</article>`,
    `<article class="col-card"><h2>Check your setup</h2><p>On Linux without a systemd user session, run <code>vapord --state ~/.config/vapor/pool.json</code> in another terminal in place of the service install.</p>${renderTerminal("Check service and harness status", ["vapor doctor"])}</article>`,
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

function renderBrowser(REPOS) {
  return [
    `<main data-prerendered-route="/browser">`,
    `<section class="panel t-dark hero-panel"><div class="panel-inner"><div class="hero-grid" style="margin-top:8px">`,
    `<div class="hero-claim-col">`,
    `<div class="eyebrow-quiet">Agent browser for Mac</div>`,
    `<h1 class="hero-claim">${esc(BROWSER.title)}</h1>`,
    `<p class="hero-sub">${esc(BROWSER.summary)}</p>`,
    `<div class="cta-row">`,
    `<a href="/download" class="btn btn-primary">Install Vapor Browser</a>`,
    `<a href="/docs/vapor-browser" class="btn">Read browser guide</a>`,
    `<a href="${esc(REPOS.browser)}" class="sl-link">GitHub</a>`,
    `</div>`,
    `<p class="ps-note" style="margin-top:10px">Free on Apple silicon Macs (macOS 14+) · Bundled in Vapor.app or standalone</p>`,
    `</div>`,
    `<div class="hero-term-col">`,
    `<p>Install the standalone app and start its background service. ${esc(BROWSER_INSTALL_NOTE)}</p>`,
    renderTerminal("Apple silicon, macOS 14+", BROWSER_SETUP.split("\n")),
    `</div>`,
    `</div></div></section>`,
    `<section class="panel t-paper"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">Profile isolation, CLI and MCP</div>`,
    `<div class="section-head"><h2 class="section-title">One local WebKit daemon, named profiles, concurrent agents</h2>`,
    `<p class="section-lead">Each named profile keeps its own cookies in a WKWebsiteDataStore on your Mac. ${esc(BROWSER_COMMANDS)} Pass --epoch to reject a click after the page changes.</p></div>`,
    renderCards([
      {
        title: "Named isolated WebKit profiles",
        body: "Claude Code, Codex CLI, Antigravity, OpenCode, Cursor, Windsurf, Zed, and Goose share signed-in profiles without Chrome profile locks.",
        href: "/docs/vapor-browser",
        cta: "Read browser guide",
      },
      {
        title: "Explicit 2FA and CAPTCHA handoff",
        body: `Use vapor-browser show TAB_ID --wait to sign in yourself. ${BROWSER_HANDOFF_NOTE}`,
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
    `<article class="col-card"><h2>Local · $0</h2><p>No sign-up required. ${esc(CLI_TERMS)}</p><ul>`,
    ...FREE_FEATURES.map((detail) => `<li>${esc(detail)}</li>`),
    `</ul><div class="cta-row"><a href="/download" class="btn">Download Vapor</a></div></article>`,
    `<article class="col-card"><h2>Vapor Pro</h2><p>${esc(TRIAL_SUMMARY)} <a href="${esc(PORTAL_PATH)}">Choose a plan or manage billing</a>.</p><ul>`,
    ...PRO_FEATURES.map(({ title, detail }) => `<li><strong>${esc(title)}.</strong> ${esc(detail)}</li>`),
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

export function renderLandingRouteHtml(routePath, bundle, download) {
  if (routePath === "/docs") routePath = bundle.DOC_PAGES[0].path;
  if (routePath === "/vlint/docs") routePath = bundle.VLINT_DOC_PAGES[0].path;
  const { INSTALL, REPOS } = bundle;
  if (
    download !== undefined ||
    ["/directory", "/app", "/studio", "/privacy", "/vlint"].includes(routePath) ||
    /^\/(?:blog|compare|tools|models|templates|forum)(?:\/[^/]+)?$/.test(routePath) ||
    /^\/docs\/[^/]+$/.test(routePath) ||
    /^\/vlint\/docs(?:\/[^/]+)?$/.test(routePath)
  ) {
    return renderToStaticMarkup(createElement(bundle.ReadingPage, { path: routePath, posts: bundle.BLOG_POSTS, download }));
  }
  switch (routePath) {
    case "/":
      return renderHome();
    case "/developers":
    case "/cumulus": {
      const Page = routePath === "/cumulus" ? bundle.CumulusPage : bundle.DeveloperPage;
      return renderToStaticMarkup(createElement("main", { "data-prerendered-route": routePath }, createElement(Page)));
    }
    case "/harness":
      return renderHarness(REPOS, bundle.ForgeTable);
    case "/download":
      return renderDownload(INSTALL, REPOS);
    case "/browser":
      return renderBrowser(REPOS);
    case "/pricing":
      return renderPricing(REPOS);
    default:
      return null;
  }
}
