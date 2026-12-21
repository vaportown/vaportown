import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Group, Quaternion, Vector3, Vector4, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { along } from "../../apps/web/src/npc/fitness-forearm.ts";
import { conditioned } from "../../apps/web/src/npc/fitness-gait.ts";
import { wristRotation } from "../../apps/web/src/npc/fitness-wrist.ts";
import { decodeCaptures, recordings, sampleCapture, type Recording } from "../../apps/web/src/npc/fitness-capture.ts";
import { speaking } from "../../apps/web/src/npc/fitness-kinetic-dialogue.ts";
import { facePerformance } from "../../apps/web/src/npc/fitness-voice.ts";
import { readPose } from "../../apps/web/src/npc/fitness-link.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { movements, sample, traits } from "../../apps/web/src/npc/roster.ts";

const asset=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const read=()=>JSON.parse(gunzipSync(asset("motion.bin")).toString());
const recordingsByName=decodeCaptures(read());
async function actor() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(asset("athlete.glb")).buffer,"");
  const prop=new Group();
  scene.add(prop);
  const pose=makePose(scene,recordingsByName,prop);
  const point=(key:string)=>scene.getObjectByName(key)!.getWorldPosition(new Vector3());
  const skin=scene.getObjectsByProperty("isSkinnedMesh",true)[0] as SkinnedMesh;
  return {prop,point,pose,skin,scene};
}

it("rejects truncated, nonunit, and invalid motion tracks before they reach the skeleton",()=>{
  const data=read();
  assert.throws(()=>decodeCaptures({}));
  for(const edit of [
    (d:typeof data)=>{d.walk.frames[0].pop();},
    (d:typeof data)=>{d.walk.frames[0][3]=NaN;},
    (d:typeof data)=>{d.walk.frames[0][3]=20000;},
    (d:typeof data)=>{d.walk.rate=0;},
    (d:typeof data)=>{d.walk.frames=[];},
  ]) {
    const copy=structuredClone(data);
    edit(copy);
    assert.throws(()=>decodeCaptures(copy));
  }
  for(const [name,clip] of recordingsByName) {
    const index=movements.indexOf(name);
    assert.equal(traits.motion[index],recordings[name as keyof typeof recordings]);
    const at=(t:number)=>sampleCapture(clip,t,new Float32Array(90));
    assert.throws(()=>at(NaN),RangeError);
    assert.deepEqual(at(1),at(0));
    assert.deepEqual(at(-.25),at(.75));
    assert.ok(clip.seconds>=.6 && clip.seconds<=6);
  }
});

it("keeps both hands on the same load in world coordinates all the way down and back",async()=>{
  const {pose,point,prop}=await actor();
  for(const key of ["pickup","hoist","carry"]) {
    const count=recordingsByName.get(key)!.count;
    for(let i=0;i<count*2;i++) {
      pose(key,sample(key,i/(2*count)));
      assert.ok(prop.visible);
      const center=prop.getWorldPosition(new Vector3());
      assert.ok(center.y>=.154,key+" intersects the floor");
      for(const [side,sign] of [["Left",1],["Right",-1]] as const) {
        const palm=point(side+"HandMiddle1");
        const gap=palm.distanceTo(center.clone().add(new Vector3(sign*.216,0,.018)));
        assert.ok(gap<.019,key+" at "+i+" grip separation "+gap);
      }
    }
  }
  pose("idle",40);
  assert.ok(!prop.visible);
  pose("carry",40);
  pose("squat",70);
  assert.ok(!prop.visible);
});

it("restores the head, fingers, toes, root and support contacts after an interrupted lift",async()=>{
  const {pose,scene}=await actor();
  const save=()=>scene.getObjectsByProperty("isBone",true).map(b=>b.matrixWorld.clone());
  const check=(before:ReturnType<typeof save>)=>{
    const after=save();
    before.forEach((m,i)=>m.elements.forEach((n,j)=>assert.ok(Math.abs(n-after[i]!.elements[j]!)<1e-6)));
  };
  pose("table",12);
  const table=save();
  pose("jump",44);
  const jump=save();
  pose("hoist",61);
  pose("table",12);
  check(table);
  pose("pickup",50);
  pose("jump",44);
  check(jump);
});

