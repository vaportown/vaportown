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

import { markedHarnessText } from "../src/lib/harness-names.ts";
import { CLI_TERMS, FREE_FEATURES, PRICING, PRO_FEATURES, TRIAL_SUMMARY } from "../src/data/plan-features.ts";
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
    `<link rel="stylesheet" href="/styles/pricing.css?v=008fa1906d47" data-precedence="page" />`,
    `<main data-prerendered-route="/pricing">`,
    `<section class="panel t-dark plans pricing"><div class="panel-inner">`,
    `<div class="pricing-heading"><h1>Plans and pricing</h1>`,
    `<nav aria-label="Pricing sections"><a class="sl-link" href="#enterprise">Enterprise</a><a class="sl-link" href="#licensing">Licensing</a></nav></div>`,
    `<p class="pricing-provider">${esc(PRICING.provider)}</p>`,
    `<div class="plan-grid">`,
    `<article class="pricing-free"><div><h2>Free on one computer</h2><p>${esc(PRICING.local)}</p></div>`,
    `<div class="pricing-download"><p class="plan-price" data-type="ui">$0 · No Vapor sign-in</p><a href="/download" class="btn">Download Vapor</a></div></article>`,
    `<article class="plan-pro" id="cloud-relay"><div><h2>Vapor Pro</h2><p>${esc(PRICING.remote)}</p></div>`,
    `<div class="pricing-billing"><a class="btn btn-primary" href="${esc(PORTAL_PATH)}">Choose a plan or manage billing</a><p class="plan-note">${esc(TRIAL_SUMMARY)}</p></div>`,
    `<div class="pricing-hosting"><p>${esc(PRICING.hosting)}</p><a class="sl-link" href="/docs/cloud-relay">${esc(PRICING.guide)}</a></div></article>`,
    `<details class="pricing-features" data-example="pricing-features"><summary>Compare plan features</summary><div>`,
    `<section><h3>Included with both plans</h3><ul class="plan-features">`,
    ...FREE_FEATURES.map((detail) => `<li>${markedHarnessText(esc(detail))}</li>`),
    `</ul><p class="plan-note">${esc(CLI_TERMS)}</p></section>`,
    `<section><h3>Vapor Pro adds</h3><ul class="plan-features">`,
    ...PRO_FEATURES.map(({ title, parts }) => {
      const text = parts.map((part) => typeof part === "string"
        ? markedHarnessText(esc(part)) : `<a class="sl-link" href="${esc(part.href)}">${esc(part.label)}</a>`).join("");
      return `<li><strong>${esc(title)}.</strong> ${text}</li>`;
    }),
    `</ul><a href="/app" class="sl-link">See Mac and iOS apps</a></section></div></details></div>`,
    `<div class="pricing-services">`,
    `<article id="enterprise"><h2>Vapor Enterprise</h2><p class="plan-price" data-type="ui">${esc(ENTERPRISE_PRICE)}</p>`,
    `<p>Vapor creator <a class="sl-link" href="${esc(ENTERPRISE_BEN)}">Ben Guo</a> ${esc(ENTERPRISE_SUPPORT)}</p>`,
    `<details data-example="pricing-booking"><summary>How booking works</summary><ol class="plan-steps">`,
    ...ENTERPRISE_STEPS.map((step) => `<li>${esc(step)}</li>`),
    `</ol><p class="plan-note">Booking a call does not start an Enterprise subscription.</p></details>`,
    `<div class="pricing-booking"><a class="btn" href="${esc(BOOKING_PATH)}">Book a call</a><p class="plan-note">${esc(BOOKING_REQUIREMENT)}</p></div></article>`,
    `<article id="licensing"><h2>${esc(COMMERCIAL_LICENSING.title)}</h2>`,
    `<p>${esc(COMMERCIAL_LICENSING.description)} <a class="sl-link" href="${esc(REPOS.vapor)}/blob/main/LICENSE">${esc(COMMERCIAL_LICENSING.source)}</a>.</p>`,
    `<div class="pricing-booking"><a class="btn" href="${esc(BOOKING_PATH)}">${esc(COMMERCIAL_LICENSING.action)}</a><p class="plan-note">${esc(BOOKING_REQUIREMENT)}</p></div></article></div>`,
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
    ["/app", "/privacy", "/vlint"].includes(routePath) ||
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
    case "/prompts":
      return renderToStaticMarkup(createElement("main", { "data-prerendered-route": routePath },
        createElement(bundle.PromptsPage, { interactive: false })));
    case "/directory":
      return renderToStaticMarkup(createElement("main", { "data-prerendered-route": routePath }, createElement(bundle.DirectoryPage, { interactive: false })));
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
