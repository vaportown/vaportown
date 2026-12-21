import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Bone, BufferGeometry, Float32BufferAttribute, Matrix4, Quaternion, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, Vector4 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { trainingMesh, parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures, type FootPlacement } from "../../apps/web/src/npc/fitness-capture.ts";
import { fitSoles, soleProfile } from "../../apps/web/src/npc/fitness-contact.ts";
import { flightModel, moments } from "../../apps/web/src/npc/fitness-flight.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { tierContact } from "../../apps/web/src/npc/fitness-kinetic-tier.ts";
import { stanceAvailable, stanceOptions, standingPose } from "../../apps/web/src/npc/fitness-kinetic-stance.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { parseCollection, daywear, footwear, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { armContact } from "../../apps/web/src/npc/fitness-reach.ts";
import { makePair } from "../../apps/web/src/npc/fitness-sole-factory.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { movements, profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const vector=()=>new Vector3();

async function actor(suited=false) {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const captures=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,captures);
  const skin=scene.getObjectByName("Human") as SkinnedMesh;
  const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  const training=parseTraining(bytes("training"));
  const look=suited ? bindLook(scene,new Uint8Array(file("contours.bin")),training,parseHead(bytes("head")),{
    daywear:parseCollection(bytes("daywear"),daywear),footwear:parseCollection(bytes("footwear"),footwear),
    tailoring:parseCollection(bytes("tailoring"),tailoring),
  }) : undefined;
  const body=look?.body??trainingMesh(training,skin);
  const point=(name:string)=>scene.getObjectByName(name)!.getWorldPosition(vector());
  const bend=(name:string,upper:string,lower:string,end:string)=>{
    const elbow=point(name+lower);
    return elbow.clone().sub(point(name+upper)).angleTo(point(name+end).sub(elbow))*180/Math.PI;
  };
  return {scene,skin,body,captures,pose,point,bend,look};
}

it("loads the selected leg through opposing hip and shoulder tilt while both feet stay planted",async()=>{
  const {scene,skin,body,pose,point,bend}=await actor();
  const mass=moments([skin,body],.013);
  const p=profile(0,0);
  assert.equal(standingPose({...p,stance:0,stanceArm:0}),undefined);
  assert.equal(standingPose({...p,stance:999}),undefined);
  assert.deepEqual(movements.filter(stanceAvailable),["idle","scan"]);
  // The stride has its own natural arm swing, but an explicit arm
  // request takes priority over the stance default on every capture.
  for(const phase of [.14,.65]) {
    const angle=(stanceArm:number)=>{
      const contact:FootPlacement=()=>{};
      contact.stance=standingPose({...p,stance:4,stanceSide:0,stanceWeight:0,stanceArm},0,body)!;
      pose("idle",sample("idle",phase),.86,0,contact);
      scene.updateMatrixWorld(true);
      return bend("Right","Arm","ForeArm","Hand");
    };
    assert.ok(angle(2)>angle(1)+12);
  }
  for(const motion of ["idle","scan"]) for(const stance of stanceOptions.stance.keys()) {
    if(!stance)continue;
    for(const stanceSide of [0,1]) for(const stanceWeight of stanceOptions.stanceWeight.keys()) {
      const loaded=stanceSide ? "Right" : "Left",loose=stanceSide ? "Left" : "Right";
      const contact:FootPlacement=()=>{};
      const target=standingPose({...p,stance,stanceSide,stanceWeight,stanceArm:0},0,body);
      assert.ok(target);
      contact.stance=target;
      let anchors:Vector3[]|undefined;
      for(const phase of [0,.301,.715,1]) {
        const note=[motion,stance,stanceSide,stanceWeight,phase].join("/");
        pose(motion,sample(motion,phase),.86,0,contact);
        scene.updateMatrixWorld(true);
        const feet=[loaded,loose].flatMap(side=>[point(side+"Foot"),point(side+"ToeBase")]);
        anchors??=feet;
        assert.ok(feet.every((pt,i)=>pt.distanceTo(anchors![i]!)<.00001),note+" slip");
        assert.ok(point(loaded+"UpLeg").y-point(loose+"UpLeg").y>.005,note+" pelvis");
        assert.ok(point(loose+"Arm").y-point(loaded+"Arm").y>.002,note+" shoulder");
        const load=bend(loaded,"UpLeg","Leg","Foot"),free=bend(loose,"UpLeg","Leg","Foot");
        assert.ok(load>3 && load<16 && free-load>3 && free<40,note+" knees "+[load,free]);
        // The uniform-density body is a balance proxy. The projection
        // onto the support line is independent of the camera heading.
        const a=feet[0]!.clone().lerp(feet[1]!,.28),b=feet[2]!.clone().lerp(feet[3]!,.28);
        const line=a.sub(b).setY(0),com=mass.center(vector()).sub(b).setY(0);
        const share=com.dot(line)/line.lengthSq();
        assert.ok(share>.504 && share<.91,note+" share "+share);
        assert.ok(com.addScaledVector(line,-share).length()<.04,note+" balance");
        if(target.waist) {
          const arm=bend(loaded,"Arm","ForeArm","Hand");
          assert.ok(arm>97 && arm<142,note+" elbow "+arm);
          assert.ok(bend(loaded,"ForeArm","Hand","HandMiddle1")<41,note+" wrist");
        }
      }
    }
  }
});

