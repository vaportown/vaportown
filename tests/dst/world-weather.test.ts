// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { Forecast } from "../../apps/web/src/island/region/weather.ts";
import { Disaster, physics, structure } from "../../apps/web/src/island/region/hazards.ts";
import { rectangle } from "../../apps/web/src/island/region/architecture.ts";

test("a slow forecast cannot replace the selected city's weather, even if the response ignores cancellation",async t=>{
  const now=Date.now();
  const answer=(lon:number)=>Response.json({v:1,cell:{lon,lat:45},source:"MET Norway",
    hours:Array.from({length:12},(_,i)=>({t:now+i*3600000,temp:10+i,cloud:.5}))});
  const late=Promise.withResolvers<Response>();
  const urls:string[]=[];
  t.mock.method(globalThis,"fetch",async (url:string)=>{
    urls.push(url);
    return urls.length===1?late.promise:answer(180);
  });
  const f=new Forecast();
  for(const lon of [95.02,-179.99]){
    f.update({lat:44.98,lon},now);
    f.update({lat:44.98,lon},now+500);
  }
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.series?.cell.lon,180);
  late.resolve(answer(95));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.series?.cell.lon,180);
  f.update({lat:45,lon:180},now+5000);
  assert.deepEqual(urls,["/api/weather?lat=45&lon=95","/api/weather?lat=45&lon=180"]);
  f.stop();
});

test("the forecast carries heat east under a west wind and rain reduces the same transfer",async()=>{
  await physics();
  const trial=(windFromDeg:number,rainAmount:number)=>{
    const sites=[0,15,28].map((x,i)=>structure({home:rectangle(i+1,x,0,10,10,12),
      style:"victorian",y:3,road:undefined}));
    const event=new Disaster("wildfire",0,0,()=>3,sites,1,{weight:1,cloudCover:0,
      fogAmount:0,snowAmount:0,stormActivity:0,windSpeedMps:10,label:"",windFromDeg,rainAmount});
    try {
      for(let i=0;i<80;i++)event.tick();
      return sites[2]!.heat;
    }finally{event.close();}
  };
  const dry=trial(270,0);
  assert.ok(dry>trial(90,0));
  assert.ok(dry>trial(270,1));
});
