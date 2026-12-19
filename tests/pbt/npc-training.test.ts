import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { bindLook, coverage } from "../../apps/web/src/npc/fitness-look.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { movements, profile, sample, traits, type Profile } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL(`../../apps/web/public/npc/${name}`,import.meta.url));
const bytes=()=>{
  const raw=gunzipSync(file("training.bin"));
  return raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
};

// Rewrite the JSON header and keep the block bytes, which start 4-byte aligned.
const repack=(edit:(header:any)=>void)=>{
  const good=new Uint8Array(bytes());
  const length=new DataView(good.buffer).getUint32(4,true);
  const header=JSON.parse(new TextDecoder().decode(good.subarray(8,8+length)));
  const data=good.subarray(8+length+(4-length%4)%4);
  edit(header);
  const json=new TextEncoder().encode(JSON.stringify(header));
  const pad=(4-json.length%4)%4, out=new Uint8Array(8+json.length+pad+data.length);
  out.set(good.subarray(0,4));
  new DataView(out.buffer).setUint32(4,json.length,true);
  out.set(json,8);
  out.set(data,8+json.length+pad);
  return out.buffer;
};

it("rejects malformed restored-body files",()=>{
  const good=bytes();
  assert.equal(parseTraining(good).vertices,2865);
  assert.equal(parseTraining(repack(()=>{})).vertices,2865);
  const wrong=new Uint8Array(good.slice(0));
  wrong[0]=0;
  assert.throws(()=>parseTraining(wrong.buffer),/Unexpected body file/);
  assert.throws(()=>parseTraining(good.slice(0,4000)),/Truncated|Unexpected/);
  assert.throws(()=>parseTraining(new ArrayBuffer(3)),/Unexpected body file/);
  const first=(h:any)=>h.blocks[0];
  for(const [edit,error] of [
    [(h:any)=>{delete first(h).offset;},/range/],
    [(h:any)=>{delete first(h).length;},/range/],
    [(h:any)=>{first(h).offset+=1;},/range/],
    [(h:any)=>{first(h).type="constructor";},/block/],
    [(h:any)=>{h.blocks.push({...first(h)});},/block/],
    [(h:any)=>{h.unit=0;},/header/],
    [(h:any)=>{h.vertices=2864;},/size/],
    [(h:any)=>{h.skin+=1;},/size/],
    [(h:any)=>{h.blocks.find((b:any)=>b.name==="uv").length-=2;},/size/],
    [(h:any)=>{first(h).length=1e9;},/Truncated/],
  ] as const) assert.throws(()=>parseTraining(repack(edit)),error,String(edit));
});

it("coverage() hides each suit half only for the garment painted on the restored body",()=>{
  for(let top=0;top<3;top++) for(let bottom=0;bottom<3;bottom++) {
    const c=coverage({top,bottom});
    // The restored body draws where the suit does not.
    assert.equal(c.suitTop,top!==2);
    assert.equal(c.suitBottom,bottom!==2);
    assert.ok(!c.jacket || c.suitTop);
    assert.ok(!c.shorts || c.suitBottom);
  }
  assert.equal(traits.top.length,3);
  assert.equal(traits.bottom.length,3);
});

it("keeps the restored body closed against the skin and inside the suit's floor contact in every motion",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  // Same order as the lineup: the pose rig adjusts shoulder weights first.
  const pose=makePose(scene);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bytes()));
  const meshes=scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
  const skin=meshes.find(m=>m.material.name.endsWith(".body"))!;
  const body=look.body;
  const suit=meshes.find(m=>m.name.endsWith("casualsuit01"))!;
  const key=(a:{getX(i:number):number;getY(i:number):number;getZ(i:number):number},i:number)=>
    `${Math.round(a.getX(i)*1e4)},${Math.round(a.getY(i)*1e4)},${Math.round(a.getZ(i)*1e4)}`;
  const a=new Vector3(), b=new Vector3(), c=new Vector3(), A=new Vector3(), B=new Vector3(), C=new Vector3();
  for(const edit of [{sex:0,definition:0,build:0,frame:2},{sex:1,definition:2,build:2,frame:0},{sex:1,definition:1,build:1,frame:1}]) {
    const p:Profile={...profile(0,0),...edit,top:2,bottom:2};
    look.apply(p);
    const bp=body.geometry.getAttribute("position"), sp=skin.geometry.getAttribute("position");
    const skinAt=new Map<string,number>();
    for(let i=0;i<sp.count;i++) skinAt.set(key(sp,i),i);
    const rings=[...Array(bp.count).keys()].flatMap(i=>skinAt.has(key(bp,i)) ? [[i,skinAt.get(key(bp,i))!]] : []);
    assert.ok(rings.length>100,`rings ${rings.length}`);
    for(const motion of movements) for(const cycle of [0,.3,.7]) {
      pose(motion,sample(motion,cycle),.86);
      scene.updateMatrixWorld(true);
      let gap=0,low=Infinity,lowSuit=Infinity;
      for(const [i,j] of rings) gap=Math.max(gap,body.getVertexPosition(i!,a).distanceTo(skin.getVertexPosition(j!,b)));
      // Share of the chest band's rest area, below the throat crease the chin
      // hides, whose triangles turn over.
      const fold=(mesh:SkinnedMesh)=>{
        const ix=mesh.geometry.index!, rp=mesh.geometry.getAttribute("position");
        let total=0,folded=0;
        for(let t=0;t<ix.count;t+=3) {
          const [i0,i1,i2]=[ix.getX(t),ix.getX(t+1),ix.getX(t+2)];
          a.fromBufferAttribute(rp,i0); b.fromBufferAttribute(rp,i1); c.fromBufferAttribute(rp,i2);
          mesh.getVertexPosition(i0,A); mesh.getVertexPosition(i1,B); mesh.getVertexPosition(i2,C);
          if(mesh===body) low=Math.min(low,A.clone().applyMatrix4(mesh.matrixWorld).y);
          else lowSuit=Math.min(lowSuit,A.clone().applyMatrix4(mesh.matrixWorld).y);
          if(a.y<1.2 || a.y>1.4) continue;
          const rest=b.sub(a).cross(c.sub(a)), posed=B.sub(A).cross(C.sub(A));
          total+=rest.length();
          if(rest.dot(posed)<=0) folded+=rest.length();
        }
        return total ? folded/total : 0;
      };
      const restored=fold(body);
      const sleeve=fold(suit);
      const label=`${JSON.stringify(edit)} ${motion} ${cycle}`;
      assert.ok(gap<1e-4,`${label}: ring gap ${gap}`);
      // Reaching and kneeling fold a few armpit triangles under linear blend
      // skinning (|x| .17 to .24 m). The restored body may fold no more than
      // the suit it replaces, which folds about three times as much there.
      assert.ok(restored<=Math.max(sleeve,.002),`${label}: folded ${restored}, suit ${sleeve}`);
      // The body stays above the floor, or above the suit where its knees press in.
      assert.ok(low>Math.min(lowSuit,0)-.001,`${label}: body ${low} under suit ${lowSuit}`);
    }
  }
});
