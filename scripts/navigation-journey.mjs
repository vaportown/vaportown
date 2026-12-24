// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { assertReadableOverlay, assertSyntaxHighlighting, assertViewport, openInteractivePage } from "./navigation-assertions.mjs";
import { verifyMusicTransfer } from "./music-transfer.mjs";
import { verifyToolInputs } from "./tool-inputs.mjs";
import { verifySiteTypography } from "./navigation-typography.mjs";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to a fresh build served on a loopback origin.");
const origin = new URL(base).origin;
const output = process.env.VLINT_WALK_DIR;
const contrastOnly = process.argv.includes("--contrast-only");
const legacy = process.argv.includes("--legacy-menu-buttons");
const ALLOWED_SECTIONS = new Set([
  "docs",
  "appearance",
  "search",
  "mobile",
  "recovery",
  "orbit",
  "typography",
  "coastal",
]);
const section = process.argv.find(value => value.startsWith("--section="))?.split("=")[1];
const requestedSections = section ? section.split(",").filter(Boolean) : null;
assert.ok(
  requestedSections === null ||
    (requestedSections.length > 0 && requestedSections.every(name => ALLOWED_SECTIONS.has(name))),
  "Use --section=docs|appearance|search|mobile|recovery|orbit|typography|coastal (comma-separated) for a focused rerun.",
);
const runs = name => !requestedSections || requestedSections.includes(name);
const softwareWebGL = process.platform === "linux" || process.argv.includes("--software-webgl");
const browserOptions = { args: softwareWebGL ? [
  "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
] : [] };
const canvasReadyBudget = softwareWebGL ? 45_000 : 15_000;
// Keep the desktop CSS viewport and real shaders/controls. A software renderer
// draws a quarter of the pixels; navigation coverage still uses DPR 1.
const orbitPixelRatio = softwareWebGL ? 0.5 : 1;
let owned = await openBrowser(browserOptions);
console.log(JSON.stringify(owned.receipt));
const receipts = [];
const errors = [];
const consoleWarnings = [];
let context;
// The fixture returns a coarse forecast on load. A location request
// switches the response to the rounded cell used in the recovery test.
function weatherForecast(refined) {
  const hour = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  return {
    v: 1, source: "fixture", precise: refined,
    cell: refined ? { lat: 12.25, lon: -42.75 } : { lat: 48.25, lon: 11.5 },
    hours: [0, 1, 2].map(offset => ({ t: hour + offset * 3_600_000, temp: 18 })),
  };
}
const weatherQueries = [];
let activeState = "starting";
let originalFailure;

async function freshBrowser(state) {
  try {
    await context?.close();
  } finally {
    context = undefined;
    await owned.close();
  }
  owned = await openBrowser(browserOptions);
  console.log(JSON.stringify({ state, browser: owned.receipt, softwareWebGL }));
}

// Avoid synchronous WebGL readbacks while measuring renderer responsiveness.
function pageDiagnostics() {
  const canvas = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
  const style = canvas ? getComputedStyle(canvas) : null;
  return {
    readyState: document.readyState, title: document.title,
    coarsePointer: matchMedia("(pointer: coarse)").matches, devicePixelRatio,
    hardwareConcurrency: navigator.hardwareConcurrency,
    statuses: Array.from(document.querySelectorAll('[role="status"]')).map(element => element.textContent?.slice(0, 500)),
    buttons: Array.from(document.querySelectorAll("button")).slice(0, 30).map(element => ({
      label: element.getAttribute("aria-label") ?? element.textContent?.trim(),
      pressed: element.getAttribute("aria-pressed"),
    })),
    canvas: canvas ? { width: canvas.width, height: canvas.height,
      bounds: canvas.getBoundingClientRect().toJSON(), opacity: style.opacity,
      cursor: style.cursor, pointerEvents: style.pointerEvents } : null,
  };
}

async function boundedDiagnostics(page) {
  let timer;
  try {
    return await Promise.race([
      page.evaluate(pageDiagnostics).catch(error => ({ unavailable: error.message })),
      new Promise(resolve => { timer = setTimeout(() => resolve({ unavailable: "Page did not answer diagnostics within 2s." }), 2000); }),
    ]);
  } finally { clearTimeout(timer); }
}

async function canvasReady(page, state, selector = 'canvas[aria-label^="3D MacBook Air terminal mockup"]') {
  const started = Date.now();
  await page.waitForFunction((sel) => {
    const element = document.querySelector(sel);
    return element && getComputedStyle(element).opacity === "1" &&
      element.closest("[aria-busy]")?.getAttribute("aria-busy") === "false";
  }, selector, { timeout: canvasReadyBudget });
  const receipt = { state, canvasReadyMs: Date.now() - started, canvasReadyBudget,
    softwareWebGL, ...await boundedDiagnostics(page) };
  receipts.push(receipt);
  console.log(JSON.stringify(receipt));
}

async function freshPage(touch = false, graphics = false) {
  await context?.close();
  context = await owned.browser.newContext({ viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce", hasTouch: touch, isMobile: touch,
    deviceScaleFactor: graphics ? orbitPixelRatio : 1 });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/session") return route.fulfill({ json: {
      authenticated: false, authMode: "live", user: null, session: null, passkeys: [],
    } });
    if (url.pathname === "/api/analytics/config") return route.fulfill({ json: { enabled: false } });
    if (url.pathname === "/api/weather") {
      weatherQueries.push(url.search);
      return route.fulfill({ json: weatherForecast(url.searchParams.has("lat")) });
    }
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(graphics ? canvasReadyBudget : 10_000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (["warning", "error"].includes(message.type()) && consoleWarnings.length < 40) {
      consoleWarnings.push({ state: activeState, type: message.type(), text: message.text().slice(0, 1000) });
    }
  });
  page.on("crash", () => {
    if (consoleWarnings.length < 40) consoleWarnings.push({ state: activeState, type: "crash", text: "Page crashed." });
  });
  return page;
}

async function checkpoint(locator, name, timeout = 10_000) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await locator.screenshot({ path: join(output, name), timeout });
}

async function inspect(page, locator, state) {
  activeState = state;
  await assertViewport(page, locator);
  receipts.push({ state, ...await assertReadableOverlay(locator) });
}

async function focusIs(locator, message) {
  assert.ok(await locator.evaluate(element => element === document.activeElement), message);
  assert.ok(await locator.evaluate(element => {
    const box = element.getBoundingClientRect();
    return box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1;
  }), "The focused navigation destination must be visible inside the viewport.");
}

async function commandShortcut(page) {
  const modifier = await page.evaluate(() => /Mac|iPhone|iPad|iPod/i.test(navigator.platform))
    ? "Meta" : "Control";
  await page.keyboard.press(`${modifier}+k`);
}

async function assertCovered(locator) {
  assert.equal(await locator.getAttribute("aria-hidden"), "true", "Covered dialogs must leave the accessibility tree.");
  assert.ok(await locator.evaluate(element => element.parentElement.parentElement.inert),
    "Covered dialogs must not receive pointer or keyboard focus.");
}

async function scanScroll(page, locator, state) {
  await locator.evaluate(element => { element.scrollTop = 0; });
  let last = -1;
  for (let step = 0; step < 20; step += 1) {
    const current = await locator.evaluate(element => element.scrollTop);
    if (current === last) return;
    await inspect(page, locator, `${state}:${step}`);
    last = current;
    await locator.evaluate(element => { element.scrollTop += Math.max(1, element.clientHeight * 0.8); });
  }
  assert.fail(`${state} needs more than 20 screens of navigation.`);
}

async function verifySuiteCards(page) {
  for (const path of ["/docs/missions", "/blog", "/news"]) {
    activeState = "suite-" + path.slice(1).replaceAll("/", "-") + "-" + page.viewportSize().width;
    await openInteractivePage(page, origin + path);
    const suite = page.locator("aside.vs-cta");
    if (path.startsWith("/docs/")) {
      await page.getByRole("navigation", { name: "Adjacent documentation" }).waitFor();
      await assertViewport(page, page.locator(".docs-article h1"));
      assert.equal(await suite.count(), 0, "Docs should continue to the next guide without a promotion.");
    } else {
      await suite.waitFor();
      assert.equal(await suite.getByRole("link").count(), 1, activeState);
      const link = suite.getByRole("link", { name: "Download Vapor" });
      assert.equal(await link.getAttribute("href"), "/download");
      assert.ok(await suite.evaluate(el => el.scrollWidth <= el.clientWidth), activeState);
    }
    receipts.push({ state: activeState, promotions: await suite.count() });
  }
}

async function assertHeaderLayout(page) {
  const header = page.getByRole("banner");
  const aligned = await header.evaluate(async element => {
    await document.fonts.ready;
    const bar = element.getBoundingClientRect();
    return Array.from(element.querySelectorAll("button, a")).every(control => {
      const box = control.getBoundingClientRect();
      if (!box.width) return true;
      return box.left >= bar.left && box.right <= bar.right &&
        Math.abs(box.y + box.height / 2 - (bar.y + bar.height / 2)) < 1;
    });
  });
  assert.ok(aligned, `Keep header controls on one row at ${page.viewportSize().width}px.`);
}

