import { shoulderSlide } from "../../apps/web/src/npc/fitness-flex.ts";
import { cutPanel } from "../../apps/web/src/npc/fitness-activewear.ts";
import { crate } from "../../apps/web/src/npc/fitness-crate.ts";
import { handle } from "../../apps/web/src/npc/fitness-hands.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { envelope } from "../../apps/web/src/npc/fitness-envelope.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { BufferGeometry, Float32BufferAttribute, Object3D, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { loadTraining, parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { bindLook, coverage } from "../../apps/web/src/npc/fitness-look.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { alternatives, sections, movements, profile, sample, traits, type Profile } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL(`../../apps/web/public/npc/${name}`,import.meta.url));
it("revalidates cached training data before fitting regional body shapes",async t=>{
  const requests:RequestInit[]=[];
  t.mock.method(globalThis,"fetch",async(url:string,options:RequestInit)=>{
    assert.equal(url,"/npc/training.bin");
    requests.push(options);
    return new Response(Uint8Array.from(file("training.bin")));
  });
  const data=await loadTraining();
  assert.equal(requests[0]?.cache,"no-cache");
  assert.ok(data.blocks.has("form:calves"));
});
const bodyMesh=({material}:SkinnedMesh)=>!Array.isArray(material) && material.name.endsWith(".body");
const portrait=parseHead(Uint8Array.from(gunzipSync(file("head.bin"))).buffer);
const bytes=()=>{
  const raw=gunzipSync(file("training.bin"));
  return raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
};

// Rewrite the JSON header and keep the block bytes, which start 4-byte aligned.
const repack=(edit:(header:any)=>void)=>{
  const good=new Uint8Array(bytes());
  const length=new DataView(good.buffer).getUint32(4,true);
  const header=JSON.parse(new TextDecoder().decode(good.subarray(8,8+length)));
  const data=good.subarray(8+length+(4-length%4)%4);
  edit(header);
  const json=new TextEncoder().encode(JSON.stringify(header));
  const pad=(4-json.length%4)%4, out=new Uint8Array(8+json.length+pad+data.length);
  out.set(good.subarray(0,4));
  new DataView(out.buffer).setUint32(4,json.length,true);
  out.set(json,8);
  out.set(data,8+json.length+pad);
  return out.buffer;
};

it("rejects malformed restored-body files",()=>{
  const good=bytes();
  assert.equal(parseTraining(good).vertices,2865);
  assert.equal(parseTraining(repack(()=>{})).vertices,2865);
  const wrong=new Uint8Array(good.slice(0));
  wrong[0]=0;
  assert.throws(()=>parseTraining(wrong.buffer),/Unexpected body file/);
  assert.throws(()=>parseTraining(good.slice(0,4000)),/Truncated|Unexpected/);
  assert.throws(()=>parseTraining(new ArrayBuffer(3)),/Unexpected body file/);
  const first=(h:any)=>h.blocks[0];
  for(const [edit,error] of [
    [(h:any)=>{delete first(h).offset;},/range/],
    [(h:any)=>{delete first(h).length;},/range/],
    [(h:any)=>{first(h).offset+=1;},/range/],
    [(h:any)=>{first(h).type="constructor";},/block/],
    [(h:any)=>{h.blocks.push({...first(h)});},/block/],
    [(h:any)=>{h.unit=0;},/header/],
    [(h:any)=>{h.vertices=2864;},/size/],
    [(h:any)=>{h.skin+=1;},/size/],
    [(h:any)=>{h.blocks.find((b:any)=>b.name==="form:back").type="Uint16Array";},/shape/],
    [(h:any)=>{h.blocks=h.blocks.filter((b:any)=>b.name!=="form:calves");},/shape/],
    [(h:any)=>{h.blocks.find((b:any)=>b.name==="uv").length-=2;},/size/],
    [(h:any)=>{first(h).length=1e9;},/Truncated/],
  ] as const) assert.throws(()=>parseTraining(repack(edit)),error,String(edit));
});

it("coverage() leaves one backing layer on each half under separate and one-piece garments",()=>{
  for(let top=0;top<traits.top.length;top++) for(let bottom=0;bottom<traits.bottom.length;bottom++) {
    const c=coverage({top,bottom});
    // The restored body draws where the suit does not.
    // Overalls, the three original dresses, flight suit, exosuit,
    // caftan, apron dress, court gown, wrap, high-low dress, and jumpsuit.
    const complete=[10,16,17,18,34,35,37,38,39,40,41,42].includes(top);
    assert.equal(c.suitTop,top!==2 && top<6);
    assert.equal(c.suitBottom,!complete && bottom!==2 && bottom<5);
    assert.ok(!c.jacket || c.suitTop);
    assert.ok(!c.shorts || c.suitBottom);
  }
  assert.equal(traits.top.length,44);
  assert.equal(traits.top[43],"Puff-sleeve bodice");
  assert.equal(traits.top[42],"Balloon jumpsuit");
  assert.equal(traits.top[24],"Camp shirt");
  assert.equal(traits.top[19],"Tracker vest");
  assert.equal(traits.bottom.length,32);
  assert.equal(traits.bottom[31],"Drop-crotch pants");
  assert.equal(traits.bottom[19],"Tapered slacks");
});

it("keeps the restored body closed against the skin and inside the suit's floor contact in every motion",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  // Same order as the lineup: the pose rig adjusts shoulder weights first.
  const pose=makePose(scene,decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString())));
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const meshes=scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
  const skin=meshes.find(bodyMesh)!;
  const body=look.body;
  const suit=meshes.find(m=>m.name.endsWith("casualsuit01"))!;
  const key=(a:{getX(i:number):number;getY(i:number):number;getZ(i:number):number},i:number)=>
    `${Math.round(a.getX(i)*1e4)},${Math.round(a.getY(i)*1e4)},${Math.round(a.getZ(i)*1e4)}`;
  const a=new Vector3(), b=new Vector3(), c=new Vector3(), A=new Vector3(), B=new Vector3(), C=new Vector3();
  for(const edit of [{sex:0,definition:0,build:0,frame:2},{sex:1,definition:2,build:2,frame:0},{sex:1,definition:1,build:1,frame:1}]) {
    const p:Profile={...profile(0,0),...edit,top:2,bottom:2};
    look.apply(p);
    const bp=body.geometry.getAttribute("position"), sp=skin.geometry.getAttribute("position");
    const skinAt=new Map<string,number>();
    for(let i=0;i<sp.count;i++) skinAt.set(key(sp,i),i);
    const rings=[...Array(bp.count).keys()].flatMap(i=>skinAt.has(key(bp,i)) ? [[i,skinAt.get(key(bp,i))!]] : []);
    assert.ok(rings.length>100,`rings ${rings.length}`);
    for(const motion of movements) for(const cycle of [0,.3,.7]) {
      pose(motion,sample(motion,cycle),.86);
      scene.updateMatrixWorld(true);
      let gap=0,low=Infinity,lowSuit=Infinity;
      for(const [i,j] of rings) gap=Math.max(gap,body.getVertexPosition(i!,a).distanceTo(skin.getVertexPosition(j!,b)));
      // Share of the chest band's rest area, below the throat crease the chin
      // hides, whose triangles turn over.
      const fold=(mesh:SkinnedMesh)=>{
        const ix=mesh.geometry.index!, rp=mesh.geometry.getAttribute("position");
        let total=0,folded=0;
        for(let t=0;t<ix.count;t+=3) {
          const [i0,i1,i2]=[ix.getX(t),ix.getX(t+1),ix.getX(t+2)];
          a.fromBufferAttribute(rp,i0); b.fromBufferAttribute(rp,i1); c.fromBufferAttribute(rp,i2);
          mesh.getVertexPosition(i0,A); mesh.getVertexPosition(i1,B); mesh.getVertexPosition(i2,C);
          if(mesh===body) low=Math.min(low,A.clone().applyMatrix4(mesh.matrixWorld).y);
          else lowSuit=Math.min(lowSuit,A.clone().applyMatrix4(mesh.matrixWorld).y);
          if(a.y<1.2 || a.y>1.4) continue;
          const rest=b.sub(a).cross(c.sub(a)), posed=B.sub(A).cross(C.sub(A));
          total+=rest.length();
          if(rest.dot(posed)<=0) folded+=rest.length();
        }
        return total ? folded/total : 0;
      };
      const restored=fold(body);
      const sleeve=fold(suit);
      const label=`${JSON.stringify(edit)} ${motion} ${cycle}`;
      assert.ok(gap<1e-4,`${label}: ring gap ${gap}`);
      // Reaching and kneeling fold a few armpit triangles under linear blend
      // skinning (|x| .17 to .24 m). The restored body may fold no more than
      // the suit it replaces, which folds about three times as much there.
      assert.ok(restored<=Math.max(sleeve,.002),`${label}: folded ${restored}, suit ${sleeve}`);
      // The body stays above the floor, or above the suit where its knees press in.
      assert.ok(low>Math.min(lowSuit,0)-.001,`${label}: body ${low} under suit ${lowSuit}`);
    }
  }
});

