// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";

const origin = new URL(process.env.VAPOR_URL).origin;
const output = process.env.VLINT_WALK_DIR;
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));
try {
  for (const [name, width, javaScriptEnabled, colorScheme] of [
    ["desktop", 1280, true, "light"],
    ["phone", 375, true, "dark"],
    ["without-js", 375, false, "light"],
  ]) {
    const context = await owned.browser.newContext({
      viewport: { width, height: 850 }, javaScriptEnabled, colorScheme, reducedMotion: "reduce",
    });
    try {
      await context.route("**/*", route => new URL(route.request().url()).origin === origin
        ? route.continue() : route.abort());
      const page = await context.newPage();
      const writes = [];
      page.on("request", request => {
        if (new URL(request.url()).origin === origin && request.method() !== "GET" && request.method() !== "HEAD") {
          writes.push([request.method(), new URL(request.url()).pathname]);
        }
      });
      await page.goto(origin + "/workflows?purpose=Documentation");
      assert.equal(new URL(page.url()).pathname, "/workflows");
      assert.equal(new URL(page.url()).searchParams.get("purpose"), "Documentation");
      await page.getByRole("heading", { level: 1, name: "Workflows" }).waitFor();
      assert.match(await page.locator(".systems-article").innerText(), /A Workflow is a reusable procedure a Mission can follow\./);
      if (javaScriptEnabled) {
        await page.locator("footer").getByRole("link", { name: "Workflows", exact: true }).click();
        await page.waitForURL(url => url.pathname === "/workflows" && !url.search);
        await page.getByRole("link", { name: "Review a change", exact: true }).waitFor();
        assert.equal(await page.getByLabel("Purpose").inputValue(), "");
        await page.goBack();
        await page.waitForURL(url => url.searchParams.get("purpose") === "Documentation");
        await page.locator('[data-workflow="review-a-change"]').waitFor({ state: "hidden" });
      }
      await page.getByRole("link", { name: "Check a guide after each release", exact: true }).click();
      await page.getByRole("heading", { level: 1, name: "Check a guide after each release" }).waitFor();
      assert.match(await page.locator("pre code").innerText(), /vapor mission signal guide release\.published/);
      const diagram = page.locator("article picture img");
      await diagram.evaluate(img => img.decode());
      assert.match(await diagram.evaluate(img => img.currentSrc), new RegExp("release-guide-" + colorScheme + "\\.svg$"));
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://vapor.town/workflows/check-a-guide");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      await page.getByRole("link", { name: "Inspect Check the guide", exact: true }).click();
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
      await page.getByLabel("Adoption").selectOption("Program example");
      await page.getByRole("button", { name: "Apply" }).click();
      await page.waitForURL(url => url.searchParams.get("mode") === "Program example");
      await page.locator('[data-workflow="check-a-guide"]').waitFor({state: "hidden"});
      await page.getByRole("link", { name: "Review a change", exact: true }).waitFor();
      assert.equal(await page.getByRole("link", { name: "Check a guide after each release", exact: true }).count(), 0);
      await page.getByLabel("Purpose").selectOption("Documentation");
      await page.getByRole("button", { name: "Apply" }).click();
      await page.locator("#workflow-empty:visible").waitFor();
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
      const examples = await page.locator("pre code").allTextContents();
      assert.deepEqual(examples.map(code => code.trim()), [
        "npm run buildlog:check\nnpm run vision:check",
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
      assert.deepEqual(writes.filter(([,path]) => /adopt|install|agent|mission|dispatch|fuel|grants/i.test(path)), []);
    } finally {
      await context.close();
    }
  }
} finally {
  await owned.close();
}
