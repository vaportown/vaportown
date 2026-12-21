// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run with VAPOR_URL against a production preview. This exercises live map
// requests, so it runs separately from the offline tile properties.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "playwright-core";

const base = new URL(process.env.VAPOR_URL || "http://127.0.0.1:4173");
assert.ok(base.origin === "https://vapor.town" || ["localhost", "127.0.0.1"].includes(base.hostname));
const url = new URL("/world/?map=earth&seed=1&hold=1&size=1024",base);
const out = process.env.OUT_DIR;
if (out) await mkdir(out,{recursive:true});
const browser = process.argv.includes("--webkit")
  ? await webkit.launch({executablePath:process.env.WK})
  : await chromium.launch({args:["--enable-unsafe-swiftshader",
    ...(process.env.GPU ? ["--enable-gpu", "--use-angle="+process.env.GPU] : [])]});

// Closing this page before starting the journey frees both WebGL
// contexts and keeps unfinished imagery requests out of the next page.
async function styleLink(){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  try{
    await page.goto(new URL("/world/?style=oil",base).href,{timeout:90000});
    await page.waitForFunction(()=>document.body.matches(".ready.regional.globe") &&
      window.island?.region?.active,undefined,{timeout:90000});
    assert.equal(await page.locator("#oil").getAttribute("aria-pressed"),"true");
    assert.equal(await page.evaluate(()=>window.island.region.renderer.getContext().getError()),0);
  }finally{await page.close();}
}