it("restores the outfit after diagram edits and keeps face shapes independent of body width",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const skin=(scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[])
    .find(bodyMesh)!;
  const jacket=scene.getObjectByName("Jacket")!;
  const base={...profile(0,0),top:1,bottom:1};
  const original=look.body.material;
  look.apply(base);
  assert.ok(jacket.visible);
  look.apply({...base,surface:1});
  assert.ok(!jacket.visible);
  assert.notEqual(look.body.material,original);
  look.apply(base);
  assert.equal(look.body.material,original);
  assert.ok(jacket.visible);
  const faces=new Set<string>();
  const body=look.body.geometry.getAttribute("position");
  const positions=body.array.slice();
  for(let face=0;face<traits.face.length;face++) {
    look.apply({...base,face});
    assert.deepEqual(body.array,positions);
    const head=skin.geometry.getAttribute("position");
    let width=0;
    for(let i=0;i<head.count;i++) {
      if(head.getY(i)>1.55 && head.getY(i)<1.59 && head.getZ(i)>.085)
        width+=Math.abs(head.getX(i));
    }
    assert.ok(Number.isFinite(width));
    faces.add(width.toFixed(5));
  }
  assert.equal(faces.size,traits.face.length);
});

it("preserves shoulder triangle area through the arm raise",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const skin=(scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[])
    .find(m=>!Array.isArray(m.material) && m.material.name==="Human.body")!;
  look.apply({...profile(0,0),build:1,frame:1,definition:2,top:2,bottom:2});
  for(const angle of [0,45,90,115,138]) {
    pose("raise",angle,.86);
    scene.updateMatrixWorld(true);
    for(const mesh of [skin,look.body]) {
      const pos=mesh.geometry.getAttribute("position"),ix=mesh.geometry.index!;
      const a=new Vector3(),b=new Vector3(),c=new Vector3();
      for(let i=0;i<ix.count;i+=3) {
        const j=ix.getX(i),k=ix.getX(i+1),l=ix.getX(i+2);
        a.fromBufferAttribute(pos,j);
        if(Math.abs(a.x)<.1 || Math.abs(a.x)>.30 || a.y<1.25 || a.y>1.49) continue;
        const rest=b.fromBufferAttribute(pos,k).sub(a).cross(c.fromBufferAttribute(pos,l).sub(a)).length();
        mesh.getVertexPosition(j,a);
        const posed=mesh.getVertexPosition(k,b).sub(a).cross(mesh.getVertexPosition(l,c).sub(a)).length();
        assert.ok(posed>=rest*.30,`${mesh.name} at ${angle} degrees, triangle ${i/3}: ${posed/rest}`);
      }
    }
  }
});

