import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Box3, BufferGeometry, Float32BufferAttribute, Group, Matrix4, Quaternion, Triangle, Vector3, Vector4, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseCollection, daywear, footwear, mannequin, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures, type FootPlacement } from "../../apps/web/src/npc/fitness-capture.ts";
import { contactPatches, supportProbe } from "../../apps/web/src/npc/fitness-contact.ts";
import { envelope } from "../../apps/web/src/npc/fitness-envelope.ts";
import { crate } from "../../apps/web/src/npc/fitness-crate.ts";
import { headGesture } from "../../apps/web/src/npc/fitness-gesture.ts";
import { handPoint } from "../../apps/web/src/npc/fitness-hand-rig.ts";
import { waistPalette, type LapPose } from "../../apps/web/src/npc/fitness-lap.ts";
import { handle } from "../../apps/web/src/npc/fitness-hands.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { flightModel } from "../../apps/web/src/npc/fitness-flight.ts";
import { footingFor, inertia, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import type { Impact } from "../../apps/web/src/npc/fitness-impact.ts";
import { wristRotation } from "../../apps/web/src/npc/fitness-wrist.ts";
import { standingImpact } from "../../apps/web/src/npc/fitness-momentum.ts";
import { groundTrack, supportTransfer, type GroundTrack } from "../../apps/web/src/npc/fitness-kinetic-support.ts";
import { motionSwitch, settleTime, type TransitionTissue } from "../../apps/web/src/npc/fitness-kinetic-transition.ts";
import { kneeShift } from "../../apps/web/src/npc/fitness-layers.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { shoeRack } from "../../apps/web/src/npc/fitness-shoes.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
const moves=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));

async function actor(coat=false) {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const box=crate(),pose=makePose(scene,moves,box);
  const gestures=headGesture(scene),training=parseTraining(bytes("training"));
  const outfit=coat ? {
    daywear:parseCollection(bytes("daywear"),daywear),footwear:parseCollection(bytes("footwear"),footwear),
    tailoring:parseCollection(bytes("tailoring"),tailoring),
  } : undefined;
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),training,parseHead(bytes("head")),outfit);
  const skin=scene.getObjectByName("Human") as SkinnedMesh;
  scene.add(box);
  const full={...profile(0,0),sex:0,top:2,bottom:2,ratio:1,build:2,definition:2,stature:1,frame:1,
    waist:3,adiposity:4,hips:3,thighs:3,volume:3,arms:0,chest:3,footwear:0};
  function fit(name:string,p=full,placement?:FootPlacement) {
    look.apply(p);
    const shift=kneeShift(p.ratio,name),clip=moves.get(name)??{distance:0,seconds:3.2};
    const solve=placement ? {reach:look.reach,footing:placement} : look;
    const gesture=p.headMotion ? gestures[p.headMotion] : undefined;
    const path=pathFor(scene,pose,name,shift,clip.distance,solve,clip.seconds,gesture);
    const rig=posesFor(path),contact=footingFor(solve,path);
    return (phase:number,drape=false)=>{
      pose(name,sample(name,phase),.86,shift,contact,drape ? {gesture:p.gesture,phase,broad:!!p.sex} : undefined);
      gesture?.apply(phase,clip.seconds);
      settlePose(scene,look,rig,phase);
      scene.updateMatrixWorld(true);
      if(drape) look.move(phase,name,-1,path,clip.seconds,{seconds:phase*clip.seconds,speaking:false,hands:true});
      return box.getWorldPosition(new Vector3());
    };
  }
  return {fit,pose,box,skin,scene,body:look.body,full,training,look};
}

it("keeps the torso and forearms clear of the rendered tote rim with both grips pinned",async()=>{
  const {fit,box,skin,scene,body,full}=await actor();
  // Measure the fixed panels independently of the contact solver. The
  // two swivelling handholds are children of the panel mesh.
  box.geometry.computeBoundingBox();
  const {min,max}=box.geometry.boundingBox!;
  const v=new Vector3();
  const forearms=skin.geometry.getAttribute("position");
  const probes=Array.from({length:forearms.count},(_,i)=>i)
    .filter(i=>Math.abs(forearms.getX(i))>.311 && Math.abs(forearms.getX(i))<.44);
  const torso=Array.from({length:body.geometry.getAttribute("position").count},(_,i)=>i);
  const palms=["Left","Right"].map(s=>scene.getObjectByName(s+"HandMiddle1")!);
  function gap(mesh:SkinnedMesh,indices:number[],center:Vector3) {
    let d=Infinity;
    for(const i of indices) {
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).sub(center);
      d=Math.min(d,Math.max(v.x-max.x,min.x-v.x,v.y-max.y,min.y-v.y,v.z-max.z,min.z-v.z));
    }
    return d;
  }
  const short={...full,sex:1,arms:3,frame:2,ratio:0,top:19};
  for(const p of [full,{...full,sex:1,arms:3,ratio:2,top:6,bottom:5},short]) for(const name of ["carry","pickup"]) {
    const move=fit(name,p);
    let arm=Infinity,trunk=Infinity;
    const steps=name==="pickup" ? 96 : 48;
    for(let i=0;i<steps;i++) {
      const center=move(i/steps);
      arm=Math.min(arm,gap(skin,probes,center));
      trunk=Math.min(trunk,gap(body,torso,center));
      for(const [k,palm] of palms.entries()) {
        const target=v.set((k===0 ? 1 : -1)*handle.knuckle,0,handle.depth).add(center);
        assert.ok(palm.getWorldPosition(new Vector3()).distanceTo(target)<.0001);
      }
    }
    assert.ok(trunk>.004,name+" torso clearance "+trunk);
    assert.ok(arm>.001,name+" forearm clearance "+arm);
  }
});

