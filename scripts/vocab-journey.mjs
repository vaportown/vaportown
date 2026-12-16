// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { inspectPage, openBrowser } from "@vaportown/vlint";
import { assertNoOverflow } from "./navigation-assertions.mjs";

assert.ok(process.env.VAPOR_URL, "Set VAPOR_URL to the local build");
const origin = new URL(process.env.VAPOR_URL).origin;
const output = process.env.VLINT_WALK_DIR;
const browser = await openBrowser();
const errors = [];
console.log(JSON.stringify(browser.receipt));

async function visit(page, slug, selector = ".ve-example") {
  const path = "/vocab" + (slug ? "/" + slug : "");
  const response = await page.goto(origin + path, { waitUntil: "load" });
  assert.equal(response?.status(), 200, path);
  await page.locator(selector).first().waitFor();
  await assertNoOverflow(page, path);
  return page.locator(".ve-example").first();
}

async function checkpoint(page, filename) {
  await assertNoOverflow(page, filename);
  if (!output) return;
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: join(output, filename), animations: "disabled" });
}

async function search(page) {
  await visit(page, "", ".vv-search");
  const list = page.locator(".vv-entry-list");
  const cards = list.locator("a");
  const previews = await cards.evaluateAll((links) => links
    .filter((link) => !link.pathname.startsWith("/vocab/compare/"))
    .map((link) => link.querySelector("svg")?.innerHTML.replaceAll(/vv-err-hatch-[\w-]+/g, "hatch")));
  assert.ok(previews.length >= 120 && previews.every(Boolean));
  assert.equal(new Set(previews).size, previews.length, "Two terms repeat the same illustration");
  await checkpoint(page, "00-visual-index.png");
  const samples = page.locator(".vv-samples summary");
  await samples.click();
  const dates = page.getByRole("tab", { name: "Dates" });
  await dates.press("ArrowRight");
  assert.ok(await focused(page.getByRole("tab", { name: "File name", selected: true })));
  assert.equal(await page.getByRole("tabpanel").getByRole("link").getAttribute("href"), "/vocab/flex-truncation");
  await samples.click();

  const field = page.getByRole("searchbox", { name: "Search the glossary" });
  await field.fill("no-such-example");
  await page.getByText(/No matches\. Try/).waitFor();
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  assert.ok(await focused(field));
  await field.pressSequentially("combobox");
  const exact = list.getByRole("link", { name: "Combobox", exact: true });
  await exact.waitFor();
  assert.equal(await cards.first().getAttribute("href"), "/vocab/combobox");
  await field.press("Enter");
  await page.locator(".ve-example[data-example=combobox]").waitFor();
  assert.equal(await page.title(), "Combobox · UI design · Vapor");
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://vapor.town/vocab/combobox");
  assert.ok(await focused(page.getByRole("heading", { name: "Combobox", exact: true })));
  await page.keyboard.press("Tab");
  assert.ok(await focused(page.getByRole("link", { name: "Try the example" })));
  const width = page.getByRole("radiogroup", { name: "Maximum example width" });
  await width.getByRole("radio", { name: "Full" }).press("End");
  const stage = page.locator(".vv-stage");
  assert.equal(await stage.evaluate((node) => node.offsetWidth), 360);
  await page.getByRole("button", { name: "Reset example" }).click();
  assert.equal(await stage.evaluate((node) => node.offsetWidth), 360);
  await page.goBack();
  await exact.waitFor();
  assert.equal(await field.inputValue(), "combobox");
  assert.ok(await focused(exact));
  await exact.press("Escape");
  assert.ok(await focused(field));

  await page.getByRole("button", { name: /^Comparisons/ }).click();
  await page.getByRole("radio", { name: "Visual" }).press("ArrowRight");
  await list.locator(".vv-definition").waitFor();
  await page.reload();
  await list.locator(".vv-definition").waitFor();
  assert.equal(await cards.count(), 1);
  assert.equal(await field.inputValue(), "combobox");
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://vapor.town/vocab");
  await checkpoint(page, "01-search.png");
  await list.getByRole("link", { name: /dropdown menu vs. combobox/i }).click();
  await page.locator(".vv-table").waitFor();
  assert.match(await page.title(), /^Dropdown menu vs. combobox/);
  await page.getByRole("link", { name: "Try both examples" }).click();
  const examples = page.locator(".ve-example");
  assert.equal(await examples.count(), 2);
  const directions = await page.locator("#try-both-examples + p").innerText();
  assert.match(directions, /Invoice 42/);
  assert.match(directions, /Airport/);
  const invoice = examples.first();
  await invoice.getByRole("button", { name: "Actions for Invoice 42" }).click();
  await invoice.getByRole("menuitem", { name: "Duplicate" }).click();
  assert.match(await invoice.locator("output").innerText(), /Duplicate.*Invoice 42/);
  const airport = examples.last().getByRole("combobox", { name: "Airport" });
  await airport.fill("Port");
  await airport.press("ArrowDown");
  await airport.press("ArrowDown");
  await airport.press("Enter");
  assert.equal(await airport.inputValue(), "Portland");
  await page.getByRole("button", { name: "Reset Dropdown menu example" }).click();
  assert.doesNotMatch(await invoice.locator("output").innerText(), /Duplicate/);
  assert.equal(await airport.inputValue(), "Portland");
  await page.getByRole("button", { name: "Reset Combobox example" }).click();
  assert.equal(await airport.inputValue(), "Porto");
  await assertNoOverflow(page, "comparison");
}