async function run(width,height) {
  const touch = width < 500;
  const page = await browser.newPage({viewport:{width,height},hasTouch:touch});
  if(process.argv.includes("--webkit"))page.setDefaultTimeout(90000);
  const errors = [], cells = [];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",m=>{
    if (m.type()==="error" && /WebGL|shader|THREE|context lost/i.test(m.text())) errors.push(m.text());
  });
  page.on("request",r=>{
    const {pathname,searchParams} = new URL(r.url());
    if (pathname === "/api/weather") cells.push([Number(searchParams.get("lat")),Number(searchParams.get("lon"))]);
  });
  const wait = (fn,arg) => page.waitForFunction(fn,arg,{timeout:90000});
  const press = locator => touch ? locator.tap() : locator.click();
  const click = selector => press(page.locator(selector));
  async function frame(name) {
    const sample = await page.evaluate(async ()=>{
      for (let i=0;i<4;i++) await new Promise(requestAnimationFrame);
      const {renderer,controls} = window.island.region;
      const cutOff = Array.from(document.querySelectorAll("#region-camera button,#region-top button,#sky-tools button"))
        .filter(b=>{
          const {top,left,bottom,right,width} = b.getBoundingClientRect();
          return width && (left<0 || top<0 || bottom>innerHeight || right>innerWidth);
        }).map(b=>b.id);
      const controlsBox=document.querySelector(document.body.matches(".globe")?"#earth-tools":"#region-bottom").getBoundingClientRect();
      const credits=document.querySelector("#map-sources").getBoundingClientRect();
      if(credits.left<controlsBox.right && credits.top<controlsBox.bottom)cutOff.push("map-sources");
      return {gl:renderer.getContext().getError(), triangles:renderer.info.render.triangles,cutOff,
        globe:document.body.classList.contains("globe"), fits:document.documentElement.scrollWidth<=innerWidth,
        camera:[controls.x,controls.y,controls.z,controls.range,controls.yaw]};
    });
    assert.equal(sample.gl,0,name);
    assert.deepEqual(sample.cutOff,[],name);
    assert.ok(sample.fits && sample.triangles >= (sample.globe?2:1000),name);
    assert.ok(sample.camera.every(Number.isFinite),name);
    if (out) await page.screenshot({path:join(out,width+"-"+name+".jpg"),quality:91});
    return sample;
  }
  async function choose(text,pattern) {
    await click("#places");
    const input = page.locator("#find-place");
    await input.fill("91, 181");
    await page.locator("#list-empty").waitFor({state:"visible"});
    await input.fill(text);
    await press(page.locator("#region-list button:visible").filter({hasText:pattern}).first());
    await wait(()=>!document.body.matches(".globe") && !document.querySelector("#gazetteer").open);
  }
  async function city(name,lat,lon) {
    await wait(([lat,lon])=>{
      const {city,controls} = window.island.region;
      if (!city.world?.ready || !city.world.chartReady || city.pending) return false;
      const p = city.world.position(controls.x,controls.z);
      return Math.abs(p.lon-lon)<.01 && Math.abs(p.lat-lat)<.01 && city.nearby(controls.x,controls.z,900).length>10;
    },[lat,lon]);
    const counts = await page.evaluate(()=>{
      const {city,controls:{x,z}} = window.island.region;
      const buildings = city.world.buildings.query(x-1100,z-1100,x+1100,z+1100);
      const roads = city.world.roads.query(x-1100,z-1100,x+1100,z+1100);
      return {footprints:buildings.length,named:roads.filter(r=>r.name).length,
        tallest:Math.max(...buildings.map(b=>b.height)),tiers:buildings.filter(b=>b.parts?.length>1).length};
    });
    assert.ok(counts.footprints>80 && counts.named>10,name);
    if (name === "Shanghai") assert.ok(counts.tallest>500 && counts.tiers>0,name);
    console.log(width,name,counts);
    assert.ok(await page.locator("#osm").isVisible());
    if(name==="San Juan") {
      await wait(()=>document.querySelector("#photo-credit").textContent.includes("USGS"));
      const nearby=await page.evaluate(()=>window.island.region.city.world.nearby(0,0,700));
      assert.ok(nearby.some(v=>v.use==="cafe"));
      await click("#places");
      await page.locator("#find-place").fill(nearby.find(v=>v.use==="cafe").name);
      await page.locator("#region-list small").filter({hasText:"m away"}).first().waitFor();
      await click("#list-close");
    }
    await frame(name.toLowerCase());
    await click("#weather");
    await wait(()=>document.querySelector("#weather-menu").open &&
      /°C|unavailable/i.test(document.querySelector("#forecast-status").textContent));
    assert.ok(cells.some(([a,b])=>Math.abs(a-lat)<.15 && Math.abs(b-lon)<.15),name);
    if(name==="San Juan")await wait(()=>!document.querySelector("#tide-status").hidden);
    const slider = page.locator("#forecast-hour");
    if (await slider.isEnabled() && Number(await slider.getAttribute("max"))>=1) {
      await slider.fill("1");
      await wait(()=>document.querySelector("#forecast-date").textContent.includes("+1 h"));
      await click("#weather-current");
      await wait(()=>document.querySelector("#forecast-hour").value==="0");
    }
    await frame(name.toLowerCase()+"-weather");
    await click("#weather-close");
    if(await page.locator("#daylight").isVisible()){
      await click("#daylight");
      await wait(()=>document.querySelector("#daylight").textContent==="Live" &&
        Number(document.querySelector("#forecast-hour").value)>0);
      await frame(name.toLowerCase()+"-day");
      await click("#daylight");
      await wait(()=>document.querySelector("#forecast-hour").value==="0");
    }
  }
  try {
    // Fail the first requested street tile in Shanghai without changing
    // the provider. The other tiles must load and retry must fill the gap.
    let failed;
    if (!touch) await page.route("https://tiles.openfreemap.org/planet/*/14/*/*.pbf",route=>{
      failed = route.request().url();
      return route.fulfill({status:503,body:"",headers:{"access-control-allow-origin":"*"}});
    },{times:1});
    if (!touch) await page.route("https://basemap.nationalmap.gov/**",route=>
      route.fulfill({status:503,headers:{"access-control-allow-origin":"*"},body:""}),{times:1});
    await page.goto(url.href);
    await wait(()=>document.body.matches(".ready.regional.globe") && window.island?.region?.active);
    await frame("globe");
    assert.equal(await page.locator("#oil").getAttribute("aria-pressed"),"false");
    if(touch)await page.emulateMedia({reducedMotion:"reduce"});
    await click("#oil");
    assert.equal(new URL(page.url()).searchParams.get("style"),"oil");
    await frame("oil-globe");
    console.log(width,"globe");
    const ids = await page.locator("[id]").evaluateAll(nodes=>nodes.map(node=>node.id));
    assert.equal(new Set(ids).size,ids.length);
    if (!touch) {
      const center = await page.evaluate(()=>window.island.region.globe.center.lon);
      await page.mouse.move(width/2,height/2);
      await page.mouse.down();
      await page.mouse.move(width/2+48,height/2,{steps:4});
      await page.mouse.up();
      await wait(lon=>window.island.region.globe.center.lon!==lon,center);
      assert.ok(await page.locator("body.globe").count());
    }
    await choose("Shanghai",/Lujiazui/);
    if (!touch) {
      await wait(()=>window.island.region.city.world?.incomplete && !window.island.region.city.world.pending);
      assert.ok(failed);
      await frame("interrupted");
      const retry = page.waitForResponse(r=>r.url()===failed && r.ok(),{timeout:60000});
      await click("#map-status");
      await retry;
    }
    await city("Shanghai",31.235,121.502);
    assert.equal(await page.locator("#oil").getAttribute("aria-pressed"),"true");
    await click("#oil");
    assert.equal(new URL(page.url()).searchParams.get("style"),"natural");
    await frame("natural");
    const range = await page.evaluate(()=>window.island.region.controls.range);
    await click("#zoom-in");
    await wait(r=>window.island.region.controls.range<r,range);
    await frame("closer");
    await click("#zoom-out");
    await wait(r=>window.island.region.controls.range>r*.95,range);
    if (!touch) {
      for (let i=0;i<4;i++) await click("#zoom-out");
      await wait(()=>{
        const {city,controls}=window.island.region;
        return controls.range>4200 && city.world.chartReady && !city.world.pending;
      });
      await frame("overview");
    }
    await click("#globe");
    await wait(()=>document.body.matches(".globe"));
    await frame("return");
    await choose("San Juan",/Old San Juan/);
    await city("San Juan",18.46543,-66.1167);

    assert.equal(await page.locator("#hazards, #incident, #events, [data-event]").count(),0);
    assert.equal(await page.evaluate(()=>"events" in window.island.region),false);
    await click("#region-pause");
    await wait(()=>document.querySelector("#region-pause").textContent==="Pause");
    await frame("playing");
    await click("#region-pause");
    await wait(()=>document.querySelector("#region-pause").textContent==="Play");
    await choose("San Francisco skyline",/^San Francisco skyline/);
    await wait(()=>!window.island.region.city.world && !window.island.region.city.pending);
    await frame("bay");
    assert.ok(await page.locator("#osm").isVisible());
    assert.equal(await page.locator("#firms, #companies").count(),0);
    // A fresh coordinate link must finish loading the Bay survey before
    // the Workshop activates the regional canvas.
    if (!touch) {
      const direct=new URL(url.href);
      direct.searchParams.set("lat","37.77625");
      direct.searchParams.set("lon","-122.4327");
      // Local data is optional. A failed download must not trap the
      // player when zooming out of the district to the globe.
      await page.route("**/world-data/mobility-SanFrancisco.bin",
        route=>route.fulfill({status:503,body:""}),{times:1});
      await page.goto(direct.href);
      await wait(()=>document.body.matches(".regional.ready") && window.island.region.active);
      const {global,x,z}=await page.evaluate(()=>{
        const {controls,city}=window.island.region;
        return {global:!!city.world,x:controls.x,z:controls.z};
      });
      assert.equal(global,false);
      assert.ok(Math.abs(x+2881)<10 && Math.abs(z-2636)<10);
      await frame("direct");
      await wait(()=>document.querySelector("#map-status").textContent.includes("Retry"));
      await page.evaluate(()=>{window.island.region.controls.range=219000;});
      await wait(()=>document.body.matches(".globe"));
      await page.keyboard.press("m");
      await wait(()=>document.querySelector("#gazetteer").open);
      await page.locator("#find-place").fill("San Mateo Bridge");
      await page.locator("#region-list button").first().click();
      await wait(()=>!document.body.matches(".globe") && !document.querySelector("#gazetteer").open);
      assert.ok(await page.evaluate(()=>window.island.region.controls.range===1700));
    }
    // Earth and the Workshop both offer a random choice. Each button must
    // keep its own action when the player switches between the two maps.
    await click("#globe");
    await press(page.getByRole("button",{name:"Surprise me"}));
    await wait(()=>document.body.matches(".regional:not(.globe)") &&
      document.querySelector("#locality").textContent!=="Earth");
    await click("#workshop");
    await click("#atlas");
    const seed=page.locator("#seed");
    await seed.fill("");
    await press(page.getByRole("button",{name:"New seed"}));
    assert.ok(await seed.evaluate(field=>field.checkValidity()));
    assert.equal(await page.locator("body.regional").count(),0);
    assert.deepEqual(errors,[]);
    console.log(width,"Old San Juan to San Francisco");
  } catch (error) {
    if (out) await page.screenshot({path:join(out,width+"-failure.jpg")}).catch(()=>{});
    console.error(width, errors, await page.evaluate(()=>document.body.innerText.slice(0,550)).catch(()=>""));
    throw error;
  } finally {
    await page.close();
  }
}

try {
  await styleLink();
  await run(1280,800);
  await run(320,568);
} finally {
  await browser.close();
}