it("limits elbow and knee acceleration at heel strike, reach limits, and the loop boundary",async()=>{
  const {fit,scene,full}=await actor();
  const n=384;
  for(const [name,p] of [["carry",full],["pickup",full],["pickup",{...full,top:12,bottom:11}],["hoist",full]] as const) {
    const clip=moves.get(name)!,raw=clip.frames.slice();
    const step=clip.seconds/n;
    const move=fit(name,p);
    const parts=["LeftForeArm","RightForeArm",...(name==="carry" ? ["LeftLeg","RightLeg","LeftFoot","RightFoot"] : [])];
    const joints=parts.map(key=>scene.getObjectByName(key)!);
    const trace=Array.from({length:n},(_,i)=>{
      move(i/n);
      return joints.map(j=>j.getWorldPosition(new Vector3()));
    });
    for(const [k,key] of parts.entries()) {
      let peak=0;
      for(let i=0;i<n;i++) {
        const a=trace[(i+n-1)%n]![k]!,b=trace[i]![k]!,c=trace[(i+1)%n]![k]!;
        peak=Math.max(peak,a.clone().add(c).addScaledVector(b,-2).length()/(step*step));
      }
      // Regression limits for these retargeted recordings, in m/s².
      const limit=k>=2 ? 75 : name==="pickup" ? 32 : 21;
      assert.ok(peak<limit,name+" "+key+" peak "+peak);
    }
    assert.deepEqual(clip.frames,raw);
  }
});

it("sets down the box on the floor through footwear changes and a backward seek",async()=>{
  const {fit,box,skin,body,full,training}=await actor();
  const shoes=shoeRack(skin,mannequin(skin,body,training),parseCollection(bytes("footwear"),footwear));
  box.geometry.computeBoundingBox();
  const bottom=box.geometry.boundingBox!.min.y;
  const history=new Map<number,Vector3>();
  for(const id of [5,1,0,5]) {
    const p={...full,footwear:id,arms:3,frame:2,ratio:2};
    shoes.apply(p);
    shoes.show("pickup",true);
    const move=fit("pickup",p,shoes.footing);
    let closest=Infinity;
    for(let i=50;i<=66;i++) {
      const gap=move(i/110).y+bottom+shoes.lift();
      assert.ok(gap>=-1e-6);
      closest=Math.min(closest,gap);
    }
    assert.ok(closest<.0015,"shoe "+id+" gap "+closest);
    const center=move(.54);
    if(history.has(id)) assert.ok(center.distanceTo(history.get(id)!)<1e-7);
    history.set(id,center);
  }
});

it("clears the rear wall of the overhead box while looking down and nodding",async()=>{
  const {fit,box,skin,full,scene}=await actor();
  box.geometry.computeBoundingBox();
  const wall=box.geometry.boundingBox!;
  const v=new Vector3();
  const points=skin.geometry.getAttribute("position");
  const ids=Array.from({length:points.count},(_,i)=>i).filter(i=>points.getY(i)>1.48);
  for(const [headMotion,style] of [[2,2],[2,10],[4,2]] as const) {
    const move=fit("hoist",{...full,headMotion,forehead:1,nose:1,style,density:3,length:0});
    let nearest=Infinity;
    for(let i=28;i<=72;i++) {
      const center=move(i/100);
      for(const j of ids) {
        skin.getVertexPosition(j,v).applyMatrix4(skin.matrixWorld).sub(center);
        nearest=Math.min(nearest,wall.distanceToPoint(v));
      }
    }
    const clearance=style===10 ? .073 : .012;
    assert.ok(nearest>clearance,"head movement "+headMotion+" style "+style+" gap "+nearest);
  }
  // The off-axis head turn used to carry the jaw into the raised arm.
  // Sample both patches in the same frame and preserve both hand stops.
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  function patch(mesh:SkinnedMesh,center:Vector3) {
    const rest=mesh.geometry.getAttribute("headRest");
    const selected=Array.from({length:rest.count},(_,i)=>i).filter(
      i=>v.fromBufferAttribute(rest,i).distanceTo(center)<.031);
    assert.ok(selected.length>30);
    const samples=selected.map(()=>new Vector3());
    return ()=>{
      selected.forEach((id,j)=>mesh.getVertexPosition(id,samples[j]!).applyMatrix4(mesh.matrixWorld));
      return samples;
    };
  }
  const cheek=patch(skin,new Vector3(-.053,1.574,.117));
  const cap=patch(arm,new Vector3(-.212,1.443,.036));
  const joint=(key:string)=>scene.getObjectByName(key)!.getWorldPosition(new Vector3());
  for(const sex of [0,1]) {
    const move=fit("hoist",{...full,sex,arms:3,deltoids:3,pectorals:3,face:5,cheeks:3,glasses:1,headMotion:1});
    const elevation:number[]=[],flexion:number[]=[];
    let gap=Infinity;
    for(let i=0;i<96;i++) {
      const center=move(i/96);
      for(const [side,sign] of [["Left",1],["Right",-1]] as const) {
        const target=v.set(sign*handle.knuckle,0,handle.depth).add(center);
        assert.ok(joint(side+"HandMiddle1").distanceTo(target)<.0001);
      }
      const arm=joint("RightArm"),elbow=joint("RightForeArm");
      elevation.push(arm.y-joint("RightShoulder").y);
      flexion.push(Math.acos((arm.y-elbow.y)/arm.distanceTo(elbow)));
      if(i<43 || i>65) continue;
      const points=cap();
      for(const q of cheek()) for(const p of points) gap=Math.min(gap,q.distanceTo(p));
    }
    assert.ok(gap>.018,"jaw to upper arm "+gap);
    // The shoulder rises slightly before the elbow reaches mid-lift,
    // then lowers slightly after the elbow passes that point again.
    const span=(values:number[])=>{
      const mid=(Math.min(...values)+Math.max(...values))*.5;
      return [values.findIndex(v=>v>=mid),values.findLastIndex(v=>v>=mid)] as const;
    };
    const [start,end]=span(elevation),[up,down]=span(flexion);
    assert.ok(start<up && up-start<=4 && down<end && end-down<=4);
    assert.ok(Math.max(...elevation)>.065 && Math.max(...elevation)<.084);
  }
  // A larger nose needs more room below the glasses. Refit on the
  // same rig and keep the arms stable as the gaze crosses the pose.
  const tip=patch(skin,new Vector3(0,1.611,.175));
  const cuffs=[-1,1].map(sign=>patch(arm,new Vector3(sign*.31,1.294,.056)));
  const wearer={...full,sex:1,style:0,arms:3,deltoids:3,pectorals:3,face:5,
    cheeks:3,frame:2,glasses:1,headMotion:1,bridge:2,tip:2};
  const spread=(nose:number)=>{
    const move=fit("chair",{...wearer,nose});
    move(0);
    const point=joint("LeftHand");
    for(const t of [.25,.375,.71,.54,.25]) {
      move(t);
      assert.ok(point.distanceTo(joint("LeftHand"))<1e-5);
      const arms=cuffs.flatMap(take=>take());
      for(const q of tip()) for(const p of arms) assert.ok(q.distanceToSquared(p)>.009**2);
    }
    return point.x;
  };
  const natural=spread(0),extended=spread(3);
  assert.ok(extended>natural+.006 && extended<natural+.11);
  assert.ok(Math.abs(spread(0)-natural)<1e-6);
});