async function controls(page) {
  const airport = await visit(page, "combobox");
  const input = airport.getByRole("combobox");
  for (const [key, code] of [["Escape", "OPO"], ["Enter", "PDX"]]) {
    await input.fill("Port");
    await input.press("ArrowDown");
    await input.press("ArrowDown");
    await airport.getByRole("option", { name: /Portland/, selected: true }).waitFor();
    if (key === "Escape") await checkpoint(page, "02-airport.png");
    await input.press(key);
    await airport.getByRole("button", { name: "Submit" }).click();
    assert.match(await airport.locator("output").innerText(), new RegExp(code));
  }
  await input.fill("zero results");
  await input.press("ArrowDown");
  assert.equal(await input.getAttribute("aria-activedescendant"), null);
  assert.equal(await airport.getByRole("option").count(), 0);

  const dates = await visit(page, "popover");
  const trigger = dates.getByRole("button", { name: "Dates" });
  await trigger.focus();
  await trigger.press("Enter");
  await dates.getByLabel("End").fill("2026-05-05");
  await page.keyboard.press("Escape");
  await page.locator("[popover]").waitFor({ state: "hidden" });
  await trigger.click();
  assert.equal(await dates.getByLabel("End").inputValue(), "2026-05-09");
  await dates.getByLabel("End").fill("2026-05-05");
  await dates.getByText("Apply", { exact: true }).click();
  assert.doesNotMatch(await dates.innerText(), /May 09/);
  await trigger.click();
  await dates.getByLabel("Start").fill("2026-05-02");
  await dates.getByLabel("End").fill("2026-05-04");
  await dates.getByText("Apply", { exact: true }).click();
  await dates.getByText("No invoices in this range.").waitFor();

  const hint = await visit(page, "tooltip");
  const button = hint.getByRole("button", { name: "Save" });
  await button.hover();
  const tip = hint.getByRole("tooltip");
  await tip.hover();
  assert.ok(await tip.isVisible());
  await page.keyboard.press("Escape");
  await tip.waitFor({ state: "hidden" });
  await button.focus();
  await tip.waitFor();
  await page.keyboard.press("Escape");
  await tip.waitFor({ state: "hidden" });
  assert.ok(await focused(button));

  const dialog = await visit(page, "modal-dialog");
  const discard = dialog.getByText("Discard draft", { exact: true });
  await discard.click();
  assert.equal(await page.locator(":focus").innerText(), "Keep editing");
  await page.keyboard.press("Escape");
  await page.locator("dialog").waitFor({ state: "hidden" });
  assert.match(await dialog.locator("textarea").inputValue(), /train/);
  await discard.click();
  await dialog.getByText("Discard", { exact: true }).click();
  assert.equal(await dialog.locator("textarea").inputValue(), "");

  const table = await visit(page, "data-table");
  await table.getByRole("button", { name: /Failed tests/ }).click();
  assert.deepEqual(await table.locator("tbody td:first-of-type").allTextContents(), ["2", "12"]);
  assert.equal(await table.locator("[aria-sort]").getAttribute("aria-sort"), "ascending");

  const palette = await visit(page, "command-palette");
  await palette.getByText("Commands", { exact: true }).click();
  const filter = palette.getByRole("combobox");
  await filter.fill("file");
  await filter.press("ArrowUp");
  await filter.fill("unavailable");
  await filter.press("Enter");
  assert.ok(await palette.getByText("No matching commands").isVisible());
  await filter.fill("ren");
  await filter.press("Enter");
  await palette.getByLabel("Rename station.txt").waitFor();
  await page.keyboard.press("Escape");
  await palette.locator("dialog").waitFor({ state: "hidden" });
  const commands = palette.getByRole("button", { name: "Commands" });
  assert.ok(await focused(commands));
  await page.keyboard.press("Enter");
  await filter.waitFor();
  assert.ok(await focused(filter), "Reopening after Rename must focus command search");
  await page.keyboard.type("details");
  assert.equal(await filter.inputValue(), "details");
  await page.keyboard.press("Enter");
  assert.match(await palette.locator("output").innerText(), /station\.txt.*2 KB/);
}

