// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Set VAPOR_URL to a local preview with the NPC assets, then run
// node scripts/npc-scene-cards.mjs to refresh the scene chooser.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { pinnedChromiumLaunchOptions, resolvePinnedBrowserPath } from "./buildlog-browser.cjs";

const url=new URL("/npc/fitness/",process.env.VAPOR_URL);
assert.ok(url.protocol==="http:" && url.hostname==="127.0.0.1");
const path=await resolvePinnedBrowserPath(chromium.executablePath(),["1255"]);
const browser=await chromium.launch({executablePath:path,...pinnedChromiumLaunchOptions()});
console.log(path,browser.version());
let context;
try {
  context=await browser.newContext({reducedMotion:"reduce",viewport:{width:1610,height:827}});
  const page=await context.newPage();
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",m=>{if(m.type()==="error" || /Shader Error|VALIDATE_STATUS|GL_INVALID|GLSL/.test(m.text()))
    errors.push(m.text().slice(0,300));});
  await page.goto(url+"#scene=interview");
  await page.waitForSelector("#scenes:enabled");
  const scenes=await page.locator("#scene-list button").evaluateAll(els=>els.map(b=>b.dataset.scene));
  assert.equal(scenes.length,9);
  const width=480,height=320,tiles=[];
  for(const [i,id] of scenes.entries()) {
    await page.evaluate(id=>{location.hash="scene="+id;},id);
    await page.waitForFunction(index=>{
      if(document.querySelector("main")?.dataset.scene!==index) return false;
      const lighting=document.querySelector("#lighting");
      if(document.querySelector("#status").textContent || !lighting) return false;
      if(lighting.selectedOptions[0].parentElement.tagName==="OPTGROUP" &&
          document.querySelector("#backdrop")?.dataset.ready!==lighting.value) return false;
      return document.querySelector("#set").value==="6";
    },id);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    // A dev server can overlay its diagnostics while the scene keeps
    // drawing. A locator screenshot also captures anything above it.
    assert.equal(await page.locator("vite-error-overlay").count(),0);
    const clear=await page.locator("canvas").evaluate(node=>{
      const {x,y,width,height}=node.getBoundingClientRect();
      return document.elementFromPoint(x+width/2,y+height/2)===node;
    });
    assert.ok(clear,"Scene canvas is covered");
    const canvas=await page.locator("canvas").screenshot();
    assert.equal(await page.locator("vite-error-overlay").count(),0);
    assert.deepEqual(errors,[]);
    const input=await sharp(canvas).resize(width,height,{fit:"cover",position:"centre"}).png().toBuffer();
    tiles.push({input,left:(i%3)*width,top:Math.floor(i/3)*height});
  }
  const sheet=await sharp({create:{width:width*3,height:height*3,channels:3,background:"#e8edea"}})
    .composite(tiles).webp({quality:91,effort:5,smartSubsample:true}).toBuffer();
  writeFileSync(new URL("../apps/web/public/npc/scene-cards.webp",import.meta.url),sheet);
} finally {
  try { await context?.close(); } finally { await browser.close(); }
}