it("tracks the knee over the planted toe direction through the loaded pickup",async()=>{
  const {fit,skin,full,body,training}=await actor();
  const shoes=shoeRack(skin,mannequin(skin,body,training),parseCollection(bytes("footwear"),footwear));
  const rig=skin.skeleton;
  const joint=(name:string)=>rig.bones.findIndex(b=>b.name===name);
  const point=(id:number)=>new Vector3().setFromMatrixPosition(rig.bones[id]!.matrixWorld);
  for(const [sex,ratio,footwear] of [[0,1,1],[1,2,5],[0,0,0]] as const) {
    const p={...full,sex,ratio,footwear,arms:3,frame:ratio,top:sex ? 0 : 2};
    shoes.apply(p);
    shoes.show("pickup",true);
    const move=fit("pickup",p,shoes.footing);
    move(0);
    const legs=["Left","Right"].map(s=>{
      const foot=joint(s+"Foot"),toe=joint(s+"ToeBase");
      return {foot,toe,knee:joint(s+"Leg"),plant:point(foot),front:point(toe)};
    });
    const width=legs[0]!.plant.distanceTo(legs[1]!.plant);
    assert.ok(width>.45 && width<.61);
    for(const t of [0,.21,.35,.39,.48,.56,.60,.73,.96,.39]) {
      move(t);
      for(const {foot,toe,knee,plant,front} of legs) {
        const x=new Vector3(1,0,0).transformDirection(
          rig.bones[foot]!.matrixWorld.clone().multiply(rig.boneInverses[foot]!));
        assert.ok(Math.abs(x.y)<1e-4,"foot lost full-sole contact");
        assert.ok(point(foot).distanceTo(plant)<1e-5);
        assert.ok(point(toe).distanceTo(front)<1e-5);
        if(t<.34 || t>.61) continue;
        // Measure signed lateral distance in the horizontal plane.
        // The reference runs from the ankle through the toe joint.
        const axis=front.clone().sub(plant).setY(0).normalize();
        const bend=point(knee).sub(plant);
        const miss=bend.x*axis.z-bend.z*axis.x;
        assert.ok(Math.abs(miss)<.061,"knee offset from foot axis "+miss);
      }
    }
  }
});

it("tracks both ends of each sole through heel strike, toe-off and a change of shoes",async()=>{
  const {scene,fit,skin,body,full,training}=await actor();
  const shoes=shoeRack(skin,mannequin(skin,body,training),parseCollection(bytes("footwear"),footwear));
  const patch=contactPatches(skin,shoes.mesh),v=new Vector3();
  const probe=supportProbe(skin,shoes.mesh);
  const world=new Group();
  world.position.set(-.8,1.04,.3);
  world.rotation.y=1.3;
  world.scale.set(1.15,.96,1.09);
  let last:ReturnType<typeof patch>|undefined;
  for(const id of [0,1,5,0]) {
    const p={...full,footwear:id};
    shoes.apply(p);
    shoes.show("walk",true);
    const move=fit("walk",p,shoes.footing),mesh=id ? shoes.mesh : skin;
    probe.fit();
    const points=mesh.geometry.getAttribute("position");
    for(const phase of [.05,.27,.34,.56,.75]) {
      move(phase);
      // The flight solve uses only the skinned contact transforms.
      // Compare with a direct vertex evaluation before stage scaling.
      const baked=probe.sample(),live=patch();
      for(const [i,q] of live.entries()) assert.ok(baked[i]!.distanceTo(q)<1e-9,"contact patch "+i);
      world.add(scene);
      world.updateMatrixWorld(true);
      const current=patch();
      if(last) assert.strictEqual(last,current);
      last=current;
      const low=[Infinity,Infinity,Infinity,Infinity];
      for(let i=0;i<points.count;i++) {
        if(points.getY(i)>.051) continue;
        const k=(points.getX(i)<0 ? 2 : 0)+(points.getZ(i)>.065 ? 1 : 0);
        mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
        low[k]=Math.min(low[k]!,v.y);
      }
      current.forEach((spot,i)=>{
        assert.ok(Math.abs(spot.y-low[i]!)<.003,"sole height error "+(spot.y-low[i]!));
        assert.ok(spot.distanceTo(current[i^1]!)>.045);
      });
      world.remove(scene);
      scene.updateMatrixWorld(true);
    }
  }
});

it("holds the loaded sole on the moving floor after a change of build or footwear",async()=>{
  const {fit,skin,body,full,training}=await actor();
  const shoes=shoeRack(skin,mannequin(skin,body,training),parseCollection(bytes("footwear"),footwear));
  for(const [sex,id,name] of [[0,1,"walk"],[1,0,"backwards"],[0,0,"brisk"],[1,5,"walk"]] as const) {
    const p={...full,sex,footwear:id,ratio:sex ? 2 : 0};
    shoes.apply(p);
    shoes.show(name,true);
    const move=fit(name,p,shoes.footing),mesh=id ? shoes.mesh : skin;
    const position=mesh.geometry.getAttribute("position");
    const clip=moves.get(name)!,n=Math.round(clip.seconds*120);
    const points=Array.from({length:position.count},(_,i)=>i)
      .filter(i=>position.getX(i)>0 && position.getY(i)<.031)
      .map(i=>({i,now:new Vector3(),before:new Vector3()}));
    let last=Infinity,travel=0,loaded=0;
    for(let frame=0;frame<=n;frame++) {
      move(frame/n);
      const lift=shoes.lift();
      let low=Infinity,x=0,z=0,total=0;
      for(const {i,now,before} of points) {
        before.copy(now);
        mesh.getVertexPosition(i,now).applyMatrix4(mesh.matrixWorld);
        now.y+=lift;
        now.z+=frame*clip.distance/n;
        low=Math.min(low,now.y);
        // Follow the same material points between frames, allowing
        // the center of pressure to roll from the heel to the toes.
        const weight=Math.max(0,.003-Math.max(now.y,before.y));
        x+=weight*(now.x-before.x);
        z+=weight*(now.z-before.z);
        total+=weight;
      }
      assert.ok(low>-.0007,name+" penetration "+low);
      if(total && Math.max(low,last)<.0015) {
        travel+=Math.hypot(x,z)/total;
        loaded++;
      }
      last=low;
    }
    assert.ok(loaded>n*.4,name+" insufficient contact");
    assert.ok(travel<.003,name+" integrated stance slip "+travel);
  }
});