const focused = (locator) => locator.evaluate((el) => document.activeElement === el);

async function keyboardEdges(page) {
  const example = await visit(page, "combobox");
  const city = example.getByRole("combobox");
  const option = example.getByRole("option", { name: /Portland/ });
  await city.fill("Port");
  const id = await option.getAttribute("id");
  assert.ok(id);
  await city.fill("Portland");
  await city.press("ArrowDown");
  assert.equal(await option.getAttribute("id"), id, "Filtering changed the option ID");
  assert.equal(await city.getAttribute("aria-activedescendant"), id);

  const calendar = await visit(page, "segmented-control");
  const day = calendar.getByLabel("Selected date");
  const range = calendar.locator("output");
  await day.fill("9999-12-31");
  assert.match(await range.innerText(), /week.*9999/i);
  await calendar.getByRole("radio", { name: "Month" }).check();
  assert.equal(await range.innerText(), "9999-12-01 to 9999-12-31");
  // The native picker can accept five digits, beyond the example’s four-digit format.
  await day.evaluate((field) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(field, "10000-03-12");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  assert.match(await range.innerText(), /year.*9999/i);
  await day.fill("2028-02-03");
  assert.equal(await range.innerText(), "2028-02-01 to 2028-02-29");

  const tabs = await visit(page, "tabs");
  const files = tabs.getByRole("tab", { name: "Files" });
  const activity = tabs.getByRole("tab", { name: "Activity" });
  await files.focus();
  await page.keyboard.press("ArrowRight");
  assert.ok(await focused(activity));
  assert.equal(await files.getAttribute("aria-selected"), "true");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowLeft");
  assert.ok(await focused(files));
  await page.keyboard.press("Tab");
  assert.ok(await focused(tabs.getByRole("tabpanel", { name: "Activity" })));
  await page.keyboard.press("Shift+Tab");
  assert.ok(await focused(activity));

  const context = await visit(page, "context-menu");
  const actions = context.getByRole("button", { name: "Actions for menu.ts" });
  await actions.press("ArrowDown");
  const rename = context.getByRole("menuitem", { name: "Rename" });
  await rename.press("Enter");
  const field = context.getByLabel("Rename menu.ts");
  await field.waitFor();
  await field.press("Shift+Tab");
  assert.ok(await focused(actions));
  await page.keyboard.press("ArrowDown");
  await rename.waitFor();
  assert.equal(await field.count(), 0);
  assert.ok(await focused(rename));
  await page.keyboard.press("Escape");
  assert.ok(await focused(actions));
}

async function changes(page) {
  const files = await visit(page, "focus-trap");
  const edit = files.getByText("Edit", { exact: true });
  const name = files.getByLabel("Name", { exact: true });
  await edit.click();
  await name.fill("other.ts");
  await page.keyboard.press("Escape");
  await files.locator("dialog").waitFor({ state: "hidden" });
  assert.ok(await focused(edit));
  await edit.click();
  assert.equal(await name.inputValue(), "menu.ts");
  await files.getByText("Remove sample row").click();
  await files.getByText("Restore example").waitFor();
  await page.waitForFunction(() => document.activeElement?.textContent === "Files");

  const sorted = await visit(page, "keyboard-navigation");
  for (const variant of [false, true]) {
    if (variant) await page.getByRole("radio", { name: "Variation" }).click();
    await sorted.getByRole("button", { name: "Actions for day.csv" }).click();
    await sorted.getByText("Rename", { exact: true }).click();
    const next = sorted.getByLabel("New filename");
    await next.fill("night.csv");
    await next.press("Enter");
    await sorted.getByRole("alert").waitFor();
    await next.fill("year.csv");
    await next.press("Enter");
    const target = variant ? "night.csv" : "year.csv";
    assert.ok(await focused(sorted.getByRole("button", { name: "Actions for " + target })));
  }
  const invoices = await visit(page, "dropdown-menu");
  await invoices.getByRole("button", { name: "Actions for Invoice 42" }).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  assert.match(await invoices.locator("output").innerText(), /Download PDF · Invoice 42/);
  assert.ok(await focused(invoices.getByRole("button", { name: "Actions for Invoice 42" })));

  const retention = await visit(page, "progressive-disclosure");
  const disclosure = retention.locator("summary");
  const input = retention.getByLabel("Days to keep");
  const save = retention.getByText("Save example");
  await disclosure.click();
  await input.fill("7");
  await save.click();
  assert.match(await retention.locator("output").innerText(), /Delete 2026-05-08/);
  await disclosure.click();
  await input.fill("0");
  await disclosure.click();
  await save.click();
  await retention.getByRole("alert").waitFor();
  assert.ok(await focused(input));
  assert.match(await retention.locator("output").innerText(), /Keep 7 days/);

  const city = await visit(page, "escape-to-dismiss");
  await city.getByText("Edit city", { exact: true }).click();
  await city.getByText("Show suggestions", { exact: true }).click();
  await page.keyboard.press("Escape");
  await city.getByText("Show suggestions", { exact: true }).waitFor();
  assert.ok(await focused(city.getByLabel("City", { exact: true })));
  await page.keyboard.press("Escape");
  await city.locator("dialog").waitFor({ state: "hidden" });

  const workspace = await visit(page, "destructive-action-guard");
  await workspace.getByText("Delete workspace", { exact: true }).first().click();
  const confirmation = workspace.getByRole("dialog");
  await confirmation.getByText("Simulate a project change").click();
  const submit = confirmation.getByText("Delete workspace", { exact: true });
  assert.ok(await submit.isDisabled());
  await confirmation.getByText("Review updated count").click();
  assert.ok(await submit.isEnabled());
  assert.match(await confirmation.innerText(), /3 projects/);
  await page.keyboard.press("Escape");

  const star = await visit(page, "optimistic-ui");
  const toggle = star.getByRole("button", { name: /Star/ });
  await toggle.click();
  await toggle.click();
  await star.getByText("Accept 2").click();
  await star.getByText("Accept 1").click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  await toggle.click();
  await star.getByText("Reject 3").click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "false");
  await star.getByText("Retry").click();
  await star.getByText("Accept 4").click();
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  assert.equal(await star.locator("output").innerText(), "Last saved · Starred");
  await checkpoint(page, "03-star.png");
}

