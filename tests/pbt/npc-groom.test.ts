import assert from "node:assert/strict";
import { it } from "node:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { daywear, footwear, parseCollection, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { kneeShift } from "../../apps/web/src/npc/fitness-layers.ts";
import { crate, toteBounds } from "../../apps/web/src/npc/fitness-crate.ts";
import { footingFor, pathFor, posesFor } from "../../apps/web/src/npc/fitness-inertia.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { Bone, Float32BufferAttribute, Group, Matrix4, Skeleton, SkinnedMesh, SphereGeometry, Vector3, type Mesh } from "three";
import { growthBoundary, shavedStyle, thinningStyle, scalpCenter, scalpGrid, scalpLine } from "../../apps/web/src/npc/fitness-follicles.ts";
import { comb, needsHairContact, type Lock } from "../../apps/web/src/npc/fitness-locks.ts";
import { undercoat } from "../../apps/web/src/npc/fitness-roots-field.ts";
import { strands } from "../../apps/web/src/npc/fitness-strands.ts";
import { hangingLinks } from "../../apps/web/src/npc/fitness-hair-links.ts";
import { moveGroom } from "../../apps/web/src/npc/fitness-hair-motion.ts";
import { shades } from "../../apps/web/src/npc/fitness-shades.ts";
import { frameEnvelope } from "../../apps/web/src/npc/fitness-hair-optics.ts";
import { fullGroom } from "../../apps/web/src/npc/fitness-hair-system.ts";
import { combContact, combEnvelope } from "../../apps/web/src/npc/fitness-hair-contact.ts";
import { headAngles, headGesture } from "../../apps/web/src/npc/fitness-gesture.ts";
import { profile, sample, traits } from "../../apps/web/src/npc/roster.ts";

const skull=()=>new SphereGeometry(1,96,64).scale(.079,.1,.104).translate(...scalpCenter.toArray());
const grid=scalpGrid(skull());
const track=(key=0,angle=0)=>({
  distance:0,indices:new Map([["Head",0]]),
  frames:Array.from({length:96},(_,i)=>{
    const a=headAngles(key,i/96);
    return [new Matrix4().makeTranslation(0,1.56,0)
      .multiply(new Matrix4().makeRotationY(a.yaw))
      .multiply(new Matrix4().makeRotationX(a.pitch+angle))
      .multiply(new Matrix4().makeTranslation(0,-1.56,0))];
  }),
});

it("roots the hair on edited scalp triangles at the pole, around the temples, and across the UV seam",()=>{
  for(let i=-90;i<=90;i++) {
    const angle=Math.PI*i/90;
    for(let j=0;j<=12;j++) {
      const v=scalpLine(angle,0)*j/12;
      const point=grid(angle,v);
      const shifted=point.clone().sub(scalpCenter);
      const radius=Math.hypot(shifted.x/.079,shifted.y/.1,shifted.z/.104);
      assert.ok(Math.abs(radius-1)<.0035);
      assert.ok(point.distanceTo(grid(angle+2*Math.PI,v))<1.e-7);
      assert.ok(Math.abs(point.distanceTo(grid(angle,v,.004))-.004)<1.e-7);
    }
  }
});

const steps=24;
function tail(x:number):Lock {
  return {kind:"tail",radius:.004,pin:0,grain:.64,dye:.86,frizz:.001,wave:2,
    rest:Array.from({length:steps+1},(_,i)=>new Vector3(x,1.71-.348*i/steps,-.15))};
}

it("keeps independent tails moving after a turn and recovers the same loop after an interruption",()=>{
  for(const quality of [0,1,2]) {
    const locks=[tail(-.065),tail(.065)];
    const motion=moveGroom({quality,steps,locks});
    const path=track(1);
    const tips=(phase:number)=>motion.sample(path,phase,2.7,0).map(v=>v.at(-1)!.clone());
    const left=tips(.251),settling=tips(.32);
    // The head is stationary for this interval. Hinges on opposite sides
    // of the turn keep different velocities as the hair catches up.
    assert.deepEqual(path.frames[25],path.frames[32]);
    const d=left.map((p,i)=>p.clone().sub(settling[i]!));
    assert.ok(d[0]!.length()>.045);
    assert.ok(d[0]!.distanceTo(d[1]!)>.018);
    motion.sample(path,.74,2.7,4.8);
    assert.deepEqual(tips(.251),left);
    assert.deepEqual(tips(0),tips(1));
    assert.ok(tips(-1.e-6)[0]!.distanceTo(tips(1.e-6)[0]!)<.0001);
  }
});

it("blends moving hair between clips, retains an interrupted swing, and releases the outgoing cycle",()=>{
  const walk=track(0),run=track(1),other=track(2);
  walk.distance=2.44;
  run.distance=4.6;
  for(const quality of [0,1,2]) {
    const lock=tail(.065),solver=moveGroom({quality,steps,locks:[lock]});
    const start=solver.sample(walk,.423,2.5,1)[0]!.at(-1)!.clone();
    const args={path:walk,duration:2.5,amount:0,start:.423,age:0,phase:.423,from:[]};
    const at=(amount:number)=>{
      args.amount=amount;
      const path=solver.sample(run,.217,.81,1,[],args)[0]!;
      assert.ok(path[0]!.equals(lock.rest[0]!));
      for(let j=1;j<=steps;j++) assert.ok(Math.abs(path[j]!.distanceTo(path[j-1]!)-.348/steps)<1.e-7);
      return path.at(-1)!.clone();
    };
    const first=at(0);
    assert.ok(first.distanceTo(start)<1.e-7);
    const held=at(.34);
    assert.ok(held.distanceTo(first)>.012);
    const next={...args,path:run,duration:.81,amount:0,phase:.217,start:.217,from:[]};
    const interrupted=solver.sample(other,.14,2.7,1,[],next)[0]!.at(-1)!;
    assert.ok(interrupted.distanceTo(held)<1.e-7);
    const direct=solver.sample(run,.217,.81,1)[0]!.at(-1)!.clone();
    assert.ok(direct.distanceTo(first)>.06);
    assert.ok(at(.34).distanceTo(held)<1.e-7);
    assert.ok(at(1).equals(direct));
    solver.sample(walk,.41,2.5,-4);
    assert.ok(at(0).distanceTo(start)<1.e-7);
    assert.ok(solver.sample(run,.217,.81,1)[0]!.at(-1)!.equals(direct));
  }
});

it("lets a hanging tail find vertical after a forward bend and releases a decaying impulse",()=>{
  const locks=[tail(.061)];
  const motion=moveGroom({quality:2,steps,locks});
  const bent=track(0,1.18),m=bent.frames[0]![0]!;
  const shape=motion.sample(bent,.5,2.7,0)[0]!;
  const tip=shape.at(-1)!.clone().applyMatrix4(m).sub(shape[0]!.clone().applyMatrix4(m));
  assert.ok(tip.y<-.329 && Math.abs(tip.z)<.036);
  const strike=(age:number)=>[{phase:.15,age,velocity:new Vector3(.91,.29,-.1)}];
  const free=motion.sample(undefined,.4,2.7,0)[0]!.at(-1)!.clone();
  const impact=(age:number)=>motion.sample(undefined,.4,2.7,0,strike(age))[0]!.at(-1)!.clone();
  assert.ok(impact(.083).distanceTo(free)>.025);
  assert.ok(impact(1.29).distanceTo(free)<.004);
  assert.deepEqual(impact(1.7),free);
});

it("turns a local curl with its supporting hair as gravity swings the ends",()=>{
  const path=track(0,1.37);
  const lock={...tail(.061),transport:1};
  const live=hangingLinks([lock],path,2.7,0,[],2)!;
  live.at(.14);
  const head=path.frames[0]![0]!;
  // At a midpoint between supports, displace one fibre 9 mm from
  // the centre of the guide. The radial direction should become
  // horizontal when the bent head lets the supporting hair hang.
  for(const j of [14,18,22]) {
    const centre=lock.rest[j]!;
    const strand=centre.clone().add(new Vector3(0,0,.009));
    const place=(p:Vector3)=>p.clone().add(live.deflection(live.map.get(0)!,j/steps,new Vector3(),p)).applyMatrix4(head);
    const delta=place(strand).sub(place(centre));
    assert.ok(Math.abs(delta.length()-.009)<1.e-7);
    assert.ok(Math.abs(delta.y)<.001 && delta.z>.0088);
  }
});

it("retains the rear waves after settling without locking every tip to one length",()=>{
  for(const sex of [0,1]) {
    const shape=comb(grid,{...profile(0,0),style:18,sex,length:0,density:0,face:3},2);
    const locks=shape.locks.filter(l=>l.kind==="fall" && l.radius>.0034 && l.rest.at(-1)!.z<.035);
    const live=moveGroom({...shape,locks});
    const settled=live.sample(undefined,.12,2.7,0);
    let wavy=0;
    const tips=[];
    for(const line of settled) {
      const first=Math.floor(shape.steps*.55);
      let arc=0;
      for(let k=first+1;k<=shape.steps;k++) arc+=line[k]!.distanceTo(line[k-1]!);
      if(arc>1.045*line[first]!.distanceTo(line.at(-1)!)) wavy++;
      tips.push(line.at(-1)!.y);
    }
    tips.sort((a,b)=>a-b);
    assert.ok(locks.length>200 && wavy>.65*locks.length);
    assert.ok(tips[Math.floor(tips.length*.9)]!-tips[Math.floor(tips.length*.1)]!>.11);
  }
});

it("slides a contacting segment along the garment without changing its length",()=>{
  const a=new Vector3(-.125,1.413,0),b=new Vector3(.125,1.413,0);
  const contact=combContact([{bone:"Head",a,b,radius:.071}]);
  const parent=new Vector3(.052,1.504,-.004);
  for(const z of [-.023,.009]) {
    const p=new Vector3(.053,1.469,z);
    const d=p.distanceTo(parent);
    assert.ok(contact.project(p,parent,d,.005)>0);
    assert.ok(Math.abs(p.distanceTo(parent)-d)<1.e-7);
    assert.ok(Math.hypot(p.y-1.413,p.z)>=.076-1.e-6);
  }
});

it("moves every cut on both rigs while keeping the roots and individual segment lengths",()=>{
  const path=track(1);
  for(const sex of [0,1]) for(let style=0;style<traits.style.length;style++) {
    const p={...profile(0,0),style,sex,density:sex*3,length:sex*2};
    const shape=comb(grid,p,0);
    const free=shape.locks.some(lock=>["tail","plait","fall","fringe"].includes(lock.kind));
    assert.equal(needsHairContact(p),free);
    const mover=moveGroom(shape);
    const out=mover.sample(path,.174,2.7,-3);
    let responding=0;
    for(let k=0;k<shape.locks.length;k++) {
      const {rest,kind,pin}=shape.locks[k]!,driven=out[k]!;
      assert.ok(rest[0]!.distanceToSquared(driven[0]!)<1.e-13);
      for(let j=1;j<=pin;j++) assert.ok(rest[j]!.distanceToSquared(driven[j]!)<1.e-13);
      const shift=driven.at(-1)!.distanceTo(rest.at(-1)!);
      assert.ok(Number.isFinite(shift));
      // Judge a 4 mm buzz cut and a 60 cm loose strand by free length.
      const free=rest[pin]!.distanceTo(rest.at(-1)!);
      if(shift>Math.max(.000002,free*.0016)) responding++;
      if(kind==="plait") continue;
      let error=0;
      for(let j=1;j<rest.length;j++) {
        const d=driven[j]!.distanceTo(driven[j-1]!);
        error=Math.max(error,Math.abs(d-rest[j]!.distanceTo(rest[j-1]!)));
      }
      assert.ok(error<1.e-7);
    }
    if(style===shavedStyle) assert.equal(responding,0);
    else assert.ok(responding>shape.locks.length*.28,"No response on style "+style+" sex "+sex);
  }
});

