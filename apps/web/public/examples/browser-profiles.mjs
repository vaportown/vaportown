// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run with Node.js and playwright-core. Every page is served by the route below.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch();
try {
  const origin = "https://staging.example.test";
  const staff = await browser.newContext();
  const visitor = await browser.newContext();

  // Model three possible implementations of the link, all at the same URL.
  let policy;
  for (const context of [staff, visitor]) {
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin) return route.abort();
      const member = (await request.headerValue("cookie")) === "demo=member";
      const preview = policy === "restricted" ? "Sign in"
        : policy === "leak" ? "Build 42, private notes" : "Build 42";
      const text = member ? "Build 42, private notes"
        : url.pathname === "/share" ? preview : "Sign in";
      await route.fulfill({ contentType: "text/html", body: `<main>${text}</main>` });
    });
  }
  // One synthetic cookie, no credentials.
  await staff.addCookies([{ name: "demo", value: "member", url: origin }]);
  const releases = await staff.newPage();
  const settings = await staff.newPage();
  const fresh = await visitor.newPage();
  async function read(page, path) {
    await page.goto(origin + path);
    return page.locator("main").innerText();
  }

  assert.equal(await read(releases, "/releases"), "Build 42, private notes");
  assert.equal(await read(settings, "/settings"), "Build 42, private notes");
  for (const [name, expected] of [
    ["restricted", "Sign in"],
    ["preview", "Build 42"],
    ["leak", "Build 42, private notes"],
  ]) {
    policy = name;
    const inside = await read(releases, "/share");
    const outside = await read(fresh, "/share");
    console.log([name, inside, outside].join(" | "));
    assert.equal(inside, "Build 42, private notes");
    assert.equal(outside, expected);
  }

  // Signing out clears the shared cookie. Both tabs lose access on their next request.
  await staff.clearCookies();
  assert.equal(await read(releases, "/releases"), "Sign in");
  assert.equal(await read(settings, "/settings"), "Sign in");
} finally {
  await browser.close();
}
