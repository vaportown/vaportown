// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { rectangle } from "../../apps/web/src/island/region/architecture.ts";
import { RoofGrid, roofUniforms, updateRoofMap } from "../../apps/web/src/island/region/roof-map.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { buildLocal } from "../../apps/web/src/island/region/vernacular.ts";

function read(data:Uint8Array,x:number,z:number) {
  const k=2*(512*z+x);
  return (data[k]!*256+data[k+1]!)/4;
}

test("reflection heights agree with rotated lots at 3 m cell centres, including grid edges",()=>{
  const grid=new RoofGrid(53826,-35637);
  fc.assert(fc.property(
    fc.integer({min:-10,max:1510}),fc.integer({min:-10,max:1510}),
    fc.integer({min:1,max:56}),fc.integer({min:1,max:53}),
    fc.integer({min:1,max:179}),fc.integer({min:1,max:8000}),
    (x,z,w,d,angle,h)=>{
      const u=Math.cos(angle), v=Math.sin(angle);
      grid.cells.fill(0);
      grid.draw(rectangle(1,x+grid.west,z+grid.north,w,d,h,u,v),5.37);
      for(let j=0;j<512;j++) {
        const dz=(j+.5)*3-z;
        if(Math.abs(dz)>42) continue;
        for(let i=0;i<512;i++) {
          const dx=(i+.5)*3-x;
          if(Math.abs(dx)>42) continue;
          const inside=Math.abs(dx*u+dz*v)<w/2 && Math.abs(-dx*v+dz*u)<d/2;
          assert.equal(read(grid.cells,i,j),inside?h+5.25:0);
        }
      }
    }),{seed:301,numRuns:70});
});

test("the highest tier wins regardless of draw order, with a courtyard left open",()=>{
  const grid=new RoofGrid(0,0);
  const block=rectangle(1,30,30,60,60,91);
  block.parts=[
    {...rectangle(2,30,30,60,60,20),base:0,holes:[[18,18,18,42,42,42,42,18]]},
    {...rectangle(3,9,9,15,15,71),base:20},
  ];
  const low=rectangle(4,9,9,15,15,40);
  for(const list of [[block,low],[low,block]]) {
    grid.cells.fill(0);
    for(const h of list) grid.draw(h,3550);
    assert.equal(read(grid.cells,2,2),3641);
    assert.equal(read(grid.cells,17,2),3570);
    assert.equal(read(grid.cells,9,9),0);
    assert.equal(read(grid.cells,20,9),0);
  }
});

test("keep reflections during local tile refreshes but discard them on travel or zooming out",()=>{
  const proj=roofUniforms.roofProjection.value;
  const cells=roofUniforms.roofHeights.value.image.data as Uint8Array;
  let calls=0,h=41,lon=-74;
  const city={
    world:{revision:1,position:()=>({lon,lat:40.73})},
    pending:0,
    nearby(x:number,z:number) {
      calls++;
      return [{home:rectangle(1,x,z,20,20,h),y:1}];
    },
  };
  updateRoofMap(city,0,0,500);
  assert.ok(proj.z>0);
  assert.equal(read(cells,256,256),42);
  updateRoofMap(city,1,0,500,.9);
  assert.equal(roofUniforms.night.value,.9);
  assert.equal(calls,1);
  city.world.revision++;
  city.pending=1;
  updateRoofMap(city,0,0,500);
  assert.ok(proj.z>0);
  assert.equal(calls,1);
  city.pending=0;
  h=128;
  updateRoofMap(city,0,0,500);
  assert.equal(read(cells,256,256),129);
  city.world.revision++;
  lon=121;
  city.pending=1;
  updateRoofMap(city,0,0,500);
  assert.equal(proj.z,0);
  assert.equal(calls,2);
  city.pending=0;
  updateRoofMap(city,-1622,2011,650);
  assert.deepEqual(proj.toArray(),[-1623,2010,1/1536]);
  updateRoofMap(city,-1622,2011,4000);
  assert.equal(proj.z,0);
});

test("uncharted rooftop details leave the surveyed tower height and roof orientation intact",()=>{
  for(let id=0;id<30;id++) {
    const b=new Blocks();
    const tower=rectangle(id,0,0,40,26,480,.6,.8);
    buildLocal(b,tower,5,"highrise",0,undefined,-74,40.73);
    const geo=b.geometry(),p=geo.getAttribute("position");
    const rows=geo.getAttribute("rows"),uv=geo.getAttribute("uv");
    let cap=0;
    for(let k=0;k<p.count;k++) {
      if(rows.getX(k)!==0) continue;
      assert.ok(Math.abs(Math.abs(uv.getX(k))-.6)<1e-6);
      assert.ok(Math.abs(Math.abs(uv.getY(k))-.8)<1e-6);
      assert.equal(p.getY(k),485);
      cap++;
    }
    assert.equal(cap,6);
    geo.dispose();
  }
});
