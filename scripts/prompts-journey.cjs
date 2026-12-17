// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const pw = require("playwright-core");
const { resolvePinnedBrowserPath, pinnedChromiumLaunchOptions } = require("./buildlog-browser.cjs");

const base = (process.env.VAPOR_URL || "http://127.0.0.1:5173").replace(/\/$/, "");
const output = process.env.VLINT_WALK_DIR;
const contexts = [];

async function browserExecutable() {
  const metadata = JSON.parse(
    await fs.readFile(
      path.join(path.dirname(require.resolve("playwright-core/package.json")), "browsers.json"),
      "utf8",
    ),
  );
  const chromium = metadata.browsers.find((b) => b.name === "chromium");
  assert.ok(chromium, "Pinned Playwright package must specify Chromium.");
  const revisions = [chromium.revision, ...Object.values(chromium.revisionOverrides || {})];
  const executable = await resolvePinnedBrowserPath(pw.chromium.executablePath(), revisions);
  return { executable, version: chromium.browserVersion };
}

// spec[verify ui.design.site-and-app]
async function checkType(page, ui, reading) {
  for (const [selector, family] of [[ui, "OpenMono Nerd"], [reading, "IBM Plex Sans"]]) {
    const face = await page.locator(selector).first().evaluate(el => getComputedStyle(el).fontFamily);
    assert.ok(face.includes(family), selector + " expected " + family + ", found " + face);
  }
}

async function screenshot(page, name, focus) {
  if (focus) await focus.evaluate(el => el.scrollIntoView({ behavior: "instant", block: "center" }));
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, name + " overflows by " + overflow + "px");
  if (!output) return;
  await fs.mkdir(output, { recursive: true });
  await page.screenshot({ path: path.join(output, name) });
}

async function atAnchor(page, id) {
  await page.waitForFunction(id => {
    const el = document.getElementById(id);
    if (location.hash !== "#" + id || !el?.getClientRects().length) return false;
    const y = el.getBoundingClientRect().top;
    return y >= 0 && y < innerHeight / 2;
  }, id);
}

