import assert from "node:assert/strict";
import { it } from "node:test";
import * as T from "three";
import { profile } from "../../apps/web/src/npc/roster.ts";
import { partyItem } from "../../apps/web/src/npc/fitness-kinetic-party.ts";
import { partyTone } from "../../apps/web/src/npc/fitness-kinetic-party-color.ts";
import { handItems } from "../../apps/web/src/npc/fitness-activity.ts";
import type { MouthState } from "../../apps/web/src/npc/fitness-kinetic-mouth.ts";

const state=(kind:number,phase=0):MouthState=>({
  kind,phase,side:1,reach:0,grip:1,contact:0,attention:0,jaw:0,inhale:0,
  exhale:0,chewing:0,lip:new T.Vector3(),prop:new T.Matrix4().makeRotationX(.49).setPosition(.28,1.17,.26),
});

it("rotates the fan around its pivot without stretching the pleats and keeps the same shape on seek",()=>{
  const p={...profile(0,0),fanOpen:1};
  for(let leaf=0;leaf<4;leaf++) {
    const fan=partyItem(8,leaf);
    const silk=fan.group.getObjectByName("Pleated leaf") as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>;
    const uv=silk.geometry.getAttribute("uv");
    const xyz=silk.geometry.getAttribute("position");
    const normal=silk.geometry.getAttribute("normal"),indices=silk.geometry.index!;
    const edges=new Float64Array(indices.count);
    const a=new T.Vector3(),b=a.clone(),c=a.clone(),n=a.clone();
    for(const t of [0,.19,.46,.88,.99,.23,1]) {
      const s=state(8,t);
      fan.update(s,p);
      assert.ok(s.prop.equals(fan.group.matrix));
      const bounds=new T.Box3().setFromBufferAttribute(xyz as T.BufferAttribute);
      const width=bounds.max.x-bounds.min.x;
      if(t===0 || t===1)assert.ok(width<.039);
      if(t===.46)assert.ok(width>.36);
      for(let j=0;j<indices.count;j++) {
        const i=indices.getX(j),k=indices.getX(3*Math.floor(j/3)+(j+1)%3);
        const d=a.fromBufferAttribute(xyz,i).distanceTo(b.fromBufferAttribute(xyz,k));
        if(t===0)edges[j]=d;
        assert.ok(Math.abs(d-edges[j]!)<1e-7);
        if(j%3===0) {
          c.fromBufferAttribute(xyz,indices.getX(j+2));
          n.crossVectors(b.sub(a),c.sub(a)).normalize();
          assert.ok(n.dot(a.fromBufferAttribute(normal,i))>.99999);
        }
      }
    }
    assert.equal(uv.count,xyz.count);
    const rgba=silk.material.map!.image.data as Uint8Array;
    const holes=rgba.filter((v,i)=>i%4===3 && !v).length;
    if(leaf===1 || leaf===2)assert.ok(holes>500 && holes<110000);
    else assert.equal(holes,0);
    p.fanOpen=0;
    fan.update(state(8,.34),p);
    const first=xyz.array.slice();
    fan.update(state(8,.78),p);
    assert.notDeepEqual(first,xyz.array);
    fan.update(state(8,.34),p);
    assert.deepEqual(first,xyz.array);
    p.fanOpen=1;
    fan.dispose();
  }
});

it("pulses both wrist and hand lights in phase and releases replaced articles and textures",()=>{
  for(let color=0;color<8;color++)for(let pulse=0;pulse<4;pulse++) {
    const tint=partyTone(color,pulse,0,0);
    assert.equal(partyTone(color,pulse,1,0),tint);
    assert.equal(partyTone(color,pulse,0,1),tint);
    assert.ok(Number.isInteger(tint) && tint>0 && tint<0x1000000);
  }
  const g=new T.Group(),items=handItems(g);
  let released=0;
  for(const action of [6,7,8]) {
    const p={...profile(0,0),action,pulse:2,fanLeaf:3,partyColor:7};
    items.fit(p);
    items.move(state(action),undefined,3,0);
    assert.equal(g.children.length,1);
    assert.equal(released,action-6);
    const item=g.children[0]!;
    const core=item.getObjectByName(action===8?"Pleated leaf":"Light core") as T.Mesh<T.BufferGeometry,T.MeshPhysicalMaterial>;
    const strip=core.material.emissiveMap!;
    strip.addEventListener("dispose",()=>released++);
    const rgba=strip.image.data as Uint8Array,first=rgba.slice();
    items.move(state(action,.279),undefined,3,0);
    assert.notDeepEqual(first,rgba);
    items.move(state(action,1),undefined,3,0);
    assert.deepEqual(first,rgba);
    items.move(undefined,undefined,3,0);
    assert.equal(item.visible,false);
    items.move(state(action,.3),undefined,3,0);
    assert.equal(g.children[0],item);
    assert.equal(item.visible,true);
  }
  items.fit(profile(0,0));
  assert.equal(released,3);
  assert.equal(g.children.length,0);
});