it("plants the palms and fingertips together and releases them when leaving the floor",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene);
  const skin=(scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[])
    .find(bodyMesh)!;
  const v=new Vector3(),p=skin.geometry.getAttribute("position");
  const hand=Array.from({length:p.count},(_,i)=>i).filter(i=>Math.abs(p.getX(i))>.37 && p.getZ(i)>.15);
  const digit=scene.getObjectByName("RightHandThumb1")!;
  // Walking has its own relaxed finger pose. Leaving support restores
  // exactly that pose even after repeated hand placements.
  const bind=digit.quaternion.clone();
  pose("walk",10);
  const released=digit.quaternion.clone();
  assert.ok(digit.quaternion.angleTo(bind)>.02);
  for(const motion of ["table","cat"]) for(let i=0;i<=16;i++) {
    pose(motion,sample(motion,i/16),.86);
    const low=[Infinity,Infinity,Infinity,Infinity];
    for(const j of hand) {
      skin.getVertexPosition(j,v).applyMatrix4(skin.matrixWorld);
      const region=(v.x>0 ? 2 : 0)+(v.z>.52 ? 1 : 0);
      low[region]=Math.min(low[region]!,v.y);
    }
    for(const y of low) assert.ok(y>-.003 && y<.004,`${motion} ${i}: ${low}`);
  }
  pose("walk",10);
  assert.ok(digit.quaternion.angleTo(released)<1e-6);
});

it("keeps both sleeve cuffs attached through elbow flexion and removes them on outfit changes",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const outfit={...profile(0,0),top:1,sleeves:3};
  look.apply(outfit);
  const mesh=scene.getObjectByName("Sleeves") as SkinnedMesh;
  const uv=mesh.geometry.getAttribute("uv"),v=new Vector3();
  for(const motion of ["raise","curl","squat"]) {
    pose(motion,sample(motion,.5),.86);
    look.move(.5,motion);
    const wrists=["Left","Right"].map(side=>scene.getObjectByName(side+"Hand")!.getWorldPosition(new Vector3()));
    const count=[0,0];
    for(let i=0;i<uv.count;i++) {
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
      assert.ok(Number.isFinite(v.lengthSq()));
      if(Math.abs(uv.getX(i)-.236)>.006) continue;
      const index=mesh.geometry.getAttribute("position").getX(i)>0 ? 0 : 1;
      assert.ok(v.distanceTo(wrists[index]!)<.069);
      count[index]!++;
    }
    assert.ok(count.every(n=>n>5));
  }
  for(const change of [{surface:1},{top:2},{sleeves:0}]) {
    look.apply({...outfit,...change});
    assert.equal(mesh.visible,false);
    look.apply(outfit);
    assert.equal(mesh.visible,true);
  }
});

it("organizes every control once and compares synchronized profiles without changing the lineup",()=>{
  assert.deepEqual(sections.flatMap(([,keys])=>keys).sort(),Object.keys(traits).sort());
  const source=Object.freeze({...profile(1,0),top:0,bottom:0});
  for(const mode of ["wardrobe","ease","fabric","weave","damping"]) {
    const choices=alternatives(source,mode);
    assert.equal(choices.length,3);
    assert.equal(new Set(choices.map(c=>c.name)).size,3);
    for(const {profile:p} of choices) {
      for(const key of Object.keys(traits) as (keyof Profile)[])
        assert.ok(traits[key][p[key]],key);
      assert.equal(p.motion,source.motion);
      assert.equal(p.face,source.face);
      assert.equal(p.build,source.build);
      assert.equal(p.sex,source.sex);
      if(mode!=="damping") assert.ok(coverage(p).jacket);
    }
    choices[0]!.profile.face=7;
    assert.equal(choices[1]!.profile.face,source.face);
  }
  assert.deepEqual(alternatives(source,"invalid"),[]);
});

