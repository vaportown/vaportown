import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Box3, Matrix3, Matrix4, Ray, Triangle, Vector3, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { breathBridge, respiration, respirationField } from "../../apps/web/src/npc/fitness-kinetic-breath.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { legEvaluator } from "../../apps/web/src/npc/fitness-kinetic-leg.ts";
import { bindContours, kneeShift } from "../../apps/web/src/npc/fitness-layers.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { seatShift } from "../../apps/web/src/npc/fitness-tissue-seat.ts";
import { torsoFilter } from "../../apps/web/src/npc/fitness-muscle-surface";
import { actorScale } from "../../apps/web/src/npc/fitness-physique.ts";
import { facePerformance } from "../../apps/web/src/npc/fitness-voice.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;

async function actor() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,clips);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")));
  return {scene,pose,look,clips};
}
const athletic={...profile(0,0),age:1,stature:1,ratio:1,sex:1,definition:2,build:1,frame:1,
  top:0,bottom:1,chest:0,waist:0,hips:0,thighs:0,adiposity:0,volume:0};
const full={...athletic,sex:0,build:2,top:2,bottom:2,chest:3,hips:3,waist:3,thighs:3,adiposity:4,volume:3};

it("uses one breathing clock across movement loops, frame steps, and backward seeks",()=>{
  for(const name of ["sprint","walk","squat","idle","talk"]) {
    const signal=(t:number)=>respiration(t,5,name).stroke;
    for(const t of [0,.677,1.5,2.7,3.2,4,11.9]) {
      const h=1e-5;
      assert.ok(Math.abs((signal(t+h)-2*signal(t)+signal(t-h))/h)<.0001);
      const face=(phase:number)=>facePerformance(phase,t,name==="talk",true,2,5,name);
      assert.equal(signal(t),face(.01).respiration);
      assert.equal(signal(t),face(.94).respiration);
      assert.ok(Math.abs(signal(t))<.8);
    }
    assert.equal(signal(NaN),signal(0));
  }
});

it("keeps a smooth lateral thigh to hip transition on the athletic mid-squat",async()=>{
  const {look,pose,scene}=await actor();
  look.apply(athletic);
  pose("squat",sample("squat",.5),.86);
  scene.updateMatrixWorld(true);
  const mesh=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const p=mesh.geometry.getAttribute("position"),v=new Vector3();
  const width=(y:number)=>{
    let r=0;
    for(let i=0;i<p.count;i++) {
      if(p.getY(i)<.64 || p.getY(i)>1.12) continue;
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
      if(Math.abs(v.y-y)<.01) r=Math.max(r,Math.abs(v.x));
    }
    return r;
  };
  const thigh=width(.62),hip=width(.68),waist=width(.74);
  assert.ok(hip>.157 && hip<.19);
  assert.ok(Math.abs(thigh-hip)<.008 && Math.abs(thigh-waist)<.013);
});

// Integrate the final shell, including subdivided or replaced triangles.
// The two states isolate the requested field from every other correction.
function volumeProbe(scene:Awaited<ReturnType<typeof actor>>["scene"],unit:Vector3,min=.89,max=1.55) {
  const u=new Vector3(),l=new Vector3(),normal=new Vector3(),other=new Vector3();
  const shells=["Human","Skin surface","Arm surface"].map(name=>{
    const mesh=scene.getObjectByName(name) as SkinnedMesh;
    const g=mesh.geometry,pos=g.getAttribute("position"),ix=g.index!;
    const points=Array.from({length:pos.count},(_,i)=>{
      if(pos.getY(i)<min || pos.getY(i)>max) return;
      return {bind:new Vector3().fromBufferAttribute(pos,i),low:new Vector3(),high:new Vector3()};
    });
    return {mesh,points,ix,count:Math.min(g.drawRange.count,ix.count)};
  });
  return (move:(mesh:SkinnedMesh,i:number,bind:Vector3,low:Vector3,high:Vector3)=>void)=>{
    let volume=0,peak=0,reversed=0;
    for(const {points,mesh,ix,count} of shells) {
      points.forEach((pt,i)=>{
        if(!pt) return;
        move(mesh,i,pt.bind,pt.low,pt.high);
        pt.low.multiply(unit);
        pt.high.multiply(unit);
        peak=Math.max(peak,pt.low.distanceTo(pt.high));
      });
      for(let i=0;i<count;i+=3) {
        const x=points[ix.getX(i)],y=points[ix.getX(i+1)],z=points[ix.getX(i+2)];
        if(!x || !y || !z) continue;
        normal.crossVectors(u.subVectors(y.low,x.low),l.subVectors(z.low,x.low));
        other.crossVectors(u.subVectors(y.high,x.high),l.subVectors(z.high,x.high));
        if(normal.dot(other)<-1e-16) reversed++;
        volume+=(other.dot(x.high)-normal.dot(x.low))/6;
      }
    }
    return {volume,peak,reversed};
  };
}

it("sweeps a bounded signed volume through quiet breaths on the posed mesh",async()=>{
  const {scene,look,pose}=await actor();
  const field=respirationField(),half=new Vector3();
  for(const p of [athletic,full,{...full,age:3,stature:0}]) {
    look.apply(p);
    field.fit(p,look.body.geometry);
    field.move(.5);
    const probe=volumeProbe(scene,new Vector3(...actorScale(p)));
    for(const [movement,phase] of [["squat",.5],["sprint",.156],["pickup",.39],["raise",.5]] as const) {
      pose(movement,sample(movement,phase),.86);
      scene.updateMatrixWorld(true);
      const {peak,volume,reversed}=probe((mesh,i,bind,low,high)=>{
        field.sample(bind,half);
        mesh.applyBoneTransform(i,low.copy(bind).sub(half));
        mesh.applyBoneTransform(i,high.copy(bind).add(half));
      });
      assert.equal(reversed,0);
      assert.ok(peak>.002 && peak<.008);
      assert.ok(volume>.00028 && volume<.00085,movement+" torso volume "+volume);
    }
  }
});