it("renders dense followers between independent guides with a smaller crowd and shadow budget",()=>{
  const p={...profile(0,0),style:14,sex:0};
  const large=comb(grid,p,2),small=comb(grid,p,0);
  const close=strands(large,2),crowd=strands(small,0);
  const g=close.mesh.geometry;
  const total=g.instanceCount;
  assert.ok(large.locks.length>=500 && total>9500);
  assert.ok(crowd.mesh.geometry.instanceCount<total*.16);
  const seeds=g.getAttribute("hairSeed"),pair=g.getAttribute("hairNeighbour");
  let linked=0,single=0,longest=0,shortest=1;
  for(let i=0;i<total;i++) {
    if(pair.getX(i)!==seeds.getX(i) && pair.getY(i)>.02) linked++;
    assert.ok(pair.getX(i)<large.locks.length && seeds.getX(i)<large.locks.length);
    if(seeds.getW(i)>.00002 && seeds.getW(i)<.00011) single++;
    longest=Math.max(longest,pair.getZ(i));
    shortest=Math.min(shortest,pair.getZ(i));
  }
  assert.ok(linked>5000 && single>total*.59);
  assert.ok(longest>.187 && shortest<.001);
  assert.ok(close.field.image.width<=2048 && close.field.image.height<=2048);
  const field=close.field.image.data;
  close.update(large.locks.map(l=>l.rest));
  assert.ok(field instanceof Float32Array && field.every(Number.isFinite));
  const first=field.slice();
  const moving=moveGroom(large);
  close.update(moving.sample(track(1),.16,2.7,1.5));
  assert.equal(close.field.image.data,field);
  assert.notDeepEqual(field,first);
  close.update(large.locks.map(l=>l.rest));
  assert.deepEqual(field,first);
  close.dispose();
  crowd.dispose();
});

it("keeps the same geometry and bone attachment on a dye change and releases buffers when changing cut",()=>{
  const model=new Group(),head=new Bone(),skin=new SkinnedMesh(skull());
  head.name="Head";
  model.add(skin,head);
  skin.bind(new Skeleton([head]));
  const groom=fullGroom(model,skin);
  const apply=(style:number,dye:number,surface=0)=>{
    groom.apply(style-6,{...profile(0,0),style,surface},dye);
    groom.conform([skin],.005);
    groom.move(undefined,.18,2.7,0,[],0);
    return model.getObjectByName("Hair fibres") as Mesh;
  };
  const a=apply(7,0x883f29);
  assert.equal(a.parent!.parent,head);
  let released=0;
  a.geometry.addEventListener("dispose",()=>released++);
  const b=apply(7,0xeeaa77);
  assert.equal(a,b);
  assert.equal(released,0);
  const c=apply(8,0x883f29);
  assert.notEqual(c,b);
  assert.equal(released,1);
  assert.equal(a.parent,null);
  assert.equal(apply(8,0,1).parent!.visible,false);
  assert.equal(apply(8,0x883f29).parent!.visible,true);
});

it("rejects invalid drivers without corrupting the last valid result",()=>{
  const motion=moveGroom({quality:1,steps,locks:[tail(.061)]});
  const rig=track(2);
  const pose=()=>motion.sample(rig,.66,2.7,0)[0]!.at(-1)!.clone();
  const before=pose();
  assert.throws(()=>motion.sample(rig,.66,0,1.5),RangeError);
  assert.throws(()=>motion.sample(rig,NaN,2.7,1.5),RangeError);
  assert.throws(()=>motion.sample(rig,.66,2.7,Infinity),RangeError);
  assert.throws(()=>motion.sample({...rig,distance:NaN},.66,2.7,1.5),RangeError);
  const bad=track();
  bad.frames[4]![0]!.elements[9]=NaN;
  assert.throws(()=>motion.sample(bad,.66,2.7,1.5),RangeError);
  assert.deepEqual(pose(),before);
});

it("attenuates movement at the scalp for impulses on distant body regions",()=>{
  const motion=moveGroom({quality:1,steps,locks:[tail(-.039)]});
  const free=motion.sample(undefined,0,2.7,0)[0]!.at(-1)!.clone();
  const travel=(target:number)=>{
    const hit={target,velocity:new Vector3(.96,.18,0),age:.082,phase:0};
    return motion.sample(undefined,0,2.7,0,[hit])[0]!.at(-1)!.distanceTo(free);
  };
  const global=travel(0),torso=travel(1),hips=travel(3),calves=travel(6);
  assert.ok(global>.02 && global>torso && torso>hips && hips>calves);
  assert.ok(calves<global*.003);
  assert.equal(travel(0),global);
});


it("keeps the low plait over the back of the crown without exposing a bald strip",()=>{
  const p={...profile(0,0),sex:0,style:13};
  for(const q of [0,2]) {
    const g=comb(grid,p,q);
    const sweep=g.locks.filter(l=>l.kind==="sweep");
    for(const a of [2.45,2.8,3.13,3.45,3.79]) for(const b of [.42,.79,1.11,1.394]) {
      const point=grid(a,b,.003);
      let nearest=1;
      for(const l of sweep) for(const v of l.rest) nearest=Math.min(nearest,v.distanceTo(point));
      assert.ok(nearest<(q===0 ? .022 : .011),"Missing growth at "+[a,b,q,nearest].join(", "));
    }
  }
});