// Reconstruct the same offsets applied after skinning in the vertex
// shader. This is a local contact test, not a self-collision guarantee.
function crossing(mesh:SkinnedMesh,pants:boolean) {
  const g=mesh.geometry,ix=g.index!;
  const p=g.getAttribute("position"),cut=g.getAttribute("draped"),shift=g.getAttribute("clothDelta");
  const v=new Vector3(),n=new Vector3(),edge=new Vector3(),sum=new Vector3();
  const backing:Vector3[]=[],shell:Vector3[]=[];
  for(let i=0;i<p.count;i++) {
    const b=new Vector3().fromBufferAttribute(p,i);
    const t=Math.min(1,Math.max(0,(b.y-.947)/.065));
    const taper=pants ? 1-.93*t*t*(3-2*t) : 1;
    const outer=b.clone().addScaledVector(v.fromBufferAttribute(cut,i),taper);
    mesh.applyBoneTransform(i,b);
    mesh.applyBoneTransform(i,outer).addScaledVector(v.fromBufferAttribute(shift,i),taper);
    assert.ok(Number.isFinite(outer.lengthSq()));
    backing.push(b);
    shell.push(outer.sub(b));
  }
  let area=0,inside=0;
  for(let f=0;f<ix.count;f+=3) {
    const a=ix.getX(f),b=ix.getX(f+1),c=ix.getX(f+2);
    const h=p.getY(a);
    if(pants ? h<.105 || h>1.012 : h<1.005) continue;
    n.subVectors(backing[b]!,backing[a]!).cross(edge.subVectors(backing[c]!,backing[a]!));
    sum.copy(shell[a]!).add(shell[b]!).add(shell[c]!);
    const weight=n.length();
    if(n.dot(sum)<0) inside+=weight;
    area+=weight;
  }
  assert.ok(area>.01);
  return inside/area;
}

it("limits local panel overlap during deep hip flexion and overhead reaches",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const pants=scene.getObjectByName("Shorts") as SkinnedMesh;
  const top=scene.getObjectByName("Jacket") as SkinnedMesh;
  for(const edit of [
    {sex:1,frame:2,build:2,definition:2,volume:1,fabric:6,top:4,bottom:4,waist:1,hips:2},
    {sex:0,frame:1,build:2,definition:0,volume:3,fabric:7,top:3,bottom:3,waist:2,hips:3},
  ]) {
    look.apply({...profile(0,0),...edit,sleeves:3,ease:3});
    for(const movement of ["squat","raise","cat","heels"]) {
      pose(movement,sample(movement,.5),.86);
      look.move(.5,movement);
      const leg=crossing(pants,true),torso=crossing(top,false);
      assert.ok(leg<.016 && torso<.007,`${movement} ${leg}, ${torso}`);
    }
  }
});

it("restores a fitted tee and collar after switching outfits and editing the body",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const shirt=scene.getObjectByName("Jacket") as SkinnedMesh;
  const collar=scene.getObjectByName("Collar") as SkinnedMesh;
  const base={...profile(0,0),top:0,sex:1,definition:2,sleeves:3};
  const snapshot=(p:Profile)=>{
    look.apply(p);
    pose("raise",138,.86);
    look.move(.5,"raise");
    const mesh=p.top===0 ? shirt : collar;
    const position=mesh.geometry.getAttribute("position");
    const v=new Vector3(),out=new Float32Array(position.count*3);
    for(let i=0;i<position.count;i++) mesh.getVertexPosition(i,v).toArray(out,i*3);
    return out;
  };
  const tee=snapshot(base);
  const office=snapshot({...base,top:3});
  assert.ok(collar.visible);
  snapshot({...base,top:5,sex:0,chest:3,waist:3,frame:2,ease:3});
  assert.deepEqual(snapshot({...base,top:3}),office);
  assert.deepEqual(snapshot(base),tee);
  assert.equal(collar.visible,false);
});

it("keeps the two inner thighs on their own sides through compound shape edits",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const g=look.body.geometry,pos=g.getAttribute("position"),rest=pos.clone(),ix=g.index!;
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  const face=(p:typeof pos,i:number,out:Vector3)=>{
    a.fromBufferAttribute(p,ix.getX(i));
    b.fromBufferAttribute(p,ix.getX(i+1)).sub(a);
    c.fromBufferAttribute(p,ix.getX(i+2)).sub(a);
    return out.crossVectors(b,c);
  };
  const before=new Vector3(),after=new Vector3();
  for(const sex of [0,1]) for(const frame of [0,2]) for(const volume of [0,3]) {
    look.apply({...profile(0,0),sex,top:2,bottom:2,volume,build:2,definition:2,frame,
      hips:3,thighs:3,chest:3,waist:3});
    for(let i=0;i<pos.count;i++) {
      if(pos.getY(i)>1.03 || Math.abs(rest.getX(i))<.002) continue;
      assert.ok(rest.getX(i)*pos.getX(i)>0,"Crossed midline at "+i);
    }
    for(let i=0;i<ix.count;i+=3) {
      const y=rest.getY(ix.getX(i));
      if(y<.58 || y>1.02) continue;
      face(rest,i,before);
      if(before.length()<1e-6) continue;
      face(pos,i,after);
      assert.ok(before.dot(after)>0,"Reversed at "+i);
    }
  }
});