async function desktopDocs(page, size) {
  activeState = `docs-${size.width}`;
  await page.setViewportSize(size);
  await openInteractivePage(page, `${origin}/app`);
  await assertHeaderLayout(page);
  // spec[ref ui.design.site-and-app]
  const download = page.getByRole("banner").getByRole("button", { name: "Download", exact: true });
  const radius = element => getComputedStyle(element).borderRadius;
  assert.equal(await download.evaluate(radius), await page.getByRole("link", { name: "Download Vapor for Mac", exact: true }).evaluate(radius),
    "The header Download button must share the primary action radius.");
  if (size.width === 1440) await checkpoint(page.getByRole("banner"), "00-desktop-navigation.png");
  const trigger = page.getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "Docs", exact: true });
  await trigger.click();
  const menu = page.getByRole("menu", { name: "Docs", exact: true });
  await menu.waitFor();
  await page.mouse.move(0, 0);
  if (legacy) {
    // #45 changed non-native menu rows into buttons on a dark overlay but left light UA defaults.
    // This diagnostic recreates that omission in dark mode without changing the built app.
    await page.emulateMedia({ colorScheme: "dark" });
    await menu.locator("a.ui-menu-item").evaluateAll(links => {
      for (const link of links) {
        const button = document.createElement("button");
        button.className = link.className;
        button.setAttribute("role", "menuitem");
        button.append(...link.childNodes);
        link.replaceWith(button);
      }
    });
    await page.addStyleTag({ content: ".ui-menu-item { background: revert !important; border: revert; appearance: auto; color: #f2f2f0 !important; color-scheme: light; transition: none !important; }" });
    await page.waitForFunction(() => {
      const item = document.querySelectorAll(".ui-menu-item")[1];
      return item && getComputedStyle(item).backgroundColor === "rgb(239, 239, 239)";
    });
    console.log(JSON.stringify({ legacyNativeButton: await itemsStyle(page) }));
  }
  const popover = page.locator(".ui-popover").filter({ has: menu });
  await scanScroll(page, popover, `docs-base-${size.width}`);
  if (size.width === 1440) await checkpoint(popover, "01-docs-open.png");
  if (size.height === 420) await checkpoint(popover, "02-docs-compact.png");
  if (!legacy && size.width === 1440) {
    const sentinel = await page.addStyleTag({ content:
      ".ui-menu-item { background: currentColor !important; transition: none !important; }",
    });
    try {
      await assert.rejects(() => assertReadableOverlay(popover), { name: "AssertionError" },
        "Contrast checks must reject unreadable menu item backgrounds.");
      receipts.push({ state: "native-button-negative-control", rejected: true });
    } finally {
      await sentinel.evaluate(element => element.remove());
    }
    await page.waitForFunction(() => {
      const item = document.querySelectorAll(".ui-menu-item")[1];
      return item && getComputedStyle(item).backgroundColor === "rgba(0, 0, 0, 0)";
    });
  }
  if (contrastOnly) return;
  const items = menu.getByRole("menuitem");
  const links = await items.evaluateAll(rows => rows.map(row => row.getAttribute("href")));
  assert.deepEqual(links, ["/docs/getting-started", "/docs/mac-app", "/docs/vapor-browser",
    "/docs/in-place-rotation", "/directory#docs"], "Keep a short guide list with a way to reach every guide.");
  const filter = popover.getByRole("searchbox", { name: "Filter Docs", exact: true });
  await filter.fill("zz-no-guide");
  await popover.getByRole("status").getByText("No matches").waitFor();
  assert.equal(await items.count(), 0);
  await filter.fill("gttngstrtd");
  await items.first().waitFor();
  assert.match(await items.first().innerText(), /Getting Started/i);
  if (size.height === 420) await checkpoint(popover, "01b-filter-docs.png");
  await filter.fill("");
  await filter.press("ArrowDown");
  await focusIs(items.first(), "ArrowDown leaves the filter for the first guide.");
  const final = items.last();
  await final.hover();
  await inspect(page, popover, `docs-hover-${size.width}`);
  await page.keyboard.press("Home");
  await focusIs(items.first(), "Home must focus the first guide.");
  await page.keyboard.press("ArrowDown");
  await focusIs(items.nth(1), "ArrowDown must move through guide choices.");
  await inspect(page, popover, `docs-keyboard-${size.width}`);
  await page.keyboard.press("End");
  await focusIs(final, "End must make the final guide reachable.");
  await inspect(page, popover, `docs-final-${size.width}`);
  await commandShortcut(page);
  const search = page.getByRole("dialog", { name: "Command Palette", exact: true });
  await search.waitFor();
  await focusIs(search.getByRole("combobox", { name: "Search commands" }), "Search over Docs must receive focus.");
  await page.keyboard.press("Escape");
  assert.equal(await search.count(), 0, "First Escape must dismiss Search above Docs.");
  await menu.waitFor();
  await focusIs(final, "Closing Search must return to the previously focused guide.");
  await page.keyboard.press("Escape");
  assert.equal(await menu.count(), 0, "Escape must dismiss Docs.");
  await focusIs(trigger, "Escape must restore the Docs trigger.");
  await page.keyboard.press("ArrowDown");
  await menu.waitFor();
  await focusIs(items.first(), "ArrowDown on the trigger must open the first guide.");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/docs/getting-started");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await assertSyntaxHighlighting(page, "/docs/getting-started");
  await trigger.click();
  await menu.waitFor();
  await page.mouse.click(2, size.height - 2);
  assert.equal(await menu.count(), 0, "Clicking outside must dismiss Docs.");
}

async function itemsStyle(page) {
  return page.locator(".ui-menu-item").nth(1).evaluate(element => ({
    text: element.textContent,
    color: getComputedStyle(element).color,
    background: getComputedStyle(element).backgroundColor,
  }));
}

async function duringStartup(page, path, chunk, inspect) {
  const matches = url => url.origin === origin && chunk.test(url.pathname);
  const release = Promise.withResolvers();
  await page.route(matches, async route => { await release.promise; await route.continue(); }, { times: 1 });
  try {
    const requested = page.waitForRequest(request => matches(new URL(request.url())));
    await page.goto(origin + path, { waitUntil: "domcontentloaded" });
    await requested;
    await inspect();
  } finally {
    release.resolve();
  }
  await page.locator("footer").waitFor();
}

function headingInView(el) {
  const bounds = el.getBoundingClientRect();
  const rail = document.querySelector(".ui-sticky-header-rail").getBoundingClientRect();
  return bounds.top >= rail.bottom - 1 && bounds.bottom <= innerHeight;
}

// While the route chunk is in flight the reader can already use the
// disclosure controls in the HTML. Preserve both choices and keyboard focus.
async function examplesDuringStartup(page) {
  for (const [path, chunk, selector] of [
    ["/vapor-spec", /\/VaporSpecPage-[^/]+\.js$/, "#citation details"],
    ["/cumulus", /\/DeveloperPages-[^/]+\.js$/, "#vendor-notice details"],
    ["/pricing", /\/PricingPage-[^/]+\.js$/, ".pricing details"],
  ]) {
    const examples = page.locator(selector);
    const focused = examples.last().locator("summary");
    const state = () => examples.evaluateAll(nodes => nodes.map(el => el.open));
    await duringStartup(page, path, chunk, async () => {
      assert.deepEqual(await state(), [path === "/vapor-spec", false]);
      if (path === "/vapor-spec") await examples.first().locator("summary").click();
      await focused.press("Enter");
      assert.deepEqual(await state(), [false, true]);
    });
    await page.locator("main[data-prerendered-route]").waitFor({ state: "detached" });
    assert.deepEqual(await state(), [false, true], path);
    await focusIs(focused, "Keep focus on the selected example when the route loads.");
    await page.keyboard.press("Space");
    assert.deepEqual(await state(), [false, false]);
  }
}

async function searchDuringStartup(page) {
  const search = page.getByRole("combobox", { name: "Search commands" });
  await duringStartup(page, "/pricing", /\/PricingPage-[^/]+\.js$/, async () => {
    await page.getByRole("link", { name: "Choose a plan or manage billing", exact: true }).focus();
    // Wait for the shortcut handler to take the key before the route loads.
    await page.waitForFunction(() => !document.activeElement.dispatchEvent(
      new KeyboardEvent("keydown", { key: "/", bubbles: true, cancelable: true }),
    ));
    await search.fill("workflows");
  });
  await focusIs(search, "The route must leave Search in control.");
  assert.equal(await search.inputValue(), "workflows");
  await search.fill("Claude Code");
  await page.locator('.ui-command-list [role="option"] .harness-name').first().waitFor();
  await focusIs(search, "Decorated results must leave Search in control.");
  await page.keyboard.press("Escape");
  await focusIs(page.getByRole("link", { name: "Open your account", exact: true }),
    "Escape returns to the same destination after the server link changes wording.");

  const guide = page.getByRole("heading", { name: "Check the public files" });
  await duringStartup(page, "/workflows/editorial-missions", /\/SystemsPage-[^/]+\.js$/, async () => {
    assert.equal(await page.locator(".workflow-steps > li:visible").count(), 1,
      "Keep a single step visible while the diagram code is downloading.");
    await guide.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  });
  assert.ok(await guide.evaluate(headingInView),
    "Keep the reading position when loading the interactive guide.");

  for (const [guide, section] of [
    ["mac-app", "install-app"],
    ["vapor-browser", "point-to-an-element"],
    ["mac-app", "reply"],
  ]) {
    await openInteractivePage(page, `${origin}/docs/${guide}#${section}`);
    const heading = page.locator(`main #${section} > h2`);
    await heading.waitFor();
    // The browser may adjust the scroll position after painting the guide.
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    assert.ok(await heading.evaluate(headingInView),
      `Keep the ${guide}#${section} heading below the header after startup.`);
  }
}