it("redistributes the pectoral folds across the moving wall without inflating it",async()=>{
  const {scene,look,pose}=await actor();
  const field=bindContours(scene).shoulders;
  for(const p of [athletic,full,{...athletic,build:2,frame:2,pectorals:3}]) {
    look.apply(p);
    field.fit(p,look.body,scene.getObjectByName("Human") as SkinnedMesh);
    const probe=volumeProbe(scene,new Vector3(...actorScale(p)));
    for(const [movement,phase] of [["raise",.5],["run",.379],["pickup",.53],["table",.5]] as const) {
      pose(movement,sample(movement,phase),.86);
      scene.updateMatrixWorld(true);
      field.update();
      const {peak,volume,reversed}=probe((mesh,i,bind,low,high)=>{
        mesh.applyBoneTransform(i,low.copy(bind));
        field.pecSample(bind,high).applyMatrix3(field.frame.value).add(low);
      });
      assert.equal(reversed,0);
      assert.ok(peak>.003 && peak<.018);
      assert.ok(Math.abs(volume)<.000015,movement+" pectoral volume "+volume);
    }
  }
});

// The pressure correction deliberately unfurls triangles that the bone
// blend has already flipped. Measure their recovered area on the fitted
// patch separately from the uncompressed volume test above.
it("keeps area in the anterior shoulder fold under a loaded reach",async()=>{
  const {scene,look,pose}=await actor();
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  const g=arm.geometry,p=g.getAttribute("position"),ix=g.index!;
  const field=bindContours(scene).shoulders;
  const a=new Vector3(),b=new Vector3(),offset=new Vector3();
  const area=(u:Vector3,v:Vector3,w:Vector3)=>a.subVectors(v,u).cross(b.subVectors(w,u)).length();
  for(const body of [full,{...full,frame:2,arms:3,deltoids:3}]) {
    look.apply(body);
    field.fit(body,look.body,scene.getObjectByName("Human") as SkinnedMesh,arm);
    const probe=volumeProbe(scene,new Vector3(...actorScale(body)));
    const points=Array.from({length:p.count},(_,i)=>{
      const bind=new Vector3().fromBufferAttribute(p,i);
      if(Math.hypot((Math.abs(bind.x)-.206)/.019,(bind.y-1.335)/.052,(bind.z-.062)/.029)>1) return;
      return {bind,raw:new Vector3(),after:new Vector3()};
    });
    for(const [name,t] of [["raise",.5],["table",.5],["cat",.25],["pickup",.375],["table",.5]] as const) {
      pose(name,sample(name,t),.86);
      scene.updateMatrixWorld(true);
      field.update();
      if(name==="raise") {
        assert.ok(field.drift.value.every(v=>v.z===0));
        continue;
      }
      points.forEach((pt,i)=>{
        if(!pt) return;
        arm.applyBoneTransform(i,pt.raw.copy(pt.bind));
        field.pecSample(pt.bind,offset).applyMatrix3(field.frame.value);
        pt.after.copy(pt.raw).add(offset);
      });
      const {volume}=probe((mesh,i,bind,low,high)=>{
        mesh.applyBoneTransform(i,low.copy(bind));
        field.pecSample(bind,high).applyMatrix3(field.frame.value).add(low);
      });
      assert.ok(Math.abs(volume)<.000015,name+" combined shoulder volume "+volume);
      let small=1,count=0;
      for(let j=0;j<ix.count;j+=3) {
        const x=points[ix.getX(j)],y=points[ix.getX(j+1)],z=points[ix.getX(j+2)];
        if(!x || !y || !z) continue;
        const size=area(x.bind,y.bind,z.bind);
        if(size<1e-11) continue;
        small=Math.min(small,area(x.after,y.after,z.after)/size);
        count++;
      }
      assert.ok(count>200 && small>.1,name+" anterior shoulder area "+small);
    }
  }
});

