import assert from "node:assert/strict";
import { it } from "node:test";
import { impulseCloth, solveCloth, textiles } from "../../apps/web/src/npc/fitness-cloth.ts";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { azimuth, shell } from "../../apps/web/src/npc/fitness-hem.ts";
import { sections } from "../../apps/web/src/npc/fitness-sew.ts";
import { mountedBlade } from "../../apps/web/src/npc/fitness-sew-tie.ts";
import { weltGrade } from "../../apps/web/src/npc/fitness-sew-welts.ts";
import { panelContact } from "../../apps/web/src/npc/fitness-sew-surface.ts";
import { lapSurface } from "../../apps/web/src/npc/fitness-sew-lap.ts";
import { waistPalette } from "../../apps/web/src/npc/fitness-lap.ts";
import { actorScale } from "../../apps/web/src/npc/fitness-physique.ts";
import { bindContours, kneeShift } from "../../apps/web/src/npc/fitness-layers.ts";
import { legEvaluator } from "../../apps/web/src/npc/fitness-kinetic-leg.ts";
import { flowingTrim } from "../../apps/web/src/npc/fitness-sew-bodice.ts";
import { lapSections } from "../../apps/web/src/npc/fitness-hand-support.ts";
import { handle } from "../../apps/web/src/npc/fitness-hands.ts";
import { type MeshStandardMaterial, Group, MathUtils, Matrix4, Quaternion, BufferGeometry, Float32BufferAttribute, SkinnedMesh, Triangle, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { parseHair } from "../../apps/web/src/npc/fitness-hair.ts";
import { parseCollection, footwear, daywear, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { impactClock } from "../../apps/web/src/npc/fitness-impact.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { envelope } from "../../apps/web/src/npc/fitness-envelope.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { alternatives, dress, outfits, profile, sample, traits } from "../../apps/web/src/npc/roster.ts";

const columns=10,rows=11,span=.034;
const points=Float32Array.from(Array.from({length:rows*columns},(_,i)=>
  [0,1-Math.floor(i/columns)*span,(i%columns-(columns-1)/2)*span]).flat());
const grid={points,columns,open:true};
const path=Array.from({length:48},()=>({guide:points,capsules:new Float32Array(0)}));
const air={wind:0,gravity:9.80665,travel:0};
const hem=points.length-3*(columns/2);
const mean=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;

it("keeps the support fixed during a transverse impulse and settles after release",()=>{
  const velocity=new Float32Array(points.length);
  for(let i=0;i<points.length;i+=3) velocity[i]=.35;
  const pulse=impulseCloth(grid,textiles[0]!,velocity,1.6);
  assert.equal(pulse.length,97);
  assert.ok(pulse[0]!.every(x=>x===0));
  assert.ok(pulse.at(-1)!.every(x=>x===0));
  for(const frame of pulse) {
    assert.ok(frame.every(Number.isFinite));
    assert.ok(frame.subarray(0,columns*3).every(x=>x===0));
  }
  assert.ok(pulse[3]![hem]!>.007);
  assert.ok(pulse.some(f=>f[hem]!<-.001));
  const wool=impulseCloth(grid,textiles[7]!,velocity,1.6);
  assert.ok(Math.abs(wool[26]![hem]!-pulse[26]![hem]!)>.0002);
  assert.deepEqual(pulse,impulseCloth(grid,textiles[0]!,velocity,1.6));
  velocity[3]=NaN;
  assert.throws(()=>impulseCloth(grid,textiles[0]!,velocity,1.6),RangeError);
});

it("holds a suspended strip under gravity and responds to air across its face",()=>{
  assert.equal(textiles.length,traits.fabric.length);
  const cotton=textiles[0]!;
  const rest=solveCloth(grid,path,cotton,2,air);
  for(const row of rest) {
    assert.deepEqual(row.subarray(0,columns*3),points.subarray(0,columns*3));
    assert.ok(row.every(Number.isFinite));
    const stretch=points[hem+1]!-row[hem+1]!;
    assert.ok(stretch>0 && stretch<.001);
  }
  const tangent=solveCloth(grid,path,cotton,2,{...air,travel:5});
  assert.deepEqual(tangent,rest);
  const sail=(id:number,wind:number)=>
    mean(solveCloth(grid,path,textiles[id]!,2,{...air,wind}).map(p=>p[hem]!));
  const voile=sail(3,2.8),wool=sail(7,2.8);
  assert.ok(voile>wool+.035 && wool>.08);
  assert.ok(Math.abs(voile+sail(3,-2.8))<1e-5);
});

it("moves with a sliding support, holds the floor, and replays the loop",()=>{
  const cycle=path.map((_,i)=>{
    const guide=points.slice(),theta=i/path.length*2*Math.PI;
    for(let k=0;k<guide.length;k+=3) {
      guide[k]=.057*Math.sin(theta);
      guide[k+1]=guide[k+1]!-.47-.207*Math.cos(theta);
    }
    return {guide,capsules:Float32Array.from([-.07,.18,-.2,-.07,.18,.2,.045])};
  });
  const run=()=>solveCloth(grid,cycle,textiles[0]!,1.7,air);
  const first=run();
  assert.deepEqual(first,run());
  assert.ok(first[0]![hem+1]!<.024);
  for(const [i,p] of first.entries()) {
    assert.deepEqual(p.subarray(0,columns*3),cycle[i]!.guide.subarray(0,columns*3));
    for(let k=1;k<p.length;k+=3) assert.ok(p[k]!>.0059);
    const v=first[(i+1)%path.length]!;
    assert.ok(Math.abs(v[hem+1]!-p[hem+1]!)<.07);
  }
});

it("rejects invalid cloth paths before simulating",()=>{
  const cotton=textiles[0]!;
  for(const duration of [0,7,NaN]) assert.throws(()=>solveCloth(grid,path,cotton,duration,air));
  assert.throws(()=>solveCloth({...grid,columns:3},path,cotton,2,air));
  assert.throws(()=>solveCloth({...grid,limits:new Float32Array(4)},path,cotton,2,air));
  assert.throws(()=>solveCloth(grid,path,cotton,2,{...air,wind:Infinity}));
  assert.throws(()=>solveCloth(grid,path,{...cotton,bias:0},2,air));
  for(const capsules of [Float32Array.of(1,2),new Float32Array(7),Float32Array.of(1,2,3,4,5,6,-1)])
    assert.throws(()=>solveCloth(grid,path.map(f=>({...f,capsules})),cotton,2,air));
});

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;

it("rejects corrupt splits and coverage in the tailored collections",()=>{
  for(const [set,block] of [[tailoring,"lower:0"],[daywear,"inside:1"]] as const) {
    const raw=bytes(set.key);
    const mask=parseCollection(raw,set).blocks.get(block) as Uint8Array;
    assert.ok(mask.length);
    mask[0]=2;
    assert.throws(()=>parseCollection(raw,set),/pattern split|clothing coverage/);
  }
});

it("changes outfits without overwriting motion, weather, or individual body settings",()=>{
  const person=Object.freeze({...profile(1,0),motion:11,wind:3,hips:2});
  assert.throws(()=>dress(person,"constructor"));
  for(const title of Object.keys(outfits)) {
    const choice=dress(person,title);
    for(const key of ["motion","wind","hips","sex","face","age","style"] as const)
      assert.equal(choice[key],person[key],key);
    for(const key of Object.keys(traits) as (keyof typeof traits)[])
      assert.ok(traits[key][choice[key]],title+" / "+key);
  }
  for(const mode of ["wind","business","factory","dresses"]) {
    const tests=alternatives(person,mode);
    assert.equal(tests.length,3);
    assert.equal(new Set(tests.map(t=>t.name)).size,3);
    for(const t of tests) assert.equal(t.profile.motion,person.motion);
  }
});

it("finds the outside of a folded panel through the rear seam and after a pose change",()=>{
  const positions:number[]=[],index:number[]=[];
  // Two concentric tubes with the seam halfway through a triangle.
  for(const r of [.13,.18]) {
    const start=positions.length/3;
    for(let i=0;i<16;i++) {
      const angle=(i+.5)*Math.PI/8;
      for(const y of [.82,1.12]) positions.push(Math.sin(angle)*r,y,.025+Math.cos(angle)*r);
      const a=start+2*i,b=start+2*((i+1)%16);
      index.push(a,b,b+1,a,b+1,a+1);
    }
  }
  const g=new BufferGeometry();
  g.setAttribute("position",new Float32BufferAttribute(positions,3));
  g.setIndex(index);
  const layer=shell(g,()=>true);
  const near=[-1e-5,0,1e-5].map(x=>azimuth(x,-.127));
  for(const x of near) {
    assert.ok(Math.abs(layer.at(x,.95)-.18)<1e-6);
    assert.ok(Math.abs(layer.upper(x)-1.12)<.013);
    assert.ok(Math.abs(layer.lower(x)-.82)<.013);
  }
  const point=new Vector3();
  const offset=new Vector3(0,0,.025);
  layer.update(i=>point.fromBufferAttribute(g.getAttribute("position"),i).sub(offset).multiplyScalar(.9).add(offset));
  for(const x of near) assert.ok(Math.abs(layer.at(x,.95)-.162)<1e-6);
});

async function wardrobe() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const prop=new Group();
  scene.add(prop);
  const pose=makePose(scene,clips,prop);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),
    parseHead(bytes("head")),{
      hair:parseHair(bytes("hair")),footwear:parseCollection(bytes("footwear"),footwear),
      daywear:parseCollection(bytes("daywear"),daywear),tailoring:parseCollection(bytes("tailoring"),tailoring),
    });
  return {scene,look,pose,clips,prop};
}

it("keeps the gathered cuff outside the upper arm when reaching into a squat",async()=>{
  const {scene,pose,look}=await wardrobe();
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const posed=new BufferGeometry().setIndex(arm.geometry.index);
  const points=new Float32BufferAttribute(new Float32Array(3*arm.geometry.getAttribute("position").count),3);
  posed.setAttribute("position",points);
  const v=new Vector3(),normal=new Vector3();
  const person={...profile(0,0),sex:0,stature:0,ratio:1,frame:2,build:2,volume:3,
    adiposity:4,arms:3,chest:3,waist:3,hips:3,thighs:3,definition:2,age:1,top:43,bottom:25,
    legLength:1,legVolume:3,fabric:33,footwear:3,motion:1};
  for(const sleeveVolume of [3,1]) {
    look.apply({...person,sleeveVolume});
    const mesh=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const pin=mesh.geometry.getAttribute("trimPin");
    const path=pathFor(scene,pose,"squat",0,0,look,0);
    for(const phase of [.5,.1]) {
      pose("squat",sample("squat",phase),.86,0,footingFor(look,path));
      settlePose(scene,look,posesFor(path),phase);
      scene.updateMatrixWorld(true);
      look.move(phase,"squat",-1,path,3.2);
      scene.updateMatrixWorld(true);
      for(let i=0;i<points.count;i++) {
        arm.getVertexPosition(i,v).applyMatrix4(arm.matrixWorld);
        points.setXYZ(i,v.x,v.y,v.z);
      }
      const distance=envelope([posed],0,2.4);
      let min=Infinity,samples=0;
      for(let i=0;i<pin.count;i++) {
        if(pin.getW(i)>-.9 || pin.getX(i)>.058) continue;
        mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
        const gap=distance(v,normal);
        if(!Number.isFinite(gap)) continue;
        min=Math.min(min,gap);
        samples++;
      }
      assert.ok(min>.0002 && min<.012 && samples>100,
        "Cuff clearance "+[sleeveVolume,phase,samples,min]);
    }
  }
});

it("keeps fitted casual waistbands close without doubling the folded facing",async()=>{
  const {scene,look}=await wardrobe();
  let turn:SkinnedMesh|undefined;
  for(const bottom of [7,9,11,12]) {
    const sex=Number(bottom>10),full=3*sex;
    const p={...profile(0,0),top:0,bottom,fabric:0,sex,stature:1,ratio:1,frame:1+sex,build:1+sex,
      arms:full,waist:full,hips:full,thighs:full,chest:0,volume:full,core:3,support:3,adiposity:4*sex,definition:1+sex};
    look.apply(p);
    if(turn) assert.equal(turn.parent,null);
    const panel=scene.getObjectByName("Lower garment") as SkinnedMesh;
    const liner=scene.getObjectByName("Training body") as SkinnedMesh;
    const skin=shell(liner.geometry,()=>true),band=shell(panel.geometry,()=>true);
    for(let i=0;i<96;i++) {
      const u=i/2,h=band.upper(u)-.008;
      const gap=band.at(u,h)-skin.at(u,h);
      assert.ok(gap>.005 && gap<.0175,"Casual waist "+[bottom,i,gap]);
    }
    // The wide leg and gathered skirt include their own upper returns.
    // The two skirt hems share the lower draw with any new waist tape.
    turn=panel.getObjectByName(sex ? "Turned hem" : "Trouser facing") as SkinnedMesh|undefined;
    assert.equal(!!turn,bottom!==9);
    if(!turn) continue;
    assert.equal(turn.material,panel.material);
    const cut=turn.geometry.getAttribute("cutPosition");
    let waist=0,hem=0;
    for(let i=0;i<cut.count;i+=5) {
      if(cut.getY(i)>.875) waist++;
      else hem++;
    }
    assert.equal(waist>=40,bottom!==12);
    assert.equal(hem>=40,!!sex);
  }
});

