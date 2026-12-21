import { gaitWeights } from "../../apps/web/src/npc/fitness-gait.ts";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { it } from "node:test";
import { Bone, BoxGeometry, Float32BufferAttribute, InterleavedBuffer, InterleavedBufferAttribute, Uint8BufferAttribute, Skeleton, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures, sampleCapture } from "../../apps/web/src/npc/fitness-capture.ts";
import { applyTurn, yawPath } from "../../apps/web/src/npc/fitness-momentum-turn.ts";
import { moments } from "../../apps/web/src/npc/fitness-flight.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { actorScale } from "../../apps/web/src/npc/fitness-physique.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));

it("integrates a known volume and both first moments across a skin weight gradient",()=>{
  const geometry=new BoxGeometry(.2,.4,.1);
  const a=new Bone(),b=new Bone(),skeleton=new Skeleton([a,b]);
  const mesh=new SkinnedMesh(geometry);
  mesh.bind(skeleton);
  const p=geometry.getAttribute("position");
  const front=Array.from({length:p.count},(_,i)=>Number(p.getZ(i)>0));
  geometry.setAttribute("skinIndex",new Float32BufferAttribute(front.flatMap(j=>[j,0,0,0]),4));
  geometry.setAttribute("skinWeight",new Float32BufferAttribute(front.flatMap(()=>[1,0,0,0]),4));
  assert.throws(()=>moments([mesh],0),RangeError);
  assert.throws(()=>moments([mesh],NaN),RangeError);
  const model=moments([mesh],.01);
  assert.ok(Math.abs(model.volume-.008)<1e-7);
  const center=()=>model.center(new Vector3());
  assert.ok(center().length()<1e-6);
  // The horizontal second moment of the box. Midpoint samples
  // remove a cell's variance in X. The longitudinal integral is exact.
  const {row}=model.yaw(center());
  let inertia=0;
  for(let j=0;j<row.length;j+=4) inertia+=row[j]!**2+row[j+1]!**2;
  assert.ok(Math.abs(inertia-(.2**2-.01**2+.1**2)/12)<1e-8);
  b.position.y=.16;
  b.rotation.y=Math.PI/2;
  b.updateMatrixWorld(true);
  const expected=new Vector3(.1/12,.08,-.1/12);
  assert.ok(center().distanceTo(expected)<1e-6);
});

it("matches the fitted center after a distributed turn without redirecting the head",()=>{
  const chain=["Spine","Spine1","Spine2","Neck","Head"].map(name=>{
    const joint=new Bone();
    joint.name=name;
    joint.position.set(.015,.081,.012);
    joint.rotation.x=.13;
    return joint;
  });
  for(let i=1;i<chain.length;i++) chain[i-1]!.add(chain[i]!);
  const geometry=new BoxGeometry(.2,.4,.1);
  const mesh=new SkinnedMesh(geometry);
  mesh.add(chain[0]!);
  mesh.updateMatrixWorld(true);
  mesh.bind(new Skeleton(chain));
  const n=geometry.getAttribute("position").count;
  geometry.setAttribute("skinIndex",new Float32BufferAttribute(Array(n).fill([2,4,0,0]).flat(),4));
  geometry.setAttribute("skinWeight",new Float32BufferAttribute(Array(n).fill([.8,.2,0,0]).flat(),4));
  const model=moments([mesh],.01);
  const head=chain[4]!,facing=()=>new Vector3(0,0,1).transformDirection(head.matrixWorld);
  const old=facing(),center=model.center(new Vector3());
  const forecast=model.yaw(center),rotate=applyTurn(chain);
  for(const theta of [.235,-.142,0]) {
    const expected=center.clone();
    forecast.shift(expected,theta);
    rotate(theta);
    assert.ok(facing().distanceTo(old)<1e-10);
    assert.ok(model.center(new Vector3()).distanceTo(expected)<1e-10);
    rotate(-theta);
  }
});

it("preserves uniform rotation and damps unforced yaw acceleration through the loop seam",()=>{
  const n=96;
  const path=(amount:number)=>Array.from({length:n},(_,i)=>{
    const phase=i*2*Math.PI/n;
    const x=.12*Math.sin(phase+amount*Math.cos(phase));
    const z=.12*Math.cos(phase+amount*Math.cos(phase));
    return Float64Array.of(x,z,z,-x,-x,-z,-z,x);
  });
  const free=Array<number>(n).fill(.1),loaded=Array<number>(n).fill(0);
  assert.ok(yawPath(path(0),free,.75).every(t=>Math.abs(t)<1e-10));
  const turn=yawPath(path(.12),free,.75);
  const rest=yawPath(path(.12),loaded,.75);
  assert.ok(turn[0]!<-.085 && turn[n/2]!>.085);
  assert.ok(Math.abs(rest[0]!)<.4*Math.abs(turn[0]!));
  assert.ok(turn.every((v,i)=>Math.abs(v-turn[(i+1)%n]!)<.01));
  assert.ok(yawPath(path(.67),free,.75).every(t=>Math.abs(t)<=.285));
});

