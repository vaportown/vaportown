// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { build, rectangle } from "../../apps/web/src/island/region/architecture.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { BuildingLights, roofBeacons } from "../../apps/web/src/island/region/night-buildings.ts";
import { landmarks } from "../../apps/web/src/island/region/landmarks.ts";
import { salesforce, salesforceHeight } from "../../apps/web/src/island/region/skyline.ts";
import { buildLocal } from "../../apps/web/src/island/region/vernacular.ts";

test("markers sit on the highest mapped setback and avoid low roofs",()=>{
  const b=new Blocks(),house=rectangle(4,0,0,50,80,33);
  roofBeacons(b,house,28);
  assert.equal(b.lights.length,0);
  const crown={...rectangle(8,12,-25,12,23,68),base:109};
  house.parts=[crown,{...rectangle(9,0,0,26,36,100),base:0}];
  roofBeacons(b,house,28);
  assert.equal(b.lights.length,2);
  for(const [x,y,z,code] of b.lights) {
    assert.equal(y,205.22);
    assert.equal(Math.abs(x-crown.x),6);
    assert.equal(Math.abs(z-crown.z),11.5);
    assert.ok(code<0 && code===b.lights[0]![3]);
  }
});

test("the Transbay crown keeps its lights at both detail levels",()=>{
  let first:number[][]|undefined;
  for(const detail of [0,2]){
    const b=new Blocks();
    salesforce(b,rectangle(548,0,0,82,76,3),5,detail);
    assert.equal(b.lights.length,4);
    if(first)assert.deepEqual(b.lights,first);
    first=b.lights;
    assert.ok(b.lights.every(([,y])=>Math.abs(y-(5+salesforceHeight+.22))<.001));
    const g=b.geometry(),uv=g.getAttribute("uv");
    let bands=0;
    for(let i=0;i<uv.count;i++)if(uv.getX(i)===-1.5){
      assert.ok(uv.getY(i)>=0 && uv.getY(i)<=1);
      bands++;
    }
    assert.ok(bands>100);
    g.dispose();
  }
});

test("balcony strings stay on the selected rail and leave most units unlit",()=>{
  for(const global of [true,false]){
    const colors=new Set<number>();
    let lit=0;
    for(let id=0;id<128;id++){
      const home=rectangle(id,0,0,12,10,18);
      const draw=(detail:number)=>{
        const b=new Blocks();
        if(global)buildLocal(b,home,0,"apartment",detail,undefined,-74,40.71);
        else build(b,home,0,"apartment",detail);
        return b.lights;
      };
      const lights=draw(2);
      if(!lights.length)continue;
      lit++;
      assert.deepEqual(lights,draw(2));
      assert.equal(draw(0).length,0);
      for(const [x,y,z,code] of lights) {
        assert.ok(Math.abs(x)<6 && y>2 && y<18 && z<=-5.9 && z>=-6);
        colors.add(code);
      }
    }
    assert.ok(lit>6 && lit<110);
    for(const code of [0,1,2])assert.ok(colors.has(code));
  }
});

test("one bounded night draw survives a clock interruption and drops stale tiles",()=>{
  const batch=new BuildingLights();
  landmarks(()=>0,batch);
  batch.setTile(1,[[0,4,0,4],[1,4,0,5]]);
  batch.update(0,1);
  assert.equal(batch.visible,false);
  batch.update(1,2);
  assert.ok(batch.visible);
  assert.equal(batch.geometry.drawRange.count,19);
  const fixtures=batch.geometry.getAttribute("fixture");
  assert.equal(fixtures.getX(18),5);
  batch.update(1,NaN);
  assert.equal(batch.visible,false);
  batch.setTile(1);
  batch.update(1,2);
  assert.equal(batch.geometry.drawRange.count,17);
  batch.setTile("landmarks");
  batch.update(1,2);
  assert.equal(batch.visible,false);
  assert.equal(batch.geometry.drawRange.count,0);
  batch.setTile(3,Array(40000).fill([0,4,0,1]));
  batch.setTile(4,[[16,57,19,-1],[6,5,3,4]]);
  batch.update(1,3);
  assert.equal(batch.geometry.drawRange.count,fixtures.count);
  assert.equal(fixtures.getX(0),-1);
  assert.equal(fixtures.getX(1),4);
  assert.equal(batch.material.depthWrite,false);
  assert.equal(batch.material.depthTest,true);
  batch.material.dispose();
  batch.geometry.dispose();
});
