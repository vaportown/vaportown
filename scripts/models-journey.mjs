// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import {
  assertModelComparison, assertNoOverflow, assertReadableOverlay, assertViewport, openInteractivePage,
} from "./navigation-assertions.mjs";

const base = process.env.VAPOR_URL;
assert.ok(base, "Set VAPOR_URL to a fresh build served on a loopback origin.");
const { origin } = new URL(base);
const output = process.env.VLINT_WALK_DIR;
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));

async function checkpoint(page, name) {
  await assertNoOverflow(page, name);
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: join(output, name + ".png") });
}

const errors = [];
async function open(width, height, query = "") {
  const phone = width < 600;
  const context = await owned.browser.newContext({
    viewport: { width, height }, hasTouch: phone, isMobile: phone, reducedMotion: "reduce",
    colorScheme: phone ? "dark" : "light",
  });
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: { authenticated: false, enabled: false } });
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { async writeText(text) {
      if (window.denyWrite) throw new Error("Clipboard unavailable");
      window.lastWrite = text;
    } } });
  });
  await openInteractivePage(page, origin + "/models" + query);
  await page.locator(".vt-model-picker button").first().waitFor();
  await assertModelComparison(page);
  return page;
}

const first = page => page.getByRole("button", { name: /^First model:/ });
const second = page => page.getByRole("button", { name: /^Second model:/ });
const pair = page => page.locator(".vt-model-picker button").allTextContents();
const agent = (page, name) => page.getByRole("group", { name: "Filter by coding agent" }).getByRole("button", { name });
const copy = page => page.locator(".vt-share button");
const lastWrite = page => page.evaluate(() => window.lastWrite);

async function checkMenu(page) {
  const menu = page.getByRole("dialog");
  await assertViewport(page, menu);
  await assertReadableOverlay(menu);
  return menu;
}