it("clears the tracker underarm while both wrists follow the kneeling lap",async()=>{
  const {fit,scene,full}=await actor();
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const armRest=arm.geometry.getAttribute("headRest"),ix=arm.geometry.index!;
  const patch=new BufferGeometry(),point=new Vector3(),normal=new Vector3();
  const ids:number[]=[],faces:number[]=[],index=new Map<number,number>();
  // Test both fitted surfaces with their own refined topology. The
  // torso side of the armpit is part of the garment's attachment.
  for(let k=0;k<ix.count;k+=3) {
    const tri=[ix.getX(k),ix.getX(k+1),ix.getX(k+2)];
    if(tri.some(i=>Math.abs(armRest.getX(i))<.193 || armRest.getY(i)<1.08 || armRest.getY(i)>1.37)) continue;
    for(const i of tri) {
      if(!index.has(i)) index.set(i,ids.push(i)-1);
      faces.push(index.get(i)!);
    }
  }
  patch.setIndex(faces);
  const p=new Float32BufferAttribute(new Float32Array(ids.length*3),3);
  patch.setAttribute("position",p);
  for(const sex of [0,1]) {
    const place=fit("hero",{...full,sex,top:19,support:3,volume:0,waist:0,thighs:0,chest:0,core:3,ratio:2});
    const vest=scene.getObjectByName("Tracker vest") as SkinnedMesh;
    const panel=vest.geometry.getAttribute("pattern");
    const gap=(phase:number)=>{
      place(phase);
      ids.forEach((id,i)=>{
        arm.getVertexPosition(id,point);
        p.setXYZ(i,point.x,point.y,point.z);
      });
      const distance=envelope([patch],0,1.8);
      const nearest=[Infinity,Infinity];
      for(let i=0;i<panel.count;i++) {
        const x=panel.getX(i),y=panel.getY(i);
        if(y<1.15 || y>1.293 || Math.abs(x)<.108 || panel.getW(i)<0) continue;
        const side=x>0 ? 0 : 1;
        const d=distance(vest.getVertexPosition(i,point),normal);
        nearest[side]=Math.min(nearest[side]!,d);
      }
      for(const d of nearest) assert.ok(d>.0011 && d<.023,sex+" underarm clearance "+d);
      return nearest;
    };
    const deep=gap(.49);
    gap(0);
    gap(.25);
    gap(.75);
    assert.deepEqual(gap(.49),deep);
  }
});

it("keeps both elbow folds oriented through an overhead lift and a twisting pickup",async()=>{
  const {fit,scene,full,look}=await actor();
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const rest=arm.geometry.getAttribute("headRest"),shaped=arm.geometry.getAttribute("position");
  const ix=arm.geometry.index!,{bones,boneInverses}=arm.skeleton;
  const joints=["LeftForeArm","RightForeArm"].map(name=>{
    const i=bones.findIndex(b=>b.name===name);
    return new Vector3().setFromMatrixPosition(boneInverses[i]!.clone().invert());
  });
  const points=Array.from({length:rest.count},(_,i)=>{
    const p=new Vector3().fromBufferAttribute(rest,i);
    if(p.distanceTo(joints[p.x>0 ? 0 : 1]!)>.102) return;
    return {p,normal:new Vector3(),rest:new Vector3()};
  });
  const faces=[];
  for(let i=0;i<ix.count;i+=3) {
    const a=points[ix.getX(i)],b=points[ix.getX(i+1)],c=points[ix.getX(i+2)];
    if(a && b && c) faces.push({a,b,c,normal:new Vector3()});
  }
  assert.ok(faces.length>1000);
  const u=new Vector3(),v=new Vector3();
  const area=(a:Vector3,b:Vector3,c:Vector3)=>u.subVectors(b,a).cross(v.subVectors(c,a));
  const pickup={...full,sex:1,top:19,core:3,support:3,build:1,hips:0,waist:2,thighs:2};
  const lift={...full,sex:1,volume:0,core:3,frame:0,definition:1,waist:0,hips:0,thighs:0,chest:0,adiposity:1};
  for(const [name,profile,t] of [["pickup",pickup,.518],["hoist",lift,.434]] as const) {
    fit(name,profile)(t);
    look.move(t,name);
    points.forEach((s,i)=>{
      if(!s) return;
      arm.getVertexPosition(i,s.p);
      s.rest.fromBufferAttribute(shaped,i);
      s.normal.setScalar(0);
    });
    let ratio=Infinity,alignment=1;
    for(const {a,b,c,normal} of faces) {
      normal.copy(area(a.p,b.p,c.p));
      a.normal.add(normal);
      b.normal.add(normal);
      c.normal.add(normal);
      ratio=Math.min(ratio,normal.length()/area(a.rest,b.rest,c.rest).length());
      normal.normalize();
    }
    for(const s of points) s?.normal.normalize();
    for(const {a,b,c,normal} of faces) {
      const mean=u.copy(a.normal).add(b.normal).add(c.normal).divideScalar(3);
      alignment=Math.min(alignment,normal.dot(mean));
    }
    assert.ok(ratio>.15,name+" minimum elbow area ratio "+ratio);
    assert.ok(alignment>.55,name+" elbow alignment "+alignment);
  }
});

