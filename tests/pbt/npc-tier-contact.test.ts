import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { gunzipSync } from "node:zlib";
import { Box3, Matrix4, Ray, Vector3, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { waistHeight } from "../../apps/web/src/npc/fitness-costume-book.ts";
import { costumePattern } from "../../apps/web/src/npc/fitness-costume.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { waistPalette } from "../../apps/web/src/npc/fitness-lap.ts";
import { kneeShift } from "../../apps/web/src/npc/fitness-layers.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { daywear, footwear, parseCollection, tailoring } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

type Face={points:Vector3[];box:Box3};

// Sample the same thigh blend and post-skin hinge correction as the
// garment. Retain the small triangles on the return of a sewn edge.
function sheets(mesh:SkinnedMesh,frame:ReturnType<typeof waistPalette>,ends=[0,Infinity],belt?:number) {
  const g=mesh.geometry,ix=g.index!;
  const surface=frame.select(g,.51,true,Infinity);
  const points:Vector3[]=[];
  for(const {id} of surface.points) points[id]=new Vector3();
  const layers=ends.slice(1).map(()=>[] as Face[]);
  const chart=g.getAttribute("chart"),cut=g.getAttribute("cutPosition");
  const returns:{points:Vector3[];area:number}[]=[];
  const area=([a,b,c]:Vector3[])=>(b!.y-a!.y)*(c!.z-a!.z)-(b!.z-a!.z)*(c!.y-a!.y);
  for(let i=0;i<ix.count;i+=3) {
    const a=ix.getX(i),layer=ends.findIndex(end=>a<end)-1;
    if(layer<0) continue;
    const b=ix.getX(i+1),c=ix.getX(i+2);
    const tri=[points[a]!,points[b]!,points[c]!];
    assert.ok(tri.every(Boolean));
    layers[layer]!.push({points:tri,box:new Box3()});
    if(belt && !layer && [a,b,c].every(j=>chart.getX(j)===0 && chart.getY(j)<=belt))
      returns.push({points:tri,area:area([a,b,c].map(j=>new Vector3().fromBufferAttribute(cut,j)))});
  }
  assert.ok(layers.every(faces=>faces.length>1000));
  if(belt) assert.ok(returns.length>=12);
  return ()=>{
    for(const {id} of surface.points) {
      const point=points[id]!.copy(surface.articulated(id));
      assert.ok(Number.isFinite(point.lengthSq()));
    }
    // The seam at the front of a belt is turned inwards. The thin
    // strip under the buckle must keep its orientation as it lifts.
    for(const edge of returns) assert.ok(area(edge.points)/edge.area>.1);
    for(const faces of layers) for(const face of faces) face.box.setFromPoints(face.points);
    return layers;
  };
}

// Test edges in both directions. A fold can cross the middle of a
// triangle while all three corners have clearance over the next layer.
function intersects(inner:Face[],outer:Face[]) {
  const ray=new Ray(),hit=new Vector3();
  function pierces(a:Face,b:Face) {
    const [u,v,w]=b.points;
    for(let i=0;i<3;i++) {
      ray.origin.copy(a.points[i]!);
      ray.direction.subVectors(a.points[(i+1)%3]!,ray.origin);
      const length=ray.direction.lengthSq();
      ray.direction.normalize();
      if(ray.intersectTriangle(u!,v!,w!,false,hit) && ray.origin.distanceToSquared(hit)<length) return true;
    }
    return false;
  }
  const bins=new Map<number,Face[]>();
  const cell=(value:number)=>Math.floor(value*80);
  const keys=(box:Box3,apply:(key:number)=>boolean)=>{
    for(let y=cell(box.min.y);y<=cell(box.max.y);y++)
      for(let x=cell(box.min.x);x<=cell(box.max.x);x++)
        if(apply(128*y+x)) return true;
    return false;
  };
  for(const face of inner) keys(face.box,i=>{
    if(!bins.has(i)) bins.set(i,[]);
    bins.get(i)!.push(face);
    return false;
  });
  return outer.some(a=>keys(a.box,i=>{
    for(const b of bins.get(i)??[])
      if(a.box.intersectsBox(b.box) && (pierces(a,b) || pierces(b,a))) return true;
    return false;
  }));
}

it("keeps the turned waist edges, gathered tiers, and base skirt apart through a squat",async()=>{
  const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
  const bin=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const clips=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));
  const pose=makePose(scene,clips);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(bin("training")),
    parseHead(bin("head")),{footwear:parseCollection(bin("footwear"),footwear),
      daywear:parseCollection(bin("daywear"),daywear),tailoring:parseCollection(bin("tailoring"),tailoring)});
  const base={...profile(0,3),sex:0,stature:1,frame:1,build:1,ratio:1,definition:1,age:1,style:2,
    top:43,bottom:25,legLength:1,legVolume:2,footwear:30,fabric:17,bottomFabric:21,
    costumeFabric:18,peplum:2,tierSpread:2,tierEdge:2,tierCount:2,tierLength:6,waistPiece:1,beltWidth:2,clasp:5};
  for(const p of [
    base,
    {...base,build:2,hips:2,waistEase:3,hipEase:4,waistPiece:0,tierLength:4,tierCount:3},
    {...base,build:2,volume:2,waist:3,hips:3,waistEase:4,hipEase:3,waistPiece:4,tierLength:3},
  ]) {
    look.apply(p);
    const costume=scene.getObjectByName("Costume panels") as SkinnedMesh;
    const lower=scene.getObjectByName("Lower garment") as SkinnedMesh;
    const {skeleton}=costume;
    const hips=skeleton.bones.findIndex(b=>b.name==="Hips");
    const frame=waistPalette(skeleton,look.lapPose);
    const {tierEnds,waistCount}=costumePattern(p);
    assert.equal(tierEnds.length,p.tierCount+1);
    // Include the band that secures the top edges. It comes before
    // the tiers for a belt and after them for the sewn facing.
    const cuts=p.waistPiece ? [0,...tierEnds] : [...tierEnds,waistCount];
    const skirt=sheets(lower,frame),over=sheets(costume,frame,cuts,p.waistPiece ? waistHeight(p,0) : undefined);
    const shift=kneeShift(p.ratio,"squat");
    const path=pathFor(scene,pose,"squat",shift,0,look,0,undefined,3.2);
    for(const phase of [.26,.49,.05]) {
      pose("squat",sample("squat",phase),.86,shift,footingFor(look,path),{phase,gesture:p.gesture,broad:false});
      settlePose(scene,look,posesFor(path),phase);
      scene.updateMatrixWorld(true);
      look.move(phase,"squat",-1,path,3.2,{seconds:phase*3.2,speaking:false});
      frame.update(new Matrix4().multiplyMatrices(skeleton.bones[hips]!.matrixWorld,skeleton.boneInverses[hips]!).invert());
      const stack=[...skirt(),...over()];
      for(let i=1;i<stack.length;i++) for(let j=0;j<i;j++)
        assert.ok(!intersects(stack[j]!,stack[i]!),`length ${p.tierLength}, phase ${phase}, layers ${j} and ${i}`);
    }
  }
});

it("lets a short flounce open below the edge of a broad cummerbund",()=>{
  for(const beltWidth of [2,4]) for(const tierLength of [1,3]) {
    const p={...profile(0,3),top:43,bottom:25,waistPiece:4,beltWidth,clasp:1,peplum:2,tierLength,tierCount:3};
    const {geometry,tierEnds}=costumePattern(p);
    const chart=geometry.getAttribute("chart");
    let lip=Infinity,inside=Infinity;
    for(let i=0;i<tierEnds[0]!;i++) {
      lip=Math.min(lip,chart.getY(i));
      inside=Math.min(inside,chart.getZ(i));
    }
    for(let k=1;k<tierEnds.length;k++) {
      let free=0;
      for(let i=tierEnds[k-1]!;i<tierEnds[k]!;i++) {
        if(chart.getY(i)>=lip) assert.ok(chart.getZ(i)<inside);
        else if(chart.getZ(i)>inside) free++;
      }
      assert.ok(free>100);
    }
  }
});