it("keeps long hair on the same side of a running shoulder and avoids folds during the captured jump",async t=>{
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const unpack=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const meshes=scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
  const skin=meshes.find(m=>!Array.isArray(m.material) && m.material.name.endsWith(".body"))!;
  const captures=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const prop=new Group(),pose=makePose(scene,captures,prop);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(unpack("training")),
    parseHead(unpack("head")),{
      footwear:parseCollection(unpack("footwear"),footwear),
      tailoring:parseCollection(unpack("tailoring"),tailoring),
      daywear:parseCollection(unpack("daywear"),daywear),
    });
  const gestures=headGesture(scene);
  const gesture=gestures[1]!;
  const p={...profile(0,0),sex:0,face:0,style:12,definition:1,stature:1,build:1,frame:1,length:0};
  look.apply(p);
  const clip=captures.get("run")!;
  const path=pathFor(scene,pose,"run",kneeShift(p.ratio,"run"),clip.distance,look,clip.seconds);
  const rig=posesFor(path)!;
  const shape=comb(scalpGrid(skin.geometry),p,1);
  // The strands straddling the neck previously flipped over the back
  // of the arm in one frame. Include both sides of that contact patch.
  const locks=shape.locks.filter(l=>l.kind==="fall").slice(0,77);
  const motion=moveGroom({...shape,locks});
  const hull=combEnvelope([skin,look.body],.005);
  motion.fit(hull);
  const n=rig.frames.length;
  const prev=motion.sample(rig,-1/n,clip.seconds,0).map(l=>l.at(-1)!.clone());
  let peak=0,minimum=1,touch=0;
  const nearby=new Set<number>(),regions=new Set<string>();
  const active=hull.filter(c=>/Shoulder|Arm|Neck/.test(c.bone));
  const v=new Vector3(),ab=new Vector3(),u=new Vector3(),m=new Matrix4();
  for(let i=0;i<n;i++) {
    const frame=rig.frames[i]!,head=frame[rig.indices.get("Head")!]!;
    const paths=motion.sample(rig,i/n,clip.seconds,0);
    for(let k=0;k<locks.length;k++) {
      const tip=paths[k]!.at(-1)!;
      peak=Math.max(peak,tip.distanceTo(prev[k]!)*n/clip.seconds);
      prev[k]!.copy(tip);
    }
    for(const body of active) {
      m.copy(frame[rig.indices.get(body.bone)!]!).invert().multiply(head);
      ab.subVectors(body.b,body.a);
      for(let k=0;k<locks.length;k++) for(let j=locks[k]!.pin+1;j<=shape.steps;j++) {
        v.copy(paths[k]![j]!).applyMatrix4(m).sub(body.a);
        const f=Math.min(1,Math.max(0,v.dot(ab)/ab.lengthSq()));
        const gap=u.copy(v).addScaledVector(ab,-f).length()-body.radius;
        if(gap<.014) {
          touch++;
          nearby.add(i);
          regions.add(body.bone);
        }
        minimum=Math.min(minimum,gap);
      }
    }
  }
  // A single lock parked above one shoulder can exceed the raw
  // point count. Both shoulders and the neck should come into range
  // as these same 77 guides swing through the stride.
  assert.ok(touch>100);
  assert.ok(nearby.size>=n/2,"Hair brushed the torso in "+nearby.size+" of "+n+" frames");
  for(const bone of ["RightShoulder","LeftShoulder","Neck"]) assert.ok(regions.has(bone),bone);
  assert.ok(minimum>-.0001,"Guide passed through a shoulder by "+(-minimum)+" m");
  assert.ok(peak>.28 && peak<10,"Peak scalp-relative speed of "+peak+" m/s");

  // Check the actual landing at portrait detail. A position-only
  // projection used to reverse several strands below the jaw.
  const jump=captures.get("jump")!;
  const jumps=pathFor(scene,pose,"jump",kneeShift(p.ratio,"jump"),jump.distance,look,jump.seconds);
  const landing=posesFor(jumps)!;
  const hd=comb(scalpGrid(skin.geometry),p,2);
  const cohort=hd.locks.filter((l,k)=>l.kind==="fall" && ((k<128 && k%5===0) ||
    k===52 || k===102 || k===109 || k===112 || k===206 || l.radius<.00155));
  const falling=moveGroom({...hd,locks:cohort});
  falling.fit(hull);
  const points=falling.sample(landing,-1/n,jump.seconds,0).map(path=>path.at(-1)!.clone());
  let alignment=1,fastest=0;
  for(let i=0;i<n;i++) {
    const paths=falling.sample(landing,i/n,jump.seconds,0);
    for(let k=0;k<cohort.length;k++) {
      const line=paths[k]!,tip=line.at(-1)!;
      fastest=Math.max(fastest,tip.distanceTo(points[k]!)*n/jump.seconds);
      points[k]!.copy(tip);
      for(let j=cohort[k]!.pin+1;j<=hd.steps;j++) {
        v.subVectors(line[j]!,line[j-1]!).normalize();
        u.subVectors(line[j-1]!,line[j-2]!).normalize();
        alignment=Math.min(alignment,v.dot(u));
      }
    }
  }
  assert.ok(alignment>.12,"Hair folded back on itself during the jump");
  assert.ok(fastest>1 && fastest<10,"Jump tip speed of "+fastest+" m/s");

  // The rear layer brushes the swinging wrist on the fast part of
  // the run. Avoid a sudden jump from one side of the wrist to the other.
  const trailing=hd.locks.slice(190,222);
  const rear=moveGroom({...hd,locks:trailing});
  rear.fit(hull);
  const before=rear.sample(rig,-1/n,clip.seconds,0).map(path=>path.at(-1)!.clone());
  let wrist=0;
  for(let i=0;i<n;i++) {
    const paths=rear.sample(rig,i/n,clip.seconds,0);
    for(let k=0;k<trailing.length;k++) {
      const tip=paths[k]!.at(-1)!;
      wrist=Math.max(wrist,tip.distanceTo(before[k]!)*n/clip.seconds);
      before[k]!.copy(tip);
    }
  }
  assert.ok(wrist>.5 && wrist<7,"Wrist contact tip speed of "+wrist+" m/s");

  await t.test("keeps loose tips continuous across a quick turn, crosswind, and arm swing",()=>{
    const q={...p,face:3,density:0,ratio:1,top:7,bottom:6};
    look.apply(q);
    const turn=pathFor(scene,pose,"run",kneeShift(q.ratio,"run"),clip.distance,look,clip.seconds,gesture);
    const track=posesFor(turn)!;
    const upper=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const cutPosition=upper.geometry.getAttribute("cutPosition");
    assert.ok(cutPosition.count>1000);
    const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
    const coat=combEnvelope([skin,look.body,suit],.005,cutPosition);
    const scalp=scalpGrid(skin.geometry);
    for(const style of [11,12,16]) {
      const cut=comb(scalp,{...q,style},2);
      const locks=cut.locks.filter((lock,k)=>lock.kind==="fall" && (k%7===0 || k<8 || k===87 || k===89 || k===105));
      const live=moveGroom({...cut,locks});
      live.fit(coat);
      const tips=(phase:number)=>live.sample(track,phase,clip.seconds,4.8).map(l=>l.at(-1)!);
      const last=tips(-1/n).map(v=>v.clone());
      let speed=0;
      for(let frame=0;frame<n;frame++) {
        const row=tips(frame/n);
        for(let k=0;k<locks.length;k++) {
          speed=Math.max(speed,last[k]!.distanceTo(row[k]!)*n/clip.seconds);
          last[k]!.copy(row[k]!);
        }
      }
      assert.ok(speed>.5 && speed<10,"Cut "+style+" reached "+speed+" m/s in a quick turn");
      assert.deepEqual(tips(-1/n),last);
    }
  });

  await t.test("keeps the outer crossings of a braid off the nape through a running turn",()=>{
    const q={...p,style:13,face:3,top:19,bottom:0,ratio:1,density:0};
    look.apply(q);
    const pocket=scene.getObjectByName("Performance pocket") as SkinnedMesh;
    const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
    const hull=combEnvelope([skin,look.body,suit],.005,undefined,pocket.geometry.getAttribute("position"));
    const neck=hull.find(c=>c.bone==="Neck")!;
    ab.subVectors(neck.b,neck.a);
    const cut=comb(scalpGrid(skin.geometry),q,1);
    const plaits=cut.locks.filter(l=>l.kind==="plait");
    const live=moveGroom({...cut,locks:plaits});
    live.fit(hull);
    const rig=posesFor(pathFor(scene,pose,"run",0,clip.distance,look,clip.seconds,gesture))!;
    let clearance=1;
    for(let i=0;i<n;i++) {
      const frame=rig.frames[i]!;
      m.copy(frame[rig.indices.get("Neck")!]!).invert().multiply(frame[rig.indices.get("Head")!]!);
      const paths=live.sample(rig,i/n,clip.seconds,4.8);
      for(const path of paths) for(let j=plaits[0]!.pin+1;j<path.length;j++) {
        v.copy(path[j]!).applyMatrix4(m).sub(neck.a);
        const t=Math.min(1,Math.max(0,v.dot(ab)/ab.lengthSq()));
        clearance=Math.min(clearance,v.addScaledVector(ab,-t).length()-neck.radius);
      }
    }
    assert.ok(clearance>.001 && clearance<.014,"Braid clearance "+clearance+" m");
  });

  await t.test("guides long layers around either raised arm without a reversal at the jaw",()=>{
    const take=captures.get("hoist")!;
    for(const sex of [0,1]) {
      const q={...p,face:3,top:19,bottom:0,ratio:1,density:0,sex};
      look.apply(q);
      const pocket=scene.getObjectByName("Performance pocket") as SkinnedMesh;
      const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
      const hull=combEnvelope([skin,look.body,suit],.005,undefined,pocket.geometry.getAttribute("position"));
      const cut=comb(scalpGrid(skin.geometry),q,1);
      const locks=cut.locks.filter((lock,k)=>lock.kind==="fall" && (k<65 && k%6===1 || k===26 || k===30 || k===48));
      const live=moveGroom({...cut,locks});
      live.fit(hull);
      const rig=posesFor(pathFor(scene,pose,"hoist",0,take.distance,look,take.seconds,gesture))!;
      const prior=live.sample(rig,-1/n,take.seconds,3).map(line=>line.at(-1)!.clone());
      let peak=0,bend=1;
      for(let i=0;i<n;i++) {
        const paths=live.sample(rig,i/n,take.seconds,3);
        for(let k=0;k<locks.length;k++) {
          const line=paths[k]!,tip=line.at(-1)!;
          peak=Math.max(peak,tip.distanceTo(prior[k]!)*n/take.seconds);
          prior[k]!.copy(tip);
          for(let j=locks[k]!.pin+1;j<line.length;j++) {
            v.subVectors(line[j]!,line[j-1]!).normalize();
            u.subVectors(line[j-1]!,line[j-2]!).normalize();
            bend=Math.min(bend,v.dot(u));
          }
        }
      }
      assert.ok(peak>.4 && peak<6,"Raised arm tip speed "+peak+" m/s");
      assert.ok(bend>.1,"Raised arm forced a bend of "+Math.acos(bend)+" radians");
    }
  });

  await t.test("settles at rest and brushes the floor on a turn in the hands-and-knees poses",()=>{
    const q={...p,face:3,top:19,bottom:0,ratio:1,density:0};
    look.apply(q);
    const pocket=scene.getObjectByName("Performance pocket") as SkinnedMesh;
    const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
    const hull=combEnvelope([skin,look.body,suit],.005,undefined,pocket.geometry.getAttribute("position"));
    const cut=comb(scalpGrid(skin.geometry),q,1);
    const chosen=cut.locks.filter((lock,i)=>lock.kind==="fall" && (i%9===0 || i===32 || i===39 || i===53 || i===118));
    const live=moveGroom({...cut,locks:chosen});
    live.fit(hull);
    const held=posesFor(pathFor(scene,pose,"table",0,0,look))!;
    const neutral=live.sample(held,0,3.2,0).map(path=>path.map(point=>point.clone()));
    const stopped=live.sample(held,.37,3.2,0);
    for(let k=0;k<chosen.length;k++) {
      assert.ok(stopped[k]!.at(-1)!.distanceTo(neutral[k]!.at(-1)!)<1.e-8);
    }
    const skull=held.frames[0]![held.indices.get("Head")!]!;
    let vertical=0,length=0,fallen=0;
    for(let k=0;k<chosen.length;k++) {
      const line=neutral[k]!,lock=chosen[k]!;
      const root=lock.rest[lock.pin]!,end=lock.rest.at(-1)!;
      // The outer layer sits behind the shoulders when standing.
      // In the held posture its tips should hang beside the cheek.
      if(end.z<.041 && end.y<1.32 && root.z>.042 && Math.abs(root.x)>.056 &&
        v.copy(line.at(-1)!).applyMatrix4(skull).y<.211) fallen++;
      if(end.z<.103) continue;
      for(let j=lock.pin+1;j<line.length;j++) {
        v.copy(line[j-1]!).applyMatrix4(skull);
        u.copy(line[j]!).applyMatrix4(skull);
        if(u.y<.086 || v.y>.355) continue;
        vertical+=v.y-u.y;
        length+=v.distanceTo(u);
      }
    }
    assert.ok(length>.65 && vertical/length>.89,"Front section fall ratio "+vertical/length);
    assert.ok(fallen>=3,"Side sections stayed on the back");
    // A crosswind on the bowed head used to throw a lock from the
    // outside to the inside of the planted wrist and back in two frames.
    const bow=posesFor(pathFor(scene,pose,"table",0,0,look,0,gestures[2]!))!;
    const last=live.sample(bow,-1/n,3.2,3).map(path=>path.at(-1)!.clone());
    let speed=0;
    for(let i=0;i<n;i++) {
      const paths=live.sample(bow,i/n,3.2,3);
      for(let k=0;k<paths.length;k++) {
        const tip=paths[k]!.at(-1)!;
        speed=Math.max(speed,tip.distanceTo(last[k]!)*n/3.2);
        last[k]!.copy(tip);
      }
    }
    assert.ok(speed<2.8,"Table wrist crossing at "+speed+" m/s");
    const arch=posesFor(pathFor(scene,pose,"cat",0,0,look,0,gesture))!;
    let low=1,high=0;
    for(let i=0;i<n;i++) {
      const h=arch.frames[i]![arch.indices.get("Head")!]!;
      const lines=live.sample(arch,i/n,3.2,0);
      for(let k=0;k<lines.length;k++) {
        const lock=chosen[k]!,line=lines[k]!;
        for(let j=lock.pin+1;j<line.length;j++) {
          const height=v.copy(line[j]!).applyMatrix4(h).y;
          low=Math.min(low,height);
          high=Math.max(high,height);
          const rest=lock.rest[j]!.distanceTo(lock.rest[j-1]!);
          assert.ok(Math.abs(line[j]!.distanceTo(line[j-1]!)-rest)<1.e-7);
        }
      }
    }
    assert.ok(low>.002 && low<.014 && high>.45,"Lowest guided hair "+low+" m");
    assert.deepEqual(live.sample(held,0,3.2,0),neutral);
  });

  function excursions(locks:Lock[],period:number,sample:(phase:number)=>Vector3[][]) {
    const previous=sample(-1/n).map(l=>l.at(-1)!.clone());
    let speed=0,bend=1;
    for(let i=0;i<n;i++) {
      const paths=sample(i/n);
      for(let k=0;k<paths.length;k++) {
        const line=paths[k]!,tip=line.at(-1)!;
        speed=Math.max(speed,tip.distanceTo(previous[k]!)*n/period);
        previous[k]!.copy(tip);
        for(let j=locks[k]!.pin+1;j<line.length;j++) {
          v.subVectors(line[j]!,line[j-1]!).normalize();
          u.subVectors(line[j-1]!,line[j-2]!).normalize();
          bend=Math.min(bend,v.dot(u));
        }
      }
    }
    return {speed,bend};
  }

  await t.test("keeps a windblown layer on the inside of a rising field jacket cuff",()=>{
    const q={...p,sex:1,age:1,build:2,frame:2,definition:2,style:12,top:9,bottom:6,footwear:2,glasses:4};
    look.apply(q);
    const upper=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
    const hull=combEnvelope([skin,look.body,suit],.005,upper.geometry.getAttribute("cutPosition"));
    const positions=(name:string)=>(scene.getObjectByName(name) as Mesh).geometry.getAttribute("position");
    hull.push(...frameEnvelope(positions("Lenses"),positions("Eyeglass frame")));
    const cut=comb(scalpGrid(skin.geometry),q,1);
    const locks=cut.locks.filter(l=>l.kind==="fall" && l.rest.at(-1)!.z>.04);
    const live=moveGroom({...cut,locks});
    live.fit(hull);
    const track=posesFor(pathFor(scene,pose,"curl",0,0,look,0))!;
    const cuff=hull.find(c=>c.bone==="LeftForeArm" && c.b.x>.45)!;
    ab.subVectors(cuff.b,cuff.a);
    const lines=(phase:number)=>live.sample(track,phase,3.2,4.8);
    const previous=lines(-.5/n).map(row=>row.at(-1)!.clone());
    let speed=0,gap=1;
    for(let i=0;i<2*n;i++) {
      const phase=i/(2*n),paths=lines(phase);
      const frame=track.frames[Math.floor(i/2)]!;
      const near=i%2===0 && phase>=.375 && phase<=.625;
      if(near) m.copy(frame[track.indices.get(cuff.bone)!]!).invert().multiply(frame[track.indices.get("Head")!]!);
      for(const [k,line] of paths.entries()) {
        const tip=line.at(-1)!;
        speed=Math.max(speed,tip.distanceTo(previous[k]!)*2*n/3.2);
        previous[k]!.copy(tip);
        if(!near) continue;
        // The cloth extends beyond the proxy. Check the middle of
        // each segment too, where the ends can straddle a raised seam.
        for(let j=locks[k]!.pin+2;j<line.length;j++) for(const f of [.5,1]) {
          v.lerpVectors(line[j-1]!,line[j]!,f).applyMatrix4(m).sub(cuff.a);
          const along=v.dot(ab)/ab.lengthSq();
          if(along>.25 && along<1) gap=Math.min(gap,v.addScaledVector(ab,-along).length()-cuff.radius);
        }
      }
    }
    assert.ok(gap>.008 && gap<.041,"Cuff clearance "+gap+" m");
    assert.ok(speed>.3 && speed<4,"Curl tip speed "+speed+" m/s");
  });


  await t.test("keeps fine sections sliding along the glasses in a running turn",()=>{
    const q={...p,style:18,glasses:4,face:3,density:0,ratio:1,top:7,bottom:6};
    look.apply(q);
    const positions=(name:string)=>(scene.getObjectByName(name) as Mesh).geometry.getAttribute("position");
    const glasses=frameEnvelope(positions("Lenses"),positions("Eyeglass frame"));
    const upper=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
    const coat=combEnvelope([skin,look.body,suit],.005,upper.geometry.getAttribute("cutPosition"));
    const cut=comb(scalpGrid(skin.geometry),q,2);
    const locks=cut.locks.filter(l=>l.kind==="fall").filter((l,k)=>k<2 || l.fine);
    const live=moveGroom({...cut,locks});
    live.fit([...coat,...glasses]);
    const rig=posesFor(pathFor(scene,pose,"run",0,clip.distance,look,clip.seconds,gesture))!;
    const {speed,bend}=excursions(locks,clip.seconds,phase=>live.sample(rig,phase,clip.seconds,3));
    assert.ok(locks.length>20 && speed>.5 && speed<5.5 && bend>.36,"Temple contact speed "+speed+" m/s, cosine "+bend);
  });

  await t.test("separates the front sections when the tote closes against a jacket",()=>{
    const q={...p,style:12,sex:1,face:3,density:0,ratio:1,top:7,bottom:6};
    look.apply(q);
    const coat=scene.getObjectByName("Upper garment") as SkinnedMesh;
    const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
    const hull=combEnvelope([skin,look.body,suit],.005,coat.geometry.getAttribute("cutPosition"));
    const cut=comb(scalpGrid(skin.geometry),q,1);
    const locks=cut.locks.filter(l=>l.kind==="fall");
    const live=moveGroom({...cut,locks});
    live.fit(hull);
    const clip=captures.get("pickup")!;
    const path=pathFor(scene,pose,"pickup",0,clip.distance,look,clip.seconds,gestures[2]!);
    const rig=posesFor(path)!;
    const tips=locks.map(()=>new Vector3());
    let speed=0,gap=1;
    for(let i=5;i<=13;i++) {
      const phase=i/n;
      pose("pickup",sample("pickup",phase),.86,0,footingFor(look,path));
      assert.ok(prop.visible);
      const center=u.addVectors(scene.position,prop.position).negate();
      const frame=rig.frames[i]!;
      const box=m.makeTranslation(center).multiply(frame[rig.indices.get("Head")!]!);
      const lines=live.sample(rig,phase,clip.seconds,0,[],undefined,undefined,box);
      for(const [k,line] of lines.entries()) {
        const tip=line.at(-1)!;
        if(i>5) speed=Math.max(speed,tip.distanceTo(tips[k]!)*n/clip.seconds);
        tips[k]!.copy(tip);
        for(let j=locks[k]!.pin+1;j<line.length;j++) {
          v.lerpVectors(line[j-1]!,line[j]!,.5).applyMatrix4(box);
          gap=Math.min(gap,Math.max(v.y-toteBounds.top,toteBounds.rear-v.z,
            v.x-toteBounds.right,toteBounds.left-v.x,toteBounds.bottom-v.y,v.z-toteBounds.front));
        }
      }
    }
    assert.ok(gap>.001 && gap<.024,"Tote clearance "+gap+" m");
    assert.ok(speed<4.5,"Tip crossed the lid at "+speed+" m/s");
  });

  await t.test("keeps falling waves sliding past a planted hand without changing sides in a frame",()=>{
    for(const quality of [0,1]) {
      const q={...p,style:18,sex:1,face:3,density:0,ratio:1,build:quality ? 1 : 2,frame:quality ? 1 : 2,
        top:quality ? 7 : 9,bottom:6};
      look.apply(q);
      const upper=scene.getObjectByName("Upper garment") as SkinnedMesh;
      const coat=upper.visible ? upper.geometry.getAttribute("cutPosition") : undefined;
      const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
      const hull=combEnvelope([skin,look.body,suit],.005,coat);
      const cut=comb(scalpGrid(skin.geometry),q,quality);
      const locks=cut.locks.filter(l=>l.kind==="fall" && l.rest[l.pin]!.z>.04 && l.rest.at(-1)!.y<1.32);
      assert.ok(locks.length>=14);
      const live=moveGroom({...cut,locks});
      live.fit(hull);
      const arch=posesFor(pathFor(scene,pose,"cat",0,0,look,0,gestures[2]!))!;
      const {speed,bend}=excursions(locks,3.2,t=>live.sample(arch,t,3.2,0));
      assert.ok(speed>.3 && speed<5,"Wrist crossing at "+speed+" m/s");
      assert.ok(bend>.08,"Lock folded through "+Math.acos(bend)+" radians");
    }
  });

  await t.test("lets gravity settle the rear layers against the back as the head bows",()=>{
    const q={...p,style:18,sex:0,face:3,top:19,bottom:2,ratio:1,density:0};
    look.apply(q);
    const pocket=scene.getObjectByName("Performance pocket") as SkinnedMesh;
    const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
    const hull=combEnvelope([skin,look.body,suit],.005,undefined,pocket.geometry.getAttribute("position"),true);
    const cut=comb(scalpGrid(skin.geometry),q,1);
    const locks=cut.locks.filter(l=>{
      const tip=l.rest.at(-1)!;
      return l.kind==="fall" && Math.abs(tip.x)<.1 && tip.y<1.31 && tip.z<.02;
    });
    const live=moveGroom({...cut,locks});
    live.fit(hull);
    const arch=posesFor(pathFor(scene,pose,"cat",0,0,look,0,gestures[2]!))!;
    const i=Math.round(n*.46),frame=arch.frames[i]!;
    const head=frame[arch.indices.get("Head")!]!;
    const chest=frame[arch.indices.get("Spine2")!]!.clone().invert();
    const support=hull.filter(s=>s.bone.startsWith("Spine") || s.bone==="Hips").map(s=>{
      m.multiplyMatrices(chest,frame[arch.indices.get(s.bone)!]!);
      const a=s.a.clone().applyMatrix4(m);
      return {a,d:s.b.clone().applyMatrix4(m).sub(a),r:s.radius};
    });
    const gaps=[];
    m.multiplyMatrices(chest,head);
    for(const line of live.sample(arch,i/n,3.2,0)) for(const point of line) {
      v.copy(point).applyMatrix4(m);
      if(Math.abs(v.x)>.118 || v.z>-.021 || v.y<1.15 || v.y>1.36) continue;
      let gap=1;
      for(const {a,d,r} of support) {
        const t=Math.max(0,Math.min(1,u.subVectors(v,a).dot(d)/Math.max(1.e-9,d.lengthSq())));
        gap=Math.min(gap,u.addScaledVector(d,-t).length()-r);
      }
      gaps.push(gap);
    }
    gaps.sort((a,b)=>a-b);
    // Keep some volume above the garment while resting most of the
    // long sections against it. A rigidly styled layer floated 15 cm.
    assert.ok(gaps.length>36);
    const median=gaps[Math.floor(gaps.length/2)]!;
    assert.ok(median>.002 && median<.044,"Median hair clearance "+median+" m");
    assert.ok(gaps[Math.floor(.9*gaps.length)]!<.072);
  });


  await t.test("slides a bob over either shoulder without folding the tips between the arm and the jaw",()=>{
    for(const [motion,style,quality,turn,wind] of [["hoist",16,2,1,3],["pickup",14,0,2,0]] as const) {
      const q={...p,style,sex:quality ? 0 : 1,face:3,density:0,ratio:1,build:quality ? 1 : 2,
        frame:quality ? 1 : 2,top:quality ? 7 : 9,bottom:6};
      look.apply(q);
      const upper=scene.getObjectByName("Upper garment") as SkinnedMesh;
      const coat=upper.visible ? upper.geometry.getAttribute("cutPosition") : undefined;
      const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
      const hull=combEnvelope([skin,look.body,suit],.005,coat);
      const cut=comb(scalpGrid(skin.geometry),q,quality);
      const locks=cut.locks.filter((l,k)=>l.kind==="fall" && (!quality || k%7===0));
      const live=moveGroom({...cut,locks});
      live.fit(hull);
      const clip=captures.get(motion)!;
      const rig=posesFor(pathFor(scene,pose,motion,0,clip.distance,look,clip.seconds,gestures[turn]!))!;
      const {speed,bend}=excursions(locks,clip.seconds,t=>live.sample(rig,t,clip.seconds,wind));
      assert.ok(bend>.04,"Fold of "+Math.acos(bend)+" radians in "+motion);
      assert.ok(speed>.3 && speed<6,"Tip speed "+speed+" m/s in "+motion);
    }
  });


  await t.test("keeps long sections on their side of the shoulder in a vest and a broad coat",()=>{
    for(const vest of [true,false]) {
      const q={...p,sex:1,face:3,density:0,ratio:1,build:vest ? 1 : 2,frame:vest ? 1 : 2,
        top:vest ? 19 : 9,bottom:vest ? 0 : 6};
      look.apply(q);
      const upper=scene.getObjectByName("Upper garment") as SkinnedMesh;
      const pocket=scene.getObjectByName("Performance pocket") as SkinnedMesh;
      const coat=upper.visible ? upper.geometry.getAttribute("cutPosition") : undefined;
      const pouch=vest ? pocket.geometry.getAttribute("position") : undefined;
      const suit=meshes.find(m=>m.name.includes("casualsuit"))!;
      const hull=combEnvelope([skin,look.body,suit],.005,coat,pouch);
      assert.equal(hull.some(s=>s.patch),vest);
      const cut=comb(scalpGrid(skin.geometry),q,1);
      const chosen=cut.locks.filter((lock,i)=>lock.kind==="fall" &&
        (i<52 && (i%4===0 || i===18 || i===37 || i===46 || i===49) || i>=168 && i<214 && i%5===0));
      const live=moveGroom({...cut,locks:chosen});
      live.fit(hull);
      const movement=vest ? "sprint" : "run",take=captures.get(movement)!;
      for(const quick of [true,false]) {
        const path=pathFor(scene,pose,movement,kneeShift(q.ratio,movement),take.distance,look,take.seconds,quick ? gesture : undefined);
        const track=posesFor(path)!;
        const tips=(phase:number)=>live.sample(track,phase,take.seconds,vest ? -4.8 : 4.8).map(l=>l.at(-1)!);
        const last=tips(-1/n).map(v=>v.clone());
        let speed=0;
        function advance(i:number,parts:number) {
          const row=tips(i/n);
          for(let k=0;k<row.length;k++) {
            speed=Math.max(speed,last[k]!.distanceTo(row[k]!)*parts*n/take.seconds);
            last[k]!.copy(row[k]!);
          }
        }
        for(let i=0;i<n;i++) {
          // The moving hand almost closes the gap over the broad
          // lapel. Include two interpolated samples per frame there.
          const parts=!vest && i>=32 && i<=42 ? 3 : 1;
          for(let k=1;k<=parts;k++) advance(i-1+k/parts,parts);
        }
        assert.ok(speed>.5 && speed<10,movement+" peak tip speed "+speed+" m/s");
        assert.deepEqual(tips(-1/n),last);
      }
    }
  });
  await t.test("fits the shaved roots to the visible scalp across view changes at a fixed hair quality",()=>{
    look.apply({...p,sex:1,face:6,style:shavedStyle});
    function sample(portrait:boolean,phase:number) {
      look.move(phase,"idle",[],undefined,2.68,{seconds:2.68*phase,speaking:true,portrait,hairQuality:1});
      const skull=portrait ? scene.getObjectByName("Portrait surface") as Mesh : skin;
      const fitted=scalpGrid(skull.geometry);
      const root=scene.getObjectByName("Hair roots") as Mesh;
      const pos=root.geometry.getAttribute("position"),uv=root.geometry.getAttribute("growth");
      const point=new Vector3(),surface=new Vector3(),radii:number[]=[];
      for(let i=0;i<pos.count;i++) {
        point.fromBufferAttribute(pos,i);
        if(point.y<1.755) continue;
        fitted((uv.getX(i)-.5)*2*Math.PI,uv.getY(i),0,surface);
        assert.ok(point.distanceTo(surface)<.00032,"Floating shaved roots");
        radii.push(point.distanceTo(scalpCenter));
      }
      assert.ok(radii.length>450);
      return radii;
    }
    const first=sample(true,.267);
    assert.notDeepEqual(sample(false,.394),first);
    assert.deepEqual(sample(true,.635),first);
  });
});