it("matches stride phase on a live switch, carries tissue, and returns exact poses after a seek",async()=>{
  const {scene,skin,look,pose,full}=await actor();
  const p={...full,softness:3,ratio:2};
  look.apply(p);
  const player=motionSwitch(scene,skin,look);
  const ids=["Hips","LeftHand","RightHand","LeftLeg","RightLeg","LeftFoot","RightFoot"];
  const joints=ids.map(name=>scene.getObjectByName(name)!);
  function clip(motion:string) {
    const {distance,seconds}=moves.get(motion)??{distance:0,seconds:3.2};
    const shift=kneeShift(p.ratio,motion);
    const track=pathFor(scene,pose,motion,shift,distance,look,seconds);
    const rig=posesFor(track)!,foot=footingFor(look,track);
    return (time:number,now:number)=>{
      const take={motion,phase:time,rig,seconds};
      const phase=take.phase=player.phase(take,now);
      pose(motion,sample(motion,phase),.86,shift,foot);
      settlePose(scene,look,rig,phase);
      const mix=player.apply(take,now);
      look.move(phase,motion,-1,track,seconds,{seconds:now,speaking:false},mix);
      scene.updateMatrixWorld(true);
      return {phase,mix:mix?.amount,span:mix?.timing?.length,points:joints.map(j=>j.getWorldPosition(new Vector3())),
        offsets:look.displacements.map(p=>p.clone()),low:Math.min(...look.solePoints().map(p=>p.y))};
    };
  }
  const run=clip("run"),sprint=clip("sprint"),walk=clip("walk"),stand=clip("idle"),chair=clip("chair");
  const gap=(a:Vector3[],b:Vector3[])=>Math.max(...a.map((v,i)=>v.distanceTo(b[i]!)));
  const direct=sprint(.213,0),wrong=sprint(.364,.5),initial=run(.364,1);
  assert.ok(gap(wrong.points.slice(5),initial.points.slice(5))>.38);
  player.switchTo("sprint");
  const first=sprint(.364,1);
  assert.equal(first.mix,0);
  assert.ok(Math.abs(first.phase-.364)>.32);
  assert.ok(gap(initial.points,first.points)<1e-6);
  assert.ok(gap(initial.offsets,first.offsets)<1e-7);
  let last=first;
  const h=.001,edge=8/60;
  const flank=(dt:number)=>sprint(first.phase+(edge+dt)/moves.get("sprint")!.seconds,1+edge+dt).offsets;
  const previous:Vector3[][]=[];
  for(let i=1;i<=8;i++) {
    if(i===8) previous.push(flank(-2*h),flank(-h));
    const frame=sprint((first.phase+i/(60*moves.get("sprint")!.seconds))%1,1+i/60);
    assert.ok(gap(last.points,frame.points)<.145);
    assert.ok(gap(last.offsets,frame.offsets)<.038);
    assert.ok(frame.low>-.002);
    last=frame;
  }
  player.switchTo("walk");
  const interrupted=walk(.29,1+8/60);
  assert.equal(interrupted.mix,0);
  assert.ok(gap(interrupted.points,last.points)<1e-6);
  assert.ok(gap(interrupted.offsets,last.offsets)<1e-7);
  // Compare velocities on either side of the re-switch with independent
  // one-sided differences. Position continuity alone misses a sharp pop.
  const after=(dt:number)=>walk(interrupted.phase+dt/moves.get("walk")!.seconds,1+edge+dt);
  const a=after(h).offsets,b=after(2*h).offsets;
  last.offsets.forEach((v,i)=>{
    const jump=v.clone().multiplyScalar(6).add(previous[0]![i]!).add(b[i]!)
      .addScaledVector(previous[1]![i]!,-4).addScaledVector(a[i]!,-4);
    assert.ok(jump.length()/(2*h)<.012);
  });
  const at=interrupted.phase+.05/moves.get("walk")!.seconds;
  const paused=walk(at,1+11/60);
  assert.ok(paused.low>-.002);
  assert.deepEqual(walk(at,1+11/60),paused);
  const end=interrupted.span!+settleTime;
  const tail=after(end-.0001);
  assert.equal(tail.mix,1);
  player.cancel();
  const released=walk(tail.phase,1+edge+end-.0001);
  assert.equal(released.mix,undefined);
  assert.ok(gap(tail.offsets,released.offsets)<1e-7);
  const seek=sprint(.213,0);
  assert.deepEqual(seek,direct);
  const idle=stand(.22,2);
  player.switchTo("chair");
  const sitting=chair(.22,2.16);
  assert.ok(sitting.mix!>0 && sitting.mix!<1);
  assert.ok(gap(idle.points.slice(5),sitting.points.slice(5))<.09);
  const done=chair(.51,3);
  assert.equal(done.mix,undefined);
  assert.ok(sitting.points[0]!.y>done.points[0]!.y && sitting.points[0]!.y<idle.points[0]!.y);
  player.switchTo("pickup");
  const lift=clip("pickup")(.4,3.05);
  assert.equal(lift.mix,undefined);
  assert.equal(lift.phase,.4);
});


it("transfers a standing impulse through hips and shoulders while keeping the soles planted",async()=>{
  const {scene,look,pose,full}=await actor();
  const p={...full,headMotion:0};
  look.apply(p);
  const names=["Hips","Head","LeftLeg","LeftFoot","RightFoot","LeftToeBase","RightToeBase","LeftArm","RightArm"];
  const joints=names.map(name=>scene.getObjectByName(name)!);
  const sampleAt=(motion:string)=>{
    const phase=.41,clip=moves.get(motion);
    const path=pathFor(scene,pose,motion,0,clip?.distance,look,clip?.seconds);
    const rig=posesFor(path),support=footingFor(look,path);
    return (events:Impact[])=>{
      pose(motion,sample(motion,phase),.86,0,support);
      settlePose(scene,look,rig,phase);
      scene.updateMatrixWorld(true);
      standingImpact(scene,motion,p,events);
      return joints.map(node=>node.getWorldPosition(new Vector3()));
    };
  };
  const hit=(age:number,velocity:Vector3,target=0)=>({age,velocity,phase:.41,target});
  const forward=new Vector3(0,0,.75);
  for(const motion of ["idle","raise","squat","chair"]) {
    const sample=sampleAt(motion);
    const rest=sample([]);
    const pulse=hit(.162,forward),f=sample([pulse]);
    assert.ok(f[0]!.z-rest[0]!.z>.005);
    assert.ok(f[1]!.z-rest[1]!.z>f[0]!.z-rest[0]!.z);
    const b=sample([hit(.162,forward.clone().negate())]);
    assert.ok(b[1]!.z<rest[1]!.z);
    const local=sample([hit(.162,forward,6)]);
    assert.ok(local[0]!.distanceTo(rest[0]!)<f[0]!.distanceTo(rest[0]!));
    const down=sample([hit(.161,new Vector3(0,-.75,0))]);
    assert.ok(down[0]!.y<rest[0]!.y);
    const up=sample([hit(.161,new Vector3(0,.75,0))]);
    assert.ok(up[7]!.y>rest[7]!.y && up[8]!.y>rest[8]!.y);
    const left=sample([hit(.17,new Vector3(.75,0,0))]);
    assert.ok(left[0]!.x>rest[0]!.x);
    const multiple=sample(Array.from({length:6},(_,i)=>hit(.24-i*.01,forward)));
    assert.ok(multiple[1]!.distanceTo(rest[1]!)<.041);
    for(const state of [f,b,local,up,down,left,multiple]) {
      for(const j of [3,4,5,6]) assert.ok(state[j]!.distanceTo(rest[j]!)<1e-6);
    }
    assert.deepEqual(sample([pulse,hit(0,forward)]),f);
    assert.deepEqual(sample([hit(.8,new Vector3(NaN,0,0)),pulse]),f);
    assert.deepEqual(sample([hit(1.6,forward)]),rest);
    assert.deepEqual(sample([pulse]),f);
  }
  // Keep load grips, flights and floor contacts on their own constraints.
  for(const name of ["pickup","table","hero","run","jump"]) {
    const sample=sampleAt(name);
    assert.deepEqual(sample([hit(.17,forward)]),sample([]));
  }
});

