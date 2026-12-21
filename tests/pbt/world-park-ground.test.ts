// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { gunzipSync } from "node:zlib";
import { project } from "../../apps/web/src/island/region/coordinates.ts";
import { distanceSquared } from "../../apps/web/src/island/region/buildings.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { Neighborhoods, type Park } from "../../apps/web/src/island/region/neighborhoods.ts";
import { dogRun } from "../../apps/web/src/island/region/park-ground.ts";
import type { Road } from "../../apps/web/src/island/region/roads.ts";

const testPark:Park={x:2,z:3,kind:"dog_park",name:"",dog:"",outline:[-9,-7,9,-7,9,7,3,7,3,-2,-1,-2,-1,7,-9,7]};
const terrain={height:(x:number,z:number)=>3+.079*x-.06*z};
const empty={query:()=>[],nearest:()=>undefined};
function build(park:Park,detail=2,ground=terrain,roads:Road[]=[]){
  const b=new Blocks();
  dogRun(b,park,ground,detail,{query:()=>roads,nearest:()=>undefined},empty);
  return b.geometry();
}

test("the granite follows sloping ground and leaves a concave cutout open across zoom levels",()=>{
  for(const detail of [1,2]) {
    const geo=build(testPark,detail);
    const p=geo.getAttribute("position"),rows=geo.getAttribute("rows"),idx=geo.index!;
    let area=0;
    for(let k=0;k<idx.count;k+=3){
      const a=idx.getX(k),c=idx.getX(k+1),d=idx.getX(k+2);
      if(rows.getX(a)!==44)continue;
      const x=p.getX(a),z=p.getZ(a);
      assert.ok(Math.abs(p.getY(a)-terrain.height(x,z)-.038)<.0001);
      assert.equal(distanceSquared(testPark,(x+p.getX(c)+p.getX(d))/3,(z+p.getZ(c)+p.getZ(d))/3),0);
      area+=Math.abs((p.getX(c)-x)*(p.getZ(d)-z)-(p.getX(d)-x)*(p.getZ(c)-z))/2;
    }
    assert.ok(Math.abs(area-(18*14-4*9))<.001,String(area));
    assert.ok(idx.count<30000);
    geo.dispose();
  }
});

test("omit remote tiles, water, other park types, forbidden dog areas, and malformed rings",()=>{
  for(const geo of [build(testPark,0),build(testPark,1,{height:()=>NaN}),build(testPark,2,{height:()=>-.4}),
    build({...testPark,kind:"park"}),build({...testPark,dog:"no"}),build({...testPark,outline:[1,1,1,2,1,3]}),
    build({...testPark,outline:[0,0,4,0,NaN,4]}),build({...testPark,outline:Array(4000).fill(0)})]){
    assert.equal(geo.index!.count,0);
    geo.dispose();
  }
});

test("a street close to one long edge allows a continuous setback and an entry gap",()=>{
  const road:Road={x1:-20,z1:-12.7,x2:20,z2:-12.7,kind:"street",width:8,bridge:false,name:"South"};
  const geo=build(testPark,2,{height:()=>5},[road]);
  const p=geo.getAttribute("position");
  let front=0;
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<5.1)continue;
    assert.ok(p.getZ(i)>-6.85);
    if(p.getZ(i)<-6.38 && p.getY(i)>6)front++;
  }
  assert.ok(front>90);
  geo.dispose();
});

test("Mission Bay retains a bounded low fence and furniture beside the public dog-run polygon",()=>{
  const district=new Neighborhoods();
  const data=JSON.parse(gunzipSync(readFileSync("apps/web/public/world-data/district-SanFrancisco.bin")).toString());
  district.index([[],data[1],[]],project);
  const park=district.parks.find(p=>p.name==="Mission Bay Dog Park")!;
  const geo=build(park,2,{height:()=>3});
  geo.computeBoundingBox();
  assert.ok(geo.boundingBox!.max.y>4.4&&geo.boundingBox!.max.y<4.7);
  assert.ok(geo.index!.count/3>3000&&geo.index!.count/3<14000);
  for(const a of Object.values(geo.attributes))assert.ok(a.array.every(Number.isFinite));
  geo.dispose();
});