it("transfers support to the worn panel at rest, in a run, and on hands and knees",async()=>{
  const {scene,look,pose,clips}=await actor();
  const field=bindContours(scene).tissue;
  const v=new Vector3(),u=new Vector3(),inverse=new Matrix4();
  const basis=new Matrix3(),unit=new Vector3(...actorScale(full));
  // Average a material patch near the most projecting part of the panel.
  // Its travel differs from the drive at the interior mass attachment.
  function measure(support:number) {
    const profile={...full,support,softness:2,damping:0};
    look.apply(profile);
    field.apply(profile);
    const panel=scene.getObjectByName("Training top") as SkinnedMesh;
    const rig=panel.skeleton;
    const rib=rig.bones.findIndex(b=>b.name==="Spine2");
    const pos=panel.geometry.getAttribute("position"),apex=new Vector3();
    let band=0;
    const points=Array.from({length:pos.count},(_,i)=>{
      const p=new Vector3().fromBufferAttribute(pos,i);
      if(Math.abs(p.y-1.177)<.004) band=Math.max(band,p.z);
      if(p.x>.035 && p.x<.14 && p.y>1.225 && p.y<1.35 && p.z>apex.z) apex.copy(p);
      return p;
    });
    const patch=points.filter(p=>p.distanceTo(apex)<.021);
    assert.ok(patch.length>10 && apex.z-band>.009);
    const range=new Box3();
    let gravity=0;
    for(const name of ["run","table"] as const) {
      const clip=clips.get(name);
      const path=pathFor(scene,pose,name,0,clip?.distance,look,clip?.seconds);
      const count=name==="run" ? 72 : 1,footing=footingFor(look,path);
      for(let i=0;i<count;i++) {
        const t=i/count;
        pose(name,sample(name,t),.86,0,footing);
        settlePose(scene,look,posesFor(path),t);
        scene.updateMatrixWorld(true);
        field.move(path,t,-1,clip?.seconds);
        inverse.multiplyMatrices(rig.bones[rib]!.matrixWorld,rig.boneInverses[rib]!).invert().multiply(panel.matrixWorld);
        v.setScalar(0);
        for(const p of patch) v.add(field.surface.sample(p,u));
        v.divideScalar(patch.length);
        v.applyMatrix3(basis.setFromMatrix4(inverse)).multiply(unit);
        if(name==="run") range.expandByPoint(v);
        else gravity=v.z;
      }
    }
    return {apex,range:range.getSize(new Vector3()),gravity};
  }
  const light=measure(1),firm=measure(3);
  assert.ok(firm.apex.y>light.apex.y+.006 && firm.apex.z<light.apex.z-.003);
  assert.ok(firm.gravity>.004 && firm.gravity<light.gravity-.002);
  assert.ok(light.range.y>.022 && light.range.y<.052 && light.range.z>.006);
  for(const axis of ["x","y","z"] as const) {
    assert.ok(firm.range[axis]>.35*light.range[axis] && firm.range[axis]<.91*light.range[axis]);
  }
});
// The welds must survive the nonlinear shape edit. Measure the raw
// mesh's signed volume and the actual rendered skin's dihedral angles.
it("relaxes abdominal and gluteal ridges without collapsing the fitted volume",async()=>{
  const {look,scene}=await actor();
  const g=look.body.geometry,pos=g.getAttribute("position"),ix=g.index!;
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  const ids=new Map<string,number>(),members:number[][]=[],near:Set<number>[]=[];
  const canonical=Uint32Array.from({length:pos.count},(_,i)=>{
    a.fromBufferAttribute(pos,i);
    const key=a.toArray().map(x=>Math.round(x*1e5)).join(",");
    let id=ids.get(key);
    if(id===undefined) {
      ids.set(key,id=members.length);
      members.push([]);
      near.push(new Set<number>());
    }
    members[id]!.push(i);
    return id;
  });
  for(let t=0;t<ix.count;t+=3) for(let h=0;h<3;h++) {
    const i=canonical[ix.getX(t+h)]!,j=canonical[ix.getX(t+(h+1)%3)]!;
    near[i]!.add(j);
    near[j]!.add(i);
  }
  const filter=torsoFilter(g,canonical,members,near,g.getAttribute("fade").array as Float32Array);
  const volume=()=>{
    let v=0;
    for(let i=0;i<ix.count;i+=3) {
      a.fromBufferAttribute(pos,ix.getX(i));
      b.fromBufferAttribute(pos,ix.getX(i+1)).sub(a);
      c.fromBufferAttribute(pos,ix.getX(i+2)).sub(a);
      v+=a.dot(b.cross(c));
    }
    return v/6;
  };
  const surface=(scene.getObjectByName("Skin surface") as SkinnedMesh).geometry;
  for(const p of [athletic,full,{...athletic,sex:0,top:2},{...full,sex:1,top:0}]) {
    look.apply(p);
    const q=surface.getAttribute("position"),tri=surface.index!;
    const adjacent=new Map<number,Vector3>(),front:number[]=[],back:number[]=[];
    for(let t=0;t<tri.count;t+=3) {
      const i=tri.getX(t),j=tri.getX(t+1),k=tri.getX(t+2);
      if(q.getY(i)<.73 || q.getY(i)>1.23) continue;
      a.fromBufferAttribute(q,i);
      const n=b.fromBufferAttribute(q,j).sub(a).cross(c.fromBufferAttribute(q,k).sub(a));
      if(n.lengthSq()<1e-16) continue;
      const face=n.clone().normalize();
      for(let h=0;h<3;h++) {
        const u=tri.getX(t+h),v=tri.getX(t+(h+1)%3);
        const key=Math.max(u,v)*q.count+Math.min(u,v);
        const first=adjacent.get(key);
        if(!first) {
          adjacent.set(key,face);
          continue;
        }
        a.fromBufferAttribute(q,u).lerp(b.fromBufferAttribute(q,v),.5);
        const angle=first.angleTo(face)*180/Math.PI;
        if(a.y>.96 && a.y<1.178 && a.z>.058) front.push(angle);
        if(a.y>.784 && a.y<1.032 && a.z<-.045 && Math.abs(a.x)>.025) back.push(angle);
      }
    }
    for(const values of [front,back]) {
      values.sort((a,b)=>a-b);
      assert.ok(values.length>450);
      const angle=values[Math.floor(.99*values.length)]!;
      assert.ok(angle<21,"99th percentile normal change "+angle);
    }
    const before=volume();
    filter(p);
    const after=volume();
    assert.ok(Math.abs(before-after)<1e-7,"filter volume drift "+(after-before));
    for(const group of members) {
      a.fromBufferAttribute(pos,group[0]!);
      for(const i of group) assert.ok(a.distanceTo(b.fromBufferAttribute(pos,i))<2e-5);
    }
  }
});

