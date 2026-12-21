// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {test} from "node:test";
import {AdditiveBlending,type InstancedMesh} from "three";
import type {Road} from "../../apps/web/src/island/region/roads.ts";
import {Traffic} from "../../apps/web/src/island/region/streets.ts";
import {VehicleLights,headlight} from "../../apps/web/src/island/region/vehicle-lights.ts";

const street:Road={x1:-90,z1:0,x2:90,z2:0,oneway:1,noWalk:true,name:"Main",kind:"street",width:7,bridge:false};
const ground={height:(x:number,z:number)=>26+.11*x+.05*z};
const setup=()=>new Traffic({query:()=>[street],nearest:()=>street},ground);

test("brake lamps follow deceleration, hold while stopped or paused and release under acceleration",()=>{
  const cars=setup();
  const lights=cars.lights,lamps=cars.children[1] as InstancedMesh;
  let speed=7;
  cars.signals.speed=()=>speed;
  const frame=(time:number,night=1)=>cars.update(0,0,60,time,night);
  const tail=()=>lamps.instanceColor!.getX(1);
  frame(0,0);
  assert.equal(lights.glows.count+lights.pools.count,0);
  frame(.1);
  assert.equal(lights.glows.count,4);
  assert.equal(lights.pools.count,1);
  const cruising=tail(),front=lamps.instanceColor!.getX(0);
  speed=6.8;
  frame(.2);
  const braking=tail();
  assert.ok(braking>cruising*3);
  assert.equal(lamps.instanceColor!.getX(0),front);
  assert.equal(lights.pools.count,2);
  assert.ok(lights.pools.instanceMatrix.getX(0)>0 && lights.pools.instanceMatrix.array[16]!<0);
  speed=0;
  for(const t of [.3,.3,.5,.7,.8]){
    frame(t);
    assert.equal(tail(),braking);
  }
  speed=2;
  frame(.9);
  assert.equal(tail(),cruising);
  assert.equal(lights.pools.count,1);
  cars.reset();
  assert.equal(lights.glows.count+lights.pools.count,0);
});

test("headlights follow both road grade and crossfall and stay attached to the lens",()=>{
  const cars=setup();
  cars.update(0,0,80,.1,1);
  const {glows,pools}=cars.lights;
  const strip=pools.instanceMatrix.array,lamps=cars.children[1] as InstancedMesh;
  for(const t of [0,.5,1])for(const across of [-1.5,0,1.5]){
    const xyz=(n:number)=>strip[12+n]!+t*strip[n]!+across*strip[n+8]!;
    const y=xyz(1)+4*t*(1-t)*strip[6]!;
    assert.ok(Math.abs(y-ground.height(xyz(0),xyz(2))-.21-.047)<.002);
  }
  for(let i=0;i<4;i++){
    const glow=glows.instanceMatrix.array,light=lamps.instanceMatrix.array,j=16*i;
    assert.ok(Math.abs(glow[j+13]!-light[j+13]!)<.002);
    assert.ok((glow[j+12]!-light[j+12]!)*glow[j]!>0);
  }
});

test("glow uploads obey capacity, reject nonfinite samples and skip missing or discontinuous decks",()=>{
  const lamps=new VehicleLights(1);
  lamps.begin(1);
  const {glows,pools}=lamps;
  glows.addLens(NaN,0,0,1,0,1,headlight,1);
  pools.paint(0,0,0,1,0,0,0,1,10,.6,headlight,1,d=>d>5?undefined:2);
  pools.paint(0,0,0,1,0,0,0,1,10,.6,headlight,1,d=>d>5?-10:2);
  assert.equal(glows.count+pools.count,0);
  for(let i=0;i<10;i++){
    glows.addLens(i,2,3,1,0,1,headlight,1);
    pools.paint(i,2,3,1,0,0,0,1,10,.6,headlight,1);
  }
  lamps.finish();
  for(const batch of [glows,pools]){
    assert.equal(batch.count,batch.instanceMatrix.count);
    assert.equal(batch.material.depthTest,true);
    assert.equal(batch.material.depthWrite,false);
    assert.equal(batch.material.blending,AdditiveBlending);
    assert.ok(batch.instanceMatrix.array.every(Number.isFinite));
  }
});