async function delayedReplies(page) {
  // Advance both requests against the same clock so CPU speed cannot change the order.
  await page.clock.install({ time: new Date("2026-05-01T12:00:00Z") });
  const results = await visit(page, "aria-live-region");
  await page.clock.pauseAt(new Date("2026-05-01T12:10:00Z"));
  for (const variant of [false, true]) {
    if (variant) await page.getByRole("radio", { name: "Variation" }).click();
    const field = results.getByRole("searchbox");
    await field.fill("A");
    await field.fill("At");
    const status = results.getByRole("status");
    await page.clock.runFor(140);
    assert.equal(await status.textContent(), "1 project for “At”");
    await page.clock.runFor(820);
    assert.equal(await status.textContent(), variant ? "3 projects for “A”" : "1 project for “At”");
    assert.equal(await field.inputValue(), "At");
  }
  await page.clock.resume();
}

async function exampleFindings(page, kind) {
  const result = await page.evaluate(inspectPage, {
    scope: ".ve-example", tapTarget: 24, touch: false, scroll: false, scripts: false,
  });
  return result.findings.filter((finding) => finding.kind === kind).map((finding) => finding.message);
}

async function fares(page) {
  const stage = await visit(page, "accordion");
  const saver = stage.getByRole("button", { name: /Saver/ });
  const flex = stage.getByRole("button", { name: /Flex/ });
  const cost = stage.getByText("Your first bag costs $20.");
  for (const variation of [false, true]) {
    if (variation) await page.getByRole("radio", { name: "Variation" }).click();
    await saver.press("Enter");
    assert.ok(await cost.isVisible());
    await flex.press("Enter");
    assert.equal(await saver.getAttribute("aria-expanded"), "true");
    assert.equal(await flex.getAttribute("aria-expanded"), "true");
    assert.ok(await stage.getByText("One bag included.").isVisible());
    assert.equal(await cost.isVisible(), !variation);
    const findings = await exampleFindings(page, "panel");
    if (variation) {
      assert.equal(findings.length, 1);
      assert.match(findings[0], /Saver.*expanded.*hidden/);
      await checkpoint(page, "02-fares.png");
    } else {
      assert.deepEqual(findings, []);
    }
    await saver.press("Enter");
    await page.keyboard.press("Tab");
    assert.ok(await focused(flex));
    assert.deepEqual(await exampleFindings(page, "panel"), []);
  }
}