it("aligns the elbow hinge through a loaded pickup and restores both arms after a seek",async()=>{
  const {scene,fit,full,skin}=await actor();
  const clip=moves.get("pickup")!,n=240,step=clip.seconds/n;
  const arms=["Left","Right"].flatMap(side=>["Arm","ForeArm","Hand"].map(name=>scene.getObjectByName(side+name)!));
  const midpoint=new Quaternion();
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),rotation=new Matrix4();
  const normal=()=>c.sub(b).cross(a.sub(b)).normalize();
  const {bones,boneInverses}=skin.skeleton;
  const swing=new Vector4(),relative=new Quaternion(),grip=new Quaternion();
  let roll=0,flex=0;
  const crease=[0,3].map(i=>{
    const shoulder=arms[i]!,elbow=arms[i+1]!,wrist=arms[i+2]!;
    const bind=(joint:typeof shoulder)=>boneInverses[bones.findIndex(b=>b===joint)]!;
    const socket=bind(shoulder);
    a.setFromMatrixPosition(rotation.copy(socket).invert());
    b.setFromMatrixPosition(rotation.copy(bind(elbow)).invert());
    c.setFromMatrixPosition(rotation.copy(bind(wrist)).invert());
    const forearm=c.clone().sub(b).normalize();
    const elbowBind=bind(elbow),handBind=bind(wrist);
    const axis=normal().clone(),measured=new Vector3();
    return ()=>{
      a.setFromMatrixPosition(shoulder.matrixWorld);
      b.setFromMatrixPosition(elbow.matrixWorld);
      c.setFromMatrixPosition(wrist.matrixWorld);
      relative.setFromRotationMatrix(rotation.multiplyMatrices(elbow.matrixWorld,elbowBind)).normalize();
      grip.setFromRotationMatrix(rotation.multiplyMatrices(wrist.matrixWorld,handBind)).normalize();
      relative.invert().multiply(grip);
      roll=Math.max(roll,Math.abs(wristRotation(relative,forearm,swing)));
      flex=Math.max(flex,swing.w);
      rotation.multiplyMatrices(shoulder.matrixWorld,socket);
      return measured.copy(axis).transformDirection(rotation).angleTo(normal());
    };
  });
  for(const [sex,ratio] of [[1,0],[0,2]] as const) {
    const wearer={...full,sex,ratio,arms:3,frame:2,top:19};
    const place=fit("pickup",wearer);
    let error=0;
    const snapshot=(t:number)=>{
      place(t);
      for(const measure of crease) error=Math.max(error,measure());
      return arms.map(bone=>bone.getWorldQuaternion(new Quaternion()).normalize());
    };
    const samples=Array.from({length:n},(_,i)=>snapshot(i/n));
    let peak=0,acceleration=0;
    for(let i=0;i<n;i++) for(let j=0;j<arms.length;j++) {
      const a=samples[i]![j]!,b=samples[(i+1)%n]![j]!,c=samples[(i+2)%n]![j]!;
      peak=Math.max(peak,a.angleTo(b)/step);
      midpoint.slerpQuaternions(a,c,.5);
      acceleration=Math.max(acceleration,2*midpoint.angleTo(b)/(step*step));
    }
    // The recorded hinge plane can be nearly opposite at full depth.
    // Bound angular speed and acceleration through the frame change.
    assert.ok(peak<10,"maximum angular speed "+peak);
    assert.ok(acceleration<175,"maximum angular acceleration "+acceleration);
    const reread=snapshot(.5);
    reread.forEach((q,k)=>assert.ok(q.equals(samples[n/2]![k]!)));
    for(const name of ["carry","hoist"]) {
      const move=fit(name,wearer);
      const phases=name==="hoist" ? 96 : 24;
      roll=flex=0;
      for(let i=0;i<phases;i++) {
        move(i/phases);
        for(const measure of crease) error=Math.max(error,measure());
      }
      // Check the same swing and axial components that deform the
      // skin. Both are measured with respect to the bind pose.
      assert.ok(roll<1.43,name+" grip roll "+roll);
      assert.ok(flex<.95,name+" wrist bend "+flex);
    }
    assert.ok(error<.00001,"elbow axis deviation "+error);
  }
});