it("separates the thigh and lower trunk during a deep lift on both fitted rigs",async()=>{
  const {scene,look,pose,clips}=await actor();
  const clip=clips.get("pickup")!,mesh=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const field=bindContours(scene);
  const ray=new Ray(),hit=new Vector3(),edge=new Vector3();
  type Face={box:Box3;points:Vector3[]};
  function cuts(a:Face,b:Face) {
    const [u,v,w]=b.points;
    for(let i=0;i<3;i++) {
      ray.origin.copy(a.points[i]!);
      ray.direction.subVectors(a.points[(i+1)%3]!,ray.origin);
      const length=ray.direction.lengthSq();
      ray.direction.normalize();
      if(ray.intersectTriangle(u!,v!,w!,false,hit) && ray.origin.distanceToSquared(hit)<length) return true;
    }
    return false;
  }
  const g=mesh.geometry,index=g.index!,p=g.getAttribute("position");
  for(const sex of [0,1]) {
    const person={...full,sex,softness:3,support:0,deltoids:0,arms:2,top:sex ? 0 : 2,footwear:1};
    look.apply(person);
    field.hinge.fit(look.body);
    const path=pathFor(scene,pose,"pickup",0,clip.distance,look,clip.seconds);
    const rig=posesFor(path)!,support=footingFor(look,path);
    const at=(phase:number)=>{
      pose("pickup",sample("pickup",phase),.86,0,support);
      settlePose(scene,look,rig,phase);
      scene.updateMatrixWorld(true);
      field.update();
    };
    at(.56);
    assert.ok(field.roll.value.z===0 && field.roll.value.w===0);
    assert.ok(field.hinge.flank.w>0 && field.hinge.flank.lengthSq()<=1+.008**2);
    const first=field.hinge.table.slice();
    at(.02);
    assert.equal(field.hinge.sample(new Vector3(.102,1.1,.18),hit).length(),0);
    at(.56);
    assert.deepEqual(field.hinge.table,first);
    // At full flexion the shader uses the atlas weights directly.
    // Measure the additional signed-volume change in the rendered
    // shell, then intersect the two opposing regions in three dimensions.
    const evaluate=(corrected:boolean,live=false)=>{
      const points=Array.from({length:p.count},(_,i)=>{
        const pt=new Vector3().fromBufferAttribute(p,i);
        const q=pt.clone();
        if(live) q.add(field.breath.sample(pt,edge));
        const posed=mesh.applyBoneTransform(i,q);
        if(live) posed.add(field.tissue.surface.sample(pt,edge));
        if(corrected) posed.add(field.hinge.sample(pt,edge));
        return posed;
      });
      const lower:Face[]=[],upper:Face[]=[];
      let volume=0,crossing=0;
      for(let i=0;i<Math.min(g.drawRange.count,index.count);i+=3) {
        const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
        volume+=edge.crossVectors(points[b]!,points[c]!).dot(points[a]!)/6;
        if(Math.min(p.getZ(a),p.getZ(b),p.getZ(c))<.018) continue;
        const low=Math.min(p.getY(a),p.getY(b),p.getY(c)),high=Math.max(p.getY(a),p.getY(b),p.getY(c));
        const target=low>.5 && high<.872 ? lower : low>.921 && high<1.41 ? upper : undefined;
        if(!target) continue;
        const tri=[points[a]!,points[b]!,points[c]!];
        target.push({points:tri,box:new Box3().setFromPoints(tri)});
      }
      for(const a of lower) for(const b of upper)
        if(a.box.intersectsBox(b.box) && (cuts(a,b) || cuts(b,a))) crossing++;
      return {volume,crossing};
    };
    const base=evaluate(false),moved=evaluate(true);
    assert.ok(base.crossing>20);
    assert.equal(moved.crossing,0);
    assert.ok(Math.abs(moved.volume-base.volume)<.00018);

    // Close the same fold through inertial motion during the lift. A
    // collision query on the skeleton alone misses this displacement.
    at(.5);
    const impact={target:2,phase:.5,age:.066,velocity:new Vector3(0,-1.5,0)};
    field.breath.fit(person,look.body.geometry);
    field.tissue.apply(person);
    field.tissue.move(path,.5,[impact],clip.seconds);
    field.update(.74);
    const fixed=field.hinge.table.slice();
    field.hinge.fit(look.body,field.tissue.surface,field.breath);
    field.update(.74);
    const live=evaluate(true,true),snapshot=field.hinge.table.slice();
    assert.equal(live.crossing,0);
    assert.ok(snapshot.some((v,i)=>Math.abs(v-fixed[i]!)>.001));
    field.tissue.move(path,.5,[],clip.seconds);
    field.update(-.34);
    assert.notDeepEqual(field.hinge.table,snapshot);
    field.tissue.move(path,.5,[impact],clip.seconds);
    field.update(.74);
    assert.deepEqual(field.hinge.table,snapshot);
  }
});