async function images(page) {
  const stage = await visit(page, "defects/stretched-image");
  const diagram = stage.locator("img");
  await diagram.evaluate((img) => img.decode());
  assert.deepEqual(await diagram.evaluate((img) => [img.naturalWidth, img.naturalHeight]), [400, 200]);
  const inspect = () => exampleFindings(page, "image");
  for (const [fit, count] of [["contain", 0], ["cover", 0], ["fill", 1]]) {
    await stage.getByRole("button", { name: fit, exact: true }).click();
    const found = await inspect();
    assert.equal(found.length, count, fit);
    if (count) assert.match(found[0], /is stretched/);
  }
  await page.getByRole("radio", { name: "Broken" }).click();
  await diagram.evaluate((img) => img.decode());
  await stage.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  assert.equal((await inspect()).length, 1);
  await checkpoint(page, "06-stretch.png");

  // A border and padding exercise the difference between content and outer sizes.
  const square = await diagram.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 100;
    return canvas.toDataURL();
  });
  const svg = "/brand/vapor-mark-tile.svg";
  for (const [width, height, count, fit = "fill", src = square] of [
    [91, 100, 1], [92, 100, 0], [108, 100, 0], [109, 100, 1],
    [24, 100, 0], [25, 100, 1], [100, 24, 0], [100, 25, 1],
    [109, 100, 0, "cover"], [109, 100, 0, "contain"], [109, 100, 0, "fill", svg],
  ]) {
    await diagram.evaluate(async (img, { width, height, fit, src }) => {
      Object.assign(img.style, {
        boxSizing: "content-box", border: "2px solid", padding: "3px", objectFit: fit,
        width: width + "px", height: height + "px",
      });
      img.src = src;
      await img.decode();
    }, { width, height, fit, src });
    const found = await inspect();
    assert.equal(found.length, count, width + " × " + height + " " + fit);
    if (count) assert.match(found[0], /is stretched/);
  }
  await diagram.evaluate(async (img) => {
    img.style.width = "12px";
    img.src = "data:image/png;base64,eA==";
    await img.decode().catch(() => {});
  });
  const failed = await inspect();
  assert.equal(failed.length, 1);
  assert.match(failed[0], /did not load/);
}

async function scrollCode(page) {
  const article = await visit(page, "holy-grail-layout");
  const layout = article.locator(".ve-article-frame");
  for (const state of ["Example", "Variation"]) {
    await page.getByRole("radio", { name: state, exact: true }).click();
    await article.getByLabel("Add a long line of code").check();
    await layout.locator('[data-highlight-state="ready"]').waitFor();
    const [frameScroll, codeScroll, navShift] = await layout.evaluate((frame) => {
      const listing = frame.querySelector("pre");
      const chapters = frame.querySelector("details");
      const left = chapters.getBoundingClientRect().left;
      listing.scrollLeft = frame.scrollLeft = 100;
      return [frame.scrollLeft, listing.scrollLeft, left - chapters.getBoundingClientRect().left];
    });
    assert.deepEqual([frameScroll, codeScroll, navShift],
      state === "Example" ? [0, 100, 0] : [100, 0, 100], state);
    await assertNoOverflow(page, "Long line in " + state);
  }
}