it("transfers load through the planted sole and releases both legs in flight",async()=>{
  const {pose,skin,body,scene,full,training,look}=await actor();
  const shoes=shoeRack(skin,mannequin(skin,body,training),parseCollection(bytes("footwear"),footwear));
  const balance=flightModel(skin,body,()=>shoes.clearance(),shoes.mesh);
  const contact=contactPatches(skin,shoes.mesh);
  const sim=inertia();
  for(const [name,sex,id] of [["walk",0,0],["run",1,1],["jump",1,1]] as const) {
    const p={...full,sex,footwear:id,ratio:sex ? 2 : 0,softness:3};
    look.apply(p);
    shoes.apply(p);
    shoes.show(name,true);
    balance.fit(p);
    sim.apply(p);
    const kit={reach:look.reach,balance,footing:shoes.footing};
    const shift=kneeShift(p.ratio,name),{distance,seconds}=moves.get(name)!;
    const track=pathFor(scene,pose,name,shift,distance,kit,seconds);
    const rig=posesFor(track)!,place=footingFor(kit,track);
    let impulse=0,peak=0,high=0,air=0;
    const loads:number[]=[],n=96;
    for(let i=0;i<n;i++) {
      const t=i/n;
      pose(name,sample(name,t),.86,shift,place);
      settlePose(scene,kit,rig,t);
      scene.updateMatrixWorld(true);
      const patches=contact(),lift=shoes.lift();
      sim.move(track,t,-1,seconds);
      assert.equal(sim.stance.weight,1);
      const reaction=sim.stance.load;
      let clear=0;
      for(let s=0;s<2;s++) {
        const gap=lift+Math.min(patches[2*s]!.y,patches[2*s+1]!.y);
        const load=reaction.getComponent(s);
        assert.ok(load>=0 && load<4);
        if(gap>.013) {
          assert.ok(load<1e-8,name+" airborne leg "+s+" at "+i);
          high++;
          clear++;
        }
      }
      if(clear===2) air++;
      const total=reaction.x+reaction.y;
      loads.push(total);
      impulse+=total;
      peak=Math.max(peak,total);
    }
    assert.ok(Math.abs(impulse/n-1)<1e-6 && high>=8);
    if(name==="walk") assert.equal(air,0);
    else assert.ok(air>10 && peak>2);
    if(name==="jump") {
      const first=loads.findIndex(v=>v<.01);
      const land=loads.findIndex((v,j)=>j>first && v>.2);
      assert.ok(first>8 && land>first+10);
      assert.ok(Math.max(...loads.slice(first-8,first))>1.9);
      assert.ok(Math.max(...loads.slice(land,land+8))>1.9);
    }
    for(const phase of [.377,.84,.09,.377]) {
      sim.move(track,phase,-1,seconds);
      const load=sim.stance.load.clone(),q=sim.stance.effort.clone();
      const offsets=sim.offsets.map(v=>v.clone());
      sim.move(track,.713,-1,seconds);
      sim.move(track,phase,-1,seconds);
      assert.ok(load.equals(sim.stance.load) && q.equals(sim.stance.effort));
      assert.ok(offsets.every((v,i)=>v.equals(sim.offsets[i]!)));
    }
  }
});

it("preserves measured leg effort when a stride change is interrupted or cancelled",()=>{
  const transfer=supportTransfer();
  const path=(side:number)=>{
    const trace=Array.from({length:96},()=>({
      center:new Vector3(0,1,0),left:new Vector3(.16,side*.045,0),right:new Vector3(-.16,(1-side)*.045,0),
    }));
    return groundTrack(trace,1,1,0,1);
  };
  const a=path(0),b=path(1);
  const begin=(ground:GroundTrack):TransitionTissue=>({
    from:[],amount:0,age:0,phase:.2,start:.2,path:{distance:1,frames:[],indices:new Map(),ground},duration:1,
  });
  transfer.read(a,.2);
  const {current}=transfer;
  assert.ok(current.load.x>.999 && current.load.y===0);
  const first=begin(a);
  first.amount=.37;
  transfer.read(b,.7,first);
  const force=current.load.clone(),leg=current.effort.clone();
  assert.ok(Math.abs(force.x-.63)+Math.abs(force.y-.37)<1e-10);
  const next=begin(b);
  next.timing={stopped:true,pace:1,length:.3};
  transfer.read(a,.2,next);
  assert.ok(current.load.distanceTo(force)<1e-10 && current.effort.clone().sub(leg).length()<1e-10);
  next.amount=1;
  transfer.read(a,.5,next);
  assert.ok(current.load.x>.999 && current.load.y===0);
  transfer.read();
  assert.equal(current.weight,0);
  assert.equal(current.load.lengthSq()+current.effort.lengthSq(),0);
  transfer.read(b,.7);
  assert.ok(current.load.y>.999 && current.load.x===0);
});

it("clears a field coat pocket on a backswing without snapping at the loop",async()=>{
  const {fit,scene,full}=await actor(true);
  const hand=scene.getObjectByName("LeftHandMiddle1")!;
  const markers=["Thumb3","Index1","Index3","Middle1","Middle3","Pinky3"].map(n=>scene.getObjectByName("LeftHand"+n)!);
  const v=new Vector3(),seconds=moves.get("run")!.seconds;
  for(const sex of [0,1]) {
    const run=fit("run",{...full,sex,arms:3,frame:2,top:9,bottom:8,thighs:2,support:3,core:3,footwear:3});
    const coat=scene.getObjectByName("Upper garment") as SkinnedMesh;
    assert.ok(coat.visible);
    const p=coat.geometry.getAttribute("position");
    const pocket=[];
    for(let i=0;i<p.count;i++) {
      if(p.getX(i)>.092 && p.getX(i)<.245 && p.getY(i)>.973 && p.getY(i)<1.226 &&
          p.getZ(i)>.116) pocket.push(i);
    }
    assert.ok(pocket.length>100);
    const wrist=[];
    let gap=Infinity;
    for(let j=0;j<96;j++) {
      run(j/96);
      wrist.push(hand.getWorldPosition(new Vector3()));
      if(j<64 || j>73) continue;
      const knuckles=markers.map(joint=>joint.getWorldPosition(new Vector3()));
      for(const index of pocket) {
        coat.getVertexPosition(index,v).applyMatrix4(coat.matrixWorld);
        for(const joint of knuckles) gap=Math.min(gap,v.distanceTo(joint));
      }
    }
    let peak=0;
    for(let j=0;j<96;j++) {
      v.addVectors(wrist[(j+1)%96]!,wrist[(j+95)%96]!).addScaledVector(wrist[j]!,-2);
      peak=Math.max(peak,v.length()*(96/seconds)**2);
    }
    assert.ok(gap>.009 && gap<.045,sex+" knuckle clearance "+gap);
    assert.ok(peak<170,sex+" peak hand acceleration "+peak);
  }
});