async function directoryNavigation(page, size) {
  const summaries = page.getByLabel("Show summaries");
  await duringStartup(page, "/directory", /\/DirectoryPage-[^/]+\.js$/, async () => {
    await summaries.press("Space");
    assert.ok(await summaries.isChecked());
  });
  await focusIs(summaries, "Keep focus on Show summaries when the directory loads.");
  assert.ok(await summaries.isChecked());
  const search = page.getByRole("searchbox", { name: "Find a page" });
  const entries = page.locator(".directory-entry");
  const total = await entries.count();
  await search.fill("workflows review");
  await page.locator('.directory-section a[href="/workflows/review-a-change.md"]').waitFor();
  assert.equal(await entries.count(), 1);
  assert.equal(await entries.getAttribute("href"), "/workflows/review-a-change");
  if (size.width === 1440) await checkpoint(page.locator(".directory"), "02a-workflow-summary.png");
  await search.fill("wrokflows");
  await page.getByRole("heading", { name: "No matching pages" }).waitFor();
  if (size.width === 320) await checkpoint(page.locator(".directory"), "02b-directory-empty.png");
  await page.getByRole("button", { name: "show all pages" }).click();
  await focusIs(search, "Return to the directory search after a miss.");
  assert.equal(await entries.count(), total);
  await search.fill("Astra");
  const codex = page.locator('.directory-entry[href="/models/codex-models"]');
  await codex.waitFor();
  const fullTitle = await codex.innerText();
  const twin = page.locator('.directory-section a[href="/models/codex-models.md"]');
  assert.ok(await page.getByRole("link", { name: fullTitle.trim() + " Markdown", exact: true }).isVisible());
  await summaries.uncheck();
  assert.ok(!await twin.isVisible());
  assert.notEqual((await codex.innerText()).trim(), fullTitle.trim());
  await search.fill("codex-models");
  await codex.waitFor();
  await search.press("Escape");
  assert.equal(await search.inputValue(), "");
  assert.equal(await entries.count(), total);
  await page.locator('.directory-jumps a[href="#docs"]').click();
  await page.waitForURL("**/directory#docs");
  assert.ok(await page.locator("h2#docs").evaluate(headingInView), "Keep the docs heading clear of the header.");

  // A command changes the route in place. Private metadata must stay with
  // the private page, and a return must restore the original public data.
  if (size.width !== 1440) return;
  const go = async path => {
    await page.getByRole("button", { name: "Open command palette" }).click();
    await page.getByRole("combobox", { name: "Search commands" }).fill(path);
    await page.getByRole("option").filter({ hasText: "(" + path + ")" }).press("Enter");
    await page.waitForURL(origin + path);
    await page.locator(`link[rel="canonical"][href="https://vapor.town${path}"]`).waitFor({ state: "attached" });
  };
  const robots = page.locator('meta[name="robots"]');
  const markdown = page.locator('link[rel="alternate"][type="text/markdown"]');
  const structured = page.locator('script[type="application/ld+json"]');
  const original = await structured.textContent();
  await go("/account");
  assert.equal(await robots.getAttribute("content"), "noindex, nofollow");
  assert.equal(await markdown.count(), 0);
  assert.equal(await structured.count(), 0);
  await go("/directory");
  assert.equal(await robots.count(), 0);
  assert.equal(await markdown.getAttribute("href"), "/directory.md");
  assert.equal(await structured.textContent(), original);
  await openInteractivePage(page, origin + "/auth");
  await go("/directory");
  assert.equal(await robots.count(), 0);
  assert.equal(await markdown.getAttribute("href"), "/directory.md");
  await go("/news");
  assert.equal(await page.locator('meta[property="og:type"]').getAttribute("content"), "website");
  assert.equal(await page.locator('link[href="/news/rss.xml"]').count(), 1);
  assert.equal(await page.locator('meta[property="og:video"][content$="/vapor-directory.mp4"]').count(), 0);
  await go("/workflows");
  assert.equal(await page.locator('link[href="/news/rss.xml"]').count(), 0);
  assert.equal(await markdown.getAttribute("href"), "/workflows.md");
}

