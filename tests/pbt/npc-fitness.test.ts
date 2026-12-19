import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Mesh, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { registerLegs, registration } from "../../apps/web/src/npc/fitness-rig.ts";
import { kneeShift,tailMask } from "../../apps/web/src/npc/fitness-layers.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { movements, names, profile, sample, traits, type Profile } from "../../apps/web/src/npc/roster.ts";

it("covers every stature/build cell once per row and every pair of three-level traits three times",()=>{
  const groups=[0,1,2].map(set=>names[0]!.map((_,i)=>profile(i,set)));
  for(const row of groups) {
    assert.equal(new Set(row.map(p=>3*p.stature+p.build)).size,9);
    assert.equal(new Set(row.map(p=>p.motion)).size,9);
    assert.equal(new Set(row.map(p=>p.palette)).size,9);
  }
  const all=groups.flat();
  // Bottom and body type vary outside the orthogonal design.
  const keys=(Object.keys(traits) as (keyof Profile)[]).filter(k=>traits[k].length===3 && k!=="bottom");
  for(const a of keys) for(const b of keys) if(a<b) {
    const counts=Array<number>(9).fill(0);
    for(const p of all) {
      const cell=p[a]*3+p[b];
      counts[cell]=counts[cell]!+1;
    }
    assert.deepEqual(counts,Array(9).fill(3),`${a}/${b}`);
  }
  assert.equal(new Set(all.map(p=>p.motion)).size,movements.length);
  // Every top and bottom appears in each row of the mixed cast, on both sexes.
  for(const row of groups) {
    assert.equal(new Set(row.map(p=>p.top)).size,3);
    assert.equal(new Set(row.map(p=>p.bottom)).size,3);
    assert.equal(new Set(row.map(p=>p.sex)).size,2);
    for(const key of ["top","bottom"] as const) for(let v=0;v<3;v++)
      assert.equal(new Set(row.filter(p=>p[key]===v).map(p=>p.sex)).size,2,`${key} ${v}`);
  }
  for(const cast of [1,2]) for(let i=0;i<9;i++) assert.equal(profile(i,0,cast).sex,cast-1);
});

it("registers atlas joint centers to the animated rig and normalizes all skin weights",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const read=async(file:string)=>{
    const bytes=readFileSync(new URL(`../../apps/web/public/npc/${file}`,import.meta.url));
    const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file.endsWith(".bin") ? gunzipSync(bytes) : bytes).buffer,"");
    scene.updateMatrixWorld(true);
    return scene;
  };
  const model=await read("athlete.glb");
  const pose=makePose(model);
  const meshes=model.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
  const skin=meshes[0]!;
  const hair=meshes.find(m=>m.material.name.includes("ponytail"))!.geometry;
  const tail=tailMask(hair);
  assert.ok(tail.array.some(Boolean) && tail.array.some(x=>x===0));
  for(let i=0;i<hair.index!.count;i++) {
    assert.equal(tail.getX(hair.index!.getX(i)),tail.getX(hair.index!.getX(i-i%3)));
  }
  const suit=meshes.find(m=>m.material.name.includes("casualsuit"))!.geometry;
  const map=readFileSync(new URL("../../apps/web/public/npc/contours.bin",import.meta.url));
  assert.equal(map.length,suit.getAttribute("position").count*3);
  for(let channel=0;channel<3;channel++) assert.ok(map.some((v,i)=>i%3===channel && v>200));
  const nodes=new Map<string,Mesh>();
  for(const file of ["legs.bin","feet.bin"]) {
    for(const part of (await read(file)).children) {
      if(part instanceof Mesh && ["bone","muscle"].includes(part.userData.kind) && !nodes.has(part.name)) nodes.set(part.name,part);
    }
  }
  const atlas=registerLegs([...nodes.values()],skin.skeleton);
  atlas.bind(skin.skeleton,skin.bindMatrix);
  skin.parent!.add(atlas);
  const w=atlas.geometry.getAttribute("skinWeight");
  assert.ok(w.count>100000);
  for(let i=0;i<w.count;i++) {
    const weights=[w.getX(i),w.getY(i),w.getZ(i),w.getW(i)];
    assert.ok(weights.every(x=>x>=0) && Math.abs(weights.reduce((a,b)=>a+b)-1)<1e-6);
  }
  const probes=(["Left","Right"] as const).flatMap(side=>{
    const leg=registration(skin.skeleton,side);
    return leg.landmarks.map((point,i)=>({rest:leg.map(point.clone()),id:leg.ids[i+1]!}));
  });
  const point=(name:string)=>model.getObjectByName("Left"+name)!.getWorldPosition(new Vector3());
  const anchor=point("Foot");
  const original=point("UpLeg").distanceTo(point("Leg"));
  for(const ratio of [0,2,1]) {
    for(const motion of movements) for(const cycle of [0,.25,.5,.75]) {
      const shift=kneeShift(ratio,motion);
      pose(motion,sample(motion,cycle),.86,shift);
      const thigh=point("UpLeg").distanceTo(point("Leg"));
      assert.ok(Math.abs(thigh-original-shift)<.0001);
      if(["squat","pulse","chair","raise","curl"].includes(motion)) {
        assert.ok(anchor.distanceTo(point("Foot"))<.00001);
      }
      if(["calf","cat","table","heels","hero"].includes(motion)) {
        let low=Infinity;
        const vertex=new Vector3();
        for(const mesh of meshes.slice(0,2)) for(let i=0;i<mesh.geometry.getAttribute("position").count;i++) {
          mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld);
          low=Math.min(low,vertex.y);
        }
        assert.ok(low>=-.003 && low<.004,`${motion} at ${cycle}: ${low}`);
      }
    }
  }
  for(const movement of movements) for(const cycle of [0,.25,.5,.75,1]) {
    pose(movement,sample(movement,cycle),.86);
    for(const {rest,id} of probes) {
      const joint=skin.skeleton.bones[id]!;
      const posed=rest.clone().applyMatrix4(skin.skeleton.boneInverses[id]!).applyMatrix4(joint.matrixWorld);
      assert.ok(posed.distanceTo(joint.getWorldPosition(new Vector3()))<1e-6);
    }
    const vertex=new Vector3();
    for(let i=0;i<w.count;i+=197) {
      atlas.getVertexPosition(i,vertex);
      assert.ok(Number.isFinite(vertex.lengthSq()) && vertex.y>-.12 && vertex.y<2);
    }
  }
});
