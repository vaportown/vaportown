// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { level, pave } from "../../apps/web/src/island/region/road-mesh.ts";
import { RoadNetwork } from "../../apps/web/src/island/region/road-surface.ts";
import type { Road } from "../../apps/web/src/island/region/roads.ts";

function link(x1:number,x2:number,z1=0,z2=0,bridge=true):Road {
  return {x1,x2,z1,z2,bridge,kind:"arterial",width:9,name:""};
}
const water={height:(x:number,z:number)=>x<=0 || x>=340?1.8+z*.04:-3};
const a=link(0,96),b=link(96,170),c=link(170,241),d=link(241,340);
const roads=[link(-75,0,0,0,false),a,b,c,d,link(340,425,0,0,false)];
const source={query:()=>roads,nearest:()=>undefined};

test("a bridge split into four roads has one crown and a single set of supports across tile seams",()=>{
  const all=new RoadNetwork(roads);
  const supports:number[]=[];
  let previous=0;
  for(const r of [a,b,c,d]){
    const path=all.path(r),middle=(r.x1+r.x2)/2;
    const tile=new RoadNetwork([r],source,[middle-8,-8,middle+8,8]).path(r);
    tile.grade!.piers(k=>supports.push(r.x1+k*(r.x2-r.x1)));
    for(let x=r.x1;x<=r.x2;x++){
      const y=level(r,water,x,0,path);
      assert.ok(Math.abs(y-level(r,water,x,0,tile))<1e-8);
      if(x>0)assert.ok(Math.abs(y-previous)<.083, `grade at ${x} m is ${y-previous}`);
      previous=y;
    }
  }
  assert.deepEqual(supports.map(Math.round),Array.from({length:9},(_,i)=>(i+1)*34));
  assert.ok(level(c,water,170,0,all.path(c))>8);
  for(const [r,x] of [[a,0],[d,340]] as const)for(const z of [-4.5,0,4.5])
    assert.equal(level(r,water,x,z,all.path(r)),water.height(x,z)+.21);
});

test("reversing a curved link keeps the same bank, tangent, and off-axis wheel elevation",()=>{
  fc.assert(fc.property(fc.integer({min:-74,max:74}),fc.integer({min:5,max:13}),(angle,width)=>{
    const bend=angle*Math.PI/180;
    const next={...link(100+80*Math.cos(bend),100,80*Math.sin(bend),0),width};
    const r=link(0,100);
    const g=new RoadNetwork([next,r]);
    const left=g.path(r),right=g.path(next);
    for(const p of [left,right]){
      for(let i=0;i<=10;i++)for(const side of [-2,0,2]){
        const f=p.at(i*p.length/10);
        assert.ok(Math.abs(p.fraction(f.x-f.v*side,f.z+f.u*side)-i/10)<1e-6);
      }
    }
    const end=left.at(left.length),start=right.at(right.length);
    assert.ok(Math.abs(end.w-start.w)<1e-8);
    for(const side of [-end.w,0,end.w]){
      const x=end.x-end.v*side,z=end.z+end.u*side;
      assert.ok(Math.abs(level(r,water,x,z,left)-level(next,water,x,z,right))<1e-6);
    }
  }));
});

test("piers reach below water, skip a crossing road, and stay fixed through detail changes",()=>{
  const bridge=link(-170,170),under=link(0,0,-50,50,false);
  const path=new RoadNetwork([bridge,under]).path(bridge);
  const t={height:()=>-.35};
  for(const detail of [0,1,2]){
    const blocks=new Blocks();
    pave(blocks,t,path,detail);
    const g=blocks.geometry(),p=g.getAttribute("position");
    const supports=new Set<number>();
    let rail=false,beam=false,underdeck=false;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      assert.ok(Number.isFinite(x+y+z));
      if(y<0)supports.add(Math.round(x/34)*34);
      if(y>8.3)rail=true;
      if(y>6 && y<6.3 && Math.abs(z)>2.5)beam=true;
      if(y>6.6 && y<6.8 && Math.abs(z)<.01)underdeck=true;
    }
    assert.deepEqual(supports,new Set([-136,-102,-68,-34,34,68,102,136]));
    assert.ok(rail && beam && underdeck);
    g.dispose();
  }
});

test("asphalt edges match the sloped approach at either detail across a width change",()=>{
  const road={...link(-84,0,0,0,false),width:6};
  const span=link(0,126),g=new RoadNetwork([road,span]);
  const ends=(r:Road,detail:number)=>{
    const blocks=new Blocks();
    pave(blocks,water,g.path(r),detail);
    const mesh=blocks.geometry(),p=mesh.getAttribute("position"),rows=mesh.getAttribute("rows");
    const result=new Set<string>();
    for(let i=0;i<p.count;i++)if(p.getX(i)===0 && Math.floor(rows.getX(i)/32)===2 && p.getZ(i)!==0)
      result.add([p.getY(i),p.getZ(i)].join(" "));
    mesh.dispose();
    return result;
  };
  for(const k of [0,1,2]){
    const points=ends(road,k);
    assert.equal(points.size,2);
    assert.deepEqual(ends(span,2-k),points);
  }
});
