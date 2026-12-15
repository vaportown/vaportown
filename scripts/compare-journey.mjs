// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { COMPARE_NAV_ITEMS } from "../apps/web/src/data/compare-nav.ts";
import { COMPARISON_GROUPS } from "../apps/web/src/data/compare-groups.ts";
import { assertNoOverflow, assertReadableOverlay, assertViewport, openInteractivePage } from "./navigation-assertions.mjs";

assert.ok(process.env.VAPOR_URL, "Set VAPOR_URL to the fresh loopback build.");
const { origin } = new URL(process.env.VAPOR_URL);
const output = process.env.VLINT_WALK_DIR;
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));
const errors = [];

async function open(width, height, path = "/compare") {
  const phone = width < 600;
  const context = await owned.browser.newContext({
    viewport: { width, height }, reducedMotion: "reduce", isMobile: phone,
    colorScheme: phone ? "dark" : "light", hasTouch: phone,
  });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: { authenticated: false } });
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  await openInteractivePage(page, origin + path);
  await page.locator("main .compare h1").first().waitFor();
  return page;
}

async function capture(page, name) {
  await assertNoOverflow(page, name);
  await assertReadableOverlay(page.locator("main"));
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: join(output, name + ".png") });
}

async function marks(page) {
  const images = page.locator("main .compare-mark img");
  assert.ok(await images.count());
  await images.evaluateAll(nodes => Promise.all(nodes.map(async image => {
    image.loading = "eager";
    await image.decode();
    if (!image.naturalWidth || image.alt !== "" || new URL(image.src).origin !== location.origin) {
      throw Error("Expected a local decorative product mark beside a text label.");
    }
  })));
}

// spec[verify ui.design.site-and-app]
async function desktop() {
  const page = await open(1440, 960);
  const links = page.locator(".compare-results a");
  assert.equal(await links.count(), COMPARE_NAV_ITEMS.length);
  assert.deepEqual(await links.evaluateAll(nodes => nodes.map(link => link.pathname)), COMPARE_NAV_ITEMS.map(item => item.path));
  assert.equal(await links.locator(".compare-marks:has(img)").count(), COMPARE_NAV_ITEMS.length);
  await marks(page);
  await assertViewport(page, links.first());
  await capture(page, "01-guides");

  const search = page.getByRole("searchbox", { name: "Search comparisons" });
  await search.pressSequentially("claude vs codex");
  const guide = page.getByRole("link", { name: "Codex CLI vs. Claude Code", exact: true });
  await guide.waitFor();
  assert.equal(await links.first().getAttribute("href"), "/compare/codex-vs-claude-code");
  await capture(page, "02-pair");
  await guide.press("Enter");
  await page.waitForURL("**/compare/codex-vs-claude-code");
  await page.getByRole("table").waitFor();
  await marks(page);
  await capture(page, "03-guide");
  await page.getByRole("link", { name: "Read the guide", exact: true }).click();
  await page.waitForURL("**#guide");
  await assertViewport(page, page.locator(".compare-reading section h2").first());
  await capture(page, "04-reading");
  await page.goBack();
  await page.goBack();
  await search.waitFor();
  assert.equal(await search.inputValue(), "claude vs codex");
  await search.fill("VS Code");
  await page.waitForURL(url => url.searchParams.get("q") === "VS Code");
  assert.equal(await links.count(), 1);
  await links.first().getByText("Claude Code in VS Code", { exact: true }).waitFor();
  await capture(page, "04a-editor");
  await links.first().press("Enter");
  await page.waitForURL("**/compare/claude-code-vs-cursor");
  await page.getByRole("rowheader", { name: "Claude Code in VS Code" }).waitFor();
  await page.goBack();
  await search.waitFor();
  assert.equal(new URL(page.url()).searchParams.get("q"), "VS Code");
  assert.equal(await search.inputValue(), "VS Code");
  assert.equal(await links.count(), 1);
  await search.fill("code rabbit");
  await links.first().getByText("CodeRabbit", { exact: true }).waitFor();
  await search.fill("CodexBar");
  const tableLink = page.getByRole("link", { name: "Usage limits CodexBar" });
  await tableLink.waitFor();
  await capture(page, "04b-table-match");
  await tableLink.press("Enter");
  await page.getByRole("rowheader", { name: "CodexBar" }).waitFor();
  await page.goBack();
  await search.waitFor();
  assert.equal(await search.inputValue(), "CodexBar");
  await search.fill("no-such-tool-pair");
  assert.equal(await links.count(), 0);
  await capture(page, "05-empty");
  await page.getByRole("button", { name: "Show all guides" }).press("Enter");
  assert.equal(await search.evaluate(node => node === document.activeElement), true);
  assert.equal(await links.count(), COMPARE_NAV_ITEMS.length);

  await page.getByRole("radio", { name: "Default" }).press("ArrowRight");
  await page.getByRole("radio", { name: "A–Z", checked: true }).waitFor();
  const titles = await links.locator("h2").allTextContents();
  assert.deepEqual(titles, [...titles].sort((a, b) => a.localeCompare(b, "en")));
  await page.getByRole("radio", { name: "A–Z" }).press("End");
  await page.getByRole("radio", { name: "By topic", checked: true }).waitFor();
  const topics = await links.locator(".compare-name > span").allTextContents();
  assert.deepEqual(topics, [...topics].sort((a, b) => a.localeCompare(b, "en")));
  await capture(page, "06-topics");

  for (const group of COMPARISON_GROUPS) {
    await page.getByRole("tab", { selected: true }).press("ArrowRight");
    await page.getByRole("tab", { name: group.label, selected: true }).waitFor();
    assert.equal(new URL(page.url()).hash, "#" + group.id);
    const table = page.getByRole("table", { name: group.title });
    assert.equal(await table.getByRole("rowheader").count(), group.rows.length);
    assert.equal(await search.isVisible(), false);
    await assertNoOverflow(page, group.id);
    if (group.id === "routing") {
      await marks(page);
      await capture(page, "07-routing");
    }
  }
  await page.getByRole("tab", { selected: true }).press("Home");
  await search.waitFor();
  assert.equal(await page.getByRole("radio", { checked: true }).innerText(), "By topic");
  await page.context().close();
}

async function phone() {
  const page = await open(320, 845);
  await assertViewport(page, page.locator(".compare-results h2").first());
  await capture(page, "08-phone");
  const trigger = page.locator(".compare-menu button");
  await trigger.tap();
  const menu = page.getByRole("dialog", { name: "Compare by task" });
  await menu.waitFor();
  await assertViewport(page, menu);
  await assertReadableOverlay(menu);
  await capture(page, "09-views");
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  assert.ok(await trigger.evaluate(node => node === document.activeElement));
  await trigger.tap();
  await menu.getByRole("option", { name: "Usage limits" }).tap();
  await page.waitForURL("**#limits");
  await page.reload();
  await page.locator("main .compare-group h2").waitFor();
  await marks(page);
  await capture(page, "10-limits");
  await trigger.tap();
  await menu.getByRole("option", { name: "All guides" }).tap();
  await page.getByRole("searchbox", { name: "Search comparisons" }).fill("Gitea");
  await page.getByRole("link", { name: "Forgejo vs. Gitea", exact: true }).tap();
  await page.locator("#matrix table").waitFor();
  await marks(page);
  await capture(page, "11-forges");
  await page.context().close();
}

try {
  await desktop();
  await phone();
  assert.deepEqual(errors, []);
  console.log("Comparison guides, search recovery, reading links, sort order and tables passed.");
} finally {
  await owned.close();
}
