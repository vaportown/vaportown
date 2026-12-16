// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";

const origin = new URL(process.env.VAPOR_URL).origin;
const output = process.env.VLINT_WALK_DIR;
async function capture(page, name, locator = page) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  if (locator !== page) {
    await locator.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  }
  await locator.screenshot({ path: join(output, name + ".png") });
}

async function verifyCopy(page, section) {
  const text = (await section.locator("code").innerText()).trimEnd();
  const copy = section.getByRole("button", { name: "Copy", exact: true });
  await copy.click();
  assert.equal(await page.evaluate(() => window.copiedCommand), text);
  await page.evaluate(() => { window.denyWrite = true; });
  await section.getByRole("button").click();
  await section.getByRole("button", { name: "Retry copy" }).waitFor();
  assert.equal(await page.evaluate(() => getSelection().toString().trimEnd()), text);
  await page.evaluate(() => { window.denyWrite = false; });
}

async function practice(page, name) {
  const trial = page.locator(".wf-trial");
  const score = trial.getByRole("button", { name: "Check result" });
  const time = trial.getByRole("spinbutton");
  await time.fill("-1");
  await score.click();
  assert.equal(await time.evaluate(input => input.validity.rangeUnderflow), true);
  assert.equal(await trial.getByRole("listitem").count(), 0);
  await time.fill("205");
  await score.click();
  await score.click();
  const note = trial.getByRole("status");
  assert.match(await note.innerText(), /Tests failed. Best 205 ms/);
  await capture(page, name + "-improve", page.locator("#improve"));
  await score.click();
  assert.match(await note.innerText(), /No improvement/);
  await score.click();
  assert.match(await note.innerText(), /Target reached/);
  assert.equal(await score.count(), 0);
  const reset = trial.getByRole("button", { name: "Reset", exact: true });
  assert.ok(await reset.evaluate(el => el === document.activeElement));
  await reset.click();
  for (let i = 0; i < 4; i++) {
    await time.fill("300");
    await score.click();
  }
  assert.match(await note.innerText(), /Best 240 ms. Attempt limit reached/);
  await reset.click();
  assert.equal(await time.inputValue(), "205");
  assert.ok(await time.evaluate(el => el === document.activeElement));
  const brief = page.locator(".wf-brief");
  await brief.locator("summary").click();
  await brief.getByRole("button", { name: "Copy brief" }).click();
  const text = await brief.locator("code").textContent();
  assert.match(text, /Stop at 150 ms or after 4 attempts/);
  assert.equal(await page.evaluate(() => window.copiedCommand), text);
  await brief.locator("summary").click();
}