it("measures tip travel against the same phase and wind across an interrupted impact scrub",()=>{
  const model=new Group(),head=new Bone(),skin=new SkinnedMesh(skull());
  head.name="Head";
  model.add(skin,head);
  skin.bind(new Skeleton([head]));
  const groom=fullGroom(model,skin);
  const p={...profile(0,0),style:0,sex:0,stature:1,build:1,surface:0};
  groom.apply(-6,p,0x341a11);
  const rig=track(1);
  const hit=(age:number)=>[{age,phase:.21,velocity:new Vector3(.76,.1,-.1)}];
  const sample=(phase:number,age:number,wind:number)=>{
    groom.move(rig,phase,2.7,wind,age<0 ? [] : hit(age),0);
    return groom.tipShift;
  };
  assert.equal(sample(.25,-1,1.5),0);
  const base=sample(.25,.12,1.5);
  assert.ok(base>.008);
  assert.ok(sample(.25,1.41,1.5)<base*.15);
  assert.equal(sample(.25,.12,1.5),base);
  assert.notEqual(sample(.32,.12,-3),base);
  assert.equal(sample(.25,.12,1.5),base);
  assert.equal(sample(.25,-1,1.5),0);
  assert.equal(sample(.25,1.8,1.5),0);
  assert.equal(sample(.25,.12,1.5),base);
  groom.apply(-6,{...p,surface:1},0x341a11);
  assert.equal(groom.tipShift,0);
});

