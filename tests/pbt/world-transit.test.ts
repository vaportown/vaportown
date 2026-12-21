// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import type {InstancedMesh} from "three";
import {deckHeight} from "../../apps/web/src/island/region/landmarks.ts";
import {parseSchedule} from "../../apps/web/src/island/region/transit-schedule.ts";
import {Transit} from "../../apps/web/src/island/region/transit.ts";

const zip=readFileSync(new URL("../../apps/web/public/world-data/transit-sf-v1.bin",import.meta.url));
const raw=gunzipSync(zip).toString();
const morning=Date.parse("2026-12-21T17:00:00Z");
test("the SF schedule has daytime buses across the city, overnight trips and a labelled fallback week",()=>{
  const table=parseSchedule(raw);
  assert.ok(zip.length<850000);
  assert.equal(table.first,"2026-08-29");
  assert.equal(table.end,"2027-01-15");
  const all=table.around(0,0,20000,morning);
  assert.ok(all.length>=190);
  assert.ok(new Set(all.map(p=>p.label)).size>30);
  assert.ok(all.every(p=>Number.isFinite(p.x+p.z) && Math.abs(Math.hypot(p.u,p.v)-1)<1e-6));
  assert.ok(table.around(0,1150,850,morning).length>=10);
  const night=table.around(0,0,20000,morning-8*3600000);
  assert.ok(night.length>0 && night.length<all.length/2);
  assert.equal(table.replay,false);
  assert.ok(table.around(0,0,20000,morning+365*86400000).length>0);
  assert.equal(table.replay,true);
});

test("24-hour departures survive midnight and wait at the stop before turning",()=>{
  const fixture={start:"2026-12-01",days:[0,...Array(21).fill(1)],
    paths:[["7",[0,0,0,1000,0,1000,1000,1000,2000]]],
    profiles:[[0,0,0,0,1000,25,35,2000,60,60]],departures:[[86400,0],[]]};
  const t=parseSchedule(JSON.stringify(fixture));
  const at=(s:number)=>t.around(0,0,300,Date.parse("2026-12-02T08:00:00Z")+s*1000);
  assert.equal(at(-1).length,0);
  assert.equal(at(10)[0]?.u,1);
  assert.equal(at(10)[0]?.braking,false);
  assert.equal(at(23)[0]?.braking,true);
  assert.equal(at(23)[0]?.doors,false);
  assert.deepEqual(at(25),at(33));
  assert.equal(at(33)[0]?.doors,true);
  assert.equal(at(33)[0]?.braking,true);
  assert.equal(at(46)[0]?.v,1);
  assert.equal(at(46)[0]?.braking,false);
  assert.equal(at(60).length,0);
  fixture.profiles[0]![4]=3000;
  assert.throws(()=>parseSchedule(JSON.stringify(fixture)),/Invalid transit/);
  assert.throws(()=>parseSchedule(raw.slice(0,400)));
});

test("cancelled transit downloads cannot populate another view and bus batches stay bounded",async t=>{
  const layer=new Transit({height:()=>4});
  let finish!:(r:Response)=>void;
  t.mock.method(globalThis,"fetch",()=>new Promise<Response>(resolve=>{finish=resolve;}));
  const response=()=>new Response(new Uint8Array(zip));
  const start=()=>layer.update(0,1150,600,morning);
  const first=start();
  layer.stop();finish(response());await first;
  assert.equal(layer.busCount,0);
  assert.equal(layer.description,"");
  const second=start();finish(response());await second;
  start();
  assert.ok(layer.busCount>0 && layer.busCount<=48);
  for(const m of layer.children as InstancedMesh[]){
    assert.ok(m.count>0 && m.count<=m.instanceMatrix.count);
    assert.ok(m.instanceMatrix.array.every(Number.isFinite));
  }
  assert.equal(layer.lights.glows.count,0);
  layer.update(0,1150,600,morning,1);
  assert.equal(layer.lights.glows.count,layer.busCount*4);
  assert.ok(layer.lights.pools.count>=layer.busCount && layer.lights.pools.count<=layer.busCount*2);
  layer.update(0,0,2000,morning);
  assert.equal(layer.lights.glows.count+layer.lights.pools.count,0);
  assert.equal(layer.busCount,0);
  assert.equal(layer.visible,false);
});

test("Route 25 rides the Bay Bridge at deck height and skips gaps over open water",async t=>{
  const schedule=parseSchedule(raw);
  const layer=new Transit({height:()=>-3});
  t.mock.method(globalThis,"fetch",async()=>new Response(new Uint8Array(zip)));
  const route=(x:number,z:number,time:number)=>{
    const buses=schedule.around(x,z,140,time);
    assert.equal(buses.length,1);
    assert.equal(buses[0]!.label,"25");
    return buses[0]!;
  };
  const gapTime=morning-50000;
  const gap=route(2490,-435,gapTime);
  assert.equal(deckHeight("Bay Bridge",gap.x,gap.z),undefined);
  await layer.update(gap.x,gap.z,30,gapTime);
  layer.update(gap.x,gap.z,30,gapTime);
  assert.equal(layer.busCount,0);
  layer.deck=x=>x<=gap.x+1?45:undefined;
  layer.update(gap.x,gap.z,30,gapTime);
  assert.equal(layer.busCount,0);
  assert.ok((layer.children as InstancedMesh[]).every(m=>m.count===0));

  layer.deck=()=>undefined;
  const flat=route(2094.757,30.034,morning);
  assert.equal(deckHeight("Bay Bridge",flat.x,flat.z),75);
  const incline=route(1304,960,morning+100000);
  for(const [b,time] of [[flat,morning],[incline,morning+100000]] as const){
    layer.update(b.x,b.z,30,time);
    assert.equal(layer.busCount,1);
    const wheels=layer.children[1] as InstancedMesh;
    assert.equal(wheels.count,8);
    for(let i=0;i<wheels.count;i+=2){
      const k=16*i;
      const a=wheels.instanceMatrix.array;
      const deck=deckHeight("Bay Bridge",a[k+12]!,a[k+14]!);
      assert.ok(deck!==undefined && Math.abs(a[k+13]!-.49-deck)<.03);
    }
  }
  layer.update(gap.x,gap.z,30,gapTime);
  assert.equal(layer.busCount,0);
  assert.ok((layer.children as InstancedMesh[]).every(m=>m.count===0));
});