it("preserves local winding through compound muscle and fat sculpts, including the hands",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  makePose(scene);
  const skin=(scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[])
    .find(bodyMesh)!;
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  const checks=[skin,look.body].map(mesh=>{
    const p=mesh.geometry.getAttribute("position"),ix=mesh.geometry.index!;
    const face=(i:number,v:Vector3)=>{
      a.fromBufferAttribute(p,ix.getX(i));
      b.fromBufferAttribute(p,ix.getX(i+1)).sub(a);
      c.fromBufferAttribute(p,ix.getX(i+2)).sub(a);
      return v.crossVectors(b,c);
    };
    const reference:{i:number;normal:Vector3}[]=[];
    for(let i=0;i<ix.count;i+=3) {
      const y=p.getY(ix.getX(i));
      if(y<.16 || y>1.483) continue;
      const normal=face(i,new Vector3());
      if(normal.length()>2e-6) reference.push({i,normal});
    }
    const current=new Vector3();
    return ()=>{
      for(const {i,normal} of reference) {
        face(i,current);
        assert.ok(normal.dot(current)>0 && current.length()>.09*normal.length(),
          mesh.name+" collapsed or reversed face "+i/3);
      }
    };
  });
  const base={...profile(0,0),top:2,bottom:2,definition:2,deltoids:3,arms:3,pectorals:3,
    back:3,core:3,quads:3,calves:3};
  for(const sex of [1,0]) for(const frame of [0,2]) for(const build of [0,2]) for(const volume of [0,3]) {
    look.apply({...base,sex,frame,build,volume,adiposity:volume ? 4 : 1,
      hips:volume,waist:volume,chest:volume,thighs:volume});
    checks.forEach(check=>check());
  }
});

it("wraps all five digits around each rotating grip during a lift",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const recordings=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const load=crate(),grips=load.getObjectByName(handle.name)!;
  const skin=(scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[])
    .find(bodyMesh)!;
  const pose=makePose(scene,recordings,load);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  scene.add(load);
  const joints=skin.geometry.getAttribute("skinIndex");
  const fingers=new Map<string,number[]>();
  for(let i=0;i<joints.count;i++) {
    const name=skin.skeleton.bones[joints.getX(i)]!.name;
    if(!/Hand(Thumb|Index|Middle|Ring|Pinky)[1-3]$/.test(name)) continue;
    const key=name.slice(0,-1);
    if(!fingers.has(key)) fingers.set(key,[]);
    fingers.get(key)!.push(i);
  }
  assert.equal(fingers.size,10);
  const v=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,volume:3,adiposity:4,arms:3});
    for(const key of ["pickup","carry","hoist"]) for(const t of [.07,.32,.52,.8]) {
      pose(key,sample(key,t));
      const frame=grips.matrixWorld.clone().invert().multiply(skin.matrixWorld);
      for(const [finger,points] of fingers) {
        let gap=Infinity;
        for(const i of points) {
          skin.getVertexPosition(i,v).applyMatrix4(frame);
          if(Math.abs(v.y)>.062) continue;
          gap=Math.min(gap,Math.hypot(Math.abs(v.x)-handle.knuckle+handle.inset,v.z+handle.back)-handle.radius);
          if(Math.abs(v.z)<.015) assert.ok(Math.abs(v.x)>.1435,"Finger through the pivot");
        }
        assert.ok(gap>-.001 && gap<.0015,key+" "+finger+" grip clearance "+gap);
      }
    }
  }
});

