// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { build, rectangle } from "../../apps/web/src/island/region/architecture.ts";
import type { Use } from "../../apps/web/src/island/region/buildings.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { roomActivity, roomCode, roomUniforms, updateRoomLights, venueLight } from "../../apps/web/src/island/region/room-lights.ts";
import { buildLocal } from "../../apps/web/src/island/region/vernacular.ts";

test("projecting Victorian bays share one room per floor and the sash has its own switch",()=>{
  const home=rectangle(52851,0,0,8,16,12);
  home.use="shop";
  home.openLight=.52;
  const code=roomCode(home,"victorian",true);
  for(const detail of [1,2]){
    const b=new Blocks();
    build(b,home,0,"victorian",detail);
    const g=b.geometry(),rows=g.getAttribute("rows"),uv=g.getAttribute("uv"),room=g.getAttribute("roomCode");
    const seed=(i:number)=>Math.round(Math.abs(rows.getX(i))*4096)%256;
    const bays=[0,0,0],sashes=[0,0,0];
    for(let i=0;i<rows.count;i++){
      const row=rows.getX(i);
      if(row<=-1 || row>=0)continue;
      assert.equal(Math.floor(-row*16),7);
      assert.equal(seed(i),seed(0));
      assert.equal(room.getX(i),code);
      const floor=Math.floor(uv.getY(i)),bay=Math.floor(uv.getX(i));
      assert.ok((bay===0 || bay===1) && floor>=0 && floor<3);
      const set=bay?sashes:bays;
      set[floor]=set[floor]!+1;
    }
    assert.deepEqual(bays,[12,12,12]);
    assert.deepEqual(sashes,[0,4,4]);
    g.dispose();
  }
});

test("home, office, civic, and hotel suites keep separate local shifts",()=>{
  assert.ok(roomActivity("office",14,2,0)>.75);
  assert.ok(roomActivity("office",14,6,0)<.2);
  assert.ok(roomActivity("civic",18,3,0)<roomActivity("office",18,3,0));
  assert.ok(roomActivity("residential",20,3,0)>roomActivity("office",20,3,0));
  assert.ok(roomActivity("office",22.5,3,1)>roomActivity("office",22.5,3,-1));
  assert.ok(roomActivity("hotel",23.5,5,0)>roomActivity("residential",23.5,5,0));
  assert.ok(venueLight("hotel",2.4,5)>.4);
  assert.equal(venueLight("shop",2.4,5),0);
  assert.ok(venueLight("shop",8.92,1)<venueLight("shop",9.14,1));
  assert.ok(venueLight("school",10,0)<venueLight("school",10,1));
});

test("switch levels ease through midnight and weekend boundaries and replay after a bad clock",()=>{
  const sample=()=>[...roomUniforms.roomShifts.value,...roomUniforms.venueLights.value.slice(1)];
  updateRoomLights(23.9,5);
  const first=sample();
  updateRoomLights(NaN,0);
  updateRoomLights(16,-1);
  assert.deepEqual(sample(),first);
  let last:number[]=[];
  for(const day of [5,6,0,1])for(let minute=0;minute<1440;minute++){
    updateRoomLights(minute/60,day);
    const values=sample();
    assert.ok(values.every(v=>v>=0 && v<=1));
    if(last.length)assert.ok(values.every((v,i)=>Math.abs(v-last[i]!)<.03));
    last=values;
  }
  updateRoomLights(23.9,5);
  assert.deepEqual(sample(),first);
});

test("a timed shop below an apartment controls the street floor alone on either mesh",()=>{
  const lot=rectangle(311,0,0,22,17,52);
  lot.occupancy="residential";
  lot.use="shop";
  for(const level of [0,.39,1]){
    lot.openLight=level;
    const code=roomCode(lot,"highrise",true);
    assert.equal(code%4,0);
    assert.ok(Math.abs((Math.floor(code/64)-1)/254-level)<.002);
    for(const detail of [0,2])for(const local of [true,false]) {
      const b=new Blocks();
      if(local)buildLocal(b,lot,1,"highrise",detail,undefined,-74,40.71);
      else build(b,lot,1,"highrise",detail);
      const geo=b.geometry(),plan=geo.getAttribute("roomCode");
      assert.ok(plan.array instanceof Uint16Array);
      assert.equal(plan.getX(0),code);
      assert.equal(plan.count,geo.getAttribute("position").count);
      geo.dispose();
    }
  }
  lot.openLight=NaN;
  assert.equal(Math.floor(roomCode(lot,"highrise",true)/64),0);
  lot.occupancy="hotel";
  assert.equal(roomCode(lot,"highrise",false),2);
  const uses:Use[]=["cafe","shop","public","hotel","transit","worship","museum","clinic","school","theatre"];
  updateRoomLights(18.25,4);
  for(const use of uses) {
    const code=roomCode({...lot,use},"apartment",true);
    const tag=Math.floor(code/4)%16;
    assert.ok(Math.abs(roomUniforms.venueLights.value[tag]!-venueLight(use,18.25,4))<1e-6);
  }
});
