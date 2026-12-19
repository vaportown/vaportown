import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Mesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { bindStructure, volume } from "../../apps/web/src/npc/muscle.ts";

it("measures a known tetrahedron independently of translation",()=>{
  const p=new Float32Array([2,3,4,3,3,4,2,4,4,2,3,5]);
  assert.equal(volume(p,[0,2,1,0,1,3,0,3,2,1,2,3]),1/6);
});

it("preserves bone lengths, bounds volume error and restores the exact atlas pose",async()=>{
  const nodes=new Map<string,Mesh>();
  for(const region of ["legs","feet"]) {
    const file=readFileSync(new URL(`../../apps/web/public/npc/${region}.bin`,import.meta.url));
    const bytes=Uint8Array.from(gunzipSync(file)).buffer;
    const {scene}=await new GLTFLoader().parseAsync(bytes,"");
    scene.updateMatrixWorld(true);
    for(const n of scene.children) {
      assert.ok(n instanceof Mesh);
      if(!nodes.has(n.name)) nodes.set(n.name,n);
    }
  }
  let closed=0, open=0, worst=0, triangles=0;
  for(const node of nodes.values()) {
    const b=bindStructure(node);
    const g=b.geometry;
    triangles+=g.index!.count/3;
    const p=g.getAttribute("position");
    const rest=p.array.slice();
    const v=b.restVolume();
    if(b.muscle) {
      if(v) closed++; else open++;
    }
    const world=(i:number)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(b.transform);
    const length=()=>world(0).distanceTo(world(p.count-1));
    const before=length();
    const origin=world(0);
    if (b.muscle && b.name==="Vastus medialis") {
      b.update(0,0);
      const center=new Vector3().fromBufferAttribute(p,0);
      const normal=new Vector3().fromBufferAttribute(g.getAttribute("normal"),0);
      b.probe(center,normal);
      b.update(0,0,.004);
      const moved=new Vector3().fromBufferAttribute(p,0).sub(center);
      assert.ok(moved.dot(normal)<-.002,"surface follows the inward pressure");
      assert.ok(Math.abs(b.currentVolume()/v-1)<.001);
      b.update(0,0);
      assert.deepEqual(p.array,rest);
    }
    for(const angle of [0,18,34,51,65]) for(const strength of [0,.5,1]) {
      b.update(angle,strength);
      if(v) worst=Math.max(worst,Math.abs(b.currentVolume()/v-1));
      if(b.kind==="bone") assert.ok(Math.abs(before-length())<1e-6);
      if(b.name==="Tibia" && angle===65) assert.ok(origin.distanceTo(world(0))>.01);
      assert.ok(Number.isFinite(g.boundingSphere!.radius));
    }
    b.update(NaN,NaN);
    assert.deepEqual(p.array,rest);
  }
  console.log({nodes:nodes.size,triangles,closed,open,worst});
  assert.equal(closed,100);
  assert.equal(open,12);
  assert.ok(worst<.001);
});