it("grades the tee into both high and low waistbands through flexion and reach",async()=>{
  const {scene,look,pose}=await wardrobe();
  const slot=new Group();
  slot.add(scene);
  for(const sex of [0,1]) {
    const full=sex ? 3 : 0;
    const p={...profile(0,0),top:0,bottom:sex ? 5 : 6,fabric:0,sex,stature:sex,ratio:2-sex,frame:1+sex,build:1+sex,
      arms:full,waist:full,hips:full,thighs:full,chest:0,volume:full,core:3,support:3,adiposity:4*sex,definition:1+sex};
    const display=actorScale(p);
    look.apply(p);
    const tee=scene.getObjectByName("Humanfemale_casualsuit01") as SkinnedMesh;
    const trousers=scene.getObjectByName("Lower garment") as SkinnedMesh;
    assert.equal((tee.material as MeshStandardMaterial).polygonOffsetFactor,0);
    const facing=trousers.getObjectByName("Trouser facing") as SkinnedMesh;
    assert.ok(facing?.isSkinnedMesh && facing.material===trousers.material && facing.skeleton===trousers.skeleton);
    const rim=facing.geometry.getAttribute("position"),outer=trousers.geometry.getAttribute("cutPosition");
    const backing=scene.getObjectByName("Training body") as SkinnedMesh;
    const cover=shell(backing.geometry,()=>true);
    const map=trousers.geometry.getAttribute("panelCut");
    const upper=facing.geometry.getAttribute("cutPosition");
    assert.ok(rim.count>=70*5 && rim.count<115*5);
    for(let i=0;i<rim.count;i+=5) {
      const x=upper.getX(i),z=upper.getZ(i),y=upper.getY(i);
      const gap=Math.hypot(x,z-.025)-cover.at(azimuth(x,z),y);
      assert.ok(gap>.005 && gap<.014,"Loose waist "+[i,gap]);
      assert.ok(y>.94 && y<1.13);
    }
    let stitches=0;
    for(let j=0;j<outer.count;j++) if(outer.getY(j)>.9 && Math.abs(map.getW(j)-.94)<.00015) stitches++;
    assert.ok(stitches>=68,"Missing topstitching");
    const uv=tee.geometry.getAttribute("uv"),pos=tee.geometry.getAttribute("position");
    const panel=shell(tee.geometry,i=>uv.getY(i)<.431),lower=shell(trousers.geometry,()=>true);
    const measure=(pose:string)=>{
      let overlap=Infinity,ease=Infinity,widest=0;
      for(let i=0;i<48;i++) {
        const h=lower.upper(i);
        overlap=Math.min(overlap,(h-panel.lower(i))*display[1]);
        for(const d of [.008,.022]) {
          const clearance=lower.at(i,h-d)-panel.at(i,h-d);
          ease=Math.min(ease,clearance);
          widest=Math.max(widest,clearance);
        }
      }
      const label=[p.bottom,pose,overlap,ease,widest].join("/");
      assert.ok(overlap>.018 && ease>.002 && widest<.042,label);
    };
    measure("cut");
    const reference=pos.array.slice();
    const {bones,boneInverses}=tee.skeleton,hips=bones.findIndex(b=>b.name==="Hips");
    for(const motion of ["squat","raise"]) {
      const shift=kneeShift(p.ratio,motion);
      const path=pathFor(scene,pose,motion,shift,0,look,3.2);
      pose(motion,sample(motion,.5),.86,shift,footingFor(look,path),{gesture:0,phase:.5,broad:!!sex});
      settlePose(scene,look,posesFor(path)!,.5);
      scene.updateMatrixWorld(true);
      look.move(.5,motion,-1,path,3.2);
      slot.scale.set(...display);
      slot.updateMatrixWorld(true);
      const q=new Vector3(),frame=new Matrix4().multiplyMatrices(bones[hips]!.matrixWorld,boneInverses[hips]!).invert();
      panel.update(i=>tee.getVertexPosition(i,q).applyMatrix4(tee.matrixWorld).applyMatrix4(frame));
      lower.update(i=>trousers.getVertexPosition(i,q).applyMatrix4(trousers.matrixWorld).applyMatrix4(frame));
      measure(motion);
      assert.ok(facing.visible && facing.boundingSphere);
      const edge=new Vector3();
      for(let i=0;i<rim.count;i+=5) {
        edge.fromBufferAttribute(rim,i);
        const bend=edge.distanceTo(q.fromBufferAttribute(rim,i+2));
        assert.ok(bend>.0018 && bend<.0029,"Waist return "+[motion,i,bend]);
      }
      slot.scale.setScalar(1);
      slot.updateMatrixWorld(true);
    }
    look.apply({...p,bottom:0});
    assert.equal(facing.parent,null);
    assert.equal((tee.material as MeshStandardMaterial).polygonOffsetFactor,-1);
    look.apply(p);
    const restored=tee.geometry.getAttribute("position").array;
    assert.equal(restored.length,reference.length);
    assert.ok(reference.every((x,i)=>x===restored[i]),"Reselecting the trousers altered the binding");
  }
});


it("carries the zip and button-down openings outside the lap when squatting",async()=>{
  const {scene,look,pose}=await wardrobe();
  const field=bindContours(scene),piece=(key:string)=>scene.getObjectByName(key) as SkinnedMesh;
  const tee=piece("Humanfemale_casualsuit01"),jacket=piece("Jacket"),lower=piece("Lower garment");
  const p={...profile(0,0),sex:1,top:1,bottom:5,frame:2,stature:1,ratio:1,definition:2,arms:3,
    volume:3,build:2,adiposity:4,waist:3,hips:3,thighs:3,core:3,support:3,wind:0};
  const {bones,boneInverses}=tee.skeleton,pelvis=bones.findIndex(b=>b.name==="Hips");
  const original=tee.geometry.getAttribute("position");
  for(const top of [1,3]) {
    p.top=top;
    look.apply(p);
    const facing=piece("Jacket facing");
    assert.ok(facing.visible);
    const g=jacket.geometry,base=g.getAttribute("position"),uv=g.getAttribute("uv");
    assert.notEqual(base,original);
    const edge=g.getAttribute("binding"),cut=g.getAttribute("draped"),travel=g.getAttribute("clothDelta");
    const palette=waistPalette(tee.skeleton,{roll:field.roll.value,hinge:field.hinge,world:tee.matrixWorld});
    const outer=palette.select(g,.83),under=palette.select(lower.geometry,.656),lip=palette.select(facing.geometry,.81);
    const lap=lapSurface(lower.geometry),band=shell(lower.geometry,()=>true);
    const motion="squat",shift=kneeShift(p.ratio,motion);
    const path=pathFor(scene,pose,motion,shift,0,look,3.2);
    pose(motion,sample(motion,.5),.86,shift,footingFor(look,path),{gesture:0,phase:.5,broad:true});
    settlePose(scene,look,posesFor(path)!,.5);
    scene.updateMatrixWorld(true);
    look.move(.5,motion,-1,path,3.2);
    const inverse=new Matrix4().multiplyMatrices(bones[pelvis]!.matrixWorld,boneInverses[pelvis]!).invert();
    palette.update(inverse);
    band.update(under.articulated);
    lap.update(under.articulated);
    let reach=Infinity,depth=-Infinity,count=0,contact=0;
    const hem:Vector3[]=[];
    for(const {id} of outer.points) {
      if(uv.getY(id)>=.431 || edge.getX(id)!==0 || base.getY(id)>1.098) continue;
      const q=outer.clothed(id,cut,travel).clone();
      hem.push(q);
      const u=azimuth(q.x,q.z);
      const gap=band.upper(u)-q.y;
      if(Math.abs(base.getX(id))<.082 && base.getZ(id)>.068) {
        const press=q.clone();
        lap.project(press,.005,1);
        depth=Math.max(depth,press.distanceTo(q));
        count++;
      } else if(base.getZ(id)<.035) reach=Math.min(reach,gap);
    }
    const seam=facing.geometry;
    for(let i=0;i<seam.getAttribute("position").count;i+=8) {
      const q=lip.clothed(i,seam.getAttribute("draped"),seam.getAttribute("clothDelta"));
      if(hem.some(v=>v.distanceToSquared(q)<1.e-10)) contact++;
    }
    assert.ok(count>=7 && depth<.002 && reach>.014,[top,count,depth,reach].join("/"));
    assert.ok(contact>=70 && contact*8===seam.getAttribute("position").count);
  }
  look.apply({...p,bottom:0});
  assert.equal(jacket.geometry.getAttribute("position"),original);
  assert.equal(piece("Jacket facing").visible,false);
});

it("keeps the turned lining within a double layer of knit at both wrists",async()=>{
  const {scene,look}=await wardrobe();
  const v=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,top:0,sleeves:3,style:0,fabric:sex ? 4 : 0,adiposity:sex ? 4 : 1});
    const mesh=scene.getObjectByName("Sleeves") as SkinnedMesh;
    assert.ok(mesh.customDepthMaterial && mesh.castShadow);
    const g=mesh.geometry,p=g.getAttribute("position"),axis=g.getAttribute("sleeveAxis");
    const uv=g.getAttribute("uv");
    const {bones,boneInverses}=mesh.skeleton;
    const joint=(name:string)=>new Vector3().setFromMatrixPosition(
      boneInverses[bones.findIndex(b=>b.name===name)]!.clone().invert());
    for(const side of ["Left","Right"]) {
      const w=joint(side+"Hand"),inward=joint(side+"ForeArm").sub(w).normalize();
      const lip=new Map<number,Vector3>();
      let inspected=0;
      for(let i=0;i<p.count;i++) {
        if((p.getX(i)>0)!==(side==="Left")) continue;
        const along=uv.getY(i);
        if(axis.getW(i)>.99) lip.set(along,new Vector3().fromBufferAttribute(p,i));
        if(axis.getW(i)>.3) continue;
        v.fromBufferAttribute(p,i).sub(lip.get(along)!);
        const retreat=v.dot(inward);
        const thickness=v.addScaledVector(inward,-retreat).length();
        assert.ok(retreat>.010 && retreat<.017);
        assert.ok(thickness>.0017 && thickness<.004,"Inner cuff cuts across wrist");
        inspected++;
      }
      assert.ok(inspected>32);
    }
  }
});

it("preserves the recessed forearm under the open end of a long sleeve",async()=>{
  const {scene,look}=await wardrobe();
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const section=new Vector3();
  const joint=(name:string)=>new Vector3().setFromMatrixPosition(
    arm.skeleton.boneInverses[arm.skeleton.bones.findIndex(b=>b.name===name)]!.clone().invert());
  for(const sex of [0,1]) for(const top of [9,13]) {
    look.apply({...profile(0,0),top,sex,style:0});
    const p=arm.geometry.getAttribute("position"),covered=arm.geometry.getAttribute("covered");
    for(const side of ["Left","Right"]) {
      const wrist=joint(side+"Hand"),axis=joint(side+"ForeArm").sub(wrist).normalize();
      let checked=0;
      for(let i=0;i<p.count;i++) {
        section.fromBufferAttribute(p,i).sub(wrist);
        const depth=section.dot(axis);
        if(depth<.031 || depth>.086 || section.length()>.1) continue;
        checked++;
        assert.ok(covered.getX(i)<.95,"Wrist was cut off "+Math.round(depth*1000)+" mm into sleeve");
      }
      assert.ok(checked>20);
    }
  }
});

it("turns the coat cuff inside the sleeve and keeps the folded lining on the forearm",async()=>{
  const {scene,look,pose}=await wardrobe();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,top:9,bottom:8,build:2,frame:2,volume:3,arms:3,ease:1,style:0});
    const mesh=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const {bones}=mesh.skeleton,g=mesh.geometry;
    const cut=g.getAttribute("panelCut"),p=g.getAttribute("cutPosition");
    const weight=g.getAttribute("skinWeight"),joint=g.getAttribute("skinIndex");
    for(const motion of ["raise","curl"]) {
      const path=pathFor(scene,pose,motion,0,0,look,0);
      pose(motion,sample(motion,.5),.86);
      settlePose(scene,look,posesFor(path),.5);
      scene.updateMatrixWorld(true);
      look.move(.5,motion,-1,path,3.2);
      scene.updateMatrixWorld(true);
      const inverse=mesh.matrixWorld.clone().invert();
      for(const side of ["Left","Right"]) {
        const arm=bones.findIndex(b=>b.name===side+"ForeArm");
        const wrist=bones.find(b=>b.name===side+"Hand")!.getWorldPosition(new Vector3()).applyMatrix4(inverse);
        const inward=bones[arm]!.getWorldPosition(new Vector3()).applyMatrix4(inverse).sub(wrist).normalize();
        const point=new Vector3(),lip:number[]=[],inside:number[]=[];
        for(let i=0;i<cut.count;i++) {
          if(Math.round(cut.getW(i))!==1 || cut.getZ(i)>=0 || (p.getX(i)>0)!==(side==="Left")) continue;
          assert.ok(joint.getX(i)===arm && weight.getX(i)>.93);
          const depth=mesh.getVertexPosition(i,point).sub(wrist).dot(inward);
          if(cut.getZ(i)<-.05) inside.push(depth);
          if(cut.getZ(i)>-.002) lip.push(depth);
        }
        assert.ok(lip.length>=24 && inside.length>=24);
        assert.ok(Math.min(...lip)>.001 && Math.max(...lip)<.029);
        assert.ok(Math.min(...inside)-Math.max(...lip)>.039);
      }
    }
  }
});

// Compare the lit direction against the actual deformed cloth, including
// triangles across UV splits. Transform a short segment with Three's
// skinning routine, independently of the crease transport code.
function checkArmhole(mesh:SkinnedMesh,field=false) {
  const g=mesh.geometry,p=g.getAttribute("position"),n=g.getAttribute("normal");
  const cut=g.getAttribute("cutPosition"),chart=g.getAttribute("panelCut"),faces=g.index!;
  const weld=new Map<string,Vector3>();
  const sums:Vector3[]=[];
  const points:Vector3[]=[];
  const v=new Vector3(),u=new Vector3(),s=new Vector3();
  for(let i=0;i<p.count;i++) {
    const x=Math.abs(cut.getX(i)),y=cut.getY(i),z=cut.getZ(i);
    if(x<.167 || x>.238 || y<1.242 || y>1.323 || Math.abs(z-.014)>.075 || field && Math.round(chart.getW(i))>2) continue;
    const key=[cut.getX(i),y,z].map(x=>Math.round(x*1.e5)).join("/");
    if(!weld.has(key)) weld.set(key,new Vector3());
    sums[i]=weld.get(key)!;
  }
  const point=(i:number)=>points[i]??=mesh.getVertexPosition(i,new Vector3());
  for(let k=0;k<faces.count;k+=3) {
    const i=faces.getX(k),j=faces.getX(k+1),l=faces.getX(k+2);
    if(!sums[i] && !sums[j] && !sums[l]) continue;
    const a=point(i),b=point(j),c=point(l);
    v.subVectors(b,a).cross(u.subVectors(c,a));
    sums[i]?.add(v);sums[j]?.add(v);sums[l]?.add(v);
  }
  let accurate=0,total=0;
  sums.forEach((direction,i)=>{
    v.fromBufferAttribute(p,i).add(s.fromBufferAttribute(n,i));
    mesh.applyBoneTransform(i,v);
    v.sub(point(i)).normalize();
    if(direction.normalize().dot(v)>.985) accurate++;
    total++;
  });
  assert.ok(total>160 && accurate/total>.974,"Coat normals follow "+accurate+" of "+total+" crease points");
}