it("fits the arm swing to the wearer, preserves both grips, and returns to a paused pose",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const recordings=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const load=new Object3D();
  const pose=makePose(scene,recordings,load);
  const skin=(scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[])
    .find(bodyMesh)!;
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  scene.add(load);
  const p=skin.geometry.getAttribute("position");
  const probes=Array.from({length:p.count},(_,i)=>i).filter(i=>Math.abs(p.getX(i))>.314 &&
    (Math.abs(p.getX(i))<.44 || i%19===0));
  const surface=new BufferGeometry(),base=look.body.geometry;
  const position=new Float32BufferAttribute(new Float32Array(base.getAttribute("position").count*3),3);
  surface.setAttribute("position",position);
  surface.setIndex(base.index);
  const v=new Vector3(),normal=new Vector3();
  function checkArms(label:string) {
    for(let i=0;i<position.count;i++) {
      look.body.getVertexPosition(i,v).applyMatrix4(look.body.matrixWorld);
      position.setXYZ(i,v.x,v.y,v.z);
    }
    const distance=envelope([surface],-.1,1.8);
    let nearest=Infinity;
    for(const i of probes) {
      skin.getVertexPosition(i,v).applyMatrix4(skin.matrixWorld);
      nearest=Math.min(nearest,distance(v,normal));
    }
    assert.ok(nearest>-.004,label+" penetration "+nearest);
    return nearest;
  }
  const outfit={...profile(0,0),top:2,bottom:2,frame:2,build:2,definition:2,ratio:1,footwear:0};
  const path=(key:string)=>pathFor(scene,pose,key,0,recordings.get(key)?.distance,look,recordings.get(key)?.seconds);
  const move=(key:string,t:number)=>{
    const track=path(key);
    pose(key,sample(key,t),.86,0,footingFor(look,track));
    settlePose(scene,look,posesFor(track),t);
    scene.updateMatrixWorld(true);
    return scene.getObjectByName("LeftHand")!.matrixWorld.clone();
  };
  look.apply(outfit);
  const start=path("idle");
  for(const sex of [0,1]) {
    const fuller={...outfit,sex,volume:3,waist:3,hips:3,thighs:3,chest:3};
    look.apply(fuller);
    const idle=path("idle");
    assert.notEqual(idle,start);
    const before=move("idle",.31);
    for(const motion of ["idle","run","walk","heels","hero","pickup"]) {
      for(const t of [.1,.19,.39,.5,.61,.823]) {
        move(motion,t);
        const gap=checkArms(motion+" "+sex+" "+t);
        if(motion==="heels" || motion==="hero") assert.ok(gap<.021,"Hand above the lap");
        if(motion==="pickup") for(const side of ["Left","Right"]) {
          const hand=scene.getObjectByName(side+"HandMiddle1")!.getWorldPosition(v);
          const center=load.getWorldPosition(new Vector3());
          center.add(new Vector3(side==="Left" ? .216 : -.216,0,.018));
          assert.ok(hand.distanceTo(center)<.019,side+" grip at "+t);
        }
      }
    }
    move("table",.23);
    look.apply({...fuller,palette:3});
    assert.equal(path("idle"),idle);
    assert.deepEqual(move("idle",.31),before);
  }
});

it("keeps closed athletic bindings and follows the backing surface during a reach and a squat",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString())));
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const mesh=(name:string)=>scene.getObjectByName(name) as SkinnedMesh;
  const backing=[mesh("Skin surface"),mesh("Human")];
  const arm=mesh("Arm surface").geometry,skin=backing[1]!.geometry;
  assert.ok(skin.drawRange.count<skin.index!.count);
  assert.ok(arm.index!.count>2*(skin.index!.count-skin.drawRange.count));
  assert.equal(arm.getAttribute("baseCut").count,arm.getAttribute("position").count);
  const top=cutPanel(backing.map(m=>m.geometry),true);
  const shorts=cutPanel([backing[0]!.geometry],false);
  for(const panel of [top,shorts]) {
    // Every edge has a unique successor and predecessor. Count the
    // armholes, neckline, band and the two separate leg openings.
    const next=new Map(panel.edges);
    assert.equal(next.size,panel.edges.length);
    assert.equal(new Set(next.values()).size,next.size);
    let loops=0;
    while(next.size) {
      const start=next.keys().next().value!;
      let id=start;
      do {
        const following=next.get(id);
        assert.notEqual(following,undefined);
        next.delete(id);
        id=following!;
      } while(id!==start);
      loops++;
    }
    assert.equal(loops,panel.top ? 4 : 3);
  }
  const base={...profile(0,0),sex:0,top:2,bottom:2,support:1,build:1,frame:1};
  look.apply(base);
  const bra=mesh("Training top"),pants=mesh("Compression shorts");
  const positions=()=>bra.geometry.getAttribute("position").array.slice();
  const first=positions();
  for(const piece of [bra,pants]) {
    const w=piece.geometry.getAttribute("skinWeight");
    for(let i=0;i<w.count;i++) assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<1e-5);
  }
  look.apply({...base,support:3});
  assert.notDeepEqual(positions(),first);
  const a=new Vector3(),b=new Vector3(),v=new Vector3();
  for(const p of [base,{...base,frame:2,build:2,volume:3,chest:3,hips:3,waist:3,thighs:3,adiposity:4}]) {
    look.apply(p);
    for(const move of ["raise","squat"]) {
      pose(move,sample(move,.5),.86);
      scene.updateMatrixWorld(true);
      for(const panel of [top,shorts]) {
        const piece=panel.top ? bra : pants;
        // Samples on a cut edge follow a point between two vertices.
        // Check the dynamic distance, including the strap's shoulder seam.
        panel.samples.forEach(({source,a:i,b:j,t},id)=>{
          const parent=backing[source]!;
          parent.getVertexPosition(i,a).lerp(parent.getVertexPosition(j,b),t);
          piece.getVertexPosition(id,v);
          const gap=v.distanceTo(a);
          assert.ok(gap<.014,`${move} ${piece.name} ${id} moved ${gap} m from its anchor`);
        });
      }
    }
  }
  look.apply({...base,surface:1});
  assert.ok(!bra.visible && !pants.visible);
  look.apply({...base,sex:1,build:2,definition:2});
  const second=mesh("Compression shorts");
  assert.ok(!bra.visible && second.visible);
  // Measure the stitched rim, excluding the leg openings. The first
  // neutral pattern dropped by 77 mm at the side on this build.
  const edge=second.geometry.getAttribute("pattern");
  const pos=second.geometry.getAttribute("position");
  const y=Array.from({length:edge.count},(_,i)=>i)
    .filter(i=>edge.getW(i)<0 && edge.getY(i)>.91).map(i=>pos.getY(i));
  assert.ok(y.length>90);
  assert.ok(Math.max(...y)-Math.min(...y)<.035,"Waistband slips below the shirt");
  assert.ok(Math.min(...y)>1.007);
  // The jersey hem wraps the outside of the same waistband. Even on
  // the sides of a broad frame, the binding should remain under it.
  look.apply({...base,sex:1,build:2,definition:2,top:0});
  const suit=mesh("Humanfemale_casualsuit01");
  const distance=envelope([suit.geometry],.948,1.13);
  const axis=new Vector3();
  for(let i=0;i<edge.count;i++) if(edge.getW(i)<0 && edge.getY(i)>.91)
    assert.ok(distance(a.fromBufferAttribute(pos,i),axis)<.0015);
  look.apply(base);
  assert.ok(bra.visible && pants.visible);
  assert.deepEqual(positions(),first);
});

