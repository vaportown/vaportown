// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Replay the waterfront at 16:50. Run separately from the short browser
// walks because this advances the full desktop island by 3,090 ticks.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = new URL(process.env.VAPOR_URL ?? "http://127.0.0.1:4173");
assert.ok(base.origin === "https://vapor.town" || ["127.0.0.1", "localhost"].includes(base.hostname));
const out = process.env.OUT_DIR;
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader", ...(process.env.GPU ? [`--use-angle=${process.env.GPU}`, "--enable-gpu"] : [])],
});
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 620 }, serviceWorkers: "block" });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(new URL("/world/?hold=1&seed=1&size=2048&detail=.7", base).href);
  await page.waitForSelector("body.ready", { timeout: 120_000 });
  await page.evaluate(() => {
    const { pic, want, send } = globalThis.island;
    Object.assign(want, { far: 151, pitch: .33, yaw: 4.03 });
    Object.assign(pic.cam, want);
    pic.cut();
    send({ t: "ticks", n: 3090 });
  });
  // A tick can arrive before the last batch of terrain changes.
  await page.waitForFunction(() => {
    const { view } = globalThis.island.state;
    return view.stat[0] === 4590 && !view.blocks && !view.tiles;
  }, null, { timeout: 420_000 });
  const result = await page.evaluate(async () => {
    const { pic, state, send, fleet } = globalThis.island;
    const [cx, cz] = state.view.survey;
    let lanes = 0, flooded = 0;
    for (let x = cx - 96; x <= cx + 96; x++) for (let z = cz - 75; z <= cz + 75; z++) {
      const p = fleet.terrain.surface(x + .5, z + .5);
      if (p.road < 1 || p.road > 6) continue;
      lanes++;
      if (p.water > 0) flooded++;
    }
    state.checked = null;
    send({ t: "check" });
    while (!state.checked) await new Promise(requestAnimationFrame);
    return { lanes, flooded, drift: state.checked.drift, gl: pic.gl.getError() };
  });
  console.log(result);
  // Let the moored skiff and truck settle at the new water level before
  // capturing the scene. Vehicles pause while the worker advances alone.
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.waitForFunction(() => globalThis.island.state.view.stat[0] >= 4650, null, { timeout: 60_000 });
  if (out) await page.screenshot({ path: join(out, "waterfront.png") });
  assert.deepEqual(errors, []);
  assert.equal(result.gl, 0);
  assert.equal(result.drift, 0);
  assert.ok(result.lanes > 9000, "the sampled neighborhood covers the port");
  assert.ok(result.flooded < result.lanes / 10, "ordinary runoff must not submerge the port");
} finally {
  await browser.close();
}