it("holds the stance foot through heel roll, toe-off, and edits to leg proportions",async()=>{
  const {pose,skin}=await actor();
  const bind=skin.geometry.getAttribute("position");
  const sole=Array.from({length:bind.count},(_,i)=>i).filter(i=>bind.getY(i)<.043);
  const buffers=[0,1].map(()=>sole.map(()=>new Vector3()));
  for(const name of ["walk","brisk","backwards","carry","run","sprint"]) {
    const clip=recordingsByName.get(name)!;
    assert.equal(clip.distance<0,name==="backwards");
    const steps=Math.round(clip.seconds*120);
    const dt=clip.seconds/steps;
    for(const shift of [-.023,.023]) {
      const slips:number[]=[];
      let airborne=0;
      for(let i=0;i<=steps;i++) {
        const t=i/steps;
        pose(name,sample(name,t),.86,shift);
        const here=buffers[i%2]!,last=buffers[(i+1)%2]!;
        const contact:number[]=[];
        let floor=Infinity;
        for(const [k,id] of sole.entries()) {
          const p=skin.getVertexPosition(id,here[k]!).applyMatrix4(skin.matrixWorld);
          p.z+=clip.distance*t;
          floor=Math.min(floor,p.y);
          const prev=last[k]!;
          if(i>0 && Math.max(p.y,prev.y)<.003)
            contact.push(Math.hypot(p.x-prev.x,p.z-prev.z)/dt);
        }
        assert.ok(floor>=-.0015,name+" penetrated the floor");
        if(floor>.004) airborne++;
        // The contact patch changes as the heel rolls onto the toes.
        if(contact.length) slips.push(contact.sort((a,b)=>a-b)[Math.floor(contact.length/2)]!);
      }
      assert.ok(slips.length>steps*.28);
      assert.ok(slips.sort((a,b)=>a-b)[Math.floor(.95*slips.length)]!<.035,name+" stance drift");
      if(name==="run" || name==="sprint") assert.ok(airborne>steps*.25);
      else assert.equal(airborne,0);
    }
  }
});

it("follows a gravity arc in the middle of the jump and recovers after landing",async()=>{
  const {pose,point}=await actor();
  const clip=recordingsByName.get("jump")!;
  const y=(i:number)=>{
    pose("jump",sample("jump",i/clip.count));
    return point("Hips").y;
  };
  const a=y(34),b=y(36),c=y(38);
  const acceleration=(a+c-2*b)/(2*clip.seconds/clip.count)**2;
  assert.ok(acceleration< -9.4 && acceleration> -10.2);
  assert.ok(b>y(0)+.16);
  assert.ok(y(48)<y(0)-.19);
  assert.ok(Math.abs(y(0)-y(clip.count))<.001);
});

it("retains measured arm swings and smooths abrupt changes of support while walking",async()=>{
  const {pose,scene}=await actor();
  const parts=["Hips","LeftLeg","RightLeg","LeftFoot","RightFoot","LeftForeArm","RightForeArm"];
  const joints=parts.map(key=>scene.getObjectByName(key)!);
  const rest=joints.map(j=>j.getWorldQuaternion(new Quaternion()).invert());
  const data=new Float32Array(90),q=new Quaternion(),raw=new Quaternion();
  for(const name of ["walk","brisk","backwards"]) {
    const clip=recordingsByName.get(name)!;
    const samples=Math.round(clip.seconds*180),dt=clip.seconds/samples;
    const positions=Array.from({length:samples},(_,i)=>{
      const t=i/samples;
      pose(name,sample(name,t));
      sampleCapture(clip,t,data);
      for(const [index,k] of [[5,35],[6,65]] as const) {
        const actual=joints[index]!.getWorldQuaternion(q).multiply(rest[index]!);
        const source=raw.fromArray(data,k).normalize();
        assert.ok(actual.angleTo(source)<.055,name+" elbow drift at "+i);
      }
      return joints.map(b=>b.getWorldPosition(new Vector3()));
    });
    // Include the end-to-start transition. Constant horizontal travel
    // cancels in these second differences, even when walking backwards.
    for(const [k,key] of parts.entries()) {
      const peak=Math.max(...positions.map((row,i)=>{
        const prev=positions[(i+samples-1)%samples]![k]!,next=positions[(i+1)%samples]![k]!;
        return prev.clone().add(next).addScaledVector(row[k]!,-2).length()/(dt*dt);
      }));
      const limit=k===0 ? 22 : k>=5 ? 32 : 108;
      assert.ok(peak<limit,name+" "+key+" acceleration "+peak);
    }
  }
});