it("matches positions and normals across the undercoat seam and scalp pole",()=>{
  const model=new Group(),head=new Bone(),skin=new SkinnedMesh(skull());
  head.name="Head";
  model.add(skin,head);
  skin.bind(new Skeleton([head]));
  const groom=fullGroom(model,skin);
  groom.apply(-5,{...profile(0,0),style:1,sex:1,surface:0},0x261711);
  for(const quality of [0,1,2]) {
    groom.move(undefined,0,2.7,0,[],quality);
    const root=model.getObjectByName("Hair roots") as Mesh;
    const g=root.geometry,uv=g.getAttribute("growth");
    const a=new Vector3(),b=new Vector3();
    let seams=0;
    for(const key of ["position","normal"]) {
      const attr=g.getAttribute(key);
      let first=0;
      for(let i=0;i<uv.count;i++) {
        if(uv.getX(i)===0) first=i;
        if(uv.getX(i)!==1 && uv.getY(i)!==0) continue;
        a.fromBufferAttribute(attr,first);
        b.fromBufferAttribute(attr,i);
        assert.ok(a.distanceToSquared(b)<1.e-12);
        if(key==="normal") assert.ok(Math.abs(b.length()-1)<.001);
        seams++;
      }
    }
    assert.ok(seams>72);
  }
});

it("keeps pulled and cropped sweeps above the ear without crossing exposed skin",()=>{
  const radial=new Vector3();
  for(const style of [0,2,8]) {
    const sex=style===8 ? 1 : 0;
    const cut=comb(grid,{...profile(0,0),face:3,style,sex,density:0,length:0},2);
    let visible=0,worst=0;
    for(const {kind,rest} of cut.locks) {
      if(kind!=="sweep") continue;
      for(const p of rest) {
        radial.subVectors(p,scalpCenter).normalize();
        const angle=Math.atan2(radial.x,radial.z);
        if(Math.abs(angle)<.71 || Math.abs(angle)>2.123) continue;
        const pole=Math.acos(radial.y);
        if(radial.dot(grid(angle,pole,0).sub(p))>.0002) continue;
        visible++;
        worst=Math.max(worst,.094*(pole-scalpLine(angle,sex)));
      }
    }
    assert.ok(visible>1000);
    assert.ok(worst<.003,"Temple overlap "+worst+" on cut "+style);
  }
});

it("drives separate fibre modes continuously across the loop, a pause, and a seek",()=>{
  const rig=track(1),locks=[tail(-.063),tail(.063)];
  const shape={quality:2,steps,locks};
  const solver=moveGroom(shape),drawing=strands(shape,2);
  assert.ok(solver.response);
  const response=solver.response;
  const snapshot=(phase:number,age:number)=>{
    const impact=age<0 ? [] : [{age,phase:.21,velocity:new Vector3(.53,.31,-.069)}];
    const lines=solver.sample(rig,phase,2.7,2.8,impact);
    drawing.update(lines,response);
    const data=drawing.field.image.data;
    assert.ok(data instanceof Float32Array);
    return data.slice();
  };
  const base=snapshot(.21,-1);
  const struck=snapshot(.21,.07);
  assert.notDeepEqual(base,struck);
  assert.ok(response.every(Number.isFinite));
  assert.ok(response.some((v,i)=>i%6>=3 && Math.abs(v)>.0001));
  const pause=snapshot(.21,.07);
  assert.deepEqual(struck,pause);
  assert.deepEqual(snapshot(1,-1),snapshot(0,-1));
  assert.deepEqual(snapshot(.21,.07),struck);
  const live=solver.sample(rig,.21,2.7,2.8);
  drawing.update(live);
  assert.notDeepEqual(drawing.field.image.data,base);
  assert.equal(moveGroom({...shape,quality:0}).response,undefined);
  drawing.dispose();
});

it("uses the current shadow texel size before the first portrait and after a face rebuild",()=>{
  const shape={quality:2,steps,locks:[tail(-.032),tail(.032)]};
  const draw=strands(shape,2),mesh=draw.mesh;
  const compiled=(material:typeof mesh.material | NonNullable<typeof mesh.customDepthMaterial>)=>{
    const shader={uniforms:{} as Record<string,{value:number}>,vertexShader:"",fragmentShader:""};
    Reflect.apply(material.onBeforeCompile,material,[shader]);
    return shader.uniforms.hairPixels!;
  };
  const depth=compiled(mesh.customDepthMaterial!),color=compiled(mesh.material);
  const renderer=(height:number)=>({getCurrentViewport:()=>({w:height})});
  const shadow=(height:number)=>Reflect.apply(mesh.onBeforeShadow,mesh,[renderer(height)]);
  const portrait=(height:number)=>Reflect.apply(mesh.onBeforeRender,mesh,[renderer(height)]);
  const total=mesh.geometry.instanceCount;
  shadow(1536);
  assert.equal(depth.value,1536);
  assert.ok(mesh.geometry.instanceCount<total*.2);
  Reflect.apply(mesh.onAfterShadow,mesh,[]);
  assert.equal(mesh.geometry.instanceCount,total);
  portrait(728);
  assert.equal(color.value,728);
  assert.equal(depth.value,1536);
  shadow(768);
  assert.equal(depth.value,768);
  assert.equal(color.value,728);
  Reflect.apply(mesh.onAfterShadow,mesh,[]);
  draw.dispose();
});

it("holds the gathered section in the hair tie while the free tail responds to wind and an impulse",()=>{
  const rig=track(1);
  for(const style of [0,1,13]) {
    const cut=comb(grid,{...profile(0,0),style,sex:0},1);
    const motion=moveGroom(cut);
    const curves=motion.sample(rig,.21,2.7,3.5,[{phase:.18,age:.068,velocity:new Vector3(.84,.11,.27)}]);
    let bound=0,reach=0;
    for(const [k,lock] of cut.locks.entries()) {
      const tip=curves[k]!.at(-1)!,rest=lock.rest.at(-1)!;
      if(lock.kind==="sweep" && lock.pin===cut.steps) {
        assert.equal(tip.distanceTo(rest),0);
        bound++;
      }
      if(lock.kind==="tail" || lock.kind==="plait") reach=Math.max(reach,tip.distanceTo(rest));
    }
    assert.ok(bound>=300);
    assert.ok(reach>.006);
    const hair=strands(cut,1),seeds=hair.mesh.geometry.getAttribute("hairSeed");
    let tied=0;
    for(let j=0;j<seeds.count;j++) {
      const lock=cut.locks[seeds.getX(j)]!;
      const gathered=lock.kind==="tail" || lock.kind==="plait";
      assert.equal(seeds.getY(j)<0,gathered);
      if(gathered) tied++;
    }
    assert.ok(tied>300);
    hair.dispose();
  }
});

it("registers nape roots and followers to the skinned scalp during a neck bend and a seek",()=>{
  const geometry=skull(),count=geometry.getAttribute("position").count;
  const head=new Bone(),neck=new Bone(),body=new Group(),skin=new SkinnedMesh(geometry);
  head.name="Head";neck.name="Neck";
  const ids=new Float32BufferAttribute(new Float32Array(count*4),4);
  const weights=new Float32BufferAttribute(new Float32Array(count*4),4);
  for(let i=0;i<count;i++) {
    ids.setXYZW(i,0,1,0,0);
    weights.setXYZW(i,.375,.625,0,0);
  }
  geometry.setAttribute("skinIndex",ids);
  geometry.setAttribute("skinWeight",weights);
  body.add(head,neck,skin);
  skin.bind(new Skeleton([head,neck]));
  const surface=scalpGrid(geometry,skin);
  const spec={...profile(0,0),sex:1,style:5,density:0,length:0};
  const shape=comb(surface,spec,1);
  const hair=strands(shape,1,surface.motion);
  const bed=undercoat(surface,spec,1);
  const roots=bed.mesh.geometry.getAttribute("position");
  const {data,width}=hair.field.image;
  const headOn=shape.locks.map(l=>l.rest);
  assert.ok(data instanceof Float32Array);
  const resting=data.slice();
  const before=Float32Array.from(roots.array);
  const update=(travel:number)=>{
    neck.position.set(0,0,travel);
    body.position.set(3.82,-.031,-2.203);
    body.rotation.set(.13,.846,-.476);
    body.scale.setScalar(.89);
    body.updateMatrixWorld(true);
    surface.motion!.update();
    bed.update();
    hair.update(headOn);
  };
  for(const bend of [-.019,.013,0]) {
    update(bend);
    const dz=.625*bend;
    let rootCount=0,guideCount=0;
    for(let i=0;i<roots.count;i++) {
      const x=roots.getX(i),y=roots.getY(i),z=before[3*i+2]!;
      if(Math.abs(x)>.03 || y>1.643 || z>-.013) continue;
      assert.ok(Math.abs(roots.getZ(i)-z-dz)<1.e-6);
      rootCount++;
    }
    for(let k=0;k<data.length;k+=4) {
      if(Math.floor(k/(4*width))%2===1) continue;
      const x=resting[k]!,y=resting[k+1]!,z=resting[k+2]!;
      if(Math.abs(x)>.03 || y>1.643 || y<1.585 || z>-.013) continue;
      assert.ok(Math.abs(data[k+2]!-z-dz)<1.e-6);
      guideCount++;
    }
    assert.ok(rootCount>12 && guideCount>80);
  }
  bed.dispose();
  hair.dispose();
  geometry.dispose();
});