it("keeps the catalogue suit upright and lets the cuffs settle without twisting the wrists",async()=>{
  const {scene,look,captures,pose,point,bend}=await actor(true);
  assert.ok(look);
  const p={...profile(1,0),sex:1,stature:2,build:1,frame:1,ratio:1,top:7,bottom:6,fabric:7,footwear:3,
    stance:2,stanceArm:1,stanceWeight:0,stanceSide:1};
  look.apply(p);
  const clip=captures.get("idle")!;
  const path=pathFor(scene,pose,"idle",0,clip.distance,look,clip.seconds);
  const rig=posesFor(path)!;
  assert.ok(rig.reach?.relax);
  const control={...rig,reach:{...rig.reach,relax:undefined}};
  const contact=footingFor(look,path);
  for(const t of [0,.36,.81]) {
    const measure=(frame:typeof rig)=>{
      pose("idle",sample("idle",t),.86,0,contact);
      settlePose(scene,look,frame,t);
      scene.updateMatrixWorld(true);
      return ["Left","Right"].map(side=>({
        elbow:point(side+"ForeArm"),hand:point(side+"Hand"),
        wrist:bend(side,"ForeArm","Hand","HandMiddle1"),
        forward:point(side+"Arm").z-point(side+"Shoulder").z,
      }));
    };
    const prior=measure(control),rest=measure(rig);
    const pitch=point("RightUpLeg").y-point("LeftUpLeg").y;
    assert.ok(pitch>.005 && pitch<.016);
    assert.ok(bend("Left","UpLeg","Leg","Foot")<24);
    for(const [i,arm] of rest.entries()) {
      const baseline=prior[i]!;
      const shift=(baseline.hand.x-arm.hand.x)*(i ? -1 : 1);
      assert.ok(shift>.004 && shift<.029,"cuff travel "+shift);
      assert.ok(arm.forward<.026 && arm.elbow.distanceTo(baseline.elbow)<1e-5);
      assert.ok(arm.wrist<8 && Math.abs(arm.wrist-baseline.wrist)<1e-4);
    }
  }
});

it("fits heel height, updates cached paths on a change of stance and leaves unrelated actions intact",async()=>{
  const {scene,skin,body,captures,pose,point}=await actor();
  const p={...profile(0,0),sex:0,footwear:28,heelHeight:3,stance:0,stanceArm:0};
  const reach=armContact(skin,body);
  const pair=makePair(skin.skeleton,p);
  const shoe=soleProfile(pair.geometry,skin.skeleton);
  const {fit:footing,rise}=fitSoles(soleProfile(skin.geometry,skin.skeleton,true),shoe);
  const shell=new SkinnedMesh(pair.geometry);
  shell.bind(skin.skeleton,skin.bindMatrix);
  const balance=flightModel(skin,body,()=>undefined,shell);
  balance.fit(p);
  const solve={reach,footing,balance};
  const matrix=(name:string)=>{
    const j=skin.skeleton.bones.findIndex(b=>b.name===name);
    return new Matrix4().multiplyMatrices(skin.skeleton.bones[j]!.matrixWorld,skin.skeleton.boneInverses[j]!);
  };
  const other=()=>{
    const points:number[]=[];
    for(const name of ["walk","pickup","carry","hoist","squat","explain"]) {
      pose(name,sample(name,.377),.86,0,reach.contact(footing));
      scene.updateMatrixWorld(true);
      for(const key of ["Hips","Spine2","Head","LeftHand","RightHand","LeftFoot","RightFoot"])
        points.push(...matrix(key).elements);
    }
    return points;
  };
  const clip=captures.get("idle")!;
  const stand=()=>pathFor(scene,pose,"idle",0,clip.distance,solve,clip.seconds);
  reach.fit(p);
  const original=stand(),baseline=other();
  assert.equal(posesFor(original)?.ground,undefined);
  for(const stanceSide of [0,1]) {
    reach.fit({...p,stance:3,stanceSide,stanceArm:3});
    const path=stand();
    assert.notEqual(path,original);
    const support=posesFor(path)?.ground;
    assert.ok(support);
    const sum=support.load.reduce((w,v)=>w+v.getComponent(stanceSide),0);
    const share=sum/support.load.length;
    assert.ok(share>.56 && share<.91,"estimated support "+share);
    assert.ok(support.load.every(v=>v.x>0 && v.y>0),"both feet loaded");
    const effort=support.effort.reduce((a,v)=>a+v.getComponent(stanceSide)-v.getComponent(1-stanceSide),0);
    assert.ok(effort>.04*support.effort.length,"support leg recruitment");
    const arm=stanceSide ? "Right" : "Left";
    const place=(phase:number)=>{
      pose("idle",sample("idle",phase),.86,0,footingFor(solve,path));
      settlePose(scene,solve,posesFor(path),phase);
      scene.updateMatrixWorld(true);
      for(const [i,key] of ["Left","Right"].entries()) {
        const [foot,toes]=[key+"Foot",key+"ToeBase"].map(n=>new Quaternion().setFromRotationMatrix(matrix(n)));
        const gap=point(key+"Foot").y+rise+shoe[i]!.project(foot!,toes!);
        assert.ok(Math.abs(gap)<.00025,key+" heel gap "+gap);
      }
      const hand=point(arm+"HandMiddle1");
      assert.ok(hand.y>.96 && hand.y<1.145);
      return hand;
    };
    const mid=place(.36);
    place(.86);
    assert.ok(mid.distanceTo(place(.36))<.000001);
    assert.deepEqual(other(),baseline);
  }
  reach.fit(p);
  assert.equal(stand(),original);
});


