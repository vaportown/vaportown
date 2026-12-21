// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { Lidar } from "../../apps/web/src/island/region/lidar.ts";

const full=(value:number)=>new Float32Array(65536).fill(value);
const signal=new AbortController().signal;
const n=131072;
const lon=(x:number)=>(x/n-.5)*360;
const lat=(y:number)=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;

test("neighbouring surveys join the regional model and each other on publication",async()=>{
  const grid=new Lidar(async(_,x)=>full(x%2?33:21));
  grid.select("usgs");
  const read=(x:number)=>grid.sample(lon(x),lat(50_000.5),18);
  await grid.load(20000,50000,signal);
  assert.equal(read(20000.5),18);
  assert.ok(grid.publish());
  assert.equal(read(20000.5),21);
  assert.ok(Math.abs(read(20001-1e-8)-18)<1e-5);
  assert.equal(read(20001),18);
  await grid.load(20001,50000,signal);
  grid.publish();
  assert.ok(Math.abs(read(20001)-27)<1e-5);
  assert.ok(Math.abs(read(20001-1e-8)-read(20001+1e-8))<.001);
  for(let x=20002;x<20026;x++){
    await grid.load(x,50000,signal);
    grid.publish();
  }
  assert.equal(read(20000.5),18);
  assert.equal(read(20025.5),33);
  grid.select("ahn");
  assert.equal(read(20025.5),18);
});

test("the date line joins the opposite column on the same row",async()=>{
  const grid=new Lidar(async(_,x,y)=>full(y===50000?(x?20:30):42));
  grid.select("usgs");
  for(const y of [49999,50000,50001])for(const x of [0,n-1])await grid.load(x,y,signal);
  grid.publish();
  for(const x of [180,-180,180-1e-10,-180+1e-10])
    assert.ok(Math.abs(grid.sample(x,lat(50000.5),12)-25)<.001);
});

test("a partial shoreline recovers its base in holes and empty tiles",async()=>{
  const grid=new Lidar(async(_,x)=>{
    const data=full(NaN);
    if(x===20000)for(let i=0;i<data.length;i++)if(i%256<128)data[i]=10;
    return data;
  });
  grid.select("usgs");
  await grid.load(20000,50000,signal);
  await grid.load(20001,50000,signal);
  grid.publish();
  const y=lat(50000.5);
  const read=(pixel:number)=>grid.sample(lon(20000+pixel/256),y,2);
  assert.equal(read(108),10);
  assert.equal(read(129),2);
  assert.ok(read(124)>2 && read(124)<10);
  assert.equal(read(260),2);
  assert.equal(grid.credit(lon(20000.7),y),"");
  assert.equal(grid.credit(lon(20000.3),y),"USGS 3DEP");
});

test("a partial survey feathers into a full neighbour across every tile edge",async()=>{
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1]] as const){
    const grid=new Lidar(async(_,x,y)=>{
      const a=full(30);
      if(x===20000+dx && y===50000+dy)for(let i=0;i<a.length;i++){
        const u=i%256,v=i>>8;
        if((!dx || (dx>0?u<5:u>=251)) && (!dy || (dy>0?v<5:v>=251)))a[i]=NaN;
      }
      return a;
    });
    grid.select("usgs");
    await grid.load(20000,50000,signal);
    if(dx && dy){
      await grid.load(20000+dx,50000,signal);
      await grid.load(20000,50000+dy,signal);
    }
    await grid.load(20000+dx,50000+dy,signal);
    grid.publish();
    const read=(d:number)=>grid.sample(lon(20000.5+dx*(.5+d/256)),lat(50000.5+dy*(.5+d/256)),10);
    assert.equal(read(-10),30);
    assert.ok(read(-.5)<14);
    assert.ok(Math.abs(read(.5)-10)<.0001);
    for(let i=-20;i<2;i++)assert.ok(Math.abs(read(i/2)-read(i/2+.5))<4);
  }
});

test("short holes under Dutch buildings interpolate without claiming an observation",async()=>{
  const grid=new Lidar(async()=>{
    const h=full(4);
    for(let i=0;i<256;i++)h.fill(NaN,256*i+112,256*i+139);
    return h;
  });
  grid.select("ahn");
  await grid.load(20000,50000,signal);
  grid.publish();
  const x=lon(20000.5), y=lat(50000.5);
  assert.equal(grid.sample(x,y,18),4);
  assert.equal(grid.credit(x,y),"");
  assert.equal(grid.credit(lon(20000.3),y),"AHN");
});

test("stopping, switching providers, and late completion cannot replace a retry",async()=>{
  const waiting=Promise.withResolvers<Float32Array>();
  const abort=new AbortController();
  let calls=0;
  const grid=new Lidar(async()=>++calls===1?waiting.promise:full(32));
  grid.select("usgs");
  const old=grid.load(100,100,abort.signal);
  abort.abort();
  grid.discard();
  grid.select("hrdem");
  await grid.load(100,100,signal);
  grid.discard();
  assert.equal(grid.publish(),false);
  await grid.load(100,100,signal);
  waiting.resolve(full(8));
  await assert.rejects(old,{name:"AbortError"});
  grid.publish();
  assert.equal(grid.sample(lon(100.5),lat(100.5),9),32);
});