it("fits each gait to both legs before the runtime solver and keeps the two rigs upright",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,clips);
  const hip=scene.getObjectByName("Hips")!,head=scene.getObjectByName("Head")!;
  const channels=new Float32Array(90),a=new Vector3(),b=new Vector3();
  for(const name of ["walk","brisk","backwards","carry","run","sprint"]) {
    const clip=clips.get(name)!;
    for(let i=0;i<clip.count*2;i++) {
      const t=i/(clip.count*2);
      sampleCapture(clip,t,channels);
      pose(name,sample(name,t));
      hip.getWorldPosition(a);
      head.getWorldPosition(b);
      assert.ok(b.y-a.y>.46,name+" trunk orientation at "+i);
      assert.ok(channels[1]!-a.y<.012,name+" pelvis pulled down at "+i);
    }
  }
});

it("keeps the body center ballistic and limits unforced spin across heights and a backward seek",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,clips);
  const skin=(scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[]).find(m=>
    !Array.isArray(m.material) && m.material.name.endsWith(".body"))!;
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")));
  for(const sex of [0,1]) {
    let prior:Vector3[][]|undefined;
    for(const stature of [0,2]) {
      const p={...profile(0,0),sex,stature,volume:sex ? 3 : 0,footwear:0,top:2,bottom:2,ratio:1};
      look.apply(p);
      const scale=new Vector3(...actorScale(p));
      // Sample the shape on a denser grid than the one driving the pose.
      const measure=moments([skin,look.body],.005);
      for(const motion of ["jump","run","sprint"]) {
        const clip=clips.get(motion)!;
        const path=pathFor(scene,pose,motion,0,clip.distance,look,clip.seconds);
        if(motion==="jump") {
          assert.notEqual(path,prior);
          prior=path;
        }
        const rig=posesFor(path)!;
        const contact=footingFor(look,path);
        const n=rig.frames.length*2,dt=clip.seconds/n;
        const center=(i:number)=>{
          const t=i/n;
          pose(motion,sample(motion,t),.86,0,contact);
          settlePose(scene,look,rig,t);
          return measure.center(new Vector3()).multiply(scale);
        };
        const joint=(name:string)=>scene.getObjectByName(name)!.getWorldPosition(new Vector3()).multiply(scale);
        const points=Array.from({length:n},(_,i)=>({
          p:center(i),gap:look.balance.sample().gap,hip:joint("Hips"),
          l:joint("LeftLeg"),r:joint("RightLeg"),
          spin:motion==="jump" ? undefined : measure.yaw(measure.center(new Vector3())).row,
          foot:motion==="jump" ? undefined : look.balance.pressure().multiply(scale),
          arm:joint("LeftArm").sub(joint("RightArm")),
          ankleL:joint("LeftFoot"),ankleR:joint("RightFoot"),
        }));
        const errors:number[]=[],drift:number[]=[],pressure:number[]=[],sweep:number[]=[];
        let clearance=Infinity,reach=0;
        const momentum=(a:Float64Array,b:Float64Array)=>{
          let value=0;
          for(let j=0;j<a.length;j+=4) value+=a[j+1]!*b[j]!-a[j]!*b[j+1]!;
          return value/dt;
        };
        let peakHip=0,peakKnee=0,peakSupport=0;
        for(let i=0;i<n;i++) {
          const left=points[(i+n-1)%n]!,right=points[(i+1)%n]!,at=points[i]!;
          const accel=(part:"p"|"hip"|"l"|"r")=>left[part].clone().add(right[part])
            .addScaledVector(at[part],-2).multiplyScalar(1/(dt*dt));
          const acceleration=accel("p");
          peakHip=Math.max(peakHip,accel("hip").length());
          peakKnee=Math.max(peakKnee,accel("l").length(),accel("r").length());
          peakSupport=Math.max(peakSupport,Math.abs(acceleration.y));
          if(at.spin && at.foot) {
            sweep.push(Math.atan2(-at.arm.z,at.arm.x));
            clearance=Math.min(clearance,at.l.distanceTo(at.r)/scale.y);
            if(at.gap<.003 && acceleration.y>0) {
              const estimated=at.p.x-at.p.y*acceleration.x/(9.80665+acceleration.y);
              pressure.push(estimated-at.foot.x);
              const offset=at.foot.x>0 ? at.l.x-at.ankleL.x : at.r.x-at.ankleR.x;
              reach=Math.max(reach,Math.abs(offset)/scale.x);
            }
            if(Math.min(left.gap,right.gap,at.gap)>.015)
              drift.push((momentum(at.spin,right.spin!)-momentum(left.spin!,at.spin))/dt);
          }
          if(Math.min(left.gap,right.gap,at.gap)<.021) continue;
          errors.push(acceleration.distanceTo(new Vector3(0,-9.80665,0)));
        }
        const rms=Math.sqrt(errors.reduce((s,e)=>s+e*e,0)/errors.length);
        if(motion!=="jump") {
          // These are asset regressions for the uniform-density model.
          // The lateral pressure projection ignores the roll moment.
          const rms=(v:number[])=>Math.sqrt(v.reduce((s,e)=>s+e*e,0)/v.length);
          const yaw=Math.max(...sweep)-Math.min(...sweep);
          assert.ok(rms(drift)<.28,motion+" unforced angular drift "+rms(drift));
          assert.ok(rms(pressure)<.06,motion+" lateral pressure offset "+rms(pressure));
          assert.ok(yaw>.30 && yaw<.96,motion+" shoulder sweep "+yaw);
          assert.ok(clearance>.185,motion+" knee clearance "+clearance);
          assert.ok(reach<.08,motion+" stance knee offset "+reach);
        }
        assert.ok(errors.length>18 && rms<.2,motion+" center acceleration error "+rms);
        // Asset regression limits in m/s² across the full stride. A ballistic
        // flight can mask a one-frame velocity jump at either end of support.
        assert.ok(peakSupport<30,motion+" center acceleration "+peakSupport);
        assert.ok(peakHip<36,motion+" hip acceleration "+peakHip);
        assert.ok(peakKnee<(motion==="sprint" ? 205 : 150),motion+" knee acceleration "+peakKnee);
        center(91);
        const before=scene.position.clone();
        pose("chair",70);
        look.move(.697,"talk");
        assert.ok(center(91).distanceTo(points[91]!.p)<1e-7);
        assert.ok(scene.position.distanceTo(before)<1e-10,"Facial playback moved the airborne root");
        look.move(.5,"jump");
      }
    }
  }
});