it("carries the shoulder blades into upward rotation and a forward reach in thorax space",async()=>{
  const {scene,look,pose}=await actor();
  look.apply(athletic);
  const field=bindContours(scene).shoulders;
  field.fit(athletic);
  const shoulder=(name:string,t:number)=>{
    pose(name,sample(name,t),.86);
    scene.updateMatrixWorld(true);
    field.update();
    return field.bladeAxis.value.map(v=>v.clone());
  };
  const idle=shoulder("idle",0);
  const rig=(scene.getObjectByName("Human") as SkinnedMesh).skeleton;
  const chest=rig.bones.findIndex(b=>b.name==="Spine2");
  const up=new Vector3(0,1,0).transformDirection(
    rig.bones[chest]!.matrixWorld.clone().multiply(rig.boneInverses[chest]!));
  for(const side of ["Left","Right"]) {
    const clavicle=scene.getObjectByName(side+"Shoulder")!.getWorldPosition(new Vector3());
    const joint=scene.getObjectByName(side+"Arm")!.getWorldPosition(new Vector3());
    const drop=clavicle.sub(joint).dot(up);
    assert.ok(drop>.012 && drop<.036,"resting socket drop "+drop);
  }
  const raised=shoulder("raise",.5),highPec=field.folds.value.map(v=>v.clone());
  const mid=shoulder("raise",.25),front=shoulder("squat",.5);
  for(const [i,fold] of field.folds.value.entries()) {
    // The reaching hand shortens the upper chord. Elevation pulls on
    // both paths. The lower path lengthens in both positions.
    assert.ok(fold.x>.001 && highPec[i]!.x<-.001);
    assert.ok(fold.y<-.001 && highPec[i]!.y<fold.y);
    assert.ok(highPec[i]!.z>.006 && highPec[i]!.z<.009);
  }
  for(const [i,high] of raised.entries()) {
    const turn=Math.atan2(high.y,high.x);
    assert.ok(turn>.6 && turn<.76);
    assert.ok(idle[i]!.y<mid[i]!.y && mid[i]!.y<high.y);
    assert.ok(front[i]!.z>.65 && high.z<0);
    assert.ok(Math.abs(high.x**2+high.y**2-1)<1e-8);
  }
  shoulder("run",.379);
  assert.ok(field.folds.value[0]!.w<.01 && field.folds.value[1]!.w>.91);
  const swing=shoulder("run",.17),folds=field.folds.value.map(v=>v.clone());
  assert.ok(swing[0]!.clone().sub(swing[1]!).length()>.035);
  // Seeking and camera presentation must leave the paired drives alone.
  scene.scale.set(1.18,.89,.93);
  scene.rotation.y=1.04;
  scene.updateMatrixWorld(true);
  field.update();
  assert.ok(field.bladeAxis.value.every((v,i)=>v.clone().sub(swing[i]!).length()<1e-6));
  assert.ok(field.folds.value.every((v,i)=>v.clone().sub(folds[i]!).length()<1e-6));
  scene.rotation.y=0;
  scene.scale.setScalar(1);
  assert.deepEqual(shoulder("raise",.5),raised);
  field.fit(full);
  const softer=shoulder("raise",.5);
  assert.ok(softer[0]!.w<.55*raised[0]!.w);
  assert.ok(Math.abs(softer[0]!.y-raised[0]!.y)<1e-6);
});

it("preserves the axillary crease across frame edits and a close sleeve",async()=>{
  const {scene,look}=await actor();
  const g=(scene.getObjectByName("Arm surface") as SkinnedMesh).geometry;
  const ix=g.index!,source=g.getAttribute("headRest"),fitted=g.getAttribute("position");
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=new Vector3();
  const crest=(i:number)=>Math.hypot((Math.abs(source.getX(i))-.171)/.028,
    (source.getY(i)-1.333)/.029,(source.getZ(i)-.008)/.044)<1;
  for(const sex of [0,1]) for(const sleeves of [0,2]) {
    look.apply({...full,top:sleeves ? 0 : 2,arms:3,frame:2,sex,sleeves});
    let count=0;
    for(let i=0;i<ix.count;i+=3) {
      const u=ix.getX(i),v=ix.getX(i+1),w=ix.getX(i+2);
      if(!crest(u) || !crest(v) || !crest(w)) continue;
      const area=(p:typeof source)=>{
        a.fromBufferAttribute(p,u);
        return b.fromBufferAttribute(p,v).sub(a).cross(c.fromBufferAttribute(p,w).sub(a));
      };
      const rest=area(source).length();
      if(rest<1e-8) continue;
      n.copy(area(fitted));
      assert.ok(n.length()>.4*rest);
      const normal=g.getAttribute("normal");
      const sum=a.fromBufferAttribute(normal,u).add(b.fromBufferAttribute(normal,v)).add(c.fromBufferAttribute(normal,w));
      assert.ok(n.normalize().dot(sum)>.65*3);
      count++;
    }
    assert.ok(count>130);
  }
});

it("separates the medial thigh and fitted seam on both rigs without shifting the waist",async()=>{
  const {scene,look,pose,clips}=await actor();
  const field=bindContours(scene);
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const suit=scene.getObjectByName("Humanfemale_casualsuit01") as SkinnedMesh;
  const joint=(name:string)=>new Vector3().setFromMatrixPosition(scene.getObjectByName(name)!.matrixWorld);
  const point=new Vector3(),bind=new Vector3(),delta=new Vector3();
  for(const sex of [0,1]) {
    const p={...full,sex,top:sex ? 0 : 2};
    look.apply(p);
    field.tissue.apply(p);
    field.hinge.fit(look.body,field.tissue.surface,field.breath,suit);
    const set=(name:string,t:number)=>{
      const clip=clips.get(name)!;
      const path=pathFor(scene,pose,name,0,clip.distance,look,clip.seconds),placement=footingFor(look,path);
      pose(name,sample(name,t),.86,0,placement);
      settlePose(scene,look,posesFor(path),t);
      scene.updateMatrixWorld(true);
      field.tissue.move(path,t,[],clip.seconds);
      field.update();
      return placement;
    };
    set("idle",.33);
    assert.equal(field.hinge.flank.w,0);
    assert.equal(field.hinge.sample(new Vector3(.064,.94,.12),delta).length(),0);
    const r=joint("RightUpLeg"),l=joint("LeftUpLeg"),axis=l.clone().sub(r).normalize();
    const center=l.clone().lerp(r,.5);
    for(const mesh of [skin,suit]) {
      // Bound the two inner surfaces by parallel support planes. The
      // same displacement should keep the sewn panel on its own side.
      const a=mesh.geometry.getAttribute("position"),before=[1,1],after=[1,1];
      for(let i=0;i<a.count;i++) {
        bind.fromBufferAttribute(a,i);
        if(Math.abs(bind.x)>.043 || bind.y<.634 || bind.y>.74) continue;
        const side=Number(bind.x>0),sign=2*side-1;
        mesh.applyBoneTransform(i,point.copy(bind));
        point.add(field.tissue.surface.sample(bind,delta)).sub(center);
        before[side]=Math.min(before[side]!,sign*point.dot(axis));
        point.add(field.hinge.sample(bind,delta));
        after[side]=Math.min(after[side]!,sign*point.dot(axis));
      }
      assert.ok(before[0]!+before[1]!<-.002);
      assert.ok(after[0]!+after[1]!>.003);
    }
    const first=field.hinge.band.slice();
    const stride=set("sprint",.625);
    assert.ok((stride?.breadth??0)>.02);
    const span=joint("LeftLeg").x-joint("RightLeg").x;
    assert.ok(span>.20 && span<.33);
    set("pickup",.5);
    assert.equal(field.hinge.sample(new Vector3(.018,.695,.016),delta).length(),0);
    set("idle",.33);
    assert.deepEqual(field.hinge.band,first);
  }
});

