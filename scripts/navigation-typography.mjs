// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { inspectPage } from "@vaportown/vlint";
import { HARNESS_META, OPENCODE_CLIENT } from "../apps/web/src/data/harnesses.ts";
import { assertVerticalAlignment } from "./navigation-assertions.mjs";

// Pin both halves of mixed content independently of the markup and the CSS.
// Changing a caption to a div or marking an entire card as UI must be observable.
const runsByPath = new Map([
  ["/compare/cline-windsurf-and-copilot-cli-vs-terminal-agents", [
    ["tbody tr > :first-child a", "ui"], ['td[data-label="Working area"]', "reading"],
  ]],
  ["/docs/cli-skills-and-mcp-setup", [
    ['td[data-label="What to add"] a', "ui"], ['td[data-label="Missing piece"]', "reading"],
  ]],
  ["/docs/clawhub-and-agent-skills-browser-automation", [
    ['td[data-label="GitHub install command"]', "ui"], ['td[data-label="GitHub install command"] code', "code"],
  ]],
  ["/privacy", [
    ['td[data-label="Event properties"]', "ui"], ['td[data-label="What it records"]', "reading"],
  ]],
  ["/blog/above-the-harness", [
    ['td[data-label="Tool"] a', "ui"], ['td[data-label="How to compare the fixes"]', "reading"],
  ]],
  ["/blog/spec-driven-development-tools", [['td[data-label="Meaning"]', "reading"]]],
  ["/harness", [
    ['td[data-label="Forge"] strong', "ui"], ['td[data-label="Custom host or region"]', "reading"],
    ['td[data-label="Custom host or region"] code', "code"], ['td[data-label="Sign-in on the host"] code', "code"],
  ]],
  ["/", [[".hero-sub", "reading"], [".home-install-mac p", "reading"], [".home-install-mac .btn", "reading"],
    [".home-text-action", "reading"], [".home-install summary", "reading"]]],
  ["/app", [[".hero-claim", "ui"], [".section-lead", "reading"], [".home-install-mac p", "ui"]]],
  ["/directory", [[".directory-full", "ui"], [".directory-summary", "reading"], [".directory-summary a", "ui"]]],
  ["/download", [["#mac > p", "ui"], ["#mac .dl-guide p", "reading"],
    ["#cli > p", "ui"], ["#cli .dl-guide p", "reading"]]],
  ["/pricing", [[".plan-price", "ui"], [".plan-features li", "reading"]]],
  ["/models/deepseek-coding-models-api-pricing", [
    ['td[data-label="Plan or model"]', "ui"], ['td[data-label="Notes"]', "reading"],
    ['a[href="https://api-docs.deepseek.com/quick_start/pricing"]', "ui"],
  ]],
  ["/workflows/review-a-change", [[".wf-map-label h2", "ui"], [".wf-map-label span", "reading"]]],
  ["/prompts", [[".pa-detail h2", "ui"], [".pa-detail blockquote", "reading"],
    [".pa-method dd", "reading"], [".pa-day p", "ui"], [".pa-log blockquote", "reading"],
    ["#prompt-activity p", "reading"], ["#prompt-activity .pa-meta", "ui"]]],
  ["/vapor-spec", [[".spec-trace figcaption", "ui"], [".spec-trace code", "code"], [".spec-trace li p", "reading"]]],
  ["/vlint", [[".dev-example figcaption", "reading"], [".dev-example output", "reading"], [".guide-links a", "ui"]]],
  ["/vocab/tooltip", [[".vv-term-summary", "reading"], [".vv-anatomy-chip", "reading"], [".vv-anatomy-chip strong", "ui"]]],
  ["/music/docs", [["#pages td.is-prose", "reading"], ["#pages td:not(.is-prose)", "ui"], ["#pages code", "code"]]],
]);

async function showDirectorySummaries(page) {
  await page.locator(".directory-short").first().waitFor({ state: "visible" });
  await checkExamples(page, [[".directory-short", "ui"]]);
  await page.locator("#directory-summaries").check();
  await page.locator(".directory-full").first().waitFor({ state: "visible" });
  await page.locator(".directory-summary").first().waitFor({ state: "visible" });
}

