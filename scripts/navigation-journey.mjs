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
  "typography",
]);
const section = process.argv.find(value => value.startsWith("--section="))?.split("=")[1];
const requestedSections = section ? section.split(",").filter(Boolean) : null;
assert.ok(
  requestedSections === null ||
    (requestedSections.length > 0 && requestedSections.every(name => ALLOWED_SECTIONS.has(name))),
  "Use --section=docs|appearance|search|mobile|recovery|typography (comma-separated) for a focused rerun.",
);
const runs = name => !requestedSections || requestedSections.includes(name);
let owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));
const receipts = [];
const errors = [];
const consoleWarnings = [];
let context;
let activeState = "starting";
let originalFailure;

async function boundedDiagnostics(page) {
  let timer;
  try {
    return await Promise.race([
      page.evaluate(() => ({
        readyState: document.readyState,
        title: document.title,
        statuses: Array.from(document.querySelectorAll('[role="status"]')).map(element => element.textContent?.slice(0, 500)),
      })).catch(error => ({ unavailable: error.message })),
      new Promise(resolve => { timer = setTimeout(() => resolve({ unavailable: "Page did not answer diagnostics within 2s." }), 2000); }),
    ]);
  } finally { clearTimeout(timer); }
}

async function freshPage(touch = false) {
  await context?.close();
  context = await owned.browser.newContext({ viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce", hasTouch: touch, isMobile: touch,
    deviceScaleFactor: 1 });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/auth/session") return route.fulfill({ json: {
      authenticated: false, authMode: "live", user: null, session: null, passkeys: [],
    } });
    if (url.pathname === "/api/analytics/config") return route.fulfill({ json: { enabled: false } });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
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
  await openInteractivePage(page, `${origin}/download`);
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
  for (const [path, destination] of [
    ["/app", "/download"], ["/app#ios", "/download#iphone"],
    ["/dispatch", "/download"], ["/dispatch#routing", "/docs/rex-task-dispatch"],
    ["/#menu", "/#rex-prompt"], ["/#limits", "/harness#limits"], ["/#ios", "/download#iphone"],
    ["/#browser", "/browser"], ["/#price", "/pricing"], ["/#seascape", "/lab"],
    ["/router", "/harness"], ["/router#install", "/harness#install"],
    ["/updates", "/blog"], ["/changelog", "/blog"], ["/town", "/lab"],
    ["/lab/town", "/lab"], ["/lab/ripple", "/lab"], ["/lab/nanite", "/lab"],
  ]) {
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
  await notFound(page);
}

async function notFound(page) {
  activeState = "not-found";
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 1440, height: 900 });
  const response = await page.goto(`${origin}/docs/no-such-guide`);
  assert.equal(response?.status(), 404);
  const heading = page.getByRole("heading", { name: "404 Page not found", exact: true });
  await heading.waitFor();
  const home = page.getByRole("link", { name: "Vapor home", exact: true });
  assert.equal(await page.locator("canvas").count(), 0, "404 page must render without WebGL or canvas.");
  await assertViewport(page, heading);
  await assertViewport(page, home);
  await checkpoint(page.locator(".not-found-page"), "not-found.png");
  await page.setViewportSize({ width: 320, height: 568 });
  await assertViewport(page, heading);
  await assertViewport(page, home);
  await checkpoint(page.locator(".not-found-page"), "not-found-phone.png");
  await page.setViewportSize(desktop);
  await home.click();
  await page.waitForURL(`${origin}/`);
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
  }
  assert.deepEqual(errors, [], "Uncaught errors during navigation.");
  console.log(JSON.stringify({ passed: contrastOnly ? "Docs contrast" : section ?? "navigation and recovery", receipts }));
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
        browser: owned.receipt, receipts,
        pageErrors: errors, consoleWarnings,
        page: page ? await boundedDiagnostics(page) : null,
      }, null, 2));
      if (page) {
        await page.screenshot({ path: join(output, "failure-viewport.png") });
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