it("shares lift across the patch pockets and retains four rigid snaps on the field coat",async()=>{
  const {scene,look,pose}=await wardrobe();
  for(const sex of [1,0]) {
    const fitted=sex ? {build:0,frame:0,stature:0,ratio:2} :
      {build:2,frame:2,stature:1,ratio:1,volume:3,adiposity:4,arms:3,chest:3,waist:3,hips:3};
    look.apply({...profile(0,1),...fitted,sex,top:9,bottom:8,style:0});
    const mesh=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const g=mesh.geometry,cut=g.getAttribute("panelCut"),p=g.getAttribute("cutPosition");
    const part=(i:number)=>Math.round(cut.getW(i));
    const front=panelContact(g,p,1.18,1.469,.277,i=>[2,3,6].includes(part(i)));
    const point=new Vector3(),normal=new Vector3();
    let covered=0;
    for(let i=0;i<p.count;i++) {
      if(part(i)!==5 || p.getY(i)<1.242 || p.getY(i)>1.39 || p.getZ(i)<.066 || Math.abs(p.getX(i))>.152) continue;
      point.fromBufferAttribute(p,i);
      normal.set(.48*point.x,0,point.z-.021).normalize();
      const hit=front(point,normal);
      if(!hit) continue;
      assert.ok(hit.point.sub(point).dot(normal)>.002,"Shirt intersected the front at "+i);
      covered++;
    }
    assert.ok(covered>45);
    // Sample the outside of each chest flap. Use radii through the
    // turned edge and both adjacent panels in the same vertical plane.
    for(const side of [-1,1]) {
      let passes=0;
      for(const angle of [.88,.91,.93]) {
        normal.set(side*Math.sin(angle),0,Math.cos(angle));
        const read=(height:number)=>front(point.set(0,height,.023).addScaledVector(normal,.204),normal);
        let y=1.194;
        while(y<1.31) {
          const hit=read(y);
          if(hit && part(hit.i)===6) break;
          y+=.002;
        }
        if(y>=1.31) continue;
        const lo=read(y-.018),hi=read(y+.018);
        if(!lo || !hi) continue;
        let relief=0;
        for(let k=1;k<18;k++) {
          const p=read(y+(k-9)*.002);
          if(!p) continue;
          point.lerpVectors(lo.point,hi.point,k/18);
          relief=Math.max(relief,p.point.sub(point).dot(normal));
        }
        assert.ok(relief<.0049,"Raised pocket edge "+(relief*1000).toFixed(2)+" mm");
        passes++;
      }
      assert.ok(passes);
    }
    const snap:number[][]=[[],[],[],[]];
    for(let i=0;i<p.count;i++) {
      if(cut.getZ(i)>-1.5 || Math.hypot(cut.getX(i),cut.getY(i))<.995) continue;
      const quadrant=Number(p.getX(i)>0)+2*Number(p.getY(i)>1.124);
      snap[quadrant]!.push(i);
    }
    const path=pathFor(scene,pose,"raise",0,0,look,0);
    pose("raise",sample("raise",.5),.86);
    settlePose(scene,look,posesFor(path),.5);
    scene.updateMatrixWorld(true);
    look.move(.5,"raise",-1,path,3.2);
    scene.updateMatrixWorld(true);
    checkArmhole(mesh,true);
    for(const ids of snap) {
      assert.ok(ids.length>=12);
      const rim=ids.map(i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
      const center=rim.reduce((a,b)=>a.add(b),new Vector3()).divideScalar(rim.length);
      for(const point of rim) assert.ok(Math.abs(point.distanceTo(center)-.00665)<.00005);
    }
    const a=new Vector3(),b=new Vector3(),ix=g.index!.array;
    let longest=0,stretch=0,count=0;
    for(let k=0;k<ix.length;k++) {
      const i=ix[k]!,j=ix[k%3===2 ? k-2 : k+1]!;
      if(Math.round(cut.getW(i))!==6 || p.getY(i)<1.14) continue;
      const original=a.fromBufferAttribute(p,i).distanceTo(b.fromBufferAttribute(p,j));
      if(original<.001) continue;
      const distance=mesh.getVertexPosition(i,a).distanceTo(mesh.getVertexPosition(j,b));
      longest=Math.max(longest,distance-original);
      stretch=Math.max(stretch,distance/original);
      count++;
    }
    assert.ok(count>500 && longest<.006 && stretch<1.29,
      "Flap stretch "+stretch.toFixed(2)+" and excess "+(longest*1000).toFixed(1)+" mm");
  }
});

it("keeps the woven grain continuous around the bent elbow",async()=>{
  const {scene,look}=await wardrobe();
  const a=new Vector3(),b=new Vector3();
  for(const top of [9,7,12]) {
    look.apply({...profile(0,0),sex:1,top,bottom:6,stature:1,build:2,frame:2});
    const g=(scene.getObjectByName("Upper garment") as SkinnedMesh).geometry;
    const ix=g.index!.array,rest=g.getAttribute("cutPosition"),warp=g.getAttribute("warp");
    const axis=g.getAttribute("warpAxis");
    const count=[0,0];
    for(let k=0;k<ix.length;k++) {
      const i=ix[k]!,j=ix[k%3===2 ? k-2 : k+1]!;
      a.fromBufferAttribute(rest,i);
      b.fromBufferAttribute(rest,j);
      const x=Math.abs(a.x),station=.669*(x-.181)-.743*(a.y-1.398);
      if(x<.263 || x>.512 || station<.161 || station>.382) continue;
      const length=a.distanceTo(b);
      if(length<.0001) continue;
      const side=Number(a.x>0);
      count[side]=count[side]!+1;
      // The anisotropic highlight follows the curved warp through
      // the elbow, including the duplicate corners along an atlas seam.
      a.fromBufferAttribute(axis,i);
      b.fromBufferAttribute(axis,j);
      assert.ok(a.length()>.87 && a.y>.31 && a.normalize().dot(b.normalize())>.933,
        "Warp direction turned abruptly "+[top,i,j]);
      a.fromBufferAttribute(warp,i);
      b.fromBufferAttribute(warp,j);
      const r=Math.hypot(a.x,a.y),s=Math.hypot(b.x,b.y);
      // An adjacent point inside the sleeve must stay on the same
      // side of the axis, even where its ray crosses the old centre.
      const aligned=a.x*b.x+a.y*b.y>.56*r*s;
      assert.ok(r>.021 && aligned && a.distanceTo(b)<2.06*length,"Elbow warp "+[top,i,j]);
    }
    assert.ok(count.every(n=>n>900));
  }
});

it("limits the stretch of the work coat under both raised arms",async()=>{
  const {scene,look,pose}=await wardrobe();
  for(const sex of [0,1]) {
    look.apply({...profile(0,0),sex,top:9,bottom:8,stature:1,build:1,frame:1,definition:1,style:0});
    const mesh=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const skeleton=mesh.skeleton,g=mesh.geometry,rest=g.getAttribute("position");
    const indices=g.index!.array,weights=g.getAttribute("skinWeight");
    const joint=(name:string)=>new Vector3().setFromMatrixPosition(
      skeleton.boneInverses[skeleton.bones.findIndex(b=>b.name===name)]!.clone().invert());
    const ends=["Left","Right"].map(side=>{
      const root=joint(side+"Arm");
      return {root,axis:joint(side+"ForeArm").sub(root).normalize()};
    });
    const point=new Vector3();
    const samples=Array.from({length:rest.count},(_,i)=>{
      const position=new Vector3().fromBufferAttribute(rest,i);
      const {root,axis}=ends[Number(position.x<0)]!;
      point.copy(position).sub(root);
      const u=point.dot(axis);
      if(u<.048 || u>.208 || point.addScaledVector(axis,-u).length()>.11) return;
      let sum=0;
      for(let j=0;j<4;j++) {
        const w=weights.getComponent(i,j);
        assert.ok(w>=0);
        sum+=w;
      }
      assert.ok(Math.abs(sum-1)<1e-5);
      return {i,position,posed:new Vector3()};
    });
    for(const rise of [10,74,138]) {
      pose("raise",rise);
      scene.updateMatrixWorld(true);
      for(const v of samples) if(v) mesh.getVertexPosition(v.i,v.posed);
      let worst=0,n=0;
      for(let i=0;i<indices.length;i++) {
        const a=samples[indices[i]!]!,b=samples[indices[i-i%3+(i+1)%3]!]!;
        if(!a || !b) continue;
        n++;
        worst=Math.max(worst,a.posed.distanceTo(b.posed)-a.position.distanceTo(b.position));
      }
      assert.ok(n>3000 && worst<.027,"Work coat "+rise+"° added "+(1000*worst).toFixed(2)+" mm");
    }
  }
});

// A curved cuff can intersect the forearm from the outside or the
// upper arm from the inside. Measure the closest triangles of both
// limbs with their active elbow blend included.
function checkPoloOpening(mesh:SkinnedMesh,arm:SkinnedMesh) {
  const g=mesh.geometry,uv=g.getAttribute("panelCut"),p=g.getAttribute("cutPosition");
  const skin=arm.geometry.getAttribute("position"),ix=arm.geometry.index!.array;
  const samples=Array.from({length:skin.count},(_,i)=>arm.getVertexPosition(i,new Vector3()));
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),q=new Vector3();
  const face=new Triangle(a,b,c),point=new Vector3(),n=new Vector3();
  let min=Infinity,count=0;
  for(let i=0;i<p.count;i++) {
    if(uv.getW(i)!==.5 || uv.getZ(i)>.00001) continue;
    mesh.getVertexPosition(i,point);
    let d=Infinity,gap=Infinity;
    for(let j=0;j<ix.length;j+=3) {
      const x=ix[j]!;
      if(p.getX(i)*skin.getX(x)<0 || samples[x]!.distanceToSquared(point)>.05**2) continue;
      a.copy(samples[x]!); b.copy(samples[ix[j+1]!]!); c.copy(samples[ix[j+2]!]!);
      face.closestPointToPoint(point,q);
      const r=point.distanceToSquared(q);
      if(r>=d) continue;
      d=r;
      gap=Math.sign(q.sub(point).dot(face.getNormal(n)))*-Math.sqrt(r);
    }
    count++;
    min=Math.min(min,gap);
  }
  assert.ok(count>=128 && min>.00032 && min<.022,"Polo at the elbow "+[count,min]);
}

it("anchors both polo buttons to the front overlap through a reach and a squat",async()=>{
  const {scene,look,pose}=await wardrobe();
  for(const sex of [1,0]) {
    const fitted=sex ? {build:1,frame:1,ratio:1} :
      {build:2,frame:2,ratio:2,volume:3,adiposity:4,arms:3,chest:3,waist:3,hips:3};
    look.apply({...profile(0,0),...fitted,stature:1,sex,top:14,bottom:6,style:0,ease:1});
    const mesh=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const g=mesh.geometry,chart=g.getAttribute("panelCut"),p=g.getAttribute("cutPosition");
    const front=panelContact(g,p,1.242,1.52,.082,i=>chart.getW(i)===0 && chart.getZ(i)>=0);
    const rings:number[][]=[];
    let collar=0,cuffs=0;
    const hems=[new Set<string>(),new Set<string>()];
    for(let i=0;i<p.count;i++) {
      const part=chart.getW(i);
      assert.ok(part>=0 && part<=1);
      if(part===1) collar++;
      if(part===.5 && chart.getZ(i)<.019) {
        cuffs++;
        if(chart.getZ(i)<.00001) {
          const key=[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1e5)).join("/");
          hems[Number(p.getX(i)>0)]!.add(key);
        }
      }
      if(chart.getZ(i)>-.5 || Math.hypot(chart.getX(i),chart.getY(i))<.995) continue;
      const group=rings.find(ids=>Math.abs(p.getY(ids[0]!)-p.getY(i))<.015);
      if(group) group.push(i);
      else rings.push([i]);
    }
    assert.ok(collar>1350 && cuffs>80);
    // Each opening on the source grade has 64 distinct boundary
    // vertices. The tape must return to the edge around the back too.
    assert.deepEqual(hems.map(row=>row.size),[64,64]);
    assert.equal(rings.length,2);
    if(!sex) {
      // Sample the fall of the panel from the chest. A front-only
      // support grid used to leave a sharp return near the side.
      const read=panelContact(g,p,1.089,1.379,.249,i=>chart.getW(i)===0 && chart.getZ(i)>=0);
      const q=new Vector3(),normal=new Vector3(0,0,1);
      let worst=0,count=0;
      for(const side of [-1,1]) for(const offset of [.1125,.1375,.15,.1625,.175]) {
        let previous:number|undefined;
        for(let y=1.13;y<=1.27;y+=.01) {
          const hit=read(q.set(side*offset,y,.251),normal);
          if(hit && previous!==undefined) {worst=Math.max(worst,Math.abs(hit.point.z-previous));count++;}
          previous=hit?.point.z;
        }
      }
      assert.ok(count>110 && worst<.0135,"Polo fall across "+count+" stations reached "+worst+" m");
    }
    const center=new Vector3(),v=new Vector3(),z=new Vector3(0,0,1);
    for(const ids of rings) {
      assert.equal(ids.length,16);
      center.setScalar(0);
      for(const i of ids) center.add(v.fromBufferAttribute(p,i));
      center.divideScalar(ids.length);
      assert.ok(Math.abs(center.x-.004)<.0015 && center.y>1.346);
      const hit=front(center,z);
      assert.ok(hit && center.z-hit.point.z>.0007 && center.z-hit.point.z<.006);
    }
    for(const motion of ["raise","squat","curl"]) {
      const path=pathFor(scene,pose,motion,0,0,look,0);
      pose(motion,sample(motion,.5),.86);
      settlePose(scene,look,posesFor(path),.5);
      scene.updateMatrixWorld(true);
      look.move(.5,motion,-1,path,3.2);
      scene.updateMatrixWorld(true);
      if(motion==="curl") checkPoloOpening(mesh,scene.getObjectByName("Arm surface") as SkinnedMesh);
      else {
        checkArmhole(mesh);
        checkBends(mesh,"polo");
      }
      for(const ids of rings) {
        const rim=ids.map(i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
        center.setScalar(0);
        for(const point of rim) center.add(point);
        center.divideScalar(ids.length);
        for(const point of rim) assert.ok(Math.abs(point.distanceTo(center)-.0057)<.000025);
      }
    }
  }
});

