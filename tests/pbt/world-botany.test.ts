// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { tree } from "../../apps/web/src/island/region/botany.ts";
import { gardens, streetTree } from "../../apps/web/src/island/region/gardens.ts";
import { rectangle } from "../../apps/web/src/island/region/architecture.ts";

const climates=[undefined,"arid","temperate","tropical","boreal"] as const;

test("branching, palm blades, and needle whorls share a root and mature height across detail levels",()=>{
  fc.assert(fc.property(fc.constantFrom(...climates),fc.integer({min:0,max:999}),
    fc.integer({min:-62000,max:62000}),fc.integer({min:4,max:22}),fc.boolean(),
    (climate,draw,x,h,street)=>{
      let y:number|undefined;
      for(const detail of [0,1,2]){
        const b=new Blocks();
        tree(b,[x,9,-x],h,detail,climate,draw/1000,draw*.37,street);
        assert.equal(b.leaves,false);
        const geo=b.geometry();
        for(const attr of Object.values(geo.attributes)) assert.ok(attr.array.every(Number.isFinite));
        const uv=geo.getAttribute("uv").array;
        assert.ok(uv.includes(-1) && uv.includes(-2));
        assert.ok(geo.index!.count/3<=[22,80,220][detail]!);
        geo.computeBoundingBox();
        const box=geo.boundingBox!;
        assert.ok(box.min.y<9 && box.max.y>9+h*.69 && box.max.y<9+h*1.45);
        if(y===undefined) y=box.max.y;
        assert.ok(Math.abs(box.max.y-y)<h*.045);
        assert.ok(box.min.x<x && box.max.x>x && box.min.z< -x && box.max.z> -x);
        geo.dispose();
      }
    }));
});

function patch(detail:number,climate:string|undefined,land?:string,ground:(x:number)=>number=()=>8,
  blocked=false,obstacles=false) {
  const b=new Blocks();
  const lots=obstacles?[{home:rectangle(1,48,112,90,224,10),y:8,style:"loft" as const,road:undefined}]:[];
  const roads=obstacles?[{x1:0,x2:224,z1:112,z2:112,width:16,name:"Cross",kind:"street" as const,bridge:false}]:[];
  gardens(b,0,0,224,{height:ground},lots,roads,detail,()=>!blocked,15,climate,()=>land);
  const geo=b.geometry(),p=geo.getAttribute("position");
  const roots=new Set<string>();
  let lastX=Infinity,lastZ=Infinity;
  for(let i=0;i<p.count;i++){
    // Trunks and stems extend into the soil. Tufts only reach 14 cm down.
    if(p.getY(i)>7.6) continue;
    const x=p.getX(i),z=p.getZ(i);
    if(obstacles) assert.ok(x>95 && Math.abs(z-112)>10);
    // The section has three or five sides, always starting on the east.
    // Its diameter stays below two metres and stems are at least 4 m apart.
    if(Math.hypot(x-lastX,z-lastZ)<2) continue;
    lastX=x;lastZ=z;
    roots.add(x+","+z);
  }
  const triangles=geo.index!.count/3;
  geo.dispose();
  return {triangles,roots};
}

test("groves keep planting sites under zoom, respect setbacks, and thin out on dry or exposed ground",()=>{
  const far=patch(0,"temperate","forest"),mid=patch(1,"temperate","forest");
  const near=patch(2,"temperate","forest");
  assert.deepEqual(mid.roots,far.roots);
  assert.deepEqual(near.roots,far.roots);
  assert.deepEqual(near,patch(2,"temperate","forest"));
  assert.ok(near.triangles>mid.triangles && mid.triangles>far.triangles);
  assert.ok(near.triangles<=121*220 && far.triangles<=121*22);
  assert.ok(far.roots.size>patch(0,"temperate","grass").roots.size);
  assert.ok(patch(0,"tropical").roots.size>patch(0,"arid").roots.size);
  const street=patch(2,"temperate","forest",undefined,false,true);
  assert.ok(street.roots.size>0 && street.roots.size<near.roots.size);
  for(const cover of ["paved","farm","sand","pitch"]) assert.equal(patch(2,"tropical",cover).triangles,0);
  for(const field of [()=>0,()=>3600,(x:number)=>x+6])
    assert.equal(patch(2,"temperate","forest",field).triangles,0);
  assert.equal(patch(2,"tropical","forest",()=>8,true).triangles,0);
  assert.equal(patch(2,"polar").triangles,0);
});

test("sidewalk trees respect climate and leave the following street surface unmarked",()=>{
  const shapes=new Set<string>();
  for(const biome of [...climates,"polar"]){
    const b=new Blocks();
    streetTree(b,[6,5,4],.6,2,biome);
    assert.equal(b.leaves,false);
    const geo=b.geometry();
    if(biome==="polar") assert.equal(geo.index!.count,0);
    else shapes.add(geo.index!.count+":"+geo.getAttribute("color").array.slice(-3).join());
    geo.dispose();
  }
  assert.ok(shapes.size>=3);
});

test("the same planting slot takes its shape from the region and keeps its root at each zoom",()=>{
  const canopies=new Set<string>();
  for(const grove of ["coastal","caribbean","eastAsia","pacific","mediterranean"] as const){
    const biome=grove==="caribbean"?"tropical":"temperate";
    for(const k of [.17,.56,.93]){
      let height=0;
      for(const detail of [0,1,2]){
        const b=new Blocks();
        tree(b,[8,12,-30],9,detail,biome,k,.71,false,grove);
        const g=b.geometry();
        g.computeBoundingBox();
        const box=g.boundingBox!;
        assert.ok(g.index!.count/3<=[22,80,220][detail]!);
        assert.ok(box.min.y<12 && box.min.x<8 && box.min.z< -30);
        if(height)assert.ok(Math.abs(box.max.y-height)<.42);
        height=box.max.y;
        if(detail===2 && k===.56)canopies.add(g.index!.count+":"+g.getAttribute("color").array.slice(-3).join());
        g.dispose();
      }
    }
  }
  assert.ok(canopies.size>=4);
});

test("Bay beaches keep their sand clear of planted street trees",()=>{
  const b=new Blocks();
  streetTree(b,[-9954,1,3350],.64,2);
  const g=b.geometry();
  assert.equal(g.index!.count,0);
  g.dispose();
});

test("mapped clearings, bogs, and rain forest use distinct vertical layers",()=>{
  const site=(cover:string,detail:number,lon:number,lat:number)=>{
    const b=new Blocks();
    gardens(b,0,0,224,{height:()=>12},[],[],detail,()=>true,9,"tropical",()=>cover,{lon,lat});
    const g=b.geometry(),p=g.getAttribute("position");
    assert.ok(g.index!.count/3<=121*[22,80,220][detail]!);
    assert.ok(p.array.every(Number.isFinite));
    g.computeBoundingBox();
    const height=g.boundingBox!.max.y-12;
    g.dispose();
    return height;
  };
  for(const level of [0,1,2]){
    const wet=site("forest",level,-60,-3);
    const dry=site("forest",level,29,-24);
    assert.ok(wet>35 && dry<30);
    for(const cover of ["rock","ice"])assert.equal(site(cover,level,-60,-3),-Infinity);
  }
  for(const cover of ["meadow","wetland","scrub","heath"]) {
    const h=site(cover,2,-60,-3);
    assert.ok(h>0 && h<=3);
  }
  assert.ok(site("mangrove",2,-60,-3)>5);
});