it("shares lateral bend between trunk joints and preserves the shoulder rhythm of each gait",async()=>{
  const {scene,pose,point}=await actor();
  const parts=["Hips","Spine","Spine1","Spine2","Neck","Head"].map(name=>{
    const joint=scene.getObjectByName(name)!;
    const inverse=joint.getWorldQuaternion(new Quaternion()).invert();
    return ()=>joint.getWorldQuaternion(new Quaternion()).multiply(inverse);
  });
  const roll=(q:Quaternion)=>Math.asin(new Vector3(1,0,0).applyQuaternion(q).y);
  for(const name of ["walk","brisk","carry","backwards","run","sprint"]) {
    const clip=recordingsByName.get(name)!,original=clip.frames.slice();
    const n=96,heads:number[]=[],left:number[]=[],right:number[]=[];
    for(let i=0;i<n;i++) {
      pose(name,sample(name,i/n));
      const q=parts.map(read=>read());
      for(let j=1;j<q.length;j++) {
        const bend=roll(q[j-1]!.clone().invert().multiply(q[j]!));
        assert.ok(Math.abs(bend)<.19,name+" side bend "+bend);
      }
      const up=new Vector3(0,1,0).applyQuaternion(q[3]!);
      const socket=(side:string)=>point(side+"Arm").sub(point(side+"Shoulder")).dot(up);
      left.push(socket("Left"));
      right.push(socket("Right"));
      heads.push(roll(q[5]!));
    }
    const span=(v:number[])=>Math.max(...v)-Math.min(...v);
    assert.ok(Math.abs(heads.reduce((a,b)=>a+b,0)/n)<.019,name+" biased head roll");
    assert.ok(span(heads)>.02 && span(heads)<.145,name+" head roll range "+span(heads));
    for(const a of [left,right]) assert.ok(span(a)>.003 && span(a)<.036,name+" shoulder travel "+span(a));
    assert.deepEqual(clip.frames,original);
  }
});

it("varies the pelvic tilt on pickup without folding the lumbar or cervical chain at one link",async()=>{
  const {pose,scene}=await actor();
  const bones=["Hips","Spine","Spine1","Spine2","Neck","Head"].map(name=>{
    const joint=scene.getObjectByName(name)!;
    const inverse=joint.getWorldQuaternion(new Quaternion()).invert();
    return ()=>{
      const q=joint.getWorldQuaternion(new Quaternion()).multiply(inverse);
      const ray=new Vector3(0,0,1).applyQuaternion(q);
      return Math.atan2(-ray.y,ray.z);
    };
  });
  const clip=recordingsByName.get("pickup")!,raw=new Float32Array(90);
  for(const [opening,skirt] of [[0,false],[1,false],[0,true]] as const) {
    const support=Object.assign(()=>{},{opening,skirt});
    let maximum=0,tip=0;
    for(let j=0;j<=132;j++) {
      const t=(j*41%133)/133;
      pose("pickup",sample("pickup",t),.86,0,support);
      const a=bones.map(read=>read());
      maximum=Math.max(maximum,a[3]!-a[0]!);
      for(let i=1;i<a.length;i++) {
        const bend=Math.abs(a[i]!-a[i-1]!);
        assert.ok(bend<(i===1 ? .66 : .43),"pickup bend at "+t+" link "+i+": "+bend);
      }
      sampleCapture(clip,t,raw);
      const dir=new Vector3(0,0,1).applyQuaternion(new Quaternion().fromArray(raw,23).normalize());
      if(!skirt) tip=Math.max(tip,a[5]!-Math.atan2(-dir.y,dir.z));
    }
    assert.ok(maximum>.77,"lost the lift");
    if(!skirt) assert.ok(tip>.052 && tip<.123,"excessive head correction "+tip);
  }
});