// Measure the visible fold from posed triangles. The jacket gusset and
// the polo over the rib cage both have short edges between longer ones.
// Weld UV splits on the original cut before counting sharp creases.
function checkBends(mesh:SkinnedMesh,region:"polo"|"gusset") {
  const g=mesh.geometry,cut=g.getAttribute("cutPosition"),ix=g.index!.array;
  const rep=new Map<string,number>(),weld=new Int32Array(cut.count).fill(-1);
  for(let i=0;i<cut.count;i++) {
    const x=Math.abs(cut.getX(i)),y=cut.getY(i),z=cut.getZ(i);
    if(region==="polo") {
      if(x<.05 || x>.19 || y<1.115 || y>1.293 || z<.059) continue;
    } else if(x<.139 || x>.277 || y<1.195 || y>1.367 || Math.abs(z-.023)>.107) continue;
    const k=[cut.getX(i),y,z].map(v=>Math.round(v*1e5)).join("/");
    if(!rep.has(k)) rep.set(k,rep.size);
    weld[i]=rep.get(k)!;
  }
  const points:Vector3[]=[],edges=new Map<number,Vector3>();
  const point=(i:number)=>points[i]??=mesh.getVertexPosition(i,new Vector3());
  const a=new Vector3(),b=new Vector3(),limit=Math.cos(50*Math.PI/180);
  let count=0,sharp=0;
  for(let j=0;j<ix.length;j+=3) {
    const i=ix[j]!,k=ix[j+1]!,l=ix[j+2]!;
    if(weld[i]!<0 && weld[k]!<0 && weld[l]!<0) continue;
    a.subVectors(point(k),point(i)).cross(b.subVectors(point(l),point(i)));
    if(a.lengthSq()<1.e-22) continue;
    a.normalize();
    for(let t=0;t<3;t++) {
      const u=weld[ix[j+t]!]!,v=weld[ix[j+(t+1)%3]!]!;
      if(u<0 || v<0 || u===v) continue;
      const key=Math.min(u,v)*cut.count+Math.max(u,v);
      const previous=edges.get(key);
      if(previous) {
        if(a.dot(previous)<limit) sharp++;
        count++;
      } else edges.set(key,a.clone());
    }
  }
  const pass=region==="polo" ? count>1800 && sharp===0 : count>4000 && sharp<=10;
  assert.ok(pass,region+" exceeded 50 degrees on "+sharp+" of "+count+" edges");
}

function checkWelts(g:BufferGeometry,dinner:boolean) {
  const shell=g.getAttribute("panelCut"),rest=g.getAttribute("cutPosition"),frames=weltGrade(g);
  assert.ok(frames && frames.length===3);
  const point=panelContact(g,rest,.93,1.34,.305,i=>Math.round(shell.getW(i))===2);
  const v=new Vector3(),n=new Vector3();
  for(const [row,f] of frames.entries()) {
    const upper=row===2,width=upper ? .096 : .138;
    assert.equal(f.w<0,dinner && !upper);
    const ends=[-1,1].map(side=>{
      const s=side*width/2,angle=f.x+s/(side<0 ? f.y : f.z);
      n.set((row===0 ? -1 : 1)*Math.sin(angle),0,Math.cos(angle));
      v.copy(n).multiplyScalar(.174);
      v.z+=.027;
      v.y=Math.abs(f.w)+(upper ? .147 : -.074)*s;
      const end=point(v,n);
      assert.ok(end,"Pocket ends outside the jacket shell");
      return end.point;
    });
    const span=ends[0]!.distanceTo(ends[1]!);
    assert.ok(span>.87*width && span<1.08*width,"Pocket chord "+span+" for "+width);
  }
}

function checkWaistband(g:BufferGeometry) {
  const rest=g.getAttribute("cutPosition"),panel=g.getAttribute("panelCut");
  const columns=24;
  const top=new Float32Array(columns),seam=top.slice();
  for(let i=0;i<rest.count;i++) if(rest.getY(i)>.93) {
    const turn=.5+Math.atan2(rest.getX(i),rest.getZ(i)-.025)/(2*Math.PI);
    const k=Math.floor(turn*columns)%columns;
    const y=rest.getY(i),d=panel.getZ(i);
    top[k]=Math.max(top[k]!,y);
    if(d>.018 && d<.042) seam[k]=Math.max(seam[k]!,y+d);
  }
  for(let i=0;i<columns;i++) {
    assert.ok(top[i]!>.98 && Math.abs(seam[i]!-top[i]!)<.012,"Skirt band discontinuity at "+i);
  }
}

// Compare the draped back against the actual skin, independently
// of the convex sections that guide it during the fit.
function checkGather(g:BufferGeometry,body:BufferGeometry) {
  const cloth=panelContact(g,g.getAttribute("cutPosition"),.96,1.17,.144);
  const skin=panelContact(body,body.getAttribute("position"),.96,1.17,.144);
  const v=new Vector3(),n=new Vector3(0,0,-1);
  for(const x of [-.05,-.025,0,.025,.05]) for(let j=0;j<22;j++) {
    v.set(x,1.041+.004*j,-.074);
    const a=skin(v,n),b=cloth(v,n);
    assert.ok(a && b,"Open fabric return at the waist");
    const gap=a.point.z-b.point.z;
    assert.ok(gap>.003 && gap<.041,"Excess gap under the blouse "+gap);
  }
}

function checkGorge(g:BufferGeometry) {
  const cut=g.getAttribute("panelCut"),p=g.getAttribute("cutPosition");
  const facing=panelContact(g,p,1.341,1.518,.197,i=>Math.round(cut.getW(i))===4);
  const shirt=panelContact(g,p,1.2,1.518,.197,i=>Math.round(cut.getW(i))===5);
  const v=new Vector3(),n=new Vector3(0,0,1);
  const blade=panelContact(g,p,1.201,1.459,.069,i=>Math.round(cut.getW(i))===6);
  let samples=0;
  for(let j=0;j<12;j++) for(const x of [-.023,0,.023]) {
    v.set(x,1.274+.012*j,.162);
    const a=blade(v,n),b=shirt(v,n);
    if(!a || !b) continue;
    samples++;
    assert.ok(a.point.z>b.point.z+.0003,"Tie passes into shirt at "+x+" / "+v.y);
  }
  assert.ok(samples>22);
  for(const side of [-1,1]) {
    // Opening at the meeting of lapel and collar, with a rolled
    // outer edge on both the upper and lower sides of the notch.
    const width=(y:number)=>{
      for(let x=.154;x>=.055;x-=.003) {
        if(facing(v.set(x*side,y,.135),n)) return x;
      }
      return 0;
    };
    const high=width(1.457),middle=width(1.421),low=width(1.396);
    assert.ok(middle>.069 && middle+.012<Math.min(low,high),"Notch "+[high,middle,low]);
    for(const x of [.078,.084,.09]) {
      v.set(side*x,1.439,.124);
      const a=facing(v,n),b=shirt(v,n);
      assert.ok(a && (!b || a.point.z>b.point.z+.002),"Insufficient room under the jacket collar");
    }
  }
}

function checkBlade(g:BufferGeometry,path:ReturnType<typeof posesFor>) {
  const cut=g.getAttribute("panelCut"),p=g.getAttribute("position");
  const strip=mountedBlade(g);
  assert.ok(strip);
  assert.ok(path);
  const drive=strip.solve(path,3.2,4.8);
  assert.ok(drive);
  const saved=p.clone();
  const panel:number[]=[];
  let base=Infinity;
  for(let i=0;i<p.count;i++) {
    const tag=Math.round(cut.getW(i));
    if(tag===8) base=Math.min(base,p.getY(i));
    if(tag===8 || tag===6) panel.push(i);
  }
  const v=new Vector3(),q=new Vector3();
  let travel=0,step=0,kick=0;
  const first=new Float64Array(panel.length*3),prev=first.slice();
  for(let k=0;k<=36;k++) {
    p.array.set(saved.array);
    drive(k/36,[]);
    for(const [j,i] of panel.entries()) {
      v.fromBufferAttribute(p,i).sub(q.fromBufferAttribute(saved,i));
      if(k===0) v.toArray(first,3*j);
      else step=Math.max(step,v.distanceTo(q.fromArray(prev,3*j)));
      if(k===36) assert.equal(v.distanceTo(q.fromArray(first,3*j)),0);
      if(saved.getY(i)<base-.151 || Math.round(cut.getW(i))===8) assert.equal(v.length(),0);
      travel=Math.max(travel,v.length());
      v.toArray(prev,3*j);
    }
  }
  p.array.set(saved.array);
  drive(0,[{phase:0,age:.053,velocity:new Vector3(.65,0,.08),target:1}]);
  for(const [j,i] of panel.entries()) {
    v.fromBufferAttribute(p,i).sub(q.fromBufferAttribute(saved,i));
    kick=Math.max(kick,v.distanceTo(q.fromArray(first,3*j)));
  }
  p.array.set(saved.array);
  assert.ok(travel>.00045 && travel<.00781,"Blade travel "+travel);
  assert.ok(step>.0001 && step<.0058,"Blade step "+step);
  assert.ok(kick>.0001 && kick<.01561,"Impact response "+kick);
}

it("keeps a cabled sweater and its four turned edges upright through a deep bend and a reach",async()=>{
  const {scene,look,pose}=await wardrobe();
  const p={...profile(0,0),sex:0,top:13,bottom:5,fabric:14,style:0,
    frame:2,build:2,definition:2,stature:1,ratio:1,volume:3,chest:0,arms:3,
    core:3,waist:3,hips:3,thighs:3,support:3,adiposity:4};
  look.apply(p);
  const mesh=scene.getObjectByName("Upper garment") as SkinnedMesh;
  const edge=mesh.getObjectByName("Ribbed returns") as SkinnedMesh;
  assert.ok(edge?.isSkinnedMesh && edge.material===mesh.material && edge.skeleton===mesh.skeleton);
  const material=mesh.material as MeshStandardMaterial;
  assert.equal(material.normalMap?.name,"Cabled stockinette");
  const tile=material.normalMap!;
  const chart=mesh.geometry.getAttribute("panelCut");
  const kinds=new Set<number>();
  for(let i=0;i<chart.count;i++) {
    assert.ok(Number.isFinite(chart.getX(i)+chart.getY(i)+chart.getZ(i)));
    kinds.add(chart.getW(i));
  }
  assert.equal(kinds.size,3,"Expected separate body, sleeve, and rib charts");
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3();
  const g=mesh.geometry,v=g.getAttribute("position"),rest=g.getAttribute("cutPosition");
  const hem=edge.geometry,load=hem.getAttribute("position"),cut=hem.getAttribute("cutPosition");
  const point=(i:number)=>[rest.getX(i),rest.getY(i),rest.getZ(i)].join("/");
  const source=new Map<string,number>();
  for(let i=0;i<rest.count;i++) source.set(point(i),i);
  const openings=new Set<string>();
  const anchors:number[]=[];
  for(let i=0;i<cut.count;i+=5) {
    const j=source.get([cut.getX(i),cut.getY(i),cut.getZ(i)].join("/"));
    assert.ok(j!==undefined);
    anchors.push(j);
    openings.add(cut.getY(i)>1.34 ? "neck" : cut.getY(i)<1 ? "waist" : cut.getX(i)<0 ? "left" : "right");
  }
  assert.equal(openings.size,4);
  assert.ok(anchors.length>=180 && anchors.length<220,"An internal panel join grew a second turn");
  const face=(q:typeof v,i:number,j:number,k:number)=>{
    a.fromBufferAttribute(q,i);
    return b.fromBufferAttribute(q,j).sub(a).cross(c.fromBufferAttribute(q,k).sub(a));
  };
  for(const motion of ["raise","squat","heels"]) {
    const path=pathFor(scene,pose,motion,0,0,look,3.2);
    const seek=(t:number,portrait=false,crowd=false)=>{
      pose(motion,sample(motion,t),.86,0,footingFor(look,path));
      settlePose(scene,look,posesFor(path)!,t);
      scene.updateMatrixWorld(true);
      look.move(t,motion,-1,path,3.2,{seconds:0,speaking:false,portrait,crowd});
    };
    seek(.5);
    assert.ok(edge.visible && edge.boundingSphere);
    for(let i=0;i<anchors.length;i++) {
      const j=anchors[i]!;
      a.fromBufferAttribute(v,j);
      assert.ok(a.distanceTo(b.fromBufferAttribute(load,i*5))<1e-5,"Open rib at "+i);
      const depth=a.distanceTo(b.fromBufferAttribute(load,i*5+2));
      assert.ok(depth>.00088 && depth<.0027,"Flat edge at "+i);
    }
    const indices=g.index!.array;
    let flipped=0;
    for(let i=0;i<indices.length;i+=3) {
      const x=indices[i]!,y=indices[i+1]!,z=indices[i+2]!;
      n.copy(face(rest,x,y,z));
      if(n.dot(face(v,x,y,z))<0) flipped++;
    }
    assert.equal(flipped,0,motion+" turned stitches inside out");
    const strip=hem.index!.array,normal=hem.getAttribute("normal");
    for(let i=0;i<strip.length;i+=3) {
      const x=strip[i]!,y=strip[i+1]!,z=strip[i+2]!;
      n.fromBufferAttribute(normal,x).add(a.fromBufferAttribute(normal,y)).add(c.fromBufferAttribute(normal,z));
      assert.ok(n.dot(face(load,x,y,z))>0,motion+" reversed a binding triangle at "+i);
    }
    if(motion==="squat") {
      // Evaluate the ease in the articulated pelvis frame. The front
      // courses ride up by several centimetres as the thighs rise.
      const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
      const body=skin.geometry.getAttribute("position");
      const {bones,boneInverses}=mesh.skeleton;
      const hips=bones.findIndex(b=>b.name==="Hips");
      const frame=new Matrix4().multiplyMatrices(bones[hips]!.matrixWorld,boneInverses[hips]!).invert();
      const cover=shell(g,i=>rest.getY(i)>.855 && rest.getY(i)<1.21 &&
        rest.getZ(i)>.047 && Math.abs(rest.getX(i))<.253,true);
      cover.update(i=>mesh.getVertexPosition(i,a).applyMatrix4(mesh.matrixWorld).applyMatrix4(frame));
      let gap=Infinity,points=0;
      for(let i=0;i<body.count;i++) {
        if(body.getY(i)<1.018 || body.getY(i)>1.135 || body.getZ(i)<.11 || Math.abs(body.getX(i))>.126) continue;
        skin.getVertexPosition(i,a).applyMatrix4(skin.matrixWorld).applyMatrix4(frame);
        gap=Math.min(gap,cover.at(azimuth(a.x,a.z),a.y)-Math.hypot(a.x,a.z-.025));
        points++;
      }
      assert.ok(points>100 && gap>.003 && gap<.029,"Sweater ease "+[points,gap]);
    }
    if(motion!=="raise") continue;
    const reference=load.array.slice();
    seek(.12,true);
    assert.ok(edge.visible && hem.drawRange.count>0 && hem.drawRange.count<strip.length*.38);
    seek(.18,false,true);
    assert.ok(!edge.visible);
    seek(.5);
    assert.ok(edge.visible && hem.drawRange.count===strip.length);
    assert.ok(reference.every((x,i)=>x===load.array[i]),"Scrubbing changed the knit");
  }
  look.apply({...p,top:7});
  assert.equal(edge.parent,null);
  assert.ok(material.normalMap!==tile,"The jacket inherited the knit texture");
});

