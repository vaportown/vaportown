import assert from "node:assert/strict";
import { it } from "node:test";
import { Vector3 } from "three";
import { inertia } from "../../apps/web/src/npc/fitness-inertia.ts";
import { profile } from "../../apps/web/src/npc/roster.ts";

const base={...profile(0,0),softness:3,volume:3,definition:1};
const points=Array.from({length:96},(_,i)=>new Vector3(.05*Math.cos(i*Math.PI/48),.013*Math.sin(i*Math.PI/24),0));
const track=Array.from({length:6},()=>points);

it("keeps surface velocity continuous through the loop and every pose sample",()=>{
  const m=inertia(), h=1e-6;
  m.apply(base);
  const at=(t:number)=>{
    m.move(track,t,-1,1.22);
    return m.offsets[1]!.clone();
  };
  for(let i=0;i<96;i++) {
    const t=i/96;
    const left=at(t).sub(at(t-h)).divideScalar(h);
    const right=at(t+h).sub(at(t)).divideScalar(h);
    assert.ok(left.distanceTo(right)<.0001,"Velocity discontinuity at "+i);
  }
  const first=at(.234);
  at(.79);
  assert.ok(first.distanceTo(at(-.766))<1e-12);
});

it("allows localized bulk and muscle changes to alter response on the same skeleton",()=>{
  const m=inertia();
  const preview=(p:typeof base)=>{
    m.apply(p);
    m.move(undefined,0,.027);
    return m.offsets.map(v=>v.length());
  };
  const lean=preview({...base,adiposity:1}), full=preview({...base,adiposity:4});
  assert.ok(full[1]!>lean[1]! && full[2]!>lean[2]! && full[7]!>lean[7]!);
  const trained=preview({...base,adiposity:1,arms:3,calves:3});
  assert.ok(trained[7]!<lean[7]! && trained[9]!<lean[9]!);
  assert.equal(trained[1],lean[1]);
});

import { periodicSpring } from "../../apps/web/src/npc/fitness-oscillator.ts";

it("agrees with gravity equilibrium and the steady state of a sinusoidal drive",()=>{
  const mode={omega:20,decay:3.5},k=mode.omega**2+mode.decay**2;
  const duration=1.6, w=2*Math.PI/duration;
  const load=points.map((_,i)=>new Vector3(Math.sin(i*Math.PI/48),-9.80665,0));
  const sample=periodicSpring(load,mode,duration);
  const a=k-w*w,b=2*w*mode.decay;
  for(let i=-64;i<=200;i++) {
    const t=i/137;
    const point=sample(t,new Vector3());
    const expected=(a*Math.sin(2*Math.PI*t)-b*Math.cos(2*Math.PI*t))/(a*a+b*b);
    assert.ok(Math.abs(point.x-expected)<1.1e-6);
    assert.ok(Math.abs(point.y+9.80665/k)<1e-13);
    assert.equal(point.z,0);
  }
  const one=sample(.51,new Vector3());
  assert.ok(one.distanceTo(sample(1.51,new Vector3()))<1e-14);
  assert.throws(()=>periodicSpring(load,mode,-2),RangeError);
  load[0]!.z=Infinity;
  assert.throws(()=>periodicSpring(load,mode,duration),RangeError);
});

import { impactClock } from "../../apps/web/src/npc/fitness-impact.ts";