it("keeps the fitted lenses, lower rims, hinges, and exposed temples inside the hair contact surface",()=>{
  const model=new Group(),head=new Bone(),skin=new SkinnedMesh(skull());
  head.name="Head";
  model.add(skin,head);
  skin.bind(new Skeleton([head]));
  const wear=shades(model,skin);
  const positions=(name:string)=>(model.getObjectByName(name) as Mesh).geometry.getAttribute("position");
  const p=new Vector3(),v=new Vector3(),d=new Vector3();
  for(const style of [1,2,3,4,5]) {
    wear(style,"face");
    const lens=positions("Lenses"),rim=positions("Eyeglass frame");
    const shells=frameEnvelope(lens,rim);
    for(const points of [lens,rim,positions("Hinges")]) {
      for(let i=0;i<points.count;i++) {
        p.fromBufferAttribute(points,i);
        if(p.z<.066) continue; // The ear supports the back of the bow.
        const covered=shells.some(({a,b,radius})=>{
          d.subVectors(b,a);
          const t=Math.max(0,Math.min(1,v.subVectors(p,a).dot(d)/d.lengthSq()));
          return v.addScaledVector(d,-t).lengthSq()<radius*radius;
        });
        assert.ok(covered,"Frame "+style+" vertex "+i);
      }
    }
  }
  skin.geometry.dispose();
});

it("redirects the loose hair at the fitted glasses and releases it on a paused frame",()=>{
  const model=new Group(),head=new Bone(),skin=new SkinnedMesh(skull());
  head.name="Head";
  model.add(skin,head);
  skin.bind(new Skeleton([head]));
  const wear=shades(model,skin),groom=fullGroom(model,skin);
  const p={...profile(0,0),style:18,sex:0,length:0,density:0,surface:0};
  const path=track(1);
  const snapshot=(glasses:number)=>{
    wear(glasses,"face");
    groom.apply(6,{...p,glasses},0x422312);
    groom.conform([skin],.005);
    groom.move(path,.406,2.7,3,[],0);
    const mesh=model.getObjectByName("Hair fibres") as Mesh;
    assert.ok(!Array.isArray(mesh.material));
    const shader={uniforms:{} as Record<string,{value:{image:{data:Float32Array}}}>,vertexShader:"",fragmentShader:""};
    Reflect.apply(mesh.material.onBeforeCompile,mesh.material,[shader]);
    return shader.uniforms.lockField!.value.image.data.slice();
  };
  const bare=snapshot(0),round=snapshot(1);
  assert.notDeepEqual(round,bare);
  assert.notDeepEqual(snapshot(3),round);
  assert.deepEqual(snapshot(0),bare);
  assert.deepEqual(snapshot(1),round);
  skin.geometry.dispose();
});

it("uses the fitted coat for hair clearance across a cached costume change and a pose seek",()=>{
  const model=new Group(),head=new Bone(),skin=new SkinnedMesh(skull()),coat=new SkinnedMesh();
  head.name="Head";
  coat.name="Upper garment";
  model.add(skin,head,coat);
  skin.bind(new Skeleton([head]));
  const cut=new Float32BufferAttribute([.126,1.414,-.166,-.126,1.414,.172,.126,1.357,-.138,-.126,1.357,.153],3);
  const posed=cut.clone();
  coat.geometry.setAttribute("position",posed);
  coat.geometry.setAttribute("cutPosition",cut);
  const groom=fullGroom(model,skin);
  const p={...profile(0,0),style:12,sex:0,length:0,density:0,surface:0};
  groom.apply(6,p,0x422312);
  const snapshot=(visible:boolean)=>{
    coat.visible=visible;
    groom.conform([skin],.005);
    groom.move(undefined,.24,2.7,0,[],0);
    const mesh=model.getObjectByName("Hair fibres") as Mesh;
    assert.ok(!Array.isArray(mesh.material));
    const shader={uniforms:{} as Record<string,{value:{image:{data:Float32Array}}}>,vertexShader:"",fragmentShader:""};
    Reflect.apply(mesh.material.onBeforeCompile,mesh.material,[shader]);
    return shader.uniforms.lockField!.value.image.data.slice();
  };
  const dressed=snapshot(true),withoutCoat=snapshot(false);
  assert.notDeepEqual(dressed,withoutCoat);
  for(let i=0;i<posed.count;i++) posed.setXYZ(i,.102,1.323,-.061);
  groom.move(undefined,.8,2.7,3,[],0);
  assert.deepEqual(snapshot(true),dressed);
  cut.setZ(0,-.214);
  assert.notDeepEqual(snapshot(true),dressed);
  assert.deepEqual(snapshot(false),withoutCoat);
  coat.geometry.dispose();
  skin.geometry.dispose();
});

it("anchors side parts, cheek lengths, and their short followers behind the temple hairline",()=>{
  for(const sex of [0,1]) for(const style of [11,12,14,16,18]) {
    const shape=comb(grid,{...profile(0,0),face:3,style,sex,density:0,length:0},2);
    let front=0;
    for(const {rest} of shape.locks) {
      const source=rest[0]!.clone().sub(scalpCenter).normalize();
      if(source.z<.55) continue;
      const a=Math.atan2(source.x,source.z);
      const gap=.092*(Math.acos(source.y)-scalpLine(a,sex));
      assert.ok(gap<.002,"Hair starts "+gap+" m below the frontal hairline");
      if(gap>-.012) front++;
    }
    assert.ok(front>40);
  }
});

it("keeps a fitted tracker pouch local to the moving upper back and preserves nearby drape",()=>{
  const skin=new SkinnedMesh(skull());
  const cut=new Float32BufferAttribute([.139,1.414,-.09,-.139,1.414,.121,
    .139,1.357,-.09,-.139,1.357,.121,.139,1.3,-.09,-.139,1.3,.121],3);
  const pouch=new Float32BufferAttribute([-.035,1.267,-.106,.035,1.267,-.106,
    -.035,1.377,-.106,.035,1.377,-.106],3);
  const plain=combEnvelope([skin],.005,cut);
  const fitted=combEnvelope([skin],.005,cut,pouch);
  assert.deepEqual(combEnvelope([skin],.005,cut,new Float32BufferAttribute([],3)),plain);
  const moving=combContact(fitted),bare=combContact(plain);
  const head=new Matrix4(),spine=new Matrix4().makeRotationX(.38).setPosition(.013,.063,-.029);
  const rig={distance:0,indices:new Map([["Head",0],["Spine2",1]]),frames:[[head,spine]]};
  for(const frame of [undefined,rig,undefined]) {
    moving.pose(frame,0);
    bare.pose(frame,0);
    const transform=frame ? spine : head;
    const inverse=transform.clone().invert();
    for(const y of [1.303,1.32,1.34,1.367]) for(const x of [-.103,-.034,0,.034,.103]) {
      const point=new Vector3(x,y,-.105).applyMatrix4(transform),original=point.clone();
      const lateral=Math.abs(x)>.035;
      moving.support(point,.003);
      bare.support(original,.003);
      if(lateral) assert.deepEqual(point,original);
      else {
        assert.ok(point.distanceTo(original)>.002);
        assert.ok(point.applyMatrix4(inverse).z<-.11);
      }
      const route=new Vector3(x,y,-.019).applyMatrix4(transform),same=route.clone();
      moving.route(route,-1);bare.route(same,-1);
      assert.deepEqual(route,same);
    }
  }
  skin.geometry.dispose();
});

it("updates the displayed guides when a fitted tote moves during a pause",()=>{
  const model=new Group(),head=new Bone(),skin=new SkinnedMesh(skull());
  head.name="Head";
  model.add(skin,head);
  skin.bind(new Skeleton([head]));
  const groom=fullGroom(model,skin);
  const tote=crate();
  model.add(tote);
  model.rotation.y=.72;
  model.scale.set(.8,1.06,.82);
  model.position.set(.42,-.34,.33);
  tote.position.set(0,1.104,.209);
  groom.apply(6,{...profile(0,0),style:12,sex:0,length:0,density:0,surface:0},0x422312);
  const snapshot=()=>{
    model.updateMatrixWorld(true);
    groom.move(undefined,.39,3.2,0,[],0);
    const mesh=model.getObjectByName("Hair fibres") as Mesh;
    assert.ok(!Array.isArray(mesh.material));
    const shader={uniforms:{} as {lockField:{value:{image:{data:Float32Array}}};hairBox:{value:Matrix4}},vertexShader:"",fragmentShader:""};
    Reflect.apply(mesh.material.onBeforeCompile,mesh.material,[shader]);
    const matrix=shader.uniforms.hairBox.value;
    assert.equal(matrix.elements[15]>.5,tote.visible);
    if(tote.visible) assert.ok(tote.position.clone().applyMatrix4(matrix).length()<1.e-8);
    return shader.uniforms.lockField.value.image.data.slice();
  };
  const rested=snapshot();
  tote.visible=true;
  const placed=snapshot();
  assert.notDeepEqual(placed,rested);
  tote.position.y-=.062;
  assert.notDeepEqual(snapshot(),placed);
  tote.position.y=1.104;
  assert.deepEqual(snapshot(),placed);
  tote.visible=false;
  assert.deepEqual(snapshot(),rested);
  skin.geometry.dispose();
});

it("sweeps a loose section across a moving tote rim, then releases it on a seek",()=>{
  const {top,rear}=toteBounds;
  const lock=tail(.065);
  const motion=moveGroom({quality:1,steps,locks:[lock]});
  const pose=(box?:Matrix4)=>motion.sample(undefined,.39,3.2,0,[],undefined,undefined,box)[0]!.map(p=>p.clone());
  const free=pose();
  const intoBox=new Matrix4().makeRotationY(.33).multiply(new Matrix4().makeRotationX(-.114));
  const shift=new Vector3(.05,top-.112,rear+.076).sub(free.at(-1)!.clone().applyMatrix4(intoBox));
  intoBox.setPosition(shift);
  const placed=pose(intoBox);
  const tip=placed.at(-1)!.clone().applyMatrix4(intoBox);
  assert.ok(tip.z<rear-.003 && tip.y<top);
  assert.deepEqual(placed[0],free[0]);
  const aboveRim=(a:Vector3,b:Vector3)=>{
    for(let i=0;i<=16;i++) {
      const p=a.clone().lerp(b,i/16);
      assert.ok(Math.max(p.y-top,rear-p.z)>.003,"A link passes through the rear rim");
    }
  };
  for(let i=1;i<placed.length;i++) {
    const a=placed[i-1]!,b=placed[i]!;
    const length=lock.rest[i-1]!.distanceTo(lock.rest[i]!);
    assert.ok(Math.abs(length-a.distanceTo(b))<1.e-8);
    aboveRim(a.clone().applyMatrix4(intoBox),b.clone().applyMatrix4(intoBox));
  }
  assert.deepEqual(pose(),free);
  assert.deepEqual(pose(intoBox),placed);

  // Both ends can be clear while a coarse link cuts through the rim.
  const contact=combContact([]);
  contact.pose(undefined,0,new Matrix4());
  const a=new Vector3(.06,top+.017,rear+.026),b=new Vector3(.06,top-.03,rear-.021);
  const length=a.distanceTo(b);
  assert.ok(contact.project(b,a,length,.004)>0);
  assert.ok(Math.abs(length-a.distanceTo(b))<1.e-8);
  aboveRim(a,b);
});