function handClearance(skin:SkinnedMesh,cloth:SkinnedMesh,at:(t:number)=>void,frames:number[],lap?:LapPose) {
  const cut=cloth.geometry.getAttribute("cutPosition");
  const sites=skin.geometry.getAttribute("position");
  const sample:number[]=[];
  const stride=lap ? 13 : 5;
  for(let i=0;i<sites.count;i+=stride) {
    const x=Math.abs(sites.getX(i));
    if(x>.45 || lap && x>.415 && sites.getZ(i)>.214) sample.push(i);
  }
  const hand=handPoint(skin);
  const index=cloth.geometry.index!.array;
  // Use the same thigh blend and hinge offset as the moving garment.
  // Work in studio coordinates so both hands share the cloth's frame.
  const palette=lap && waistPalette(cloth.skeleton,lap);
  const live=palette?.select(cloth.geometry,.51,true,Infinity);
  const patches=Array.from({length:cut.count},(_,i)=>{
    const y=cut.getY(i);
    const inside=live ? y>=.51 && y<1.158 : Math.abs(cut.getX(i))>.157 && y>.553 && y<1.006;
    return inside ? new Vector3() : undefined;
  });
  const triangle=new Triangle(),nearest=new Vector3();
  for(const t of frames) {
    at(t);
    palette?.update(new Matrix4());
    const samples=sample.map(i=>hand(i,new Vector3()).applyMatrix4(skin.matrixWorld));
    const reach=live ? .035 : 0;
    const hands=[samples.filter(v=>v.x>0),samples.filter(v=>v.x<0)];
    const bounds=hands.map(points=>new Box3().setFromPoints(points).expandByScalar(reach));
    patches.forEach((v,i)=>{
      if(!v) return;
      if(live) v.copy(live.articulated(i));
      else cloth.applyBoneTransform(i,v.fromBufferAttribute(cut,i)).applyMatrix4(cloth.matrixWorld);
    });
    // Signed transverse rays catch a hand inside the skirt. Their
    // distance overstates clearance on a sloping or gathered panel.
    // Also bound the nearest 3-D distance for each hanging hand.
    let gap=1,rays=0;
    const distance=[Infinity,Infinity];
    for(let j=0;j<index.length;j+=3) {
      const a=patches[index[j]!],b=patches[index[j+1]!],c=patches[index[j+2]!];
      if(!a || !b || !c)continue;
      const by=b.y-a.y,bz=b.z-a.z,cy=c.y-a.y,cz=c.z-a.z;
      const det=by*cz-bz*cy;
      const lo=Math.min(a.y,b.y,c.y),hi=Math.max(a.y,b.y,c.y);
      const front=Math.max(a.z,b.z,c.z),back=Math.min(a.z,b.z,c.z);
      const side=a.x>0 ? 0 : 1;
      const {min,max}=bounds[side]!;
      if(hi<min.y || lo>max.y || front<min.z || back>max.z) continue;
      const x0=Math.min(a.x,b.x,c.x)-reach,x1=Math.max(a.x,b.x,c.x)+reach;
      triangle.set(a,b,c);
      for(const v of hands[side]!) {
        if(v.y<lo-reach || v.y>hi+reach || v.z<back-reach || v.z>front+reach) continue;
        if(live && v.x>x0 && v.x<x1)
          distance[side]=Math.min(distance[side]!,v.distanceToSquared(triangle.closestPointToPoint(v,nearest)));
        if(v.y<lo || v.y>hi || Math.abs(det)<1e-12) continue;
        const y=v.y-a.y,z=v.z-a.z;
        const u=(y*cz-z*cy)/det,w=(z*by-y*bz)/det;
        if(u<0 || w<0 || u+w>1)continue;
        const x=a.x+u*(b.x-a.x)+w*(c.x-a.x);
        // A triangle on the front can straddle the centre line.
        // The hand determines the outward direction of this ray.
        gap=Math.min(gap,Math.sign(v.x)*(v.x-x));
        rays++;
      }
    }
    assert.ok(gap>.002 && rays>45,[t,gap,rays].join(" "));
    if(live) for(const [i,d] of distance.entries()) {
      const mm=1000*Math.sqrt(d);
      assert.ok(mm>2 && mm<1000*reach,"hand "+i+" to skirt at "+t+" in mm "+mm);
    }
  }
}

it("clears the moving side seam of full breeches and resets to the narrow cut on a return visit",async()=>{
  const {scene,skin,fit}=await actor(true);
  const fitted={...profile(0,0),sex:1,style:5,build:1,frame:1,stature:1,ratio:1,definition:1,top:13,bottom:24,
    sleeveShape:7,sleeveVolume:4,legVolume:4,legLength:1,costumeTrim:3,palette:18,fabric:27,footwear:26};
  const wider=fit("idle",fitted);
  const cloth=scene.getObjectByName("Lower garment") as SkinnedMesh;
  const left=scene.getObjectByName("LeftHand")!,right=scene.getObjectByName("RightHand")!;
  const hands=[left,right],point=new Vector3();
  handClearance(skin,cloth,wider,[0,.185,.496,.81]);
  function wrists() {
    return hands.map(h=>Math.abs(h.getWorldPosition(point).x));
  }
  wider(.185);
  const expected=wrists();
  fit("idle",{...fitted,legVolume:1})(.185);
  const slim=wrists();
  assert.ok(slim.every((x,i)=>x<expected[i]!-.032));
  fit("idle",fitted)(.185);
  assert.deepEqual(wrists(),expected);
});

it("rebuilds both hand paths after adding or removing a second tier over the same fitted dress",async()=>{
  const {scene,look,fit}=await actor(true);
  const p={...profile(0,0),sex:0,build:1,frame:1,stature:1,ratio:1,definition:1,top:43,bottom:25,
    sleeveShape:0,sleeveVolume:3,legVolume:2,legLength:1,footwear:30,fabric:17,bottomFabric:21,
    waistPiece:1,waistLevel:0,beltWidth:2,clasp:5,peplum:2,tierSpread:2,tierLength:6,tierCount:2,
    tierEdge:2,costumeFabric:18,stance:0,stanceArm:0};
  const wrist=()=>scene.getObjectByName("LeftHand")!.getWorldPosition(new Vector3());
  const under={...p,peplum:0};
  fit("idle",under)(.402);
  const bare=wrist();
  const layered=fit("idle",p);
  const cloth=scene.getObjectByName("Costume panels") as SkinnedMesh;
  layered(.402,true);
  const hands=scene.getObjectByName("Hand surface") as SkinnedMesh;
  handClearance(hands,cloth,t=>layered(t,true),[.01,.725,.402],look.lapPose);
  assert.ok(wrist().x>bare.x+.011);
  // On the turn, the free hand meets a fold carried by the thigh.
  // Keep the other hand on its authored waist target.
  const turned=fit("idle",{...p,stance:3,stanceSide:0,stanceArm:3});
  turned(.5);
  const anchored=wrist();
  handClearance(hands,cloth,t=>turned(t,true),[.5],look.lapPose);
  assert.ok(wrist().distanceTo(anchored)<.00001);
  fit("idle",under)(.402);
  assert.ok(wrist().distanceTo(bare)<.00001);
});
