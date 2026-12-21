import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { Vector3, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { actorScale } from "../../apps/web/src/npc/fitness-physique.ts";
import { alternatives, profile, traits } from "../../apps/web/src/npc/roster.ts";
import { poseLink, readPose } from "../../apps/web/src/npc/fitness-link.ts";
import { firstBra, foundationTop, supportLevel } from "../../apps/web/src/npc/fitness-underwear.ts";

it("fits a bra under everyday clothes by default without doubling fitted tops",()=>{
  const p={...profile(0,0),top:0,sex:0};
  assert.equal(p.bra,0);
  assert.equal(foundationTop(p),firstBra);
  assert.equal(foundationTop({...p,top:16}),firstBra+3);
  assert.equal(foundationTop({...p,top:1}),2);
  assert.equal(foundationTop({...p,top:43}),firstBra+2);
  for(const bra of traits.bra.keys()) {
    const q={...p,bra};
    assert.equal(supportLevel({...q,sex:1}),0);
    assert.equal(supportLevel({...q,surface:1}),0);
    assert.equal(foundationTop({...q,top:2}),2);
    assert.equal(foundationTop({...q,top:firstBra+1}),firstBra+1);
    assert.equal(readPose("#"+poseLink("detail",0,0,0,q,.2,0))!.profile.bra,bra);
  }
  assert.equal(supportLevel({...p,bra:6,support:3}),0);
  const trio=alternatives(p,"foundation");
  assert.deepEqual(trio.map(({profile:q})=>q.bra),[6,2,0]);
  assert.equal(trio[2]!.name,"Auto · Contour bra");
  const dress=alternatives({...p,top:43},"foundation");
  assert.equal(dress[2]!.name,"Auto · Longline bra");
  assert.equal(dress[2]!.profile.bra,0);
  for(const bra of traits.bra.keys()) {
    const previews=alternatives({...p,bra},"foundation");
    assert.equal(new Set(previews.map(q=>q.profile.bra)).size,3);
    assert.ok(previews.some(q=>q.profile.bra===bra));
  }
  for(const {profile:q} of trio) assert.deepEqual({...q,bra:0},p);
  for(const incompatible of [{sex:1},{surface:1},{top:2},{top:firstBra}]) {
    assert.deepEqual(alternatives({...p,...incompatible},"foundation"),[]);
  }
});

it("lifts the same material patch under a tee, with reversible support and bounded volume error",async()=>{
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const bin=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bin("training")),parseHead(bin("head")));
  const surface=(scene.getObjectByName("Skin surface") as SkinnedMesh).geometry;
  const tee=(scene.getObjectByName("Humanfemale_casualsuit01") as SkinnedMesh).geometry;
  const xyz=surface.getAttribute("position"),rest=surface.getAttribute("headRest"),ix=surface.index!;
  const p={...profile(0,0),sex:0,top:0,bottom:0,build:1,frame:1};
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),origin=new Vector3(0,1.26,.042);
  // Compare the two actual triangle surfaces along one forward ray.
  // A cutout in the skin shader can hide a shirt passing through the body.
  function front(g:typeof tee,x:number,y:number) {
    const pos=g.getAttribute("position"),idx=g.index!;
    let z=-Infinity;
    for(let i=0;i<idx.count;i+=3) {
      a.fromBufferAttribute(pos,idx.getX(i));
      b.fromBufferAttribute(pos,idx.getX(i+1)).sub(a);
      c.fromBufferAttribute(pos,idx.getX(i+2)).sub(a);
      const det=b.x*c.y-c.x*b.y;
      if(det<1.e-11) continue;
      const u=((x-a.x)*c.y-(y-a.y)*c.x)/det;
      const v=((y-a.y)*b.x-(x-a.x)*b.y)/det;
      if(u>=0 && v>=0 && u+v<=1) z=Math.max(z,a.z+u*b.z+v*c.z);
    }
    return z;
  }
  function measure(bra:number,chest:number) {
    look.apply({...p,bra,chest});
    let volume=0,count=0,h=0,x=0;
    for(let i=0;i<ix.count;i+=3) {
      a.fromBufferAttribute(xyz,ix.getX(i)).sub(origin);
      b.fromBufferAttribute(xyz,ix.getX(i+1)).sub(origin);
      c.fromBufferAttribute(xyz,ix.getX(i+2)).sub(origin);
      volume+=a.dot(b.cross(c));
    }
    for(let i=0;i<rest.count;i++) {
      a.fromBufferAttribute(rest,i);
      if(Math.abs(a.x-.08)>.026 || Math.abs(a.y-1.269)>.027 || a.z<.154) continue;
      count++;
      x+=xyz.getX(i);
      h+=xyz.getY(i);
    }
    assert.ok(count>15);
    const cloth=front(tee,.08,1.286),gap=cloth-front(surface,.08,1.286);
    assert.ok(gap>.0008 && gap<.021,`Unexpected clearance ${gap}`);
    return {h:h/count,x:x/count,cloth,volume:volume*1e6/6,lift:look.bustLift};
  }
  for(const chest of [0,3]) {
    const free=measure(6,chest),worn=measure(0,chest),soft=measure(2,chest);
    assert.ok(worn.h>free.h+.007 && worn.h<free.h+.032);
    assert.ok(soft.h>free.h && worn.h>soft.h);
    assert.equal(free.lift,0);
    assert.ok(soft.lift>0 && worn.lift>soft.lift);
    assert.ok(Math.abs(worn.lift-(worn.h-free.h)*actorScale(p)[1])<.002);
    assert.ok(worn.x<free.x-.001);
    assert.ok(Math.abs(worn.cloth-free.cloth)>.002);
    assert.ok(Math.abs(worn.volume-free.volume)<8);
    assert.deepEqual(measure(6,chest),free);
  }
});