it("overlaps brushed rear lengths across the nape and the centre of the back",()=>{
  const shape=comb(grid,{...profile(0,0),style:12,sex:0,face:3,density:0,length:0},1);
  const locks=shape.locks.filter(l=>l.kind==="fall" && l.rest.at(-1)!.y<1.37 && l.rest.at(-1)!.z<0);
  const lines=moveGroom({...shape,locks}).sample(undefined,.32,3.2,0);
  for(const y of [1.53,1.44,1.35,1.28,1.15]) {
    let left=-Infinity,right=Infinity;
    for(const line of lines) {
      const j=line.findIndex(p=>p.y<y);
      if(j<=0) continue;
      const a=line[j-1]!,b=line[j]!;
      const p=a.clone().lerp(b,(y-a.y)/(b.y-a.y));
      if(p.z>-.02) continue;
      if(p.x<0) left=Math.max(left,p.x);
      else right=Math.min(right,p.x);
    }
    assert.ok(right-left<.019,"The middle part opened below the crown");
  }
});

it("slides a lock on the floor in scalp coordinates without stretching or retaining the plane after a seek",()=>{
  const contact=combContact([]);
  const head=new Matrix4().makeRotationX(.43);
  const down=new Vector3(0,1,0).transformDirection(head.clone().invert());
  const parent=new Vector3(.061,1.36,-.092);
  head.setPosition(0,.023-parent.dot(down),0);
  contact.pose({distance:0,indices:new Map([["Head",0]]),frames:[[head]]},0);
  const q=parent.clone().addScaledVector(down,-.046);
  q.x+=.006;
  const length=q.distanceTo(parent);
  assert.ok(contact.support(q.clone(),.005)>.2);
  assert.ok(contact.project(q,parent,length,.005)>.2);
  assert.ok(Math.abs(q.distanceTo(parent)-length)<1.e-8);
  assert.ok(q.x>parent.x+.03);
  const height=q.clone().applyMatrix4(head).y;
  assert.ok(height>.005 && height<.01);
  assert.ok(contact.floor);
  assert.ok(Math.abs(contact.floor.w+q.dot(down)-height)<1.e-8);
  contact.pose(undefined,0);
  assert.equal(contact.floor,undefined);
  assert.equal(contact.project(q,parent,length,.005),0);
});

it("keeps the inside of a coarse guide segment clear while both ends pass the wrist",()=>{
  const a=new Vector3(0,1.21,0),b=new Vector3(0,1.46,0),radius=.042;
  for(const bone of ["LeftForeArm","RightHand"]) {
    const contact=combContact([{bone,a,b,radius}]);
    const parent=new Vector3(.025,1.34,.0424),p=new Vector3(-.025,1.34,.038);
    const length=parent.distanceTo(p);
    assert.ok(Math.hypot(p.x,p.z)>radius+.003);
    assert.ok(contact.project(p,parent,length,.003)>0);
    assert.ok(Math.abs(length-p.distanceTo(parent))<1.e-8);
    for(let i=1;i<32;i++) {
      const v=p.clone().lerp(parent,i/32);
      assert.ok(Math.hypot(v.x,v.z)>=radius);
    }
  }
});

it("drops the hidden upper jersey from the crop top envelope while retaining the waistband",()=>{
  const body=new SkinnedMesh(),jersey=new SkinnedMesh();
  const layer=(z:number)=>new Float32BufferAttribute([.13,1.3,z,-.13,1.3,.106,
    .11,.97,z,-.11,.97,.104],3);
  body.geometry.setAttribute("position",layer(-.066));
  jersey.geometry.setAttribute("position",layer(-.116));
  jersey.geometry.setAttribute("sleeveFrame",new Float32BufferAttribute(new Float32Array(16),4));
  const base=combEnvelope([body],.005);
  const shirt=combEnvelope([body,jersey],.005);
  const cropped=combEnvelope([body,jersey],.005,undefined,undefined,true);
  const rows=(shells:typeof base,name:string)=>shells.filter(s=>s.bone===name);
  assert.notDeepEqual(rows(shirt,"Spine2"),rows(base,"Spine2"));
  assert.deepEqual(rows(cropped,"Spine2"),rows(base,"Spine2"));
  assert.deepEqual(rows(cropped,"Hips"),rows(shirt,"Hips"));
  assert.notDeepEqual(rows(cropped,"Hips"),rows(base,"Hips"));
  body.geometry.dispose();
  jersey.geometry.dispose();
});

it("keeps the swept fringe and side part over the temple, crown, and frontal edge",()=>{
  // Compare the projected comb paths, ignoring fine undergrowth that
  // can hide a missing patch on a dark cut. Use a 92 mm scalp radius.
  for(const sex of [0,1]) for(const region of ["temple","crown","part"]) {
    const parted=region==="part",temple=region==="temple";
    const style=parted ? 11 : 8;
    const {locks,steps}=comb(grid,{...profile(0,0),face:3,sex,style,density:0,length:0},2);
    const sample=Array.from({length:parted ? 18 : 49},(_,i)=>{
      const x=i%7-3,y=Math.floor(i/7)-3;
      const angle=parted ? -.425+.05*i : temple ? 2.093+x*.047 : 2.786+x*.065;
      const pole=parted ? scalpLine(angle,sex)-.047 : temple ? 1.013+y*.047 : .634+y*.038;
      return grid(angle,pole).sub(scalpCenter).normalize();
    });
    const nearest=sample.map(()=>Infinity),radial=new Vector3();
    for(const {kind,rest,radius} of locks) {
      if(parted ? kind!=="fall" : kind!=="sweep" || (temple && radius<.0017)) continue;
      for(let k=parted ? 0 : Math.floor(steps*.245);k<=(parted ? steps : .88*steps);k++) {
        const p=rest[k]!;
        radial.subVectors(p,scalpCenter).normalize();
        if(!parted) {
          if(temple ? radial.x<.43 || radial.z>-.076 : radial.y<.538 || radial.z>-.32) continue;
        } else {
          if(radial.z<.52 || radial.y<.357) continue;
          const point=grid(Math.atan2(radial.x,radial.z),Math.acos(radial.y));
          if(radial.dot(point.sub(p))>-.00067) continue;
        }
        for(let i=0;i<sample.length;i++)
          nearest[i]=Math.min(nearest[i]!,radial.distanceToSquared(sample[i]!));
      }
    }
    const gap=.092*Math.sqrt(Math.max(...nearest));
    assert.ok(gap<(region==="crown" ? .009 : .006),"Exposed "+region+" spans "+gap+" m");
  }
});

it("spreads stubble across the crown and keeps short curled tips above the forehead",()=>{
  const clip=(style:number)=>comb(grid,{...profile(0,0),face:3,sex:1,style,density:0,length:0},2);
  const roots=clip(1).locks.filter(l=>l.kind==="stubble")
    .map(l=>l.rest[0]!.clone().sub(scalpCenter).normalize()).filter(v=>v.y>.696);
  assert.ok(roots.length>300);
  for(const p of roots) {
    let nearest=Infinity;
    for(const q of roots) if(q!==p) nearest=Math.min(nearest,p.distanceToSquared(q));
    assert.ok(.092*Math.sqrt(nearest)>.003,"Crown follicles clustered together");
  }
  const radial=new Vector3();
  let count=0;
  for(const {kind,rest} of clip(5).locks) {
    if(kind!=="curl") continue;
    for(const p of rest) {
      radial.subVectors(p,scalpCenter).normalize();
      if(radial.z<.61) continue;
      const a=Math.atan2(radial.x,radial.z),pole=Math.acos(radial.y);
      if(radial.dot(grid(a,pole).sub(p))>.0002) continue;
      assert.ok(.092*(pole-scalpLine(a,1))<-.001,"Curl over the forehead");
      count++;
    }
  }
  assert.ok(count>100);
});

it("separates the exposed and sheltered rear lengths in a run and returns them to rest after a seek",()=>{
  // Start with two identical locks. Gravity and a stationary crosswind
  // act equally on both. Only air from forward travel should split them.
  const still=track(),walk={...still,distance:.34},run={...still,distance:4.1};
  for(const quality of [0,1,2]) {
    const locks:Lock[]=[.59,1.19].map(exposure=>({
      ...tail(.043),kind:"fall",exposure,
      rest:Array.from({length:steps+1},(_,i)=>new Vector3(.043,1.71-.531*i/steps,-.15)),
    }));
    const motion=moveGroom({quality,steps,locks});
    const ends=(path:typeof still,wind:number)=>motion.sample(path,.386,1,wind).map(p=>p.at(-1)!.clone());
    const pair=ends(still,3);
    assert.deepEqual(pair[0],pair[1]);
    const slow=ends(walk,0);
    assert.deepEqual(slow[0],slow[1]);
    const fast=ends(run,0);
    const spread=fast[0]!.z-fast[1]!.z;
    assert.ok(spread>.075 && spread<.166,"Expected the exposed ends to trail the sheltered ones");
    assert.deepEqual(ends(still,3),pair);
    assert.deepEqual(ends(run,0),fast);
  }
});

it("roots each bun twist in gathered hair across skull depths, densities, and display sizes",()=>{
  for(const quality of [0,1,2]) for(const sex of [0,1]) {
    const skull=new SphereGeometry(1,64,32).scale(.08,.099,sex ? .092 : .113).translate(...scalpCenter.toArray());
    const cut=comb(scalpGrid(skull),{...profile(0,0),sex,style:2,density:sex ? 1 : 3},quality);
    const points=new Set<string>();
    const key=(v:Vector3)=>v.toArray().join("/");
    for(const lock of cut.locks) if(lock.kind==="sweep" && lock.pin===cut.steps) {
      for(const p of lock.rest.slice(Math.floor(.82*cut.steps))) points.add(key(p));
    }
    const knots=cut.locks.filter(l=>l.kind==="knot");
    assert.ok(knots.length>24);
    const live=moveGroom({...cut,locks:knots});
    const paths=live.sample(track(1),.246,2.7,4.8,[{phase:.22,age:.07,velocity:new Vector3(0,.38,-.41)}]);
    for(const path of paths) assert.ok(points.has(key(path[0]!)),"Bun floats off the swept lengths");
  }
});

