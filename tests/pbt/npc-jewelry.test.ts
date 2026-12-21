import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Vector3, type InstancedMesh, type Mesh, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { addPortraits, parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { cutStone, gem, metal } from "../../apps/web/src/npc/fitness-jewelry.ts";
import { gemPattern } from "../../apps/web/src/npc/fitness-face-gems.ts";
import { ornaments } from "../../apps/web/src/npc/fitness-piercing-forms.ts";
import { bare, braceletAt, earAt, fingers, jewelryOptions, necklaceAt, pierced, piercingAt, ringAt } from "../../apps/web/src/npc/fitness-jewelry-presets.ts";
import { readPose, poseLink } from "../../apps/web/src/npc/fitness-link.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile } from "../../apps/web/src/npc/roster.ts";

it("resolves each hand, digit, necklace, and ear against the material set and bounds saved overrides",()=>{
  const p={...profile(2,1),...bare,metal:3,finish:2,gem:8,leftEar:8,leftHelix:1,leftNose:3,rightBrow:2,
    neckMetal:1,neckGem:6,rightWrist:5,rightWristGem:3};
  assert.ok(pierced(p));
  assert.deepEqual(earAt(p,1),{lobe:8,helix:1,nose:0,brow:2});
  p.rightEar=1;
  p.rightHelix=3;
  assert.deepEqual(earAt(p,1),{lobe:0,helix:2,nose:0,brow:2});
  assert.deepEqual(earAt(p,0),{lobe:8,helix:1,nose:3,brow:0});
  assert.deepEqual(piercingAt(p),{metal:3,gem:8,finish:2});
  assert.deepEqual(necklaceAt(p),{metal:0,gem:5,finish:2});
  assert.deepEqual(braceletAt(p,1),{metal:3,gem:2,finish:2,style:5,size:0});
  for(const [i,id] of fingers.entries()) {
    p[id]=i%9+1;
    p[`${id}Gem`]=i+1;
    p[`${id}Metal`]=10-i;
    p[`${id}Size`]=i%4;
    assert.deepEqual(ringAt(p,+(i>4),i%5),{metal:9-i,gem:i,finish:2,style:i%9+1,size:i%4});
  }
  const link=poseLink("detail",2,1,1,p,.7,2);
  assert.deepEqual(readPose("#"+link)!.profile,p);
  for(const k of Object.keys(jewelryOptions)) link.set(k,"-5.41");
  assert.deepEqual(readPose("#"+link)!.profile,{...p,...bare});
});

it("builds watertight faceted stones with visible crowns, girdles, and outward normals",()=>{
  const a=new Vector3(),b=a.clone(),c=a.clone(),n=a.clone();
  for(let cut=0;cut<5;cut++) {
    const g=cutStone(cut),p=g.getAttribute("position"),normal=g.getAttribute("normal"),ix=g.index!;
    const count=new Map<string,number>();
    const key=(i:number)=>[p.getX(i),p.getY(i),p.getZ(i)].map(x=>Math.round(x*1.e5)).join("/");
    for(let i=0;i<ix.count;i+=3) {
      const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
      a.fromBufferAttribute(p,ids[0]!);
      b.fromBufferAttribute(p,ids[1]!).sub(a);
      c.fromBufferAttribute(p,ids[2]!).sub(a);
      n.fromBufferAttribute(normal,ids[0]!);
      const face=b.cross(c);
      assert.ok(Math.abs(n.length()-1)<1.e-5 && face.dot(a)>1.e-6 && face.normalize().dot(n)>.68,
        [cut,i,n.length(),face.dot(a),face.dot(n)].join(" "));
      for(let j=0;j<3;j++) {
        const edge=[key(ids[j]!),key(ids[(j+1)%3]!)].sort().join(":");
        count.set(edge,(count.get(edge)??0)+1);
      }
    }
    for(const num of count.values()) assert.equal(num,2);
    g.dispose();
  }
  const gold=metal(1),opal=gem(9),pearl=gem(10),brushed=metal(1,1);
  assert.ok(gold.color.r>gold.color.b && gold.roughness<brushed.roughness);
  assert.ok(opal.iridescence>pearl.iridescence && pearl.iridescence>0);
  for(const m of [gold,opal,pearl,brushed]) m.dispose();
});

it("routes the top of each septum ring behind the nose and exposes the free arc",()=>{
  for(const piercingSize of [0,1,2,3]) {
    const p={...profile(0,0),septum:1,piercingSize};
    const parts=ornaments(p);
    const m=parts.sites[0]!.root.children[0] as Mesh;
    const pos=m.geometry.getAttribute("position");
    let top=Infinity,bottom=-Infinity;
    for(let i=0;i<pos.count;i++) {
      if(pos.getY(i)>1) top=Math.min(top,pos.getZ(i));
      if(pos.getY(i)<-4) bottom=Math.max(bottom,pos.getZ(i));
    }
    assert.ok(top<-.95 && bottom>3);
    parts.dispose();
  }
});

it("follows moving face landmarks through a detail switch and releases the old jewelry once",async()=>{
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const unpack=(name:string)=>Uint8Array.from(gunzipSync(file(name))).buffer;
  const head=addPortraits(parseHead(unpack("head.bin")),unpack("portraits.bin"));
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const skin=scene.getObjectByName("Human") as SkinnedMesh;
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(unpack("training.bin")),head);
  const p={...profile(0,0),leftEar:10,rightEar:10,rightHelix:6,leftHelix:4,leftBrow:2,
    rightBrow:4,leftNose:4,rightNose:2,septum:3,gem:2,metal:2,faceGems:5,jewelScale:2};
  look.apply(p);
  const pins=skin.getObjectByName("Piercings")!;
  assert.ok(pins && pins.children.length>=15);
  const crystals=skin.getObjectByName("Face crystals") as InstancedMesh;
  assert.ok(crystals);
  let discarded=0;
  crystals.geometry.addEventListener("dispose",()=>discarded++);
  function state(t:number,portrait:boolean) {
    pose("squat",t);
    look.move(t,"squat",-1,undefined,3.2,{seconds:3.2*t,portrait,speaking:true});
    scene.updateMatrixWorld(true);
    assert.equal(crystals.count,gemPattern(p).length);
    assert.equal(crystals.visible,true);
    const facets=Array.from(crystals.instanceMatrix.array);
    assert.ok(facets.every(Number.isFinite));
    return facets.concat(pins.children.flatMap(obj=>{
      const v=new Vector3().setFromMatrixPosition(obj.matrix);
      assert.ok(Math.abs(obj.matrix.determinant()-1.e-9)<1.e-14);
      assert.ok(v.y>1.34 && v.y<1.95 && Math.abs(v.x)<.26);
      return [...obj.matrix.elements,...(obj.children.find(c=>c.name.endsWith(" pendant"))?.matrix.elements??[])];
    }));
  }
  const first=state(.163,true);
  const far=state(.762,false);
  assert.notDeepEqual(far,first);
  assert.deepEqual(state(.163,true),first);
  const part=pins.getObjectByName("Left lobe wire") as Mesh;
  let released=0;
  part.geometry.addEventListener("dispose",()=>released++);
  look.apply({...p,eye:1});
  assert.equal(pins.getObjectByName("Left lobe wire"),part);
  look.apply({...p,surface:1});
  assert.equal(skin.getObjectByName("Piercings"),undefined);
  assert.equal(skin.getObjectByName("Face crystals"),undefined);
  assert.equal(discarded,1);
  look.apply({...p,...bare});
  assert.equal(released,1);
});
