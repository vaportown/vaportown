// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { test } from "node:test";
import fc from "fast-check";
import * as THREE from "three";
import { Mobility } from "../../apps/web/src/island/region/mobility.ts";
import { Blocks } from "../../apps/web/src/island/region/mesh.ts";
import { RoadNetwork } from "../../apps/web/src/island/region/road-surface.ts";
import { street, Traffic } from "../../apps/web/src/island/region/streets.ts";
import { project } from "../../apps/web/src/island/region/coordinates.ts";
import { Roads, type Road } from "../../apps/web/src/island/region/roads.ts";

// The app and test runner can load different module builds of Three.
const instanced=(mesh:THREE.Object3D):mesh is THREE.InstancedMesh=>
  (mesh as THREE.InstancedMesh).isInstancedMesh===true;

const ground = {height:(x:number,z:number) => 50+.1*x-.04*z};
function road(x1:number,z1:number,x2:number,z2:number):Road {
  return {x1,z1,x2,z2,name:"Summit",width:9,bridge:false,kind:"arterial"};
}

test("a banked hairpin has shared asphalt and curb vertices even on short, reversed links", () => {
  const points = Array.from({length:9},(_,i) => [23*Math.sin(i*Math.PI/8),-23*Math.cos(i*Math.PI/8)] as const);
  const roads = points.slice(1).map(([x,z],i) => {
    const [a,b] = points[i]!;
    return x>a ? road(a,b,x,z) : road(x,z,a,b);
  });
  const source = {query:()=>roads,nearest:()=>undefined};
  for (const detail of [2,1,0]) {
    let previous = new Set<string>();
    for (const r of roads) {
      const b = new Blocks();
      street(b,r,ground,detail,new THREE.Group(),source);
      const position = b.geometry().getAttribute("position");
      const points = new Set<string>();
      for (let i=0;i<position.count;i++) {
        const xyz = [position.getX(i),position.getY(i),position.getZ(i)];
        assert.ok(xyz.every(Number.isFinite));
        points.add(xyz.map(a=>Math.round(a*1000)).join(","));
      }
      if (previous.size) {
        const common = [...points].filter(p=>previous.has(p));
        assert.ok(common.length >= (detail ? 7 : 2), `${common.length} shared vertices at detail ${detail}`);
      }
      previous = points;
    }
  }
});

test("fillets have a common tangent across LOD, direction, width and tile changes", () => {
  fc.assert(fc.property(fc.integer({min:1,max:80}),fc.boolean(),fc.integer({min:8,max:13}),
    (angle,positive,width)=>{
      const rad=angle*Math.PI/180*(positive?1:-1);
      const a=road(-196,0,0,0), b={...road(0,0,55*Math.cos(rad),55*Math.sin(rad)),width};
      const source={query:()=>[a,b],nearest:()=>undefined};
      const west=new RoadNetwork([a],source,[-225,-48,-48,48]).path(a);
      const east=new RoadNetwork([b,a]).path(b);
      const end=west.at(west.length), start=east.at(0);
      for(const k of ["x","z","u","v","w"] as const) assert.ok(Math.abs(start[k]-end[k])<1e-8);
      assert.ok(Math.abs(end.u-Math.cos(rad/2))<1e-8);
      assert.ok(Math.abs(end.v-Math.sin(rad/2))<1e-8);
      for(const path of [east,west]) for(const detail of [0,1,2]) {
        const samples=path.samples(detail);
        assert.equal(samples[0],0);
        assert.equal(samples.at(-1),path.length);
        assert.ok(samples.every((x,i)=>i===0 || x>samples[i-1]!));
      }
    }));
});

test("through roads split at a ground junction and stay intact under bridges", () => {
  const a=road(-45,0,45,0), b={...road(0,-50,0,52),name:"Park"};
  const bridge={...road(-5,-43,-5,37),bridge:true};
  const network=new RoadNetwork([a,b,bridge]);
  assert.equal(network.sections(bridge).length,1);
  assert.equal(network.sections(a).length,2);
  assert.equal(network.sections(b).length,2);
  const block=new Blocks();
  const signs=new THREE.Group();
  for(const link of [a,b]) street(block,link,ground,2,signs,undefined,undefined,network);
  const geo=block.geometry(),rows=geo.getAttribute("rows"),xyz=geo.getAttribute("position");
  let zebra=0;
  for(let i=0;i<rows.count;i++) {
    const style=Math.floor(rows.getX(i)/32);
    if(style===5) zebra++;
    if(style===4 || style===2 || style===5) {
      assert.ok(Math.hypot(xyz.getX(i),xyz.getZ(i))>4.5);
    }
  }
  assert.ok(zebra>=4*4);
});