async function searchAndShortcuts(page, size) {
  activeState = `search-and-shortcuts-${size.width}`;
  await page.setViewportSize(size);
  await examplesDuringStartup(page);
  await searchDuringStartup(page);
  await directoryNavigation(page, size);
  await page.goto(`${origin}/harness`);
  const trigger = page.getByRole("button", { name: "Open command palette", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Command Palette", exact: true });
  const input = dialog.getByRole("combobox", { name: "Search commands" });
  await input.waitFor();
  await focusIs(input, "Search must focus its input.");
  const results = dialog.getByRole("listbox", { name: "Results" });
  assert.equal(await input.getAttribute("aria-controls"), await results.getAttribute("id"));
  const examples = results.getByRole("group", { name: "Workflows" });
  assert.equal(await examples.count(), 0);
  await input.fill("workflow");
  await examples.getByRole("option").first().waitFor();
  await input.fill("");
  assert.equal(await examples.count(), 0);
  const options = results.getByRole("option");
  await input.press("ArrowUp");
  await focusIs(input, "Navigation retains the text caret.");
  const last = options.last();
  assert.equal(await input.getAttribute("aria-activedescendant"), await last.getAttribute("id"));
  assert.equal(await last.getAttribute("aria-selected"), "true");
  assert.ok(await last.evaluate(element => {
    const bounds = element.closest('[role="listbox"]').getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
  }), "The announced result must be visible even at the far end of an unfiltered list.");
  const beforeClose = page.url();
  await dialog.getByRole("button", { name: "Close command palette", exact: true }).focus();
  await page.keyboard.press("Enter");
  assert.equal(await dialog.count(), 0, "Enter on Close must close Search.");
  assert.equal(page.url(), beforeClose, "Enter on Close must not execute a command.");
  await focusIs(trigger, "Closing Search must restore its trigger.");
  await trigger.click();
  await input.waitFor();
  await scanScroll(page, page.locator(".ui-command-list"), `search-${size.width}`);
  await inspect(page, page.locator(".ui-command-modal"), `search-shell-${size.width}`);
  await input.fill("no-such-navigation-coordinate");
  await dialog.getByRole("status").getByText(/No commands match/).waitFor();
  assert.equal(await input.getAttribute("aria-activedescendant"), null);
  await inspect(page, page.locator(".ui-command-modal"), `search-empty-${size.width}`);
  if (size.width === 320) await checkpoint(page.locator(".ui-command-modal"), "03-search-recovery.png");
  await input.fill("gttngstrtd");
  await dialog.getByRole("option").first().waitFor();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/docs/getting-started");
  assert.equal(await dialog.count(), 0, "Selecting a result must close Search.");
  await trigger.click();
  await dialog.waitFor();
  await page.keyboard.press("Escape");
  await focusIs(trigger, "Search dismissal must restore its trigger.");
  await trigger.click();
  const routerOption = dialog.getByRole("option", { name: /^Vapor CLI/ });
  await routerOption.focus();
  await page.keyboard.press("Enter");
  await page.waitForURL("**/harness");
  assert.equal(await dialog.count(), 0, "Enter must activate the focused option, not a different active result.");
  await trigger.focus();
  const originalOverflow = await page.evaluate(() => document.body.style.overflow);
  await page.keyboard.press("?");
  const shortcuts = page.getByRole("dialog", { name: "Keyboard Shortcuts", exact: true });
  await shortcuts.waitFor();
  await scanScroll(page, page.locator(".ui-shortcuts-modal"), `shortcuts-${size.width}`);
  await focusIs(shortcuts.getByRole("button", { name: "Close shortcuts" }), "Shortcuts must receive focus.");
  await commandShortcut(page);
  await dialog.waitFor();
  await focusIs(input, "Search opened over shortcuts must own keyboard focus.");
  await assertCovered(page.locator(".ui-shortcuts-dialog"));
  await page.keyboard.press("Escape");
  assert.equal(await dialog.count(), 0, "First Escape must dismiss only the top Search dialog.");
  await shortcuts.waitFor();
  await focusIs(shortcuts.getByRole("button", { name: "Close shortcuts" }), "Closing Search must restore shortcuts focus.");
  assert.equal(await page.evaluate(() => document.body.style.overflow), "hidden", "Underlying modal must retain the scroll lock.");
  await page.keyboard.press("Tab");
  await focusIs(shortcuts.getByRole("button", { name: "Close shortcuts" }), "Tab must remain in shortcuts.");
  await page.keyboard.press("Escape");
  await focusIs(trigger, "Shortcuts dismissal must restore the prior focus.");
  assert.equal(await page.evaluate(() => document.body.style.overflow), originalOverflow,
    "The last dialog must restore the original body scroll behavior.");
}

async function mobileDrawer(page, size) {
  activeState = `drawer-${size.width}`;
  await page.setViewportSize(size);
  await page.goto(`${origin}/harness`);
  await assertHeaderLayout(page);
  const trigger = page.getByRole("button", { name: "Open navigation menu", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Mobile navigation", exact: true });
  await dialog.waitFor();
  const close = dialog.getByRole("button", { name: "Close navigation menu", exact: true });
  await focusIs(close, "Opening mobile navigation must focus its close control.");
  const destinations = dialog.locator(".ui-drawer-body");
  await inspect(page, page.locator(".ui-drawer"), `drawer-${size.width}-open`);
  assert.ok(await destinations.evaluate(el =>
    el.scrollHeight <= el.clientHeight || ["auto", "scroll"].includes(getComputedStyle(el).overflowY)),
    "Long lists must scroll independently of Close.");
  await scanScroll(page, destinations, `drawer-${size.width}`);
  assert.ok(await destinations.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1));
  const offset = await destinations.evaluate(el => el.scrollTop > 0
    ? el.querySelector(".ui-menu-filter").getBoundingClientRect().top - el.getBoundingClientRect().top
    : 0);
  assert.ok(Math.abs(offset) <= 1, `The filter is ${offset}px from the top of the scrolled menu.`);
  assert.ok(await close.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.width >= 44 && box.height >= 44 &&
      el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
  }), "Close must stay reachable at the end of a long phone menu.");
  await checkpoint(page.locator(".ui-drawer"), size.width === 390 ? "04-phone-navigation.png" : "05-narrow-navigation.png");
  await close.focus();
  await page.keyboard.press("Shift+Tab");
  const final = dialog.getByRole("link").last();
  await focusIs(final, "Shift+Tab must wrap to the final mobile destination.");
  await page.keyboard.press("Tab");
  await focusIs(close, "Tab must wrap within mobile navigation.");
  await commandShortcut(page);
  const search = page.getByRole("dialog", { name: "Command Palette", exact: true });
  await search.waitFor();
  await focusIs(search.getByRole("combobox", { name: "Search commands" }), "Search over the drawer must own focus.");
  await assertCovered(page.locator(".ui-drawer-dialog"));
  await page.keyboard.press("Escape");
  assert.equal(await search.count(), 0, "First Escape must leave the underlying drawer open.");
  await dialog.waitFor();
  await focusIs(close, "Closing Search must restore drawer focus.");
  await page.keyboard.press("Escape");
  assert.equal(await dialog.count(), 0, "Escape must dismiss mobile navigation.");
  await focusIs(trigger, "Mobile dismissal must restore its opener.");
  await trigger.click();
  const filter = dialog.getByRole("searchbox", { name: "Filter navigation", exact: true });
  await filter.fill("zz-no-destination");
  await dialog.getByRole("status").getByText("No matches").waitFor();
  await filter.fill("dwnld");
  if (size.width === 320) await checkpoint(page.locator(".ui-drawer"), "04b-filter-phone.png");
  await dialog.getByRole("link", { name: "Download", exact: true }).tap();
  await page.waitForURL("**/download");
  assert.equal(await dialog.count(), 0, "Download must close mobile navigation.");
  await trigger.click();
  await dialog.getByRole("link", { name: "CLI", exact: true }).click();
  await page.waitForURL("**/harness");
  assert.equal(await dialog.count(), 0, "Navigation must close the drawer.");
}

async function checkIconPreviews(page) {
  const previews = page.locator('.icon-workbench-preview svg[role="img"]');
  await previews.first().waitFor();
  async function paths() {
    const views = await previews.evaluateAll(marks => marks.map(svg => ({
      paths: [...svg.querySelectorAll(":scope > path")].map(path => path.getAttribute("d")),
      targets: [...svg.querySelectorAll("[mask], [clip-path]")].map(part => {
        const id = (part.getAttribute("mask") ?? part.getAttribute("clip-path")).match(/^url\(#(.+)\)$/)?.[1];
        return id && svg.contains(document.getElementById(id));
      }),
    })));
    assert.equal(views.length, 6);
    for (const view of views) {
      assert.ok(view.targets.length && view.targets.every(Boolean), "Each preview needs its own masks and clips.");
      assert.deepEqual(view.paths, views[0].paths, "All sizes must show the selected mark.");
    }
    return views[0].paths;
  }
  const initial = await paths();
  await page.locator(".icon-preset-card").last().click();
  const selected = await paths();
  assert.notDeepEqual(selected, initial);
  await page.locator(".icon-slider-row input").first().press("ArrowRight");
  assert.notDeepEqual(await paths(), selected);
  await checkpoint(page.locator(".icon-workbench-preview"), "icon-previews.png");
}

async function recovery(page) {
  activeState = "destination-recovery";
  const mixedCase = await page.request.get(`${origin}/MUSIC?mix=AbC`, { maxRedirects: 0 });
  assert.equal(mixedCase.status(), 308);
  assert.equal(mixedCase.headers().location, `${origin}/music?mix=AbC`);
  await page.goto(`${origin}/Docs/Getting-Started`);
  await page.waitForURL(`${origin}/docs/getting-started`);
  for (const [path, destination] of [["/dispatch", "/app"], ["/dispatch#routing", "/app#routing"], ["/router", "/harness"], ["/router#install", "/harness#install"], ["/updates", "/blog"], ["/changelog", "/blog"], ["/town", "/lab/town"]]) {
    await page.goto(`${origin}${path}`);
    await page.waitForURL(`${origin}${destination}`);
  }
  for (const retired of ["/vision", "/buildlog", "/prompts"]) {
    const res = await page.request.get(`${origin}${retired}`, { maxRedirects: 0 });
    assert.equal(res.status(), 410, retired);
  }
  await page.goto(`${origin}/lab`);
  await page.getByRole("heading", { level: 1, name: "Unlisted experiments for Vapor visual craft" }).waitFor();
  await page.getByRole("link", { name: "Open Icons Lab" }).click();
  await page.waitForURL("**/lab/icons");
  await page.getByRole("heading", { level: 1, name: "App iconography for Vapor & Vapor Browser" }).waitFor();
  await checkIconPreviews(page);
  await page.getByRole("link", { name: "Ripple", exact: true }).click();
  await page.waitForURL("**/lab/ripple");
  await page.getByRole("heading", { level: 1, name: "Leonida Hyperreal Ocean, Sky & Volumetric Cloud Engine" }).waitFor();
  await page.getByRole("link", { name: "Nanite", exact: true }).click();
  await page.waitForURL("**/lab/nanite");
  await page.getByRole("heading", { level: 1, name: "Nanite 4×4×4 Sparse Voxel Brickmap & Compute Visibility Buffer" }).waitFor();
  await notFound(page);
}

async function notFound(page) {
  activeState = "not-found";
  const desktop = page.viewportSize();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize(softwareWebGL ? { width: 900, height: 650 } : { width: 1440, height: 900 });
  weatherQueries.length = 0;
  const response = await page.goto(`${origin}/docs/no-such-guide`);
  assert.equal(response?.status(), 404);
  const heading = page.getByRole("heading", { name: "404 Page not found", exact: true });
  await heading.waitFor();
  const home = page.getByRole("link", { name: "Vapor home", exact: true });
  const stage = page.locator(".not-found-ocean");
  const canvas = stage.locator("canvas");
  await canvas.waitFor({ timeout: canvasReadyBudget });
  await page.waitForFunction(() => document.querySelector(".not-found-ocean")?.getAttribute("aria-busy") === "false",
    undefined, { timeout: canvasReadyBudget });
  const bounds = await canvas.boundingBox();
  assert.equal(bounds?.width, page.viewportSize().width);
  assert.equal(bounds?.height, page.viewportSize().height);
  await page.mouse.move(bounds.width * 0.30, bounds.height * 0.67);
  await page.mouse.down();
  await page.mouse.move(bounds.width * 0.58, bounds.height * 0.70);
  assert.equal(await canvas.getAttribute("data-dragging"), "true");
  await page.mouse.up();
  assert.equal(await canvas.getAttribute("data-dragging"), "false");

  const atmosphere = stage.getByRole("button", { expanded: false }).first();
  await atmosphere.click();
  await stage.getByRole("region").waitFor();
  // Only the test origin gets permission to read this synthetic position.
  await stage.getByText("Auto-matched region", { exact: true }).waitFor();
  assert.deepEqual(weatherQueries, [""]);
  await page.context().setGeolocation({ latitude: 12.34, longitude: -42.69 });
  await page.context().grantPermissions(["geolocation"], { origin });
  try {
    await stage.getByRole("button", { name: "Refine location", exact: true }).click();
    await stage.getByText("Local sky on a 0.25° grid", { exact: true }).waitFor();
    assert.deepEqual(weatherQueries, ["", "?lat=12.25&lon=-42.75"]);
    receipts.push({ state: "404-forecast", defaultRequest: "coarse", gridDegrees: 0.25 });
  } finally {
    await page.context().clearPermissions();
    await page.context().setGeolocation(null);
  }
  await page.keyboard.press("Escape");
  assert.equal(await atmosphere.getAttribute("aria-expanded"), "false");
  await assertViewport(page, heading);
  await assertViewport(page, home);
  await checkpoint(page.locator(".not-found-page"), "not-found.png", canvasReadyBudget);
  await page.setViewportSize({ width: 320, height: 568 });
  await assertViewport(page, heading);
  await assertViewport(page, home);
  await assertViewport(page, atmosphere);
  await checkpoint(page.locator(".not-found-page"), "not-found-phone.png", canvasReadyBudget);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(desktop);
  await home.click();
  await page.waitForURL(`${origin}/`);
}

// Compare just the shelf and the application rows. Two different page dots
// alone must not make a blank or duplicated grid pass the journey.
async function homeScreenParts(canvas) {
  return canvas.evaluate(element => {
    const sample = document.createElement("canvas");
    sample.width = 160;
    sample.height = 60;
    const ctx = sample.getContext("2d");
    function strip(top, bottom) {
      ctx.drawImage(element, 0, top * element.height, element.width, (bottom - top) * element.height,
        0, 0, sample.width, sample.height);
      return sample.toDataURL();
    }
    return { grid: strip(0.30, 0.67), dock: strip(0.85, 0.96) };
  });
}

async function coastalDemo(page) {
  activeState = "coastal-demo";
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(origin);
  const demo = page.locator(".ps-coastal-demo");
  const play = demo.getByRole("button", { name: "Play demo" });
  await play.waitFor();
  assert.equal(await demo.getAttribute("data-step"), "dispatch");
  const cornerAlpha = await demo.locator(".vt-desktop-preview").evaluate(canvas => {
    const ctx = canvas.getContext("2d");
    return [0, canvas.width - 1].map(x => ctx.getImageData(x, 0, 1, 1).data[3]);
  });
  assert.deepEqual(cornerAlpha, [0, 0], "The desktop mask must clear both top corners.");
  await demo.getByText("Read the example prompt").click();
  assert.match(await demo.locator("blockquote").innerText(), /Open Atlas in Fernhill with my work profile\. I’ll sign in\. Did the latest staging build pass\?/);
  assert.equal(await demo.getByRole("link", { name: /Try the sign-in demo/ }).getAttribute("href"), "/browser");
  await demo.getByText("Read the example prompt").click();

  for (const [button, step, phoneLabel, image] of [
    ["Sign in", "handoff", /notification asking you to sign in/, "coastal-handoff.png"],
    ["Verify", "verify", /sign-in is waiting/, "coastal-verify.png"],
    ["Resume", "resume", /showing the staging smoke checks in progress/, "coastal-resume.png"],
    ["Inspect", "inspect", /running staging session/, "coastal-inspect.png"],
    ["Review", "done", /showing the staging smoke checks finished/, "coastal-result.png"],
  ]) {
    const control = demo.getByRole("button", { name: button, exact: true });
    await control.focus();
    await page.keyboard.press("Enter");
    assert.equal(await control.getAttribute("aria-pressed"), "true");
    assert.equal(await demo.getAttribute("data-step"), step);
    const phone = demo.getByRole("img", { name: phoneLabel });
    await phone.and(demo.locator('[data-phone-screen="ready"]')).waitFor();
    const ink = await phone.evaluate(canvas =>
      canvas.getContext("2d").getImageData(canvas.width / 2, 130, 1, 1).data[3]);
    assert.equal(ink, 255, "The iPhone must paint a screen for each beat.");
    await checkpoint(demo, image);
  }

  const enlargePhone = demo.getByRole("button", { name: "Enlarge iPhone screen" });
  await enlargePhone.click();
  const session = page.getByRole("dialog", { name: "iPhone screen detail" });
  await session.locator("canvas[data-phone-screen=ready]").waitFor();
  await session.getByRole("img", { name: /showing the staging smoke checks finished/ }).waitFor();
  assert.equal(await session.getByRole("button", { name: "Next step" }).isDisabled(), true);
  await inspect(page, page.locator(".ps-inspector"), "session-inspector");
  await checkpoint(session, "coastal-session.png");
  await page.keyboard.press("Escape");
  await focusIs(enlargePhone, "Closing the session restores focus to the iPhone.");

  await demo.getByRole("button", { name: "Dispatch", exact: true }).click();
  await demo.getByRole("button", { name: "Enlarge Mac screen" }).click();
  const mac = page.getByRole("dialog", { name: "Mac screen detail" });
  await mac.locator("canvas[data-desktop-artwork=ready]").waitFor();
  await inspect(page, page.locator(".ps-inspector"), "mac-inspector");
  await checkpoint(mac.locator("canvas"), "coastal-mac-desktop.png");
  await page.keyboard.press("Escape");
  await focusIs(demo.getByRole("button", { name: "Enlarge Mac screen" }), "Closing the Mac inspector restores focus.");
  await demo.getByRole("button", { name: "Enlarge iPhone screen" }).click();
  const home = page.getByRole("dialog", { name: "iPhone screen detail" });
  const screen = home.locator("canvas[data-phone-screen=ready]");
  await screen.waitFor();
  const first = await homeScreenParts(screen);
  await checkpoint(screen, "coastal-home-screen.png");
  await home.getByRole("button", { name: "Home screen page 3" }).click();
  await home.getByRole("img", { name: /page 3/ }).waitFor();
  const third = await homeScreenParts(screen);
  assert.notEqual(first.grid, third.grid, "Page three must paint a different grid.");
  assert.equal(first.dock, third.dock, "The four dock apps stay in place across pages.");
  await checkpoint(screen, "coastal-home-page-three.png");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 760 });
  await demo.getByRole("button", { name: "Dispatch", exact: true }).click();
  assert.ok(await demo.evaluate(element => element.scrollWidth <= element.clientWidth + 1));
  await demo.getByRole("button", { name: "Enlarge iPhone screen" }).click();
  const detail = page.getByRole("dialog", { name: "iPhone screen detail" });
  const detailCanvas = detail.locator("canvas[data-phone-screen=ready]");
  await detailCanvas.waitFor();
  const firstPage = await homeScreenParts(detailCanvas);
  await detail.getByRole("button", { name: "Home screen page 2" }).click();
  await detail.getByRole("img", { name: /page 2/ }).waitFor();
  const secondPage = await homeScreenParts(detailCanvas);
  assert.notEqual(secondPage.grid, firstPage.grid);
  assert.equal(secondPage.dock, firstPage.dock);
  await inspect(page, page.locator(".ps-inspector"), "phone-inspector");
  const touchTargets = await detail.locator("button").evaluateAll(buttons =>
    buttons.map(button => button.getBoundingClientRect()).map(({ width, height }) => [width, height]));
  assert.ok(touchTargets.length > 0 && touchTargets.every(([w, h]) => w >= 44 && h >= 44),
    `The device controls need 44 px targets: ${JSON.stringify(touchTargets)}`);
  await checkpoint(detail, "coastal-app-icons.png");
  await commandShortcut(page);
  const search = page.getByRole("dialog", {name: "Command Palette"});
  await search.waitFor();
  await focusIs(search.getByRole("combobox", {name: "Search commands"}), "Search above the device must own focus.");
  await assertCovered(page.locator(".ps-inspector-content"));
  await page.keyboard.press("Escape");
  await focusIs(detail.getByRole("button", {name: "Home screen page 2"}), "Closing Search restores the home page control.");
  await detail.getByRole("button", { name: "Next step" }).click();
  await detail.getByRole("img", { name: /notification asking you to sign in/ }).waitFor();
  await inspect(page, page.locator(".ps-inspector"), "phone-inspector-notification");
  await page.keyboard.press("Escape");
  await detail.waitFor({state: "hidden"});
  assert.equal(await demo.getByRole("button", { name: "Enlarge iPhone screen" }).evaluate(b => b === document.activeElement), true);
  await demo.getByRole("button", { name: "Dispatch", exact: true }).click();
  await checkpoint(demo, "coastal-phone.png");

  await demo.getByRole("button", { name: "Review", exact: true }).click();
  await play.click();
  await page.waitForFunction(() => document.querySelector(".ps-coastal-demo")?.dataset.step === "dispatch");
  await demo.getByRole("button", { name: "Pause demo" }).click();
  await page.emulateMedia({ reducedMotion: null });
}

async function assertWorldReachesFooter(showcase) {
  const layout = await showcase.evaluate(region => {
    const scene = region.getBoundingClientRect();
    const canvas = region.querySelector("canvas")?.getBoundingClientRect();
    const footerEl = region.closest("footer");
    const footer = footerEl.getBoundingClientRect();
    const footerBar = footerEl.querySelector(".sl-footer-bar")?.getBoundingClientRect() ?? null;
    const panels = document.querySelectorAll("main .panel");
    const lastPanel = panels.length > 0 ? panels[panels.length - 1].getBoundingClientRect() : null;
    const bodyPaddingBottom = parseFloat(getComputedStyle(document.body).paddingBottom || "0");
    if (!canvas) throw new Error("The world canvas is missing.");
    return {
      gap: Math.max(Math.abs(scene.bottom - footer.bottom), Math.abs(canvas.bottom - footer.bottom)),
      barAboveScene: footerBar ? footerBar.bottom <= scene.top + 1 : true,
      gapAboveBar: footerBar && lastPanel ? footerBar.top - lastPanel.bottom : null,
      gapBelowBar: footerBar ? scene.top - footerBar.bottom : null,
      bodyPaddingBottom,
    };
  });
  assert.ok(layout.gap <= 1, `The world must cover the bottom of the footer (gap: ${layout.gap}px).`);
  assert.ok(layout.barAboveScene, "The footer bar must sit above the 3D scene so nothing overlays the bottom edge.");
  if (layout.gapAboveBar !== null && layout.gapBelowBar !== null) {
    assert.ok(
      Math.abs(layout.gapAboveBar - layout.gapBelowBar) <= 1,
      `Footer bar must have equal padding above (${layout.gapAboveBar}px) and below (${layout.gapBelowBar}px).`,
    );
  }
  assert.ok(layout.bodyPaddingBottom <= 0.5, `Body must have zero bottom padding beneath the 3D scene (got ${layout.bodyPaddingBottom}px).`);
}

async function revealShowcase(showcase, graphicsWait) {
  await showcase.waitFor({ state: "attached", ...graphicsWait });
  // Sections above load lazily and can move the stage. Wait until their placeholders are gone.
  await showcase.page().waitForFunction(
    () => !document.querySelector('.sl-desktop[aria-hidden="true"]'), undefined, graphicsWait);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await showcase.evaluate(element => element.scrollIntoView({ block: "center", behavior: "instant" }));
    const settled = await showcase.evaluate(async element => {
      const before = element.getBoundingClientRect().top;
      await new Promise(resolve => setTimeout(resolve, 500));
      const after = element.getBoundingClientRect();
      return Math.abs(after.top - before) < 1 && after.top < innerHeight && after.bottom > 0;
    });
    if (settled) return;
  }
  assert.fail("The 3D showcase never settled inside the viewport.");
}

