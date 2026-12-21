// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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

async function frames(film) {
  return film.evaluate(async canvas => {
    // A small sample is sufficient to distinguish two painted frames without
    // serializing a full movie or comparing the Mac clock in the title bar.
    const sample = document.createElement("canvas");
    sample.width = 128;
    sample.height = 64;
    const pen = sample.getContext("2d");
    const read = () => {
      pen.drawImage(canvas, 0, 0, sample.width, sample.height);
      return sample.toDataURL();
    };
    const a = read();
    for (let i = 0; i < 8; i++) await new Promise(resolve => requestAnimationFrame(resolve));
    return [a, read()];
  });
}

async function motion(page, demo) {
  const film = demo.locator("canvas.lf-film");
  const playing = value => film.and(page.locator('[data-playing="' + value + '"]')).waitFor({ state: "attached" });
  const button = name => demo.getByRole("button", { name, exact: true });
  await demo.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await playing(false);
  assert.equal(new Set(await frames(film)).size, 1);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await playing(true);
  await button("Replay").click();
  await playing(true);
  // Watch the original canvas from before Pause until the tab is offscreen.
  // Matching pixels alone would let repeated, identical repaints pass.
  const probe = await film.evaluateHandle(canvas => {
    const surface = canvas.getContext("2d");
    const draw = surface.drawImage;
    let live = 0, stopped = 0;
    surface.drawImage = function (...args) {
      if (canvas.dataset.playing === "true") live++;
      else stopped++;
      return draw.apply(this, args);
    };
    return () => {
      delete surface.drawImage;
      return { live, stopped };
    };
  });
  let counts;
  try {
    assert.equal(new Set(await frames(film)).size, 2);
    await button("Pause").click();
    await playing(false);
    assert.equal(new Set(await frames(film)).size, 1);
    await button("Resume").click();
    await playing(true);
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await playing(false);
    await frames(film);
  } finally {
    counts = await probe.evaluate(finish => finish());
    await probe.dispose();
  }
  assert.ok(counts.live > 0, "Replay should draw the scene.");
  assert.equal(counts.stopped, 0, "Pause and leaving the viewport should stop drawing.");
  await demo.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await playing(true);
  // Switch the actual product tabs with a live frame pending. An abandoned
  // canvas must stop ticking even if a callback is already queued.
  const old = await film.elementHandle();
  const tabs = page.getByRole("tablist", { name: "Browser handoff examples" });
  const select = name => tabs.getByRole("tab", { name, exact: true }).click();
  try {
    await select("From your iPhone");
    await page.waitForFunction(canvas => !canvas.isConnected && canvas.dataset.playing === "false", old);
    assert.equal(new Set(await frames(old)).size, 1);
  } finally {
    await old.dispose();
  }
  await select("On your Mac");
  await playing(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await playing(false);
  assert.equal(await demo.getAttribute("data-step"), "request");
  assert.equal(await demo.getAttribute("data-choice"), "none");
}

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
    const pictures = new Set();
    exercising = true;
    if (path === "/browser") await motion(page, demo);
    await exerciseHandoff(page, demo, async name => {
      const shot = path === "/" ? "home" : width === 320 ? "phone" : "mac";
      assert.ok(await demo.evaluate(root => [root, ...root.querySelectorAll("*")].every(el =>
        !el.clientWidth || el.scrollWidth <= el.clientWidth + 1)), "The Browser controls must fit.");
      if (name === "pier" || name === "window" || name === "moon") {
        const [image, later] = await frames(demo.locator("canvas.lf-film"));
        assert.equal(image === later, true, "Reduced motion should freeze each illustration.");
        pictures.add(createHash("sha256").update(image).digest("hex"));
      }
      if (output && (path !== "/" || name === "moon")) {
        await demo.screenshot({
          path: join(output, shot + "-" + name + ".png"),
          animations: "disabled", style: ".ui-sticky-header-rail { visibility: hidden }",
        });
      }
    });
    assert.equal(pictures.size, 3, "The pier, cabin and crescent must be distinct drawings.");
    assert.equal(page.url(), url);
    assert.deepEqual(problems, []);
    console.log("Night Ferry passed", path, width);
  } finally {
    await context.close();
  }
}

try {
  await visit("/browser", 1320);
  await visit("/browser", 320);
  await visit("/", 390);
} finally {
  await owned.close();
}
