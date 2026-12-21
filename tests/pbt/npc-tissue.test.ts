import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Euler, MathUtils, Matrix4, PlaneGeometry, Quaternion, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { periodicTissue, tissueStep } from "../../apps/web/src/npc/fitness-dynamics.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { dynamics, textileTies, footingFor, inertia, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { settleTime } from "../../apps/web/src/npc/fitness-kinetic-transition.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { actorScale } from "../../apps/web/src/npc/fitness-physique.ts";
import { frameAt, gravityLoad, materialFrame, registerTissue, tissueSites } from "../../apps/web/src/npc/fitness-tissue.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { trackerTop } from "../../apps/web/src/npc/fitness-patterns.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

it("tracks material patches by area across unequal tessellations and repeated edits",()=>{
  const site=tissueSites[1]!,point=site.center;
  const layer=(n:number)=>new SkinnedMesh(new PlaneGeometry(.058,.058,n,n).translate(...point.toArray()));
  const a=layer(1),b=layer(61);
  const bind=registerTissue([a,b]);
  a.geometry.translate(.01,.02,.04);
  b.geometry.translate(.01,.02,.04);
  bind.fit();
  assert.ok(bind.mounts[1]!.distanceTo(point.clone().add(new Vector3(.01,.02,.04)))<1e-6);
  b.geometry.translate(0,0,-.08);
  bind.fit();
  // Each patch occupies the same area but the second has 3,844 vertices.
  // A vertex-counted center would move back by almost 80 mm here.
  assert.ok(Math.abs(bind.mounts[1]!.z-point.z)<.005);
  const first=bind.mounts.map(v=>v.clone());
  bind.fit();
  assert.deepEqual(bind.mounts,first);
  assert.deepEqual(bind.mounts[7],tissueSites[7]!.center);
});

it("translates and stretches the moving area with its material patch",()=>{
  const point=tissueSites[1]!.center;
  const mesh=new SkinnedMesh(new PlaneGeometry(.104,.096,12,12).translate(...point.toArray()));
  const bind=registerTissue([mesh]);
  const shift=new Vector3(.03,-.01,.04),factor=bind.spread[1]!;
  mesh.geometry.translate(...shift.toArray());
  bind.fit();
  assert.ok(factor.distanceTo(new Vector3(1,1,1))<1e-6);
  assert.ok(bind.mounts[1]!.distanceTo(point.clone().add(shift))<1e-6);

  const pos=mesh.geometry.getAttribute("position"),target=bind.mounts[1]!.clone();
  for(let i=0;i<pos.count;i++) {
    pos.setX(i,target.x+1.55*(pos.getX(i)-target.x));
    pos.setY(i,target.y+.59*(pos.getY(i)-target.y));
  }
  bind.fit();
  assert.ok(factor.x>1.15 && factor.x<1.35 && factor.y>.65 && factor.y<.9);
  assert.ok(Math.abs(factor.z-1)<1e-6 && bind.mounts[1]!.distanceTo(target)<1e-6);
  const {surface}=inertia();
  const metric=surface.tensors[1]!,neutral=metric.clone();
  surface.fit(bind.mounts,bind.spread);
  assert.ok(Math.abs(metric.x*factor.x**2-neutral.x)<1e-8);
  assert.ok(Math.abs(metric.y*factor.y**2-neutral.y)<1e-8);
  surface.fit();
  assert.deepEqual(metric,neutral);
});

it("transports vectors across quaternion sign changes and a complete revolution",()=>{
  const turn=new Vector3(0,1,0);
  const frames=Array.from({length:96},(_,i)=>{
    const a=2*Math.PI*(i/96+(i%3===0 ? 1 : 0));
    return new Quaternion().setFromAxisAngle(turn,a);
  });
  const at=(phase:number)=>new Vector3(0,0,1).applyQuaternion(frameAt(frames,phase,new Quaternion()));
  assert.ok(at(-1e-17).distanceTo(at(0))<1e-12);
  for(let i=-77;i<210;i++) {
    const t=i/157;
    const expected=new Vector3(0,0,1).applyAxisAngle(turn,2*Math.PI*t);
    assert.ok(at(t).distanceTo(expected)<1e-7);
  }
  const test=new Vector3(0,1,0);
  const hip=materialFrame(2,new Matrix4().makeRotationX(1.4),new Quaternion());
  const expected=test.clone().applyAxisAngle(new Vector3(1,0,0),1.4*(1-tissueSites[2]!.pelvis));
  assert.ok(test.applyQuaternion(hip).distanceTo(expected)<1e-12);
});

