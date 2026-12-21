// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { build, core, frontage, rectangle } from "../../apps/web/src/island/region/architecture.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { rooftop } from "../../apps/web/src/island/region/rooftops.ts";
import { buildLocal } from "../../apps/web/src/island/region/vernacular.ts";

test("a neighboring footprint closes a party wall at every zoom",()=>{
  const house=rectangle(1,0,0,20,20,12);
  const next=rectangle(2,20.25,0,20,20,13);
  for(const local of [true,false])for(const detail of [0,1,2]){
    const b=new Blocks();
    b.neighbors=[house,next];
    if(local)buildLocal(b,house,0,"apartment",detail,undefined,-66,18.45);
    else build(b,house,0,"apartment",detail);
    const geo=b.geometry(),rows=geo.getAttribute("rows");
    const finish=(k:number)=>Math.floor((-rows.getX(k)%1)*16);
    assert.ok([8,9].includes(finish(8)));
    assert.ok(![8,9].includes(finish(0)));
    geo.dispose();
  }
});

test("roof imagery samples follow mapped wall and roof color precedence",()=>{
  for(const local of [true,false])for(const mapped of [false,true]){
    const house=rectangle(32,11,13,16,19,39);
    if(mapped){house.wallColor=0x00ff00;house.roofColor=0xff0000;}
    const b=new Blocks();
    b.survey={texture:{value:null},anchor:{value:new Vector3()},uv:(x,z)=>({u:x,v:z})};
    if(local)buildLocal(b,house,0,"highrise",0,undefined,-74,40);
    else build(b,house,0,"highrise",0);
    const geo=b.geometry(),p=geo.getAttribute("roofSample"),color=geo.getAttribute("color");
    for(const i of [0,32]){
      assert.equal(p.getZ(i)>0,!mapped);
      if(!mapped)assert.deepEqual([p.getX(i),p.getY(i)],[11,13]);
      else assert.deepEqual([color.getX(i),color.getY(i),color.getZ(i)],i===0?[0,1,0]:[1,0,0]);
    }
    geo.dispose();
  }
});

test("roof terraces leave a walkable circle between fixtures and stay inside rotated lots",()=>{
  let used=0;
  for(let i=0;i<80;i++){
    const h=rectangle(i,8,5,9+i%24,9+i%16,16,Math.cos(i),Math.sin(i));
    const b=new Blocks();
    rooftop(b,h,18,"apartment",2,core(h),frontage(h),0xddeede,"coral");
    const t=b.terraces[0];
    if(!t)continue;
    used++;
    const g=b.geometry(),p=g.getAttribute("position");
    assert.ok(t.radius>=1.2 && t.y===18.1);
    for(let k=0;k<p.count;k++){
      const dx=p.getX(k)-t.x,dz=p.getZ(k)-t.z;
      const d=Math.hypot(dx,dz);
      assert.ok(d<core(h));
      if(p.getY(k)>t.y+.02 && p.getY(k)<t.y+2.3)assert.ok(d>=t.radius);
    }
    g.dispose();
    const blocked=new Blocks();
    blocked.neighbors=[rectangle(999,h.x,h.z,11,11,90)];
    assert.equal(rooftop(blocked,h,18,"apartment",2,core(h),frontage(h),0xddeede,"coral"),false);
    assert.equal(blocked.terraces.length,0);
  }
  assert.ok(used>=40);
});
