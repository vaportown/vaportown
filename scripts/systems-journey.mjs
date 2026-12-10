// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@hraness/ra";

const origin = new URL(process.env.VAPOR_URL).origin;
const output = process.env.RA_WALK_DIR;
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
      await page.goto(origin + "/systems");
      await page.getByRole("heading", { level: 1, name: "Work systems" }).waitFor();
      await page.getByRole("link", { name: "Check a guide after each release", exact: true }).click();
      await page.getByRole("heading", { level: 1, name: "Check a guide after each release" }).waitFor();
      assert.match(await page.locator("pre code").innerText(), /vapor mission signal guide release\.published/);
      const diagram = page.locator("article picture img");
      await diagram.scrollIntoViewIfNeeded();
      await diagram.evaluate(img => img.decode());
      assert.match(await diagram.evaluate(img => img.currentSrc), new RegExp("release-guide-" + colorScheme + "\\.svg$"));
      assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://vapor.town/systems/check-a-guide");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
      if (output) {
        await mkdir(output, { recursive: true });
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
        await page.screenshot({ path: join(output, name + ".png"), fullPage: true });
      }
      await page.getByRole("link", { name: "Back to work systems" }).click();
      await page.getByRole("heading", { level: 1, name: "Work systems" }).waitFor();
    } finally {
      await context.close();
    }
  }
} finally {
  await owned.close();
}