async function checkExamples(page, examples) {
  for (const [selector, expected] of examples) {
    const face = await page.locator(selector).first().evaluate(el => getComputedStyle(el).fontFamily);
    assert.ok(face.includes(expected === "reading" ? "IBM Plex Sans" : "OpenMono Nerd"),
      [page.url(), selector, face, expected].join(" "));
  }
}

// The focused handoff walk also checks these samples on the homepage.
export async function checkSignInTypography(page) {
  await checkExamples(page, [
    [".bh-signin .bh-login button", "ui"], [".bh-signin .bh-login p", "reading"],
    [".bh-signin .bh-instruction strong", "reading"], [".bh-signin .bh-instruction small", "ui"],
  ]);
}

// spec[verify ui.design.site-and-app]
// Check the reading view on a phone and the interactive page on desktop.
// Script-free HTML cannot rely on client code to repair a missing label.
async function checkHarnessNames(page, path) {
  const clients = Object.values(HARNESS_META);
  if (path === "/" || path === "/harness") {
    const names = page.locator(".hero-sub .harness-name");
    assert.deepEqual(await names.allTextContents(), [...clients, OPENCODE_CLIENT].map(client => client.label), path);
  }
  if (path === "/harness") {
    const cards = page.locator("#commands .col-card");
    assert.deepEqual(await cards.locator("h3 .harness-name").allTextContents(), clients.map(client => client.label));
    assert.deepEqual(await cards.locator("code").allTextContents(), clients.map(client => "vapor " + client.binary));
  }
  if (path === "/docs/cli-skills-and-mcp-setup") {
    const link = page.getByRole("link", { name: "Antigravity", exact: true })
      .and(page.locator('td a[href="https://antigravity.google/docs/skills/"]'));
    assert.equal(await link.locator(".harness-name").count(), 1, "Keep the mark inside the named skills link.");
  }
  const failures = await page.locator(".harness-name").evaluateAll(async labels => {
    const problems = [];
    const context = document.createElement("canvas").getContext("2d");
    for (const label of labels) {
      const icon = label.querySelector(":scope > img");
      if (!icon || icon.getAttribute("alt") !== "" || label.querySelector("a, button, .harness-name") ||
          label.closest("pre, code, kbd, select, [data-type=code]") || label.tabIndex >= 0) {
        problems.push([label.textContent, "duplicate, interactive, or literal"]);
        continue;
      }
      if (!label.getClientRects().length) continue;
      await icon.decode();
      const box = icon.getBoundingClientRect();
      const style = getComputedStyle(label);
      const em = parseFloat(style.fontSize);
      if (box.width < .8 * em || box.width > 1.3 * em || Math.abs(box.height - box.width) > 1) {
        problems.push([label.textContent, "size", box.width, box.height, em]);
      }
      if (label.closest(".hero-sub, #commands h3")) {
        // Compare the icon center with the ink of a capital, independent of line spacing.
        const baseline = document.createElement("span");
        baseline.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline";
        label.append(baseline);
        const y = baseline.getBoundingClientRect().top;
        baseline.remove();
        context.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
        const center = y - context.measureText("H").actualBoundingBoxAscent / 2;
        if (Math.abs(box.top + box.height / 2 - center) > 1) problems.push([label.textContent, "alignment"]);
        const chip = style.boxShadow !== "none";
        if (chip !== Boolean(label.closest(".hero-sub"))) problems.push([label.textContent, "border"]);
      }
      const list = label.closest(".page-outline ol");
      if (list && list.scrollWidth > list.clientWidth + 1) problems.push([label.textContent, "outline overflow"]);
    }
    return problems;
  });
  assert.deepEqual(failures, [], path);
}