async function atPaperDay(page, route, date) {
  const id = "day-" + date;
  // A link can commit before the static buildlog has loaded its styles and scrolled to the day.
  await page.waitForURL(base + route + "#" + id, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await atAnchor(page, id);
}

const archive = require("../apps/web/src/data/prompts.json");
const layout = require("../apps/web/src/data/prompt-map.generated.json");
const topics = require("../apps/web/src/data/prompt-topics.json");
const dayCounts = require("../apps/web/src/data/prompt-days.generated.json");

async function checkSelection(page, id) {
  const entry = archive.excerpts.find(p => p.id === id);
  // A hash change can move the viewport before React reveals a saved cell.
  await page.locator('.pa-cell[aria-pressed="true"][data-id="' + id + '"]').waitFor();
  const selected = page.locator('.pa-cell[aria-pressed="true"]');
  assert.equal(await selected.getAttribute("data-id"), id);
  assert.equal(await selected.getAttribute("tabindex"), "0");
  assert.equal(await page.locator('.pa-cell[tabindex="0"]').count(), 1);
  assert.equal(await page.locator(".pa-detail blockquote").textContent(), entry.quote);
  assert.equal(await page.locator(".pa-evidence a").first().getAttribute("href"), entry.url);
  const cell = layout.cells.find(cell => cell?.id === id);
  const related = await page.locator(".pa-related .pa-key").allTextContents();
  assert.deepEqual(related, cell.related.map(key => archive.excerpts.find(p => p.id === key).change));
}

async function explore(page, search) {
  const grid = page.getByRole("toolbar", { name: "Prompts by similarity" });
  const first = archive.excerpts[0].id;
  await checkSelection(page, first);
  const order = layout.cells.filter(Boolean).map(c => c.id);
  assert.deepEqual(await grid.locator("button").evaluateAll(els => els.map(e => e.dataset.id)), order);
  const selected = grid.locator('[aria-pressed="true"]');
  await selected.press("ArrowRight");
  await checkSelection(page, order[order.indexOf(first) + 1]);
  await selected.press("Home");
  await checkSelection(page, order[0]);
  await selected.press("+");
  await selected.press("End");
  await checkSelection(page, order.at(-1));
  const view = page.locator(".pa-viewport");
  assert.equal(await view.getAttribute("data-zoom"), "2");
  assert.ok(await selected.evaluate(cell => {
    const rect = cell.getBoundingClientRect();
    const viewport = cell.closest(".pa-viewport").getBoundingClientRect();
    return cell === document.activeElement && rect.left >= viewport.left && rect.right <= viewport.right + 1 &&
      rect.top >= viewport.top && rect.bottom <= viewport.bottom + 1;
  }), "The focused cell should stay visible after zoom and keyboard navigation");
  assert.ok(await grid.locator(".pa-words").first().isVisible());
  await checkType(page, ".pa-label", ".pa-words");
  assert.ok(await grid.locator(".pa-slip").evaluateAll(slips => slips.every(s => s.scrollHeight <= s.clientHeight + 1)));
  const before = await view.evaluate(v => v.scrollLeft);
  const bounds = await view.boundingBox();
  await page.mouse.move(bounds.x + 40, bounds.y + 42);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 180, bounds.y + 102, { steps: 5 });
  await page.mouse.up();
  assert.ok(await view.evaluate(v => v.scrollLeft) < before, "Drag to pan the zoomed map");
  await checkSelection(page, order.at(-1));
  await screenshot(page, "12-zoom.png");
  await page.getByRole("button", { name: "Fit all prompts" }).click();
  assert.equal(await view.getAttribute("data-zoom"), "1");
  const sessions = topics.find(t => t.id === "sessions");
  await page.getByRole("button", { name: /^Sessions / }).click();
  await checkSelection(page, first);
  assert.equal(await grid.locator("button").count(), Object.keys(sessions.labels).length);
  assert.ok(await page.locator(".pa-caption > p").textContent().then(text => text.includes(sessions.summary)));
  await screenshot(page, "13-sessions.png");
  await page.locator(".pa-related button").filter({ hasText: "Outside filters" }).first().click();
  await checkSelection(page, layout.cells.find(c => c?.id === first).related[0]);
  assert.equal(await grid.locator("button").count(), archive.excerpts.length);
  await page.getByRole("button", { name: /^Buildlog / }).click();
  await search.fill("Dec 4");
  assert.equal(await grid.locator("button").count(), 3);
  assert.deepEqual(await page.locator(".pa-log li").evaluateAll(items => items.map(item => item.id)),
    ["prompt-vp-05", "prompt-w8-metrics", "prompt-dec-04-2301"]);
  await search.fill("Dec 7");
  await page.locator(".pa-empty").waitFor();
  await checkType(page, ".pa-empty button", ".pa-empty p");
  await page.locator(".pa-empty button").click();
  assert.equal(await search.inputValue(), "");
  assert.equal(await grid.locator("button").count(), archive.excerpts.length);
}

