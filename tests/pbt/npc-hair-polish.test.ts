import assert from "node:assert/strict";
import { it } from "node:test";
import { Matrix4, SphereGeometry, Vector3 } from "three";
import { scalpCenter, scalpGrid } from "../../apps/web/src/npc/fitness-follicles.ts";
import { grooming, hairOption } from "../../apps/web/src/npc/fitness-hair-presets.ts";
import { headAngles } from "../../apps/web/src/npc/fitness-gesture.ts";
import { jawClearance, type HairShell } from "../../apps/web/src/npc/fitness-hair-contact.ts";
import { moveGroom } from "../../apps/web/src/npc/fitness-hair-motion.ts";
import { comb } from "../../apps/web/src/npc/fitness-locks.ts";
import { profile } from "../../apps/web/src/npc/roster.ts";

const scalp=scalpGrid(new SphereGeometry(1,64,48).scale(.079,.1,.104).translate(...scalpCenter.toArray()));
const wearer={...profile(0,0),style:16,face:3,density:0,length:0,headwear:0,hairTexture:0};
const average=(values:number[])=>values.reduce((a,b)=>a+b,0)/values.length;

it("keeps a sloping hem and aligned tips under a graduated wave",()=>{
  for(const sex of [0,1]) for(const quality of [1,2]) {
    const shape=comb(scalp,{...wearer,sex},quality);
    const locks=shape.locks.filter(l=>l.kind==="fall" && !l.fine);
    const n=locks.length;
    const edges=locks.map(l=>l.rest.at(-1)!);
    const front=edges.slice(0,Math.floor(.2*n)),rear=edges.slice(-Math.floor(.2*n));
    const lift=average(rear.map(p=>p.y))-average(front.map(p=>p.y));
    assert.ok(.021<lift && lift<.048);
    const jumps:number[]=[],tangent:number[]=[];
    const a=new Vector3(),b=new Vector3();
    for(let k=0;k<n-2;k++) {
      // The comb alternates sides of the part. Compare neighbours
      // from the same side and omit the shorter facial fringe.
      jumps.push((edges[k]!.y-edges[k+2]!.y)**2);
      a.subVectors(edges[k]!,locks[k]!.rest.at(-2)!).normalize();
      b.subVectors(edges[k+2]!,locks[k+2]!.rest.at(-2)!).normalize();
      tangent.push(a.dot(b));
    }
    assert.ok(Math.sqrt(average(jumps))<.009);
    assert.ok(average(tangent)>.976);
    assert.ok(average(locks.map(l=>l.frizz))<.00091);
    const high=locks.map(l=>l.rest[Math.round(shape.steps*.815)]!);
    const radius=(q:Vector3)=>Math.hypot(q.x,q.z-scalpCenter.z);
    const curl=average(high.map(radius))-average(edges.map(radius));
    assert.ok(curl>.009 && curl<.039);
  }
});

it("settles the brushed wave after a head turn and preserves the curl on a seek",()=>{
  const {steps,quality,locks:all}=comb(scalp,wearer,1);
  const locks=all.filter((l,i)=>l.kind==="fall" && !l.fine && i%7===0);
  const motion=moveGroom({steps,quality,locks});
  const turn={
    distance:0,indices:new Map([["Head",0]]),
    frames:Array.from({length:96},(_,i)=>{
      const a=headAngles(1,i/96);
      return [new Matrix4().makeTranslation(0,1.56,0)
        .multiply(new Matrix4().makeRotationY(a.yaw))
        .multiply(new Matrix4().makeRotationX(a.pitch))
        .multiply(new Matrix4().makeTranslation(0,-1.56,0))];
    })
  };
  const tips=(t:number)=>motion.sample(turn,t,3.2,0).map(row=>row.at(-1)!.clone());
  const peak=tips(.237),coast=tips(.281),end=tips(.381);
  const change=(a:Vector3[],b:Vector3[])=>average(a.map((q,i)=>q.distanceTo(b[i]!)));
  assert.ok(change(peak,coast)>.0015);
  assert.ok(change(peak,coast)>change(tips(.337),end));
  tips(.057);
  assert.deepEqual(tips(.237),peak);
  const rough=comb(scalp,{...wearer,hairTexture:2},1).locks.filter(l=>l.kind==="fall");
  assert.ok(average(rough.map(l=>l.frizz))>1.65*average(locks.map(l=>l.frizz)));
});

it("finishes cropped, gathered, curled, and long hair independently of its texture",()=>{
  for(const [style,sex,texture] of [[2,1,0],[0,0,1],[11,1,0],[16,0,0],[5,1,2],[13,1,3],[18,0,0],[22,0,0]] as const) {
    const p={...wearer,style,sex,hairTexture:texture};
    const levels:number[]=[];
    for(let groomingId=0;groomingId<grooming.length;groomingId++) {
      const g=comb(scalp,{...p,grooming:groomingId},0);
      const locks=g.locks.filter(l=>l.kind!=="wisp" && l.kind!=="stubble" && !l.fine);
      assert.ok(locks.length>8);
      levels.push(average(locks.map(l=>l.frizz)));
      assert.ok(locks.every(l=>l.rest.every(v=>Number.isFinite(v.lengthSq()))));
    }
    assert.ok(levels.every((f,i)=>!i || f>levels[i-1]!),"Finish at cut "+style);
  }
  assert.equal(hairOption("grooming",{...wearer,style:19}),false);
  assert.equal(hairOption("grooming",{...wearer,sex:1,style:1}),false);
  assert.equal(hairOption("grooming",{...wearer,surface:1}),false);
  assert.equal(hairOption("grooming",wearer),true);
});