async function desktop() {
  const page = await open(1440, 960);
  const start = ["GPT-6.3 Astra", "Claude Fable 5.2"];
  assert.deepEqual(await pair(page), start);
  assert.equal(await page.locator("#rankings .vt-frontier").first().innerText(), "Per attempt frontier");
  await assertReadableOverlay(page.locator("#comparison"));
  await checkpoint(page, "01-comparison");

  await first(page).press("Enter");
  const menu = await checkMenu(page);
  assert.equal(await menu.getByRole("option").count(), 12);
  assert.equal(await menu.getByRole("group").count(), 3);
  assert.match(await menu.getByRole("option", { selected: true }).innerText(), /68.2%.*\$5.01\/attempt.*partial/s);
  await checkpoint(page, "02-choices");
  const query = page.getByRole("combobox");
  await query.fill("missing-model-xyz");
  await menu.getByText("No matching options").waitFor();
  await query.press("Enter");
  assert.deepEqual(await pair(page), start);
  await checkpoint(page, "03-empty");
  await query.press("Escape");
  assert.ok(await first(page).evaluate(button => document.activeElement === button));
  await first(page).press("s");
  assert.equal(await query.inputValue(), "s");
  await query.fill("OpenAI");
  assert.equal(await menu.getByRole("option").count(), 4);
  await query.fill("Codex");
  await query.press("ArrowDown");
  await query.press("Enter");
  assert.deepEqual(await pair(page), ["GPT-6.2 Sol", "Claude Fable 5.2"]);
  await second(page).click();
  await query.fill("crbn");
  await menu.getByRole("option", { name: /Carbon/ }).locator("small").click();
  assert.deepEqual(await pair(page), ["GPT-6.2 Sol", "Gemini 4 Carbon"]);
  const partial = await page.locator(".vt-model-pair-note").innerText();
  assert.match(partial, /3\.0 points lower.*partial trial prices.*Sol 3\/330/);
  assert.doesNotMatch(partial, /less|more/);
  await page.locator(".vt-model-details summary").click();
  assert.equal(await page.locator(".vt-model-details a").count(), 8);
  assert.equal(await page.locator(".vt-model-details a[href*='4-1-0/entries']").count(), 2);
  await page.locator(".vt-model-details").scrollIntoViewIfNeeded();
  await checkpoint(page, "04-details");
  await page.locator(".vt-model-details summary").click();

  // Picking the other column exchanges the pair, then a nearby point can be chosen by name.
  await first(page).click();
  await menu.getByRole("option", { name: /Carbon/ }).click();
  assert.deepEqual(await pair(page), ["Gemini 4 Carbon", "GPT-6.2 Sol"]);
  await page.getByRole("radio", { name: "Per attempt" }).press("ArrowRight");
  // The selected Carbon diamond covers the Opus dot at this scale.
  assert.ok(!(await page.locator(".vt-point-label").allTextContents()).includes("Opus 5.5"));
  const cluster = page.locator(".vt-plot").getByRole("button", { name: /Sonnet/ });
  await cluster.press("Enter");
  const nearby = await checkMenu(page);
  assert.ok(await nearby.getByRole("button", { name: /Sol/ }).isVisible());
  await checkpoint(page, "05-nearby");
  await page.keyboard.press("Escape");
  assert.ok(await cluster.evaluate(el => el === document.activeElement));
  await cluster.click();
  await nearby.getByRole("button", { name: /Sonnet/ }).click();
  assert.deepEqual(await pair(page), ["Claude Sonnet 5.5", "GPT-6.2 Sol"]);
  assert.match(await page.locator(".vt-model-pair-note").innerText(), /2\.4 points higher.*per warm turn/);
  await cluster.press("End");
  await page.keyboard.press("Enter");
  assert.deepEqual(await pair(page), ["GPT-6 Luna", "GPT-6.2 Sol"]);

  await agent(page, /^Codex/).click();
  await page.evaluate(() => { window.denyWrite = true; });
  await copy(page).click();
  const manual = page.getByRole("textbox", { name: "Copy this comparison link" });
  await manual.focus();
  const link = await manual.inputValue();
  assert.equal(await manual.evaluate(input => input.selectionEnd - input.selectionStart), link.length);
  assert.deepEqual(Object.fromEntries(new URL(link).searchParams),
    { model: "gpt-6-luna", vs: "gpt-6-2-sol", harness: "codex", metric: "warmTurn" });
  await checkpoint(page, "06-manual-copy");
  await page.evaluate(() => { window.denyWrite = false; });
  await copy(page).click();
  assert.equal(await lastWrite(page), link);
  await openInteractivePage(page, link);
  await page.getByRole("button", { name: "First model: GPT-6 Luna" }).waitFor();
  assert.deepEqual(await pair(page), ["GPT-6 Luna", "GPT-6.2 Sol"]);
  assert.equal(await page.getByRole("radio", { name: "Warm turn" }).getAttribute("aria-checked"), "true");
  assert.equal(await agent(page, /^Codex/).getAttribute("aria-pressed"), "true");
  await agent(page, /^All/).click();
  await page.getByRole("link", { name: "Rankings", exact: true }).click();
  const table = page.getByRole("table", { name: "Coding model rankings" });
  const problem = table.getByRole("columnheader", { name: /Per attempt/ });
  await problem.getByRole("button").click();
  assert.equal(await problem.getAttribute("aria-sort"), "ascending");
  assert.match(await table.locator("tbody tr").first().innerText(), /Luna/);
  await problem.getByRole("button").click();
  assert.equal(await problem.getAttribute("aria-sort"), "descending");
  // The grade ties Fable with Opus, whose warm turn costs less.
  const firstRow = await table.locator("tbody tr").first().innerText();
  assert.match(firstRow, /Fable/);
  assert.doesNotMatch(firstRow, /Warm turn frontier/);
  assert.match(await table.locator("tbody tr").filter({ hasText: "Opus 5.5" }).innerText(), /Warm turn frontier/);
  await checkpoint(page, "07-rankings");
  await table.getByRole("button", { name: /Gemini 4 Hydrogen/ }).click();
  assert.equal(await first(page).innerText(), "Gemini 4 Hydrogen");
  await assertViewport(page, first(page));
  assert.equal(await page.getByRole("tab", { selected: true, name: "Antigravity" }).count(), 1);
  await page.getByRole("radio", { name: "With Vapor" }).click();
  const launch = page.getByRole("region", { name: "Launch commands" });
  const command = name => launch.getByRole("group", { name }).getByRole("button", { name: "Copy" });
  await command("Gemini 4 Hydrogen").click();
  assert.equal(await lastWrite(page), "vapor agy --model gemini-4-hydrogen-high");
  await command("GPT-6.2 Sol").click();
  assert.equal(await lastWrite(page), "vapor codex -m gpt-6.2-sol");
  await table.getByRole("button", { name: /Gemini 4 Argon/ }).click();
  assert.ok(!(await page.locator(".vt-point-label").allTextContents()).includes("Opus 5.5"));
  await command("Gemini 4 Argon").click();
  assert.equal(await lastWrite(page), "agy models");
  await checkpoint(page, "08-launch");
  await page.context().close();
}

