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
      await page.fill("#find", "zzzz");
      assert.match(await page.textContent("#results"), /No matches/);
      await page.fill("#find", "zr");
      await page.press("#find", "Enter");
      assert.equal(await page.textContent("#cast [aria-pressed=true]"), "Zuri");
      await page.selectOption("#pattern", "2");
      await page.click("#share");
      const recipe = new URL(page.url()).hash;
      assert.match(recipe, /^#look=5,4,1,5,108,102,1,2$/);
      await page.reload();
      await page.waitForFunction(() => document.querySelector("#message")?.textContent === "");
      await page.click("#looks");
      assert.equal(await page.inputValue("#pattern"), "2");
      assert.equal(await page.inputValue("#build"), "108");
      await page.evaluate(() => scrollTo(0,0));
      await save("gallery");
      await page.fill("#find", "ctcw");
      await page.press("#find", "Enter");
      assert.equal(await page.inputValue("#move"), "cat");
      for (const id of ["cat", "heels", "hero", "walk", "pulse", "calf", "chair", "table"]) {
        await page.selectOption("#move", id);
        if (id === "chair" || id === "table") {
          assert.ok(await page.isDisabled("#play"));
        } else {
          await page.click("#play");
          await page.waitForFunction(() => Number(document.querySelector("#bend").value) > 5);
          await page.click("#play");
        }
        await page.click("#side");
        await canvas.screenshot({ path: `apps/web/dist/motion-${id}-${width}.png`, timeout: 5000 });
      }
      await page.click("#reset");
      await page.route("**/npc/HSR*.glb", route => route.abort(), { times: 1 });
      await page.click("#references");
      await page.getByText(/Scan unavailable/).waitFor();
      await page.locator("[data-scan]").first().click();
      await page.click("#motions");
      await page.click("#references");
      for (const button of await page.locator("[data-scan]").all()) {
        const id = await button.getAttribute("data-scan");
        await button.click();
        await page.waitForFunction(expected => document.querySelector("#scanStatus").textContent === expected, id);
        if (id === "HSR0081-Body-074") {
          await page.click("#squatPlay");
          await page.waitForFunction(() => Number(document.querySelector("#squatDepth").value) > 18);
          await page.click("#squatPlay");
          await page.click("#front");
          await canvas.focus();
          await page.keyboard.down("Space");
          await page.waitForFunction(() => parseFloat(document.querySelector("#scanDepth").textContent) > .5);
          await page.keyboard.up("Space");
          await page.waitForFunction(() => document.querySelector("#scanDepth").textContent === "0.0 mm");
          await page.locator("#squatDepth").press("End");
          await page.click("#side");
          await canvas.screenshot({path:`apps/web/dist/scan-squat-${width}.png`,timeout:5000});
          for (const move of ["walk","march","pulse","calf","hinge","chair"]) {
            await page.selectOption("#scanMotion",move);
            if (move==="chair") assert.ok(await page.isDisabled("#squatPlay"));
            else {
              await page.click("#squatPlay");
              await page.waitForFunction(()=>Number(document.querySelector("#squatDepth").value)>10);
              await page.click("#squatPlay");
              await page.locator("#squatDepth").press("End");
            }
            await canvas.screenshot({path:`apps/web/dist/scan-${move}-${width}.png`,timeout:5000});
          }
          await page.click('[aria-controls="scanAnatomy"]');
          await page.selectOption("#layer","muscle");
          await page.click("#front");
          await page.waitForFunction(()=>document.querySelector("#knees").textContent.includes("°"));
          await page.evaluate(()=>scrollTo(0,0));
          await save("muscle");
          await page.selectOption("#layer","off");
          await page.click('[aria-controls="scanPlayback"]');
          await page.locator("#scanRange").press("Home");
          assert.equal(await page.textContent("#extent"),"0%");
          await page.selectOption("#scanMotion","walk");
          await page.locator("#scanRange").press("End");
          await page.click("#squatPlay");
          await page.click("#performance summary");
          await page.click("#measure");
          await page.waitForFunction(()=>document.querySelector("#timing").textContent.includes("p95"));
          console.log(width,await page.textContent("#timing"));
          await page.click("#squatPlay");
          await page.selectOption("#scanMotion","squat");
          await page.click('[aria-controls="scanFabric"]');
          await page.selectOption("#support","1");
          await page.click("#front");
          await canvas.scrollIntoViewIfNeeded();
          const bounds=await canvas.boundingBox();
          await page.mouse.move(bounds.x+bounds.width*.535,bounds.y+bounds.height*.58);
          await page.mouse.down();
          await page.waitForFunction(()=>parseFloat(document.querySelector("#fabricDepth").textContent)>1);
          await page.mouse.up();
          await page.waitForFunction(()=>Math.abs(parseFloat(document.querySelector("#fabricDepth").textContent))<.1);
        } else {
          assert.ok(await page.isVisible("#stance"));
          const single = id==="HSR0102-Body-073";
          assert.equal(await page.locator('#scanMotion option[value="walk"]').isDisabled(),single);
          await page.selectOption("#scanMotion",single ? "pulse" : "walk");
          await page.click("#squatPlay");
          await page.waitForFunction(()=>Number(document.querySelector("#squatDepth").value)>15);
          await page.click("#squatPlay");
          await page.click("#side");
          await canvas.screenshot({path:`apps/web/dist/side-${id}-${width}.png`,timeout:5000});
        }
        await page.click("#face");
        await canvas.screenshot({ path: `apps/web/dist/${id}-${width}.png`, timeout: 5000 });
      }
      await page.click("#reset");
      await page.evaluate(() => scrollTo(0, 0));
      if (width === 320) {
        await canvas.scrollIntoViewIfNeeded();
        const rect = await canvas.boundingBox();
        await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height * .39);
        assert.notEqual(await page.textContent("#region"), "Choose a point");
      }
      await page.route("**/npc/legs.bin",route=>route.abort(),{times:1});
      await page.click(".atlas");
      await page.getByText("Retry").click();
      await page.waitForFunction(()=>!document.querySelector("#progress")?.textContent && document.querySelector("#part")?.value);
      assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
      await save("atlas");
      await page.fill("#search","vstmdl");
      assert.equal(await page.inputValue("#part"),"Vastus medialis");
      await page.click('[value="isolate"]');
      await page.click("#zoom");
      await page.locator("#drive").press("End");
      await page.locator("#flex").press("End");
      assert.ok(Math.abs(parseFloat(await page.textContent("#error")))<.1);
      await page.evaluate(()=>scrollTo(0,0));
      await save("isolated");
      await page.check("#palpate");
      const atlas=page.locator("#anatomy");
      await atlas.scrollIntoViewIfNeeded();
      const box=await atlas.boundingBox();
      await page.mouse.move(box.x+box.width*.5,box.y+box.height*.54);
      await page.mouse.down();
      await page.waitForFunction(()=>parseFloat(document.querySelector("#travel").textContent)>1);
      await page.mouse.up();
      await page.waitForFunction(()=>document.querySelector("#travel").textContent==="0.0 mm");
      await page.fill("#search","zzzx");
      assert.ok(await page.isDisabled("#part"));
      await page.click("#reset");
      await page.click("#cycle");
      await page.waitForFunction(()=>Number(document.querySelector("#flex").value)>10);
      await page.click("#cycle");
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