// Distinguish code and interface even though both ship with the same family.
// This is the last check in the script-free context, after the unmodified page.
async function checkRoleBoundaries(page) {
  const families = await page.evaluate(() => {
    const root = document.documentElement.style;
    root.setProperty("--font-ui", "monospace");
    root.setProperty("--font-code", "serif");
    root.setProperty("--font-reading", "sans-serif");
    const sample = document.createElement("section");
    sample.innerHTML = `
      <h2>Heading <code>command</code></h2>
      <p>Instructions <a href="#here"><em>link</em></a> <kbd>Esc</kbd> <span class="nf-glyph" aria-hidden="true">&#xf09b;</span></p>
      <p data-type="ui">Version <span data-type="code">path</span></p>
      <nav><ul data-type="reading"><li>First step <button>Next</button></li></ul></nav>
      <table><tbody><tr><td class="is-prose" data-label="Note">Explanation</td></tr></tbody></table>`;
    document.body.append(sample);
    const name = (selector, pseudo) => getComputedStyle(sample.querySelector(selector), pseudo).fontFamily;
    return {
      heading: name("h2"), command: name("code"), link: name("em"), key: name("kbd"),
      version: name("p[data-type]"), path: name('[data-type="code"]'), step: name("li"), button: name("button"),
      symbol: name(".nf-glyph").split(",")[0], note: name("td"), label: name("td", "::before"),
    };
  });
  assert.deepEqual(families, {
    heading: "monospace", command: "serif", link: "sans-serif", key: "monospace",
    version: "monospace", path: "serif", step: "sans-serif", button: "monospace",
    symbol: '"OpenMono Nerd"', note: "sans-serif", label: "monospace",
  });
}