async function dragShowcase(page, canvas, graphicsWait, selector = 'canvas[aria-label^="3D MacBook Air terminal mockup"]') {
  await canvas.hover(graphicsWait);
  const bounds = await canvas.boundingBox();
  assert.ok(bounds, "Orbit needs the real rendered canvas.");
  try {
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width / 2 + 48, bounds.y + bounds.height / 2 - 12, { steps: 4 });
    await page.waitForFunction((sel) => {
      const element = document.querySelector(sel);
      return element && getComputedStyle(element).cursor === "grabbing";
    }, selector, graphicsWait);
  } finally {
    await page.mouse.up();
  }
  await page.waitForFunction((sel) => {
    const element = document.querySelector(sel);
    return element && getComputedStyle(element).cursor === "grab";
  }, selector, graphicsWait);
}

async function twilightJourney(page, showcase, toggle, panel, graphicsWait) {
  const button = name => panel.getByRole("button", { name, exact: true });
  const slider = panel.getByRole("slider", { name: "Twilight" });
  const initial = await page.evaluate(() => window.__VAPOR_SEASIDE_TELEMETRY__);
  assert.equal(initial.skySeconds, 0, "Reduced motion holds Golden Hour.");
  assert.equal(await slider.getAttribute("max"), "299.9");
  assert.equal(await button("Warp").count(), 0);
  assert.equal(await button("Pause twilight").count(), 0);
  assert.equal(await button("Coastal").getAttribute("aria-pressed"), "true");

  // Use both the track and the keyboard. A preference for reduced motion
  // still permits choosing any sky, without playing the intervening frames.
  await slider.click();
  const midpoint = Number(await slider.inputValue());
  assert.ok(Math.abs(midpoint - 150) < 1, "The middle of the track is 2½ minutes into twilight.");
  await slider.press("ArrowRight");
  const time = Number(await slider.inputValue());
  assert.ok(Math.abs(time - midpoint - 0.1) < 1e-6);
  await page.waitForFunction(expected => {
    const sky = window.__VAPOR_SEASIDE_TELEMETRY__;
    return sky?.skySeconds === expected && sky.moodLabel === "Blue Hour"
      && sky.solarElevation < -5;
  }, time, graphicsWait);
  assert.match(await slider.getAttribute("aria-valuetext"), /^Blue Hour, .* of 300 seconds$/);
  const readout = panel.locator(".seaside-time small");
  assert.equal(await readout.textContent(), `${time.toFixed(1)} s`);
  await button("Volcanic").click();
  assert.equal(await button("Volcanic").getAttribute("aria-pressed"), "true");
  await button("Ocean view").click();
  await panel.waitFor({ state: "hidden" });
  await page.waitForFunction(expected => {
    const sky = window.__VAPOR_SEASIDE_TELEMETRY__;
    return sky?.oceanOnly && sky.atmosphere === "Volcanic"
      && Math.abs(sky.skySeconds - expected) < 1e-6;
  }, time, graphicsWait);
  await focusIs(toggle, "Ocean view returns focus to the sky controls.");
  await showcase.getByLabel("Sky and its reflection on the ocean").waitFor(graphicsWait);
  await checkpoint(showcase, "06a-ocean-twilight.png", canvasReadyBudget);
  await page.keyboard.press("Escape");
  await page.waitForFunction(expected => {
    const sky = window.__VAPOR_SEASIDE_TELEMETRY__;
    return sky && !sky.oceanOnly && sky.atmosphere === "Volcanic"
      && Math.abs(sky.skySeconds - expected) < 1e-6;
  }, time, graphicsWait);
  await focusIs(toggle, "Escape returns to the same moment at the desk.");
  await toggle.click();
  assert.equal(await readout.textContent(), `${time.toFixed(1)} s`);
  await button("Coastal").click();
  await slider.press("Home");
  assert.equal(await readout.textContent(), "0.0 s");
  await page.waitForFunction(() => window.__VAPOR_SEASIDE_TELEMETRY__?.skySeconds === 0,
    undefined, graphicsWait);
  receipts.push({ state: "twilight", midpoint, keyboardStep: time, oceanAndBack: true });
}