it("keeps the standing preload independent of panel tilt during a lift",()=>{
  for(const pitch of [0,.31,1.12,Math.PI/2]) {
    const bone=new Matrix4().makeRotationFromEuler(new Euler(pitch,-.43,.12,"YXZ"));
    const up=new Vector3(0,1,0),expected=up.clone().transformDirection(bone).sub(up);
    for(const i of [0,1,6]) {
      const q=materialFrame(i,bone,new Quaternion());
      const g=gravityLoad(i,q,new Vector3()).divideScalar(9.80665);
      assert.ok(g.distanceTo(expected)<1e-12);
      if(i!==1) assert.ok(up.clone().applyQuaternion(q).sub(up).distanceTo(g)>.5);
    }
  }
});

it("responds to acceleration between two static poses and keeps the velocity of an interrupted strike",()=>{
  const p={...profile(0,0),build:1,stature:1,adiposity:4,softness:3,waist:3,damping:1};
  const body=inertia(),regions=dynamics(p);
  body.apply(p);
  // Neither pose moves by itself. A smooth 8 cm rise between them
  // accelerates and brakes, then the tissue settles after the body.
  const path=(y:number)=>regions.map(()=>Array.from({length:96},()=>new Vector3(0,y,0)));
  const old=path(0),next=path(.08),length=.33;
  for(const strike of [false,true]) {
    const prior=(t:number)=>{
      body.move(old,t,strike ? [{phase:0,age:.04+t,velocity:new Vector3(0,.55,.04)}] : [],1);
      return body.offsets[1]!.clone();
    };
    const dt=.0001,before=prior(-dt),start=prior(0);
    const mix={timing:{length,pace:1,stopped:false},from:body.offsets.map(v=>v.clone()),
      duration:1,start:0,age:0,phase:0,amount:0,path:undefined};
    const at=(t:number)=>{
      mix.age=mix.phase=t;
      mix.amount=MathUtils.smootherstep(t,0,length);
      body.move(next,t,[],1,mix);
      return body.offsets[1]!.clone();
    };
    assert.ok(start.distanceTo(at(0))<1e-9);
    assert.ok(at(dt).add(before).addScaledVector(start,-2).length()<30*dt*dt);
    const down=at(.12);
    assert.ok(down.y<-.008 && at(.28).y>.01 && at(.44).y<-.004);
    assert.ok(at(length+settleTime-dt).length()<1e-8);
    assert.deepEqual(at(.12),down);
    body.move(next,.12,[{phase:NaN,age:.04,velocity:new Vector3(0,.6,0)}],1,mix);
    assert.deepEqual(body.offsets[1],down);
    for(let j=0;j<=80;j++) {
      at((length+settleTime)*j/80);
      for(const [i,x] of body.offsets.entries()) assert.ok(x.length()<=regions[i]!.limit);
    }
    body.move(next,.12,[],1);
    assert.ok(body.offsets.every(v=>v.length()===0));
  }
});

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;

