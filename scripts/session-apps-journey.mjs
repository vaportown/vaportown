// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { openBrowser } from "@vaportown/vlint";
import { assertNoOverflow, openInteractivePage } from "./navigation-assertions.mjs";

const { origin, hostname } = new URL(process.env.VAPOR_URL);
assert.ok(["127.0.0.1", "localhost", "[::1]", "vapor.town"].includes(hostname));
if (hostname === "vapor.town") assert.equal(origin, "https://vapor.town");
const guide = origin + "/docs/mac-app#session-apps";
const sharing = origin + "/docs/plugins#field-views";
const folder = process.env.VLINT_WALK_DIR;
if (folder) await mkdir(folder, { recursive: true });

async function checkpoint(page, width, step, id) {
  // A full navigation can show the static guide while the reader mounts.
  // Measure the actual interactive section on arrival and when going back.
  await page.locator("main[data-prerendered-route]").waitFor({ state: "detached" });
  await page.locator(id).waitFor({ state: "visible" });
  await assertNoOverflow(page, id);
  await page.waitForFunction(selector => {
    const heading = document.querySelector(selector + " h2");
    if (!heading) return false;
    const { top, bottom, left, width } = heading.getBoundingClientRect();
    return top >= 0 && bottom < innerHeight &&
      heading.contains(document.elementFromPoint(left + width / 2, (top + bottom) / 2));
  }, id, { timeout: 6000 });
  if (folder) await page.screenshot({
    path: join(folder, "apps-" + width + "-" + step + ".png"), animations: "disabled",
  });
}

// spec[verify app.panel.vocabulary]
async function readGuide(browser, width, touch) {
  const context = await browser.newContext({
    viewport: { width, height: touch ? 720 : 900 }, hasTouch: touch,
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  try {
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin || route.request().method() !== "GET") return route.abort();
      if (url.pathname === "/api/analytics/config") return route.fulfill({ json: { enabled: false } });
      return url.pathname.startsWith("/api/") ? route.abort() : route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.setDefaultNavigationTimeout(30000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const response = await openInteractivePage(page, guide);
    assert.equal(response.status(), 200);
    const html = await response.text();
    assert.match(html, /id="session-apps"[\s\S]+href="\/docs\/plugins#field-views"[\s\S]+Unavailable here/);
    const section = page.locator("#session-apps");
    assert.match(await section.innerText(), /New tab[\s\S]+Search links[\s\S]+already pinned[\s\S]+rename the Links tab to Reading[\s\S]+Unavailable here/);
    const more = section.getByRole("link", { name: "create and share a custom app", exact: true });
    assert.equal(await more.getAttribute("href"), "/docs/plugins#field-views");
    await checkpoint(page, width, "list", "#session-apps");
    if (touch) {
      await more.tap();
    } else {
      await section.getByRole("link", { name: /^Direct link/ }).focus();
      await page.keyboard.press("Tab");
      assert.ok(await more.evaluate(link => document.activeElement === link));
      await page.keyboard.press("Enter");
    }
    await page.waitForURL(sharing);
    await checkpoint(page, width, "sharing", "#field-views");
    const explanation = await page.locator("#field-views").innerText();
    assert.match(explanation, /items and favorites stay on your device[\s\S]+copy starts empty/);
    await page.goBack();
    await page.waitForURL(guide);
    await checkpoint(page, width, "back", "#session-apps");
    const note = section.locator("aside");
    assert.match(await note.innerText(), /Unavailable here[\s\S]+connected to the Mac running the session[\s\S]+No matches[\s\S]+saved on that Mac/);
    if (touch) {
      await note.scrollIntoViewIfNeeded();
      const box = await note.boundingBox();
      assert.ok(box && box.y >= 0 && box.y + box.height <= page.viewportSize().height + 1);
      assert.ok(await note.evaluate(node => {
        const { left, top, width, height } = node.getBoundingClientRect();
        return [top + 2, top + height - 2].every(y => node.contains(document.elementFromPoint(left + width / 2, y)));
      }), "The full recovery note must clear the fixed navigation.");
      if (folder) await page.screenshot({ path: join(folder, "apps-320-note.png"), animations: "disabled" });
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const owned = await openBrowser();
try {
  console.log(JSON.stringify(owned.receipt));
  await readGuide(owned.browser, 320, true);
  await readGuide(owned.browser, 1280, false);
} finally {
  await owned.close();
}
