import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Mesh, MeshStandardMaterial, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { cloneRig, lineupLoader, registerLegs, registration } from "../../apps/web/src/npc/fitness-rig.ts";
import { kneeShift,tailMask } from "../../apps/web/src/npc/fitness-layers.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { poseLink, readPose } from "../../apps/web/src/npc/fitness-link.ts";
import { sceneSet, scenes } from "../../apps/web/src/npc/fitness-scenes.ts";
import { Framing } from "../../apps/web/src/npc/fitness-camera.ts";
import { castMember, lookbookSet, movements, names, profile, sample, traits, type Profile } from "../../apps/web/src/npc/roster.ts";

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

it("skips unused rig images and shares only read-only expression buffers",async()=>{
  let images=0;
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>{images++;return {width:1,height:1};}});
  const bytes=readFileSync(new URL("../../apps/web/public/npc/athlete.glb",import.meta.url));
  const {scene}=await lineupLoader().parseAsync(Uint8Array.from(bytes).buffer,"");
  type Part=SkinnedMesh<SkinnedMesh["geometry"],MeshStandardMaterial>;
  const parts=()=>cloneRig(scene).model.getObjectsByProperty("isSkinnedMesh",true) as Part[];
  const first=parts(),second=parts();
  assert.equal(images,4);
  assert.deepEqual(first.filter(m=>m.material.map).map(m=>m.material.name).sort(),
    ["Human.body","Human.teeth_base","Human.tongue01"]);
  assert.ok(first.find(m=>m.material.name.includes("casualsuit"))!.material.normalMap);
  let shared=0;
  for(const [i,mesh] of first.entries()) {
    const a=mesh.geometry,b=second[i]!.geometry;
    assert.notEqual(a.getAttribute("position").array,b.getAttribute("position").array);
    assert.notEqual(mesh.material,second[i]!.material);
    if(!a.morphAttributes.position?.length) continue;
    const editable=mesh.material.name==="Human.body";
    for(const channel of ["position","normal"] as const) {
      const list=a.morphAttributes[channel]!,other=b.morphAttributes[channel]!;
      assert.notEqual(list,other);
      for(const [k,attr] of list.entries()) {
        assert.equal(attr.array===other[k]!.array,!editable);
        if(!editable) shared+=attr.array.byteLength;
      }
      list.push(list[0]!);
      assert.equal(list.length,other.length+1);
    }
  }
  assert.ok(shared>5*1024*1024);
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
  const pose=makePose(model,decodeCaptures(JSON.parse(gunzipSync(readFileSync(
    new URL("../../apps/web/public/npc/motion.bin",import.meta.url))).toString())));
  const meshes=model.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
  const skin=meshes[0]!;
  const hair=meshes.find(m=>!Array.isArray(m.material) && m.material.name.includes("ponytail"))!.geometry;
  const tail=tailMask(hair);
  assert.ok(tail.array.some(Boolean) && tail.array.some(x=>x===0));
  for(let i=0;i<hair.index!.count;i++) {
    assert.equal(tail.getX(hair.index!.getX(i)),tail.getX(hair.index!.getX(i-i%3)));
  }
  const suit=meshes.find(m=>!Array.isArray(m.material) && m.material.name.includes("casualsuit"))!.geometry;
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

it("retains the exercise grid and gives each dressed cast valid takes and clothing",()=>{
  for(const cast of [0,1,2]) for(const set of [0,1,2,3,4,5,lookbookSet]) {
    const row=names[0]!.map((_,i)=>castMember(i,set,cast));
    assert.equal(new Set(row.map(p=>3*p.stature+p.build)).size,9);
    for(const [i,p] of row.entries()) {
      if(set<3) assert.deepEqual(p,profile(i,set,cast));
      else {
        assert.ok(p.top!==2 && p.footwear && !p.surface);
        assert.ok(movements[p.motion]);
      }
      if(set===lookbookSet) {
        assert.ok(p.stance && p.grooming===0);
        assert.equal(p.bra,0);
        assert.deepEqual(readPose("#"+poseLink("one",i,set,cast,p,.3,0))!.profile,p);
        assert.deepEqual(readPose("#view=one&set="+set+"&cast="+cast+"&person="+i)!.profile,p);
      }
      for(const k of Object.keys(traits) as (keyof Profile)[]) assert.ok(traits[k][p[k]],k);
    }
  }
});