// The trigger stays operable while loading. Each option is an ordinary GET
// link, including on a page served with scripting turned off.
async function filterWorkflows(page, name, scripted) {
  const purpose = page.locator('[data-filter="purpose"]');
  const setup = page.locator('[data-filter="host"]');
  const trigger = purpose.locator("summary");
  const entries = page.locator(".wf-entry:visible");
  assert.equal(await page.locator(".wf-catalog select").count(), 0);
  await trigger.click();
  await capture(page, name + "-filters");
  if (scripted) {
    await page.locator(".wf-attempt").waitFor();
    await trigger.press("ArrowDown");
    await page.keyboard.press("End");
    assert.ok(await purpose.locator("a:last-child").evaluate(el => el === document.activeElement));
    await page.keyboard.press("ArrowDown");
    assert.ok(await purpose.locator("a:first-child").evaluate(el => el === document.activeElement));
    await page.keyboard.press("Escape");
    assert.ok(await trigger.evaluate(el => el === document.activeElement));
    assert.equal(await purpose.locator(".wf-options").isVisible(), false);
    await trigger.click();
    await setup.locator("summary").click();
    assert.equal(await purpose.locator(".wf-options").isVisible(), false);
    await page.locator("h1").click();
    assert.equal(await setup.locator(".wf-options").isVisible(), false);
    await page.locator(".wf-trial button[type=submit]").click();
    await trigger.press("ArrowDown");
    await page.keyboard.press("c");
    await page.keyboard.press("Enter");
  } else {
    await purpose.getByRole("link", { name: /^Code review/ }).click();
  }
  await page.waitForURL(url => url.searchParams.get("purpose") === "Code review");
  await page.locator('[data-workflow="check-a-guide"]').waitFor({ state: "hidden" });
  assert.equal(await entries.count(), 1);
  assert.equal(await entries.getAttribute("href"), "/workflows/review-a-change");
  if (scripted) {
    assert.ok(await trigger.evaluate(el => el === document.activeElement));
    assert.equal(await page.locator(".wf-trial li").count(), 1);
  }
  await setup.locator("summary").click();
  await setup.getByRole("link", { name: /^Rust/ }).click();
  const paired = url => url.searchParams.get("host") === "Program engine" && url.searchParams.get("purpose") === "Code review";
  await page.waitForURL(paired);
  await setup.locator("summary[aria-label]").waitFor();
  if (scripted) {
    await page.goBack();
    await page.waitForURL(url => !url.searchParams.has("host"));
    await setup.locator("summary:not([aria-label])").waitFor();
    await page.goForward();
    await page.waitForURL(paired);
    await setup.locator("summary[aria-label]").waitFor();
  }
  await page.reload();
  if (scripted) await page.locator(".wf-attempt").waitFor();
  assert.equal(await entries.count(), 1);
  await page.getByRole("link", {name: "Clear filters"}).click();
  await page.waitForURL(url => !url.search);
  await page.locator('[data-workflow="check-a-guide"]').waitFor();
  assert.equal(await entries.count(), 4);
}

async function stepLink(page) {
  const current = page.locator(".workflow-steps li[aria-current]");
  const url = await current.locator(".wf-step-name").evaluate(link => link.href);
  await current.getByRole("button", { name: "Copy step link" }).click();
  assert.equal(await page.evaluate(() => window.copiedCommand), url);
  assert.equal(new URL(url).hash, "#step-check");
  assert.match(new URL(url).searchParams.get("rev"), /^[a-f0-9]{64}$/);
  await page.evaluate(() => { window.denyWrite = true; });
  await current.locator(".wf-share").click();
  const input = current.getByRole("textbox");
  await input.waitFor();
  assert.equal(await input.inputValue(), url);
  assert.ok(await input.evaluate(el => document.activeElement === el && el.selectionEnd === el.value.length));
  await page.evaluate(() => { window.denyWrite = false; });
  await current.locator(".wf-share").click();
  await input.waitFor({state: "detached"});
}

async function checkHighlighting(page, count) {
  const code = page.locator(".wf-code [data-highlight-state=ready] pre code");
  await code.nth(count - 1).waitFor({ state: "attached" });
  assert.equal(await code.count(), count);
  const colors = await code.evaluateAll(blocks => blocks.map(block =>
    new Set([...block.querySelectorAll("span[style]")].map(token => getComputedStyle(token).color)).size));
  assert.ok(colors.every(n => n > 1), "Each example needs distinct syntax colors");
}