it("retains independent hand turns and keeps the wrist quiet through cyclic playback",()=>{
  const clip=new Float32Array(90);
  const relative=new Quaternion(),hand=new Quaternion(),delta=new Quaternion();
  const angle=new Vector4(),axis=new Vector3();
  const at=(t:number,index:number,source:Recording)=>{
    sampleCapture(source,t,clip);
    relative.fromArray(clip,index-4).normalize().invert();
    hand.fromArray(clip,index).normalize();
    return relative.multiply(hand);
  };
  for(const name of ["idle","scan","talk","explain","shrug","listen","lean","walk","brisk","backwards","run","sprint","jump"]) {
    const raw=recordingsByName.get(name)!;
    const source=raw.distance || name==="jump" ? conditioned(raw,false) : raw;
    const n=Math.round(source.seconds*120),hz=n/source.seconds;
    for(const [sign,index] of [[1,39],[-1,69]] as const) {
      axis.set(sign*along[0],along[1],along[2]).normalize();
      const previous=at(-1/n,index,source).clone();
      const first=at(0,index,source).clone();
      const speed:Vector3[]=[];
      let low=Infinity,high=-Infinity,bend=0;
      for(let i=0;i<n;i++) {
        const q=at(i/n,index,source);
        const twist=wristRotation(q,axis,angle);
        low=Math.min(low,twist);
        high=Math.max(high,twist);
        bend=Math.max(bend,angle.w);
        delta.copy(q).multiply(previous.invert());
        if(delta.w<0) delta.set(-delta.x,-delta.y,-delta.z,-delta.w);
        const v=new Vector3(delta.x,delta.y,delta.z);
        speed.push(v.setLength(2*Math.atan2(v.length(),delta.w)*hz));
        previous.copy(q);
      }
      const probe=name+" "+index;
      const peak=Math.max(...speed.map(v=>v.length()));
      const acceleration=Math.max(...speed.map((v,i)=>v.distanceTo(speed[(i+1)%n]!)*hz));
      assert.ok(at(1,index,source).equals(first),probe+" at loop");
      assert.ok(Math.max(-low,high)<1.18 && bend<.52,probe+" hand rotation");
      assert.ok(peak<8.2 && acceleration<184,probe+" wrist velocity "+peak+" acceleration "+acceleration);
      if(name==="walk" || name==="brisk") assert.ok(high-low>.094,probe+" measured turn "+(high-low));
      if(name==="talk") assert.ok(high-low>.31,probe+" gesture range "+(high-low));
    }
  }
});

it("takes the squat and pulse load through the elbow plane without twisting the hands",async()=>{
  const {scene,point,pose}=await actor();
  const sides=["Right","Left"].map(side=>{
    const arm=scene.getObjectByName(side+"Arm")!;
    const forearm=scene.getObjectByName(side+"ForeArm")!;
    const inverse=[arm,forearm].map(j=>j.getWorldQuaternion(new Quaternion()).invert());
    const read=()=>{
      const elbow=point(forearm.name),wrist=point(side+"Hand");
      const upper=elbow.clone().sub(point(arm.name)).normalize();
      const lower=wrist.clone().sub(elbow).normalize();
      return {lower,plane:upper.cross(lower).normalize(),hand:point(side+"HandMiddle1").sub(wrist).normalize()};
    };
    const axis=read().plane;
    return (loaded:boolean)=>{
      const {lower,plane,hand}=read();
      assert.ok(hand.angleTo(lower)<.00001,"hand direction differs from reach");
      for(const [i,j] of [arm,forearm].entries()) {
        const q=j.getWorldQuaternion(new Quaternion()).multiply(inverse[i]!);
        const heading=axis.clone().applyQuaternion(q);
        assert.ok(Math.abs(heading.dot(lower))<.066,side+" off-axis elbow displacement");
        if(loaded) assert.ok(plane.angleTo(heading)<.032,side+" loaded elbow turn");
      }
    };
  });
  for(const motion of ["squat","pulse"]) for(let i=0;i<=64;i++) {
    const angle=sample(motion,i/64);
    pose(motion,angle,.86);
    const loaded=motion==="squat" ? angle>74 : true;
    for(const check of sides) check(loaded);
  }
});