async function mockupOrbit(page) {
  activeState = "mockup-orbit";
  const graphicsWait = { timeout: canvasReadyBudget };
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(origin + "/#seascape");
  const showcase = page.getByRole("region", { name: "Vapor 3D workstation showcase", exact: true });
  // Let the bookmark reveal the stage on a cold visit. A manual scroll
  // here would hide a broken anchor or layout shift in the tour above it.
  await canvasReady(page, "fine-pointer-canvas-ready");
  await showcase.waitFor(graphicsWait);
  await page.waitForFunction(() => {
    const box = document.getElementById("seascape")?.getBoundingClientRect();
    return box && box.top >= 0 && box.bottom <= innerHeight + 1
      && !document.querySelector(".sl-desktop[aria-hidden=true]");
  }, undefined, graphicsWait);
  await assertWorldReachesFooter(showcase);
  const orbitButtons = showcase.locator('button[aria-label$="3D drag orbit"]');
  const canvas = showcase.getByLabel(/^3D MacBook Air terminal mockup/);
  assert.equal(await orbitButtons.count(), 0,
    "Always-on orbit must never render an Orbit or Lock button.");

  // Curated seaside mood, volumetric cloud & sea controls.
  const seasideBar = showcase.getByRole("group", { name: "Seaside atmosphere", exact: true });
  await seasideBar.waitFor(graphicsWait);
  assert.equal(await showcase.getByText(/Apple Metal/i).count(), 0,
    "Homepage seaside stage must not display an Apple Metal technical badge.");
  await inspect(page, seasideBar, "desktop-seaside-atmosphere-hud");
  await page.waitForFunction(() => Boolean(window.__VAPOR_SEASIDE_TELEMETRY__?.moodId), undefined, graphicsWait);

  // Compact mood & cloud controls popover: switch to Night + Marine Deck, then back to Gold + Cumulus.
  const skyToggle = seasideBar.locator('button[aria-controls="seaside-sky-controls"]');
  await skyToggle.click(graphicsWait);
  const seasideSkyPanel = seasideBar.getByRole("region", { name: "Seaside mood, clouds and sea controls", exact: true });
  await seasideSkyPanel.waitFor(graphicsWait);
  await inspect(page, seasideSkyPanel, "desktop-seaside-sky-controls");
  await twilightJourney(page, showcase, skyToggle, seasideSkyPanel, graphicsWait);
  await seasideSkyPanel.getByRole("button", { name: "Night", exact: true }).click();
  await page.waitForFunction(
    () => window.__VAPOR_SEASIDE_TELEMETRY__?.moodId === "night",
    undefined,
    graphicsWait,
  );
  await seasideSkyPanel.getByRole("button", { name: "Marine Deck", exact: true }).click();
  await page.waitForFunction(
    () => window.__VAPOR_SEASIDE_TELEMETRY__?.cloudPreset === "stratocumulus",
    undefined,
    graphicsWait,
  );
  await seasideSkyPanel.getByRole("button", { name: "Gold", exact: true }).click();
  await seasideSkyPanel.getByRole("button", { name: "Cumulus", exact: true }).click();
  await page.waitForFunction(
    () => window.__VAPOR_SEASIDE_TELEMETRY__?.moodId === "gold" && window.__VAPOR_SEASIDE_TELEMETRY__?.cloudPreset === "cumulus",
    undefined,
    graphicsWait,
  );
  await page.keyboard.press("Escape");
  await seasideSkyPanel.waitFor({ state: "hidden" });

  // Always-on drag orbit and page-wheel pass-through on the homepage seaside MacBook.
  const initialBounds = await canvas.boundingBox();
  assert.ok(initialBounds, "Orbit needs the real rendered canvas.");
  await page.mouse.click(initialBounds.x + initialBounds.width / 2, initialBounds.y + initialBounds.height / 2);
  assert.equal(await orbitButtons.count(), 0,
    "Clicking without dragging must not show any orbit toggle button.");
  await dragShowcase(page, canvas, graphicsWait);
  assert.equal(await orbitButtons.count(), 0,
    "Dragging must keep orbit always-on without showing a Lock button.");
  await checkpoint(showcase, "06-desktop-orbit.png", canvasReadyBudget);
  const start = await page.evaluate(() => {
    scrollBy({ top: -140, behavior: "instant" });
    return scrollY;
  });
  await canvas.hover(graphicsWait);
  await page.mouse.wheel(0, 240);
  await page.waitForFunction(before => scrollY > before, start, graphicsWait);

  // Responsive homepage checks (901x640 tablet + 390x844 phone).
  await page.setViewportSize({ width: 901, height: 640 });
  await revealShowcase(showcase, graphicsWait);
  await page.waitForFunction(() => {
    const region = document.querySelector('section[aria-label="Vapor 3D workstation showcase"]');
    const element = region?.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
    return region && !region.querySelector('button[aria-label$="3D drag orbit"]') && element && getComputedStyle(element).cursor === "grab";
  }, undefined, graphicsWait);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await revealShowcase(showcase, graphicsWait);
  await canvasReady(page, "phone-canvas-ready");
  await assertWorldReachesFooter(showcase);
  await skyToggle.click(graphicsWait);
  await inspect(page, seasideSkyPanel, "phone-seaside-sky-controls");
  await checkpoint(showcase, "06b-twilight-phone.png", canvasReadyBudget);
  await page.keyboard.press("Escape");
  await focusIs(skyToggle, "The phone sky controls restore focus on Escape.");
  assert.equal(await orbitButtons.count(), 0, "Phone must have always-on orbit with no Orbit button.");
  await page.waitForFunction(() => {
    const element = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
    const style = element ? getComputedStyle(element) : null;
    return style?.pointerEvents === "auto" && style?.cursor === "grab" && style?.touchAction === "none";
  }, undefined, graphicsWait);

  // Homepage seaside stage must stay clean with no Visit Vapor Town link.
  assert.equal(
    await showcase.getByRole("link", { name: /Vapor Town/i }).count(),
    0,
    "Homepage seaside stage must not render a Visit Vapor Town link.",
  );

  // Navigate to /lab/town (unlisted laptop-free procedural settlement experiment).
  activeState = "town-stage";
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${origin}/lab/town`);
  await page.waitForURL(/\/lab\/town\/?$/);
  const townSelector = 'canvas[aria-label="Vapor Town procedural 3D coastal town"]';
  const townSection = page.getByRole("region", { name: "Vapor Town 3D coastal settlement", exact: true });
  await townSection.waitFor(graphicsWait);
  await canvasReady(page, "town-canvas-ready", townSelector);
  const townCanvas = townSection.locator(townSelector);

  const coastalControls = townSection.getByRole("group", { name: "Coastal time of day and sea state", exact: true });
  await coastalControls.waitFor(graphicsWait);
  const eraTrigger = coastalControls.getByRole("button", { name: "Open Vapor Town story and era controls", exact: true });
  await eraTrigger.waitFor(graphicsWait);
  assert.equal(await coastalControls.getByRole("button", { name: "Back to the desk", exact: true }).count(), 0,
    "/town must run in town-only mode with no Back to the desk button.");
  assert.equal(await coastalControls.getByRole("button", { name: "Look closer at Vapor Town", exact: true }).count(), 0,
    "/town must boot directly into Vapor Town without a desk-toggle button.");
  await inspect(page, coastalControls, "desktop-seascape-controls");

  // Mood, clouds & sea progressive-disclosure popover: 5 MECE moods, cloud formation, reseed, sea state.
  const skyTrigger = coastalControls.getByRole("button", { name: "Open sky, time and sea controls", exact: true });
  await skyTrigger.click(graphicsWait);
  const skyPanel = coastalControls.getByRole("region", { name: "Sky, time and sea controls", exact: true });
  await skyPanel.waitFor(graphicsWait);
  await inspect(page, skyPanel, "desktop-sky-popover");
  const dawnBtn = skyPanel.getByRole("button", { name: "Dawn", exact: true });
  await dawnBtn.click(graphicsWait);
  await page.waitForFunction(() => window.__VAPOR_SEASCAPE_TELEMETRY__?.moodId === "dawn", undefined, graphicsWait);
  assert.equal(await dawnBtn.getAttribute("aria-pressed"), "true", "Dawn must mark itself active.");
  const nightBtn = skyPanel.getByRole("button", { name: "Night", exact: true });
  await nightBtn.click(graphicsWait);
  assert.equal(await nightBtn.getAttribute("aria-pressed"), "true", "Night mood must mark itself active.");
  await page.waitForFunction(() => {
    const t = window.__VAPOR_SEASCAPE_TELEMETRY__;
    return t && t.moodId === "night" && t.bioluminescence > 0.6;
  }, undefined, graphicsWait);
  const cloudBtn = skyPanel.getByRole("button", { name: /^Switch cloud formation/ });
  await cloudBtn.click(graphicsWait);
  await page.waitForFunction(
    () => window.__VAPOR_SEASCAPE_TELEMETRY__?.cloudPreset === "stratocumulus",
    undefined,
    graphicsWait,
  );
  const seaBtn = skyPanel.getByRole("button", { name: /^Cycle sea and wind turbulence/ });
  await seaBtn.click(graphicsWait);
  await skyPanel.getByRole("button", { name: /^Cycle sea and wind turbulence \(Whitecap/ }).waitFor(graphicsWait);
  await page.waitForFunction(() => (window.__VAPOR_SEASCAPE_TELEMETRY__?.waterTurbulence ?? 0) > 1.0, undefined, graphicsWait);
  await seaBtn.click(graphicsWait);
  await seaBtn.click(graphicsWait);
  await skyPanel.getByRole("button", { name: /^Cycle sea and wind turbulence \(Glassy/ }).waitFor(graphicsWait);
  await page.waitForFunction(() => (window.__VAPOR_SEASCAPE_TELEMETRY__?.waterTurbulence ?? 9) < 0.4, undefined, graphicsWait);
  await skyPanel.getByRole("button", { name: "Sunset", exact: true }).click(graphicsWait);
  await page.waitForFunction(() => window.__VAPOR_SEASCAPE_TELEMETRY__?.moodId === "sunset", undefined, graphicsWait);
  await page.keyboard.press("Escape");
  await skyPanel.waitFor({ state: "hidden", ...graphicsWait });
  assert.equal(await skyTrigger.getAttribute("aria-expanded"), "false", "Escape must close the sky popover.");

  // Journal: what the island has become for this visitor, readable and dismissible.
  const journalBtn = coastalControls.getByRole("button", { name: /^Island journal/ });
  await journalBtn.click(graphicsWait);
  const journal = coastalControls.getByRole("region", { name: "Island journal", exact: true });
  await journal.waitFor(graphicsWait);
  assert.match(await journal.innerText(), /Day 1 on the island/, "A first visit is day one.");
  await inspect(page, journal, "desktop-island-journal");
  await page.keyboard.press("Escape");
  await journal.waitFor({ state: "hidden", ...graphicsWait });
  assert.equal(await journalBtn.getAttribute("aria-expanded"), "false", "A closed journal must say so.");

  // 360° City Orbit works directly on /town with villagers active.
  const townNow = await page.evaluate(() => window.__VAPOR_SEASCAPE_DEBUG__.town());
  assert.ok(townNow && townNow.villagers >= 30, "Vapor Town must have its people.");
  await dragShowcase(page, townCanvas, graphicsWait, townSelector);

  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("vapor.habitat") ?? "null"));
  assert.ok(stored && stored.v === 1 && stored.visits === 1 && stored.daysSeen === 1,
    "The visit must be recorded in the browser's habitat record.");

  // Story & Era progressive-disclosure popover: 12-era jump selector, WebGL self-healing & reset.
  await eraTrigger.click(graphicsWait);
  const eraPanel = coastalControls.getByRole("region", { name: "Vapor Town story and era controls", exact: true });
  await eraPanel.waitFor(graphicsWait);
  await inspect(page, eraPanel, "desktop-singularity-popover");
  const era6Btn = eraPanel.getByRole("button", { name: /^Era 6:/ });
  await era6Btn.click(graphicsWait);
  assert.equal(await era6Btn.getAttribute("aria-pressed"), "true", "Jumping to Era 6 must mark Era 6 active.");
  assert.match(await eraTrigger.innerText(), /^Era 6\/12/, "The HUD trigger must reflect the selected era.");

  const epochBeforeLoss = await townCanvas.getAttribute("data-gl-epoch");
  await page.evaluate(() => window.__VAPOR_SEASCAPE_DEBUG__.simulateContextLoss?.());
  assert.equal(
    await townSection.getByText("3D WebGL stage unavailable").isVisible(),
    false,
    "Context loss must never show the dead 3D WebGL stage unavailable error screen.",
  );
  await page.waitForFunction(
    ({ prevEpoch, sel }) => {
      const nextCanvas = document.querySelector(sel);
      const busyNode = nextCanvas?.closest("[aria-busy]");
      return (
        Boolean(nextCanvas) &&
        nextCanvas.getAttribute("data-gl-epoch") !== prevEpoch &&
        getComputedStyle(nextCanvas).opacity === "1" &&
        busyNode?.getAttribute("aria-busy") === "false" &&
        (window.__VAPOR_SEASCAPE_TELEMETRY__?.drawCalls ?? 0) > 10 &&
        Boolean(window.__VAPOR_SINGULARITY_DEBUG__?.state())
      );
    },
    { prevEpoch: epochBeforeLoss, sel: townSelector },
    graphicsWait,
  );
  assert.equal(
    await townSection.getByText("3D WebGL stage unavailable").isVisible(),
    false,
    "3D WebGL stage unavailable must remain hidden after WebGL self-healing.",
  );
  assert.equal(
    await townCanvas.evaluate((element) => getComputedStyle(element).cursor),
    "grab",
    "Self-healed WebGL canvas must preserve grab cursor.",
  );

  await eraPanel.getByRole("button", { name: "Reset island evolution to the beginning", exact: true }).click(graphicsWait);
  assert.equal(
    await eraPanel.getByRole("button", { name: /^Era 1:/ }).getAttribute("aria-pressed"),
    "true",
    "Resetting island evolution must return to Era 1.",
  );
  await page.keyboard.press("Escape");
  await eraPanel.waitFor({ state: "hidden", ...graphicsWait });
  assert.equal(await eraTrigger.getAttribute("aria-expanded"), "false", "Escape must close the story and era popover.");
}

async function panelReflections(page, colorScheme) {
  activeState = "panel-reflections-" + colorScheme;
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
  // A readback on a software GPU can outlast the entire wake. Advance the
  // browser clock only between observations, including the first sample.
  const start = Date.parse("2026-06-01T20:00:00Z");
  await page.clock.install({ time: new Date(start) });
  // A shader compile error would otherwise pass the pixel check via the 2D fallback.
  await page.addInitScript(() => {
    matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", event => {
      window.motionRestored = !event.matches;
    });
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
      if (this.canvas.dataset.waveSurface === "hero") {
        window.heroUsesWebGL = Boolean(source.getContext("webgl2"));
      }
      return draw.call(this, source, ...args);
    };
  });
  await page.goto(origin);
  await page.evaluate(() => document.fonts.ready);
  const water = page.locator('.hero-panel canvas[data-seascape-wave="1"]');
  await water.waitFor({ timeout: canvasReadyBudget });
  await page.getByRole("link", { name: "Get stable downloads" }).click();
  await page.waitForURL("**/#stable");
  // Only visible surfaces get a draw. Let the scroll and the first frame
  // finish before stopping the clock to sample the panel.
  await page.waitForFunction(() => {
    const rect = document.querySelector("#stable")?.getBoundingClientRect();
    return rect && rect.top < 220 && rect.bottom > 220 && window.heroUsesWebGL !== undefined;
  }, undefined, { timeout: canvasReadyBudget });
  // Let the lazy backdrop mount before stopping the clock.
  await page.clock.pauseAt(new Date(start + 120_000));
  await page.clock.runFor(64);
  assert.deepEqual(await water.evaluate(el => [getComputedStyle(el).pointerEvents, el.getAttribute("aria-hidden")]),
    ["none", "true"], "The water must leave controls and assistive technology alone.");

  // Sample blue water well away from the sun's reflection at the right edge.
  const read = (left = 400) => water.evaluate((el, { left, light }) => {
    const rect = el.getBoundingClientRect();
    const x = Math.round((left - rect.left) * el.width / rect.width);
    const y = Math.round((220 - rect.top) * el.height / rect.height);
    const pixels = el.getContext("2d").getImageData(x - 36, y - 30, 72, 60).data;
    let gold = 0;
    let blue = 0;
    let white = 0;
    let alpha = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const a = pixels[i + 3];
      alpha += a;
      const warmth = pixels[i] - pixels[i + 2];
      // A saturated color can disappear over paper. Count its contribution
      // after panel opacity, since getImageData returns unpremultiplied RGB.
      if (light) {
        if (warmth * a > 45 * 255) gold++;
        if (-warmth * a > 25 * 255) blue++;
        if (Math.min(pixels[i], pixels[i + 1], pixels[i + 2]) > 244 && a > 128) white++;
      } else if (warmth > 24 && a > 80) gold++;
    }
    return { gold, blue, white, alpha };
  }, { left, light: colorScheme === "light" });
  const idle = await read();
  assert.ok(idle.alpha > 0, "The sampled water must be visible.");
  assert.equal(await page.evaluate(() => window.heroUsesWebGL), true, "The hero shader must compile and draw.");
  if (colorScheme === "light") {
    const sun = await read(880);
    const sky = await read(95);
    assert.ok(sun.gold >= 20 && sun.white >= 10 && sky.blue >= 20,
      `Expected reflections on paper, saw ${sun.gold} gold, ${sun.white} white, and ${sky.blue} blue pixels.`);
  }
  await page.mouse.move(400, 220);
  await page.clock.runFor(64);
  assert.deepEqual(await read(), idle, "Reduced motion must leave the water still.");

  await page.emulateMedia({ colorScheme, reducedMotion: "no-preference" });
  // Media changes arrive on the browser's rendering cycle, independently
  // of the simulated clock. Wait for the listener before moving the mouse.
  await page.waitForFunction(() => window.motionRestored, undefined, { timeout: canvasReadyBudget });
  await page.clock.runFor(64);
  await page.mouse.move(410, 228);
  await page.clock.runFor(32);
  await page.clock.fastForward(160);
  const wake = await read();
  assert.ok(wake.gold >= idle.gold + 20, `Expected a local wake, saw ${wake.gold} gold pixels after ${idle.gold} idle.`);
  await page.clock.fastForward(1_800);
  const settled = await read();
  assert.equal(settled.gold, idle.gold, "The gold wake must fade after the mouse stops.");
  receipts.push({ state: activeState, idle, wake, settled });
}

async function appearanceMenu(page) {
  activeState = "appearance-desktop";
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${origin}/harness`);
  const trigger = page.getByRole("button", { name: /^Appearance:/ });
  await trigger.click();
  const popover = page.locator(".ui-appearance-popover");
  await popover.waitFor();
  await inspect(page, popover, "appearance-paper-system");
  await checkpoint(popover, "01c-appearance-open.png");

  for (const [paletteLabel, paletteId, modeLabel, modeId] of [
    ["Catppuccin", "catppuccin", "Dark", "dark"],
    ["Gruvbox", "gruvbox", "Light", "light"],
    ["Rosé Pine", "rose-pine", "Dark", "dark"],
    ["Tokyo Night", "tokyo-night", "Light", "light"],
  ]) {
    await popover.getByRole("radio", { name: paletteLabel, exact: true }).click();
    await popover.getByRole("radio", { name: modeLabel, exact: true }).click();
    const attrs = await page.evaluate(() => ({
      palette: document.documentElement.dataset.palette,
      theme: document.documentElement.dataset.theme,
    }));
    assert.deepEqual(attrs, { palette: paletteId, theme: modeId });
    await inspect(page, popover, `appearance-${paletteId}-${modeId}`);
  }

  await page.reload();
  const persisted = await page.evaluate(() => ({
    palette: document.documentElement.dataset.palette,
    theme: document.documentElement.dataset.theme,
  }));
  assert.deepEqual(persisted, { palette: "tokyo-night", theme: "light" },
    "Selected palette and appearance must persist across reload before first paint.");

  await trigger.click();
  await popover.waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await popover.count(), 0, "Escape must dismiss the appearance menu.");
  await focusIs(trigger, "Escape must restore focus to the appearance trigger.");

  await page.setViewportSize({ width: 320, height: 640 });
  await trigger.click();
  await popover.waitFor();
  await inspect(page, popover, "appearance-narrow-320");
  await popover.getByRole("radio", { name: "Paper", exact: true }).click();
  await popover.getByRole("radio", { name: "System", exact: true }).click();
  await page.keyboard.press("Escape");
  assert.equal(await popover.count(), 0);
}