it("carries a strike through arm rotation and bounds volume drift in the sprint, squat and raise",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,clips);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes("training")),parseHead(bytes("head")));
  const p={...profile(0,0),sex:0,top:2,bottom:2,volume:3,adiposity:4,softness:3,arms:0,stature:1};
  look.apply(p);
  const scale=new Vector3(...actorScale(p));
  const track=pathFor(scene,pose,"raise",0,0,look);
  const m=inertia();
  m.apply(p);
  const velocity=new Vector3(.26,.32,.41).divide(scale);
  m.move(track,0,[]);
  const rest=m.offsets.map(v=>v.clone());
  // The raise clip keeps an upright rib cage. Changing the compliance
  // axes of a fitted panel must not add any static gravitational sag.
  for(const i of [0,6]) assert.ok(rest[i]!.length()<1e-6);
  const delta=(phase:number)=>{
    m.move(track,0,[{age:.036,velocity,phase}]);
    return m.offsets.map((v,i)=>v.clone().sub(rest[i]!).multiply(scale));
  };
  const up=delta(0),down=delta(.5);
  assert.ok(up[7]!.distanceTo(down[7]!)>.001);
  assert.ok(up[1]!.distanceTo(down[1]!)<1e-6);
  m.move(track,.77,[]);
  assert.deepEqual(delta(-.5),down);
  assert.deepEqual(delta(1),up);

  // Evaluate a low-damping sprint at twice the solver sample rate, including
  // the seam. The old response flattened the waist against its travel limit
  // and changed direction abruptly at each footfall.
  const runner={...p,build:1,definition:2,ratio:1,waist:3,support:3,damping:1,thighs:3};
  look.apply(runner);
  m.apply(runner);
  const clip=clips.get("sprint")!;
  const sprint=pathFor(scene,pose,"sprint",0,clip.distance,look,clip.seconds);
  const unit=new Vector3(...actorScale(runner)),n=192,h=clip.seconds/n;
  const samples=Array.from({length:n},(_,i)=>{
    m.move(sprint,i/n,[],clip.seconds);
    return m.offsets[1]!.clone().multiply(unit);
  });
  const peak=Math.max(...samples.map((v,i)=>v.clone().multiplyScalar(-2)
    .add(samples[(i+1)%n]!).add(samples[(i+n-1)%n]!).length()/(h*h)));
  assert.ok(peak<60,"Peak relative acceleration in m/s²: "+peak);
  assert.ok(Math.max(...samples.map(x=>x.length()))>.018);

  // Integrate the displacement on the actual draw ranges, with the same
  // post-skin order used in the material. Fixed-pose comparisons isolate
  // the extra motion from volume changes due to skeletal animation.
  const checkVolume=(motion:string,path:Vector3[][],phase:number,duration:number,hit:boolean)=>{
    const rig=posesFor(path)!;
    pose(motion,sample(motion,phase),.86,0,footingFor(look,path));
    settlePose(scene,look,rig,phase);
    scene.updateMatrixWorld(true);
    const velocity=new Vector3(0,0,1.15).divide(unit);
    m.move(path,phase,hit ? [{phase,velocity,age:.043}] : [],duration);
    const a=new Vector3(),b=new Vector3(),c=new Vector3();
    for(const [i,center] of m.surface.centers.entries())
      assert.ok(m.surface.sample(center,a).distanceTo(m.offsets[i]!)<1e-7);
    const normal=new Vector3(),restNormal=new Vector3();
    let rest=0,moved=0;
    for(const name of ["Human","Skin surface","Arm surface"]) {
      const mesh=scene.getObjectByName(name) as SkinnedMesh;
      const g=mesh.geometry,p=g.getAttribute("position"),ix=g.index!;
      const points=Array.from({length:p.count},(_,i)=>{
        a.fromBufferAttribute(p,i);
        const at=mesh.applyBoneTransform(i,a.clone());
        return {before:at,after:m.surface.sample(a,new Vector3()).add(at)};
      });
      for(let t=0;t<Math.min(ix.count,g.drawRange.count);t+=3) {
        const volume=(key:"before"|"after")=>{
          a.copy(points[ix.getX(t)]![key]);
          b.copy(points[ix.getX(t+1)]![key]).sub(a);
          c.copy(points[ix.getX(t+2)]![key]).sub(a);
          return normal.crossVectors(b,c).dot(a)/6;
        };
        rest+=volume("before");
        restNormal.copy(normal);
        moved+=volume("after");
        assert.ok(normal.dot(restNormal)>=-1e-16);
      }
    }
    assert.ok(Math.abs(moved-rest)/Math.abs(rest)<.003);
  };
  checkVolume("sprint",sprint,.24,clip.seconds,false);
  // Foot strike on the folded rear knee and the axillary skin during
  // landing were particularly sensitive to motion of the adjacent tissue.
  checkVolume("sprint",sprint,.154,clip.seconds,false);
  const landing=clips.get("jump")!;
  checkVolume("jump",pathFor(scene,pose,"jump",0,landing.distance,look,landing.seconds),.632,landing.seconds,false);
  checkVolume("raise",pathFor(scene,pose,"raise",0,0,look),.5,3.2,true);
  checkVolume("squat",pathFor(scene,pose,"squat",0,0,look),.5,3.2,true);
});