it("anchors a point through zoom and constrains pans to the original frame",()=>{
  for(const [u,v] of [[.1,.75],[.99,.01],[.5,.5],[0,1]] as const) {
    const f=new Framing();
    for(let i=0;i<12;i++) {
      f.step(1,u,v);
      assert.ok(Math.abs(f.x+u/f.zoom-u)<1e-12);
      assert.ok(Math.abs(f.y+v/f.zoom-v)<1e-12);
    }
    assert.equal(f.zoom,5);
    f.pan(-1,100);
    assert.equal(f.x,0);
    assert.equal(f.y,1-1/f.zoom);
    for(let i=0;i<12;i++) {
      f.step(-1,u,v);
      assert.ok(f.x>=0 && f.y>=0 && f.x+1/f.zoom<=1 && f.y+1/f.zoom<=1);
    }
    assert.equal(f.zoom,1);
    f.step(1);
    f.reset();
    assert.deepEqual(f,new Framing());
  }
});
it("restores a pose with overlapping impulses and bounds malformed links",()=>{
  const p=castMember(2,3,0);
  p.top=17;
  p.gesture=4;
  p.motion=13;
  const params=poseLink("one",2,3,0,p,.37,.81);
  params.append("impact","1.91,0.3");
  params.append("impact","0.51,0.9");
  params.set("zoom","3.2");
  params.set("kick-target","5");
  assert.equal(readPose("#"+params)!.target,5);
  for(const invalid of ["-1","7","0.5","foo","", "Infinity"]) {
    assert.equal(readPose("#view=detail&kick-target="+invalid)!.target,0);
  }
  const restored=readPose("#"+params)!;
  assert.deepEqual(restored.profile,p);
  assert.equal(restored.phase,.37);
  assert.equal(restored.seconds,.81);
  assert.equal(restored.camera.zoom,3.2);
  assert.deepEqual(restored.events,[{age:1.91,phase:.3},{age:.51,phase:.9}]);
  assert.deepEqual(readPose("#view=face&impact=.09,.421&direction=3")!.events,[{age:.09,phase:.421}]);
  assert.deepEqual(readPose("#view=face&impact=-1,.421")!.events,[]);
  assert.equal(readPose("#view=nine"),undefined);
  assert.equal(readPose("#view=face&"+("x".repeat(4096))),undefined);
  const bad=readPose("#view=detail&top=0.1&cast=-1&person=99&phase=NaN&yaw=Infinity&motion=300&tilt=1")!;
  assert.deepEqual(bad.profile,castMember(0,3,0));
  assert.equal(bad.phase,.28);
  assert.equal(bad.camera.yaw,.22);
  assert.equal(bad.camera.tilt,0);
  for(const s of ["0.1,1&impact=0.4,0","0.5,","-0.1,0","0,1.1","1.9,0","1.9,0&impact=0,0"]) {
    assert.deepEqual(readPose("#view=detail&impact="+s)!.events,[]);
  }
});

it("opens the scene gallery as independent, editable clothed profiles",()=>{
  assert.equal(new Set(scenes.map(s=>s.id)).size,9);
  for(const [index,scene] of scenes.entries()) {
    const pose=readPose("#scene="+scene.id)!;
    assert.equal(pose.set,sceneSet);
    assert.equal(pose.person,index);
    assert.equal(pose.view,scene.view);
    assert.equal(pose.phase,scene.phase);
    assert.equal(pose.camera.yaw,scene.yaw);
    assert.equal(pose.events[0]?.age,scene.pulse);
    assert.equal(pose.params.get("lighting"),scene.lighting);
    for(const cast of [0,1,2]) {
      const person=castMember(index,sceneSet,cast);
      if(cast) assert.equal(person.sex,cast-1);
      assert.equal(person.surface,0);
      assert.equal(movements[person.motion],scene.action);
      for(const [key,choices] of Object.entries(traits)) {
        assert.ok(choices[person[key as keyof Profile]],scene.id+" "+key);
      }
    }
    pose.profile.top=2;
    assert.notEqual(readPose("#scene="+scene.id)!.profile.top,2);
  }
  assert.equal(readPose("#scene=__proto__"),undefined);
});
