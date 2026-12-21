import assert from "node:assert/strict";
import { it } from "node:test";
import { Vector3 } from "three";
import { coupledStep, periodicPair, periodicTissue, tissueStep } from "../../apps/web/src/npc/fitness-dynamics.ts";
import { dynamics, inertia, textileTies } from "../../apps/web/src/npc/fitness-inertia.ts";
import { profile } from "../../apps/web/src/npc/roster.ts";

const wearer={...profile(0,0),softness:3,damping:1,sex:0,volume:3,definition:1,adiposity:4,
  top:2,bottom:2,hips:3,chest:3,support:3};
const springs=dynamics(wearer),panels=textileTies(wearer,springs);
const dyad=(a:Vector3,k:Vector3)=>a.dot(a.clone().multiply(k));

it("balances work and dissipation on both sides of a fitted panel",()=>{
  assert.equal(panels.length,2);
  for(const {left,tie} of panels) {
    const h=.005;
    const step=coupledStep(springs[left]!,h,tie);
    const a=new Vector3(.021,.014,-.02),b=new Vector3(-.009,-.028,.01);
    const v=new Vector3(.72,.07,-.26),w=new Vector3(-.11,.31,.39);
    const l=new Vector3(-.19,-9.8,.87),r=new Vector3(5,-2.2,.01);
    const energy=()=>.5*(v.lengthSq()+w.lengthSq()+dyad(a,step.linear)+dyad(b,step.linear)
      +dyad(a.clone().sub(b),tie.linear))+.25*step.hardening*(a.lengthSq()**2+b.lengthSq()**2);
    for(let i=0;i<360;i++) {
      if(i===32) {l.setScalar(0);r.setScalar(0);}
      const before=energy(),ra=a.lengthSq(),rb=b.lengthSq(),u=v.clone(),z=w.clone();
      step.advance(a,v,b,w,l,r);
      u.lerp(v,.5);z.lerp(w,.5);
      const work=h*(u.dot(l)+z.dot(r));
      const heat=2*h*(dyad(u,step.drag)+dyad(z,step.drag)+dyad(u.clone().sub(z),tie.drag)
        +.5*step.viscosity*((ra+a.lengthSq())*u.lengthSq()+(rb+b.lengthSq())*z.lengthSq()));
      assert.ok(heat>=0 && Math.abs(energy()+heat-work-before)<1e-10);
    }
    assert.ok(energy()<.00001);
  }
});

it("leaves common motion free and transfers a differential load reciprocally",()=>{
  const {left,tie}=panels[0]!,region=springs[left]!,h=.004;
  const single=tissueStep(region,h),pair=coupledStep(region,h,tie);
  const a=new Vector3(.01,-.026,-.003),v=new Vector3(.28,.63,-.61);
  const b=a.clone(),w=v.clone(),x=a.clone(),y=v.clone(),g=new Vector3(.2,-9.8,.1);
  for(let i=0;i<180;i++) {
    single.advance(x,y,g);
    pair.advance(a,v,b,w,g,g);
    assert.ok(a.distanceTo(x)<1e-10 && b.distanceTo(a)<1e-12);
  }
  const zero=Array.from({length:96},()=>new Vector3());
  const load=zero.map(()=>new Vector3(1,-4,2));
  const [from,to]=periodicPair(load,zero,region,tie,1.2);
  const [other,opposite]=periodicPair(zero,load,region,tie,1.2);
  const free=periodicTissue(load,region,1.2)(0,x);
  const moved=from!(.2,a),carried=to!(.2,b);
  assert.ok(carried.dot(load[0]!)>0 && moved.length()<free.length());
  assert.ok(other!(.2,v).distanceTo(carried)<1e-10);
  assert.ok(opposite!(.2,w).distanceTo(moved)<1e-10);
  assert.throws(()=>periodicPair(load,[],region,tie,1.2),RangeError);
});

it("changes differential strain with the material while retaining velocity across the loop",()=>{
  const m=inertia(),path=Array.from({length:11},(_,i)=>
    Array.from({length:96},(_,k)=>{
      const t=k*Math.PI/48;
      return new Vector3((i===0 ? 1 : -1)*.064*Math.cos(t),.031*Math.cos(2*t),.041*Math.sin(t));
    }));
  const strain=(fabric:number,support:number)=>{
    m.apply({...wearer,fabric,support});
    const at=(t:number)=>{
      m.move(path,t,[],1.17);
      return m.offsets[0]!.clone().sub(m.offsets[6]!);
    };
    const h=1e-6,past=at(-h),center=at(0),after=at(h);
    assert.ok(past.add(after).addScaledVector(center,-2).length()/h<.0002);
    assert.ok(center.distanceTo(at(1))<1e-10);
    return center.length();
  };
  assert.ok(strain(0,3)<strain(0,1));
  assert.ok(Math.abs(strain(0,2)-strain(1,2))>1e-7);
});

it("keeps the two sides energy balanced under unequal support and changes the supported rebound",()=>{
  const {left,tie}=panels[1]!,region=springs[left]!;
  const h=.005,step=coupledStep(region,h,tie);
  const k=region.primary.omega**2+region.primary.decay**2;
  const a=new Vector3(.021,.014,-.02),b=new Vector3(-.009,-.028,.01);
  const v=new Vector3(.72,.07,-.26),w=new Vector3(-.11,.31,.39),zero=new Vector3();
  const support=.37;
  const energy=()=>.5*(v.lengthSq()+w.lengthSq()+dyad(a,step.linear)+dyad(b,step.linear)
    +support*k*a.lengthSq()+dyad(a.clone().sub(b),tie.linear))
    +.25*step.hardening*(a.lengthSq()**2+b.lengthSq()**2);
  for(let i=0;i<100;i++) {
    const initial=energy(),ra=a.lengthSq(),rb=b.lengthSq(),u=v.clone(),z=w.clone();
    step.advance(a,v,b,w,zero,zero,support,0);
    u.lerp(v,.5);z.lerp(w,.5);
    const dissipated=2*h*(dyad(u,step.drag)+dyad(z,step.drag)+dyad(u.clone().sub(z),tie.drag)
      +.5*support*Math.sqrt(k)*u.lengthSq()
      +.5*step.viscosity*((ra+a.lengthSq())*u.lengthSq()+(rb+b.lengthSq())*z.lengthSq()));
    assert.ok(dissipated>=0 && Math.abs(energy()+dissipated-initial)<1e-10);
  }

  const knots=Array.from({length:96},(_,i)=>new Vector3(0,8*Math.cos(i*Math.PI/24),0));
  const raised=knots.map(()=>0),stance=knots.map(()=>support);
  const [l,r]=periodicPair(knots,knots,region,tie,1.2,stance,raised);
  const [m,n]=periodicPair(knots,knots,region,tie,1.2,raised,stance);
  let gap=0;
  for(const t of [0,.16,.78,.233,.16,1]) {
    l!(t,a);r!(t,b);
    assert.ok(m!(t,v).distanceTo(b)<1e-10 && n!(t,w).distanceTo(a)<1e-10);
    gap=Math.max(gap,a.distanceTo(b));
  }
  assert.ok(gap>.0005);
  assert.throws(()=>periodicPair(knots,knots,region,tie,1.2,[-1],raised),RangeError);
  assert.throws(()=>periodicTissue(knots,region,1.2,stance.map(()=>NaN)),RangeError);
});
