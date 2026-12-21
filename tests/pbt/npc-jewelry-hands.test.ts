import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { MathUtils, Matrix4, Quaternion, Vector3, Vector4, type BufferGeometry, type Group, type Mesh, type MeshStandardMaterial, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { wristRotation } from "../../apps/web/src/npc/fitness-wrist.ts";
import { wristStation } from "../../apps/web/src/npc/fitness-jewelry-size.ts";
import { braceletGeometry } from "../../apps/web/src/npc/fitness-jewelry-bracelets.ts";
import { ringGeometry } from "../../apps/web/src/npc/fitness-jewelry-bands.ts";
import { handJewelry } from "../../apps/web/src/npc/fitness-jewelry-hands.ts";
import { fingers, wrists } from "../../apps/web/src/npc/fitness-jewelry-presets.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));

it("builds every finger and wrist setting with finite positions, unit normals, and metal grain coordinates",()=>{
  const v=new Vector3();
  for(let style=1;style<=12;style++) {
    const config={style,metal:style%10,finish:style%4,gem:style,size:style%4};
    const pieces=[braceletGeometry("Wrist",config,{x:29,y:21})];
    if(style<=9)pieces.push(ringGeometry("Finger",config,{x:9.2,y:8.5}));
    for(const group of pieces) {
      assert.ok(group.children.length>0 && group.children.length<=4);
      for(const mesh of group.children as Mesh<BufferGeometry,MeshStandardMaterial>[]) {
        assert.ok(mesh.isMesh);
        const g=mesh.geometry;
        assert.ok(g.index && g.index.count>0 && g.index.count%3===0);
        const p=g.getAttribute("position"),n=g.getAttribute("normal"),uv=g.getAttribute("uv");
        assert.ok(uv.count===n.count && n.count===p.count);
        let max=0,min=1;
        for(let i=0;i<n.count;i++) {
          max=Math.max(max,v.fromBufferAttribute(p,i).length());
          min=Math.min(min,v.fromBufferAttribute(n,i).length());
        }
        assert.ok(min>.991 && max<68 && max>7,[group.name,style,"min normal",min,"radius",max].join(" "));
        g.dispose();
        mesh.material.dispose();
      }
    }
  }
});

it("locates each ring on its own phalanx through grips and seeks and retires only edited settings",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const captures=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,captures);
  const skin=scene.getObjectByName("Human") as SkinnedMesh;
  const set=handJewelry(skin,scene);
  const p=profile(0,0);
  const mounted=()=>scene.children.filter(x=>(x as Group).isGroup && /^(Ring|Bracelet) /.test(x.name));
  set.fit(p);
  set.move(true,"idle");
  assert.equal(mounted().length,0);
  for(const [i,key] of fingers.entries())p[key]=1+i%9;
  for(const [i,key] of wrists.entries())p[key]=i ? 5 : 9;
  set.fit(p);
  const origin=new Vector3(),axis=new Vector3(),center=new Vector3(),inv=new Matrix4();
  function at(name:string,t:number) {
    pose(name,sample(name,t),.86,0);
    scene.updateMatrixWorld(true);
    set.move(true,name);
    scene.updateMatrixWorld(true);
    assert.equal(mounted().length,12);
    inv.copy(scene.matrixWorld).invert();
    for(const key of fingers) {
      const prefix=key.startsWith("left") ? "Left" : "Right";
      const digit=key.slice(prefix.length);
      const first=digit==="Thumb" ? 2 : 1;
      const joint=prefix+"Hand"+digit;
      const ring=scene.getObjectByName("Ring "+prefix+" "+digit)!;
      origin.setFromMatrixPosition(scene.getObjectByName(joint+first)!.matrixWorld).applyMatrix4(inv);
      axis.setFromMatrixPosition(scene.getObjectByName(joint+(first+1))!.matrixWorld).applyMatrix4(inv).sub(origin);
      center.setFromMatrixPosition(ring.matrixWorld).applyMatrix4(inv).sub(origin);
      const station=center.dot(axis)/axis.lengthSq();
      const distance=center.addScaledVector(axis,-station).length();
      assert.ok(station>.47 && station<.77 && distance<.015,[name,t,key,station,distance].join(" "));
    }
    // Differentiate the moving shaft itself in the forearm frame. A
    // band fixed to the joint orientation instead of this tangent can
    // pass through the arm when the palm takes weight on the floor.
    for(const [i,key] of wrists.entries()) {
      const prefix=i ? "Right" : "Left";
      const index=(joint:string)=>skin.skeleton.bones.findIndex(b=>b.name===prefix+joint);
      const arm=index("ForeArm"),hand=index("Hand");
      const bind=(j:number)=>skin.skeleton.boneInverses[j]!.clone();
      const pivot=(j:number)=>new Vector3().setFromMatrixPosition(bind(j).invert());
      const d=pivot(hand).sub(pivot(arm)).normalize();
      const posed=(j:number)=>skin.skeleton.bones[j]!.matrixWorld.clone().multiply(bind(j)).multiply(skin.bindMatrix);
      const undo=posed(arm).invert(),swing=new Vector4();
      const q=new Quaternion().setFromRotationMatrix(undo.clone().multiply(posed(hand))).normalize();
      wristRotation(q,d,swing);
      const direction=new Vector3(swing.x,swing.y,swing.z);
      const band=scene.getObjectByName("Bracelet "+prefix)!;
      const actual=new Vector3(0,0,1).transformDirection(band.matrixWorld).transformDirection(undo);
      const station=-wristStation(p[key],i ? p.rightWristSize : p.leftWristSize);
      const path=(u:number)=>d.clone().multiplyScalar(u)
        .applyAxisAngle(direction,swing.w*MathUtils.smoothstep(u,-.05,.034));
      const tangent=path(station+.00001).sub(path(station-.00001));
      assert.ok(actual.angleTo(tangent)<.231,[key,name,t,actual.angleTo(tangent)].join(" "));
    }
    return mounted().flatMap(g=>g.matrix.toArray());
  }
  const closed=at("run",.743);
  at("table",.5);at("raise",.9);at("run",.998);
  assert.deepEqual(at("run",.743),closed);
  set.move(false,"run");
  assert.ok(mounted().every(m=>!m.visible));
  const ring=scene.getObjectByName("Ring Left Ring")!;
  const watch=scene.getObjectByName("Bracelet Left")!;
  let retired=0;
  for(const child of ring.children as Mesh[])if(child.isMesh)
    child.geometry.addEventListener("dispose",()=>retired++);
  p.leftRing=1;p.leftRingMetal=6;
  set.fit(p);
  at("run",.743);
  assert.equal(retired,ring.children.length);
  assert.equal(scene.getObjectByName("Bracelet Left"),watch);
  assert.notEqual(scene.getObjectByName("Ring Left Ring"),ring);
  set.dispose();set.dispose();
  assert.equal(mounted().length,0);
});