it("limits hip foldovers through repeated squats and transfers from the floor",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString())));
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const mesh=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const g=mesh.geometry,ix=g.index!,joints=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const edge=new Vector3(),normal=new Vector3(),direction=new Vector3(),rotated=new Vector3(),actual=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,build:2,frame:2,stature:1,definition:2,top:2,bottom:2,
      volume:3,support:3,chest:3,waist:3,hips:3,thighs:3,adiposity:4,arms:3,back:3,
      core:3,deltoids:3,quads:3,calves:3,pectorals:3});
    const p=g.getAttribute("position");
    const points=Array.from({length:p.count},(_,i)=>p.getY(i)<.738 || p.getY(i)>1.064 ? null :
      {i,bind:new Vector3().fromBufferAttribute(p,i),posed:new Vector3()});
    for(const [movement,t] of [["squat",.5],["pickup",.39],["squat",.5]] as const) {
      pose(movement,sample(movement,t),.86);
      scene.updateMatrixWorld(true);
      const rig=mesh.skeleton;
      const transforms=rig.bones.map((bone,i)=>bone.matrixWorld.clone().multiply(rig.boneInverses[i]!));
      for(const pt of points) if(pt) mesh.getVertexPosition(pt.i,pt.posed).applyMatrix4(mesh.matrixWorld);
      // Compare winding to the face's bind normal carried by the rig.
      // This measures the base tracker, before the shader's bend correction.
      let folded=0,count=0;
      for(let f=0;f<ix.count;f+=3) {
        const a=points[ix.getX(f)],b=points[ix.getX(f+1)],c=points[ix.getX(f+2)];
        if(!a || !b || !c) continue;
        normal.subVectors(b.bind,a.bind).cross(edge.subVectors(c.bind,a.bind));
        if(normal.lengthSq()<4e-12) continue;
        direction.setScalar(0);
        for(const {i} of [a,b,c]) for(let j=0;j<4;j++) {
          rotated.copy(normal).transformDirection(transforms[joints.getComponent(i,j)]!);
          direction.addScaledVector(rotated,weights.getComponent(i,j));
        }
        actual.subVectors(b.posed,a.posed).cross(edge.subVectors(c.posed,a.posed));
        if(actual.dot(direction)<=0) folded++;
        count++;
      }
      assert.ok(count>4000 && folded/count<(movement==="squat" ? .003 : .019),
        `${sex} ${movement} folded ${folded} of ${count}`);
    }
  }
});

it("flexes each upper arm without folding the bind surface or making the sleeve expand",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString())));
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const slide=shoulderSlide(scene);
  const g=arm.geometry,indices=g.index!,p=g.getAttribute("position");
  const morph=g.morphAttributes.position!;
  // Two muscle targets, five neck targets, and two correctives
  // for the volume lost during elbow rotation.
  assert.equal(morph.length,9);
  const flex=(motion:string,t:number)=>{
    pose(motion,sample(motion,t),.86);
    scene.updateMatrixWorld(true);
    look.move(t,motion);
    return arm.morphTargetInfluences!.slice(0,2);
  };
  const a=new Vector3(),b=new Vector3(),u=new Vector3(),v=new Vector3();
  for(const sex of [0,1]) {
    const base={...profile(0,0),top:2,bottom:2,adiposity:1,sex,build:2,arms:3};
    look.apply(base);
    flex("raise",.5);
    slide.update();
    const up=slide.direction.value.map(v=>v.clone());
    assert.ok(up.every(v=>v.length()>.019 && v.length()<.031));
    assert.ok(up[0]!.x<0 && up[1]!.x>0);
    scene.rotation.y=1.33;
    scene.scale.set(1.2,.94,.94);
    scene.updateMatrixWorld(true);
    slide.update();
    slide.direction.value.forEach((v,i)=>assert.ok(v.distanceTo(up[i]!)<1e-6));
    scene.rotation.y=0;
    scene.scale.setScalar(1);
    assert.deepEqual(flex("curl",0),[0,0]);
    slide.update();
    assert.ok(slide.direction.value.every(v=>v.length()<1e-6));
    const amount=flex("curl",.5);
    assert.ok(amount.every(x=>x>.94));
    const rest=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i));
    const bent=rest.map((q,i)=>{
      const pt=q.clone();
      morph.slice(0,2).forEach((m,k)=>pt.addScaledVector(a.fromBufferAttribute(m,i),amount[k]!));
      if(q.y<1.1 || q.y>1.408) assert.ok(q.distanceTo(pt)<1e-6);
      return pt;
    });
    const peak=Math.max(...bent.map((q,i)=>q.distanceTo(rest[i]!)));
    assert.ok(peak>.01 && peak<.017);
    let volume=0;
    // The morph is zero on the rim, so the missing cap cancels when
    // subtracting the two signed volumes.
    for(let i=0;i<indices.count;i+=3) {
      const x=indices.getX(i),y=indices.getX(i+1),z=indices.getX(i+2);
      u.subVectors(rest[y]!,rest[x]!).cross(a.subVectors(rest[z]!,rest[x]!));
      v.subVectors(bent[y]!,bent[x]!).cross(b.subVectors(bent[z]!,bent[x]!));
      if(u.lengthSq()>1e-15) assert.ok(u.dot(v)>.58*u.lengthSq());
      volume+=v.dot(bent[x]!)-u.dot(rest[x]!);
    }
    assert.ok(Math.abs(volume/6)<.00003);
    const [left,right]=flex("run",.24);
    assert.ok(Math.abs(left!-right!)>.02);
    assert.deepEqual(flex("curl",.5),amount);
    look.apply({...base,top:0,sleeves:3});
    assert.ok(flex("curl",.5).every(x=>x<.2));
  }
});

