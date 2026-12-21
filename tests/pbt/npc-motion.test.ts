import assert from "node:assert/strict";
import { it } from "node:test";
import { articulation, eyePose, hemTravel } from "../../apps/web/src/npc/fitness-motion.ts";
import { movements, profile } from "../../apps/web/src/npc/roster.ts";

import { inertia, springPath } from "../../apps/web/src/npc/fitness-inertia.ts";
import { Vector3 } from "three";

it("drives regional motion from acceleration and returns to the selected frame after an impulse",()=>{
  const model=inertia(),p={...profile(0,0),softness:3,volume:3};
  const wave=Array.from({length:96},(_,i)=>new Vector3(0,.08*Math.sin(i*Math.PI/48),0));
  const still=wave.map(()=>new Vector3(0,1,0));
  const path=[wave,wave,still,still,wave,still];
  assert.throws(()=>springPath(wave,19,4,NaN),RangeError);
  assert.throws(()=>springPath([],19,4),RangeError);
  model.apply(p);
  model.move(path,.25,-1);
  const base=model.offsets.map(v=>v.clone());
  assert.ok(base[0]!.length()>0 && base[5]!.length()===0);
  model.move(path,.25,.065);
  assert.ok(model.offsets[2]!.y>0);
  assert.notEqual(model.offsets[0]!.y,model.offsets[1]!.y);
  const displaced=model.offsets[0]!.y;
  model.move(path,1.25,1.6);
  assert.deepEqual(model.offsets,base);
  model.move(path,.25,-1,1.2);
  assert.ok(model.offsets[0]!.length()>base[0]!.length());
  model.apply({...p,support:3,top:0});
  model.move(path,.25,.065);
  assert.ok(model.offsets[0]!.y<displaced);
  model.apply({...p,softness:0});
  model.move(path,.25,.065);
  assert.ok(model.offsets.every(v=>v.length()===0));
  model.apply(p);
  model.move(undefined,NaN,Infinity);
  assert.ok(model.offsets.every(v=>v.length()===0));
});

import { BufferGeometry,Float32BufferAttribute } from "three";
import { drape, tailor } from "../../apps/web/src/npc/fitness-drape.ts";

it("pins the shoulder, welds split seams and keeps the hanging panel above its backing",()=>{
  const panel=new BufferGeometry();
  panel.setAttribute("position",new Float32BufferAttribute([
    0,1.4,0, .2,1.4,0, 0,1,0, 0,1,0, .2,1.4,0, .2,1,0,
  ],3));
  panel.computeVertexNormals();
  assert.throws(()=>drape(panel,false,1,NaN),RangeError);
  assert.throws(()=>drape(panel,false,1,0),RangeError);
  const offsets=drape(panel,false,1,1);
  assert.equal(offsets.getY(0),0);
  assert.ok(offsets.getY(2)<0);
  assert.deepEqual(offsets.array.slice(6,9),offsets.array.slice(9,12));
  for(let i=0;i<6;i++) assert.ok(-offsets.getZ(i)>=.00599);
});

it("keeps fabric motion periodic, material dependent and independent of soft tissue",()=>{
  for(const flex of [.42,.7,1,1.3]) for(const motion of movements) {
    const value=hemTravel(motion,.28,flex);
    assert.ok(Math.abs(value)<.025);
    assert.ok(Math.abs(value-hemTravel(motion,1.28,flex))<1e-12);
  }
  assert.notEqual(hemTravel("walk",.14,.42),hemTravel("walk",.14,1.3));
  assert.equal(hemTravel("walk",Infinity,1),0);
  assert.equal(hemTravel("walk",0,NaN),0);
});

import { garmentSurface, refineSurface } from "../../apps/web/src/npc/fitness-surface.ts";

it("rounds a split garment edge while preserving the UV seam and normalized bone weights",()=>{
  const mesh=new BufferGeometry();
  const positions=new Float32BufferAttribute([
    0,1,0, 1,1,0, 0,2,0, 0,2,0, 1,1,0, 1,2,.2,
  ],3);
  mesh.setAttribute("position",positions);
  mesh.setIndex([0,1,2,3,4,5]);
  mesh.setAttribute("uv",new Float32BufferAttribute([0,0,0,0,0,0,1,1,1,1,1,1],2));
  for(const name of ["segmentOffset","proximity"])
    mesh.setAttribute(name,new Float32BufferAttribute(new Float32Array(18),3));
  mesh.setAttribute("skinIndex",new Float32BufferAttribute(
    [0,1,2,3,4,5].flatMap(i=>[i,0,0,0]),4));
  mesh.setAttribute("skinWeight",new Float32BufferAttribute(
    Array.from({length:6},()=>[1,0,0,0]).flat(),4));
  const surface=garmentSurface(mesh);
  const g=surface.geometry;
  assert.equal(g.index!.count,24);
  const midpoint=(attr:string,i:number)=>{
    const a=g.getAttribute(attr);
    return Array.from({length:a.itemSize},(_,c)=>a.getComponent(i,c));
  };
  assert.notDeepEqual(midpoint("uv",7),midpoint("uv",9));
  for(const z of [.2,.4]) {
    positions.setZ(5,z);
    surface.update();
    for(const key of ["position","normal","skinIndex","skinWeight"])
      assert.deepEqual(midpoint(key,7),midpoint(key,9));
    assert.ok(Math.abs(g.getAttribute("position").getZ(7)-z/8)<1e-6);
    for(let i=0;i<12;i++) assert.ok(Math.abs(midpoint("skinWeight",i).reduce((a,b)=>a+b)-1)<1e-6);
  }
});