it("fits the bob between the neck and the collar without pushing a pinned root into a fold",()=>{
  const shape=comb(scalp,wearer,1);
  const crown:HairShell={bone:"Head",a:new Vector3(0,1.665,.037),b:new Vector3(0,1.658,.071),
    radius:.09,occiput:true};
  const neck:HairShell={bone:"Neck",a:new Vector3(0,1.462,.008),b:new Vector3(0,1.557,.028),
    radius:.078,throat:.057};
  const full=[crown,neck];
  const shell=jawClearance(full,shape.locks);
  assert.equal(full.length,2);
  assert.equal(shell.find(s=>s.b===neck.b)!.radius,.057);
  assert.equal(shell.find(s=>s.a===neck.a)!.radius,.078);
  assert.equal(crown.radius,.09);
  assert.equal(neck.radius,.078);
});


it("cuts the straight and inverted bobs on an inclined line with a tucked edge",()=>{
  for(const [style,min,max] of [[11,.09,.21],[14,.38,.57],[15,.09,.21]] as const) {
    const {locks}=comb(scalp,{...wearer,sex:0,style},1);
    const tips=locks.filter(lock=>lock.kind==="fall" && !lock.fine).map(l=>l.rest.at(-1)!);
    const y=average(tips.map(p=>p.y)),z=average(tips.map(p=>p.z));
    const slope=average(tips.map(p=>(p.y-y)*(p.z-z)))/average(tips.map(p=>(p.z-z)**2));
    const error=Math.sqrt(average(tips.map(p=>(p.y-y-slope*(p.z-z))**2)));
    assert.ok(-slope>min && -slope<max,"Slope "+slope+" on cut "+style);
    assert.ok(error<.004,"Hem variation "+error+" on cut "+style);
    const front=tips.slice(0,Math.floor(.2*tips.length));
    const width=average(front.map(p=>Math.abs(p.x)));
    assert.ok(width>.051 && width<.069,"Jaw clearance on cut "+style);
  }
});

it("brushes the short crop forward from the crown and tapers the fringe at both temples",()=>{
  const {locks}=comb(scalp,{...wearer,sex:1,style:0},1);
  const top=locks.filter(l=>l.kind==="sweep" && !l.fine && l.rest[0]!.y>1.73);
  const direction=top.map(l=>l.rest.at(-1)!.z-l.rest[0]!.z);
  assert.ok(direction.filter(d=>d>0).length>.67*top.length);
  assert.ok(average(direction)>.008);
  const edge=top.filter(l=>l.rest.at(-1)!.z>.12);
  assert.ok(edge.filter(l=>l.rest[0]!.x<0).length>12);
  assert.ok(edge.filter(l=>l.rest[0]!.x>0).length>12);
});

it("keeps the twisted section anchored to the gathered hair through texture changes",()=>{
  const key=(point:Vector3)=>point.toArray().join("/");
  for(const style of [0,2]) for(const hairTexture of [0,1,2,3]) {
    const g=comb(scalp,{...wearer,sex:0,style,hairTexture},1);
    const twist=g.locks.filter(l=>l.kind==="knot");
    assert.ok(twist.length>20);
    const gather=new Set<string>();
    const radial=new Vector3();
    for(const l of g.locks) {
      if(l.kind!=="sweep" || l.pin!==g.steps) continue;
      for(const point of l.rest.slice(Math.floor(.82*g.steps))) gather.add(key(point));
      // Stay close to the skull until the comb lifts towards the tie.
      for(const point of l.rest.slice(1,Math.floor(.55*g.steps))) {
        radial.subVectors(point,scalpCenter).normalize();
        const below=scalp(Math.atan2(radial.x,radial.z),Math.acos(radial.y));
        const gap=radial.dot(point.clone().sub(below));
        assert.ok(gap>-.002 && gap<.014,"Scalp gap "+gap+" on cut "+style);
      }
    }
    for(const l of twist) assert.ok(gather.has(key(l.rest[0]!)));
  }
});

it("follows the forehead without folding short brushed locks back onto the crown",()=>{
  const a=new Vector3(),b=new Vector3();
  for(const density of [0,3]) {
    const {locks}=comb(scalp,{...wearer,face:4,style:0,sex:1,length:2,density},2);
    const edge:number[]=[];
    let measured=0,folds=0,coils=0;
    for(const {kind,fine,rest} of locks) {
      const tip=rest.at(-1)!;
      if(kind!=="sweep" || fine || tip.z<.12 || Math.abs(tip.x)>.06) continue;
      if(Math.abs(tip.x)<.03) edge.push(tip.y);
      measured++;
      let length=0;
      for(let i=1;i<rest.length;i++) {
        a.subVectors(rest[i]!,rest[i-1]!);
        length+=a.length();
        if(i>1 && a.dot(b)<0) folds++;
        b.copy(a);
      }
      if(tip.distanceTo(rest[0]!)<.5*length) coils++;
    }
    assert.ok(measured>100);
    edge.sort((x,y)=>x-y);
    // A heavy section poking below the cut reads as an isolated spot
    // when it crosses the skin. Fine hairs can extend past the edge.
    const spill=edge[Math.floor(edge.length*.1)]!-edge[0]!;
    assert.ok(spill<.003,"A strand hangs below the fringe by "+spill);
    assert.equal(folds,0);
    assert.ok(coils<.02*measured,"Tight coils in the fringe "+coils+"/"+measured);
  }
});
