import assert from "node:assert/strict";
import { it } from "node:test";
import { BufferGeometry, Float32BufferAttribute, SkinnedMesh } from "three";
import { skinPatch } from "../../apps/web/src/npc/fitness-surface.ts";

it("can refine a hand for the first time at lip contact and switch the portrait off independently",()=>{
  for(const portrait of [true,false]) {
    // Three independent triangles stand in for the body, hand and face.
    const g=new BufferGeometry().setIndex([0,1,2,3,4,5,6,7,8]);
    g.setAttribute("position",new Float32BufferAttribute(
      [0,0,0,1,0,0,0,1,0, 0,2,0,1,2,0,0,3,0, 0,4,0,1,4,0,0,5,0],3));
    for(const name of ["uv","skinIndex","skinWeight","headRest"])
      g.setAttribute(name,new Float32BufferAttribute(new Float32Array(36),4));
    const mesh=new SkinnedMesh(g);
    const face=skinPatch(mesh,(_,i)=>i>=6);
    face.show(portrait);
    const hand=skinPatch(mesh,(_,i)=>i>=3 && i<6,undefined,true);
    hand.show(false);
    for(const close of [portrait,!portrait,portrait]) for(const detailed of [true,false,true]) {
      face.show(close);
      if(detailed) hand.show(true);
      const {start,count}=g.drawRange;
      assert.deepEqual([...g.index!.array.slice(start,start+count)],[
        ...(detailed ? [] : [3,4,5]),0,1,2,...(close ? [] : [6,7,8]),
      ]);
    }
  }
});
