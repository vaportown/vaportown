import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { resolvePinnedBrowserPath, pinnedChromiumLaunchOptions } from "./buildlog-browser.cjs";

const url = new URL("/npc", process.env.VAPOR_URL);
assert.equal(url.hostname, "127.0.0.1");
const executablePath = await resolvePinnedBrowserPath(chromium.executablePath(), ["1255"]);
const browser = await chromium.launch({ executablePath, ...pinnedChromiumLaunchOptions() });
console.log(executablePath, browser.version());
try {
  for (const width of [1280, 320]) {
    const context = await browser.newContext({ viewport: { width, height: width === 320 ? 740 : 850 }, hasTouch: width === 320 });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on("pageerror", error => errors.push(error));
      page.on("console", message => {
        if (/Shader Error|VALIDATE_STATUS|GL_INVALID/.test(message.text())) errors.push(message.text());
      });
      await page.route("**/npc/athlete.glb", route => route.abort(), { times: 1 });
      await page.goto(url.href);
      await page.getByText("Retry").click();
      await page.waitForFunction(() => document.querySelector("#message")?.textContent === "");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      const canvas = page.locator("#scene");
      const { x, y, width: w, height: h } = await canvas.boundingBox();
      const save = name => page.screenshot({ path: `apps/web/dist/${name}-${width}.png`, fullPage: true });
      await save("npc");
      await page.click("#face");
      await save("detail");
      await page.click("#front");
      await page.mouse.move(x + w / 2, y + h * .39);
      await page.mouse.down();
      await page.waitForFunction(() => parseFloat(document.querySelector("#depth").textContent) > 1);
      assert.equal(await page.textContent("#region"), "Abdomen");
      await save("press");
      await canvas.dispatchEvent("pointercancel", { pointerId: 1, pointerType: "mouse", isPrimary: true });
      await page.waitForFunction(() => Math.abs(parseFloat(document.querySelector("#depth").textContent)) < .1);
      await page.mouse.up();
      await page.waitForFunction(() => document.querySelector("#depth").textContent === "0.0 mm");
      await page.mouse.move(x + 40, y + h / 2);
      await page.mouse.down();
      await page.mouse.move(x + w / 2, y + h / 2, { steps: 8 });
      await page.mouse.up();
      await page.click("#side");
      await page.check("#skeleton");
      await page.locator("#bend").press("End");
      await save("pose");
      for (const movement of ["squat", "raise", "curl"]) {
        await page.selectOption("#move", movement);
        await page.click("#play");
        await page.waitForFunction(() => parseFloat(document.querySelector("#degrees").textContent) > 12);
        await page.click("#play");
        await page.locator("#bend").press("End");
        await save(movement);
        if (movement === "raise") {
          await page.uncheck("#skeleton");
          await page.click("#front");
          assert.equal(await page.textContent("#degrees"), "130°");
          for (const view of ["front", "back"]) {
            await page.click(`#${view}`);
            for (let i = 0; i < 3; i++) await page.click("#in");
            await canvas.screenshot({ path: `apps/web/dist/shoulder-${view}-${width}.png`, timeout: 5000 });
          }
        }
      }
      await page.click("#reset");
      await page.evaluate(() => scrollTo(0, 0));
      if (width === 320) {
        await canvas.scrollIntoViewIfNeeded();
        await page.touchscreen.tap(w / 2, h * .39);
        assert.notEqual(await page.textContent("#region"), "Choose a point");
      }
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