const replies=["explain","shrug","listen","lean"];

it("preserves the original motion links and accepts only complete gesture banks",()=>{
  const tracks=read();
  const earlier=["walk","squat","raise","calf","pulse","curl","chair","heels","hero","cat","table",
    "run","jump","idle","scan","talk","carry","pickup","hoist","brisk","sprint","backwards"];
  [...earlier,...replies].forEach((key,index)=>{
    const restored=readPose("#view=one&motion="+index);
    assert.equal(movements[restored!.profile.motion],key);
  });
  for(const key of replies) {
    const partial={...tracks};
    delete partial[key];
    assert.throws(()=>decodeCaptures(partial));
  }
  for(const key of replies) delete tracks[key];
  const prior=decodeCaptures(tracks);
  for(const name of Object.keys(recordings)) {
    const source=replies.includes(name) ? name==="listen" ? "idle" : "talk" : name;
    assert.equal(prior.get(name),prior.get(source));
    if(name!==source) assert.notEqual(recordingsByName.get(name),recordingsByName.get(source));
  }
  delete tracks.talk;
  assert.throws(()=>decodeCaptures(tracks));
});

it("keeps both feet planted while shifting weight, gesturing and listening",async()=>{
  const {pose,point,scene}=await actor();
  const range=(v:number[])=>Math.max(...v)-Math.min(...v);
  const pitches:number[]=[];
  for(const key of replies) {
    pose(key,0);
    const names=["LeftFoot","RightFoot","LeftToeBase","RightToeBase"];
    const planted=names.map(point);
    const hips=[],wrists=[],palms=[];
    const dt=1/96;
    for(let i=0;i<96;i++) {
      pose(key,sample(key,i*dt));
      names.forEach((name,j)=>assert.ok(point(name).distanceTo(planted[j]!)<.0002,key+" "+name));
      hips.push(point("Hips").x);
      wrists.push(point("RightHand").y);
      palms.push(point("LeftHand").z);
      if(key==="listen") pitches.push(scene.getObjectByName("Head")!.rotation.x);
    }
    if(key==="explain" || key==="lean") {
      assert.ok(range(hips)>.08 && range(wrists)>.39,key);
    } else if(key==="shrug") {
      assert.ok(range(palms)>.35 && range(wrists)>.15);
    } else {
      assert.ok(range(pitches)>.16 && range(wrists)<.02);
    }
  }
});

it("repeats the gesture and its spoken beat after a seek or finger override",async()=>{
  const {pose,scene}=await actor();
  assert.ok(!speaking("listen") && !speaking("shrug"));
  for(const [name,t] of [["explain",.356],["lean",.302]] as const) {
    const face=facePerformance(t,t*3.9,speaking(name),false,0,2,name);
    assert.ok(face.jaw>.064 && face.draw>.1 && face.press<.02,name);
    const index=scene.getObjectByName("RightHandIndex2")!;
    pose(name,sample(name,t));
    const reading=index.quaternion.clone();
    pose(name,sample(name,t),1,0,undefined,{gesture:3,phase:t});
    assert.ok(reading.angleTo(index.quaternion)>.28);
    pose("pickup",39);
    pose(name,sample(name,t+1));
    const after=index.quaternion.toArray();
    reading.toArray().forEach((v,i)=>assert.ok(Math.abs(v-after[i]!)<1e-8));
  }
});