it("blends recorded acceleration continuously without overshooting a support transition",()=>{
  const samples=[0,.7,1,1,0,.08];
  const at=(t:number)=>{
    const n=Math.floor(t);
    return gaitWeights(t-n).reduce((sum,w,i)=>sum+w*samples[n+i]!,0);
  };
  const h=1e-4;
  for(let i=1;i<64;i++) {
    const t=i/32,n=Math.floor(t),u=t-n;
    const value=at(t);
    const acceleration=(at(t-h)-2*value+at(t+h))/(h*h);
    const difference=(k:number)=>samples[k]!-2*samples[k+1]!+samples[k+2]!;
    const expected=(1-u)*difference(n)+u*difference(n+1);
    assert.ok(value>=0 && value<=1);
    assert.ok(Math.abs(acceleration-expected)<3e-5,"Acceleration mismatch at "+t);
  }
});

it("integrates offset interleaved coordinates and normalized weights across both sides of the grid",()=>{
  const a=new Bone(),b=new Bone(),skeleton=new Skeleton([a,b]);
  const shells=[-1,1].map(direction=>{
    const g=new BoxGeometry(.08,.16,.06);
    const pos=g.getAttribute("position");
    const data=new InterleavedBuffer(new Float32Array(pos.count*6).fill(1.5),6);
    const vertex=new InterleavedBufferAttribute(data,3,2);
    const weights=new Uint8Array(pos.count*4),joints=new Uint8Array(pos.count*4);
    for(let i=0;i<pos.count;i++) {
      vertex.setXYZ(i,pos.getX(i)+direction*.24,pos.getY(i)-.2,pos.getZ(i));
      weights.set([204,51,0,0],4*i);
      joints.set([0,1,0,0],4*i);
    }
    g.setAttribute("position",vertex);
    g.setAttribute("skinWeight",new Uint8BufferAttribute(weights,4,true));
    g.setAttribute("skinIndex",new Uint8BufferAttribute(joints,4));
    const mesh=new SkinnedMesh(g);
    mesh.bind(skeleton);
    return mesh;
  });
  const field=moments(shells,.004);
  assert.ok(Math.abs(field.volume-2*.08*.16*.06)<1e-8);
  b.position.z=.055;
  b.updateMatrixWorld(true);
  assert.ok(field.center(new Vector3()).distanceTo(new Vector3(0,-.2,.011))<1e-7);
});
