// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {Vector3} from "three";
import {gunzipSync} from "node:zlib";
import {build, frontage, rectangle, shell, streetDoors} from "../../apps/web/src/island/region/architecture.ts";
import {Buildings, distanceSquared} from "../../apps/web/src/island/region/buildings.ts";
import {Blocks} from "../../apps/web/src/island/region/mesh.ts";
import {fittings, gable, mappedRoof, storeys} from "../../apps/web/src/island/region/roofscape.ts";
import {salesforce, salesforceHeight, towerSite} from "../../apps/web/src/island/region/skyline.ts";
import {mapColor} from "../../apps/web/src/island/region/venues.ts";

test("surveyed roofs keep the same peak and occupied footprint across distance and orientation",()=>{
  for(const a of [0,.26,1.5])for(const detail of [0,2])
    for(const roofShape of ["gabled","hipped","pyramidal","skillion","dome","flat"] as const){
      const h={...rectangle(5,20,42,20,8,15,Math.cos(a),Math.sin(a)),roofShape};
      const b=new Blocks(),f=frontage(h);
      const roof=mappedRoof(b,h,f,20,0xa04021,0xdb8040,0xfddbbb,detail);
      assert.equal(!roof,roofShape==="flat");
      shell(b,h,5,20-(roof?.rise??0),1,2,4,2,h.outline,true,1,h,"cottage",roof?.cover);
      const g=b.geometry();
      const p=g.getAttribute("position"),rows=g.getAttribute("rows");
      const idx=g.index!;
      let area=0,peak=0;
      for(let i=0;i<idx.count;i+=3){
        const l=idx.getX(i),m=idx.getX(i+1),n=idx.getX(i+2);
        if(rows.getX(l)!==(roofShape==="flat"?0:.5))continue;
        const cross=(p.getX(m)-p.getX(l))*(p.getZ(n)-p.getZ(l))-(p.getZ(m)-p.getZ(l))*(p.getX(n)-p.getX(l));
        area+=Math.abs(cross/2);
        peak=Math.max(peak,p.getY(l),p.getY(m),p.getY(n));
      }
      assert.ok(Math.abs(area-160)<.002,roofShape+" "+area);
      assert.equal(peak,20);
      g.dispose();
    }
});

test("a pitched loft never inherits the previous parcel's paint or rooftop machinery",()=>{
  for(const roofShape of ["hipped","dome","pyramidal","skillion"] as const){
    const b=new Blocks();
    b.survey={texture:{value:null},anchor:{value:new Vector3()},uv:(x,z)=>({u:x,v:z})};
    b.paint(rectangle(1,22,8,20,8,10),4);
    const h={...rectangle(2,0,0,22,20,12),roofColor:0x259dc6,roofShape};
    build(b,h,0,"loft",2);
    const g=b.geometry();
    g.computeBoundingBox();
    assert.equal(g.boundingBox!.max.y,12);
    const rows=g.getAttribute("rows"),survey=g.getAttribute("roofSample");
    for(let i=0;i<rows.count;i++)if(rows.getX(i)===.5)assert.equal(survey.getZ(i),0);
    g.dispose();
  }
});

test("a wing ending on the ridge has no collapsed roof triangles",()=>{
  const h=rectangle(4,0,0,20,8,9);
  h.outline=[-10,-4,10,-4,10,0,0,0,0,4,-10,4];
  const b=new Blocks(),f=frontage(h);
  shell(b,h,0,7,1,2,2,3,h.outline,true,0,h,"cottage",gable(b,f,7,2,1,2,3,1));
  const g=b.geometry(),p=g.getAttribute("position"),rows=g.getAttribute("rows");
  let area=0;
  for(let i=0;i<p.count;i++)if(rows.getX(i)===.5){
    const a=p.getX(i+1)-p.getX(i),c=p.getZ(i+1)-p.getZ(i);
    const tri=Math.abs(a*(p.getZ(i+2)-p.getZ(i))-c*(p.getX(i+2)-p.getX(i)))/2;
    assert.ok(tri>0);
    area+=tri;i+=2;
  }
  assert.equal(area,120);
  g.dispose();
});

test("rooftop details stay out of courtyards, and short rooms fall back to plausible divisions",()=>{
  let count=0;
  for(let id=0;id<70;id++){
    const h={...rectangle(id,0,0,24,13,10),holes:[[-2,-2,-2,2,2,2,2,-2]],levels:2};
    assert.equal(storeys(h,10,3.25),2);
    assert.equal(storeys({...h,levels:65},10,3.25),3);
    const b=new Blocks();
    fittings(b,h,10,frontage(h),2,0x563124);
    const g=b.geometry(),p=g.getAttribute("position");
    for(let i=0;i<p.count;i++){
      assert.equal(distanceSquared(h,p.getX(i),p.getZ(i)),0);
      assert.ok(p.getY(i)>=10 && p.getY(i)<12);
      count++;
    }
    g.dispose();
  }
  assert.ok(count>100);
  assert.equal(mapColor(" Silver "),0xc0c0c0);
  assert.equal(mapColor("LightGrey"),mapColor("lightgray"));
});

test("downhill doors follow the street grade and stay off party walls and bridge decks",()=>{
  const home=rectangle(9,0,0,25,10,12);
  const road={name:"Test",kind:"street" as const,x1:-30,z1:-11,x2:30,z2:-11,width:6,bridge:false};
  const mesh=(blocked:boolean,bridge:boolean)=>{
    const b=new Blocks();
    if(blocked)b.neighbors=[home,rectangle(3,0,-7,27,4,6)];
    b.ground=(_x,z)=>10+.8*z;
    streetDoors(b,home,10,{...road,bridge});
    return b.geometry();
  };
  const g=mesh(false,false),p=g.getAttribute("position");
  assert.ok(p.count>80);
  for(let i=0;i<p.count;i++){
    assert.ok(p.getY(i)>5 && p.getY(i)<8.6);
    assert.ok(p.getZ(i)<=-4.9);
  }
  g.dispose();
  for(const t of [mesh(true,false),mesh(false,true)]){
    assert.equal(t.index!.count,0);t.dispose();
  }
});

test("the Transbay crown corrects only the surveyed parcel and reaches 1,070 feet at both resolutions",()=>{
  const raw=readFileSync(new URL("../../apps/web/public/world-data/buildings-v1.bin",import.meta.url));
  const survey=Buildings.decode(new Uint8Array(gunzipSync(raw)).buffer);
  const h=survey.query(272,1132,273,1134).find(towerSite)!;
  assert.equal(h.height,3);
  assert.ok(!towerSite({...h,id:h.id+1}) && !towerSite({...h,x:0}));
  for(const detail of [0,2]){
    const b=new Blocks();
    salesforce(b,h,5,detail);
    const g=b.geometry();
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox!.max.y-5-salesforceHeight)<.001);
    assert.ok(g.getAttribute("position").array.every(Number.isFinite));
    g.dispose();
  }
});
