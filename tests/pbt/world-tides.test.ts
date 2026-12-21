// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { closestGauge, tideURL, parseTides, prediction, Tides } from "../../apps/web/src/island/region/tides.ts";

const start=Date.UTC(2026,11,21),step=360000;
function fixture(){
  return {predictions:Array.from({length:960},(_,i)=>({
    t:new Date(start+i*step).toISOString().slice(0,16).replace("T"," "),
    v:String(Math.round(Math.sin(i*Math.PI/60)*1000)/1000),
  }))};
}
const juan={lat:18.46543,lon:-66.1167};
test("selects a nearby NOAA reference station without extrapolating to other coasts",()=>{
  const gauge=closestGauge(juan)!;
  assert.equal(gauge.id,"9755371");
  assert.ok(gauge.km<5);
  assert.equal(closestGauge({lat:40.706,lon:-73.996})!.id,"8517847");
  assert.equal(closestGauge({lat:31.235,lon:121.502}),undefined);
  const url=new URL(tideURL(gauge.id,start));
  assert.equal(url.searchParams.get("datum"),"MSL");
  assert.equal(url.searchParams.get("end_date"),"20261224");
  assert.throws(()=>tideURL("111&x=7",start));
});
test("interpolates tide predictions at the selected forecast hour and rejects incomplete days",()=>{
  const input=fixture();
  const s=parseTides(input,start)!;
  assert.equal(prediction(s,start-step),undefined);
  assert.equal(prediction(s,start+step*.5)?.meters,s.levels[1]!/2);
  assert.equal(prediction(s,start)?.turn,start+30*step);
  assert.equal(prediction(s,start+30*step)?.rising,false);
  assert.equal(prediction(s,start+48*3600000)?.peak,1);
  for(const v of ["-23","Infinity","0x7","",null]){
    const f=fixture();
    Object.assign(f.predictions[2]!,{v});
    assert.equal(parseTides(f,start),undefined);
  }
  input.predictions[54]!.t=input.predictions[30]!.t;
  assert.equal(parseTides(input,start),undefined);
  assert.equal(parseTides({predictions:[]},start),undefined);
});
test("leaving a coast cancels outstanding predictions and ignores late responses",async t=>{
  let release!:(r:Response)=>void;
  let signal:AbortSignal|undefined;
  t.mock.method(globalThis,"fetch",(_url:string,init:RequestInit)=>{
    signal=init.signal!;
    return new Promise<Response>(resolve=>{release=resolve;});
  });
  const tides=new Tides();
  tides.update(juan,start,.1,start);
  tides.update(juan,start,.1,start+300);
  assert.equal(signal?.aborted,false);
  tides.stop();
  assert.ok(signal?.aborted);
  release(Response.json(fixture()));
  await new Promise<void>(resolve=>setImmediate(resolve));
  assert.equal(tides.update({lat:0,lon:0},start+step*30,.1,start+3000),0);
  assert.equal(tides.description,"");
});