it("grows short frontal wisps into the comb and keeps a close crop short",()=>{
  for(const [sex,style] of [[0,2],[0,12],[0,16],[1,1],[1,6]] as const) {
    const cut=comb(grid,{...profile(0,0),face:3,style,sex,density:0,length:0},2);
    const growth=growthBoundary({...profile(0,0),face:3,style,sex,density:0,length:0});
    let perimeter=0,shortest=Infinity;
    for(const {rest,kind} of cut.locks) {
      if(kind!=="wisp") continue;
      const root=rest[0]!,tip=rest.at(-1)!;
      const v=root.clone().sub(scalpCenter).normalize();
      const a=Math.atan2(v.x,v.z);
      if(sex===1 && style===1) {
        const limit=Math.abs(a)>.776 && Math.abs(a)<1.38 ? .014 : .012;
        assert.ok(tip.distanceTo(root)<limit,"Long hair over a close crop");
      }
      if(Math.abs(a)>.776) continue;
      const start=.092*(Math.acos(v.y)-growth(a));
      if(start<=0) continue;
      assert.ok(start<.002);
      v.subVectors(tip,scalpCenter).normalize();
      if(Math.acos(v.y)<growth(Math.atan2(v.x,v.z))) perimeter++;
      shortest=Math.min(shortest,start);
    }
    // Sparse starters break the edge without adding a second row
    // of detached hairs well outside the growth boundary.
    assert.ok(perimeter>11 && shortest<.00045,"Missing fine growth at style "+style);
  }
});

it("breaks a pulled section into fine hairs with a narrow core",()=>{
  const cut=comb(grid,{...profile(0,0),face:3,style:2,sex:0,density:0,length:0},2);
  const hair=strands(cut,2);
  try {
    const seed=hair.mesh.geometry.getAttribute("hairSeed");
    let broadest=0,fine=0,cores=0;
    for(let i=0;i<seed.count;i++) {
      const lock=cut.locks[seed.getX(i)]!;
      if(lock.kind!=="sweep" || lock.pin!==cut.steps) continue;
      const width=seed.getW(i);
      if(width<0) {
        broadest=Math.max(broadest,-width*2*lock.radius);
        cores++;
      } else if(width<.00014) fine++;
    }
    assert.ok(cores>500 && fine>5*cores);
    assert.ok(broadest<.00156,"A single ribbon dominates the comb");
  } finally { hair.dispose(); }
});

it("keeps the temple wisps from doubling back on a pulled hairline",()=>{
  for(const [style,sex,face] of [[0,0,0],[13,0,6],[2,1,6]] as const) {
    const shape=comb(grid,{...profile(0,0),sex,style,face,density:1,length:0},2);
    let tested=0,reverse=0;
    for(const {kind,rest} of shape.locks) {
      if(kind!=="wisp") continue;
      const a=rest[0]!,b=rest.at(-1)!;
      const v=a.clone().sub(scalpCenter).normalize();
      if(Math.abs(Math.atan2(v.x,v.z))>1.72 || v.z<-.1) continue;
      let peak=a.y,length=0;
      for(let i=1;i<rest.length;i++) {
        peak=Math.max(peak,rest[i]!.y);
        length+=rest[i]!.distanceTo(rest[i-1]!);
      }
      if(length<.012) continue;
      tested++;
      reverse=Math.max(reverse,peak-Math.max(a.y,b.y));
    }
    assert.ok(tested>230);
    assert.ok(reverse<.0075,"Hair folded "+reverse+" m above the temple");
  }
});

it("keeps the clipped hairline continuous through the seam and varies its corners with the head",()=>{
  for(const sex of [0,1]) for(const style of [0,1,13,shavedStyle,thinningStyle]) {
    const p={...profile(0,0),style,sex,face:2,age:0};
    const edge=growthBoundary(p),other=growthBoundary({...p,face:4,age:3});
    assert.ok(edge(.53)-other(.53)>.038);
    assert.ok(Math.abs(edge(2.33)-other(2.33))<.0001);
    for(let i=-256;i<=256;i++) {
      const a=i*.013,max=2*Math.PI;
      const y=edge(a);
      assert.ok(y>.44 && y<2.39);
      assert.ok(Math.abs(y-edge(a+max))<1e-10);
      assert.ok(Math.abs(y-edge(a-.0001))<.0015);
    }
  }
});

it("roots the fine temple transition below both clipped edges without a thick bundle",()=>{
  for(const style of [0,1,7,10,thinningStyle]) {
    const p={...profile(0,0),sex:1,style,face:3,density:0,length:0};
    const shape=comb(grid,p,2),border=growthBoundary(p);
    const left=new Set<number>(),right=new Set<number>();
    let fineCrown=0;
    const v=new Vector3();
    for(const lock of shape.locks) {
      if(!lock.fibreRadius) continue;
      v.subVectors(lock.rest[0]!,scalpCenter).normalize();
      const a=Math.atan2(v.x,v.z),pole=Math.acos(v.y);
      if(style===thinningStyle && v.y>.75 && lock.fibreRadius<.00003) fineCrown++;
      if(Math.abs(a)<1.04 || Math.abs(a)>1.32 || pole<border(a)+.05) continue;
      assert.equal(lock.kind,"wisp");
      assert.ok(lock.fibreRadius<.000038);
      const depth=grid(a,pole).distanceTo(lock.rest[0]!);
      assert.ok(depth<.00038,"Temple root detached by "+depth+" m");
      (a>0 ? left : right).add(Math.floor((pole-border(a))/.039));
    }
    assert.ok(Math.min(left.size,right.size)>=6,"Sparse temple transition on style "+style);
    if(style===thinningStyle) assert.ok(fineCrown>220,"Sparse crown needs separate fine follicles");
  }
});


it("turns the coiled locks around their growth axis without sharp reversals at the rim",()=>{
  const along=new Vector3(),next=new Vector3();
  for(const quality of [0,1,2]) for(const sex of [0,1]) for(const style of [4,5,10]) {
    const cut=comb(grid,{...profile(0,0),face:3,sex,style,density:0,length:0},quality);
    let total=0,bent=0,folded=0,turns=0;
    for(const {kind,rest} of cut.locks) {
      if(kind!=="curl") continue;
      let lowest=1,length=0;
      for(let i=1;i<rest.length;i++) {
        const d=along.subVectors(rest[i]!,rest[i-1]!).length();
        length+=d;
        // Ignore sub-fibre changes of direction in the clipped stubble.
        if(d<.00008 || i===rest.length-1) continue;
        if(next.subVectors(rest[i+1]!,rest[i]!).length()<.00008) continue;
        lowest=Math.min(lowest,along.normalize().dot(next.normalize()));
      }
      // At least an extra 8% of arc at distance, 17% in close views.
      if(length>(quality===0 ? 1.08 : 1.17)*rest[0]!.distanceTo(rest.at(-1)!)) turns++;
      if(lowest<.09) bent++;
      if(lowest<-.49) folded++;
      total++;
    }
    const key="Style "+style+", level "+quality+", rig "+sex;
    assert.ok(total>=200 && turns>total*.90,key+" lost its curl");
    assert.ok(bent<total*.009 && folded===0,key+" bent sharply at "+bent+" of "+total+" roots");
  }
});

it("keeps the first turns above the nape and lets the loose tips spring back after a sharp nod",()=>{
  const nod=track(4,.21);
  const radial=new Vector3(),a=new Vector3(),b=new Vector3();
  for(const style of [4,5,10]) {
    const cut=comb(grid,{...profile(0,0),face:3,sex:1,style,age:1,density:0,length:0},2);
    const locks=cut.locks.filter((l,i)=>l.kind==="curl" && i%7===0);
    const live=moveGroom({...cut,locks});
    let clear=Infinity,travel=0,change=1,reach=0;
    for(const lock of locks) {
      const p=lock.rest.at(-1)!;
      radial.subVectors(p,scalpCenter).normalize();
      const bed=grid(Math.atan2(radial.x,radial.z),Math.acos(radial.y));
      clear=Math.min(clear,radial.dot(b.subVectors(p,bed)));
    }
    const before=live.sample(nod,.2,1.4,0).map(l=>l.at(-1)!.clone());
    for(let frame=0;frame<48;frame++) {
      const phase=frame/48;
      const points=live.sample(nod,phase,1.4,0,[{phase:.172,age:phase*1.4-.241,velocity:new Vector3(.34,.24,.371)}]);
      for(let k=0;k<locks.length;k++) {
        const {pin,rest}=locks[k]!,row=points[k]!;
        const span=rest[pin]!.distanceTo(rest.at(-1)!);
        if(span<.009) continue;
        const shift=row.at(-1)!.distanceTo(rest.at(-1)!);
        travel=Math.max(travel,shift);
        reach=Math.max(reach,shift/span);
        for(let j=pin+1;j<row.length;j++) {
          a.subVectors(row[j-1]!,row[j-2]!);
          b.subVectors(row[j]!,row[j-1]!);
          if(b.length()>.0001 && a.length()>.0001) change=Math.min(change,a.normalize().dot(b.normalize()));
        }
      }
    }
    const after=live.sample(nod,.2,1.4,0);
    assert.deepEqual(after.map(l=>l.at(-1)!),before);
    assert.ok(clear>-.00026,"Clipped end below the scalp by "+(-clear)+" m");
    assert.ok(travel>.002 && reach<.69,"Relative tip travel "+reach+" on style "+style);
    assert.ok(change>-.42,"Folded coil at style "+style+" with tangent dot "+change);
  }
});


it("preserves the sides while opening a thinner crown and keeps shaved ends close to the registered scalp",()=>{
  for(const sex of [0,1]) {
    const base={...profile(0,0),sex,face:3,length:0,density:0};
    const count=(density:number)=>{
      const q={...base,density,style:thinningStyle};
      const shape=comb(grid,q,2);
      let top=0,temples=0;
      for(const lock of shape.locks) {
        const v=lock.rest[0]!.clone().sub(scalpCenter).normalize();
        if(v.y>.853) top++;
        if(Math.abs(v.x)>.84) temples++;
        // At a receding brow each visible strand should emerge
        // individually. A full sweep leaves a dark spot at its base.
        if(lock.kind==="sweep") assert.ok(v.z<.5);
      }
      return {top,temples};
    };
    const low=count(1),high=count(3);
    assert.ok(high.top>low.top*1.65,"Hair volume must change crown coverage");
    assert.ok(low.temples>high.temples*.7 && low.temples>100);
    const shaved=comb(grid,{...base,style:shavedStyle},2);
    const sparse=comb(grid,{...base,style:shavedStyle,density:1},2);
    const dense=comb(grid,{...base,style:shavedStyle,density:3},2);
    assert.ok(dense.locks.length>sparse.locks.length*1.7);
    assert.ok(shaved.locks.length>700);
    for(const {kind,rest,pin} of shaved.locks) {
      assert.equal(kind,"stubble");
      assert.equal(pin,shaved.steps);
      assert.ok(rest[0]!.distanceTo(rest.at(-1)!)<.00092);
    }
  }
});

it("renders a close crop with fewer segments and preserves every scalp site",()=>{
  const p={...profile(0,0),face:3,style:1,sex:1,density:0,length:0};
  const cut=comb(grid,p,2);
  const hair=strands(cut,2);
  try {
    const mesh=hair.mesh.geometry;
    const seed=mesh.getAttribute("hairSeed");
    const guide=mesh.getAttribute("hairNeighbour");
    const roots=new Set<number>();
    for(let i=0;i<seed.count;i++) {
      roots.add(seed.getX(i));
      assert.equal(seed.getX(i),guide.getX(i));
    }
    assert.equal(roots.size,cut.locks.length);
    assert.ok(mesh.instanceCount>18000);
    assert.ok(mesh.index!.count/6<cut.steps);
    assert.ok(mesh.index!.count/3*mesh.instanceCount<650000);
    const vertices=mesh.getAttribute("position");
    assert.equal(vertices.getY(vertices.count-1),cut.steps);
  } finally { hair.dispose(); }
});
