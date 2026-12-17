// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { assertNoOverflow, openInteractivePage } from "./navigation-assertions.mjs";

const { origin, hostname } = new URL(process.env.VAPOR_URL);
assert.ok(["127.0.0.1", "localhost", "[::1]", "vapor.town"].includes(hostname));
const output = process.env.VLINT_WALK_DIR;
const sample = JSON.parse(await readFile("apps/web/src/data/session-map.generated.json", "utf8"));
const studio = sample.sessions.find(s => s.key === "vapor-music-40");
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));
const errors = [];
const button = (root, name) => root.getByRole("button", { name, exact: typeof name === "string" });
const pick = page => page.locator(".ss-cell[aria-pressed=true]");

async function shot(page, name) {
  await assertNoOverflow(page, name);
  assert.ok(await page.locator("dialog[open]").evaluateAll(nodes => nodes.every(n => n.scrollWidth <= n.clientWidth + 1)));
  if (output) {
    await mkdir(output, { recursive: true });
    await page.screenshot({ path: join(output, name + ".png") });
  }
}

async function open(phone) {
  const context = await owned.browser.newContext({
    viewport: phone ? { width: 320, height: 740 } : { width: 1440, height: 960 },
    hasTouch: phone, isMobile: phone, colorScheme: phone ? "dark" : "light", reducedMotion: "reduce",
  });
  await context.route("**/*", handler => {
    const request = handler.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return handler.abort();
    if (url.pathname.startsWith("/api/")) return handler.fulfill({ json: { authenticated: false, session: null } });
    if (!["GET", "HEAD"].includes(request.method())) {
      errors.push("Unexpected write to " + url.pathname);
      return handler.abort();
    }
    return handler.continue();
  });
  const page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.setDefaultTimeout(12_000);
  const response = await openInteractivePage(page, origin + (phone ? "/lab/sessions" : "/lab"));
  assert.equal(response.status(), 200);
  if (!phone) await page.getByRole("link", { name: /Open Sessions Lab/ }).click();
  await page.waitForURL(origin + "/lab/sessions");
  await page.locator(".ss-map .ss-cell").first().waitFor();
  assert.equal(await page.locator('meta[name="robots"]').first().getAttribute("content"), "noindex, nofollow");
  assert.deepEqual(await page.locator(".ss-board").evaluate(board => {
    const face = selector => getComputedStyle(board.querySelector(selector)).fontFamily.split(",")[0];
    return [face("h2"), face(".ss-current p"), face(".ss-proof a")];
  }), ['"OpenMono Nerd"', '"IBM Plex Sans"', '"OpenMono Nerd"']);
  return page;
}

async function selection(page, key) {
  assert.equal(await pick(page).getAttribute("data-cell"), key);
  assert.equal(await page.locator(".ss-detail article").getAttribute("data-selection"), key);
  assert.equal(await page.locator('.ss-cell[tabindex="0"]').count(), 1);
  assert.ok(await pick(page).evaluate(button => {
    const a = button.getBoundingClientRect(), b = button.closest(".ss-window").getBoundingClientRect();
    return a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
  }), "Selected session stays inside its viewport");
}