it("relaxes the medial fold on hip flexion and balances each side of the lifted seat",async()=>{
  const {scene,look,pose,clips}=await actor();
  const field=bindContours(scene),{hinge}=field;
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const direction=new Vector3(),delta=new Vector3(),t=new Vector3(),mark=new Vector3();
  for(const sex of [0,1]) {
    const person={...full,sex,softness:2,support:0,ease:0,fabric:0};
    look.apply(person);
    field.tissue.apply(person);
    hinge.fit(look.body,field.tissue.surface,undefined,undefined,skin,person);
    const probe=volumeProbe(scene,new Vector3(...actorScale(person)),.58,1.14);
    const frame=hinge.basis,balance=hinge.seatBalance;
    const lift=(h:number)=>seatShift(mark.set(.066,h,-.062),delta.setScalar(0),frame,balance).dot(direction);
    const place=(name:string,phase:number)=>{
      const clip=clips.get(name)??{distance:0,seconds:3.2};
      const path=pathFor(scene,pose,name,0,clip.distance,look,clip.seconds);
      pose(name,sample(name,phase),.86,0,footingFor(look,path));
      settlePose(scene,look,posesFor(path),phase);
      scene.updateMatrixWorld(true);
      field.tissue.move(path,phase,[],clip.seconds);
      field.update();
      direction.setFromMatrixColumn(frame,3);
      return lift(.787)-.5*(lift(.744)+lift(.83));
    };
    const measure=()=>probe((mesh,i,bind,low,high)=>{
      mesh.applyBoneTransform(i,low.copy(bind));
      low.add(field.tissue.surface.sample(bind,t)).add(hinge.sample(bind,t));
      high.copy(low);
      seatShift(bind,delta.setScalar(0),frame,balance);
      low.sub(delta);
    });
    assert.ok(place("idle",.42)>.004);
    const outer=(h:number)=>seatShift(mark.set(.146,h,-.082),delta.setScalar(0),frame,balance).dot(direction);
    // A medial crease reaching the outer contour creates a visible shelf.
    assert.ok(Math.abs(outer(.787)-.5*(outer(.744)+outer(.83)))<.0016);
    assert.ok(balance.w<.03);
    assert.ok(place("squat",.5)<.003);
    assert.ok(balance.w>.36);
    place("table",0);
    assert.equal(balance.w,0);
    place("hero",0);
    const seated=balance.clone();
    const inward=lift(.832);
    balance.w=0;
    assert.ok(inward-lift(.832)>.001);
    balance.copy(seated);
    const pressed=measure();
    assert.ok(pressed.reversed===0 && Math.abs(pressed.volume)<.000023);
    place("hero",.5);
    assert.ok(seated.w>balance.w+.19);
    place("hero",0);
    assert.deepEqual(balance,seated);
    assert.ok(place("pickup",.375)<.002);
    const saved=balance.clone();
    const lifted=measure();
    assert.ok(lifted.peak>.004 && lifted.peak<.014);
    assert.equal(lifted.reversed,0);
    assert.ok(Math.abs(lifted.volume)<.000023,"seat volume "+lifted.volume);
    balance.set(0,0,balance.z,balance.w);
    assert.ok(Math.abs(measure().volume)>.000075);
    place("idle",.42);
    place("pickup",.375);
    assert.deepEqual(balance,saved);
    hinge.fit(look.body,undefined,undefined,undefined,skin,person);
    assert.equal(balance.length(),0);
    assert.equal(lift(.787),0);
  }
});

it("keeps both inner hems on their side when the knee presses back into the thigh",async()=>{
  const {scene,look,pose}=await actor();
  const field=bindContours(scene),{hinge}=field;
  const profile={...athletic,top:19,bottom:2,softness:2,footwear:1};
  look.apply(profile);
  field.tissue.apply(profile);
  const detail=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const shorts=scene.getObjectByName("Compression shorts") as SkinnedMesh;
  const pos=shorts.geometry.getAttribute("position"),bind=new Vector3(),world=new Vector3(),d=new Vector3();
  const fit=(panel?:SkinnedMesh)=>hinge.fit(look.body,field.tissue.surface,undefined,undefined,detail,profile,panel);
  const path=pathFor(scene,pose,"hero",0,0,look,3.2);
  const support=footingFor(look,path);
  const at=(phase:number)=>{
    pose("hero",sample("hero",phase),.86,0,support);
    settlePose(scene,look,posesFor(path),phase);
    scene.updateMatrixWorld(true);
    field.tissue.move(path,phase,[],3.2);
    field.update();
    const gap=[1,1];
    // The symmetric kneeling pose keeps the sagittal plane at x=0.
    // Measure the actual panel through both contact corrections.
    for(let i=0;i<pos.count;i++) {
      if(Math.abs(pos.getX(i))>.052 || pos.getY(i)<.647 || pos.getY(i)>.769) continue;
      bind.fromBufferAttribute(pos,i);
      shorts.applyBoneTransform(i,world.copy(bind));
      world.add(field.tissue.surface.sample(bind,d));
      world.add(hinge.sample(bind,d));
      world.add(hinge.knee.sample(bind,world,d));
      const side=bind.x>0 ? 1 : 0;
      gap[side]=Math.min(gap[side]!,world.x*(2*side-1));
    }
    return gap[0]!+gap[1]!;
  };
  fit();
  const open=at(0);
  fit(shorts);
  const pressed=at(0);
  assert.ok(pressed>.0018 && pressed>open+.003);
  const active=hinge.band.slice();
  for(const phase of [.1,.3,.5,.7,.9]) assert.ok(at(phase)>.001);
  assert.equal(at(0),pressed);
  assert.deepEqual(hinge.band,active);
  fit();
  assert.equal(at(0),open);
});