it("rebuilds a rotated cloth panel on seek and holds both copies of a seam together",()=>{
  const panel=new BufferGeometry();
  panel.setAttribute("position",new Float32BufferAttribute([
    0,1.4,0, .2,1.4,0, 0,1,0, 0,1,0, .2,1.4,0, .2,1,0,
  ],3));
  panel.computeVertexNormals();
  const {cut,fit}=tailor(panel,false,1,1);
  const rotate=(_:number,v:import("three").Vector3)=>v.set(v.z,.8*v.y,-v.x);
  const frame=fit(rotate,.009).clone();
  assert.deepEqual(frame.array.slice(6,9),frame.array.slice(9,12));
  for(const i of [2,3,5]) assert.ok(cut.getZ(i)+frame.getX(i)<=-.00499);
  fit(()=>{},-.014);
  assert.deepEqual(fit(rotate,.009).array,frame.array);
  assert.deepEqual(fit(rotate,NaN).clone().array,fit(rotate,0).array);
});

it("keeps fixation and blink timing independent of the stride and reproducible on seek",()=>{
  for(let seed=0;seed<13;seed++) {
    const pivot=1.91-.126*(seed%11);
    assert.equal(eyePose(pivot,0,seed).blink,1);
    assert.equal(eyePose(pivot+.18,0,seed).blink,0);
    assert.equal(eyePose(pivot-.09,0,seed).blink,0);
    assert.equal(eyePose(pivot+44/60,0,seed).blink,0);
    assert.deepEqual(eyePose(pivot,1,seed),{blink:0,horizontal:0,vertical:0});
    assert.equal(eyePose(.2,2,seed).horizontal,-eyePose(.2,3,seed).horizontal);
    const period=12.3+.23*(seed%8);
    let starts=0,closed=false;
    for(let i=0;i<=3000;i++) {
      const t=i*period/3000,a=eyePose(t,0,seed),b=eyePose(t-period,0,seed);
      assert.ok(Math.abs(a.blink-b.blink)<1e-10 && Math.abs(a.horizontal-b.horizontal)<1e-10);
      assert.ok(a.blink>=0 && a.blink<=1 && Math.abs(a.horizontal)<.28 && Math.abs(a.vertical)<.1);
      if(!closed && a.blink>.5) starts++;
      closed=a.blink>.5;
    }
    assert.equal(starts,3);
    assert.deepEqual(eyePose(NaN,0,seed),eyePose(0,0,seed));
  }
});

it("joins the conversation phrases at rest and keeps their lip targets bounded",()=>{
  assert.deepEqual(articulation(1),articulation(0));
  assert.deepEqual(articulation(NaN),{open:0,round:0,wide:0});
  assert.ok(articulation(.697).open>.8);
  assert.ok(articulation(.212).round>.6);
  for(let i=0;i<=1000;i++) {
    const t=i/1000;
    for(const k of ["open","round","wide"] as const) {
      const a=articulation(t)[k];
      assert.ok(a>=0 && a<=1 && Math.abs(a-articulation(t-1)[k])<1e-12);
      assert.ok(Math.abs(a-articulation(t+.001)[k])<.05);
    }
  }
});

it("preserves every shared edge between coarse and refined skin",()=>{
  const base=new BufferGeometry();
  const rows=Array.from({length:16},(_,i)=>[i%4,Math.floor(i/4),0]);
  base.setAttribute("position",new Float32BufferAttribute(rows.flat(),3));
  base.setAttribute("uv",new Float32BufferAttribute(rows.flatMap(([x,y])=>[x!,y!]),2));
  const triangles:number[]=[];
  for(let row=0;row<3;row++) for(let col=0;col<3;col++) {
    const i=4*row+col;
    triangles.push(i,i+1,i+4,i+4,i+1,i+5);
  }
  base.setIndex(triangles);
  for(const mask of [0,1,2,8,17,33,346,65535]) {
    const {geometry,position:p}=refineSurface(base,()=>0,(_,i)=>(mask>>i)&1);
    const next=new Map<string,number>();
    const ix=geometry.index!;
    let twiceArea=0;
    for(let i=0;i<ix.count;i+=3) {
      const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
      const cross=(p.getX(b)-p.getX(a))*(p.getY(c)-p.getY(a))-
        (p.getY(b)-p.getY(a))*(p.getX(c)-p.getX(a));
      assert.ok(cross>0);
      twiceArea+=cross;
      for(let j=0;j<3;j++) {
        const u=ix.getX(i+j),v=ix.getX(i+(j+1)%3);
        const id=Math.min(u,v)+","+Math.max(u,v);
        next.set(id,(next.get(id)??0)+1);
      }
    }
    assert.equal(twiceArea,18);
    for(const [edge,n] of next) {
      const [a,b]=edge.split(",").map(Number);
      const boundary=[0,1].some(k=>{
        const v=p.getComponent(a!,k);
        return (v===0 || v===3) && v===p.getComponent(b!,k);
      });
      assert.equal(n,boundary ? 1 : 2);
    }
  }
});