it("refits the collar with the throat and restores the same cut after a face change",async()=>{
  const {scene,look,pose}=await wardrobe();
  const a={...profile(0,0),sex:0,build:1,frame:1,face:4,age:1,asymmetry:1,
    expression:1,top:7,bottom:11,style:0,headMotion:1,motion:1};
  look.apply(a);
  const upper=scene.getObjectByName("Upper garment") as SkinnedMesh;
  const lower=scene.getObjectByName("Lower garment") as SkinnedMesh;
  const rest=upper.geometry,skirt=lower.geometry;
  const reference=rest.getAttribute("cutPosition").array.slice();
  look.apply({...a,skin:4,palette:12,glasses:1});
  assert.equal(upper.geometry===rest,true,"A colour change refitted the collar");
  // The live lower panel is already gathered over the thigh. A refit
  // must use its cut, never this posed shape, to size the jacket waist.
  const path=pathFor(scene,pose,"squat",0,0,look,3.2);
  pose("squat",sample("squat",.5),.86,0,footingFor(look,path));
  settlePose(scene,look,posesFor(path)!,.5);
  scene.updateMatrixWorld(true);
  look.move(.5,"squat",-1,path,3.2);
  look.apply({...a,face:0});
  const next=upper.geometry.getAttribute("cutPosition");
  let displacement=0;
  for(let i=0;i<next.count;i++) if(next.getY(i)>1.41)
    displacement=Math.max(displacement,Math.abs(next.getZ(i)-reference[3*i+2]!));
  assert.ok(displacement>.00012,"Missed collar change "+displacement);
  assert.equal(lower.geometry===skirt,true,"Changing the face refitted the skirt");
  look.apply(a);
  const restored=upper.geometry.getAttribute("cutPosition").array;
  assert.ok(reference.length===restored.length && reference.every((x,i)=>x===restored[i]));
});

it("re-presses trousers on a material switch and restores the previous crease",async()=>{
  const {scene,look}=await wardrobe();
  const a={...profile(0,0),sex:0,build:1,frame:1,top:0,bottom:6,style:0,fabric:1};
  look.apply(a);
  const lower=scene.getObjectByName("Lower garment") as SkinnedMesh;
  const cut=()=>lower.geometry.getAttribute("cutPosition").array;
  const original=cut().slice();
  look.apply({...a,fabric:12});
  const second=cut();
  assert.ok(original.some((x,i)=>Math.abs(x-second[i]!)>.0003),"Press ignored cloth stiffness");
  look.apply(a);
  const restored=cut();
  assert.ok(original.length===restored.length && original.every((x,i)=>x===restored[i]));
});

it("preserves the fitted button diameter when the jacket flexes at the waist or shoulders",async()=>{
  const {scene,look,pose}=await wardrobe();
  for(const [top,sex,count] of [[6,0,4],[7,1,2],[8,0,1]] as const) {
    look.apply({...profile(0,0),sex,top,bottom:top===6 ? 5 : 6,style:0,build:1,frame:1});
    const mesh=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const cut=mesh.geometry.getAttribute("panelCut"),p=mesh.geometry.getAttribute("cutPosition");
    checkWelts(mesh.geometry,top===8);
    checkTrouserFall((scene.getObjectByName("Lower garment") as SkinnedMesh).geometry,top!==6);
    if(top===6 || top===7) {
      let knot=0,blade=0,shade=0,wide=-Infinity,narrow=Infinity;
      let left=Infinity,right=-Infinity;
      for(let i=0;i<p.count;i++) {
        const piece=Math.round(cut.getW(i));
        if(piece===8) {
          knot++;
          wide=Math.max(wide,p.getX(i));
          narrow=Math.min(narrow,p.getX(i));
        }
        if(piece===6) {
          blade++;
          if(Math.abs(p.getY(i)-1.282)<.008) {
            left=Math.min(left,p.getX(i));
            right=Math.max(right,p.getX(i));
          }
        }
        shade=Math.max(shade,cut.getW(i)-piece);
      }
      assert.ok(knot>400 && blade>500 && wide-narrow>.029 && wide-narrow<.065);
      assert.ok(shade>.1 && shade<=.376);
      if(top===7) {
        assert.ok(right-left>.04 && right-left<.064,"Tie blade width "+(right-left));
        checkGorge(mesh.geometry);
      }
    }
    const rings:Array<{point:Vector3;ids:number[]}>=[];
    for(let i=0;i<p.count;i++) {
      if(cut.getZ(i)>-.5 || Math.hypot(cut.getX(i),cut.getY(i))<.995) continue;
      const point=new Vector3().fromBufferAttribute(p,i);
      const ring=rings.find(r=>r.point.distanceToSquared(point)<.032**2);
      if(ring) ring.ids.push(i);
      else rings.push({point,ids:[i]});
    }
    assert.equal(rings.length,count);
    for(const motion of ["squat","raise"]) {
      const path=pathFor(scene,pose,motion,0,0,look,0);
      pose(motion,sample(motion,.5),.86);
      settlePose(scene,look,posesFor(path),.5);
      scene.updateMatrixWorld(true);
      look.move(.5,motion,-1,path,3.2);
      scene.updateMatrixWorld(true);
      checkArmhole(mesh);
      if(top===7 && motion==="raise") checkBends(mesh,"gusset");
      if(top===7 && motion==="squat") checkBlade(mesh.geometry,posesFor(path));
      for(const {ids} of rings) {
        assert.ok(ids.length>=24);
        const rim=ids.map(i=>mesh.getVertexPosition(i,new Vector3()).applyMatrix4(mesh.matrixWorld));
        const center=rim.reduce((a,b)=>a.add(b),new Vector3()).divideScalar(rim.length);
        for(const v of rim) assert.ok(Math.abs(v.distanceTo(center)-(top===8 ? .0093 : .0101))<.000025);
      }
    }
  }
});

it("keeps the exposed waist under the tucked tee in deep flexion and on a resolution switch",async()=>{
  const {scene,look,pose}=await wardrobe();
  look.apply({...profile(0,0),definition:2,volume:3,build:2,frame:2,sex:0,style:2,top:15,
    bottom:7,fabric:0,sleeves:3,hips:3,waist:3,adiposity:4,chest:3,palette:12});
  const garment=(name:string)=>scene.getObjectByName(name) as SkinnedMesh;
  const tee=garment("Upper garment"),jeans=garment("Lower garment"),body=garment("Skin surface");
  const {bones,boneInverses}=tee.skeleton;
  const pelvis=bones.findIndex(b=>b.name==="Hips");
  const motion="squat",path=pathFor(scene,pose,motion,0,0,look,0);
  const inverse=new Matrix4(),q=new Vector3();
  const posed=(mesh:SkinnedMesh,i:number)=>mesh.getVertexPosition(i,q)
    .applyMatrix4(mesh.matrixWorld).applyMatrix4(inverse);
  const scan=(mesh:SkinnedMesh)=>{
    const pos=mesh.geometry.getAttribute("position");
    const cut=shell(mesh.geometry,i=>Math.abs(pos.getX(i))<.329);
    cut.update(i=>posed(mesh,i));
    return cut;
  };
  for(const crowd of [false,true,false]) for(const phase of [0,.25,.5]) {
    pose(motion,sample(motion,phase),.86,0);
    settlePose(scene,look,posesFor(path),phase);
    scene.updateMatrixWorld(true);
    look.move(phase,motion,-1,path,3.2,{seconds:phase*3.2,speaking:false,crowd});
    scene.updateMatrixWorld(true);
    inverse.multiplyMatrices(bones[pelvis]!.matrixWorld,boneInverses[pelvis]!).invert();
    const upper=scan(tee),lower=scan(jeans);
    const pos=body.geometry.getAttribute("position"),cover=body.geometry.getAttribute("covered");
    let count=0,depth=0;
    for(let i=0;i<pos.count;i++) {
      const y=pos.getY(i);
      if(y<.945 || y>1.13 || cover.getX(i)>.95) continue;
      const v=posed(body,i),a=azimuth(v.x,v.z);
      const outside=v.y>=upper.lower(a) ? upper.at(a,v.y) : 0;
      const inside=v.y<=lower.upper(a) ? lower.at(a,v.y) : 0;
      depth=Math.max(depth,Math.hypot(v.x,v.z-.025)-Math.max(outside,inside));
      count++;
    }
    assert.ok(count>400);
    assert.ok(depth<(crowd ? .0028 : .001),`Squat at ${phase}, crowd ${crowd}, ${1000*depth} mm`);
  }
});

it("preserves clearance around both knees when a fitted skirt folds under a tote",async()=>{
  const {scene,pose,clips,look,prop}=await wardrobe();
  look.apply({...profile(0,0),sex:0,top:12,bottom:11,arms:0,definition:2,build:2,ratio:1,frame:1,
    footwear:5,stature:1,volume:3,adiposity:4,waist:3,hips:3});
  const motion="pickup",clip=clips.get(motion);
  const track=pathFor(scene,pose,motion,0,clip?.distance,look,clip?.seconds);
  const mesh=scene.getObjectByName("Lower garment") as SkinnedMesh;
  const cut=mesh.geometry.getAttribute("cutPosition"),warp=mesh.geometry.getAttribute("warp");
  const n=new Vector3(),a=new Vector3(),body=new BufferGeometry();
  const p=new Float32BufferAttribute(new Float32Array(look.body.geometry.getAttribute("position").count*3),3);
  body.setAttribute("position",p);
  body.setIndex(look.body.geometry.index);
  let range=0;
  for(const t of [.18,.39,.569,.667]) {
    pose(motion,sample(motion,t),.86,0,footingFor(look,track));
    settlePose(scene,look,posesFor(track),t);
    scene.updateMatrixWorld(true);
    look.move(t,motion,-1,track,clip?.seconds??3.2);
    for(let i=0;i<p.count;i++) {
      look.body.getVertexPosition(i,a).applyMatrix4(look.body.matrixWorld);
      p.setXYZ(i,a.x,a.y,a.z);
    }
    const gap=envelope([body],.01,1.625),tote=prop.getWorldPosition(new Vector3());
    let left=Infinity,right=Infinity,box=Infinity;
    for(let i=0;i<cut.count;i++) if(cut.getY(i)<.90) {
      mesh.getVertexPosition(i,a).applyMatrix4(mesh.matrixWorld);
      const d=gap(a,n);
      if(cut.getX(i)>0) left=Math.min(left,d);
      else right=Math.min(right,d);
      a.sub(tote);
      box=Math.min(box,Math.max(Math.abs(a.x)-.149,Math.abs(a.y)-.154,Math.abs(a.z)-.146));
      range=Math.max(range,Math.abs(warp.getW(i)));
    }
    assert.ok(Math.min(left,right)>.009 && Math.max(left,right)<.09,"Knee clearances "+[t,left,right]);
    assert.ok(box>.002,"Tote clearance "+[t,box]);
  }
  assert.ok(range>.02 && range<=.481,"Warp shortening "+range);
});