// Crawl each document family and every guide linked by the real documentation index.
// Canvas and WebGL lettering is checked at its source in site-typography.test.ts.
export async function verifySiteTypography(page, origin) {
  const routes = new Map([
    ["/docs", ".docs-nav-list"], ["/harness", ".hero-claim"],
    ["/app", ".hero-claim"], ["/forum", ".hero-claim"],
    ["/browser", ".browser-intro h1"], ["/download", "h1"], ["/compare", "h1"],
    ["/compare/cline-windsurf-and-copilot-cli-vs-terminal-agents", ".doc-table.cmp-table"],
    ["/models", ".vt-model-picker .ui-select-trigger"],
    ["/models/deepseek-coding-models-api-pricing", ".doc-table.cmp-table"],
    ["/buildlog", ".bv-day-card"], ["/prompts", ".pa-page blockquote"], ["/blog", ".vb-title"],
    ["/news", ".vn-story"], ["/directory", ".directory-short"], ["/workflows", ".wf-head"],
    ["/pricing", "h1"], ["/pricing?checkout=canceled", ".status-banner"],
    ["/account", "h1"], ["/account?enterprise=1", "#account-email"], ["/device", "h1"], ["/auth", "h1"], ["/auth/verify", "h1"],
    ["/developers", "h1"], ["/cumulus", ".dev-example"], ["/vapor-spec", ".spec-trace"],
    ["/vlint", "h1"], ["/vlint/docs/findings", "h1"], ["/vocab/tooltip", "h1"],
    ["/tools", "h1"], ["/tools/theme-contrast-checker", "h1"],
    ["/workflows/review-a-change", "h1"], ["/templates", "h1"], ["/privacy", "h1"],
    ["/music", "#listen"], ["/music/transfer", "#file"], ["/music/docs", "h1"],
    ["/music/808-drum-machine", "h1"],
  ]);
  const webglRoutes = [
    ["/music/play", "#field"],
    ["/", ".hero-claim"],
  ];
  const readings = [];

  // Check the shipped HTML on a phone before the router can replace it.
  const browser = page.context().browser();
  const reader = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 780 } });
  try {
    const mobile = await reader.newPage();
    for (const path of [
      "/", "/download", "/pricing", "/prompts", "/directory", "/vapor-spec",
      "/models/deepseek-coding-models-api-pricing", "/blog/above-the-harness", "/harness",
      "/compare/cline-windsurf-and-copilot-cli-vs-terminal-agents",
      "/docs/cli-skills-and-mcp-setup", "/docs/clawhub-and-agent-skills-browser-automation", "/privacy",
    ]) {
      const response = await mobile.goto(origin + path);
      assert.equal(response?.status(), 200, path);
      if (path === "/directory") await showDirectorySummaries(mobile);
      await checkExamples(mobile, runsByPath.get(path));
      await checkHarnessNames(mobile, path);
      assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
    }
    const column = mobile.locator("td.is-prose[data-label]").first();
    const [label, body] = await column.evaluate(el => [
      getComputedStyle(el, "::before").fontFamily, getComputedStyle(el).fontFamily,
    ]);
    assert.match(label, /OpenMono Nerd/);
    assert.match(body, /IBM Plex Sans/);
    await checkRoleBoundaries(mobile);
  } finally {
    await reader.close();
  }

  async function checkRoute(path, marker, { navTimeout, status = 200 } = {}) {
    const response = await page.goto(origin + path, navTimeout ? { timeout: navTimeout } : undefined);
    assert.equal(response?.status(), status, path);
    await page.locator("main[data-prerendered-route]").waitFor({ state: "detached" });
    await page.locator(marker).first().waitFor({ state: "attached" });
    if (path === "/browser") {
      await checkSignInTypography(page);
      await page.locator(".browser-guides #agents > summary").click();
      await page.locator(".browser-guides .ps-note").first().waitFor({ state: "visible" });
    }
    if (path === "/directory") await showDirectorySummaries(page);
    if (path === "/music/docs") await page.locator("html[data-docs=ready]").waitFor();
    if (path === "/vocab/tooltip") {
      await page.getByRole("button", { name: /^Parts \(/ }).click();
      await page.locator(".vv-anatomy-chip").first().waitFor({ state: "visible" });
    }
    if (path === "/docs") {
      const guides = await page.locator(".docs-nav-list a").evaluateAll(links => links.map(a => a.pathname));
      assert.ok(guides.length, "The documentation index must expose guides to check.");
      for (const guide of guides) routes.set(guide, ".docs-nav-list");
    }
    if (path === "/blog") {
      const posts = await page.locator(".vb-index-list h2 a").evaluateAll(links => links.map(a => a.pathname));
      assert.ok(posts.length >= 3, "The blog index must expose published essays to check.");
      for (const post of posts) routes.set(post, ".vb-title");
    }
    if (path === "/news") {
      const story = await page.locator(".vn-story h3 a").first().evaluate(link => link.pathname);
      routes.set(story, ".vn-copy");
    }
    // spec[verify ui.design.site-and-app]
    const result = await page.evaluate(async () => {
      const mono = "OpenMono Nerd";
      const reading = "IBM Plex Sans";
      // The nearest role wins, including a paragraph inside a navigation card
      // or a monospace shortcut inside a link in that paragraph.
      const prose = "p, blockquote, figcaption, ul, ol, td.is-prose, .status-banner";
      const ui = "nav, nav ul, nav ol, h1, h2, h3, h4, h5, h6, th, dt, summary, label, legend, time, " +
        "button, input, option, select, optgroup, textarea, [role=button], .btn, .nf-glyph, svg";
      const owner = [prose, ui, "pre, code, kbd, samp, [data-type]"].join(", ");
      function expectedFamily(element) {
        if (element.closest('.bh-window svg[data-sample-site="calendar"]')) return "-apple-system";
        const run = element.closest(owner);
        if (run?.hasAttribute("data-type")) {
          const type = run.getAttribute("data-type");
          if (!["ui", "code", "reading"].includes(type)) return "Unknown type " + type;
          return type === "reading" ? reading : mono;
        }
        return run?.matches(prose) && !run.matches(ui) ? reading : mono;
      }
      const faces = await document.fonts.load('16px "OpenMono Nerd"', "Vapor");
      await document.fonts.ready;
      const violations = [];
      let elements = 0;
      let paragraphs = 0;
      function check(element, pseudo) {
        const family = getComputedStyle(element, pseudo).fontFamily.split(",")[0].trim().replace(/["']/g, "");
        const target = expectedFamily(element);
        if (target === reading) paragraphs++;
        if (family !== target) violations.push({
          tag: element.localName, class: element.getAttribute("class"), parent: element.parentElement?.className,
          pseudo, family, target,
        });
        elements++;
      }
      for (const element of document.body.querySelectorAll("*")) {
        if (element.matches("script, style, noscript, title, desc") || !element.getClientRects().length) continue;
        const ownsText = Array.from(element.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim());
        if (ownsText || element.matches("button, input, select, textarea")) check(element);
        if (element.matches("input[type=file]")) check(element, "::file-selector-button");
      }
      const readingLoaded = [...document.fonts].some(face =>
        face.family.includes(reading) && face.status === "loaded" && face.weight === "400" && face.style === "normal");
      return { loaded: faces.some(f => f.status === "loaded"), elements, paragraphs, readingLoaded, violations };
    });
    assert.ok(result.loaded && result.elements > 0, `${path} must render text with its local OpenMono face.`);
    assert.deepEqual(result.violations, [], path);
    await assertVerticalAlignment(page);
    const examples = runsByPath.get(path);
    if (examples) await checkExamples(page, examples);
    await checkHarnessNames(page, path);
    if (path === "/music/docs") {
      // The editor enhances a sample below the introduction. It must leave the reader at the title.
      await page.locator(".score-source .cm-editor").first().waitFor();
      const offset = await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return scrollY;
      });
      assert.equal(offset, 0, "Loading the score editor scrolled past the introduction");
      const codeFaces = await page.locator(".score-source").first().evaluate(editor => {
        const root = document.documentElement.style;
        const saved = root.getPropertyValue("--font-code");
        root.setProperty("--font-code", "serif");
        try {
          return ["textarea", ".cm-scroller", ".cm-content"].map(selector =>
            getComputedStyle(editor.querySelector(selector)).fontFamily);
        } finally {
          root.setProperty("--font-code", saved);
        }
      });
      assert.deepEqual(codeFaces, ["serif", "serif", "serif"]);
    }
    if (["/", "/app", "/docs", "/blog", "/news"].includes(path)) {
      assert.ok(result.paragraphs, `${path} must contain visible prose.`);
    }
    if (result.paragraphs) assert.ok(result.readingLoaded, `${path} must render prose with the bundled IBM Plex Sans.`);
    readings.push({ path, elements: result.elements, paragraphs: result.paragraphs });
  }

  for (const [path, marker] of routes) {
    await checkRoute(path, marker);
  }

  for (const path of ["/blog/no-such-essay", "/docs/no-such-guide", "/no-such-route"]) {
    await checkRoute(path, ".not-found-heading", { status: 404 });
  }

  // Verify signed-in Account & Cloud Relay banners (active Pro + empty devices) and negative control before WebGL pages.
  const mockSignedIn = async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === "/api/auth/session") {
      return route.fulfill({
        json: {
          authenticated: true,
          authMode: "live",
          user: { id: "u-fixture", email: "pro@vapor.town" },
          session: null,
          passkeys: [],
        },
      });
    }
    if (pathname === "/api/billing/status") {
      return route.fulfill({
        json: {
          plan: "pro",
          status: "active",
          active: true,
          currentPeriodEndMs: null,
          cancelAtPeriodEnd: false,
          priceMonthlyUsd: 10,
          configured: true,
        },
      });
    }
    if (pathname === "/api/account/enterprise") return route.fulfill({ json: { state: "idle" } });
    if (pathname === "/api/iphone-beta") return route.fulfill({ json: { userId: "u-fixture", requestedAtMs: null } });
    if (pathname === "/api/devices") {
      return route.fulfill({ json: { devices: [] } });
    }
    return route.fallback();
  };
  await page.route("**/api/**", mockSignedIn);
  try {
    await page.goto(`${origin}/account?checkout=success`);
    await page.getByText("No devices paired.", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Request iPhone beta access", exact: true }).waitFor();
    await assertVerticalAlignment(page);
    await checkExamples(page, [
      [".status-banner-icon .nf-glyph", "ui"],
      [".status-banner-icon > span:has(code)", "reading"],
      [".status-banner-icon code", "code"],
    ]);
    const brokenStyle = await page.addStyleTag({
      content: ".status-banner-icon { display: block !important; } .nf-glyph { vertical-align: baseline !important; }",
    });
    try {
      const sentinel = await page.evaluate(inspectPage, {
        scope: null,
        touch: false,
        tapTarget: 24,
        scroll: false,
        scripts: false,
      });
      const offCenter = sentinel.findings.filter(f => f.kind === "off-center");
      assert.ok(offCenter.length >= 2, "vlint off-center check must reject baseline-drifted status-banner icons.");
    } finally {
      await brokenStyle.evaluate(el => el.remove());
    }
    await assertVerticalAlignment(page);
    readings.push({ path: "/account?checkout=success", elements: 2, negativeControlRejected: true });
  } finally {
    await page.unroute("**/api/**", mockSignedIn);
  }

  // Check WebGL documents last and release their renderer state before compact navigation runs.
  for (const [path, marker] of webglRoutes) {
    await checkRoute(path, marker, { navTimeout: 30_000 });
  }
  await page.goto("about:blank", { timeout: 30_000 });
  return readings;
}
