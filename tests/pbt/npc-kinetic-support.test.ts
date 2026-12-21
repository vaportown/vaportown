import assert from "node:assert/strict";
import { it } from "node:test";
import { Vector3 } from "three";
import { bodyKey } from "../../apps/web/src/npc/fitness-physique.ts";
import { dynamics, inertia, textileTies } from "../../apps/web/src/npc/fitness-inertia.ts";
import { firstBra, supportLevel } from "../../apps/web/src/npc/fitness-underwear.ts";
import { trackerTop } from "../../apps/web/src/npc/fitness-patterns.ts";
import { profile, type Profile } from "../../apps/web/src/npc/roster.ts";

const shirt:Profile={...profile(0,0),sex:0,top:11,bottom:7,bra:0,support:0,ease:0,fabric:0,
  chest:3,adiposity:3,softness:3,damping:0,surface:0};
function response(p:Profile) {
  const springs=dynamics(p);
  return {upper:springs[0]!,cross:textileTies(p,springs).find(t=>t.left===0)?.tie};
}

it("keeps foundation support independent of the outer material and inactive in a diagram",()=>{
  const original=response(shirt);
  assert.ok(original.cross);
  for(const top of [0,7,11,13,15,18])for(const fabric of [2,18,22]) {
    assert.deepEqual(response({...shirt,top,fabric,bra:1}),original);
  }
  for(const top of [2,trackerTop,firstBra,firstBra+2]) {
    const visible={...shirt,top};
    assert.deepEqual(response({...visible,bra:6}),response(visible));
    assert.notDeepEqual(response({...visible,fabric:22}).cross,response(visible).cross);
  }
  for(const support of [1,2,3]) {
    assert.deepEqual(response({...shirt,bra:2,support}),response({...shirt,bra:3,support}));
    assert.deepEqual(response({...shirt,bra:3,support}).upper,response({...shirt,top:firstBra,support}).upper);
  }
  assert.notEqual(bodyKey(shirt),bodyKey({...shirt,bra:3}));
  for(const state of [{sex:1},{surface:1}]) {
    const a={...shirt,...state},b={...a,bra:3};
    assert.deepEqual(response(a),response(b));
    assert.equal(response(a).cross,undefined);
    assert.equal(bodyKey(a),bodyKey(b));
  }
  assert.equal(response({...shirt,bra:6}).cross,undefined);
});

it("changes chest restraint and damping through gait and a transient without changing abdominal motion",()=>{
  const sine=(i:number,n:number)=>Math.sin(2*Math.PI*i/n);
  const path=Array.from({length:7},(_,k)=>Array.from({length:96},(_,i)=>
    new Vector3((k===6?-.008:.008)*sine(i+24,96),.027*sine(i,48),.009*sine(i,96))));
  const sample=(bra:number)=>{
    const p={...shirt,bra},field=inertia();
    field.apply(p);
    const travel:number[]=[],gut:number[]=[];
    for(let j=0;j<96;j++) {
      field.move(path,j/96,-1,.8);
      travel.push(field.offsets[0]!.y);
      gut.push(field.offsets[1]!.y);
    }
    field.move(path,1,-1,.8);
    assert.ok(Math.abs(field.offsets[0]!.y-travel[0]!)<1e-10);
    field.move(undefined,0,.061);
    const lift=field.offsets[0]!.y;
    const {upper,cross}=response(p);
    return {range:Math.max(...travel)-Math.min(...travel),gut,lift,level:supportLevel(p),
      decay:upper.primary.decay,bond:cross?.linear.y??0};
  };
  const levels=[6,2,1,5,3].map(sample);
  for(let i=1;i<levels.length;i++) {
    const low=levels[i-1]!,high=levels[i]!;
    assert.ok(high.level>low.level && high.decay>low.decay && high.bond>low.bond);
    assert.ok(high.lift<low.lift && high.range<low.range);
    assert.deepEqual(high.gut,low.gut);
  }
  const loose=levels[0]!,firm=levels.at(-1)!;
  assert.ok(firm.range>.004 && firm.range<.85*loose.range);
  assert.ok(firm.lift>.002 && firm.lift<.76*loose.lift);
});