async function touch() {
  const page = await open(320, 720, "?model=stale&vs=gemini-4-hydrogen&harness=constructor&metric=unknown&extra=drop");
  assert.deepEqual(await pair(page), ["GPT-6.3 Astra", "Gemini 4 Hydrogen"]);
  await checkpoint(page, "09-phone");
  await second(page).tap();
  const menu = await checkMenu(page);
  await menu.getByRole("combobox").fill("claude");
  await checkpoint(page, "10-phone-choices");
  await menu.getByRole("option", { name: /Sonnet/ }).tap();
  assert.deepEqual(await pair(page), ["GPT-6.3 Astra", "Claude Sonnet 5.5"]);
  await first(page).tap();
  await page.setViewportSize({ width: 390, height: 660 });
  await checkMenu(page);
  await page.locator("#comparison h1").tap();
  assert.ok(!await menu.isVisible());
  await assertModelComparison(page);
  await copy(page).tap();
  assert.deepEqual(Object.fromEntries(new URL(await lastWrite(page)).searchParams),
    { model: "gpt-6-3-astra", vs: "claude-sonnet-5-5" });
  await assertModelComparison(page);
  await page.getByRole("radio", { name: "Warm turn" }).tap();
  await page.locator(".vt-plot").getByRole("button", { name: /Opus/ }).tap();
  await checkMenu(page);
  await menu.getByRole("button", { name: /Carbon/ }).tap();
  assert.deepEqual(await pair(page), ["Gemini 4 Carbon", "Claude Sonnet 5.5"]);
  await page.locator(".vt-chart-card").scrollIntoViewIfNeeded();
  await checkpoint(page, "11-phone-chart");
  await page.getByRole("tab", { name: "Antigravity" }).press("End");
  await assertViewport(page, page.getByRole("tab", { name: "Routing", selected: true }));

  await page.locator(".vt-choice-links").getByRole("link", { name: /^Which Codex model/ }).tap();
  const guide = page.locator(".vt-choice");
  await guide.getByRole("heading", { name: /Which Codex/ }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await guide.locator("tbody tr").count(), 4);
  assert.match(await guide.locator("tbody").innerText(), /203\/330.*\$1\.72.*48\/66/s);
  await checkpoint(page, "12-guide");
  await guide.getByRole("button", { name: "Copy", exact: true }).first().tap();
  assert.equal(await lastWrite(page), "codex -m gpt-6.2-sol");
  await guide.getByRole("link", { name: /Compare these models/ }).tap();
  await first(page).waitFor();
  assert.deepEqual(await pair(page), ["GPT-6.2 Sol", "GPT-6.3 Astra"]);
  assert.equal(new URL(page.url()).searchParams.get("harness"), "codex");
  await assertModelComparison(page);
  await checkpoint(page, "13-guide-pair");
  await page.context().close();
}

