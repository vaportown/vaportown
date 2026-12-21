// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A throwaway context, with the city clock held between commands.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "playwright-core";

const base = new URL(process.env.VAPOR_URL || "http://127.0.0.1:4173");
assert.ok(base.origin === "https://vapor.town" || ["localhost","127.0.0.1"].includes(base.hostname));
const out = process.env.OUT_DIR;
if (out) await mkdir(out, { recursive: true });
const browser = process.argv.includes("--webkit") ? await webkit.launch({ executablePath: process.env.WK }) :
  await chromium.launch({ args: ["--enable-unsafe-swiftshader", ...(process.env.GPU ? ["--enable-gpu", "--use-angle=" + process.env.GPU] : [])] });
try {
  for (const [width, height] of [[1280, 800], [320, 568]]) {
    const errors = [];
    const page = await browser.newPage({ viewport: {width, height}, hasTouch: width < 500 });
    page.on("pageerror", err => { errors.push(err.message); console.error(err.message); });
    const url = new URL("/world/?city=san-francisco&size=1024&hold=1&seed=1", base);
    const ready = () => page.waitForSelector("body.ready #city-life:not([hidden])", { timeout: 60000 });
    const click = selector => page.locator(selector).click({timeout:12000});
    const shot = async name => {
      if (!out) return;
      await page.evaluate(async () => { for (let i=0;i<6;i++) await new Promise(requestAnimationFrame); });
      await page.screenshot({ path: join(out, width+"-"+name+".jpg"), quality: 91 });
    };
    const sample = () => page.evaluate(async () => {
      const { state, send, pic } = window.island;
      state.checked = null;
      send({ t:"check" });
      while (!state.checked) await new Promise(requestAnimationFrame);
      return { ...state.checked, gl:pic.gl.getError(), city:state.view.civic, policy:state.view.policy };
    });
    await page.goto(url.href);
    await ready();
    await shot("open");
    const first = await sample();
    assert.ok(first.city.population > 10000 && first.city.drones >= 64);
    console.log(width, "start", first.city.population, "residents");
    const pins = page.locator("[data-office].visible");
    assert.ok(await pins.count() >= (width < 500 ? 2 : 5));
    await click("#names");
    await page.waitForSelector("#company-pins[hidden]", {state:"attached"});
    await click("#names");
    const chosen = await pins.first().innerText();
    await pins.first().click();
    assert.ok((await page.locator("#focus-card").innerText()).includes(chosen));
    await click("#street");
    await shot("door");
    await click("#stop-shot");
    await page.keyboard.press("c");
    const search = page.locator("#company-search");
    await search.fill("no matching company");
    assert.ok(await page.locator("#no-companies").isVisible());
    assert.ok(await page.locator("#company-tour").isDisabled());
    await search.fill("NVIDIA");
    await click('[data-address="8"]');
    await click("#next-shot");
    assert.match(await page.locator("#focus-card").textContent(), /1455 Third/);
    await click("#stop-shot");
    await click("#companies");
    await search.fill("");
    await click("#company-tour");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#following").isVisible(), false);
    await click("#atlas");
    assert.ok(await page.locator("#neighborhoods option").count() >= 30);
    await click("#neighborhoods button");
    await page.waitForFunction(() => document.getElementById("district").textContent === "Ferry Building");
    await shot("ferry");
    await click("#bay");
    await shot("island");
    assert.match(await page.locator("#focus-card").textContent(), /Reclaimed island/);
    await click("#stop-shot");
    await click("#city-life");
    await shot("follow");
    for (const key of ["colony","taxi","lina","launch","earth"]) {
      await click("[data-track="+key+"]");
      await shot(key);
      if (key === "colony") {
        await click("#next-shot");
        assert.match(await page.locator("#focus-card").textContent(), /Lanterns/);
      }
      await click("#focus-card");
      if (key === "lina") await click("[data-page=flights]");
    }
    await click("[data-page=offices]");
    assert.equal(await page.locator("[data-address]").count(), 34);
    await shot("offices");
    await click('[data-address="9"]');
    await shot("office");
    await click("#next-shot");
    assert.match(await page.locator("#focus-card").textContent(), /1515 Third/);
    await click("#stop-shot");
    assert.deepEqual(await sample(), first);
    await click("#city-life");
    await click("[data-page=policy]");
    await click('[data-tempo="16"]');
    await click("#reserve");
    await page.locator("#fare").focus();
    await page.keyboard.press("ArrowLeft");
    await page.waitForFunction(() => {
      const p = window.island.state.view.policy;
      return p.tempo === 16 && !p.reserve && p.fare === 11;
    });
    await shot("policy");
    const before = await sample();
    await click("#year");
    await page.waitForFunction(() => window.island.state.view.civic.day === 366);
    const year = await sample();
    assert.ok(year.city.births && year.city.deaths && year.city.returns);
    assert.equal(year.drift, 0);
    assert.equal(year.gl, 0);
    await shot("year");
    assert.ok(await page.evaluate(() => window.island.state.view.urban[185] >= 3));
    await page.keyboard.press("Escape");
    await click("#bay");
    await click("#next-shot");
    await shot("lagoon");
    await click("#focus-card");
    await click("[data-page=flights]");
    await shot("service");
    await click("[data-track=earth]");
    await shot("station");
    await click("#stop-shot");
    await click("#save");
    await page.waitForFunction(() => document.querySelector("#toast").textContent.includes("Saved"));
    url.searchParams.set("resume","1");
    await page.goto(url.href);
    await ready();
    assert.deepEqual(await sample(), year);
    await click("#city-life");
    await click("[data-page=policy]");
    await click("#restore-year");
    await page.waitForURL(/undo=1|seed=1$/);
    await ready();
    await page.waitForFunction(() => window.island.state.view.civic.day === 1);
    assert.deepEqual(await sample(), before);
    if (width > 500) {
      await click("#city-life");
      await click("#concert");
      await click("[data-page=flights]");
      await click("#seek");
      await page.waitForFunction(() => window.island.state.view.civic.launches > 0 &&
        document.querySelector("#pause").textContent === "Play", null, { timeout: 90000 });
      const departure = await sample();
      assert.equal(departure.city.launches, 1);
      assert.equal(departure.city.flights.length, 1);
      assert.equal(departure.drift, 0);
      assert.ok(departure.city.events.some(e => e.text.includes("reaches the concert")));
      await shot("departure");
      await click("#stop-shot");
      await click("#save");
      await page.waitForFunction(() => document.querySelector("#toast").textContent.includes("Saved"));
      await page.goto(url.href);
      await ready();
      assert.deepEqual(await sample(), departure);
      await click("#city-life");
      await click("[data-track=tour]");
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("#following").isVisible(), false);
    }
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    console.log(width, year.city.births, "births,", year.city.deaths, "deaths,", year.city.returns, "returns. Replayed, then restored.");
    await page.close();
  }
} finally { await browser.close(); }
