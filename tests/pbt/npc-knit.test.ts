import { strict as assert } from "node:assert";
import { it } from "node:test";
import { BufferAttribute, BufferGeometry, Vector3 } from "three";
import { bindingDepth } from "../../apps/web/src/npc/fitness-binding-contact.ts";
import { cutPanel } from "../../apps/web/src/npc/fitness-activewear.ts";
import { knitMesh } from "../../apps/web/src/npc/fitness-knit-mesh.ts";

function fabric(points:number[][],faces:number[]) {
  return new BufferGeometry().setIndex(faces).setAttribute("position",new BufferAttribute(
    new Float32Array(points.flat()),3));
}

it("seats a folded binding over a ridge between two clear end points",()=>{
  // The tips of this local skin strip form a shallow roof in the
  // middle of an otherwise flat edge. No vertex starts inside the skin.
  const g=fabric([
    [0,1.23,.120],[.005,1.23,.120],[0,1.235,.120],[.005,1.235,.120],
  ],[0,1,3,0,3,2]);
  const panel=cutPanel([g],true),cloth=knitMesh(panel);
  const skin=fabric([
    [0,1.23,.120],[.005,1.23,.120],[0,1.235,.120],[.005,1.235,.120],
    [.0021,1.229,.12046],[.0021,1.231,.12046],
  ],[0,4,5,5,4,1,0,5,2,1,3,5,2,5,3]);
  const binding=bindingDepth(panel,cloth,[skin]);
  const p=new BufferAttribute(new Float32Array(cloth.points.length*3),3);
  const normals=cloth.points.map(()=>new Vector3(0,0,1));
  const turn=new Float32Array(p.count);
  for(const [i] of cloth.edges) {
    const v=cloth.points[i]!.clone();
    v.z+=.00265;
    turn[i]=binding.depth(i,v,normals[i]!,.00265);
    p.setXYZ(i,v.x,v.y,v.z-turn[i]!);
    assert.ok(p.getZ(i)>.1201 && p.getZ(i)<.12025);
  }
  binding.seat(p,i=>i,normals,turn);
  for(const [i] of cloth.edges) {
    if(p.getY(i)<1.231) assert.ok(p.getZ(i)>.12050 && p.getZ(i)<.12057);
    else assert.ok(p.getZ(i)<.12025);
  }
});

it("shares subdivided knit edges across long and short faces without altering the fitted cut",()=>{
  const g=fabric([
    [0,1.24,.15],[.022,1.24,.15],[0,1.251,.15],[.022,1.255,.15],
    [.026,1.24,.15],[.027,1.255,.15],
  ],[0,1,3,0,3,2,1,4,5,1,5,3]);
  const panel=cutPanel([g],true);
  const {points,indices,splits,edges,ring}=knitMesh(panel);
  assert.equal(panel.points.length,6);
  assert.ok(splits.length>6);
  const boundary=new Map(edges);
  const counts=new Map<number,number>();
  for(let i=0;i<indices.length;i+=3) {
    const a=points[indices[i]!]!,b=points[indices[i+1]!]!,c=points[indices[i+2]!]!;
    assert.ok(b.clone().sub(a).cross(c.clone().sub(a)).z>0);
    for(let k=0;k<3;k++) {
      const u=indices[i+k]!,v=indices[i+(k+1)%3]!;
      const id=Math.min(u,v)*points.length+Math.max(u,v);
      assert.ok(ring[u]!.has(v) && ring[v]!.has(u));
      counts.set(id,(counts.get(id)??0)+1);
    }
  }
  for(const [key,n] of counts) {
    const a=Math.floor(key/points.length),b=key%points.length;
    const rim=boundary.get(a)===b || boundary.get(b)===a;
    assert.equal(n,rim ? 1 : 2);
    assert.ok(points[a]!.distanceTo(points[b]!)<(rim ? .0066 : .011));
  }
  assert.equal(points.length-counts.size+indices.length/3,1);
});