async function desktop(page) {
  const search = page.getByRole("searchbox", { name: "Search sessions" });
  const cells = page.locator(".ss-cell");
  assert.equal(await cells.count(), sample.sessions.length);
  await selection(page, studio.key);
  const mark = await pick(page).locator(".ss-avatar path").getAttribute("d");
  const spot = await pick(page).evaluate(node => [...node.parentElement.children].indexOf(node));
  assert.equal(spot, studio.cell);
  await shot(page, "01-map");
  await button(page, /^In progress/).click();
  assert.equal(await cells.count(), 7);
  await pick(page).press("ArrowLeft");
  await pick(page).press("End");
  await pick(page).press("+");
  assert.equal(await page.locator(".ss-window").getAttribute("data-zoom"), "2");
  const working = sample.sessions.filter(s => s.state === "working").sort((a, b) => a.cell - b.cell);
  const key = working.at(-1).key;
  await selection(page, key);
  assert.ok(await pick(page).evaluate(node => document.activeElement === node));
  await shot(page, "02-active");
  const win = page.locator(".ss-window");
  const bounds = await win.boundingBox();
  const before = await win.evaluate(w => w.scrollLeft);
  const dx = before > 120 ? 90 : -90;
  await page.mouse.move(bounds.x + 200, bounds.y + 100);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 200 + dx, bounds.y + 100, { steps: 5 });
  await page.mouse.up();
  assert.notEqual(await win.evaluate(w => w.scrollLeft), before);
  assert.equal(await pick(page).getAttribute("data-cell"), key);
  await button(page, "Fit map").click();
  await button(page, "Clear filters").click();
  await button(page, "Music").click();
  assert.equal(await cells.count(), 5);
  await search.fill("  VAPORTOWN#407  ");
  assert.equal(await cells.count(), 1);
  await selection(page, studio.key);
  await button(page, "Clear filters").click();
  await button(page, "Recent").click();
  await selection(page, studio.key);
  assert.equal(await pick(page).locator(".ss-avatar path").getAttribute("d"), mark);
  assert.deepEqual(await cells.evaluateAll(els => els.map(e => e.dataset.cell)), sample.sessions.map(s => s.key));
  await shot(page, "03-recent");
  await button(page, "Map").click();
  await pick(page).press("Enter");
  const reader = page.getByRole("dialog", { name: "Session reader" });
  assert.deepEqual(await reader.locator(".ss-chapters button").first().locator("span").evaluateAll(nodes =>
    nodes.map(n => getComputedStyle(n).fontFamily.split(",")[0])), ['"OpenMono Nerd"', '"IBM Plex Sans"', '"OpenMono Nerd"']);
  assert.match(await reader.locator(".ss-meta").textContent(), /Last activity Dec 15 · 14:23/);
  assert.match(await reader.locator(".ss-reading h3").textContent(), /Merged Dec 15 · 14:17/);
  assert.match(await reader.locator(".ss-reading").textContent(), /audition edits/);
  assert.equal(await reader.locator(".ss-reading a").last().getAttribute("href"),
    "https://github.com/vaportown/vapor-music/pull/41");
  await shot(page, "04-latest");
  await button(reader, /^Ch\. 1/).click();
  await shot(page, "05-earlier");
  await button(reader, "Fork from here").click();
  await selection(page, "branch-1");
  assert.equal(await cells.count(), 95);
  assert.match(await page.locator(".ss-current").textContent(), /three Vapor Music demos/);
  assert.doesNotMatch(await page.locator(".ss-current").textContent(), /audition edits/);
  await shot(page, "06-fork");
  await button(page, /Return to original/).click();
  await selection(page, studio.key);
  assert.match(await page.locator(".ss-current").textContent(), /audition edits/);
  await button(page, "Undo").click();
  assert.equal(await cells.count(), 94);
  await button(page, "Set aside").click();
  assert.equal(await cells.count(), 93);
  await button(page, /^Later 1$/).click();
  await selection(page, studio.key);
  await button(page, "Archive").click();
  await button(page, /^Archive 1$/).click();
  await selection(page, studio.key);
  assert.equal(await page.locator(".ss-recent button").count(), 1);
  await button(page, "Map").click();
  assert.equal(await page.locator(".ss-map .ss-avatar").count(), 1);
  await button(page, "Recent").click();
  await shot(page, "07-archived");
  await button(page, "Restore").click();
  await button(page, /^Working 94$/).click();
  await page.locator('[data-cell="vapor-music-40"]').click();
  await selection(page, studio.key);
  assert.equal(await pick(page).evaluate(node => [...node.parentElement.children].indexOf(node)), spot);
  await page.locator(".ss-near button").first().click();
  await selection(page, studio.near[0]);
  await button(page, "Reset replay").click();
  await button(page, "Restore original grid").click();
  await selection(page, studio.key);
  await search.fill("missing-session-5829");
  assert.equal(await cells.count(), 0);
  await shot(page, "08-empty");
  await button(page, "Show all matches").click();
  assert.ok(await search.evaluate(el => el === document.activeElement));
  await selection(page, studio.key);
  await page.locator('[data-cell="vlint-43"]').press("Space");
  await selection(page, "vlint-43");
  await pick(page).press("Enter");
  const first = button(reader, /^Ch\. 1 /);
  await first.focus();
  assert.ok(await reader.evaluate(el => el.scrollTop > el.clientHeight));
  await first.press("Enter");
  const heading = reader.getByRole("heading", { name: /Earlier chapter/ });
  assert.ok(await heading.evaluate(el => el === document.activeElement && el.getBoundingClientRect().top > 0));
  assert.match(await heading.textContent(), /1 \/ 27/);
  await shot(page, "08-long-history");
  const linkCount = await reader.locator(".ss-reading a").count();
  for (let i = 0; i <= linkCount; i++) await page.keyboard.press("Tab");
  assert.ok(await button(reader, "Fork from here").evaluate(el => el === document.activeElement));
  await page.keyboard.press("Escape");
  await selection(page, "vlint-43");
}

async function phone(page) {
  await selection(page, studio.key);
  await shot(page, "09-phone");
  await page.getByLabel("Filter by agent").selectOption("codex");
  await page.getByLabel("Topic", { exact: true }).selectOption({ label: "Music" });
  await page.locator('[data-cell="vapor-music-40"]').tap();
  await button(page, "Zoom in").tap();
  await selection(page, studio.key);
  await shot(page, "10-phone-zoom");
  await page.locator(".ss-peek").tap();
  const reader = page.getByRole("dialog");
  await button(reader, /^Ch\. 1/).tap();
  await shot(page, "11-phone-reader");
  await button(reader, /Back to latest/).tap();
  assert.match(await reader.locator(".ss-reading").textContent(), /audition edits/);
  await button(reader, "Close").tap();
  await button(page, "Recent").tap();
  await selection(page, studio.key);
  await button(page, "Clear filters").tap();
  await page.getByRole("searchbox", { name: "Search sessions" }).fill("no-such-session-702");
  await button(page, "Clear search").tap();
  assert.equal(await page.locator(".ss-cell").count(), 94);
  await button(page, "How it works").tap();
  await shot(page, "12-method");
  await page.keyboard.press("Escape");
  assert.equal(await reader.count(), 0);
}

try {
  for (const touch of [false, true]) {
    const page = await open(touch);
    try { await (touch ? phone : desktop)(page); }
    finally { await page.context().close(); }
  }
  assert.deepEqual(errors, []);
  console.log("Session replay passed on desktop and phone.");
} finally {
  await owned.close();
}