// Use synthetic responses for both sign-in and analytics. No interaction here
// may send an event to either production site.
async function referred() {
  const page = await open(390, 844);
  const events = [];
  await page.route("**/api/analytics/config", route => route.fulfill({ json: { enabled: true } }));
  await page.route("**/t/batch", route => {
    for (const event of route.request().postDataJSON()?.batch ?? []) {
      if (event.event === "aicharts_action") {
        assert.equal(route.request().headers().referer, undefined);
        events.push(event);
      }
    }
    return route.fulfill({ json: { ok: true } });
  });
  const expects = action => page.waitForRequest(request =>
    request.url() === origin + "/t/batch" && request.postDataJSON()?.batch.some(event => event.properties.action === action));
  const link = page.locator("[data-benchmark-link] a");
  const from = "&from=aicharts&placement=pair";
  const rates = origin + "/models?model=gpt-6-3-astra&vs=gemini-4-carbon&metric=warmTurn" + from;
  const calculator = origin + "/tools/agent-cost-calculator?model=gpt-6-2-sol" + from;
  await Promise.all([expects("rates_opened"), openInteractivePage(page, rates)]);
  await link.waitFor();
  assert.deepEqual(await pair(page), ["GPT-6.3 Astra", "Gemini 4 Carbon"]);
  assert.equal(await page.getByRole("radio", { name: "Warm turn" }).getAttribute("aria-checked"), "true");
  assert.equal(await link.getAttribute("href"),
    "https://aicharts.io/studies/2026-12-20/retry-or-switch?first=gpt-6-3-astra&other=gemini-4-carbon#compare-attempts");
  await assertModelComparison(page);
  await checkpoint(page, "14-from-aicharts");
  const command = page.locator(".vt-launch button").filter({ hasText: /^Copy$/ }).first();
  await page.evaluate(() => { window.denyWrite = true; });
  await command.click();
  const retry = page.locator(".vt-launch").getByRole("button", { name: "Retry copy", exact: true });
  await retry.waitFor();
  assert.equal(events.length, 1);
  await page.evaluate(() => { window.denyWrite = false; });
  await Promise.all([expects("command_copied"), retry.click()]);
  await Promise.all([expects("calculator_opened"), openInteractivePage(page, calculator)]);
  const picker = page.locator('button[data-select-for="calc-model"]');
  await picker.waitFor();
  assert.match(await picker.innerText(), /GPT-6\.2 Sol/);
  await Promise.all([expects("workload_edited"), page.locator("#calc-cache").fill("48")]);
  await page.locator("#calc-turns").fill("210");
  await checkpoint(page, "15-calculator");
  const invalid = calculator + "&model=unsupported";
  await openInteractivePage(page, invalid);
  await page.getByText(/no single supported model/).waitFor();
  assert.equal(await link.count(), 0);
  await openInteractivePage(page, rates + "&vs=unsupported");
  await page.getByText(/did not match two available/).waitFor();
  assert.equal(await link.count(), 0);
  for (const [key, value] of [["doNotTrack", "1"], ["globalPrivacyControl", true]]) {
    const context = await page.context().newPage();
    await context.route("**/api/analytics/config", r => r.fulfill({ json: { enabled: true } }));
    await context.route("**/t/batch", r => {
      events.push(...r.request().postDataJSON().batch);
      return r.fulfill({ json: {} });
    });
    await context.addInitScript(([key, value]) => Object.defineProperty(navigator, key, { value }), [key, value]);
    await openInteractivePage(context, calculator);
    await context.locator("#calc-cache").fill("48");
    await context.locator("[data-benchmark-link]").waitFor();
    await context.close();
  }
  assert.deepEqual(events.map(e => e.properties.action), ["rates_opened", "command_copied", "calculator_opened", "workload_edited"]);
  assert.equal(new Set(events.map(e => e.distinct_id)).size, 4);
  for (const [index, event] of events.entries()) {
    assert.match(event.distinct_id, /^anon_[a-f0-9]{24}$/);
    assert.deepEqual(event.properties, {
      app: "vaportown-web", $lib: "vaportown-web", site_id: "vaportown", $process_person_profile: false,
      action: event.properties.action, placement: "pair", snapshot: "2026-12-20", layout: "narrow",
      ...(index < 2 ? { model: "gpt-6-3-astra", other_model: "gemini-4-carbon" } : { model: "gpt-6-2-sol" }),
    });
  }
  await page.context().close();
}

try {
  await desktop();
  await touch();
  await referred();
  assert.deepEqual(errors, []);
  console.log("Coding model comparisons, launch commands, saved links and recovery passed.");
} finally {
  await owned.close();
}
