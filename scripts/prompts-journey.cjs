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

const archive = require("../apps/web/src/data/prompts.json");

async function run() {
  const { executable, version } = await browserExecutable();
  console.log("inspect-prompts using pinned Chromium", version, "at", executable, "against", base);
  const browser = await pw.chromium.launch(pinnedChromiumLaunchOptions(executable));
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
    assert.deepEqual(await log.locator("blockquote").allTextContents(), archive.excerpts.map(p => p.quote));
    assert.deepEqual(await log.locator("a.pa-commit").evaluateAll(links => links.map(a => a.href)),
      archive.excerpts.map(p => p.url));
    assert.equal(await log.locator('a[href^="/buildlog#day-"]').count(), 10);
    assert.equal(await page.locator(".pa-byline").filter({ hasText: "Conversation" }).count(), 2);
  }

  try {
    const desktop = { viewport: { width: 1440, height: 960 } };
    const phone = { viewport: { width: 320, height: 740 }, colorScheme: "dark", hasTouch: true, isMobile: true };
    const page = await open(desktop, "/buildlog");
    await page.locator(".bv-prompts").click();
    await page.waitForURL(base + "/prompts");
    const search = page.getByRole("searchbox", { name: "Search the prompts" });
    await search.waitFor();
    await checkLog(page);
    await screenshot(page, "01-first-day.png");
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
    await firstLog.getByRole("link", { name: /Publish the first buildlog/ }).waitFor();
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

    const mobile = await open(phone, "/vision#prompt-vp-05");
    await mobile.locator("#prompt-search").waitFor();
    await mobile.waitForURL(base + "/prompts#prompt-vp-05");
    await atAnchor(mobile, "prompt-vp-05");
    await screenshot(mobile, "05-phone-bookmark.png");
    await mobile.locator('footer a[href="#prompts"]').tap();
    await atAnchor(mobile, "prompts");
    const firstLine = await mobile.locator(".pa-log blockquote").first().boundingBox();
    assert.ok(firstLine && firstLine.y + 26 <= phone.viewport.height, "Read the opening words without scrolling");
    await screenshot(mobile, "06-phone-start.png");
    await mobile.getByRole("link", { name: /Monday, December 7, 5 excerpts/ }).tap();
    await atAnchor(mobile, "day-2026-12-07");
    assert.equal(await mobile.locator("#day-2026-12-07 blockquote").count(), 5);
    await mobile.locator("#prompt-search").fill("browser");
    await mobile.getByRole("button", { name: "Clear search" }).tap();
    await checkLog(mobile);
    await mobile.locator('a[href="/buildlog#day-2026-12-07"]').tap();
    await mobile.waitForURL(base + "/buildlog#day-2026-12-07");
    await atAnchor(mobile, "day-2026-12-07");
    await screenshot(mobile, "07-day-in-buildlog.png");

    const paper = await open({ ...desktop, javaScriptEnabled: false }, "/buildlog");
    await paper.locator('a[href="/prompts"]').first().click();
    await paper.waitForURL(base + "/prompts");
    await checkLog(paper);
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
    await atAnchor(paper, "day-" + latest.date);
    await paper.goBack();
    assert.equal(await paper.locator("input,button").count(), 0);
    await screenshot(paper, "08-paper.png");
    await paper.locator('a[href="/buildlog#day-2026-12-07"]').click();
    await paper.waitForURL(base + "/buildlog#day-2026-12-07");
    await atAnchor(paper, "day-2026-12-07");
    await screenshot(paper, "09-paper-day.png");
    assert.deepEqual(errors, []);
    console.log("inspect-prompts OK (desktop, touch, search recovery, bookmarks, day links and script-free reading).");
  } finally {
    await Promise.allSettled(contexts.map(c => c.close()));
    await browser.close();
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