test("a degenerate road never produces invalid positions or unbounded traffic", () => {
  const bad=road(0,0,0,0), block=new Blocks();
  street(block,bad,ground,2,new THREE.Group());
  assert.equal(block.geometry().getAttribute("position").count,0);
  const roads=[bad,road(-65,0,0,0),road(0,0,18,12),road(-7,29,18,12)];
  const live=new Traffic({query:()=>roads,nearest:()=>undefined},ground);
  live.mobility=new Mobility();
  live.mobility.controls=()=>({lights:[{x:-30,z:0}],clusters:[]});
  let sawSignal=false;
  for(let i=0;i<120;i++) {
    live.update(0,0,150,i/8,i/120);
    live.traverse(mesh=>{
      if(!instanced(mesh))return;
      if(mesh.parent===live.signals && mesh.count>0)sawSignal=true;
      assert.ok(mesh.count<=mesh.instanceMatrix.count);
      assert.ok(mesh.instanceMatrix.array.subarray(0,16*mesh.count).every(Number.isFinite));
    });
  }
  assert.ok(sawSignal);
  live.reset();
  live.traverse(mesh=>{
    if(instanced(mesh))assert.equal(mesh.count,0);
  });
});

test("the surveyed Lombard switchbacks keep their branch points and fit a single lane", () => {
  const packed=readFileSync(new URL("../../apps/web/public/world-data/roads-v1.bin",import.meta.url));
  const roads=Roads.decode(new Uint8Array(gunzipSync(packed)).buffer);
  const {x,z}=project(-122.4189,37.80213);
  const streets=roads.query(x-100,z-60,x+100,z+60);
  const original=structuredClone(streets);
  const graph=new RoadNetwork(streets);
  const chain=streets.filter(r=>r.name==="Lombard St" && r.x2-r.x1<30)
    .flatMap(r=>graph.sections(r)).sort((a,b)=>a.x1-b.x1);
  assert.deepEqual(streets,original);
  assert.ok(chain.length>8 && chain.every(r=>r.width>=3 && r.width<=4.2));
  let turns=0;
  for(let i=1;i<chain.length;i++) {
    const previous=graph.path(chain[i-1]!), current=graph.path(chain[i]!);
    const a=previous.at(previous.length), b=current.at(0);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1e-6);
    if(current.start.trim) {
      assert.equal(current.start.cross?.name,"Montclair Ter");
    } else {
      assert.ok(current.start.radius>3);
      assert.ok(Math.hypot(a.u-b.u,a.v-b.v)<1e-6);
      turns++;
    }
  }
  assert.ok(turns>=8);
});

test("a narrow lane carries a car downhill on the road grade with paired night lamps", () => {
  const r:Road={...road(0,9,70,9),kind:"street",width:3.8};
  const traffic=new Traffic({query:()=>[r],nearest:()=>r},ground);
  const bodies=traffic.children[0] as THREE.InstancedMesh;
  const lamps=traffic.children[1] as THREE.InstancedMesh<THREE.BoxGeometry,THREE.MeshBasicMaterial>;
  traffic.update(0,9,120,0);
  assert.equal(lamps.count,4);
  const day=lamps.material.color.r, x=bodies.instanceMatrix.array[12]!;
  traffic.update(0,9,120,.2,1);
  const [u,y,z]=bodies.instanceMatrix.array.slice(12,15);
  assert.ok(u!<x);
  assert.ok(Math.abs(y!-(ground.height(u!,z!)+.21+.6))<.002);
  assert.ok(lamps.material.color.r>day);
});

test("switchback beds stay outside the curb, paths, and protected footprints", () => {
  const link:Road={...road(0,0,18,0),name:"Lombard St",width:3.8,kind:"street"};
  const path:Road={...road(0,4,18,4),name:"Steps",width:2,kind:"path"};
  const source={query:()=>[link,path],nearest:()=>undefined};
  const b=new Blocks();
  street(b,link,ground,2,new THREE.Group(),source,x=>x<9);
  const mesh=b.geometry(), uv=mesh.getAttribute("uv"), p=mesh.getAttribute("position");
  assert.ok(mesh.getAttribute("rows").array.some(n=>Math.floor(n/32)===6));
  let leaves=0;
  for(let i=0;i<p.count;i++) if(uv.getX(i)===-2) {
    assert.ok(p.getZ(i)<-2.5 && p.getX(i)<10.1);
    leaves++;
  }
  assert.ok(leaves>0);
});
