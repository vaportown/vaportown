// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { OPENCODE_CLI_VERSION, REPOS } from "../apps/web/src/data/product.ts";
import { openBrowser } from "@vaportown/vlint";
import { assertNoOverflow, openInteractivePage } from "./navigation-assertions.mjs";

const { origin, hostname } = new URL(process.env.VAPOR_URL);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(hostname));
const guide = "/docs/opencode-and-oh-my-opencode-setup-with-vapor";
const folder = process.env.VLINT_WALK_DIR;
if (folder) await mkdir(folder, { recursive: true });

async function checkpoint(page, name, target) {
  await page.evaluate(() => document.fonts.ready);
  await assertNoOverflow(page, name);
  // A wrapped inline link can leave the center of its bounding box empty.
  // Hit-test every line so a clipped first or last line fails the walk.
  const covered = await target.evaluate(node => {
    const boxes = [...node.getClientRects()].filter(box => box.width && box.height);
    if (!boxes.length) return ["empty"];
    return boxes.filter(({ x, y, width, height }) =>
      !node.contains(document.elementFromPoint(x + width / 2, y + height / 2))
    ).map(({ x, y, width, height }) => [x, y, width, height]);
  });
  assert.deepEqual(covered, [], name + " should be visible below the navigation");
  if (folder) await page.screenshot({ path: join(folder, name + ".png"), animations: "disabled" });
}

