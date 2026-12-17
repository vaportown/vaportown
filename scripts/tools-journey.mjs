// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { assertNoOverflow, assertReadableOverlay, assertViewport, openInteractivePage } from "./navigation-assertions.mjs";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to a fresh build served on a loopback origin.");
const { origin } = new URL(base);
const output = process.env.VLINT_WALK_DIR;
const owned = await openBrowser();
const errors = [];
console.log(JSON.stringify(owned.receipt));

async function open(options) {
  const context = await owned.browser.newContext({ reducedMotion: "reduce", ...options });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: { enabled: false, authenticated: false } });
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  page.on("pageerror", error => errors.push(error.message));
  return page;
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
const result = page => page.locator("#tool-results").innerText();
const summary = page => page.locator(".vt-readout div").innerText();
const search = page => page.getByRole("searchbox", { name: "Search tools" });

async function capture(page, name) {
  await assertNoOverflow(page, name);
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: join(output, name + ".png") });
}

async function discover() {
  const page = await open({ viewport: { width: 1440, height: 960 } });
  await openInteractivePage(page, origin + "/tools");
  const links = page.locator(".vt-tool-link");
  await links.first().waitFor();
  const paths = await links.evaluateAll(items => items.map(item => item.pathname));
  assert.deepEqual(paths.slice().sort(), Object.keys(edits).map(slug => "/tools/" + slug).sort());
  assert.deepEqual(await page.locator(".vt-tool-md").evaluateAll(items => items.map(item => item.pathname)),
    paths.map(path => path + ".md"));
  await capture(page, "01-directory");

  await button(page, "Costs").press("Enter");
  await search(page).fill("wcag");
  await search(page).press("Enter");
  assert.equal(page.url(), origin + "/tools");
  assert.equal(await links.count(), 0);
  await capture(page, "02-empty");
  await button(page, "Show all tools").press("Enter");
  assert.ok(await search(page).evaluate(input => input === document.activeElement));
  await search(page).fill("agent cost");
  await search(page).press("Enter");
  await page.waitForURL(origin + "/tools/agent-cost-calculator");

  const picker = page.getByRole("button", { name: /^Model: / });
  await picker.press("Enter");
  const menu = page.getByRole("dialog", { name: "Model", exact: true });
  const query = menu.getByRole("combobox");
  await query.fill("Claude Fable");
  const fable = menu.getByRole("option", { name: /^Claude Fable/ });
  assert.equal(await fable.locator(".harness-name").textContent(), "Claude");
  await query.press("Enter");
  assert.equal(await picker.locator(".harness-name").textContent(), "Claude");
  assert.match(await picker.getAttribute("aria-label"), /^Model: Claude Fable/);
  await picker.press("Enter");
  await query.fill("OpenAI");
  assert.equal(await menu.getByRole("option").count(), 2);
  await assertViewport(page, menu);
  await assertReadableOverlay(menu);
  await capture(page, "03-provider");
  await query.fill("Sol");
  await query.press("Enter");
  assert.equal(await picker.innerText(), "GPT-6.2 Sol");
  assert.equal(await picker.getAttribute("aria-label"), "Model: GPT-6.2 Sol");
  const input = page.locator("#calc-ctx-exact");
  await input.fill("272001");
  const price = await result(page);
  await input.fill("1.5");
  assert.equal(await input.getAttribute("aria-invalid"), "true");
  assert.equal(await result(page), price);
  await input.blur();
  assert.equal(await input.inputValue(), "272001");
  await button(page, "Reset").press("Enter");
  await page.keyboard.press("Escape");
  assert.ok(await button(page, "Reset").evaluate(el => el === document.activeElement));
  assert.equal(await input.inputValue(), "272001");
  await page.context().close();

  const offline = await open({ javaScriptEnabled: false });
  await offline.goto(origin + "/tools");
  for (const path of paths) assert.ok(await offline.locator(`main a[href="${path}"]`).count(), path);
  await offline.context().close();
}

