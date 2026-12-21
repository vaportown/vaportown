// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// One disposable browser context. Exercise a save across a city switch.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "playwright-core";

const base = new URL(process.env.VAPOR_URL || "http://127.0.0.1:4173");
assert.ok(base.origin === "https://vapor.town" || ["localhost","127.0.0.1"].includes(base.hostname));
const out = process.env.OUT_DIR;
if (out) await mkdir(out, { recursive: true });
const kit = process.argv.includes("--webkit");
const browser = kit ? await webkit.launch({ executablePath: process.env.WK }) :
  await chromium.launch({ args: ["--enable-unsafe-swiftshader", ...(process.env.GPU ? [`--use-angle=${process.env.GPU}`, "--enable-gpu"] : [])] });
try {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const errors = [];
  const open = async (city, width, height, size) => {
    const page = await ctx.newPage();
    page.on("pageerror", err => errors.push(err.message));
    await page.setViewportSize({ width, height });
    await page.goto(new URL(`/world/?city=${city}&map=workshop&size=${size}&seed=1&hold=1`,base).href);
    await page.waitForSelector("body.ready", { timeout: 60000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    return page;
  };
  const shot = async (p, name) => {
    if (!out) return;
    await p.evaluate(async () => { for (let i=0;i<12;i++) await new Promise(requestAnimationFrame); });
    await p.screenshot({ path: join(out,name+".jpg"), quality:93 });
  };
  const sample = p => p.evaluate(async () => {
    const { state,send } = window.island;
    state.checked = null;
    send({ t:"check" });
    while (!state.checked) await new Promise(requestAnimationFrame);
    return { ...state.checked, report:[...state.view.urban], routes:[...state.view.survey.slice(8,16)] };
  });
  const tick = async (p, n) => {
    const start = await p.evaluate(n => {
      window.island.send({ t:"ticks",n });
      return window.island.state.view.stat[0];
    }, n);
    await p.waitForFunction(end => window.island.state.view.stat[0] === end, start+n);
  };
  for (const [city, width, height, size] of [
    ["shanghai", 1280, 740, 2048], ["new-york", 1140, 650, 1024],
    ["san-francisco", 390, 844, 1024], ["san-juan", 320, 640, 1024],
  ]) {
    const p = await open(city,width,height,size);
    const start = await sample(p);
    assert.equal(start.drift,0);
    assert.equal(start.routes[2],start.routes[3]);
    assert.equal(start.routes[7],9);
    assert.ok(start.report[1]>0);
    await shot(p,city);
    await p.locator("#worksite").click();
    await tick(p,60);
    await shot(p,city+"-rig");
    await tick(p,45);
    const after = await sample(p);
    assert.ok(after.report[0]>0);
    assert.equal(after.drift,0);
    assert.notEqual(after.digest,start.digest);
    await p.locator("#atlas").click();
    assert.equal(await p.locator("[data-district]").count(),9);
    assert.equal(await p.locator("[data-landmark]").count(),3);
    await p.locator('[data-landmark="0"]').click();
    await shot(p,city+"-landmark");
    console.log(city, size, after.report.slice(0,8));
    if (city==="new-york") {
      await p.locator("#save").click();
      await p.waitForFunction(() => localStorage.getItem("vapor.island.1.10.1.city.2"));
      await p.locator("#atlas").click();
      await p.locator('[data-city="san-juan"]').click();
      assert.ok(await p.locator("#resume").isDisabled());
      await Promise.all([p.waitForURL(/city=san-juan/), p.locator("#sail button[type=submit]").click()]);
      await p.waitForSelector("body.ready");
      await p.locator("#atlas").click();
      await p.locator('[data-city="new-york"]').click();
      await Promise.all([p.waitForURL(/resume=1/),p.locator("#resume").click()]);
      await p.waitForSelector("body.ready");
      assert.deepEqual(await sample(p),after);
    }
    await p.close();
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
