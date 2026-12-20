// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run against a loopback build, or the public site with VAPOR_URL.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "playwright-core";

const base = new URL(process.env.VAPOR_URL ?? "http://127.0.0.1:4173");
assert.ok(base.origin === "https://vapor.town" || ["127.0.0.1", "localhost"].includes(base.hostname));
const out = process.env.OUT_DIR;
if (out) await mkdir(out, { recursive: true });
const kit = process.argv.includes("--webkit");
const browser = kit
  ? await webkit.launch({ executablePath: process.env.WK })
  : await chromium.launch({ executablePath: process.env.CHROME, args: ["--enable-unsafe-swiftshader", ...(process.env.GPU ? [`--use-angle=${process.env.GPU}`, "--enable-gpu"] : [])] });
const errors = [];
const at = (path) => new URL(path, base).href;
const Stat = { tick: 0, windX: 3, windZ: 4, quake: 17, storm: 18 };

async function open(path, viewport, prepare) {
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 600, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  if (prepare) await prepare(page);
  else page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(at(path));
  return page;
}
const ready = (page) => page.waitForFunction(() => document.body.classList.contains("ready"), null, { timeout: 120_000 });
const stat = (page, i) => page.evaluate((i) => globalThis.island.state.view.stat[i], i);
const reach = (page, i, test, arg) =>
  page.waitForFunction(([i, test, arg]) => Function("v", "arg", `return ${test}`)(globalThis.island.state.view.stat[i], arg), [i, test, arg], { timeout: 120_000 });
const run = async (page, n) => {
  const t = await stat(page, Stat.tick);
  await page.evaluate((n) => globalThis.island.send({ t: "ticks", n }), n);
  await reach(page, Stat.tick, "v >= arg", t + n);
};
// Ask the simulation for its state and for any water it made or lost.
const check = (page) =>
  page.evaluate(async () => {
    const { state, send } = globalThis.island;
    state.checked = null;
    send({ t: "check" });
    while (!state.checked) await new Promise((r) => requestAnimationFrame(r));
    return state.checked;
  });
const shot = async (page, name) => out && page.screenshot({ path: join(out, `${kit ? "webkit" : "chromium"}-${name}.png`) });
const button = (page, name) => page.getByRole("button", { name, exact: true });

const page = await open("/world/", { width: 1283, height: 797 });
await ready(page);
// Time runs by itself, and Pause holds it.
await reach(page, Stat.tick, "v > 20");
await button(page, "Pause").click();
await page.waitForTimeout(700);
const held = await stat(page, Stat.tick);
await page.waitForTimeout(500);
assert.equal(await stat(page, Stat.tick), held, "pause holds the island");
await shot(page, "wide");

// Painting changes the place under the pointer and keeps the water total exact.
const before = await check(page);
assert.equal(before.drift, 0);
await button(page, "Sand").click();
await page.mouse.move(600, 430);
await page.waitForFunction(() => globalThis.island.pic.aim[3] > 0);
await page.mouse.down();
await page.mouse.move(650, 450, { steps: 6 });
await page.mouse.up();
const after = await check(page);
assert.notEqual(after.digest, before.digest, "sand changes the island");
assert.equal(after.drift, 0);

// Turn, zoom and reset from the keyboard and the pointer.
await button(page, "Turn").click();
const camera = () => page.evaluate(() => { const { yaw, pitch, far, x, z } = globalThis.island.want; return { yaw, pitch, far, x, z }; });
const home = await camera();
await page.mouse.move(700, 300);
await page.mouse.down();
await page.mouse.move(800, 320, { steps: 4 });
await page.mouse.up();
assert.notEqual((await camera()).yaw, home.yaw, "drag turns the island");
await page.mouse.wheel(0, -400);
await page.waitForFunction((far) => globalThis.island.want.far < far, home.far);
await page.keyboard.down("w");
await page.waitForFunction((z) => globalThis.island.want.z !== z, home.z);
await page.keyboard.up("w");
await page.locator("#view").focus();
await page.keyboard.press("ArrowLeft");
await page.keyboard.press("Home");
assert.deepEqual(await camera(), home, "Home resets the camera");
// Home works from anywhere on the page, and Command lets go of a held key.
await page.mouse.wheel(0, -400);
await page.waitForFunction((far) => globalThis.island.want.far < far, home.far);
await button(page, "Turn").focus();
await page.keyboard.press("Home");
assert.deepEqual(await camera(), home, "Home works after a button has the focus");
await page.evaluate(async () => {
  const key = (type, key, metaKey = false) => dispatchEvent(new KeyboardEvent(type, { key, metaKey }));
  key("keydown", "w");
  key("keydown", "Meta", true);
  const { want } = globalThis.island, z = want.z;
  for (let i = 0; i < 5; i++) await new Promise((r) => requestAnimationFrame(r));
  if (want.z !== z) throw Error("the camera kept moving after Command");
});
await page.keyboard.press("Home");