async function measurements(page) {
  await scrollCode(page);
  const fluid = await visit(page, "fluid-spacing");
  for (const [width, gap] of [[320, 12], [800, 24], [1200, 32]]) {
    await fluid.getByRole("button", { name: width + "px" }).click();
    const distance = await fluid.locator(".ve-box").evaluateAll(([a, b]) =>
      b.getBoundingClientRect().left - a.getBoundingClientRect().right);
    assert.equal(distance, gap, `gap for ${width}`);
  }
  const card = await visit(page, "container-queries");
  const sidebar = card.locator(".ve-query").last();
  const display = () => sidebar.locator(".ve-box").evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
  assert.equal(await display(), 1);
  await card.getByRole("slider").press("End");
  assert.equal(await display(), 2);
  const sticky = await visit(page, "sticky-positioning");
  await sticky.locator(".ve-scroll").evaluate((el) => { el.scrollTop = 112; });
  const offset = await sticky.locator(".ve-scroll").evaluate((el) =>
    el.querySelector("strong").getBoundingClientRect().top - el.getBoundingClientRect().top);
  assert.ok(Math.abs(offset) <= 2, "Month heading left its scrollport");

  const contrast = await visit(page, "wcag-contrast-ratio");
  const labels = await contrast.locator("strong").allTextContents();
  assert.match(labels[0], /Meets/);
  assert.match(labels[1], /4\.499.*Below/);
  await contrast.getByRole("button").click();
  assert.deepEqual(await contrast.locator("strong").allTextContents(), labels);
  await contrast.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await checkpoint(page, "04-contrast.png");

  const glass = await visit(page, "glassmorphism");
  const style = (prop) => glass.locator(".ve-glass").evaluate((el, key) => getComputedStyle(el)[key], prop);
  const before = await style("backgroundColor");
  assert.match(await style("backdropFilter"), /blur/);
  await glass.getByLabel("Blur").uncheck();
  assert.equal(await style("backdropFilter"), "none");
  assert.equal(await style("backgroundColor"), before);
  await glass.getByLabel("Solid fill").check();
  assert.notEqual(await style("backgroundColor"), before);
}

async function motion(page) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const easing = await visit(page, "easing-functions");
  await easing.getByText("Pause at 150ms", { exact: true }).click();
  assert.match(await easing.innerText(), /linear · 60px/);
  assert.match(await easing.innerText(), /ease-out · 82px/);
  const flip = await visit(page, "flip-animation");
  const first = flip.getByRole("button", { name: "A", exact: true });
  const x = async () => (await first.boundingBox()).x;
  const start = await x();
  await flip.getByText("Reverse and pause").click();
  assert.equal(await x(), start);
  await flip.getByText("Cancel animation").click();
  assert.equal(await x(), start + 120);
  await checkpoint(page, "05-flip.png");
  const panel = await visit(page, "interruptible-animation");
  const trigger = panel.getByRole("button");
  for (const action of ["Open details", "Close details", "Open details"]) {
    assert.equal(await trigger.innerText(), action);
    await trigger.click();
  }
  await panel.evaluate((e) => Promise.allSettled(e.getAnimations({ subtree: true }).map((a) => a.finished)));
  assert.equal(await trigger.getAttribute("aria-expanded"), "true");
  await trigger.press("Tab");
  await page.keyboard.press("Tab");
  assert.ok(await panel.getByLabel("Include all stations").evaluate((el) => el === document.activeElement));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const album = await visit(page, "view-transitions-api");
  await album.getByText("South", { exact: true }).click();
  assert.equal(await page.locator(":focus").innerText(), "Album · South");
  assert.match(await album.innerText(), /Direct update/);
  await album.getByText("Reverse list").click();
  await album.getByText("Back", { exact: true }).click();
  assert.equal(await page.locator(":focus").innerText(), "South");
}

async function openPage(options) {
  const context = await browser.browser.newContext({ ...options, reducedMotion: "reduce" });
  await context.route("**/*", (route) => {
    const req = route.request();
    if (req.method() !== "GET" || req.url().startsWith(origin + "/api/")) return route.fulfill({ status: 204 });
    return req.url().startsWith(origin + "/") ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { async writeText(text) {
      if (window.denyWrite) throw new Error("Clipboard unavailable");
      window.lastWrite = text;
    } } });
  });
  return page;
}

