import assert from "node:assert/strict";
import { it } from "node:test";
import { Bone, BufferGeometry, Float32BufferAttribute, Quaternion, Skeleton, SkinnedMesh, Vector3 } from "three";
import { flexionLines, flexLoad, foldProfile, palmStation } from "../../apps/web/src/npc/fitness-hand-folds.ts";
import { handPalette, handPoint } from "../../apps/web/src/npc/fitness-hand-rig.ts";

it("registers transverse and digital folds in millimetres across all four metacarpals",()=>{
  // MCP chart and joint lengths measured independently in bind space.
  const y=[-26.28,0,19.53,38.16],u=[104.04,103.04,97.25,87.82];
  const proximal=[26.08,34.2,30.14,21.55],middle=[23.36,27.86,25.02,15.74];
  for(let j=0;j<4;j++) {
    const distal=u[j]!-palmStation.distal(y[j]!);
    const first=u[j]!-palmStation.proximal(y[j]!);
    assert.ok(distal>=6.8 && distal<=10.3 && first>=9.1 && first<=22.1);
    const [a,b,c]=flexionLines[j+1]!;
    assert.ok(a*proximal[j]!>=14 && a*proximal[j]!<=20);
    assert.ok((1-b)*proximal[j]!>=2 && (1-b)*proximal[j]!<=3);
    assert.ok((2-c)*middle[j]!>=7 && (2-c)*middle[j]!<=8);
  }
  assert.ok(palmStation.thenar(92)<-28 && Math.abs(palmStation.thenar(0))<2);
  const fold=foldProfile();
  const station=palmStation.distal(15);
  fold.sample(station,15,-13,-.4,0,3,1,0);
  const valley=fold.depth;
  fold.sample(station+4.74,15,-13,-.4,0,3,1,0);
  assert.ok(valley<-.11 && fold.depth>valley+.19);
  fold.sample(42,-20,-16,-.4,0,0,1,0);
  assert.ok(fold.pressure>1);
  // Do not inflate the web between the fourth and fifth digits.
  fold.sample(95,32,-6,.18,-1.97,4,.09,.68);
  assert.equal(fold.pressure,0);
});

it("samples the same rotating shaft as the dual-quaternion surface, including flexion height",()=>{
  const g=new BufferGeometry();
  const attr=(key:string,a:number[])=>g.setAttribute(key,new Float32BufferAttribute(a,a.length));
  attr("position",[.013,.011,0]);
  attr("normal",[0,1,0]);
  attr("skinIndex",[0,1,0,0]);
  attr("skinWeight",[.5,.5,0,0]);
  attr("phalange",[1,0,.7,1]);
  attr("volar",[0,1,.8,.001]);
  const skin=new SkinnedMesh(g),root=new Bone(),child=new Bone();
  root.add(child);skin.add(root);
  skin.updateMatrixWorld(true);
  skin.bind(new Skeleton([root,child]));
  const bend=Array.from({length:10},(_,j)=>new Vector3().setScalar(j===1 ? .75 : 0));
  const frame=handPalette(skin,g,bend);
  const sample=handPoint(skin);
  assert.ok(flexLoad(bend,0)>.19 && flexLoad(bend,1)===0);
  const axis=new Vector3(0,0,1),point=new Vector3(.013,.01175,0),actual=new Vector3();
  for(const angle of [1.45,-.63,2.12,0,1.45]) {
    child.quaternion.setFromAxisAngle(axis,angle);
    skin.updateMatrixWorld(true);
    frame.sample();
    const linear=point.clone().lerp(point.clone().applyQuaternion(child.quaternion),.5);
    const rigid=point.clone().applyQuaternion(new Quaternion().setFromAxisAngle(axis,angle*.5));
    const expected=linear.lerp(rigid,.8);
    assert.ok(sample(0,actual).distanceTo(expected)<1.e-7);
  }
});