it("balances elastic energy, work and dissipation through nonlinear deformations",()=>{
  const p={...profile(0,0),waist:3,volume:3,adiposity:4,softness:3,damping:1};
  const modes=dynamics(p),h=.005;
  for(const site of [0,1,2,4,7,9]) {
    const step=tissueStep(modes[site]!,h);
    const x=new Vector3(.019,-.023,.028),v=new Vector3(.47,.11,-.18);
    const energy=()=>.5*(v.lengthSq()+x.dot(x.clone().multiply(step.linear)))+
      .25*step.hardening*x.lengthSq()**2;
    const load=new Vector3(-2,1.5,.4);
    for(let i=0;i<300;i++) {
      if(i===20) load.setScalar(0);
      const before=energy(),r2=x.lengthSq(),mid=v.clone();
      step.advance(x,v,load);
      mid.lerp(v,.5);
      const radial=.5*step.viscosity*(r2+x.lengthSq());
      const heat=2*h*(radial*mid.lengthSq()+mid.dot(mid.clone().multiply(step.drag)));
      const work=h*mid.dot(load);
      assert.ok(heat>=0 && Math.abs(energy()+heat-before-work)<1e-10);
    }
    assert.ok(energy()<.0001);
  }
});

it("settles at the gravity equilibrium of the nonlinear model and stiffens across directions",()=>{
  const p={...profile(0,0),waist:3,volume:3,adiposity:4,softness:3,damping:1};
  const region=dynamics(p)[1]!,step=tissueStep(region,.005);
  const gravity=new Vector3(0,-9.80665,0);
  const sample=(f:Vector3)=>periodicTissue(Array.from({length:96},()=>f),region,1.6);
  const rest=sample(gravity),loaded=sample(new Vector3(9,-9.80665,0));
  for(const t of [-.33,0,.29,.72,1.85]) {
    const x=rest(t,new Vector3());
    const sum=x.clone().multiply(step.linear).addScaledVector(x,step.hardening*x.lengthSq());
    assert.ok(sum.distanceTo(gravity)<1e-6);
    const tilted=loaded(t,new Vector3());
    assert.ok(tilted.x>0 && x.y<tilted.y && tilted.y<0);
  }
  assert.throws(()=>sample(new Vector3(0,NaN,0)),RangeError);
});

it("applies the training panel support to both tracker vest cuts",()=>{
  for(const sex of [0,1]) for(const support of [0,1,2,3]) {
    const worn={...profile(0,0),sex,support,top:2,bottom:2,ease:1};
    const tracker={...worn,top:trackerTop};
    const modes=dynamics(worn),vest=dynamics(tracker);
    assert.deepEqual(vest,modes);
    assert.deepEqual(textileTies(tracker,vest),textileTies(worn,modes));
  }
});

it("transmits the fitted weft load through the seat and thighs independently of chest support",()=>{
  const p={...profile(0,0),top:2,bottom:2,fabric:0,ease:1,softness:3,support:0};
  const close=dynamics(p),loose=dynamics({...p,ease:3}),mesh=dynamics({...p,fabric:2});
  const free=dynamics({...p,bottom:6,ease:3});
  for(const i of [2,3,4,5]) {
    assert.ok(close[i]!.gain<loose[i]!.gain && loose[i]!.gain<mesh[i]!.gain && mesh[i]!.gain<free[i]!.gain);
    assert.ok(close[i]!.primary.omega>loose[i]!.primary.omega);
    assert.ok(close[i]!.primary.decay>loose[i]!.primary.decay);
    assert.deepEqual(close[i],dynamics({...p,support:3})[i]);
  }
  const cross=(wearer:typeof p)=>textileTies(wearer,dynamics(wearer)).find(t=>t.left===2)?.tie.linear.x??0;
  assert.ok(cross(p)>cross({...p,ease:3}) && cross({...p,ease:3})>cross({...p,fabric:2}));
  assert.equal(cross({...p,bottom:6,ease:3}),0);
});