it("superposes impacts, seeks through recovery, and clears stale impulses",()=>{
  const c=impactClock(),m=inertia();
  m.apply(base);
  const at=()=>{
    m.move(undefined,0,c.active);
    return m.offsets[4]!.clone();
  };
  assert.equal(c.running,false);
  assert.throws(()=>c.strike(-1,1,0),RangeError);
  assert.throws(()=>c.strike(0,NaN,0),RangeError);
  c.strike(0,.44,.83);
  c.advance(.04);
  const up=at();
  assert.ok(up.y>0 && up.x===0 && up.z===0);
  c.strike(2,.75,.83);
  assert.deepEqual(up,at());
  c.advance(.024);
  const both=at();
  assert.ok(both.x<0 && both.y>0 && both.z===0);
  c.advance(2);
  assert.equal(c.running,false);
  assert.equal(at().length(),0);
  c.scrub(.024);
  c.advance(.1);
  assert.ok(at().distanceTo(both)<1e-12);
  c.clear();
  assert.equal(at().length(),0);
  for(let i=0;i<100;i++) c.strike(5,1.15,0);
  c.advance(.028);
  assert.ok(c.active.length<=6 && at().length()<=.022);
});

import { materialImpacts } from "../../apps/web/src/npc/fitness-impact.ts";
import { actorScale } from "../../apps/web/src/npc/fitness-physique.ts";
import { baseLoad } from "../../apps/web/src/npc/fitness-oscillator.ts";

it("preserves world-space impulse speed and gravity across display scales",()=>{
  const clock=impactClock();
  clock.strike(3,.75,0);
  const upright=points.map(()=>new Vector3(0,1,0));
  const load=upright.map(()=>new Vector3(0,-9.80665,0));
  for(const stature of [0,1,2]) {
    const p={...base,stature};
    const scale=new Vector3(...actorScale(p));
    const local=materialImpacts(scale);
    const start=local(clock.active)[0]!;
    const velocity=start.velocity.clone().multiply(scale);
    assert.ok(velocity.distanceTo(new Vector3(.75,0,0))<1e-13);
    clock.advance(.033);
    const next=local(clock.active)[0]!;
    assert.equal(start,next);
    assert.equal(next.age,clock.age);
    const a=baseLoad(upright,3.2,load,scale);
    assert.ok(a[0]!.multiply(scale).distanceTo(load[0]!)<1e-13);
  }
});
import { headImpactGain, impactAttenuation, impactTravel, panelImpactGain, probes } from "../../apps/web/src/npc/fitness-impact.ts";

it("delays and attenuates a localized impulse across the body and the garment",()=>{
  const m=inertia(),c=impactClock(),scale=new Vector3(1.1,.92,.92);
  m.apply(base);
  const convert=materialImpacts(scale);
  const sample=(age:number)=>{
    c.scrub(age);
    m.move(undefined,.38,convert(c.active));
    return m.offsets.map(v=>v.clone());
  };
  for(const target of [-1,1.5,probes.length+1,NaN]) {
    assert.throws(()=>c.strike(0,.44,.38,target),RangeError);
  }
  c.strike(0,.44,.38);
  const global=sample(.012);
  const origin=c.active[0]!;
  assert.equal(headImpactGain(origin),1);
  assert.equal(panelImpactGain(origin,.13,.5),1);
  for(const [i,p] of probes.entries()) {
    c.clear();
    c.strike(0,.44,.38,i+1);
    const event=convert(c.active)[0]!;
    assert.equal(event.target,i+1);
    assert.ok(headImpactGain(event)<1);
    const early=sample(.012);
    assert.ok(early[p.left]!.length()>0 && early[p.left]!.distanceTo(global[p.left]!)<1e-12);
    for(const [j,v] of early.entries()) {
      if(j!==p.left && j!==p.right) assert.equal(v.length(),0);
    }
    const far=p.left===0 ? 9 : 0;
    const distance=impactTravel(event,far);
    assert.ok(distance>.16 && impactAttenuation(distance)<.4);
    const after=sample(distance/6.8+.022);
    assert.ok(after[far]!.length()>0);
    assert.ok(sample(1.6).every(v=>v.length()===0));
    assert.deepEqual(sample(distance/6.8+.022),after);
    const x=p.branch ? .28 : .12;
    assert.equal(panelImpactGain(event,x,p.y),1);
    assert.equal(panelImpactGain(event,-x,p.y),1);
    assert.ok(panelImpactGain(event,x,p.y-.45)<.1);
  }
});
