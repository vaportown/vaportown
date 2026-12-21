// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import type { InstancedMesh } from "three";
import { tangent } from "../../apps/web/src/island/region/coordinates.ts";
import type { District } from "../../apps/web/src/island/region/district-file.ts";
import { localClock } from "../../apps/web/src/island/region/local-time.ts";
import { caution, Mobility } from "../../apps/web/src/island/region/mobility.ts";
import type { Road } from "../../apps/web/src/island/region/roads.ts";
import { Traffic } from "../../apps/web/src/island/region/streets.ts";

const ny={lon:-74.004464,lat:40.712656};
const sf={lon:-122.41,lat:37.78};
const origin=(x:number,z:number)=>({x,z});
const monday=localClock(ny,Date.UTC(2026,11,21,14,30));
const packed=(data:unknown)=>new Response(new Uint8Array(gzipSync(JSON.stringify(data))));
const good=()=>packed([[[5000000,7000000]],[]]);
const turn=()=>new Promise<void>(resolve=>setImmediate(resolve));
async function done(m:Mobility){
  while(m.pending)await turn();
}

test("a failed district request waits for retry before installing the new index",async t=>{
  const m=new Mobility();
  let attempts=0,updates=0;
  t.mock.method(globalThis,"fetch",async (url:string)=>{
    assert.equal(url,"/world-data/mobility-NewYork.bin");
    return ++attempts===1?new Response(null,{status:503}):good();
  });
  const update=()=>m.update(ny,origin,()=>updates++);
  update();
  assert.ok(m.pending);
  await done(m);
  assert.equal(m.failed,true);
  assert.equal(updates,0);
  update();
  assert.equal(attempts,1);
  m.retry();
  assert.equal(m.failed,false);
  update();
  await done(m);
  assert.equal(m.failed,false);
  assert.equal(updates,1);
  assert.equal(attempts,2);
  assert.deepEqual(m.controls(5,7,0).lights,[{x:5,z:7}]);
});

test("gzip, table, and coordinate failures clear any partially indexed signals and paths",async t=>{
  const m=new Mobility();
  const responses=[
    new Response("not gzip"),packed([[]]),
    packed([[[0,0]],[[1,0,[0,0,1,1]],[1,0,[0,0,181000000,0]]]]),
  ];
  t.mock.method(globalThis,"fetch",async()=>responses.shift()!);
  let changed=0;
  for(let i=0;i<3;i++){
    m.update(sf,origin,()=>changed++);
    await done(m);
    assert.ok(m.failed);
    assert.equal(changed,0);
    assert.deepEqual(m.controls(0,0,10),{lights:[],clusters:[]});
    assert.deepEqual(m.paths(0,0,10,monday),[]);
    m.retry();
  }
});

test("switching projections aborts the old download and ignores a late success",async t=>{
  const m=new Mobility();
  let release!:(r:Response)=>void,signal!:AbortSignal;
  const obsolete=new Promise<Response>(resolve=>{release=resolve;});
  t.mock.method(globalThis,"fetch",async(url:string,init:RequestInit)=>{
    if(url.endsWith("NewYork.bin")){
      signal=init.signal!;
      return obsolete;
    }
    return good();
  });
  let changes=0;
  const changed=()=>changes++;
  m.update(ny,origin,changed);
  assert.ok(m.pending);
  m.update(sf,(x,z)=>({x:x+50,z:z+70}),changed);
  assert.equal(signal.aborted,true);
  await done(m);
  const prior=changes;
  release(good());
  await turn();
  assert.equal(changes,prior);
  assert.equal(m.failed,false);
  assert.deepEqual(m.controls(0,0,90).lights,[]);
  assert.deepEqual(m.controls(55,77,0).lights,[{x:55,z:77}]);
  m.update({lon:0,lat:0},origin,changed);
  assert.deepEqual(m.controls(55,77,0).lights,[]);
});

const places:Record<District,typeof ny>={
  NewYork:ny,SanFrancisco:sf,SanJuan:{lon:-66.1,lat:18.46},
  Melbourne:{lon:144.96,lat:-37.81},Shanghai:{lon:121.49,lat:31.23},
};
test("shipped mobility districts load signals, dedicated paths and local traffic rules",async t=>{
  const m=new Mobility();
  t.mock.method(globalThis,"fetch",async(url:string)=>{
    const path=new URL("../../apps/web/public"+url,import.meta.url);
    return new Response(new Uint8Array(readFileSync(path)));
  });
  for(const [name,p] of Object.entries(places)){
    m.update(p,tangent(p.lon,p.lat).project,()=>{});
    await done(m);
    assert.equal(m.failed,false,name);
    const {lights,clusters}=m.controls(0,0,50000);
    assert.ok(lights.length>300,name);
    assert.ok(lights.every(p=>Number.isFinite(p.x+p.z)));
    assert.equal(clusters.length>0,name==="NewYork" || name==="SanFrancisco");
    assert.ok(clusters.every(c=>c.reports>=3));
    const paths=m.paths(0,0,50000,monday);
    assert.ok(paths.some(p=>p.kind==="cycle" && p.oneway),name);
    assert.ok(paths.some(p=>p.kind==="run"),name);
    assert.ok(paths.every(p=>p.left===(name==="Melbourne") && p.surface && p.points.every(Number.isFinite)));
    if(name!=="NewYork")continue;
    const weight=(day:number,hour:number)=>{
      const clock=localClock(ny,Date.UTC(2026,11,day,hour+5,30));
      const lane=m.paths(0,0,5,clock).find(p=>p.kind==="cycle");
      assert.ok(lane?.weight);
      return lane.weight;
    };
    const commute=weight(21,9),night=weight(21,3),weekend=weight(20,9);
    assert.ok(commute>1.7 && commute<=2 && night>=.5 && night<1);
    assert.ok(weekend<commute && weekend>night);
    assert.equal(weekend,weight(19,9));
    assert.equal(commute,weight(21,9));
  }
});

test("caution tapers within 55 metres and slows street traffic without affecting a bridge",()=>{
  const site={x:0,z:0,reports:35};
  assert.equal(caution(0,0,[site]),.7);
  assert.equal(caution(0,0,[site,site]),.7);
  assert.ok(caution(25,0,[site])>.7 && caution(25,0,[site])<1);
  assert.equal(caution(55,0,[site]),1);
  function travel(bridge:boolean,near:boolean){
    const road:Road={x1:-26,z1:0,x2:26,z2:0,kind:"street",name:"Lane",width:8,bridge};
    const live=new Traffic({query:()=>[road],nearest:()=>road},{height:()=>8});
    const m=new Mobility();
    m.controls=()=>({lights:[],clusters:near?[site]:[]});
    live.mobility=m;
    const car=live.children[0] as InstancedMesh;
    live.update(0,0,110,0);
    const start=car.instanceMatrix.array[12]!;
    live.update(0,0,110,.1);
    assert.ok(car.count>0);
    return Math.abs(car.instanceMatrix.array[12]!-start);
  }
  assert.ok(travel(false,true)<travel(false,false));
  assert.equal(travel(true,true),travel(true,false));
});
