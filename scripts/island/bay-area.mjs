// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run against a production preview with VAPOR_URL and optional OUT_DIR.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "playwright-core";

const base = new URL(process.env.VAPOR_URL || "http://127.0.0.1:4173");
assert.ok(base.origin === "https://vapor.town" || ["localhost", "127.0.0.1"].includes(base.hostname));
const url = new URL("/world/?city=san-francisco&seed=1&hold=1&size=1024", base);
const out = process.env.OUT_DIR;
if (out) await mkdir(out, { recursive: true });
const browser = process.argv.includes("--webkit")
  ? await webkit.launch({ executablePath: process.env.WK })
  : await chromium.launch({ args: ["--enable-unsafe-swiftshader",
    ...(process.env.GPU ? ["--enable-gpu", "--use-angle=" + process.env.GPU] : [])] });

async function run(width, height) {
  const touch = width < 500;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && /WebGL|shader|THREE|context lost/i.test(message.text())) {
      errors.push(message.text());
    }
  });
  const click = async selector => {
    const control = page.locator(selector);
    if (touch) await control.tap();
    else await control.click();
  };
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 90000 });
  const camera = () => page.evaluate(() => {
    const { x, y, z, range, yaw } = window.island.region.controls;
    return { x, y, z, range, yaw };
  });
  const frame = async name => {
    const sample = await page.evaluate(async () => {
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
      const { active, renderer } = window.island.region;
      const { calls, triangles } = renderer.info.render;
      return { active, calls, triangles, gl: renderer.getContext().getError(),
        fits: document.documentElement.scrollWidth <= innerWidth };
    });
    assert.ok(sample.active && sample.calls && sample.triangles > 1000, name);
    assert.ok(sample.fits, name);
    assert.equal(sample.gl, 0, name);
    assert.ok(Object.values(await camera()).every(Number.isFinite), name);
    if (out) await page.screenshot({ path: join(out, width + "-" + name + ".jpg"), quality: 91 });
  };
  const search = page.locator("#find-place");
  const choose = async (text, title = text) => {
    await search.fill(text);
    const result = page.locator("#region-list button:visible").filter({ hasText: title });
    assert.equal(await result.count(), 1, text);
    if (touch) await result.tap();
    else await result.click();
    assert.equal(await page.locator("#gazetteer").isVisible(), false);
  };

  try {
    await page.goto(url.href);
    await wait(() => document.body.classList.contains("ready") && window.island?.region?.active &&
      document.querySelector("#region-pause").textContent === "Play");
    assert.equal(await page.locator("#company-pins, #names").count(), 0);
    assert.ok(await page.evaluate(() => window.island.state.view.civic.population > 10000));
    const start = await camera();
    await frame("skyline");
    console.log(width, "skyline");

    await click("#firms");
    assert.ok(await page.locator("#region-list button").count() >= 49);
    await search.fill("no such address");
    assert.ok(await page.locator("#list-empty").isVisible());
    await choose("2788 San Tomas");
    const campus = await camera();
    assert.ok(Math.hypot(campus.x - start.x, campus.z - start.z) > 45000);
    await wait(() => {
      const { controls, city } = window.island.region;
      const site = city.offices.sites.find(s => s.o.address.includes("2788 San Tomas"));
      return site && Math.hypot(site.x - controls.x, site.z - controls.z) < 1 &&
        city.offices.boards.get(site.id)?.visible;
    });
    await frame("nvidia");
    for (let i = 0; i < 3; i++) await click("#zoom-in");
    await frame("close");
    const close = await camera();
    assert.ok(close.range > 0 && close.range < campus.range);
    await click("#zoom-in");
    await frame("limit");
    assert.deepEqual(await camera(), close);
    await click("#zoom-out");
    assert.ok((await camera()).range > close.range);

    await click("#places");
    assert.ok(await page.locator("#region-list button").count() > 50);
    await choose("San Francisco Bay", /^San Francisco Bay/);
    await wait(() => document.querySelector("#locality").textContent === "San Francisco Bay");
    assert.ok((await camera()).range > 90000);
    await frame("bay");
    await click("#places");
    await choose("Golden Gate Bridge");
    await frame("bridge");
    const bridge = await camera();
    assert.ok(bridge.x < -6000 && bridge.z < -1000);
    await click("#circle");
    await wait(yaw => window.island.region.controls.yaw > yaw + .01, bridge.yaw);
    if (!touch) {
      await page.keyboard.down("d");
      await wait(({ x, z }) => {
        const c = window.island.region.controls;
        return Math.hypot(c.x - x, c.z - z) > 1 && !c.orbiting;
      }, bridge);
      await page.keyboard.up("d");
    }
    await click("#skyline-home");
    assert.equal((await camera()).range, start.range);
    await click("#glide");
    await wait(({ x, z }) => {
      const c = window.island.region.controls;
      return c.cruising && Math.hypot(c.x - x, c.z - z) > 2;
    }, start);
    await click("#glide");
    assert.equal(await page.evaluate(() => window.island.region.controls.cruising), false);

    await click("#places");
    await choose("Painted Ladies");
    await wait(() => {
      const { controls, city } = window.island.region;
      return city.nearby(controls.x, controls.z, 155).length >= 10;
    });
    await frame("block");
    const kind = touch ? "wildfire" : "quake";
    await click("#hazards");
    await click("#recurring");
    assert.equal(await page.locator("#recurring").isChecked(), false);
    await click(`[data-event="${kind}"]`);
    await wait(kind => window.island.region.events.current?.kind === kind, kind);
    // Retain the incident so completion can be distinguished from cancellation.
    const incident = await page.evaluateHandle(() => window.island.region.events.current);
    await click("#region-speed");
    await click("#region-speed");
    await wait(() => document.querySelector("#region-speed").textContent === "4×");
    await wait(event => event.collapsed > 0, incident);
    await click("#incident");
    await click("#region-pause");
    await wait(() => document.querySelector("#region-pause").textContent === "Play");
    const held = await incident.evaluate(event => event.time);
    await frame(kind);
    assert.equal(await incident.evaluate(event => event.time), held);
    assert.ok(await page.evaluate(() => window.island.region.city.missing.size > 0));
    await click("#region-pause");
    await wait(event => event.sites.some(s => s.phase === "building" && s.progress < 1), incident);
    await frame("crews");
    console.log(width, kind, "rebuilding");
    await wait(event => event.done && !window.island.region.events.current, incident);
    const [collapsed, rebuilt] = await incident.evaluate(event => [event.collapsed, event.rebuilt]);
    await incident.dispose();
    assert.equal(rebuilt, collapsed);
    await click("#region-pause");
    await wait(() => document.querySelector("#region-pause").textContent === "Play");
    assert.equal(await page.evaluate(() => window.island.region.city.missing.size), 0);
    assert.equal(await page.locator("#incident").isVisible(), false);
    await frame("recovered");

    const before = await camera();
    await click("#workshop");
    await page.waitForSelector("#city-life:visible");
    assert.equal(await page.evaluate(() => window.island.region.active), false);
    assert.equal(await page.evaluate(() => window.island.pic.gl.getError()), 0);
    await click("#to-region");
    await wait(() => window.island.region.active);
    await frame("return");
    assert.deepEqual(await camera(), before);
    assert.deepEqual(errors, []);
    console.log(width, kind, rebuilt, "structures recovered, Workshop round trip passed");
  } catch (error) {
    if (out) await page.screenshot({ path: join(out, width + "-failure.jpg") }).catch(() => {});
    console.error(width, errors, await page.evaluate(() => document.body.innerText.slice(0, 550)).catch(() => ""));
    throw error;
  } finally {
    await page.close();
  }
}