it("uses the material cut at each height and lets an unsupported hem follow the moving skeleton",()=>{
  // A two-level garment flares to 316 mm at the low rim. Approximating
  // that entire rim by a single sphere would reject a point beside the
  // waist. Move the left half as a rigid section to isolate fit and pose.
  const count=48,rows=20,span=count*rows;
  const g=new BufferGeometry();
  const cut=new Float32BufferAttribute(new Float32Array(3*span),3);
  const ids=new Uint16BufferAttribute(new Uint16Array(4*span),4);
  const weights=new Float32BufferAttribute(new Float32Array(4*span),4);
  for(let j=0;j<rows;j++)for(let i=0;i<count;i++) {
    const k=i+count*j,a=i*(2*Math.PI/count);
    const r=.316-.132*Math.min(1,j/12);
    cut.setXYZ(k,Math.cos(a)*r,.736+j*.014,Math.sin(a)*r*.89);
    weights.setX(k,1);
    ids.setX(k,Math.cos(a)>0 ? 1 : 0);
  }
  g.setAttribute("position",cut.clone());
  g.setAttribute("cutPosition",cut);
  g.setAttribute("skinIndex",ids);
  g.setAttribute("skinWeight",weights);
  const mesh=new SkinnedMesh(g),bones=[new Bone(),new Bone()];
  mesh.add(...bones);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(bones));
  const fit=tierContact(mesh),normal=vector(),point=vector();
  const depth=(x:number,y:number)=>fit.depth(point.set(x,y,0),normal);
  fit.update();
  assert.equal(depth(.222,.962),0);
  assert.equal(depth(.215,.693),0);
  assert.ok(depth(.301,.737)>.023 && normal.x>.96);
  assert.ok(depth(.328,.737)>0);
  assert.equal(depth(.336,.737),0);
  // A previously simulated fold in position must not affect a new fit.
  g.getAttribute("position").setX(0,.517);
  bones[1]!.position.x=.066;
  mesh.updateMatrixWorld(true);
  fit.update();
  assert.ok(depth(.367,.737)>.023 && normal.x>.96);
  assert.equal(depth(-.336,.737),0);
  assert.equal(depth(.404,.737),0);
  // A rendered fold does affect the final resting hand. The correction
  // stays in rig space even under a rotated and scaled presentation.
  const lap={world:mesh.matrixWorld,roll:new Vector4(-1,-1,0,0),
    hinge:{sample:(_cut:Vector3,out:Vector3)=>out.setScalar(0)}};
  mesh.rotation.y=.73;
  mesh.scale.set(1.16,.93,1.09);
  mesh.updateMatrixWorld(true);
  fit.drape(lap,mesh.matrixWorld.clone().invert());
  assert.ok(depth(.557,.737)>.013);
  assert.equal(depth(.605,.737),0);
  assert.equal(depth(-.336,.737),0);
  mesh.rotation.y=0;
  mesh.scale.setScalar(1);
  bones[1]!.position.x=0;
  mesh.updateMatrixWorld(true);
  fit.update();
  assert.equal(depth(.336,.737),0);
});
