// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Use disposable origin storage. The graphics restart requires Chromium.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const url = new URL(process.env.VAPOR_URL || "http://127.0.0.1:4173");
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", ...(process.env.GPU ? [`--use-angle=${process.env.GPU}`, "--enable-gpu"] : [])] });
try {
  const page = await browser.newPage({ viewport: { width: 740, height: 360 }, hasTouch: true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const button = name => page.getByRole("button", { name, exact: true });
  const ready = () => page.waitForSelector("body.ready", { timeout: 60000 });
  const check = () => page.evaluate(async () => {
    const { state, send } = window.island;
    state.checked = null;
    send({ t: "check" });
    while (!state.checked) await new Promise(resolve => requestAnimationFrame(resolve));
    return state.checked;
  });
  await page.goto(new URL("/world/?size=1024&seed=1&hold=1", url).href);
  await ready();
  const initial = await check();
  await button("Shape").click();
  await button("Sand").click();
  const session = await page.context().newCDPSession(page);
  const touch = (type, ...points) => session.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x,y], id) => ({ x, y, id })) });
  await touch("touchStart", [330,151]);
  await touch("touchStart", [330,151], [410,151]);
  await touch("touchMove", [300,151], [440,151]);
  await touch("touchEnd");
  assert.deepEqual(await check(), initial, "a pinch cannot paint");
  await page.touchscreen.tap(370, 143);
  await page.waitForFunction(() => window.island.state.view.edits === 1);
  const edited = await check();
  assert.notEqual(edited.digest, initial.digest);
  assert.equal(edited.drift, 0);
  await button("Turn").click();
  await button("Save").click();
  await page.waitForFunction(() => localStorage.getItem("vapor.island.1.10.1") !== null);
  await page.evaluate(() => {
    const ext = window.island.pic.gl.getExtension("WEBGL_lose_context");
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 300);
  });
  await page.waitForSelector("body:not(.ready)");
  await ready();
  assert.deepEqual(await check(), edited, "graphics recovery preserves the worker");
  await page.click("#atlas");
  await Promise.all([page.waitForURL(/resume=1/), button("Return to save").click()]);
  await ready();
  assert.deepEqual(await check(), edited, "a local save restores the same world");
  await button("Build").click();
  await button("Slab").click();
  await page.touchscreen.tap(370, 143);
  await page.waitForFunction(() => window.island.state.view.edits === 2);
  assert.notEqual((await check()).digest, edited.digest, "a slab lands on the selected face");
  await Promise.all([page.waitForEvent("domcontentloaded"), button("Undo").click()]);
  await ready();
  assert.deepEqual(await check(), edited, "undo preserves earlier strokes");
  for (const kind of ["truck", "skiff", "glider"]) {
    await page.click(`[data-ride="${kind}"]`);
    const before = await page.evaluate(kind => window.island.fleet.position(kind), kind);
    await page.keyboard.down("w");
    await page.waitForFunction(([kind, p]) => {
      const f = window.island.fleet, [x,y,z] = f.position(kind);
      return f.mounted === kind && Math.hypot(x-p[0], z-p[2]) > 12 && (kind !== "glider" || y-p[1] > 6);
    }, [kind, before], { timeout: 20000 });
    await page.keyboard.up("w");
    await button("Recover").click();
    await button("Orbit").click();
    assert.equal(await page.evaluate(() => window.island.fleet.mounted), null);
  }
  await page.click("#atlas");
  await page.locator('[data-family="4"]').click();
  await Promise.all([page.waitForURL(/seed=4/), button("Visit").click()]);
  await ready();
  assert.equal(await page.locator("#place").textContent(), "Lantern Keys");
  assert.equal(await page.evaluate(() => window.island.state.view.edits), 0);
  assert.deepEqual(errors, []);
  console.log("Pinch, paint, restart, restore, build, undo, three rides, and island transfer passed.");
} finally {
  await browser.close();
}