async function phone() {
  const page = await openPage({ viewport: { width: 320, height: 780 }, hasTouch: true, isMobile: true, colorScheme: "dark" });
  await visit(page, "", ".vv-search");
  const field = page.getByRole("searchbox", { name: "Search the glossary" });
  const first = page.locator(".vv-result").first();
  assert.ok(await first.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight));
  await page.getByRole("button", { name: "Sections" }).tap();
  await page.getByRole("button", { name: /^Defects/ }).press("Escape");
  assert.ok(await focused(page.getByRole("button", { name: "Sections" })));
  await page.getByRole("button", { name: "Sections" }).tap();
  await page.getByRole("button", { name: /^Comparisons/ }).tap();
  await field.fill("text cut off");
  const showMatches = page.getByRole("button", { name: /in all sections/ });
  await showMatches.waitFor();
  await checkpoint(page, "08-no-matches.png");
  await showMatches.tap();
  assert.ok(await focused(field));
  assert.equal(await field.inputValue(), "text cut off");
  assert.equal(await first.getAttribute("href"), "/vocab/defects/text-clipping");
  await first.tap();
  const stage = page.locator(".vv-stage");
  assert.equal(await stage.getAttribute("data-surface"), "dark");
  await page.getByRole("radio", { name: "Paper" }).tap();
  assert.equal(await stage.getAttribute("data-surface"), "paper");
  await page.getByRole("radio", { name: "Broken" }).tap();
  await page.getByRole("button", { name: /^Parts/ }).tap();
  assert.ok(await page.locator(".vv-anatomy-strip").isVisible());
  await page.getByRole("radio", { name: "Fixed" }).tap();
  await page.getByRole("link", { name: "Request and test" }).tap();
  const request = page.locator(".vv-prompt-box-precise .vv-prompt-quote");
  await page.getByRole("button", { name: "Copy request" }).tap();
  assert.equal(await page.evaluate(() => window.lastWrite), (await request.innerText()).slice(1, -1));

  await page.getByRole("link", { name: "Coding agent skill" }).tap();
  await page.locator(".vv-skill-preview").waitFor();
  const skill = await readFile(new URL("../apps/web/dist/client/vocab/skill.md", import.meta.url), "utf8");
  // The worker points site links at the preview origin. A copied skill must keep working off-site.
  const served = await page.evaluate(() => fetch("/vocab/skill.md").then((r) => r.text()));
  assert.equal(served, skill.replaceAll("https://vapor.town/", origin + "/"));
  await page.evaluate(() => { window.denyWrite = true; });
  const copy = page.getByRole("button", { name: "Copy skill", exact: true });
  await copy.tap();
  const manual = page.locator(".vv-copy-recovery textarea");
  await manual.waitFor();
  assert.ok(await focused(manual));
  assert.equal(await manual.evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)), skill);
  await checkpoint(page, "09-copy-recovery.png");
  await page.evaluate(() => { window.denyWrite = false; });
  await copy.tap();
  await manual.waitFor({ state: "hidden" });
  assert.equal(await page.evaluate(() => window.lastWrite), skill);
  await page.context().close();
}

async function run() {
  const page = await openPage({ viewport: { width: 1280, height: 900 } });
  await search(page);
  await controls(page);
  await fares(page);
  await keyboardEdges(page);
  await changes(page);
  await measurements(page);
  await motion(page);
  await images(page);
  await delayedReplies(page);
  await page.setViewportSize({ width: 667, height: 320 });
  const dates = await visit(page, "popover");
  const opener = dates.getByRole("button", { name: "Dates" });
  await opener.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await opener.press("Enter");
  const apply = dates.getByRole("button", { name: "Apply" });
  await apply.waitFor();
  assert.ok(await apply.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight;
  }), "Apply is off screen when the date picker opens");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 780 });
  await scrollCode(page);
  const compact = await visit(page, "compare/affordance-vs-signifier");
  assert.match(await page.locator("#try-both-examples + p").innerText(), /Show diff/);
  await compact.getByRole("button", { name: "Show diff" }).click();
  await compact.getByRole("button", { name: "Show files" }).click();
  assert.ok(await compact.getByRole("button", { name: "app.ts" }).isVisible());
  await visit(page, "compare/popover-vs-tooltip", ".vv-table");
  await page.locator(".vv-table").evaluate((el) => {
    const nav = document.querySelector("header")?.getBoundingClientRect().bottom ?? 120;
    window.scrollBy({ top: el.getBoundingClientRect().top - Math.max(140, nav + 16), behavior: "instant" });
  });
  await checkpoint(page, "07-narrow.png");
  await page.context().close();
  await phone();
  assert.deepEqual(errors, []);
}

try {
  await run();
  console.log("UI glossary journey passed");
} finally {
  await browser.close();
}