// Wind, weather and an earthquake.
await page.getByRole("slider").focus();
await page.keyboard.press("ArrowRight");
await button(page, "Storm").click();
await button(page, "Earthquake").click();
await run(page, 60);
assert.ok((await stat(page, Stat.quake)) > 0 && (await stat(page, Stat.storm)) > 0);
assert.ok(Math.abs(await stat(page, Stat.windX)) + Math.abs(await stat(page, Stat.windZ)) > 12, "wind follows the dial");
assert.equal((await check(page)).drift, 0);
await page.getByText("Where the water is", { exact: true }).first().click();
assert.notEqual(await page.locator('[data-stat="sea"]').textContent(), "0");
await shot(page, "storm");
// All the way in, and all the way out.
for (const [name, far] of [["near", 14], ["far", 3072]]) {
  await page.evaluate((far) => (globalThis.island.want.far = far), far);
  await page.waitForFunction((far) => Math.abs(Math.log(globalThis.island.pic.cam.far / far)) < 0.02, far);
  await shot(page, name);
}
await button(page, "About").click();
assert.ok(await page.getByRole("dialog").isVisible());
await button(page, "Close").click();
await button(page, "Play").click();
const t = await stat(page, Stat.tick);
await reach(page, Stat.tick, "v > arg + 10", t);
await page.context().close();

// Narrow, short and tablet windows keep every control reachable without sideways scroll.
for (const [name, viewport] of [["phone", { width: 390, height: 844 }], ["small", { width: 320, height: 568 }], ["landscape", { width: 740, height: 360 }], ["tablet", { width: 820, height: 1180 }]]) {
  const p = await open("/world/?hold=1", viewport);
  await ready(p);
  await run(p, 30);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} does not overflow`);
  for (const label of ["Lava", "Eruption", "About"]) {
    const b = button(p, label);
    await b.scrollIntoViewIfNeeded();
    const box = await b.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height && box.height >= 44, `${name} ${label} ${JSON.stringify(box)}`);
  }
  await p.evaluate(() => document.querySelectorAll("#bar, #bar > div").forEach((e) => (e.scrollLeft = 0)));
  await shot(p, name);
  await p.context().close();
}

// A device without WebGL 2 and a failed download both explain themselves.
const plain = await open("/world/", { width: 800, height: 600 }, (p) =>
  p.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  }),
);
await plain.getByText("The island needs WebGL 2.").waitFor();
await plain.context().close();
const cut = await open("/world/", { width: 800, height: 600 }, (p) => p.context().route(/island.*\.wasm/, (r) => r.fulfill({ status: 503, body: "" })));
await cut.getByText("The island did not download.").waitFor();
await cut.context().close();

// Links to characters from before the move keep working.
for (const [path, want] of [["/world/?model=scan", "/world/characters/?model=scan"], ["/world/#m2.8.0.1.0.1.0.0.77.0.108.1410.220.138.0", "/world/characters/#m2.8.0.1.0.1.0.0.77.0.108.1410.220.138.0"]]) {
  const p = await open(path, { width: 1000, height: 700 });
  await p.waitForURL(at(want));
  await p.locator("#character").waitFor();
  await p.context().close();
}
// So does a character link pasted over an open island.
const pasted = await open("/world/?hold=1", { width: 1000, height: 700 });
await ready(pasted);
await pasted.evaluate(() => {
  location.hash = "#m2.8.0.1.0.1.0.0.77.0.108.1410.220.138.0";
});
await pasted.waitForURL(at("/world/characters/?hold=1#m2.8.0.1.0.1.0.0.77.0.108.1410.220.138.0"));
await pasted.context().close();
await browser.close();
assert.deepEqual(errors, []);
console.log(`${kit ? "webkit" : "chromium"}: the island walk passed at ${base.origin}`);
