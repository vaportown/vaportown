import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Box3, Matrix4, Ray, Vector3, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { waistPalette } from "../../apps/web/src/npc/fitness-lap.ts";
import { kneeShift } from "../../apps/web/src/npc/fitness-layers.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { daywear, footwear, parseCollection, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

type Face={points:Vector3[];box:Box3};

// Include the entire overlap. A triangle can slice through the stay
// between two of its vertices, even when both ends are tucked inside.
function waist(mesh:SkinnedMesh,frame:ReturnType<typeof waistPalette>,skirt:boolean) {
  const g=mesh.geometry,cut=g.getAttribute("cutPosition"),index=g.index!;
  const surface=frame.select(g,.96,skirt,.329,1.34);
  const points:Vector3[]=[];
  for(const {id} of surface.points) points[id]=new Vector3();
  const faces:Face[]=[];
  for(let i=0;i<index.count;i+=3) {
    const tri=[points[index.getX(i)]!,points[index.getX(i+1)]!,points[index.getX(i+2)]!];
    if(tri.every(Boolean)) faces.push({points:tri,box:new Box3()});
  }
  assert.ok(faces.length>500);
  return (posed:boolean)=>{
    for(const {id} of surface.points) {
      const q=points[id]!;
      if(posed) q.copy(surface.articulated(id));
      else q.fromBufferAttribute(cut,id);
      assert.ok(Number.isFinite(q.lengthSq()));
    }
    for(const face of faces) face.box.setFromPoints(face.points);
    return faces;
  };
}

function tucked(bodice:Face[],band:Face[]) {
  const bins=new Map<number,Face[]>();
  const ray=new Ray(),hit=new Vector3();
  function pierces(a:Face,b:Face) {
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
  const cell=(x:number)=>Math.floor(x*100);
  for(const b of band) for(let k=cell(b.box.min.x);k<=cell(b.box.max.x);k++) {
    if(!bins.has(k)) bins.set(k,[]);
    bins.get(k)!.push(b);
  }
  for(const a of bodice) for(let k=cell(a.box.min.x);k<=cell(a.box.max.x);k++) {
    for(const b of bins.get(k)??[])
      if(a.box.intersectsBox(b.box) && (pierces(a,b) || pierces(b,a))) return false;
  }
  // Probe the 33 mm tuck near the bottom of the stay. The cloth
  // above it can double back over the top when the wearer bends.
  // A radial ray must cross the bodice before leaving the skirt.
  const rim=new Map<number,Vector3>();
  for(const {points} of band) for(const p of points) {
    const sector=Math.floor(6*Math.atan2(p.x,p.z-.025)/Math.PI);
    if(p.y>(rim.get(sector)?.y??0)) rim.set(sector,p);
  }
  function radius(faces:Face[]) {
    let r=0;
    for(const {points:[a,b,c]} of faces)
      if(ray.intersectTriangle(a!,b!,c!,false,hit)) r=Math.max(r,hit.distanceTo(ray.origin));
    return r;
  }
  if(rim.size<12) return false;
  for(const p of rim.values()) {
    ray.origin.set(0,p.y-.03,.025);
    ray.direction.set(p.x,0,p.z-.025).normalize();
    const shirt=radius(bodice),skirt=radius(band);
    assert.ok(shirt>0 && shirt<skirt,`waist at ${p.toArray()} has bodice ${shirt} and skirt ${skirt}`);
  }
  return true;
}

// The opaque backing of a sheer cut stays under the waist. On an
// opaque set it would draw a smooth patch through the woven surface.
function checkLining(mesh:SkinnedMesh,opaque:boolean) {
  const p=mesh.geometry.getAttribute("position"),mask=mesh.geometry.getAttribute("covered");
  let count=0;
  for(let i=0;i<p.count;i++) {
    if(p.getY(i)<1.026 || p.getY(i)>1.168 || Math.abs(p.getX(i))>.225) continue;
    assert.equal(mask.getX(i),Number(opaque));
    count++;
  }
  assert.ok(count>100);
}

it("keeps the fitted bodice under the skirt stay through sizing and flexion",async()=>{
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const bin=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,clips);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bin("training")),
    parseHead(bin("head")),{footwear:parseCollection(bin("footwear"),footwear),
      daywear:parseCollection(bin("daywear"),daywear),tailoring:parseCollection(bin("tailoring"),tailoring)});
  const base={...profile(0,3),sex:0,frame:1,build:1,stature:1,ratio:1,age:1,definition:1,style:2,face:3,
    top:43,bottom:25,legLength:1,legVolume:2,footwear:31,sleeveShape:0,sleeveVolume:2,fabric:27,neckline:2,
    stance:1,stanceArm:1,waistEase:0,chestEase:0,hipEase:0};
  const girths:number[]=[];
  for(const p of [base,{...base,waistEase:4,chestEase:3,hipEase:3},
    {...base,build:2,hips:3,volume:2,waist:3,waistEase:4,hipEase:3,bottom:28,legLength:4,legVolume:4,neckline:0}]) {
    look.apply(p);
    checkLining(look.body,true);
    const measurements=look.measure(p);
    const upper=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const lower=scene.getObjectByName("Lower garment") as SkinnedMesh;
    const {skeleton}=upper,hips=skeleton.bones.findIndex(b=>b.name==="Hips");
    const frame=waistPalette(skeleton,look.lapPose);
    const shirt=waist(upper,frame,false),skirt=waist(lower,frame,true);
    for(const [motion,phases] of Object.entries({idle:[.402],squat:[.26,.49],pickup:[.46,.53]})) {
      const clip=clips.get(motion),shift=kneeShift(p.ratio,motion),period=clip?.seconds??3.2;
      const path=pathFor(scene,pose,motion,shift,clip?.distance,look,clip?.seconds,undefined,period);
      for(const phase of phases) {
        pose(motion,sample(motion,phase),.86,shift,footingFor(look,path),{phase,gesture:p.gesture,broad:false});
        settlePose(scene,look,posesFor(path),phase);
        scene.updateMatrixWorld(true);
        look.move(phase,motion,-1,path,period,{seconds:phase*period,speaking:false,headMotion:1});
        frame.update(new Matrix4().multiplyMatrices(skeleton.bones[hips]!.matrixWorld,skeleton.boneInverses[hips]!).invert());
        assert.ok(tucked(shirt(true),skirt(true)),`${motion} ${phase}, waist room ${p.waistEase}`);
      }
    }
    assert.ok(tucked(shirt(false),skirt(false)));
    assert.deepEqual(look.measure(p),measurements);
    for(const site of ["Bust","Waist"]) girths.push(measurements.find(row=>row.site===site)!.worn!);
  }
  // The requested increases of 2 cm at the bust and 4 cm at the waist
  // must survive pressing and be measured on the fitted cut.
  assert.ok(Math.abs(girths[2]!-girths[0]!-.02)<.006);
  assert.ok(Math.abs(girths[3]!-girths[1]!-.04)<.006);
  for(const p of [{...base,fabric:3},{...base,bottomFabric:4},{...base,hemLength:1}]) {
    look.apply(p);
    checkLining(look.body,false);
  }
});