// Reproduce client navigation with the shell grammar still in flight. A late
// grammar must not clear the selection left by clipboard recovery.
async function delayedCopy(page) {
  const pattern = /\/assets\/bash-[^/]+\.js$/;
  const ready = Promise.withResolvers();
  const timer = setTimeout(ready.resolve, 12000);
  await page.route(pattern, async route => {
    await ready.promise;
    await route.continue();
  });
  try {
    await page.goto(origin + "/workflows");
    await page.locator(".wf-attempt").waitFor();
    await page.keyboard.press(await page.evaluate(() => /Mac|iPhone|iPad|iPod/i.test(navigator.platform)) ? "Meta+k" : "Control+k");
    await page.getByRole("combobox", { name: "Search commands" }).fill("Check a guide after each release");
    await page.getByRole("option", { name: /Check a guide after each release/i }).first().click();
    const block = page.locator(".wf-instructions .wf-code").nth(1);
    await block.locator("[data-highlight-state=loading]").waitFor();
    const source = await block.locator("pre code").textContent();
    await page.evaluate(() => { window.denyWrite = true; });
    await block.getByRole("button", {name: "Copy"}).click();
    await block.getByRole("button", {name: "Retry copy"}).waitFor();
    ready.resolve();
    await page.locator(".wf-instructions [data-highlight-state=ready]").nth(2).waitFor();
    assert.equal(await page.evaluate(() => getSelection().toString()), source);
    await page.evaluate(() => { getSelection().removeAllRanges(); window.denyWrite = false; });
    await block.locator("[data-highlight-state=ready]").waitFor();
    await block.getByRole("button").click();
    assert.equal(await page.evaluate(() => window.copiedCommand), source);
  } finally {
    clearTimeout(timer);
    ready.resolve();
    await page.unroute(pattern);
  }
}

// The result link lives in a React portal. A document navigation here would
// load the correct step but silently discard the reader's choices.
async function inspectResult(page, id) {
  const trial = page.locator(".wf-exercise");
  const report = await trial.getByRole("status").innerText();
  await trial.getByRole("link", { name: /Inspect result/ }).click();
  await page.waitForURL(url => url.hash === "#step-" + id && url.searchParams.has("rev"));
  await page.locator("#step-" + id + "[aria-current]").waitFor();
  assert.equal(await trial.getByRole("status").innerText(), report);
  assert.equal(await page.locator(".wf-node[aria-current]").getAttribute("data-node"), id);
}

async function engineExamples(page, name) {
  await page.goto(origin + "/workflows/review-a-change");
  const trial = page.locator(".wf-exercise");
  await trial.waitFor();
  const focused = () => page.evaluate(() => document.activeElement.dataset.node);
  const viewport = page.viewportSize();
  // At these widths the rotated map is wide in both one and two columns.
  const widths = name === "desktop" ? [560, 960, viewport.width] : [viewport.width];
  for (const width of widths) {
    if (page.viewportSize().width !== width) await page.setViewportSize({ ...viewport, width });
    const vertical = await page.locator(".wf-down").isVisible();
    const next = vertical ? "ArrowDown" : "ArrowRight";
    const across = vertical ? "ArrowRight" : "ArrowDown";
    await page.locator("[data-node=build]").focus();
    await page.keyboard.press(next);
    assert.equal(await focused(), "tests", "Enter the fork at " + width);
    await page.keyboard.press(next);
    assert.equal(await focused(), "summarize", "Join the branches at " + width);
    await page.keyboard.press(vertical ? "ArrowUp" : "ArrowLeft");
    assert.equal(await focused(), "tests", "Revisit Test at " + width);
    await page.keyboard.press(across);
    assert.equal(await focused(), "review");
  }
  await page.keyboard.press("Enter");
  await page.locator("#step-review[aria-current]").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await focused(), "review");
  const state = id => page.locator('[data-node="' + id + '"]').getAttribute("data-result");
  const result = trial.getByRole("status");
  const tests = trial.getByRole("checkbox", { name: "Tests pass" });
  const review = trial.getByRole("checkbox", { name: "Review approved" });
  for (const [pass, approved] of [[false, true], [true, true], [true, false], [false, false]]) {
    await tests.setChecked(pass);
    await review.setChecked(approved);
    assert.equal(await state("tests"), pass ? "passed" : "failed");
    assert.equal(await state("review"), approved ? "passed" : "failed");
    assert.equal(await state("summarize"), pass && approved ? "passed" : "skipped");
    assert.match(await result.innerText(), pass && approved ? /Write the summary/ : /Skip the summary/);
  }
  await inspectResult(page, "summarize");
  await capture(page, name + "-gate", page.locator(".wf-map-col"));
  await page.goto(origin + "/workflows/compare-items");
  await trial.getByText("y = 3", { exact: true }).click();
  await trial.getByText("y = 3", { exact: true }).click();
  assert.match(await result.innerText(), /Duplicate y ignored. Waiting for x/);
  await trial.getByText("Old y = 2").click();
  assert.match(await result.innerText(), /Round 1 ignored. Waiting for x/);
  await trial.getByText("x = 4").click();
  assert.match(await result.innerText(), /Report x=4, y=3/);
  assert.equal(await state("join"), "passed");
  await inspectResult(page, "join");
  await capture(page, name + "-batch", page.locator(".wf-map-col"));
  await trial.getByText("Reset").click();
  assert.match(await result.innerText(), /Waiting for x and y/);
  assert.equal(await state("join"), "waiting");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
}

