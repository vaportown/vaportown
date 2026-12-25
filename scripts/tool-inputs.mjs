// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { openBrowser } from "@vaportown/vlint";
import { isFoundationStylesheet } from "../tests/support/stylesheet-request.mjs";
import { openInteractivePage } from "./navigation-assertions.mjs";

// Serve the built pages entirely through Playwright. No server or provider is
// involved. Exercise telemetry before turning any unexpected request into a failure.
const origin = "http://127.0.0.1";
const marker = "fixtureInput4619";
const turns = "917243";
const quantity = new RegExp("\\b" + turns + "\\b");
const hasInput = text => text.includes(marker) || quantity.test(text);
const routes = [
  "/tools/agents-md-token-auditor",
  "/tools/llms-txt-and-ai-crawler-validator",
  "/tools/subscription-pool-planner",
  "/tools",
];

export async function verifyToolInputs(browser) {
  const context = await browser.newContext({ serviceWorkers: "block", reducedMotion: "reduce" });
  // Exercise real-visitor telemetry in this Playwright harness (analytics opts out WebDriver by default).
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false, configurable: true });
  });
  const failures = [];
  const views = new Set();
  try {
    await context.routeWebSocket("**/*", socket => {
      failures.push("socket");
      return socket.close();
    });
    await context.route("**/*", route => {
      const req = route.request();
      const { origin: host, pathname, search } = new URL(req.url());
      const block = reason => {
        failures.push(reason);
        return route.abort();
      };
      const raw = [req.url(), JSON.stringify(req.headers()), req.postData() ?? ""].join("\n");
      if (hasInput(raw)) return block("input in request");
      if (host !== origin || (search && !isFoundationStylesheet(req, origin))) return block("unexpected URL");
      if (pathname === "/t/batch" && req.method() === "POST") {
        let batch;
        try { batch = req.postDataJSON().batch; } catch { return block("bad batch"); }
        if (!Array.isArray(batch) || !batch.length) return block("missing events");
        for (const item of batch) {
          if (item?.event === "$pageview") views.add(item.properties?.$pathname);
          else if (item?.event !== "page_load_vitals") return block("unexpected event");
        }
        return route.fulfill({ status: 204 });
      }
      if (req.method() !== "GET") return block("unexpected write");
      if (pathname === "/api/analytics/config") return route.fulfill({ json: { enabled: true } });
      if (pathname === "/api/auth/session") return route.fulfill({ json: { authenticated: false } });
      const tool = routes.includes(pathname) && req.resourceType() === "document";
      const asset = pathname === "/favicon.svg" ||
        (req.resourceType() === "image" && /^\/marks\/(?:claude|claudecode|codex|antigravity)\.svg$/.test(pathname)) ||
        (["script", "font", "image", "stylesheet"].includes(req.resourceType()) &&
          /^\/(?:theme\.js|(?:fonts|styles|brand|assets)\/[\w./-]+)$/.test(pathname));
      if (!tool && !asset) return block("unexpected resource");
      const file = tool ? pathname + "/index.html" : pathname;
      return route.fulfill({ path: fileURLToPath(new URL("../apps/web/dist/client" + file, import.meta.url)) });
    });
    const page = await context.newPage();
    page.on("pageerror", () => failures.push("page error"));
    await page.clock.install();
    await openInteractivePage(page, origin + routes[0]);
    const content = page.locator("#agents-md-input");
    await content.fill("# " + marker + "\n[guide](https://example.invalid/" + marker + ")\n`cargo test`");
    const results = page.locator('.vt-card[aria-live="polite"]');
    assert.match(await results.innerText(), /Executable verification commands detected/);
    await content.fill(marker);
    assert.match(await results.innerText(), /No explicit build or test commands found/);
    await page.getByRole("button", { name: /Long CLAUDE\.md/ }).click();
    await page.getByRole("button", { name: "Restore my draft" }).click();
    assert.equal(await content.inputValue(), marker);
    await page.locator('button[data-select-for="auditor-model"]').click();
    const picker = page.getByRole("dialog").getByRole("combobox");
    await picker.fill(marker);
    await picker.press("Escape");
    await checkStorage();

    await openInteractivePage(page, origin + routes[1]);
    const robots = page.locator("#robots-audit-input");
    await robots.fill("User-agent: OAI-SearchBot\nDisallow: /\nSitemap: https://example.invalid/" + marker);
    await page.getByText("Literal / exclusions · 1", { exact: true }).waitFor();
    await robots.fill("User-agent: OAI-SearchBot\nAllow: /\n# " + marker);
    await page.getByText("Literal / exclusions · 0", { exact: true }).waitFor();
    await checkStorage();

    await openInteractivePage(page, origin + routes[2]);
    const extra = page.locator("#pool-extra");
    const coverage = page.locator("#pool-coverage");
    await extra.fill(turns);
    assert.match(await coverage.innerText(), /100%/);
    await checkStorage();
    await extra.fill("0");
    assert.match(await coverage.innerText(), /80%/);
    await checkStorage();

    await openInteractivePage(page, origin + routes[3]);
    await page.getByRole("searchbox", { name: "Search tools" }).fill(marker);
    await page.getByRole("heading", { name: "No matching tools" }).waitFor();
    await checkStorage();

    async function checkStorage() {
      await page.clock.fastForward(5000);
      const stored = await page.evaluate(() => JSON.stringify([location.href, sessionStorage, localStorage]));
      assert.ok(!hasInput(stored), "tool input in URL or browser storage");
    }

    // Prove the denial paths receive requests. A mock that silently drops
    // everything, including the normal page views, cannot pass.
    await page.evaluate(async value => {
      await new Promise(resolve => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = document.querySelector('link[href^="/styles/vapor-foundation.css"]').href + "&extra=1";
        link.onload = link.onerror = resolve;
        document.head.append(link);
      });
      await fetch("/api/test-reset", { method: "POST" }).catch(() => {});
      await fetch("/t/batch", { method: "POST", body: JSON.stringify({
        batch: [{ event: "$pageview", properties: { draft: value } }],
      }) }).catch(() => {});
    }, marker);
    await page.goto("about:blank");
    assert.deepEqual(views, new Set(routes));
    assert.deepEqual(failures, ["unexpected URL", "unexpected write", "input in request"]);
  } finally {
    await context.close();
  }
}

if (import.meta.main) {
  const owned = await openBrowser();
  try {
    console.log(JSON.stringify(owned.receipt));
    await verifyToolInputs(owned.browser);
  } finally {
    await owned.close();
  }
}