it("drapes the hem over a seated lap before the floor can trap a knee outside",async()=>{
  const {scene,look,pose}=await wardrobe();
  const a=new Vector3(),n=new Vector3();
  const body=new BufferGeometry();
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const pos=new Float32BufferAttribute(new Float32Array(skin.geometry.getAttribute("position").count*3),3);
  body.setIndex(skin.geometry.index).setAttribute("position",pos);
  let prior:SkinnedMesh|undefined;
  for(const [top,bottom,motion] of [[12,11,"hero"],[17,2,"hero"],[13,12,"heels"]] as const) {
    const wide=top===17 ? {volume:3,build:2,frame:2,hips:3,thighs:3,adiposity:4,waist:3} : {};
    look.apply({...profile(0,0),sex:0,definition:1,build:1,ratio:1,stature:1,frame:1,
      top,bottom,footwear:3,fabric:top===12 ? 4 : 0,...wide});
    const panel=scene.getObjectByName(top===17 ? "Upper garment" : "Lower garment") as SkinnedMesh;
    if(prior) assert.equal(prior.parent,null,"The previous hem was retained");
    const turn=panel.getObjectByName("Turned hem") as SkinnedMesh;
    assert.ok(turn?.isSkinnedMesh && turn.material===panel.material && turn.skeleton===panel.skeleton);
    prior=turn;
    const cut=panel.geometry.getAttribute("cutPosition"),surface=panel.geometry.getAttribute("position");
    const path=pathFor(scene,pose,motion,0,0,look,0);
    const move=(t:number)=>{
      pose(motion,sample(motion,t),.86,0,footingFor(look,path));
      settlePose(scene,look,posesFor(path),t);
      scene.updateMatrixWorld(true);
      look.move(t,motion,-1,path,3.2);
    };
    let snapshot:Float32Array|undefined;
    for(const t of [0,.5]) {
      move(t);
      if(!t) snapshot=Float32Array.from(surface.array);
      for(let i=0;i<pos.count;i++) {
        skin.getVertexPosition(i,a).applyMatrix4(skin.matrixWorld);
        pos.setXYZ(i,a.x,a.y,a.z);
      }
      const gap=envelope([body],.001,.64);
      let floor=Infinity,clearance=Infinity,left=-Infinity,right=-Infinity;
      for(let i=0;i<cut.count;i++) {
        if(cut.getY(i)>.936) continue;
        panel.getVertexPosition(i,a).applyMatrix4(panel.matrixWorld);
        floor=Math.min(floor,a.y);
        clearance=Math.min(clearance,gap(a,n));
        if(a.x>.07 && a.x<.16) left=Math.max(left,a.z);
        if(a.x<-.07 && a.x>-.16) right=Math.max(right,a.z);
      }
      const edge=turn.geometry.getAttribute("position");
      assert.ok(turn.visible && edge.count>120 && turn.boundingSphere);
      const source=new Map<string,number>();
      const rest=turn.geometry.getAttribute("cutPosition");
      for(let i=0;i<cut.count;i++) source.set(a.fromBufferAttribute(cut,i).toArray().join("/"),i);
      for(let i=0;i<edge.count;i++) {
        turn.getVertexPosition(i,a);
        assert.ok(turn.boundingSphere.containsPoint(a));
        // The outer ring lies on the moving edge. The opposite side
        // turns back by about a millimetre on the same bone weights.
        if(i%5===0 || i%5===3) {
          const j=source.get(n.fromBufferAttribute(rest,i).toArray().join("/"));
          assert.notEqual(j,undefined);
          const d=a.distanceTo(panel.getVertexPosition(j!,n));
          assert.ok(i%5===0 ? d<.00002 : d>.0007 && d<.0018,"Detached hem "+[top,t,i,d]);
        }
        a.applyMatrix4(turn.matrixWorld);
        floor=Math.min(floor,a.y);
        clearance=Math.min(clearance,gap(a,n));
      }
      assert.ok(floor>-.002 && floor<.21,"Seated hem "+[top,t,floor]);
      assert.ok(Math.min(left,right)>.277,"Reach over both knees "+[top,t,left,right]);
      assert.ok(clearance>-.001,"Lap clearance "+[top,t,clearance]);
    }
    move(0);
    assert.deepEqual(surface.array,snapshot);
    if(top===12) {
      look.move(0,motion,-1,path,3.2,{seconds:0,speaking:false,portrait:true});
      assert.equal(turn.visible,false);
      look.move(0,motion,-1,path,3.2,{seconds:0,speaking:false,crowd:true});
      assert.equal(turn.visible,false);
      move(0);
      assert.equal(turn.visible,true);
      assert.deepEqual(surface.array,snapshot);
    }
  }
});

it("sews a print join and leaves duplicate vertices inside a dress panel unmarked",()=>{
  // Adjacent triangles stored as separate faces. Position and grain
  // are continuous across the first split, reversed in index order.
  for(const gap of [0,.00035,.28]) {
    const g=new BufferGeometry().setIndex([0,1,2,3,4,5]);
    g.setAttribute("position",new Float32BufferAttribute([
      0,1,0, .14,1,0, 0,1.15,0, .14,1,0, 0,1,0, .14,.85,0,
    ],3));
    g.setAttribute("uv",new Float32BufferAttribute([
      .1,.4, .2,.4, .1,.53, .2+gap,.4, .1,.4, .2,.27,
    ],2));
    g.setAttribute("panelCut",new Float32BufferAttribute(new Float32Array(24),4));
    flowingTrim(g,true);
    const cut=g.getAttribute("panelCut");
    for(const i of [0,1,3,4]) {
      const join=-cut.getW(i)-1;
      assert.ok(gap>.1 ? join===0 : join>.04,"Unexpected dress seam "+[gap,i,join]);
      assert.equal(cut.getZ(i),0,"Open edge lost at the split");
    }
  }
});

it("supports the skirt above a loaded thigh and kneecap under each palm",async()=>{
  const {scene,look,pose}=await wardrobe();
  const field=bindContours(scene);
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const identity=new Matrix4(),seconds=3.2;
  for(const [top,bottom,motion,t,adiposity] of [[13,11,"heels",.41,4],[13,11,"heels",.07,4],[16,2,"heels",.315,4],
    [18,2,"hero",.07,2],[13,11,"hero",.07,4]] as const) {
    const broad=top===13 && motion==="hero";
    const volume=broad ? 3 : 0;
    const p={...profile(0,0),sex:Number(broad),definition:1,build:2,frame:2,stature:1,ratio:1,volume,
      waist:volume,chest:0,hips:volume,thighs:volume,arms:0,support:3,core:3,footwear:0,fabric:0,top,bottom,adiposity};
    look.apply(p);
    const outer=scene.getObjectByName(bottom===11 ? "Lower garment" : "Upper garment") as SkinnedMesh;
    const path=pathFor(scene,pose,motion,0,0,look,seconds);
    pose(motion,sample(motion,t),.86,0,footingFor(look,path));
    settlePose(scene,look,posesFor(path),t);
    scene.updateMatrixWorld(true);
    field.tissue.apply(p);
    field.breath.fit(p,look.body.geometry);
    field.hinge.fit(look.body,field.tissue.surface,field.breath,undefined,skin,p);
    field.tissue.move(path,t,[],seconds);
    field.update();
    // Sample the final bent limb and panel triangles in the same
    // independent thigh frame. A linear skinned mesh misses the rise
    // at the front of the thigh, and a vertex-only test misses folds.
    const support=lapSections(skin,field,undefined,p,true);
    const surface=lapSections(skin,field,undefined,p,true);
    for(const detail of [false,true]) {
      look.move(t,motion,-1,path,seconds,{seconds:t*seconds,speaking:false,feet:detail});
      const body=[skin];
      if(detail) body.push(scene.getObjectByName("Knee surface") as SkinnedMesh);
      const legs=support(identity,body),cloth=surface(identity,[outer]);
      if(detail && top===18) {
        // The first free row used to rise above the waistband at a
        // flexed hip. Count only the side faces that point outwards
        // on the cut. Pleats in the front and back are free to turn.
        const g=outer.geometry,ix=g.index!.array,cut=g.getAttribute("cutPosition");
        const fit=legEvaluator(outer,field,p),a=new Vector3(),b=new Vector3(),c=new Vector3();
        fit.prepare();
        for(const side of [-1,1]) {
          let folded=0,area=0;
          for(let j=0;j<ix.length;j+=3) {
            const i=ix[j]!,u=ix[j+1]!,v=ix[j+2]!;
            a.fromBufferAttribute(cut,i);
            if(a.x*side<.125 || a.y<.8 || a.y>.975 || Math.abs(a.z-.025)>.095) continue;
            b.fromBufferAttribute(cut,u).sub(a);
            c.fromBufferAttribute(cut,v).sub(a);
            const weight=b.cross(c).x*side;
            if(weight<=1e-7) continue;
            area+=weight;
            fit.pose(i,a);
            fit.pose(u,b).sub(a);
            fit.pose(v,c).sub(a);
            if(b.cross(c).x*side< -1e-7) folded+=weight;
          }
          assert.ok(area>.015 && folded/area<.04,"Folded hip side "+[side,folded/area]);
        }
      }
      for(let i=0;i<2;i++) {
        let gap=1,sum=0,count=0;
        for(let x=-.034;x<=.052;x+=.004) for(let z=-.153;z<-.041;z+=.004) {
          const h=legs[i]!.at(x,z);
          if(h<.068) continue;
          const d=cloth[i]!.at(x,z)-h;
          gap=Math.min(gap,d);
          sum+=d;
          count++;
        }
        assert.ok(count>430,"Loaded area "+[top,i,count]);
        assert.ok(gap>.001,"Thigh penetration "+[top,i,detail,gap]);
        assert.ok(sum/count<.027,"Lifted beyond hand "+[top,i,detail,sum/count]);
        if(broad) {
          // The outside quarter of the bent thigh turns sharply at
          // the patella. A long triangle chord can cut through it even
          // if both endpoints respect the support.
          let crown=1;
          for(let x=.031;x<=.082;x+=.003) for(let z=-.125;z<-.031;z+=.003) {
            crown=Math.min(crown,cloth[i]!.at(x,z)-legs[i]!.at(x,z));
          }
          assert.ok(crown>.0008,"Kneecap clearance "+[i,detail,crown]);
        }
        if(!broad && top===13 && t===.07) {
          // A short pencil skirt is open below the side hem. Sample
          // the band of triangles directly over the widest part.
          let width=1;
          const q=new Vector3(),leg=legs[i]!,layer=cloth[i]!;
          for(let y=.19;y<=.214;y+=.004) for(let z=.068;z<=.096;z+=.004) {
            q.set(0,y,z).applyMatrix4(leg.space);
            width=Math.min(width,layer.widthAt(q.y,q.z)-leg.widthAt(q.y,q.z));
          }
          assert.ok(width>.001 && width<.025,"Outer thigh clearance "+[i,detail,width]);
        }
      }
    }
  }
});

// Reconstruct a printed cut in metres. Within a gore, warp and weft
// should have comparable texel density even near the flared hem.
function checkPrint(g:BufferGeometry,floral:boolean) {
  const p=g.getAttribute("cutPosition"),chart=g.getAttribute("panelCut"),ix=g.index!.array;
  const cross:number[]=[],down:number[]=[];
  const point=(i:number)=>{
    const section=Math.floor(chart.getX(i)+.5),s=chart.getX(i)-section;
    const width=(-chart.getW(i))%1;
    const x=s*width,y=chart.getY(i)-.25*s*x;
    return {x,y,section};
  };
  for(let i=0;i<p.count;i++) if(chart.getW(i)<-3) {
    assert.equal(chart.getW(i)>-4,floral);
    const {x,y,section}=point(i);
    const cut=(section+3)%8-3.5;
    const u=floral ? 1067+cut*31+455*x : 1865+568*y;
    const v=floral ? 515+455*y : 382+cut*37+568*x;
    assert.ok(floral ? u>783 && u<1349 && v>279 && v<752 : u>1569 && u<2159 && v>33 && v<733);
  }
  for(let i=0;i<ix.length;i++) {
    const a=ix[i]!,b=ix[i%3===2 ? i-2 : i+1]!;
    if(p.getY(a)>.59 || chart.getW(a)>=-3) continue;
    assert.ok(chart.getW(b)<-3);
    const u=point(a),v=point(b);
    if(u.section!==v.section) continue;
    const dy=p.getY(a)-p.getY(b);
    const length=Math.hypot(p.getX(a)-p.getX(b),dy,p.getZ(a)-p.getZ(b));
    if(length<.001) continue;
    const density=Math.hypot(u.x-v.x,u.y-v.y)/length;
    if(Math.abs(dy)<length*.44) cross.push(density);
    if(Math.abs(dy)>length*.81) down.push(density);
  }
  const median=(values:number[])=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]!;
  assert.ok(cross.length>200 && down.length>200);
  for(const ratio of [median(cross),median(down),median(cross)/median(down)])
    assert.ok(ratio>.8 && ratio<1.2,"Flared skirt grain density "+ratio);
}