it("keeps the rendered neck, collar, and upper arm welded across poses and shape edits",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString())));
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()),portrait);
  const slide=shoulderSlide(scene);
  type Edge={mesh:SkinnedMesh,material:number,lo:number,hi:number};
  const edges=new Map<string,Edge[]>(),a=new Vector3(),b=new Vector3();
  // Count the drawn triangles only. The original collision triangles
  // remain in the index after each draw range and must not fill a hole.
  for(const name of ["Human","Skin surface","Arm surface"]) {
    const mesh=scene.getObjectByName(name) as SkinnedMesh;
    const g=mesh.geometry,p=g.getAttribute("position"),ix=g.index!;
    const key=Array.from({length:p.count},(_,i)=>{
      a.fromBufferAttribute(p,i);
      if(Math.abs(a.x)<.018 || Math.abs(a.x)>.414 || a.y<1.14 || a.y>1.525) return "";
      return a.toArray().map(n=>Math.round(n*1e5)).join(",");
    });
    const slim=g.groups[0]?.count??Infinity;
    for(let t=0;t<Math.min(g.drawRange.count,ix.count);t+=3) for(let k=0;k<3;k++) {
      const i=ix.getX(t+k),j=ix.getX(t+(k+1)%3);
      if(!key[i] || !key[j]) continue;
      const [lo,hi]=key[i]!<key[j]! ? [i,j] : [j,i];
      const id=key[lo]+"|"+key[hi];
      if(!edges.has(id)) edges.set(id,[]);
      edges.get(id)!.push({mesh,material:Number(t>=slim),lo,hi});
    }
  }
  assert.ok(edges.size>15000);
  const pairs:[Edge,Edge][]=[];
  for(const [id,list] of edges) {
    assert.equal(list.length,2,"Open or repeated shoulder edge "+id);
    const l=list[0]!,r=list[1]!;
    if(l.mesh!==r.mesh || l.material!==r.material) pairs.push([l,r]);
  }
  assert.ok(pairs.filter(([l,r])=>l.mesh===r.mesh).length>70,"Missing cross-material seam");
  const at=(edge:Edge,k:"lo"|"hi",out:Vector3)=>edge.mesh.getVertexPosition(edge[k],out)
    .applyMatrix4(edge.mesh.matrixWorld);
  for(const sex of [0,1]) for(const full of [false,true]) {
    look.apply({...profile(0,0),sex,build:2,top:2,bottom:2,arms:3,
      adiposity:full ? 4 : 0,volume:full ? 3 : 0,frame:full ? 2 : 0,deltoids:full ? 3 : 1});
    for(const [name,t] of [["raise",.5],["squat",.5],["run",.17],["curl",.5]] as const) {
      pose(name,sample(name,t),.86);
      scene.updateMatrixWorld(true);
      look.move(t,name);
      slide.update();
      const [left,right]=slide.drive.value;
      if(name==="raise") assert.ok(left!.x>.97 && left!.y<.01 && left!.distanceTo(right!)<1e-5);
      if(name==="squat") assert.ok(left!.y>.9 && left!.x<.9);
      if(name==="run") assert.ok(left!.distanceTo(right!)>.08);
      for(const [l,r] of pairs) for(const k of ["lo","hi"] as const) {
        assert.ok(at(l,k,a).distanceTo(at(r,k,b))<2e-6,name+" separated the shoulder seam");
        a.fromBufferAttribute(l.mesh.geometry.getAttribute("normal"),l[k]);
        b.fromBufferAttribute(r.mesh.geometry.getAttribute("normal"),r[k]);
        assert.ok(a.dot(b)>.999,name+" hard edge at the seam");
      }
    }
  }
});
