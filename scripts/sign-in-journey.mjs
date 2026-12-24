// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { exerciseHandoff } from "./browser-handoff-journey.mjs";
import { openInteractivePage } from "./navigation-assertions.mjs";

const { origin, hostname } = new URL(process.env.VAPOR_URL);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(hostname), "Use the local site build.");
const output = process.env.VLINT_WALK_DIR;
if (output) await mkdir(output, { recursive: true });
const owned = await openBrowser();
console.log(JSON.stringify(owned.receipt));

async function visit(path, width) {
  const context = await owned.browser.newContext({
    viewport: { width, height: width === 320 ? 780 : 960 },
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  try {
    const problems = [];
    let exercising = false;
    await context.route("**/*", route => {
      const target = new URL(route.request().url());
      if (target.origin !== origin || route.request().method() !== "GET") {
        if (exercising) problems.push("The example issued a remote or non-read request.");
        return route.abort();
      }
      if (target.pathname === "/api/analytics/config") return route.fulfill({ json: { enabled: false } });
      if (target.pathname.startsWith("/api/")) return route.fulfill({ status: 401, json: { ok: false } });
      return route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", error => problems.push(error.message));
    page.on("popup", () => problems.push("Unexpected window"));
    await openInteractivePage(page, origin + path);
    const demo = page.getByRole("region", { name: "Browser handoff example", exact: true });
    await demo.waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator("#teach details").count(), 0);
    assert.equal(await demo.locator("form, input, iframe, [contenteditable]").count(), 0);
    const url = page.url();
    exercising = true;
    const tabs = page.getByRole("tablist", { name: "Browser handoff examples" });
    const select = name => tabs.getByRole("tab", { name, exact: true }).click();
    await demo.getByRole("button", { name: "Continue" }).click();
    await select("From your iPhone");
    await page.locator(".bt-calendar").waitFor();
    await select("On your Mac");
    await exerciseHandoff(page, demo, async name => {
      const shot = width === 390 ? "compact" : width === 320 ? "phone" : "mac";
      const clipped = await demo.evaluate(root => [root, ...root.querySelectorAll("*")]
        .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.className || el.tagName));
      assert.deepEqual(clipped, [], "The Browser controls must fit at " + width + " px on " + name + ": " + clipped.join(", "));
      if (name === "verify") {
        assert.equal(await demo.locator(".bh-digits span").first().evaluate(el => getComputedStyle(el).animationName), "none");
      }
      if (output && (width !== 390 || name === "returned")) {
        await demo.screenshot({
          path: join(output, shot + "-" + name + ".png"),
          animations: "disabled", style: ".ui-sticky-header-rail { visibility: hidden }",
        });
      }
    });
    assert.equal(page.url(), url);
    assert.deepEqual(problems, []);
    console.log("Sign-in handoff passed", path, width);
  } finally {
    await context.close();
  }
}

try {
  await visit("/browser", 1320);
  await visit("/browser", 320);
  await visit("/browser", 390);
} finally {
  await owned.close();
}