it("keeps pleats above the floor, outside moving legs, and stable when seeking",async()=>{
  const {scene,look,pose,clips,prop}=await wardrobe();
  const a=new Vector3(),b=new Vector3(),n=new Vector3();
  const body=new BufferGeometry();
  const pos=new Float32BufferAttribute(new Float32Array(look.body.geometry.getAttribute("position").count*3),3);
  body.setIndex(look.body.geometry.index);
  body.setAttribute("position",pos);
  for(const top of [13,17]) {
    const p={...profile(0,0),top,bottom:12,sex:0,style:0,footwear:1,stature:1,frame:1,build:1,
      ratio:1,definition:1,softness:0};
    look.apply(p);
    const mesh=scene.getObjectByName((top===13 ? "Lower" : "Upper")+" garment") as SkinnedMesh;
    const g=mesh.geometry,rest=g.getAttribute("cutPosition"),surface=g.getAttribute("position");
    checkPrint(g,top===17);
    if(top===17) checkGather(g,look.body.geometry);
    else checkWaistband(g);
    const clock=impactClock();
    const move=(motion:string,k:number)=>{
      const clip=clips.get(motion);
      const track=pathFor(scene,pose,motion,0,clip?.distance,look,clip?.seconds);
      pose(motion,sample(motion,k/96),.86,0,footingFor(look,track));
      settlePose(scene,look,posesFor(track),k/96);
      scene.updateMatrixWorld(true);
      look.move(k/96,motion,clock.active,track,clip?.seconds??3.2);
    };
    for(const motion of ["squat","run","sprint"]) {
      for(const k of (motion==="squat" ? [0,24,48] : [0,12,16,34,38,40,49,54,67,81,91])) {
        move(motion,k);
        for(let i=0;i<pos.count;i++) {
          look.body.getVertexPosition(i,a).applyMatrix4(look.body.matrixWorld);
          pos.setXYZ(i,a.x,a.y,a.z);
        }
        const gap=envelope([body],.03,1.65);
        let floor=Infinity,nearest=Infinity;
        for(let i=0;i<rest.count;i++) if(rest.getY(i)<=1.01) {
          mesh.getVertexPosition(i,a).applyMatrix4(mesh.matrixWorld);
          floor=Math.min(floor,a.y);
          nearest=Math.min(nearest,gap(a,n));
        }
        assert.ok(floor>.003,top+" "+motion+" floor at "+k);
        assert.ok(nearest>.003,top+" "+motion+" leg at "+k+" = "+nearest);
      }
    }
    look.apply({...p,wind:3});
    move("idle",24);
    const sampleAt24=surface.array.slice();
    move("idle",63);
    assert.notDeepEqual(surface.array,sampleAt24);
    move("idle",24);
    assert.deepEqual(surface.array,sampleAt24);
    clock.strike(3,.75,.25);
    clock.advance(.114);
    move("idle",24);
    const thrown=surface.array.slice();
    assert.notDeepEqual(thrown,sampleAt24);
    assert.ok(look.displacements.every(v=>v.length()===0));
    clock.scrub(.6);
    move("idle",24);
    clock.scrub(.114);
    move("idle",24);
    assert.deepEqual(surface.array,thrown);
    clock.clear();
    move("idle",24);
    assert.deepEqual(surface.array,sampleAt24);
    let stretch=0;
    const ix=g.index!;
    for(let i=0;i<ix.count;i++) {
      const j=ix.getX(i),k=ix.getX(i-i%3+(i+1)%3);
      const now=a.fromBufferAttribute(surface,j).distanceTo(b.fromBufferAttribute(surface,k));
      const cut=a.fromBufferAttribute(rest,j).distanceTo(b.fromBufferAttribute(rest,k));
      stretch=Math.max(stretch,now-cut);
    }
    assert.ok(stretch<.035,"Spiked hem "+stretch);
    for(const width of [0,2]) {
      look.apply({...p,volume:width ? 3 : 0,adiposity:width ? 4 : 0,hips:width,thighs:width,
        chest:width,waist:width,ease:width,softness:3});
      const cut=mesh.geometry.getAttribute("cutPosition");
      let minHeight=Infinity;
      for(const k of [0,11,17,28,38,46,55,68,78,87]) {
        move("pickup",k);
        const center=prop.getWorldPosition(new Vector3());
        minHeight=Math.min(minHeight,center.y);
        for(const [side,sign] of [["Left",1],["Right",-1]] as const) {
          const palm=scene.getObjectByName(side+"HandMiddle1")!.getWorldPosition(a);
          const d=palm.distanceTo(b.set(sign*handle.knuckle,0,handle.depth).add(center));
          assert.ok(d<.019,"Lost grip at "+k+" by "+d);
        }
        let nearest=Infinity;
        for(let i=0;i<cut.count;i++) if(cut.getY(i)<=1.02) {
          mesh.getVertexPosition(i,a).applyMatrix4(mesh.matrixWorld).sub(center);
          nearest=Math.min(nearest,Math.max(Math.abs(a.x)-.149,Math.abs(a.y)-.154,Math.abs(a.z)-.146));
        }
        assert.ok(nearest>.002,"Skirt to tote clearance at "+k+" = "+nearest);
      }
      assert.ok(minHeight>.38 && minHeight<.61);
    }
  }
});
it("keeps isolated points from projecting through the work coat side seam",async()=>{
  const {scene,look}=await wardrobe();
  const apex=new Vector3(),step=new Vector3(),normal=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...profile(7,0),sex,top:9,bottom:8,style:0});
    const g=(scene.getObjectByName("Upper garment") as SkinnedMesh).geometry;
    const p=g.getAttribute("position"),ix=g.index!.array;
    const rings=new Map<number,Set<number>>();
    for(let i=0;i<ix.length;i++) {
      const a=ix[i]!,x=Math.abs(p.getX(a)),y=p.getY(a);
      if(x<.14 || x>.23 || y<1.238 || y>1.332 || Math.abs(p.getZ(a)-.022)>.076) continue;
      if(!rings.has(a)) rings.set(a,new Set());
      for(const k of [1,2]) rings.get(a)!.add(ix[i-i%3+(i+k)%3]!);
    }
    let worst=0;
    for(const [i,ring] of rings) {
      if(ring.size<5) continue;
      apex.fromBufferAttribute(p,i);
      normal.setScalar(0);
      for(const j of ring) normal.add(step.fromBufferAttribute(p,j).sub(apex));
      normal.normalize();
      let distance=Infinity;
      for(const j of ring) distance=Math.min(distance,normal.dot(step.fromBufferAttribute(p,j).sub(apex)));
      worst=Math.max(worst,distance);
    }
    assert.ok(rings.size>100 && worst<.005,"Side seam peak "+(1000*worst).toFixed(2)+" mm");
  }
});
it("keeps the thigh behind opaque cargo panels when the source has no coverage map",async()=>{
  const {look}=await wardrobe();
  const g=look.body.geometry;
  for(const fabric of [6,2,3,4]) {
    look.apply({...profile(3,0),top:9,bottom:8,fabric,style:13});
    const p=g.getAttribute("position"),mask=g.getAttribute("covered");
    let count=0;
    for(let i=0;i<p.count;i++) {
      const y=p.getY(i);
      if(y<.53 || y>.81 || Math.abs(p.getX(i))>.28) continue;
      count++;
      assert.equal(mask.getX(i),fabric===2 || fabric===3 ? 0 : 1);
    }
    assert.ok(count>100);
  }
});

it("clears a folded lap from both sides as the thigh rises and releases",()=>{
  const positions:number[]=[],faces:number[]=[];
  // The upper panel and the underside share a footprint. A contact
  // on the upper surface must choose the outward crossing.
  const up=new Vector3(0,.8,.6),tangent=new Vector3(0,-.6,.8);
  const p=new Vector3(),center=new Vector3(0,.895,.148);
  const place=(x:number,h:number,s:number)=>p.copy(center).addScaledVector(up,h)
    .addScaledVector(tangent,s).setX(x);
  for(const h of [0,-.032]) {
    const start=positions.length/3;
    for(let j=0;j<=16;j++) for(let i=0;i<=32;i++) {
      positions.push(...place(.011*(i-16),h,.01*(j-8)).toArray());
      if(!i || !j) continue;
      const k=start+j*33+i;
      faces.push(k,k-33,k-1,k-33,k-34,k-1);
    }
  }
  const g=new BufferGeometry().setIndex(faces);
  const cut=new Float32BufferAttribute(positions,3);
  g.setAttribute("cutPosition",cut);
  const lap=lapSurface(g);
  for(const lift of [0,.012,0]) {
    lap.update(i=>p.fromBufferAttribute(cut,i).addScaledVector(up,lift));
    for(const x of [-.085,-.035,0,.035,.085]) {
      const q=place(x,lift-.0035,.018).clone();
      lap.project(q,.009,1);
      const clearance=q.sub(center).dot(up)-lift;
      assert.ok(clearance>.003 && clearance<.013,`Lap height ${clearance} at ${x}`);
      q.copy(place(x,lift+.022,.014));
      const free=q.clone();
      lap.project(q,.009,1);
      assert.deepEqual(q,free);
    }
  }
});

it("holds the pinstriped placket under the skirt band with rigid buttons and a continuous sleeve grain",async()=>{
  const {scene,look,pose}=await wardrobe();
  const p={...profile(0,0),frame:1,build:1,stature:1,sex:0,top:12,bottom:11,palette:12,fabric:0};
  look.apply(p);
  const top=scene.getObjectByName("Upper garment") as SkinnedMesh;
  const chart=top.geometry.getAttribute("panelCut");
  const cut=top.geometry.getAttribute("cutPosition");
  const buttons:number[][]=[];
  const origin=new Vector3(),v=new Vector3();
  checkWaistband((scene.getObjectByName("Lower garment") as SkinnedMesh).geometry);
  let sleeve=0;
  for(let i=0;i<cut.count;i++) {
    if(chart.getZ(i)<-.5 && Math.hypot(chart.getX(i),chart.getY(i))>.995) {
      const y=cut.getY(i);
      const group=buttons.find(ids=>Math.abs(cut.getY(ids[0]!)-y)<.025);
      if(group) group.push(i);
      else buttons.push([i]);
    }
    if(Math.round(chart.getW(i)*4)!==3) continue;
    sleeve++;
    assert.ok(Math.abs(1-Math.hypot(chart.getX(i),chart.getY(i)))<1.e-5);
  }
  assert.ok(sleeve>1300);
  assert.ok(buttons.length>=4 && buttons.length<=6);
  for(const motion of ["hero","raise"]) {
    const path=pathFor(scene,pose,motion,0,0,look,0);
    pose(motion,sample(motion,.5),.86);
    settlePose(scene,look,posesFor(path),.5);
    scene.updateMatrixWorld(true);
    look.move(.5,motion,-1,path,3.2);
    scene.updateMatrixWorld(true);
    for(const ids of buttons) {
      assert.equal(ids.length,16);
      origin.setScalar(0);
      for(const i of ids) origin.add(top.getVertexPosition(i,v));
      origin.divideScalar(ids.length);
      for(const i of ids)
        assert.ok(Math.abs(origin.distanceTo(top.getVertexPosition(i,v))-.0051)<.000025);
    }
  }
});


function checkTrouserFall(g:BufferGeometry,straight:boolean) {
  const p=g.getAttribute("cutPosition"),panel=g.getAttribute("panelCut");
  assert.equal(panel.itemSize,4);
  for(const side of [-1,1]) {
    const levels=sections(p,g.index!.array,.147,.497,.035,side);
    assert.ok(levels.length>=11);
    const opening=levels[1]!,knee=levels[9]!;
    const ratio=opening.girth/knee.girth;
    assert.ok(ratio>(straight ? .83 : .773) && ratio<1.1,"Ankle and knee girths "+[opening.girth,knee.girth]);
    let lo=Infinity,hi=-Infinity,behind=Infinity,out=-Infinity;
    for(let i=0;i<p.count;i++) {
      if(p.getX(i)*side<=0 || p.getY(i)<.234 || p.getY(i)>.402) continue;
      const x=panel.getZ(i)-.18,z=panel.getW(i)-.91;
      lo=Math.min(lo,x);hi=Math.max(hi,x);behind=Math.min(behind,z);out=Math.max(out,z);
    }
    assert.ok(lo<-.054 && hi>.054 && behind<-.064 && out>.064,"Seam outside trouser cut");
  }
}


// Reconstruct the seam across the outside cut and its facing after
// movement. An unpinned facing drifts off the crease during a heel lift.
function checkTurn(g:BufferGeometry) {
  const p=g.getAttribute("position"),cut=g.getAttribute("panelCut"),ix=g.index!.array;
  const a=new Vector3(),b=new Vector3(),spans=new Map<number,number>();
  for(let j=0;j<ix.length;j++) {
    const u=ix[j]!,v=ix[j%3===2 ? j-2 : j+1]!;
    const inside=cut.getW(u)<.5;
    if(inside===(cut.getW(v)<.5)) continue;
    const anchor=inside ? v : u;
    const d=a.fromBufferAttribute(p,u).distanceTo(b.fromBufferAttribute(p,v));
    spans.set(anchor,Math.min(d,spans.get(anchor)??Infinity));
  }
  assert.ok(spans.size>=70);
  checkLining(g);
  for(const d of spans.values()) assert.ok(d>.00042 && d<.0011,"Turned edge distance "+d);
}


// Where the lip returns up the leg, a radial ray must reach the
// outside panel before its lining. The open side is intentionally free.
function checkLining(g:BufferGeometry) {
  const chart=g.getAttribute("panelCut"),p=g.getAttribute("position");
  const outside=panelContact(g,p,0,.25,.34,i=>chart.getW(i)>.5);
  const q=new Vector3(),n=new Vector3();
  let samples=0;
  for(let i=0;i<p.count;i++) if(chart.getW(i)<.5) {
    q.fromBufferAttribute(p,i);
    n.set(q.x-.19*Math.sign(q.x),0,q.z-.019).normalize();
    const anchor=outside(q,n);
    if(!anchor || anchor.point.distanceTo(q)>.035) continue;
    samples++;
    assert.ok(n.dot(anchor.point.sub(q))>.00024,"Lining protrudes from cuff at "+i);
  }
  assert.ok(samples>120);
}

it("rests both trouser shins on the floor through heel sitting",async()=>{
  const {scene,look,pose}=await wardrobe();
  const field=bindContours(scene),point=new Vector3();
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  for(const [top,bottom] of [[10,0],[12,5]] as const) {
    const p={...profile(0,0),sex:0,stature:1,build:1,frame:1,definition:1,ratio:0,volume:0,
      top,bottom,footwear:0,adiposity:1,support:3};
    look.apply(p);
    const mesh=scene.getObjectByName(top===10 ? "Upper garment" : "Lower garment") as SkinnedMesh;
    const rest=mesh.geometry.getAttribute("cutPosition");
    const sampleLeg=legEvaluator(mesh,field,p);
    field.tissue.apply(p);
    field.breath.fit(p,look.body.geometry);
    field.hinge.fit(look.body,field.tissue.surface,field.breath,undefined,skin,p);
    const path=pathFor(scene,pose,"heels",0,0,look,3.2);
    for(const t of [0,.63]) {
      pose("heels",sample("heels",t),.86,0,footingFor(look,path));
      settlePose(scene,look,posesFor(path),t);
      scene.updateMatrixWorld(true);
      look.move(t,"heels",-1,path,3.2);
      field.tissue.move(path,t,[],3.2);
      field.update();
      sampleLeg.prepare();
      for(const sign of [-1,1]) {
        let low=Infinity;
        for(let i=0;i<rest.count;i++) {
          if(sign*rest.getX(i)<.06 || rest.getY(i)<.133 || rest.getY(i)>.305) continue;
          sampleLeg.pose(i,point).applyMatrix4(mesh.matrixWorld);
          low=Math.min(low,point.y);
        }
        assert.ok(low>.0005 && low<.012,"Shin contact "+[top,t,sign,low]);
      }
    }
  }
});

