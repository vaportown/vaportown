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

import { CLI_TERMS, FREE_FEATURES, PRO_FEATURES, TRIAL_SUMMARY } from "../src/data/plan-features.ts";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BOOKING_PATH, BOOKING_REQUIREMENT, COMMERCIAL_LICENSING, PORTAL_PATH, ENTERPRISE_BEN, ENTERPRISE_PRICE, ENTERPRISE_STEPS, ENTERPRISE_SUPPORT } from "../src/data/enterprise.ts";

export const PRERENDERED_LANDING_ROUTES = new Set([
  "/",
  "/harness",
  "/developers",
  "/cumulus",
  "/vapor-spec",
  "/download",
  "/browser",
  "/pricing",
  "/app",
  "/vlint",
]);

function esc(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderLinksNav(ariaLabel, links) {
  const items = links
    .map(([label, href]) => `<a href="${esc(href)}" class="sl-link">${esc(label)}</a>`)
    .join(" · ");
  return `<nav aria-label="${esc(ariaLabel)}" class="ps-note" style="margin-top:20px">${items}</nav>`;
}

function renderPricing(REPOS) {
  return [
    `<main data-prerendered-route="/pricing">`,
    `<section class="panel t-dark"><div class="panel-inner">`,
    `<div class="eyebrow-quiet">Plans and pricing</div>`,
    `<div class="section-head">`,
    `<h1 class="section-title">Free on one computer</h1>`,
    `<p class="section-lead">Use your own coding subscriptions on your Mac or Linux computer. Connect your devices with Vapor Pro.</p>`,
    `</div>`,
    `<div class="cols-3">`,
    `<article class="col-card"><h2>Local · $0</h2><p>No sign-up required. ${esc(CLI_TERMS)}</p><ul>`,
    ...FREE_FEATURES.map((detail) => `<li>${esc(detail)}</li>`),
    `</ul><div class="cta-row"><a href="/download" class="btn">Download Vapor</a></div></article>`,
    `<article class="col-card"><h2>Vapor Pro</h2><p>${esc(TRIAL_SUMMARY)} <a href="${esc(PORTAL_PATH)}">Choose a plan or manage billing</a>.</p><ul>`,
    ...PRO_FEATURES.map(({ title, detail }) => `<li><strong>${esc(title)}.</strong> ${esc(detail)}</li>`),
    `</ul><div class="cta-row"><a href="/docs/cloud-relay" class="btn btn-primary">Read Cloud Relay guide</a><a href="/app" class="sl-link">See Mac and iOS apps</a></div></article>`,
    `<article class="col-card" id="enterprise"><h2>Vapor Enterprise</h2><p>${esc(ENTERPRISE_PRICE)}. Vapor creator <a href="${esc(ENTERPRISE_BEN)}">Ben Guo</a> ${esc(ENTERPRISE_SUPPORT)}</p>`,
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
  const { REPOS } = bundle;
  if (
    download !== undefined ||
    ["/directory", "/app", "/privacy", "/vlint"].includes(routePath) ||
    /^\/(?:blog|compare|tools|models|templates|forum)(?:\/[^/]+)?$/.test(routePath) ||
    /^\/docs\/[^/]+$/.test(routePath) ||
    /^\/vlint\/docs(?:\/[^/]+)?$/.test(routePath)
  ) {
    return renderToStaticMarkup(createElement(bundle.ReadingPage, { path: routePath, posts: bundle.BLOG_POSTS, download }));
  }
  switch (routePath) {
    case "/":
      return renderToStaticMarkup(createElement("main", { "data-prerendered-route": routePath }, createElement(bundle.HomeContent)));
    case "/developers":
    case "/cumulus":
    case "/vapor-spec": {
      const Page = {
        "/developers": bundle.DeveloperPage,
        "/cumulus": bundle.CumulusPage,
        "/vapor-spec": bundle.VaporSpecPage,
      }[routePath];
      return renderToStaticMarkup(createElement("main", { "data-prerendered-route": routePath }, createElement(Page)));
    }
    case "/harness":
      return renderToStaticMarkup(createElement("main", { "data-prerendered-route": routePath }, createElement(bundle.CliContent)));
    case "/download":
      return renderToStaticMarkup(createElement("main", { "data-prerendered-route": routePath }, createElement(bundle.DownloadPage, { interactive: false })));
    case "/browser":
      return renderToStaticMarkup(createElement("main", { "data-prerendered-route": routePath }, createElement(bundle.BrowserContent)));
    case "/pricing":
      return renderPricing(REPOS);
    default:
      return null;
  }
}