async function run() {
  const { executable, version } = await browserExecutable();
  console.log("inspect-prompts using pinned Chromium", version, "at", executable, "against", base);
  const browser = await pw.chromium.launch({
    ...pinnedChromiumLaunchOptions(), executablePath: executable, headless: true, timeout: 20_000,
  });
  const errors = [];

  async function open(options, route) {
    const ctx = await browser.newContext({ reducedMotion: "reduce", ...options });
    contexts.push(ctx);
    ctx.setDefaultTimeout(14_000);
    await ctx.route("**/*", handler => {
      const request = handler.request();
      const url = new URL(request.url());
      if (url.origin !== new URL(base).origin) return handler.abort();
      if (url.pathname.startsWith("/api/")) {
        return handler.fulfill({ status: 401, json: { ok: false, error: "UNAUTHORIZED" } });
      }
      return ["GET", "HEAD"].includes(request.method()) ? handler.continue() : handler.abort();
    });
    const page = await ctx.newPage();
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base + route);
    return page;
  }

  async function checkLog(page) {
    const log = page.locator(".pa-log");
    await log.getByRole("heading", { name: "Start with the router" }).waitFor();
    const tiles = page.locator(".pa-cell");
    assert.equal(await tiles.count(), archive.excerpts.length);
    assert.ok(await tiles.evaluateAll(items => items.every(item => {
      const label = item.querySelector(".pa-label")?.textContent;
      return label && item.getAttribute("aria-label")?.startsWith(label);
    })), "Visible map labels must work as voice commands for buttons and static links");
    assert.deepEqual(await log.locator("blockquote").allTextContents(), archive.excerpts.map(p => p.quote));
    assert.deepEqual(await log.locator("a.pa-commit").evaluateAll(links => links.map(a => a.href)),
      archive.excerpts.map(p => p.url));
    assert.equal(await log.locator('a[href^="/buildlog#day-"]').count(), 10);
    assert.equal(await page.locator(".pa-byline").filter({ hasText: "Conversation" }).count(), 2);
  }

  try {
    assert.equal(browser.version(), version);
    const desktop = { viewport: { width: 1440, height: 960 } };
    const phone = { viewport: { width: 320, height: 740 }, colorScheme: "dark", hasTouch: true, isMobile: true };
    const page = await open(desktop, "/buildlog");
    await page.locator(".bv-day-card .bv-excerpts").first().waitFor();
    const links = page.locator(".bv-excerpts");
    assert.equal(await links.count(), Object.keys(dayCounts).length);
    for (const [date, count] of Object.entries(dayCounts)) {
      assert.equal(await page.locator('#day-' + date + ' .bv-excerpts').getAttribute("href"), "/prompts#day-" + date);
      assert.match(await page.locator('#day-' + date + ' .bv-excerpts').textContent(), new RegExp("^" + count + " prompt excerpts"));
    }
    await page.locator(".bv-prompts").click();
    await page.waitForURL(base + "/prompts");
    const search = page.getByRole("searchbox", { name: "Search the prompts" });
    await search.waitFor();
    await checkLog(page);
    await screenshot(page, "01-first-day.png");
    await explore(page, search);
    await page.getByRole("link", {name: "Length study ↓"}).click();
    await atAnchor(page, "prompt-lengths");
    await page.getByRole("table", {name: "Share of prompts and words, by prompt length"}).waitFor();
    await page.getByText("How the study counted prompts").click();
    await page.getByText(/Word counts split prompt text/).waitFor();
    await screenshot(page, "10-study.png");
    await page.locator('footer a[href="#prompts"]').click();
    await atAnchor(page, "prompts");

    await search.fill("  bUiLdLoG  ");
    const firstLog = page.locator("#prompt-vp-05");
    await firstLog.getByRole("link", { name: /^Publish the first buildlog/ }).waitFor();
    assert.equal(await page.locator(".pa-log blockquote").count(),
      archive.excerpts.filter(p => [p.quote, p.change].some(s => /buildlog/i.test(s))).length);
    await screenshot(page, "02-find-buildlog.png");
    await search.fill("nothing-here-56369");
    await page.getByText(/No excerpts match/).waitFor();
    await screenshot(page, "03-empty.png");
    await page.getByRole("button", { name: "Clear search" }).click();
    assert.ok(await search.evaluate(input => input === document.activeElement));
    await checkLog(page);
    await page.locator('nav a[href="#day-2026-12-10"]').click();
    await atAnchor(page, "day-2026-12-10");
    await page.locator("#prompt-vp-13 time").click();
    await atAnchor(page, "prompt-vp-13");
    await screenshot(page, "04-permalink.png");
    await page.locator("#prompt-vp-13 .pa-key").click();
    await atAnchor(page, "prompt-map");
    await checkSelection(page, "vp-13");
    await search.fill("2026-12-04");
    assert.equal(await page.locator("#prompt-vp-13").count(), 0);
    await page.goBack();
    await atAnchor(page, "prompt-vp-13");
    await checkSelection(page, "vp-13");
    await checkLog(page);

    const mobile = await open(phone, "/vision#prompt-vp-05");
    await mobile.locator("#prompt-search").waitFor();
    await mobile.waitForURL(base + "/prompts#prompt-vp-05");
    await atAnchor(mobile, "prompt-vp-05");
    await screenshot(mobile, "05-phone-bookmark.png");
    await mobile.locator('footer a[href="#prompts"]').tap();
    await atAnchor(mobile, "prompts");
    await checkSelection(mobile, archive.excerpts[0].id);
    const firstLine = await mobile.locator(".pa-detail blockquote").boundingBox();
    assert.ok(firstLine && firstLine.y + 26 <= phone.viewport.height, "Read the opening words without scrolling");
    await screenshot(mobile, "06-phone-start.png");
    await mobile.locator(".pa-topic-toggle").tap();
    await mobile.getByRole("button", { name: /^Seascape / }).tap();
    assert.equal(await mobile.locator(".pa-topic-toggle").getAttribute("aria-expanded"), "false");
    await mobile.locator('.pa-cell[data-id="dec-09-1808"]').tap();
    await checkSelection(mobile, "dec-09-1808");
    await mobile.getByRole("button", { name: "Zoom in" }).tap();
    assert.ok(await mobile.getByRole("button", { name: "Zoom in" }).isDisabled());
    assert.ok(await mobile.locator('.pa-cell[aria-pressed="true"] .pa-words').isVisible());
    await screenshot(mobile, "14-phone-zoom.png");
    await checkType(mobile, ".pa-label", ".pa-words");
    await mobile.getByRole("button", { name: "Fit all prompts" }).tap();
    await mobile.locator(".pa-topic-toggle").tap();
    await mobile.getByRole("group", { name: "Topics", exact: true }).getByRole("button", { name: /^All topics / }).tap();
    await mobile.getByRole("link", { name: /Monday, December 7, 5 excerpts/ }).tap();
    await atAnchor(mobile, "day-2026-12-07");
    assert.equal(await mobile.locator("#day-2026-12-07 blockquote").count(), 5);
    await mobile.locator("#prompt-search").fill("browser");
    await mobile.getByRole("button", { name: "Clear search" }).tap();
    await checkLog(mobile);
    await mobile.locator('.pa-log a[href="/buildlog#day-2026-12-07"]').tap();
    await mobile.waitForURL(base + "/buildlog#day-2026-12-07");
    await mobile.locator("#day-2026-12-07 .bv-excerpts").waitFor();
    await atAnchor(mobile, "day-2026-12-07");
    await screenshot(mobile, "07-day-in-buildlog.png");
    await mobile.locator("#day-2026-12-07 .bv-excerpts").tap();
    await mobile.waitForURL(base + "/prompts#day-2026-12-07");
    await mobile.locator("#prompt-search").waitFor();
    await atAnchor(mobile, "day-2026-12-07");
    await screenshot(mobile, "15-phone-day.png");

    const paper = await open({ ...desktop, javaScriptEnabled: false }, "/buildlog");
    await paper.locator('a[href="/prompts"]').first().click();
    await paper.waitForURL(base + "/prompts");
    await checkLog(paper);
    await checkType(paper, ".pa-caption [role=status]", ".pa-toolbar > span");
    await checkType(paper, ".pa-method dt", ".pa-method dd");
    assert.equal(await paper.locator('head link[rel="preload"][href="/fonts/IBMPlexSans-Regular-Latin1.woff2"]').count(), 1);
    assert.equal(await paper.locator("input,button").count(), 0);
    assert.equal(await paper.locator(".pa-grid a").count(), archive.excerpts.length);
    await screenshot(paper, "08-paper.png");
    await paper.locator('.pa-cell[data-id="vp-05"]').click();
    await atAnchor(paper, "prompt-vp-05");
    const feed = await paper.request.get(base + "/prompts.json");
    assert.equal(feed.status(), 200);
    const { recent } = await feed.json();
    assert.ok(recent.latestPromptAt && recent.days.length, "Expected current prompt activity");
    const latest = recent.days[0];
    await paper.getByRole("link", { name: "Recent activity ↓" }).click();
    await atAnchor(paper, "prompt-activity");
    const activity = paper.getByRole("table", { name: "Recent prompt activity" });
    const latestLink = activity.locator('a[href="/buildlog#day-' + latest.date + '"]');
    assert.match(await latestLink.locator("../..").textContent(), new RegExp(latest.prompts.toLocaleString("en-US") + "$"));
    await screenshot(paper, "11-recent-activity.png", activity);
    await latestLink.click();
    await atPaperDay(paper, "/buildlog", latest.date);
    await paper.goBack();
    await paper.locator('.pa-log a[href="/buildlog#day-2026-12-07"]').click();
    await atPaperDay(paper, "/buildlog", "2026-12-07");
    await screenshot(paper, "09-paper-day.png");
    assert.equal(await paper.locator('a[href^="/prompts#day-"]').count(), Object.keys(dayCounts).length);
    await paper.locator('a[href="/prompts#day-2026-12-07"]').click();
    await atPaperDay(paper, "/prompts", "2026-12-07");
    assert.equal(await paper.locator("#day-2026-12-07 blockquote").count(), 5);
    assert.deepEqual(errors, []);
    console.log("inspect-prompts OK (topics, zoom, keyboard, touch, filter recovery, bookmarks, day links and script-free reading).");
  } finally {
    await Promise.allSettled(contexts.map(c => c.close()));
    await browser.close();
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