it("drapes both trouser cuffs around the boot when it returns after kneeling",async()=>{
  const {scene,look,pose}=await wardrobe();
  look.apply({...profile(0,0),sex:1,stature:1,build:1,frame:1,definition:2,ratio:1,style:0,
    top:7,bottom:6,footwear:5,fabric:4});
  const garment=scene.getObjectByName("Lower garment") as SkinnedMesh;
  const shoe=scene.getObjectByName("Footwear") as SkinnedMesh;
  const cut=garment.geometry.getAttribute("cutPosition"),pos=garment.geometry.getAttribute("position");
  const near=Array.from({length:cut.count},(_,i)=>i).filter(i=>cut.getY(i)<.212);
  const q=new Vector3(),n=new Vector3();
  const move=(name:"hero"|"squat"|"calf")=>{
    const path=pathFor(scene,pose,name,0,0,look,0);
    return ()=>{
      pose(name,sample(name,.5),.86,0,footingFor(look,path));
      settlePose(scene,look,posesFor(path),.5);
      scene.updateMatrixWorld(true);
      look.move(.5,name,-1,path,3.2);
      scene.updateMatrixWorld(true);
      checkTurn(garment.geometry);
      return near.map(i=>pos.getY(i));
    };
  };
  const hero=move("hero"),squat=move("squat");
  move("calf")();
  const bent=hero();
  assert.equal(shoe.visible,false);
  let ground=Infinity;
  for(const i of near) ground=Math.min(ground,garment.getVertexPosition(i,q).applyMatrix4(garment.matrixWorld).y);
  assert.ok(ground>.001 && ground<.045,"Lower edge above ground "+ground);
  const standing=squat();
  assert.equal(shoe.visible,true);
  assert.ok(standing.some((y,i)=>Math.abs(y-bent[i]!)>.016));
  const points=new Float32BufferAttribute(new Float32Array(shoe.geometry.getAttribute("position").count*3),3);
  for(let i=0;i<points.count;i++) {
    shoe.getVertexPosition(i,q).applyMatrix4(shoe.matrixWorld);
    points.setXYZ(i,q.x,q.y,q.z);
  }
  const clearance=envelope([new BufferGeometry().setIndex(shoe.geometry.index).setAttribute("position",points)],-.06,.37);
  for(const side of [-1,1]) {
    let minimum=Infinity,touches=0;
    for(const i of near) {
      if(cut.getX(i)*side<0) continue;
      const d=clearance(garment.getVertexPosition(i,q).applyMatrix4(garment.matrixWorld),n);
      minimum=Math.min(minimum,d);
      if(d<.012) touches++;
    }
    assert.ok(minimum>-.002 && touches>20,"Boot clearance "+[side,minimum,touches]);
  }
  assert.deepEqual(hero(),bent);
  assert.equal(shoe.visible,false);
});

it("keeps the skirt surface off the rotating kneecap through a wide pickup",async()=>{
  const {scene,pose,clips,look}=await wardrobe();
  look.apply({...profile(0,0),sex:1,top:12,bottom:11,build:2,frame:1,definition:2,volume:3,
    stature:1,ratio:1,arms:2,hips:3,waist:3,thighs:3,chest:3,adiposity:4,footwear:1,softness:3});
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const garment=scene.getObjectByName("Lower garment") as SkinnedMesh;
  const clip=clips.get("pickup");
  const path=pathFor(scene,pose,"pickup",0,clip?.distance,look,clip?.seconds);
  const cut=garment.geometry.getAttribute("cutPosition"),faces=garment.geometry.index!;
  const g=skin.geometry,p=g.getAttribute("position"),joint=g.getAttribute("skinIndex"),load=g.getAttribute("skinWeight");
  const points=new Float32BufferAttribute(new Float32Array(3*p.count),3);
  const body=new BufferGeometry().setAttribute("position",points).setIndex(g.index);
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),q=new Vector3(),n=new Vector3();
  const rotation=new Quaternion(),turn=new Quaternion();
  const {bones,boneInverses}=skin.skeleton;
  const read=(i:number,v:Vector3)=>garment.getVertexPosition(faces.getX(i),v).applyMatrix4(garment.matrixWorld);
  for(const t of [.39,.548]) {
    pose("pickup",sample("pickup",t),.86,0,footingFor(look,path));
    settlePose(scene,look,posesFor(path),t);
    scene.updateMatrixWorld(true);
    look.move(t,"pickup",-1,path,clip?.seconds??3.2);
    scene.updateMatrixWorld(true);
    const forward=bones.map((bone,i)=>new Vector3(0,0,1).transformDirection(skin.bindMatrixInverse.clone()
      .multiply(bone.matrixWorld).multiply(boneInverses[i]!).multiply(skin.bindMatrix)));
    // Reconstruct the posed kneecap with a quaternion arc, independent
    // of the sine weights used to project the cloth onto its surface.
    for(let i=0;i<p.count;i++) {
      skin.getVertexPosition(i,q);
      const y=p.getY(i),z=p.getZ(i);
      if(y>.355 && y<.672 && z>.022 && load.getX(i)*load.getY(i)>0) {
        const u=forward[joint.getX(i)]!,v=forward[joint.getY(i)]!;
        const rise=.19*MathUtils.smoothstep(u.angleTo(v),.48,1.58)-.05;
        const track=Math.exp(-(((y-.515)/.055)**2+((Math.abs(p.getX(i))-.136)/.042)**2));
        const alpha=MathUtils.clamp(load.getY(i)+.62*rise*track,0,1);
        rotation.identity().slerp(turn.setFromUnitVectors(u,v),alpha);
        // Quadratic blend across the 42 mm round on the front of the knee.
        const reach=z<.064 ? (z-.022)**2/.084 : z-.043;
        const span=(1-MathUtils.smoothstep(Math.abs(y-.514),.127,.154))*reach*MathUtils.smoothstep(z,.014,.078);
        q.addScaledVector(a.copy(u).applyQuaternion(rotation),span)
          .addScaledVector(u,-span*load.getX(i)).addScaledVector(v,-span*load.getY(i));
      }
      q.applyMatrix4(skin.matrixWorld);
      points.setXYZ(i,q.x,q.y,q.z);
    }
    const gap=envelope([body],.1,1.2);
    let clear=Infinity,count=0;
    for(let j=0;j<faces.count;j+=3) {
      if(cut.getY(faces.getX(j))>.74) continue;
      read(j,a);read(j+1,b);read(j+2,c);
      // Check inside each triangle too. A broad panel can cut across
      // the patella even though every corner clears the skin.
      clear=Math.min(clear,gap(a,n),gap(q.lerpVectors(a,b,.5),n),gap(q.copy(a).add(b).add(c).divideScalar(3),n));
      count++;
    }
    assert.ok(count>200 && clear>.006 && clear<.04,"Skirt clearance "+[t,count,clear]);
  }
});

it("sizes each long sleeve to its own wrist before a loaded bend",async()=>{
  const {scene,look}=await wardrobe();
  for(const [top,sex,build,frame] of [[7,1,2,0],[11,1,1,2],[8,1,2,0],[6,0,2,2],[12,0,0,0]] as const) {
    look.apply({...profile(0,0),top,sex,build,frame,style:0});
    const mesh=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const g=mesh.geometry,p=g.getAttribute("position"),sk=mesh.skeleton;
    const origin=(name:string)=>new Vector3().setFromMatrixPosition(
      sk.boneInverses[sk.bones.findIndex(b=>b.name===name)]!.clone().invert());
    for(const side of ["Left","Right"]) {
      const wrist=origin(side+"Hand"),axis=wrist.clone().sub(origin(side+"ForeArm")).normalize();
      let end=-Infinity;
      const v=new Vector3();
      for(let i=0;i<p.count;i++) {
        v.fromBufferAttribute(p,i).sub(wrist);
        if(v.length()<.11) end=Math.max(end,v.dot(axis));
      }
      assert.ok(end>-.034 && end<.007,`${side} sleeve ${top} ends at ${(end*1e3).toFixed(1)} mm`);
    }
  }
});

// Probe across the gap between the two sides of the bent arm. The
// return of the sleeve should be inside this gap with its own layers
// in the same order as the skin at both ends of the probe.
function elbowProbe(mesh:SkinnedMesh,arm:SkinnedMesh,side:string) {
  const {bones}=mesh.skeleton;
  const inverse=mesh.matrixWorld.clone().invert();
  const joint=(name:string)=>bones.find(b=>b.name===side+name)!.getWorldPosition(new Vector3()).applyMatrix4(inverse);
  const pivot=joint("ForeArm"),a=joint("Arm").sub(pivot).normalize(),b=joint("Hand").sub(pivot).normalize();
  const along=b.clone().sub(a).normalize(),front=b.add(a).normalize(),across=along.clone().cross(front);
  const source=(piece:SkinnedMesh)=>{
    const g=piece.geometry,p=g.getAttribute("headRest")??g.getAttribute("cutPosition"),ix=g.index!.array;
    const points:(Vector3|undefined)[]=[],v=new Vector3();
    for(let i=0;i<p.count;i++) if(Math.abs(Math.abs(p.getX(i))-.35)<.162 && Math.abs(p.getY(i)-1.203)<.183) {
      piece.getVertexPosition(i,v).sub(pivot);
      if(v.lengthSq()>.167**2) continue;
      points[i]=new Vector3(v.dot(along),v.dot(front),v.dot(across));
    }
    return (y:number,z:number)=>{
      const hits:number[]=[];
      for(let k=0;k<ix.length;k+=3) {
        const u=points[ix[k]!],v=points[ix[k+1]!],w=points[ix[k+2]!];
        if(!u || !v || !w) continue;
        const a=(v.y-u.y)*(w.z-u.z)-(w.y-u.y)*(v.z-u.z);
        if(Math.abs(a)<1.e-10) continue;
        const t=((y-u.y)*(w.z-u.z)-(z-u.z)*(w.y-u.y))/a;
        const s=((z-u.z)*(v.y-u.y)-(y-u.y)*(v.z-u.z))/a;
        if(t<0 || s<0 || t+s>1) continue;
        const x=u.x+t*(v.x-u.x)+s*(w.x-u.x);
        if(Math.abs(x)<.035) hits.push(x);
      }
      return hits.sort((a,b)=>a-b);
    };
  };
  const body=source(arm),coat=source(mesh);
  return (y:number,z:number)=>({skin:body(y,z),cloth:coat(y,z)});
}

it("folds a long sleeve between the upper arm and forearm during a deep curl",async()=>{
  const {scene,look,pose}=await wardrobe();
  for(const top of [9,12]) {
    const p={...profile(0,0),sex:0,top,bottom:6,style:2,build:2,frame:2,stature:1,
      adiposity:4,volume:3,definition:2,deltoids:3,arms:3,waist:3,chest:3,hips:3,thighs:3,ease:1,fabric:4};
    look.apply(p);
    const path=pathFor(scene,pose,"curl",0,0,look,0);
    const take=(t:number)=>{
      pose("curl",sample("curl",t),.86);
      settlePose(scene,look,posesFor(path),t);
      scene.updateMatrixWorld(true);
      look.move(t,"curl",-1,path,3.2);
      scene.updateMatrixWorld(true);
    };
    const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
    const sleeve=scene.getObjectByName("Upper garment") as SkinnedMesh;
    take(.5);
    for(const side of ["Left","Right"]) {
      const at=elbowProbe(sleeve,arm,side);
      for(const y of [.075,.08,.085,.09,.095,.10,.105,.110]) for(const z of [-.008,0,.008]) {
        const {skin,cloth}=at(y,z);
        const place=[top,side,y,z].join("/");
        assert.equal(skin.length,2,place);
        assert.equal(cloth.length,2,place);
        assert.ok(cloth[0]!>skin[0]!+.00025 && cloth[1]!<skin[1]!-.00025,"Sleeve through arm "+place);
        assert.ok(cloth[1]!-cloth[0]!>.0003,"Sleeve pinched shut "+place);
      }
    }
    const position=sleeve.geometry.getAttribute("position");
    const curl=Float32Array.from(position.array);
    take(.19);
    take(.5);
    assert.ok(curl.every((value,i)=>value===position.array[i]),'curl did not reproduce after opening the elbow');
  }
});

it("keeps the front courses in order above a high trouser waist",async()=>{
  const {scene,look,pose}=await wardrobe();
  for(const [top,sex] of [[12,0],[15,0],[12,1]] as const) {
    look.apply({...profile(0,0),sex,top,bottom:6,fabric:17,build:1,frame:1,stature:1,definition:2});
    const mesh=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const g=mesh.geometry,ix=g.index!.array,p=g.getAttribute("position"),cut=g.getAttribute("cutPosition");
    const motion="curl",path=pathFor(scene,pose,motion,0,0,look,0);
    for(const phase of [0,.349]) {
      pose(motion,sample(motion,phase),.86);
      settlePose(scene,look,posesFor(path),phase);
      scene.updateMatrixWorld(true);
      look.move(phase,motion,-1,path,3.2);
      let count=0,minimum=Infinity;
      // Measure the ordering of near-vertical edges on the front of
      // the cut, including the button placket. Use the local frame so
      // a leaning torso does not register as a compressed row.
      for(let k=0;k<ix.length;k++) {
        const i=ix[k]!,j=ix[k%3===2 ? k-2 : k+1]!;
        const x=cut.getX(i),y=cut.getY(i);
        if(Math.abs(x)>.112 || cut.getZ(i)<.065 || y<1.033 || y>1.19) continue;
        const length=cut.getY(j)-y;
        if(length<.005 || Math.abs(x-cut.getX(j))>1.13*length) continue;
        minimum=Math.min(minimum,(p.getY(j)-p.getY(i))/length);
        count++;
      }
      assert.ok(count>150);
      assert.ok(minimum>.21,"Tuck collapsed a shirt course "+[top,sex,phase,minimum]);
    }
  }
});
