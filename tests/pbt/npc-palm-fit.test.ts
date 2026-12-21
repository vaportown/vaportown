import assert from "node:assert/strict";
import { it } from "node:test";
import { Vector3 } from "three";
import { lapMap, LegSection } from "../../apps/web/src/npc/fitness-hand-support.ts";
import { palmFit, digitFit, padLever } from "../../apps/web/src/npc/fitness-palm-fit.ts";

it("keeps a mirrored, tilted thigh and a folded edge in the same contact space",()=>{
  const map=lapMap(),p=new Vector3();
  for(const side of [0,1]) {
    const leg=new LegSection(side);
    const knee=new Vector3(.16*leg.side,.3,.24);
    leg.begin(knee,new Vector3(knee.x,.42,-.16));
    const inverse=leg.space.clone().invert();
    const sample=(x:number,y:number,z:number)=>leg.project(new Vector3(x,y,z).applyMatrix4(inverse));
    const a=sample(-.055,.092,-.21),b=sample(.055,.114,-.21),c=sample(0,.103,0);
    const high=sample(0,.117,-.06),low=sample(-.05,.107,-.18),far=sample(.05,.127,-.18);
    leg.face(high,far,low);
    leg.face(low,low,far);
    leg.face(c,b,a);
    leg.finish(map);
    const h=leg.at(.012,-.12);
    assert.ok(Math.abs(h-.1194)<1e-6);
    // Compare a vertex's shader address and 16-bit decoding with CPU bilinear lookup.
    p.set(.012,h,-.12).applyMatrix4(inverse).applyMatrix4(map.surface[side]!);
    const {width,height}=map.map.image;
    const x=Math.floor(p.x*width),z=Math.floor(p.z*height);
    assert.equal(Number(z>=height/2),side);
    const i=4*(x+z*width);
    const code=map.height[i]!*256+map.height[i+1]!;
    assert.ok(Math.abs(p.y-(code*.512/65535-.128))<.000004);
    leg.press(map,new Vector3(.012,h,-.12),.011);
    assert.ok(map.height[i+2]!>245);
    leg.begin(knee,new Vector3(knee.x,.42,-.16));
    leg.face(a,b,c);
    leg.finish(map);
    assert.ok(Math.abs(leg.at(.012,-.12)-.1054)<1e-6);
    assert.equal(map.height[i+2],0);
  }
});

it("reseats the palm after an empty frame and bends a free fingertip down to the surface",()=>{
  const leg=new LegSection(0),pads:Vector3[]=[];
  const anchor=new Vector3(.044,.5,-.33);
  for(let i=0;i<8;i++) for(let j=0;j<11;j++) pads.push(new Vector3(.008*i-.028,-.019,.023+.007*j));
  leg.chart.fill(-1);
  assert.equal(palmFit(leg,pads,anchor,.57),undefined);
  leg.chart.fill(.103);
  const fit=palmFit(leg,pads,anchor,.57)!;
  const gaps=pads.map(p=>p.clone().applyQuaternion(fit.q).y+fit.p.y-.103);
  assert.ok(Math.abs(Math.min(...gaps))<.0006);
  assert.ok(Math.max(...gaps)<.003);
  assert.ok(anchor.distanceTo(fit.p)<.57);
  const joints=[.082,.126,.15].map(z=>new Vector3(0,-.002,z));
  const p=new Vector3(0,-.008,.174);
  const tip=padLever(p,joints,[0,0,1],2.8);
  const turns=digitFit(leg,fit,[tip],false);
  const contact=tip.root.clone();
  for(let i=0;i<3;i++) contact.add(tip.levers[i]!.clone().applyQuaternion(turns[i]!));
  contact.applyQuaternion(fit.q).add(fit.p);
  assert.ok(Math.abs(contact.y-leg.at(contact.x,contact.z))<.0006);
  assert.ok(turns.every(q=>q.x>0));
});


it("resolves a subpixel crest from either triangle order without raising a distant pad",()=>{
  const left=new LegSection(0),map=lapMap();
  function sample(reverse:boolean) {
    left.begin(new Vector3(),new Vector3(0,0,-.4));
    left.chart.fill(.1);
    const a=new Vector3(.002,.101,-.102);
    const b=new Vector3(.003,.1013,-.103);
    for(const p of reverse ? [a,b] : [b,a]) left.project(p,true);
    left.finish(map);
    assert.ok(left.at(.002,-.102)>=.100999);
    assert.ok(left.at(.003,-.103)>=.101299);
    assert.ok(Math.abs(left.at(.01,-.102)-.1)<1e-7);
    return map.height.slice();
  }
  assert.deepEqual(sample(false),sample(true));
});