const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));
try {
  for (const [name, width, javaScriptEnabled, colorScheme] of [
    ["desktop", 1280, true, "light"],
    ["phone", 320, true, "dark"],
    ["without-js", 375, false, "light"],
  ]) {
    const context = await owned.browser.newContext({
      viewport: { width, height: 850 }, hasTouch: width < 600, isMobile: width < 600, javaScriptEnabled, colorScheme, reducedMotion: "reduce",
    });
    try {
      await context.route("**/*", route => new URL(route.request().url()).origin === origin
        ? route.continue() : route.abort());
      if (javaScriptEnabled) await context.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
          writeText: async text => {
            if (window.denyWrite) throw Error("Clipboard blocked by test");
            window.copiedCommand = text;
          },
        } });
      });
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      const writes = [];
      page.on("request", request => {
        if (new URL(request.url()).origin === origin && request.method() !== "GET" && request.method() !== "HEAD") {
          writes.push([request.method(), new URL(request.url()).pathname]);
        }
      });
      await page.goto(origin + "/workflows", { waitUntil: "load" });
      if (javaScriptEnabled) await page.locator(".wf-attempt").waitFor();
      await page.evaluate(() => document.fonts.ready);
      const entries = page.locator(".wf-entry:visible");
      assert.equal(await entries.count(), 4);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      assert.ok((await entries.first().boundingBox()).y < 500);
      await capture(page, name + "-index");
      if (javaScriptEnabled) {
        await practice(page, name);
        await engineExamples(page, name);
        await page.goto(origin + "/workflows");
      } else {
        const rows = page.locator(".wf-trial li");
        assert.deepEqual(await rows.locator("strong").allTextContents(), ["Kept", "Tests failed", "No improvement", "Kept"]);
        assert.match(await rows.last().textContent(), /146 ms/);
        await capture(page, name + "-improve", page.locator("#improve"));
      }
      await filterWorkflows(page, name, javaScriptEnabled);
      await page.getByRole("link", { name: /^Engine tests/ }).click();
      await page.waitForURL(url => url.searchParams.get("mode") === "Program example");
      assert.equal(await entries.count(), 2);
      await page.getByRole("link", { name: /^Missions 2/ }).click();
      await page.waitForURL(url => url.searchParams.get("mode") === "Standing Mission");
      assert.equal(await entries.count(), 2);
      await page.goto(origin + "/workflows?purpose=Documentation");
      assert.equal(new URL(page.url()).pathname, "/workflows");
      assert.equal(new URL(page.url()).searchParams.get("purpose"), "Documentation");
      await page.getByRole("heading", { level: 1, name: "Workflows" }).waitFor();
      assert.match(await page.locator(".systems-article").innerText(), /A Workflow is a reusable procedure a Mission can follow\./);
      if (javaScriptEnabled) {
        await page.locator("footer").getByRole("link", { name: "Workflows", exact: true }).click();
        await page.waitForURL(url => url.pathname === "/workflows" && !url.search);
        await page.getByRole("link", { name: "Review a change", exact: true }).waitFor();
        assert.equal(await page.locator('[data-filter="purpose"] summary').textContent(), "Purpose");
        await page.goBack();
        await page.waitForURL(url => url.searchParams.get("purpose") === "Documentation");
        await page.locator('[data-workflow="review-a-change"]').waitFor({ state: "hidden" });
      }
      await page.getByRole("link", { name: "Check a guide after each release", exact: true }).click();
      await page.getByRole("heading", { level: 1, name: "Check a guide after each release" }).waitFor();
      const blocks = page.locator(javaScriptEnabled ? ".wf-instructions .wf-code" : ".wf-instructions pre");
      await blocks.nth(3).waitFor({ state: "attached" });
      const commands = (await blocks.locator("code").allTextContents()).map(code => code.trim());
      await checkHighlighting(page, 12);
      assert.equal(commands.length, 4);
      assert.match(commands[1], /vapor mission create guide/);
      assert.doesNotMatch(commands[1], /vapor mission signal/);
      assert.equal(commands[2], "vapor mission signal guide release.published v1.8.0");
      if (javaScriptEnabled) {
        await blocks.nth(2).locator('[data-highlight-state="ready"]').waitFor();
        await verifyCopy(page, blocks.nth(2));
        const sample = page.locator(".wf-exercise");
        await sample.getByRole("button", {name: "Needs a decision"}).click();
        assert.equal(await page.locator('[data-node=ask]').getAttribute("data-result"), "waiting");
        assert.equal(await page.locator('[data-node=wait]').getAttribute("data-result"), "skipped");
        await inspectResult(page, "ask");
        await capture(page, name + "-decision", page.locator(".wf-workspace"));
        await page.locator('#step-ask a[href="#instructions"]').click();
        await page.waitForURL(url => url.hash === "#instructions");
        assert.equal(await page.locator(".wf-node[aria-current]").getAttribute("data-node"), "ask");
        await page.goBack();
        await page.locator("#step-ask[aria-current]").waitFor();
        await sample.getByRole("button", {name: "Guide works"}).click();
        assert.equal(await page.locator('[data-node=wait]').getAttribute("data-result"), "waiting");
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
        const nodes = page.locator(".wf-node");
        await nodes.first().focus();
        await page.keyboard.press("ArrowLeft");
        assert.ok(await nodes.last().evaluate(a => document.activeElement === a));
        await page.keyboard.press("Home");
        await page.keyboard.press("ArrowRight");
        assert.ok(await nodes.nth(1).evaluate(a => document.activeElement === a));
      }
      const diagram = page.locator("article picture img");
      await diagram.evaluate(img => img.decode());
      assert.match(await diagram.evaluate(img => img.currentSrc), new RegExp("release-guide-" + colorScheme + "\\.svg$"));
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://vapor.town/workflows/check-a-guide");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      await page.getByRole("link", { name: "Inspect Check the guide", exact: true }).click();
      await page.waitForURL(url => url.hash === "#step-check" && url.searchParams.has("rev"));
      if (javaScriptEnabled) {
        await page.locator('#step-check[aria-current="location"]').waitFor();
        assert.equal(await page.locator(".workflow-steps > li:visible").count(), 1);
        assert.equal(await page.locator('.wf-node[aria-current="step"]').getAttribute("data-node"), "check");
        await page.getByRole("link", { name: "Needs a decision → Ask" }).click();
        await page.locator('#step-ask[aria-current="location"]').waitFor();
        if (width < 600) {
          await page.getByRole("link", { name: /Back to diagram/ }).click();
          assert.equal(new URL(page.url()).hash, "#step-ask");
          assert.ok(await page.locator('[data-node="ask"]').evaluate(a => document.activeElement === a));
        }
        await page.goBack();
        await page.locator('#step-check[aria-current="location"]').waitFor();
        await page.goForward();
        await page.locator('#step-ask[aria-current="location"]').waitFor();
        await page.goBack();
        await page.locator('#step-check[aria-current="location"]').waitFor();
        await stepLink(page);
        await page.locator("#step-check").getByText("Read the JSON rule", { exact: true }).click();
        const excerpt = page.locator('#step-check [data-code-lang="json"][data-highlight-state="ready"] pre code');
        const rule = JSON.parse(await excerpt.textContent());
        assert.deepEqual(rule.after, [{ step: "release", guard: { status: "ok" } }]);
        await page.getByRole("button", { name: "Copy JSON" }).click();
        assert.deepEqual(JSON.parse(await page.evaluate(() => window.copiedCommand)), rule);
        await capture(page, name + "-json", page.locator("#step-check details[open]"));
        await page.keyboard.press("Escape");
        assert.equal(await excerpt.isVisible(), false);
        assert.ok(await page.locator("#step-check summary").filter({ hasText: "Read the JSON rule" })
          .evaluate(el => el === document.activeElement));
        const viewer = page.locator("#step-check details").filter({ hasText: "Inspect in the CLI" });
        await viewer.locator("summary").click();
        assert.equal((await viewer.locator("pre code").innerText()).trim(), "vapor workflow show 'https://vapor.town" + new URL(page.url()).pathname + new URL(page.url()).search + "#step-check'");
      }
      const step = new URL(page.url());
      assert.equal(step.hash, "#step-check");
      assert.match(step.searchParams.get("rev") ?? "", /^[a-f0-9]{64}$/);
      await page.goto(step.href);
      assert.equal(new URL(page.url()).hash, "#step-check");
      await page.locator('#step-check:is(:target,[aria-current="location"])').waitFor();
      const rehearse = async target => {
        const section = target.locator("#step-check .workflow-rehearsal");
        const toggle = section.locator("summary").first();
        await toggle.focus();
        await toggle.press("Enter");
        await section.getByText("15 Fuel", { exact: true }).waitFor();
        const lines = section.locator("ol").first().locator("li");
        assert.deepEqual(await lines.evaluateAll(items => items.map(row => row.value)), [1, 2, 6]);
        await section.getByText("Read all 6 source lines", { exact: true }).click();
        const original = section.locator("details ol li");
        assert.equal(await original.count(), 6);
        assert.equal(await section.locator(".diff-added, .diff-removed").count(), 2);
        assert.equal(await section.locator(".wf-failed").count(), 2);
        assert.match(await original.last().innerText(), /Failed check.*Missing preset/);
        assert.equal(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      };
      await rehearse(page);
      if (output) {
        await mkdir(output, { recursive: true });
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
        await page.screenshot({ path: join(output, name + ".png"), fullPage: true });
      }
      const open = await page.getByRole("link", { name: "Open diagram", exact: true }).getAttribute("href");
      const preview = await context.newPage();
      await preview.goto(new URL(open, origin).href);
      // The static journey fixture serves the identical embedded document.
      await preview.getByRole("link", { name: "Inspect Check the guide", exact: true }).click();
      await rehearse(preview);
      if (output) await preview.locator("#step-check .workflow-rehearsal").screenshot({ path: join(output, name + "-rehearsal.png") });
      await preview.getByRole("link", { name: "Inspect Wait for answer", exact: true }).click();
      assert.equal(new URL(preview.url()).searchParams.get("rev"), step.searchParams.get("rev"));
      assert.equal(new URL(preview.url()).hash, "#step-ask");
      await preview.locator("#step-ask:target").waitFor();
      assert.equal(await preview.locator("script, form").count(), 0);
      await preview.close();
      await page.getByRole("link", { name: "Back to Workflows" }).click();
      await page.getByRole("heading", { level: 1, name: "Workflows" }).waitFor();
      await page.getByRole("link", { name: /^Engine tests/ }).click();
      await page.waitForURL(url => url.searchParams.get("mode") === "Program example");
      await page.locator('[data-workflow="check-a-guide"]').waitFor({state: "hidden"});
      await page.getByRole("link", { name: "Review a change", exact: true }).waitFor();
      assert.equal(await page.getByRole("link", { name: "Check a guide after each release", exact: true }).count(), 0);
      await page.locator('[data-filter="purpose"] summary').click();
      await page.getByRole("link", { name: /^Documentation 0/ }).click();
      await page.locator("#workflow-empty:visible").waitFor();
      await capture(page, name + "-empty");
      await page.getByRole("link", { name: "Show all workflows" }).click();
      await page.waitForURL(url => url.pathname === "/workflows" && !url.search);
      assert.equal(await entries.count(), 4);
      if (javaScriptEnabled) {
        // Focus a server-rendered link before the module runs. A later query for
        // the headings alone can miss a blank shell between the two renders.
        await page.addInitScript(() => {
          if (location.pathname !== "/workflows/editorial-missions") return;
          document.addEventListener("readystatechange", () => {
            const article = document.querySelector("main .systems-article");
            const link = article?.querySelector('a[aria-label="Inspect Ask the owner"]');
            link?.focus();
            const startup = window.workflowStartup = { focused: link === document.activeElement, interrupted: false };
            const observer = new MutationObserver(() => {
              if (!article?.isConnected) startup.interrupted = true;
              if (document.querySelector("footer")) observer.disconnect();
            });
            observer.observe(document.body, { childList: true, subtree: true });
          }, { once: true });
        });
      }
      await page.goto(origin + "/workflows?purpose=Publishing");
      await page.getByRole("link", {name: "Maintain a buildlog and vision manifesto", exact: true}).click();
      const checks = page.getByRole("heading", { name: "Check the public files" });
      await checks.waitFor();
      await page.getByRole("heading", { name: "Inspect a configured host" }).waitFor();
      if (javaScriptEnabled) {
        await page.locator("footer").waitFor({ state: "attached" });
        assert.deepEqual(await page.evaluate(() => window.workflowStartup), { focused: true, interrupted: false });
        const inspect = page.getByRole("link", { name: "Inspect Ask the owner", exact: true });
        assert.equal(await inspect.evaluate(link => link === document.activeElement), true);
      }
      await checkHighlighting(page, 3);
      const examples = await page.locator("pre code").allTextContents();
      assert.deepEqual(examples.map(code => code.trim()), [
        "npm run buildlog:check\nnpm run vision:check",
        'vapor ask --forum "Did you mean any phone or the iPhone in the test?"',
        "npm run missions:editorial -- status",
      ]);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      if (output) {
        await checks.evaluate(el => {
          // Leave the full heading below the sticky site navigation.
          window.scrollBy({ top: el.getBoundingClientRect().top - innerHeight / 6, behavior: "instant" });
        });
        await page.screenshot({ path: join(output, name + "-editorial.png") });
      }
      if (javaScriptEnabled) await page.keyboard.press("Enter");
      else await page.getByRole("link", {name: "Inspect Ask the owner", exact: true}).click();
      await page.waitForURL(url => url.hash === "#step-ask" && url.searchParams.has("rev"));
      const definition = await page.getByRole("link", {name: "Diagram definition", exact: true}).getAttribute("href");
      const definitionResponse = await context.request.get(origin + definition);
      assert.equal(definitionResponse.status(), 200);
      assert.equal((await definitionResponse.json()).id, "editorial-missions");
      assert.equal((await context.request.get(origin + "/systems/editorial-missions")).status(), 410);
      if (javaScriptEnabled) {
        const sample = page.locator(".wf-exercise");
        await sample.getByRole("button", { name: "Needs clarification" }).click();
        assert.equal(await page.locator('[data-node=publish]').getAttribute("data-result"), "waiting");
        await inspectResult(page, "ask");
        await sample.getByRole("button", { name: "Sources agree" }).click();
        assert.equal(await page.locator('[data-node=publish]').getAttribute("data-result"), "passed");
        await delayedCopy(page);
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(writes.filter(([,path]) => /adopt|install|agent|mission|dispatch|fuel|grants/i.test(path)), []);
    } finally {
      await context.close();
    }
  }
} finally {
  await owned.close();
}
