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
const ready = async (page) => {
  try {
    await page.waitForFunction(() => document.body.classList.contains("ready"), null, { timeout: 60_000 });
  } catch (cause) {
    // Say how far the island came, because a stalled start is rare and hard to repeat.
    const state = page.evaluate(() => {
      const { state, pic } = globalThis.island ?? {}, view = state?.view;
      return { notice: document.getElementById("notice")?.textContent, frames: state?.frames, lost: pic?.gl.isContextLost(), left: view?.left, tick: view?.stat[0], seen: document.visibilityState };
    });
    const late = new Promise((r) => setTimeout(r, 5000, "the page does not answer"));
    throw Error(`the island did not start: ${JSON.stringify(await Promise.race([state, late]))} ${errors}`, { cause });
  }
};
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

const page = await open("/world/?map=workshop", { width: 1283, height: 797 });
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
await button(page, "Shape").click();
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
// Each kind of animal reaches the screen, fish through the water above them.
const drawn = await page.evaluate(async () => {
  const { pic, want } = globalThis.island, { gl } = pic, all = pic.beasts, ints = 12, seen = [0, 0, 0];
  const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
  let one = all.slice(0, ints), query = null;
  // Show one animal at a time and ask the graphics card whether any of it was visible.
  Object.defineProperty(pic, "beasts", { configurable: true, get: () => one, set() {} });
  const fleet = pic.fleet;
  pic.fleet = undefined;
  const draw = gl.drawArraysInstanced.bind(gl);
  gl.drawArraysInstanced = (mode, first, vertices, count) => {
    if (vertices !== 36 || !query) return draw(mode, first, vertices, count);
    gl.beginQuery(gl.ANY_SAMPLES_PASSED, query);
    draw(mode, first, vertices, count);
    gl.endQuery(gl.ANY_SAMPLES_PASSED);
  };
  for (const kind of [0, 1, 2]) {
    const herd = [];
    for (let i = 0; i < all.length; i += ints) if (all[i + 6] === kind) herd.push(i);
    for (let i = 0; i < 8; i++) {
      one = all.slice(herd[Math.floor((i * herd.length) / 8)]).slice(0, ints);
      const at = { x: one[0] / 256, y: one[1] / 256, z: one[2] / 256, far: 30, pitch: 1.2 };
      for (let f = 0; f < 3; f++) {
        Object.assign(want, at);
        Object.assign(pic.cam, at);
        await frames(1);
      }
      query = gl.createQuery();
      await frames(1);
      const asked = query;
      query = null;
      while (!gl.getQueryParameter(asked, gl.QUERY_RESULT_AVAILABLE)) await frames(1);
      seen[kind] += Number(gl.getQueryParameter(asked, gl.QUERY_RESULT) > 0);
    }
  }
  delete gl.drawArraysInstanced;
  delete pic.beasts;
  pic.beasts = all;
  pic.fleet = fleet;
  return seen;
});
// Trees and rocks may hide a few of the eight.
assert.ok(drawn.every((n) => n >= 4), `deer, birds and fish seen: ${drawn}`);
await page.keyboard.press("Home");
// Home works from anywhere on the page, and Command lets go of a held key.
await page.mouse.wheel(0, -400);
await page.waitForFunction((far) => globalThis.island.want.far < far, home.far);
await button(page, "Shape").focus();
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

// The wind dial remains independent of the removed disaster controls.
await page.getByRole("slider").focus();
await page.keyboard.press("ArrowRight");
assert.equal(await page.locator("#events, [data-menu=weather]").count(), 0);
await run(page, 60);
assert.equal(await stat(page, Stat.quake), 0);
assert.ok(Math.abs(await stat(page, Stat.windX)) + Math.abs(await stat(page, Stat.windZ)) > 12, "wind follows the dial");
assert.equal((await check(page)).drift, 0);
await page.getByText("Where the water is", { exact: true }).first().click();
assert.notEqual(await page.locator('[data-stat="sea"]').textContent(), "0");
await shot(page, "wind");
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
  for (const label of ["Seeds", "Glass", "About"]) {
    if (label !== "About") await button(p, label === "Seeds" ? "Shape" : "Build").click();
    const b = button(p, label);
    await b.scrollIntoViewIfNeeded();
    const box = await b.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height && box.height >= 44, `${name} ${label} ${JSON.stringify(box)}`);
  }
  await button(p, "Build").click();
  await p.getByText("Where the water is", { exact: true }).first().click();
  const facts = await p.locator("#facts").boundingBox(), bar = await p.locator("#bar").boundingBox();
  assert.ok(facts.y + facts.height <= bar.y, name + " can read the water totals above the dock");
  await p.getByText("Where the water is", { exact: true }).first().click();
  await button(p, "Pickup").click();
  await p.waitForFunction(() => window.island.fleet?.mounted === "truck");
  if (viewport.width < 600) for (const id of ["steer", "throttle"]) {
    const pad = await p.locator(`#pedals #${id}`).boundingBox();
    assert.ok(pad && pad.height >= 44 && pad.width >= 44 && pad.x >= 0 && pad.x + pad.width <= viewport.width, `${name} ${id}`);
  }
  await button(p, "Orbit").click();
  await p.keyboard.press("Home");
  const reset = await p.evaluate(() => {
    const { pic, want } = window.island;
    return Math.abs(pic.cam.far - want.far);
  });
  assert.ok(reset < 0.01, name + " resets the rendered camera on Home");
  await shot(p, name);
  const fits = await p.evaluate(() => {
    const note = document.querySelector("#toast");
    note.textContent = "Delivery route blocked · Open the atlas to find it.";
    note.hidden = false;
    const rect = note.getBoundingClientRect(), facts = document.querySelector("#facts").getBoundingClientRect();
    return (rect.top >= facts.bottom || rect.left >= facts.right) && rect.bottom <= document.querySelector("#bar").getBoundingClientRect().top;
  });
  assert.ok(fits, name + " keeps the route notice clear of the island controls");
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
// Earth starts with the city Workshop. A seeded island uses a separate
// binary, so exercise each failure against the route that requests it.
for (const [url, binary, message] of [
  ["/world/?map=workshop", /island.*\.wasm/, "The island did not download."],
  ["/world/", /cities.*\.wasm/, "The city did not download."],
]) {
  const cut = await open(url, { width: 800, height: 600 }, (p) =>
    p.context().route(binary, r => r.fulfill({ status: 503, body: "" })));
  await cut.getByText(message).waitFor();
  await cut.context().close();
}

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