it("keeps the same thigh weights after fitting the first pair of shorts on a different build",async()=>{
  const target={...athletic,top:19,bottom:2};
  const first=await actor(),second=await actor();
  const fit=(rig:typeof first)=>{
    rig.look.apply(target);
    rig.pose("hero",2,.86);
    rig.scene.updateMatrixWorld(true);
    const panel=rig.scene.getObjectByName("Compression shorts") as SkinnedMesh;
    const g=panel.geometry;
    const a=g.getAttribute("position"),b=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
    const value=new Vector3();
    const local:number[]=[];
    for(let i=0;i<a.count;i++) {
      const h=a.getY(i);
      if(h<.60 || h>.82) continue;
      for(let k=0;k<4;k++) local.push(b.getComponent(i,k),w.getComponent(i,k));
      panel.applyBoneTransform(i,value.fromBufferAttribute(a,i));
      local.push(value.x,value.y,value.z);
    }
    return local;
  };
  second.look.apply({...full,sex:1,top:19});
  const neutral=fit(first),changed=fit(second);
  assert.ok(neutral.length>1000 && neutral.length===changed.length);
  for(let i=0;i<neutral.length;i++) assert.equal(neutral[i],changed[i],"panel coefficient "+i);
});

it("keeps abdominal excursion and velocity through a switch and an interruption",()=>{
  const bridge=breathBridge();
  const h=.00001,start=3.417;
  const sample=(t:number,motion:string,age?:number)=>{
    const mix=age===undefined ? undefined : bridge.sample(age,.64);
    if(mix) {
      assert.ok(Math.min(...mix.toArray())>=-1e-12);
      assert.ok(Math.abs(mix.toArray().reduce((sum,x)=>sum+x)-1)<1e-12);
    }
    return facePerformance(.17,start+t,false,true,1,7,motion,mix).respiration;
  };
  bridge.begin("idle","run",false);
  assert.equal(sample(0,"run",0),sample(0,"idle"));
  const edge=.29;
  const a=sample(edge-h,"run",edge-h),b=sample(edge,"run",edge);
  bridge.begin("run","squat",true);
  assert.equal(sample(edge,"squat",0),b);
  const c=sample(edge+h,"squat",h);
  assert.ok(Math.abs((a-2*b+c)/h)<.0005);
  for(let i=1;i<=64;i++) sample(edge+i/100,"squat",i/100);
  assert.equal(sample(edge+.64,"squat",.64),sample(edge+.64,"squat"));
  for(let i=0;i<40;i++) {
    bridge.begin("squat",["run","chair","walk","pickup"][i%4]!,true);
    sample(i*.07,"idle",.07);
  }
});

// Close the rendered patch independently of the coarser volume proxy.
// Match UV duplicates by rest position and cancel directed interior
// edges before fitting each cap to its current boundary.
function closedRegion(mesh:SkinnedMesh,low:number,high:number) {
  const g=mesh.geometry,p=g.getAttribute("position"),ix=g.index!;
  const ids=new Map<string,number>();
  const vertices:number[]=[],map:number[]=[],triangles:number[]=[];
  const edges=new Map<number,[number,number]>();
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i);
    if(y<=low || y>=high) continue;
    const key=[p.getX(i),y,p.getZ(i)].join();
    if(!ids.has(key)) ids.set(key,vertices.push(i)-1);
    map[i]=ids.get(key)!;
  }
  function edge(a:number,b:number) {
    if(!edges.delete(b*p.count+a)) edges.set(a*p.count+b,[a,b]);
  }
  for(let i=0;i<Math.min(ix.count,g.drawRange.count);i+=3) {
    const a=map[ix.getX(i)],b=map[ix.getX(i+1)],c=map[ix.getX(i+2)];
    if(a===undefined || b===undefined || c===undefined) continue;
    triangles.push(a,b,c);
    edge(a,b);edge(b,c);edge(c,a);
  }
  const rings:number[][]=[[],[],[]];
  for(const [a,b] of edges.values()) {
    const i=vertices[a]!,y=p.getY(i);
    assert.ok(Math.min(high-y,y-low)<.057,"uncapped seam at "+y);
    const ring=y>1 ? 2 : Number(p.getX(i)>0);
    rings[ring]!.push(a);
    triangles.push(vertices.length+ring,b,a);
  }
  assert.ok(rings.every(points=>points.length>12));
  const points=Array.from({length:vertices.length+3},()=>new Vector3());
  const normal=new Vector3();
  return (pose:(i:number,out:Vector3)=>Vector3)=>{
    vertices.forEach((id,i)=>pose(id,points[i]!));
    rings.forEach((ring,i)=>{
      const c=points[vertices.length+i]!.setScalar(0);
      for(const j of ring) c.add(points[j]!);
      c.divideScalar(ring.length);
    });
    let sum=0;
    for(let i=0;i<triangles.length;i+=3) {
      const a=points[triangles[i]!]!,b=points[triangles[i+1]!]!,c=points[triangles[i+2]!]!;
      sum+=normal.crossVectors(a,b).dot(c);
    }
    return sum/6;
  };
}

