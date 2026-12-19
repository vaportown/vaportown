import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { resolvePinnedBrowserPath, pinnedChromiumLaunchOptions } from "./buildlog-browser.cjs";

const url=new URL("/npc/fitness/",process.env.VAPOR_URL);
const live=url.origin==="https://vapor.town";
assert.ok(live || url.hostname==="127.0.0.1");
const executablePath=await resolvePinnedBrowserPath(chromium.executablePath(),["1255"]);
const browser=await chromium.launch({executablePath,...pinnedChromiumLaunchOptions()});
console.log(executablePath,browser.version());
try {
  for(const width of [1440,320]) {
    const context=await browser.newContext({viewport:{width,height:width===320?740:940},
      reducedMotion:"reduce",hasTouch:width===320});
    try {
      const page=await context.newPage();
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      page.on("console",m=>{if(/Shader Error|VALIDATE_STATUS|GL_INVALID|GLSL/.test(m.text())) errors.push(m.text().slice(0,500));});
      page.setDefaultTimeout(20000);
      const save=async name=>{
        await page.evaluate(()=>scrollTo(0,0));
        await page.waitForTimeout(310);
        await page.screenshot({path:`apps/web/dist/fitness-${name}-${width}.png`,fullPage:true});
      };
      if(!live) {
        await page.route("**/npc/contours.bin",route=>route.fulfill({body:"bad table"}),{times:1});
        await page.route("**/npc/training.bin",route=>route.fulfill({body:"bad body"}),{times:1});
      }
      await page.goto(url.href);
      if(!live) await page.getByRole("button",{name:"Retry"}).click();
      await page.waitForFunction(()=>document.querySelector("#status")?.textContent==="");
      await save("start");
      assert.deepEqual(errors,[]);
      assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
      assert.equal(await page.locator("#cast button").count(),width===320?3:9);
      await page.click('[value="three"]');
      await save("trio");
      await page.check("#sync");
      assert.equal(new Set(await page.locator("#cast small").allTextContents()).size,1);
      await page.uncheck("#sync");
      await page.click('[value="faces"]');
      await save("faces");
      await page.click('[value="3.14"]');
      await save("hair");
      await page.click('#angles button:first-child');
      await page.selectOption("#expression","2");
      await page.selectOption("#style","1");
      await page.selectOption("#top","1");
      await page.selectOption("#bottom","1");
      await page.selectOption("#definition","2");
      await page.selectOption("#footwear","1");
      await page.selectOption("#ratio","2");
      await page.click('[value="one"]');
      await save("jacket");
      await page.click('[value="3.14"]');
      await save("plait");
      await page.click('#angles button:first-child');
      await page.click('[value="face"]');
      await save("portrait");
      await page.selectOption("#eye","2");
      await save("blue");
      await page.click("#next");
      await page.click("#prev");
      assert.equal(await page.inputValue("#eye"),"2");
      await page.click('[value="one"]');
      await page.selectOption("#motion","1");
      await page.locator("#time").press("End");
      if(!live) {
        await page.route("**/npc/legs.bin",route=>route.abort(),{times:1});
        await page.click("#layer");
        await page.getByText(/Atlas unavailable/).waitFor();
      }
      await page.click("#layer");
      await page.waitForFunction(()=>document.querySelector("#layer").getAttribute("aria-pressed")==="true");
      await save("anatomy");
      await page.locator("#time").press("Home");
      await page.evaluate(()=>{const bar=document.querySelector("#time");bar.value="500";bar.dispatchEvent(new Event("input"));});
      await page.click('#angles button:nth-child(2)');
      await save("bend");
      await page.click("#layer");
      await page.click("#reset");
      // Exposed training apparel on women and men.
      await page.selectOption("#top","2");
      await page.selectOption("#bottom","2");
      await page.selectOption("#definition","2");
      await save("bra");
      await page.click('[value="3.14"]');
      await save("bra-back");
      await page.click('#angles button:first-child');
      await page.click(width===320 ? '[value="three"]' : '[value="nine"]');
      await page.selectOption("#people","2");
      const men=["Eli","Kai","Omar","Theo","Ravi","Jon","Max","Sam","Leo"];
      const shown=await page.$$eval("#cast button",list=>list.map(b=>b.firstChild.textContent));
      assert.ok(shown.length && shown.every(name=>men.includes(name)),shown.join());
      await page.click("#cast button:first-child");
      await page.click('[value="one"]');
      assert.equal(await page.locator('#top option[value="2"]').textContent(),"No top");
      assert.ok(await page.locator("#length").isHidden());
      assert.equal(await page.textContent("#athlete"),shown[0]);
      await page.selectOption("#top","2");
      await page.selectOption("#bottom","2");
      await page.selectOption("#definition","2");
      await save("bare");
      await page.click('[value="1.57"]');
      await save("bare-side");
      await page.click('#angles button:first-child');
      await page.click("#reset");
      await page.selectOption("#people","0");
      await page.selectOption("#set","1");
      await page.click('[value="three"]');
      await page.click("#play");
      await page.waitForFunction(()=>Number(document.querySelector("#time").value)>340);
      await page.click("#play");
      await save("motion");
      assert.deepEqual(errors,[]);
      console.log(width,"lineup passed");
    } finally {await context.close();}
  }
} finally {await browser.close();}