async function follow(browser, phone) {
  const context = await browser.newContext({
    viewport: phone ? { width: 320, height: 760 } : { width: 1280, height: 900 },
    colorScheme: phone ? "dark" : "light",
    hasTouch: phone, reducedMotion: "reduce", serviceWorkers: "block",
  });
  try {
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || route.request().method() !== "GET") return route.abort();
      if (url.pathname.startsWith("/api/")) return route.fulfill({ json: { authenticated: false } });
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const home = await openInteractivePage(page, origin + "/");
    assert.ok((await home.text()).includes('href="' + guide + '"'));
    const hero = page.locator(".hero-panel .hero-sub");
    assert.deepEqual(await hero.locator(".harness-name").allTextContents(),
      ["Claude Code", "Codex", "Antigravity", "OpenCode"]);
    assert.equal((await hero.innerText()).replace(/\s+/g, " ").trim(), "Work with Claude Code, Codex, Antigravity, and OpenCode side by side.");
    await page.evaluate(() => document.fonts.ready);
    const actions = await page.locator(".hero-panel .home-grid").evaluate(root => {
      const problems = [];
      const selectors = [".home-text-action", ".cta-row .btn", ".setup-request summary", ".setup-request .code-copy", ".btn-primary"];
      for (const selector of selectors) {
        const control = root.querySelector(selector);
        if (!control) {
          problems.push([selector, "missing"]);
          continue;
        }
        const style = getComputedStyle(control);
        const box = control.getBoundingClientRect();
        if (!style.fontFamily.includes("IBM Plex Sans")) problems.push([selector, "face", style.fontFamily]);
        if (style.textDecorationLine.includes("underline")) problems.push([selector, "underline"]);
        if (box.height < 44 || box.width < 44) problems.push([selector, "size", box.width, box.height]);
        if (box.right > innerWidth + 1 || box.left < -1) problems.push([selector, "off screen"]);
      }
      const preview = root.querySelector(".setup-request summary").getBoundingClientRect();
      const copy = root.querySelector(".setup-request .code-copy").getBoundingClientRect();
      if (copy.left < preview.right + 6 && copy.top < preview.bottom) {
        problems.push(["prompt controls need a gap", copy.left - preview.right]);
      }
      if (Math.abs(preview.height - copy.height) > 1 || copy.height > 46) problems.push(["prompt actions wrapped"]);
      return problems;
    });
    assert.deepEqual(actions, []);
    const icon = hero.locator('img[src="/marks/opencode.svg"]');
    await icon.evaluate(node => node.decode());
    assert.ok(await icon.isVisible());
    await checkpoint(page, phone ? "home-phone" : "home-clients", hero);
    if (phone) {
      const response = await openInteractivePage(page, origin + "/harness#opencode");
      assert.ok((await response.text()).includes('href="' + guide + '"'));
    }
    const link = page.locator(phone ? "#opencode a" : 'nav[aria-label="App guides"] a').filter({ hasText: "OpenCode" });
    assert.equal(await link.getAttribute("href"), guide);
    if (phone) {
      assert.match(await page.locator("#opencode").innerText(), /macOS or Linux[\s\S]*outside the subscription pool[\s\S]*vapor opencode status --json/);
      await checkpoint(page, "cli-phone", page.locator("#opencode h3"));
      await link.tap();
    } else {
      // Both previews frame the guide link. Wait for them before positioning the screenshot.
      await page.locator("#menu [data-route-placeholder], #browser [data-route-placeholder]").first()
        .waitFor({ state: "detached" });
      await link.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await link.focus();
      await checkpoint(page, "home-guide", link);
      await page.keyboard.press("Enter");
    }
    await page.waitForURL(origin + guide);
    const choice = page.locator("section#choose-a-source");
    assert.match(await choice.innerText(), /On macOS or Linux,[\s\S]*vapor opencode[\s\S]*On Windows, use/);
    assert.match(await choice.innerText(), /No OpenRouter charges[\s\S]*OpenRouter charges you per request/);
    // Never touch a real clipboard or start a client during the walk.
    await page.evaluate(deny => {
      Object.defineProperty(navigator, "clipboard", { value: { async writeText(value) {
        if (deny) {
          deny = false;
          throw new DOMException("Denied", "NotAllowedError");
        }
        window.copied = value;
      } } });
    }, phone);
    if (phone) {
      const status = page.locator("#check-setup");
      assert.match(await status.innerText(), /Cancel or return from a setup error to keep your draft[\s\S]*Starting OpenCode closes the workspace/);
      assert.match(await status.innerText(), /It doesn’t check your OpenRouter balance or list Ollama models/);
      const review = status.locator('a[href$="#budget"]');
      const scope = status.locator("p").filter({ hasText: "The status command" });
      await status.locator("p").filter({ hasText: "The openrouter field" })
        .evaluate(p => p.scrollIntoView({ block: "center", behavior: "instant" }));
      assert.ok(await scope.evaluate(p => {
        const box = p.getBoundingClientRect();
        return p.contains(document.elementFromPoint(box.x + box.width / 2, box.y + 4));
      }), "Show the status limits below the navigation");
      await checkpoint(page, "status-phone", review);
      const setup = page.locator("#check-setup .setup-request");
      await setup.getByRole("button", { name: "Copy prompt" }).tap();
      const retry = setup.getByRole("button", { name: "Retry copy" });
      await retry.waitFor();
      await setup.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      await checkpoint(page, "retry-phone", retry);
      const prompt = await setup.locator("pre").innerText();
      assert.match(prompt, /Continue only on macOS or Linux[\s\S]*vapor opencode status --json[\s\S]*Leave sign-in, payment and starting a session to me/);
      await retry.tap();
      assert.equal(await page.evaluate(() => window.copied), prompt.trimEnd());
      await choice.locator('a[href$="#openrouter"]').tap();
      await page.waitForURL(origin + guide + "#openrouter");
      const cloud = page.locator("#openrouter");
      await checkpoint(page, "router-phone", cloud.locator("h2"));
      await cloud.getByRole("row").filter({ hasText: "Check credits" }).getByRole("button").tap();
      assert.equal(await page.evaluate(() => window.copied), "vapor opencode usage");
      const settings = cloud.getByRole("link", { name: "OpenRouter’s API key settings" });
      assert.equal(await settings.getAttribute("href"), "https://openrouter.ai/settings/keys");
      await settings.evaluate(link => link.closest("p").scrollIntoView({ block: "center", behavior: "instant" }));
      await checkpoint(page, "key-phone", settings);
      const models = cloud.locator("p").filter({ hasText: "For more choices" });
      assert.match(await models.innerText(), /step limit per prompt[\s\S]*maximum hold per request[\s\S]*reserves no funds/);
      assert.match(await cloud.innerText(), /vapor opencode --model ID[\s\S]*Vapor checks your funds before you start/);
      for (const [name, command] of [
        ["List Auto models", "vapor opencode models"],
        ["See eligible IDs and limits", "vapor opencode models --all"],
      ]) {
        await cloud.getByRole("row").filter({ hasText: name }).getByRole("button").tap();
        assert.equal(await page.evaluate(() => window.copied), command);
      }
      await models.evaluate(p => p.scrollIntoView({ block: "center", behavior: "instant" }));
      await checkpoint(page, "models-phone", models);
      await cloud.locator('a[href$="#benchmarks"]').tap();
      await page.waitForURL(origin + guide + "#benchmarks");
      const scores = page.locator("#benchmarks");
      assert.match(await scores.innerText(), /specific test version and agent[\s\S]*--min-terminal-score 57[\s\S]*without a score can’t qualify/);
      await checkpoint(page, "benchmarks-phone", scores.locator("h2"));
      await scores.getByRole("button", { name: "Copy", exact: true }).tap();
      assert.equal(await page.evaluate(() => window.copied), "vapor opencode benchmarks");
      await review.tap();
      await page.waitForURL(origin + guide + "#budget");
      const budget = page.locator("#budget");
      assert.match(await budget.innerText(), /It makes no payment[\s\S]*If the receipt is missing[\s\S]*If the charge exceeded/);
      const receipt = budget.getByRole("listitem").filter({ hasText: "If the receipt is missing" });
      await receipt.evaluate(row => row.scrollIntoView({ block: "center", behavior: "instant" }));
      await checkpoint(page, "review-phone", receipt);
    } else {
      await checkpoint(page, "choose", choice.locator("h2"));
      const draft = page.locator("#check-setup p").filter({ hasText: "Starting OpenCode closes the workspace" });
      await draft.evaluate(p => p.scrollIntoView({ block: "center", behavior: "instant" }));
      await checkpoint(page, "draft", draft);
      const requestLink = page.getByRole("link", { name: "check the terminal request" });
      assert.equal(await requestLink.getAttribute("href"),
        REPOS.vapor + "/blob/v" + OPENCODE_CLI_VERSION + "/docs/opencode.md#check-a-terminal-request-from-a-local-app");
      const terminal = page.locator("#check-setup p").filter({ has: requestLink });
      assert.match(await terminal.innerText(), /requested[\s\S]*reached the project folder[\s\S]*unconfirmed[\s\S]*before trying again/);
      await terminal.evaluate(p => p.scrollIntoView({ block: "center", behavior: "instant" }));
      await checkpoint(page, "terminal", requestLink);
      await choice.locator('a[href$="#ollama"]').press("Enter");
      await page.waitForURL(origin + guide + "#ollama");
      const local = page.locator("#ollama");
      const instructions = await local.innerText();
      assert.match(instructions, /If Vapor finds no local models[\s\S]*16,384 context tokens/);
      assert.match(instructions, /Choose another local model\?[\s\S]*type y and press Enter to pick again/);
      assert.match(instructions, /Vapor stops when that model can’t run[\s\S]*never falls back to OpenRouter/);
      assert.match(instructions, /ollama ps to check the active context/);
      await checkpoint(page, "ollama", local.locator("h2"));
      await local.getByRole("button", { name: "Copy", exact: true }).press("Enter");
      assert.equal(await page.evaluate(() => window.copied), "vapor opencode --local");
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const owned = await openBrowser();
try {
  console.log(JSON.stringify(owned.receipt));
  await follow(owned.browser, false);
  await follow(owned.browser, true);
} finally {
  await owned.close();
}