try {
  let page = await freshPage();
  if (contrastOnly || runs("docs")) await desktopDocs(page, { width: 1440, height: 900 });
  if (!contrastOnly) {
    if (runs("appearance")) await appearanceMenu(page);
    if (runs("typography")) {
      activeState = "site-typography";
      receipts.push({ state: activeState, routes: await verifySiteTypography(page, origin) });
    }
    if (runs("docs")) {
      await verifyToolInputs(owned.browser);
      await desktopDocs(page, { width: 901, height: 640 });
      await desktopDocs(page, { width: 901, height: 420 });
      page = await freshPage(true);
      await page.setViewportSize({ width: 375, height: 812 });
      await verifySuiteCards(page);
      page = await freshPage();
      await verifySuiteCards(page);
    }
    if (runs("search")) await searchAndShortcuts(page, { width: 1440, height: 900 });
    if (runs("mobile") || runs("search")) {
      page = await freshPage(true);
      if (runs("mobile")) {
        await mobileDrawer(page, { width: 390, height: 844 });
        await mobileDrawer(page, { width: 320, height: 640 });
      }
      if (runs("search")) await searchAndShortcuts(page, { width: 320, height: 640 });
    }
    if (runs("recovery")) {
      await recovery(page);
      activeState = "music-transfer";
      page = await freshPage();
      await verifyMusicTransfer(page, origin);
    }
    if (runs("coastal")) await coastalDemo(page);
    if (runs("appearance")) {
      for (const scheme of ["dark", "light"]) await panelReflections(await freshPage(), scheme);
    }
    if (runs("orbit")) {
      activeState = "coarse-pointer-orbit";
      await freshBrowser(activeState);
      page = await freshPage(true, true);
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.goto(origin);
      assert.ok(await page.evaluate(() => matchMedia("(pointer: coarse)").matches));
      const graphicsWait = { timeout: canvasReadyBudget };
      const coarseShowcase = page.getByRole("region", { name: "Vapor 3D workstation showcase", exact: true });
      const coarseOrbitButtons = coarseShowcase.locator('button[aria-label$="3D drag orbit"]');
      await revealShowcase(coarseShowcase, graphicsWait);
      await canvasReady(page, "coarse-pointer-canvas-ready");
      assert.equal(await coarseOrbitButtons.count(), 0,
        "Touch screens must have always-on orbit with no Orbit button.");
      await page.waitForFunction(() => {
        const element = document.querySelector('canvas[aria-label^="3D MacBook Air terminal mockup"]');
        const style = element ? getComputedStyle(element) : null;
        return style?.pointerEvents === "auto" && style?.cursor === "grab" && style?.touchAction === "none";
      }, undefined, graphicsWait);
      receipts.push({ state: activeState, alwaysOnOrbit: true });
      await freshBrowser("fine-pointer-orbit");
      page = await freshPage(false, true);
      await mockupOrbit(page);
    }
  }
  assert.deepEqual(errors, [], "Uncaught errors during navigation.");
  console.log(JSON.stringify({ passed: contrastOnly ? "Docs contrast" : section ?? "navigation, recovery and Orbit", receipts }));
} catch (error) {
  originalFailure = error;
  if (output) {
    try {
      await mkdir(output, { recursive: true });
      const page = context?.pages().at(-1);
      await writeFile(join(output, "failure.json"), JSON.stringify({
        state: activeState, url: page?.url(), viewport: page?.viewportSize(),
        error: { name: error.name, message: error.message, stack: error.stack,
          actual: error.actual, expected: error.expected },
        browser: owned.receipt, softwareWebGL, canvasReadyBudget, receipts,
        pageErrors: errors, consoleWarnings,
        page: page ? await boundedDiagnostics(page) : null,
      }, null, 2));
      if (page) {
        await page.screenshot({ path: join(output, "failure-viewport.png"), timeout: canvasReadyBudget });
        for (const overlay of (await page.locator(".ui-popover, .ui-modal, .ui-drawer").all()).reverse()) {
          if (await overlay.isVisible() && await overlay.evaluate(element => !element.closest("[inert]"))) {
            await overlay.screenshot({ path: join(output, "failure-overlay.png") });
            break;
          }
        }
      }
    } catch (artifactError) {
      console.error(`Could not finish navigation failure artifacts: ${artifactError.message}`);
    }
  }
  throw error;
} finally {
  try {
    await owned.close();
  } catch (cleanupError) {
    if (!originalFailure) throw cleanupError;
    console.error(`Navigation cleanup failed after the original error: ${cleanupError.message}`);
  }
}