// One edit with a visible result for each entry point. The desktop and
// comparison walk also covers model price boundaries, copy and Markdown.
const edits = {
  async "agent-cost-calculator"(page) {
    await page.locator("#calc-fee").fill("300");
    await page.locator("#calc-ctx-exact").fill("250000");
    assert.match(await result(page), /Compared with \$300/);
    await page.locator("#calc-cache").scrollIntoViewIfNeeded();
    await capture(page, "05-live");
  },
  async "mcp-vs-cli-token-estimator"(page) {
    for (const box of await page.locator("#tool-inputs input[type=checkbox]").all()) await box.uncheck();
    assert.match(await result(page), /Choose at least one group/);
    await page.locator("#tool-inputs input[type=checkbox]").first().check();
    assert.doesNotMatch(await result(page), /Choose at least one group/);
  },
  async "agents-md-token-auditor"(page) {
    const source = page.locator("#agents-md-input");
    await source.fill("# Fixture\nCheck a small change.");
    await page.getByRole("button", { name: /Long CLAUDE\.md/ }).tap();
    await button(page, "Restore my draft").tap();
    assert.match(await source.inputValue(), /Fixture/);
    assert.match(await result(page), /No explicit build or test commands/);
  },
  async "subscription-pool-planner"(page) {
    const extra = page.locator("#pool-extra");
    await extra.fill("-1");
    assert.match(await summary(page), /Check counts/);
    await extra.fill("30");
    assert.match(await summary(page), /100%/);
  },
  async "agent-sandbox-policy-builder"(page) {
    await page.getByRole("checkbox", { name: /Prepare a separate Git worktree/ }).uncheck();
    assert.match(await result(page), /shared/);
  },
  async "routing-toml-simulator"(page) {
    await button(page, "[plan]").tap();
    assert.match(await page.locator("#route-prompt").inputValue(), /\[review\].*\[plan\]/);
    assert.match(await result(page), /\[plan\] selects the plan window/);
  },
  async "coding-agent-workstation-bootstrap"(page) {
    await button(page, "Linux x86_64").tap();
    assert.match(await result(page), /Fresh host: linux-x64/);
    assert.ok(await page.getByRole("checkbox", { name: /Install Vapor Browser/ }).isDisabled());
  },
  async "context-window-and-compaction-simulator"(page) {
    await page.getByRole("button", { name: /Compact at 75%/ }).tap();
    assert.equal(await page.locator(".vt-price-list dt").count(), 3);
    assert.match(await page.locator('.vt-price-list [aria-current="true"]').innerText(), /75%/);
  },
  async "agent-transcript-markdown-scrubber"(page) {
    const input = page.locator("#jsonl-input");
    await input.fill("{");
    assert.match(await result(page), /incomplete JSON/);
    await input.fill(JSON.stringify({ role: "user", content: "Review a fixture" }));
    assert.match(await result(page), /Review a fixture/);
  },
  async "llms-txt-and-ai-crawler-validator"(page) {
    const input = page.locator("#ai-origin");
    await input.fill("https://example.com/guides");
    assert.equal(await input.getAttribute("aria-invalid"), "true");
    assert.equal(await page.locator("#tool-results figure").count(), 0);
    await capture(page, "08-invalid-origin");
    await input.fill("https://docs.example.com");
    assert.match(await result(page), /Sitemap: https:\/\/docs.example.com\/sitemap.xml/);
  },
  async "post-quantum-readiness-calculator"(page) {
    await page.locator("#pqc-boxes").fill("1");
    await page.locator('button[data-select-for="pqc-encoding"]').tap();
    await page.getByRole("option", { name: "Hexadecimal" }).tap();
    assert.match(await summary(page), /2,360 B/);
  },
  async "theme-contrast-checker"(page) {
    await page.locator("#tc-text").fill("#12");
    assert.match(await page.locator("#tc-result").innerText(), /three or six hex digits/);
    await page.locator("#tc-text").fill("#000");
    assert.match(await page.locator("#tc-result").innerText(), /21\.00:1/);
    await capture(page, "09-colors");
    await page.locator("#tc-css-input").fill(":root { --ink: #000; --paper: #fff; }");
    await button(page, "Infer pairs from CSS").tap();
    assert.match(await summary(page), /2 \/ 2/);
  },
};

async function follow(page, label, id) {
  await page.getByRole("navigation", { name: "Tool sections" }).getByRole("link", { name: label }).tap();
  await page.waitForFunction(id => {
    const y = document.querySelector(id + " .vt-step").getBoundingClientRect().top;
    return y >= document.querySelector(".vt-readout").getBoundingClientRect().bottom && y < innerHeight;
  }, id);
}

async function phone() {
  const page = await open({ viewport: { width: 320, height: 760 }, colorScheme: "dark", hasTouch: true, isMobile: true });
  await openInteractivePage(page, origin + "/tools");
  await assertViewport(page, page.locator(".vt-tool-link").first());
  await search(page).fill("agents.md");
  await capture(page, "04-search");
  await button(page, "Clear search").tap();
  for (const [slug, edit] of Object.entries(edits)) {
    console.log("Editing", slug);
    await openInteractivePage(page, origin + "/tools/" + slug);
    const readout = page.locator(".vt-readout");
    await readout.waitFor();
    const start = await result(page);
    if (slug !== "theme-contrast-checker") await assertViewport(page, readout);
    await edit(page);
    const changed = await result(page);
    assert.notEqual(changed, start, slug);
    await follow(page, "Results", "#tool-results");
    assert.equal(await result(page), changed);
    await assertNoOverflow(page, slug);
    if (slug === "context-window-and-compaction-simulator") await capture(page, "07-strategies");
    await follow(page, "Inputs", "#tool-inputs");
    assert.equal(await result(page), changed);
    await button(page, "Reset").tap();
    const dialog = page.getByRole("dialog", { name: "Reset this tool?" });
    await assertViewport(page, dialog);
    if (slug === "agent-cost-calculator") {
      await capture(page, "06-reset");
      await button(page, "Cancel").tap();
      assert.equal(await result(page), changed);
      await button(page, "Reset").tap();
    }
    await button(page, "Reset inputs").tap();
    assert.equal(await result(page), start, slug + " restored");
  }
  await page.context().close();
}

try {
  await discover();
  await phone();
  assert.deepEqual(errors, []);
} finally {
  await owned.close();
}
