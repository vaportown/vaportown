import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Vector3, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining, trainingMesh } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { shoeRack, atlasShoes } from "../../apps/web/src/npc/fitness-shoes.ts";
import { footwear, mannequin, parseCollection, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample, traits } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const bytes=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
const collection=parseCollection(bytes("footwear"),footwear);
const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
async function actor() {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,clips);
  const skin=scene.getObjectsByProperty("isSkinnedMesh",true).find(m=>{
    const {material}=m as SkinnedMesh;
    return !Array.isArray(material) && material.name.endsWith(".body");
  }) as SkinnedMesh;
  const data=parseTraining(bytes("training"));
  const body=trainingMesh(data,skin);
  const fit=mannequin(skin,body,data);
  return {scene,pose,fit,skin,rack:shoeRack(skin,fit,collection)};
}

it("rejects corrupt garment topology, weights and layout before fitting",()=>{
  const raw=bytes("footwear");
  assert.throws(()=>parseCollection(raw.slice(0,-5),footwear));
  assert.throws(()=>parseCollection(raw,{...footwear,rows:1}));
  for(const key of ["index","panel","load"]) {
    const data=raw.slice(0);
    const block=parseCollection(data,footwear).blocks.get(key+":2") as Uint16Array|Uint8Array;
    block[0]=key==="load" ? block[0]!^1 : 65535;
    assert.throws(()=>parseCollection(data,footwear));
  }
});

it("keeps both cuts and UV corners independent across refits of a shared outfit",async()=>{
  const {fit}=await actor();
  const collection=parseCollection(bytes("tailoring"),tailoring);
  const part=collection.blocks.get("lower:0") as Uint8Array;
  const panel=collection.blocks.get("panel:0") as Uint16Array;
  const index=collection.blocks.get("index:0") as Uint16Array;
  const uv=collection.blocks.get("uv:0") as Uint16Array;
  const p=profile(0,0);
  for(const lower of [false,true]) {
    const cut=()=>fit.geometry(collection,0,p,false,lower);
    const first=cut(),ref=first.clone();
    const corners=Array.from(new Set(index.filter(i=>part[panel[i]!]===Number(lower))));
    const map=ref.getAttribute("uv");
    assert.equal(map.count,corners.length);
    const coord=(i:number)=>Math.min(.998,Math.max(.002,uv[i]!/65535));
    for(const [i,corner] of corners.entries()) {
      assert.equal(map.getX(i),Math.fround(coord(2*corner)/tailoring.columns));
      assert.equal(map.getY(i),Math.fround(coord(2*corner+1)/tailoring.rows));
    }
    first.index!.setX(0,65535);
    for(const attr of Object.values(first.attributes)) attr.setX(0,1234);
    fit.geometry(collection,0,{...p,sex:1-p.sex},false,!lower);
    const restored=cut();
    assert.deepEqual(restored.index!.array,ref.index!.array);
    for(const [name,attr] of Object.entries(ref.attributes))
      assert.deepEqual(restored.getAttribute(name).array,attr.array,name);
  }
  const anchors=collection.blocks.get("anchor:0") as Uint16Array;
  anchors[part.indexOf(1)*4]=65535;
  assert.throws(()=>fit.geometry(collection,0,p,false,false),/Unknown garment anchor/);
});


it("fits both rigs and rolls onto the toe without raising the forefoot",async()=>{
  const {scene,pose,rack}=await actor();
  const {mesh}=rack;
  assert.equal(collection.vertices,6);
  assert.equal(collection.vertices,atlasShoes.length);
  assert.deepEqual(traits.footwear.slice(1,collection.vertices+1),atlasShoes);
  for(const sex of [0,1]) for(let footwear=1;footwear<=collection.vertices;footwear++) {
    rack.apply({...profile(0,0),sex,footwear});
    assert.ok(rack.show("calf",true)>0);
    assert.ok(rack.footing);
    pose("calf",sample("calf",.5),.86,0,rack.footing);
    scene.updateMatrixWorld(true);
    const p=mesh.geometry.getAttribute("position"),v=new Vector3();
    const rise=rack.lift();
    let heel=Infinity,ball=Infinity;
    for(let i=0;i<p.count;i++) {
      if(p.getY(i)>.035) continue;
      const y=mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).y+rise;
      if(p.getZ(i)<0) heel=Math.min(heel,y);
      if(p.getZ(i)>.134) ball=Math.min(ball,y);
    }
    assert.ok(heel>.035 && Math.abs(ball)<.002,sex+"/"+footwear+" heel "+heel+" toe "+ball);
    const lace=mesh.getObjectByName("Laces") as SkinnedMesh;
    assert.equal(lace.visible,footwear<=4);
    if(lace.visible) assert.ok(lace.geometry.getAttribute("position").array.every(Number.isFinite));
    assert.equal(rack.show("table",false),0);
    assert.equal(rack.lift(),0);
  }
  rack.apply({...profile(0,0),footwear:0});
  assert.equal(rack.footing,undefined);
});

it("plants the rolling boot through the complete walk, jump, and a time seek",async()=>{
  const {pose,scene,rack}=await actor();
  rack.apply({...profile(0,0),sex:1,footwear:5});
  const {mesh}=rack;
  const p=mesh.geometry.getAttribute("position");
  const points=Array.from({length:p.count},(_,i)=>i).filter(i=>p.getY(i)<.033);
  const buffers=[0,1].map(()=>points.map(()=>new Vector3()));
  const frame=(motion:string,t:number,buffer:Vector3[])=>{
    const clip=clips.get(motion)!;
    pose(motion,sample(motion,t),.86,-.02,rack.footing);
    scene.updateMatrixWorld(true);
    rack.show(motion,true);
    const rise=rack.lift();
    let low=Infinity;
    for(let k=0;k<points.length;k++) {
      const v=mesh.getVertexPosition(points[k]!,buffer[k]!).applyMatrix4(mesh.matrixWorld);
      v.y+=rise;
      v.z+=clip.distance*t;
      low=Math.min(low,v.y);
    }
    return low;
  };
  const steps=Math.round(clips.get("walk")!.seconds*60);
  let drift=0;
  for(let i=0;i<=steps;i++) {
    const here=buffers[i%2]!,last=buffers[1-i%2]!;
    const low=frame("walk",i/steps,here);
    assert.ok(low>=-1e-5 && low<.003);
    if(!i) continue;
    const slips=here.flatMap((v,k)=>{
      const b=last[k]!;
      return Math.max(b.y,v.y)<.003 ? [Math.hypot(v.x-b.x,v.z-b.z)] : [];
    }).sort((a,b)=>a-b);
    assert.ok(slips.length);
    drift+=slips[Math.floor(slips.length/2)]!;
  }
  assert.ok(drift<.021,"Accumulated boot travel "+drift);
  const start=buffers[0]!,again=buffers[1]!;
  frame("walk",.68,start);
  assert.ok(frame("jump",.5,again)>.19);
  frame("walk",.68,again);
  for(const [k,v] of start.entries()) assert.ok(v.distanceTo(again[k]!)<1e-6);
});
