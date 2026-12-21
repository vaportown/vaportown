// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { test } from "node:test";
import assert from "node:assert/strict";
import fc from "fast-check";
import { Ray, Vector3 } from "three";
import { build, rectangle } from "../../apps/web/src/island/region/architecture.ts";
import type { Building } from "../../apps/web/src/island/region/buildings.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { buildLocal, ecology, localStyle } from "../../apps/web/src/island/region/vernacular.ts";
import { climate } from "../../apps/web/src/island/region/vernacular-climate.ts";

function render(home:Building, lon:number, lat:number, detail=2) {
  const blocks=new Blocks();
  const road={x1:-95,x2:95,z1:-25,z2:-25,kind:"street" as const,width:6,bridge:false,name:""};
  buildLocal(blocks,home,13,localStyle(lon,lat,home),detail,road,lon,lat);
  const geo=blocks.geometry();
  for(const attr of Object.values(geo.attributes)) assert.ok(attr.array.every(Number.isFinite));
  geo.computeBoundingBox();
  return geo;
}

test("climate covers both hemispheres, wraps the date line and distinguishes similar latitudes",()=>{
  assert.equal(climate.length,360);
  for(const row of climate) {
    assert.match(row,/^(?:[a-zA-E]\d*)+$/);
    const cells=row.match(/[a-zA-E]\d*/g)!.reduce((n,run)=>n+(Number(run.slice(1))||1),0);
    assert.equal(cells,720);
  }
  assert.equal(ecology(-66.12,18.46),"tropical"); // San Juan
  assert.equal(ecology(31.24,30.04),"arid"); // Cairo
  assert.equal(ecology(121.47,31.23),"temperate"); // Shanghai
  assert.equal(ecology(37.62,55.75),"boreal"); // Moscow
  assert.equal(ecology(-43.2,-22.9),"tropical"); // Rio
  assert.equal(ecology(0,-90),"polar");
  for(let lat=-90;lat<=90;lat++) assert.equal(ecology(-180,lat),ecology(180,lat));
});

test("surveyed setbacks retain their base elevations at every detail level",()=>{
  const home=rectangle(13,0,0,26,31,158);
  home.parts=[
    {...rectangle(14,0,0,26,31,32),base:0},
    {...rectangle(15,0,0,19,23,120),base:32},
    {...rectangle(16,0,0,6,6,6),base:152},
  ];
  for(const detail of [0,1,2]) {
    const geo=render(home,121.47,31.23,detail);
    assert.equal(geo.boundingBox!.max.y,13+158);
    const levels=new Set<number>();
    const p=geo.getAttribute("position");
    for(let i=0;i<p.count;i++) if (p.getY(i)>=13) levels.add(p.getY(i)-13);
    assert.deepEqual([...levels].sort((a,b)=>a-b),[0,32,152,158]);
    geo.dispose();
  }
});

test("courtyards remain open through the roof, fittings and interior walls",()=>{
  const home=rectangle(31,0,0,24,36,14);
  home.holes=[[-5,-5,-5,5,5,5,5,-5]];
  const geo=render(home,-66,18.4);
  const p=geo.getAttribute("position"), indices=geo.index!;
  const point=(i:number)=>new Vector3().fromBufferAttribute(p,indices.getX(i));
  const hit=(x:number)=>{
    const ray=new Ray(new Vector3(x,100,.2),new Vector3(0,-1,0));
    for(let i=0;i<indices.count;i+=3) {
      if (ray.intersectTriangle(point(i),point(i+1),point(i+2),false,new Vector3())) return true;
    }
    return false;
  };
  assert.ok(hit(-8) && hit(8));
  assert.ok(!hit(0) && !hit(-4) && !hit(4));
  geo.dispose();
});

test("shared footprints acquire different materials and shapes without changing surveyed ground",()=>{
  const home=rectangle(193,0,0,12,18,9);
  const colors=new Set<string>(), shapes=new Set<number>();
  for(const [lon,lat] of [[-66,18.4],[55.3,25.2],[-74,40.7],[121.47,31.2],[2.33,48.86],[-21.94,64.15],[103.82,1.35],[12.5,41.9]] as const) {
    const geo=render(home,lon,lat);
    colors.add(geo.getAttribute("color").array.slice(0,3).join());
    shapes.add(geo.index!.count);
    assert.equal(geo.boundingBox!.min.x,home.minX);
    assert.equal(geo.boundingBox!.max.x,home.maxX);
    assert.equal(geo.boundingBox!.max.z,home.maxZ);
    geo.dispose();
  }
  assert.ok(colors.size>=6 && shapes.size>=4);
});

test("varying lot dimensions, climate and rotation keeps replay deterministic and geometry bounded",()=>{
  fc.assert(fc.property(
    fc.integer({min:1,max:65535}),fc.integer({min:1,max:125}),fc.integer({min:1,max:140}),
    fc.integer({min:1,max:750}),fc.integer({min:-179,max:180}),fc.integer({min:-90,max:90}),
    (id,w,d,h,lon,lat)=>{
      const home=rectangle(id*65539,0,0,w,d,h,Math.cos(id),Math.sin(id));
      const full=render(home,lon,lat), repeat=render(home,lon,lat), far=render(home,lon,lat,0);
      assert.deepEqual(full.getAttribute("position").array,repeat.getAttribute("position").array);
      assert.deepEqual(full.getAttribute("color").array,repeat.getAttribute("color").array);
      assert.ok(full.index!.count<=3600 && far.index!.count<=240);
      assert.ok(full.boundingBox!.max.y>=13+h && far.boundingBox!.max.y>=13+h);
      assert.ok(full.boundingBox!.min.x>=home.minX-1.5 && full.boundingBox!.max.x<=home.maxX+1.5);
      assert.ok(full.boundingBox!.min.z>=home.minZ-1.5 && full.boundingBox!.max.z<=home.maxZ+1.5);
      full.dispose(); repeat.dispose(); far.dispose();
    }), {numRuns:80, seed:954});
});

test("distant towers keep the same window divisions and finishes as the street view",()=>{
  const finishes=new Set<number>(), bays=new Set<number>(), lampSeeds=new Set<number>();
  for(let id=800;id<832;id++) {
    const home=rectangle(id,0,0,16,15,60);
    const near=render(home,-74,40.73), far=render(home,-74,40.73,0);
    const code=-far.getAttribute("rows").getX(0);
    assert.equal(code,-near.getAttribute("rows").getX(0));
    assert.equal(Math.floor(code),near.getAttribute("uv").getY(1));
    assert.equal(far.getAttribute("uv").getX(2),near.getAttribute("uv").getX(2));
    finishes.add(Math.floor((code%1)*16));
    lampSeeds.add((code*4096)%256);
    bays.add(near.getAttribute("uv").getX(2));
    near.dispose(); far.dispose();
  }
  assert.deepEqual(finishes,new Set([3,4,5,6,11,13]));
  assert.ok(lampSeeds.size>24);
  assert.ok(bays.size>=4);

  const blocks=new Blocks();
  build(blocks,rectangle(44,0,0,16,15,60),0,"highrise",2);
  const sf=blocks.geometry();
  const rows=sf.getAttribute("rows").array;
  assert.ok(rows.some(row=>row<0));
  for(const row of rows)if(row<0) assert.ok(finishes.has(Math.floor((-row%1)*16)));
  sf.dispose();
});