it("preserves loaded pelvic volume across both moving cuts and a backward seek",async()=>{
  const {scene,look,pose,clips}=await actor();
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const field=bindContours(scene);
  for(const build of [athletic,full,{...full,sex:1}]) {
    const wearer={...build,top:19,bottom:2,softness:3,footwear:0};
    look.apply(wearer);
    field.tissue.apply(wearer);
    field.definition.value=wearer.definition-1;
    field.breath.fit(wearer,look.body.geometry);
    field.hinge.fit(look.body,field.tissue.surface,field.breath,undefined,skin,wearer);
    const evaluator=legEvaluator(skin,field,wearer);
    const regions=[closedRegion(skin,.601,1.213),closedRegion(skin,.663,1.171)];
    const placed=(motion:string,phase:number)=>{
      const clip=clips.get(motion)??{distance:0,seconds:3.2};
      const path=pathFor(scene,pose,motion,0,clip.distance,look,clip.seconds);
      pose(motion,sample(motion,phase),.86,0,footingFor(look,path));
      settlePose(scene,look,posesFor(path),phase);
      scene.updateMatrixWorld(true);
      field.tissue.move(path,phase,[],clip.seconds);
      field.update();
      evaluator.prepare();
      const value=field.hinge.expansion,save=value.clone();
      const loaded=regions.map(volume=>volume(evaluator.pose));
      value.setScalar(0);
      const base=regions.map(volume=>volume(evaluator.pose));
      value.copy(save);
      return {loaded,base,save};
    };
    const idle=placed("idle",.39);
    assert.deepEqual(idle.loaded,idle.base);
    const deep=placed("pickup",.39);
    for(const data of [deep,placed("squat",.5),placed("hero",.3)]) {
      assert.ok(data.save.x>0 && data.save.x<=.03401);
      data.loaded.forEach((v,i)=>{
        const before=data.base[i]!/idle.loaded[i]!-1;
        const after=v/idle.loaded[i]!-1;
        assert.ok(before<-.04 && Math.abs(after)<.055);
        assert.ok(Math.abs(after)<-.6*before);
        if(data===deep) assert.ok(Math.abs(after)<-.3*before);
      });
    }
    assert.deepEqual(placed("pickup",.39),deep);
  }
});

it("keeps the advancing knee and compression hem clear of both upper arms on pickup",async()=>{
  const {scene,look,pose,clips}=await actor();
  const clip=clips.get("pickup")!,field=bindContours(scene);
  const v=new Vector3(),q=new Vector3(),normal=new Vector3(),gap=new Vector3();
  const skin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  const arm=scene.getObjectByName("Arm surface") as SkinnedMesh;
  for(const sex of [0,1]) {
    const wearer={...full,sex,ratio:0,frame:2,definition:0,arms:3,top:19,bottom:2,
      softness:3,damping:1,support:1,footwear:0};
    look.apply(wearer);
    const shift=kneeShift(wearer.ratio,"pickup");
    field.tissue.apply(wearer);
    field.shift.value=shift;
    field.definition.value=wearer.definition-1;
    field.breath.fit(wearer,look.body.geometry);
    const shorts=scene.getObjectByName("Compression shorts") as SkinnedMesh;
    field.hinge.fit(look.body,field.tissue.surface,field.breath,undefined,skin,wearer,shorts);
    const evaluator=legEvaluator(shorts,field,wearer);
    const path=pathFor(scene,pose,"pickup",shift,clip.distance,look,clip.seconds);
    const rest=arm.geometry.getAttribute("headRest"),ix=arm.geometry.index!;
    const points=Array.from({length:rest.count},(_,i)=>{
      const x=Math.abs(rest.getX(i)),y=rest.getY(i);
      if(x>.179 && x<.327 && y>1.14 && y<1.38) return new Vector3();
    });
    const faces:Triangle[]=[];
    for(let i=0;i<ix.count;i+=3) {
      const a=points[ix.getX(i)],b=points[ix.getX(i+1)],c=points[ix.getX(i+2)];
      if(a && b && c) faces.push(new Triangle(a,b,c));
    }
    const material=shorts.geometry.getAttribute("position");
    const hem=Array.from({length:material.count},(_,i)=>i)
      .filter(i=>material.getY(i)<.712 && material.getZ(i)>.096);
    assert.ok(hem.length>100 && faces.length>300);
    const probe=(t:number)=>{
      pose("pickup",sample("pickup",t),.86,shift,footingFor(look,path));
      settlePose(scene,look,posesFor(path),t);
      scene.updateMatrixWorld(true);
      look.move(t,"pickup",-1,path,clip.seconds);
      field.tissue.move(path,t,[],clip.seconds);
      field.update();
      evaluator.prepare();
      points.forEach((p,i)=>{if(p) arm.getVertexPosition(i,p);});
      let close=.048;
      for(const i of hem) {
        evaluator.pose(i,v);
        let best=.048**2;
        for(const f of faces) {
          if(v.distanceToSquared(f.a)>.065**2) continue;
          f.closestPointToPoint(v,q);
          const d=v.distanceToSquared(q);
          if(d>=best) continue;
          best=d;
          f.getNormal(normal);
          gap.subVectors(v,q);
        }
        if(best<.048**2) close=Math.min(close,Math.sign(normal.dot(gap))*Math.sqrt(best));
      }
      assert.ok(close>.001,"rig "+sex+" pickup "+t+" signed gap "+close);
      return close;
    };
    const down=probe(.39);
    probe(.455);
    assert.ok(probe(.48)<.04,"expected contact probes near the knee");
    probe(.5);
    probe(.555);
    assert.equal(probe(.39),down);
  }
});