// A successful map preload must never hide a failed or pending city worker.
async function startup() {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  const city = /\/cities(?:-[\w-]+)?\.wasm$/;
  let release;
  const deferred = new Promise(resolve => { release = resolve; });
  try {
    await page.route(city, async route => {
      await deferred;
      await route.fulfill({ status: 503, body: "" });
    });
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.island?.region, undefined, {timeout:60000});
    assert.equal(await page.locator("#panorama").isVisible(), false);
    assert.ok(await page.locator("#notice").isVisible());
    release();
    await page.waitForFunction(() => /reload/i.test(document.querySelector("#notice").textContent));
    assert.ok(await page.locator("#notice").isVisible());
    assert.equal(await page.locator("#panorama").isVisible(), false);
    await page.unroute(city);
    // With the worker ready first, an invalid map must leave the player
    // in Workshop with an operable retry.
    await page.route("**/world-data/roads-v1.bin", route => route.fulfill({body:"bad map"}), {times:1});
    await page.reload();
    await page.waitForSelector("body.ready #to-region:enabled",{timeout:60000});
    assert.equal(await page.locator("#panorama").isVisible(),false);
    await page.click("#to-region");
    await page.waitForFunction(() => window.island.region?.active && window.island.state.frames > 0,
      undefined, {timeout:60000});
    console.log("Worker interruption, damaged map, and retry passed");
  } finally {
    release();
    await page.close();
  }
}

try {
  await startup();
  await run(1280, 800);
  await run(320, 568);
} finally {
  await browser.close();
}
