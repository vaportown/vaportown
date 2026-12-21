import assert from "node:assert/strict";
import { it } from "node:test";
import { bindShoulders } from "../../apps/web/src/npc/pose.ts";
import { Bone, Skeleton, BufferAttribute, BufferGeometry, Object3D, SkinnedMesh, Vector3 } from "three";
import { bindArms, flexor } from "../../apps/web/src/npc/arm.ts";

it("preserves the flexor proxy volume through the supported curl", () => {
  const origin = new Vector3(0, .26, 0);
  for (let angle = 0; angle <= 115; angle++) {
    const a = angle * Math.PI / 180;
    const state = flexor(origin, new Vector3(), new Vector3(0, -.25 * Math.cos(a), .25 * Math.sin(a)));
    assert.ok(Math.abs(state.length * state.scale ** 2 - state.restLength) < 1e-9);
    assert.ok(state.expansion >= 0 && state.expansion < .008);
  }
});

it("binds a differently sampled sleeve without changing the skin and returns exactly to rest", () => {
  const root = new Object3D();
  for (const sign of [-1, 1]) {
    for (const [i, name] of ["Arm", "ForeArm", "Hand"].entries()) {
      const bone = new Object3D();
      bone.name = (sign > 0 ? "Left" : "Right") + name;
      bone.position.set(sign * .26, 1.4 - i * .25, 0);
      root.add(bone);
    }
  }
  function layer(z: number, count: number) {
    const geometry = new BufferGeometry();
    const position = new BufferAttribute(new Float32Array(count * 3), 3);
    const normal = new BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) {
      position.setXYZ(i, .26, 1.275 + i * .01, z);
      normal.setXYZ(i, 0, 0, 1);
    }
    geometry.setAttribute("position", position);
    geometry.setAttribute("normal", normal);
    return [new SkinnedMesh(geometry), position.clone()] as const;
  }
  const skin = layer(.045, 1);
  const sleeve = layer(.048, 5);
  const alone = bindArms(root, new Map([skin]));
  const together = bindArms(root, new Map([skin, sleeve]));
  const rest = skin[1].getZ(0);
  const gap = sleeve[1].getZ(0) - rest;
  const hand = root.getObjectByName("LeftHand")!;
  hand.position.set(.26, 1.15, .25);
  alone();
  const flexed = skin[1].getZ(0);
  assert.ok(flexed > rest);
  together();
  assert.equal(skin[1].getZ(0), flexed);
  assert.ok(Math.abs(sleeve[1].getZ(0) - flexed - gap) < 1e-7);
  hand.position.set(.26, .9, 0);
  together();
  assert.equal(skin[1].getZ(0), rest);
});

it("transfers the rib weights into the shoulder across the whole lower fold",()=>{
  const bones=["Spine1","Spine2","Neck","LeftShoulder","LeftArm","RightShoulder","RightArm"].map(name=>{
    const b=new Bone();
    b.name=name;
    return b;
  });
  const points:number[]=[],indices:number[]=[],weights:number[]=[];
  for(const side of [-1,1]) for(let mm=1120;mm<=1234;mm+=2) {
    points.push(side*.11,mm/1000,.158);
    indices.push(0,1,2,3);
    weights.push(.31,.69,0,0);
  }
  const g=new BufferGeometry();
  g.setAttribute("position",new BufferAttribute(new Float32Array(points),3));
  g.setAttribute("skinIndex",new BufferAttribute(new Uint16Array(indices),4));
  g.setAttribute("skinWeight",new BufferAttribute(new Float32Array(weights),4));
  const mesh=new SkinnedMesh(g);
  mesh.bind(new Skeleton(bones));
  bindShoulders(mesh);
  const joints=g.getAttribute("skinIndex"),mass=g.getAttribute("skinWeight");
  let previous=.69;
  for(let i=0;i<mass.count;i++) {
    let total=0,ribs=0;
    for(let j=0;j<4;j++) {
      const w=mass.getComponent(i,j);
      total+=w;
      if(joints.getComponent(i,j)===1) ribs+=w;
    }
    assert.ok(Math.abs(1-total)<1.e-6);
    if(i%58===0) previous=.69;
    assert.ok(Math.abs(ribs-previous)<.012,`Weight jump on row ${i}`);
    previous=ribs;
    if(i%58===57) assert.ok(ribs>.995);
  }
});
