import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { Script } from "node:vm";
import { gunzipSync } from "node:zlib";
import { Vector3, type BufferAttribute, type SkinnedMesh, type WebGLProgramParametersWithUniforms } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { parseTraining, trainingMesh } from "../../apps/web/src/npc/fitness-body.ts";
import { decodeCaptures } from "../../apps/web/src/npc/fitness-capture.ts";
import { parseHead } from "../../apps/web/src/npc/fitness-head.ts";
import { footSurface, shoeLiner } from "../../apps/web/src/npc/fitness-feet.ts";
import { shoeOpenings, soleSeams } from "../../apps/web/src/npc/fitness-foot-opening.ts";
import { shoeRack } from "../../apps/web/src/npc/fitness-shoes.ts";
import { footwear, mannequin, parseCollection } from "../../apps/web/src/npc/fitness-wardrobe.ts";
import { footingFor, pathFor, posesFor, settlePose } from "../../apps/web/src/npc/fitness-inertia.ts";
import { kneeShift } from "../../apps/web/src/npc/fitness-layers.ts";
import { bindLook } from "../../apps/web/src/npc/fitness-look.ts";
import { makePose } from "../../apps/web/src/npc/pose.ts";
import { profile, sample } from "../../apps/web/src/npc/roster.ts";

const file=(name:string)=>readFileSync(new URL("../../apps/web/public/npc/"+name,import.meta.url));
const unpack=(name:string)=>Uint8Array.from(gunzipSync(file(name+".bin"))).buffer;
const captures=decodeCaptures(JSON.parse(gunzipSync(file("motion.bin")).toString()));

async function actor(ratio=1) {
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,captures);
  const look=bindLook(scene,new Uint8Array(file("contours.bin")),parseTraining(unpack("training")),parseHead(unpack("head")));
  const feet=scene.getObjectByName("Foot surface") as SkinnedMesh;
  const p={...profile(0,0),definition:2,frame:1,stature:1,build:1,ratio,bottom:2,footwear:0};
  function motion(name:string) {
    const clip=captures.get(name),duration=clip?.seconds??3.2;
    const shift=kneeShift(p.ratio,name);
    const track=pathFor(scene,pose,name,shift,clip?.distance,look,clip?.seconds);
    return (t:number,detail=true)=>{
      pose(name,sample(name,t),.86,shift,footingFor(look,track));
      settlePose(scene,look,posesFor(track),t);
      scene.updateMatrixWorld(true);
      look.move(t,name,-1,track,duration,{seconds:t*duration,feet:detail,speaking:false});
      scene.updateMatrixWorld(true);
    };
  }
  const plates=()=>scene.getObjectByName("Toenails") as SkinnedMesh;
  const shin=scene.getObjectByName("Skin surface") as SkinnedMesh;
  return {look,feet,p,motion,plates,shin};
}

function toeFinish(mesh:SkinnedMesh) {
  const shader={uniforms:{},vertexShader:"",fragmentShader:""} as WebGLProgramParametersWithUniforms;
  assert.ok(!Array.isArray(mesh.material));
  mesh.material.onBeforeCompile(shader,undefined!);
  const enamel=shader.uniforms.enamel!;
  const contact=shader.uniforms.padContact!.value as Float32Array;
  return {contact,enamel};
}

function support(mesh:SkinnedMesh) {
  const g=mesh.geometry,ref=g.getAttribute("headRest"),digits=g.getAttribute("toePad");
  const p=new Vector3();
  const result=[0,1].map(()=>({heel:Infinity,ball:Infinity,toes:Infinity,low:Infinity,
    inner:Infinity,outer:Infinity,contact:0,pads:new Float64Array(5).fill(Infinity),branches:new Set<number>()}));
  for(let i=0;i<ref.count;i++) {
    const x=ref.getX(i),z=ref.getZ(i);
    const area=result[Number(x<0)]!;
    const y=mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld).y;
    area.low=Math.min(area.low,y);
    if(y<.0012) area.contact++;
    if(z<.026) area.heel=Math.min(area.heel,y);
    if(z>.112 && z<.143) area.ball=Math.min(area.ball,y);
    if(z>.052 && z<.078) {
      if(Math.abs(x)<.183) area.inner=Math.min(area.inner,y);
      if(Math.abs(x)>.21) area.outer=Math.min(area.outer,y);
    }
    if(digits.getZ(i)>=0) {
      area.toes=Math.min(area.toes,y);
      const id=digits.getZ(i);
      area.pads[id]=Math.min(area.pads[id]!,y);
      area.branches.add(id);
    }
  }
  return result;
}

it("loads both soles, rolls onto the ball, and clears the ground between strides",async()=>{
  const {look,feet,p,motion,plates}=await actor();
  for(const sex of [0,1]) {
    look.apply({...p,sex});
    const squat=motion("squat");
    squat(.5);
    for(const side of support(feet)) {
      assert.equal(side.branches.size,5);
      assert.ok(side.low>-.0001 && side.heel<.0005 && side.toes<.0005);
      assert.ok(side.contact>200 && side.inner>side.outer+.001);
    }
    for(const mesh of [feet,plates()]) {
      const g=mesh.geometry;
      for(const k of ["position","normal","skinWeight"]) assert.ok(g.getAttribute(k).array.every(Number.isFinite));
      const w=g.getAttribute("skinWeight");
      for(let i=0;i<w.count;i++) {
        assert.ok(Math.abs(w.getX(i)+w.getY(i)+w.getZ(i)+w.getW(i)-1)<.0001);
      }
    }
    const {contact}=toeFinish(plates());
    const standing=contact.slice();
    assert.ok(standing.every(x=>x>0 && x<1));
    const raise=motion("calf");
    raise(.5);
    const onToes=contact.slice();
    for(const side of [0,5]) {
      // Estimate pad compression from the contacted area. The broad
      // first toe carries more than the little toe as the heel rises.
      assert.ok(onToes[side]!>standing[side]!+.09);
      assert.ok(onToes[side]!>onToes[side+4]!);
    }
    for(const side of support(feet)) {
      assert.ok(side.heel>.035 && side.ball<.0005 && side.toes<.0005);
      assert.ok(side.low>-.0001 && side.contact>70);
    }
    // The plate crosses the nail bed in a shallow curve. Catch the
    // V-shaped creases that followed the pointed joint in a heel rise.
    const nails=plates().geometry,uv=nails.getAttribute("nailChart"),n=nails.getAttribute("normal");
    const face=nails.index!,a=new Vector3(),b=new Vector3();
    const inside=(i:number)=>!uv.getZ(i) && Math.abs(uv.getX(i))<.81 && uv.getY(i)>.11 && uv.getY(i)<.89;
    let edges=0;
    for(let k=0;k<face.count;k+=3) for(let j=0;j<3;j++) {
      const u=face.getX(k+j),v=face.getX(k+(j+1)%3);
      if(!inside(u) || !inside(v)) continue;
      a.fromBufferAttribute(n,u);
      b.fromBufferAttribute(n,v);
      assert.ok(a.y>.42 && a.dot(b)>.942,"Nail ridge at vertex "+u);
      edges++;
    }
    assert.ok(edges>100);
    const raised=feet.geometry.getAttribute("position").array.slice();
    const plate=plates().geometry.getAttribute("position").array.slice();
    motion("run")(.5);
    const swing=support(feet);
    assert.ok(swing.some(side=>side.low>.11 && !side.contact));
    for(const [i,side] of swing.entries()) if(side.low>.11)
      assert.ok(contact.subarray(i*5,i*5+5).every(x=>!x));
    assert.notDeepEqual(feet.geometry.getAttribute("position").array,raised);
    raise(.5);
    assert.deepEqual(feet.geometry.getAttribute("position").array,raised);
    assert.deepEqual(plates().geometry.getAttribute("position").array,plate);
    assert.deepEqual(contact,onToes);
  }
});

it("loads each toe in pickup and bends the free toes separately during a stride",async()=>{
  const {look,feet,p,motion,plates}=await actor();
  function tips() {
    const pos=plates().geometry.getAttribute("position");
    const uv=plates().geometry.getAttribute("nailChart");
    const y:number[]=[];
    for(let i=0;i<pos.count/2;i++)
      if(uv.getX(i)===0 && uv.getY(i)===1 && !uv.getZ(i)) y.push(pos.getY(i));
    assert.equal(y.length,5);
    return y;
  }
  for(const sex of [0,1]) {
    look.apply({...p,sex,build:2,arms:2,waist:3,volume:3,chest:3,hips:3,thighs:3,adiposity:4});
    const pickup=motion("pickup");
    for(const phase of [0,.48,.98]) {
      pickup(phase);
      for(const side of support(feet)) {
        assert.ok(side.low>-.0001 && side.heel<.0005 && side.ball<.0005);
        for(const height of side.pads) assert.ok(height<.0009,"Toe clearance "+height+" m");
      }
    }
    look.apply({...p,sex});
    const walk=motion("walk"),run=motion("run");
    // The two rows must follow different feet in single support.
    walk(.897);
    const {contact}=toeFinish(plates());
    assert.ok(contact.subarray(0,5).every(x=>x===0));
    assert.ok(contact.subarray(5).every(x=>x>0));
    walk(.46);
    const loose=tips();
    run(.5);
    const delta=tips().map((tip,i)=>loose[i]!-tip);
    assert.ok(Math.max(...delta)-Math.min(...delta)>.001);
    walk(.46);
    assert.deepEqual(tips(),loose);
  }
});

it("preserves the captured sole clearance during swing and approach",async()=>{
  const {look,feet,p,motion}=await actor(2);
  const point=new Vector3();
  function height() {
    const ref=feet.geometry.getAttribute("headRest");
    let low=Infinity;
    for(let i=0;i<ref.count;i++) {
      if(ref.getX(i)<0) continue;
      low=Math.min(low,feet.getVertexPosition(i,point).applyMatrix4(feet.matrixWorld).y);
    }
    return low;
  }
  let samples=0;
  for(const sex of [0,1]) {
    look.apply({...p,sex});
    for(const [name,phases] of [["walk",[.0433,.3667,.8967,.92]],["run",[.13,.342,.38]]] as const) {
      const step=motion(name);
      for(const t of phases) {
        step(t,false);
        const low=height();
        if(low<.0006 || low>.02) continue;
        step(t);
        const high=height();
        assert.ok(high>low-.00046,"Detailed sole "+high+" m, captured sole "+low+" m");
        // The contact limit is above the floor in swing. A flat
        // cut through a curling pad leaves many vertices on that
        // plane even after the foot has left the ground.
        if(high>.002) {
          const ref=feet.geometry.getAttribute("headRest"),digit=feet.geometry.getAttribute("toePad");
          let flat=0;
          for(let i=0;i<ref.count;i++) if(ref.getX(i)>0 && digit.getZ(i)>=0) {
            const y=feet.getVertexPosition(i,point).applyMatrix4(feet.matrixWorld).y;
            if(y<high+.000004) flat++;
          }
          assert.ok(flat<12,"Airborne toe patch of "+flat+" coplanar vertices");
        }
        samples++;
      }
    }
  }
  assert.ok(samples>=4);
});

it("keeps the rear heel from folding under the Achilles in pointed kneeling poses",async()=>{
  const {look,feet,p,motion,plates,shin}=await actor();
  const point=new Vector3();
  for(const sex of [0,1]) {
    look.apply({...p,sex});
    for(const name of ["hero","heels","table"]) {
      motion(name)(.5);
      const nails=plates();
      let low=Infinity;
      for(let i=0;i<nails.geometry.getAttribute("position").count;i++)
        low=Math.min(low,nails.getVertexPosition(i,point).applyMatrix4(nails.matrixWorld).y);
      assert.ok(low>-.00005,"Plate penetration "+(-low)+" m");
      // Pointed toes can touch the floor with both shins in the air.
      // The dorsal arch and lower shafts share the seated support.
      if(name!=="table") {
        const clearance=(m:SkinnedMesh,side:number)=>{
          const p=m.geometry.getAttribute("headRest"),leg=m===shin;
          let gap=Infinity;
          for(let i=0;i<p.count;i++) {
            if(side*p.getX(i)<0) continue;
            const v=leg ? p.getY(i) : p.getZ(i);
            if(leg ? v<.136 || v>.27 : v<.085 || v>.13) continue;
            gap=Math.min(gap,m.getVertexPosition(i,point).applyMatrix4(m.matrixWorld).y);
          }
          assert.ok(gap>-.0001 && gap<.008,"Seated clearance "+gap+" m");
          return gap;
        };
        for(const m of [feet,shin]) {
          const left=clearance(m,1),right=clearance(m,-1);
          assert.ok(Math.abs(left-right)<.0005,"Uneven seated support under "+m.name);
        }
      }
      const ref=feet.geometry.getAttribute("headRest"),index=feet.geometry.index!;
      // A smooth midline alone can hide inverted faces either side
      // of the tendon. Compare posed triangles across shared edges.
      const rear=(i:number)=>ref.getZ(i)<-.014 && ref.getY(i)>.075 && ref.getY(i)<.113;
      const normal=new Map<number,Vector3>();
      const at=(i:number)=>feet.getVertexPosition(i,new Vector3()).applyMatrix4(feet.matrixWorld);
      let samples=0;
      for(let k=0;k<index.count;k+=3) {
        const i=index.getX(k),j=index.getX(k+1),l=index.getX(k+2);
        if(!rear(i) || !rear(j) || !rear(l)) continue;
        const a=at(i),n=at(j).sub(a).cross(at(l).sub(a));
        for(const [u,v] of [[i,j],[j,l],[l,i]] as const) {
          const id=Math.min(u,v)*ref.count+Math.max(u,v);
          const other=normal.get(id);
          if(other) {
            assert.ok(other.dot(n)>0,"Fold under the Achilles at "+u);
            samples++;
          } else normal.set(id,n);
        }
      }
      assert.ok(samples>50);
      for(const side of [-1,1]) {
        // The midline should advance towards the shin from the padded
        // heel. A small hollow above the calcaneus is expected.
        const contour:{h:number;z:number}[]=[];
        for(let i=0;i<ref.count;i++) {
          const h=ref.getY(i);
          if(h<.029 || h>.109 || ref.getZ(i)>-.017 || Math.abs(side*ref.getX(i)-.197)>.0018) continue;
          feet.getVertexPosition(i,point).applyMatrix4(feet.matrixWorld);
          contour.push({h,z:point.z});
        }
        assert.ok(contour.length>20);
        let high=-Infinity,dip=0;
        for(const {z} of contour.sort((a,b)=>a.h-b.h)) {
          high=Math.max(high,z);
          dip=Math.max(dip,high-z);
        }
        assert.ok(dip<.003,"Rear heel reversal "+dip+" m");
      }
    }
  }
});

it("closes both ankle rings while changing shin length and switching between foot meshes",async()=>{
  const {look,feet,p,motion,shin}=await actor();
  const point=new Vector3(),offset=new Vector3(),a=new Vector3(),b=new Vector3();
  const original=new Vector3(),fitted=new Vector3();
  function verify(shift:number) {
    const g=shin.geometry,ref=g.getAttribute("headRest"),positions=g.getAttribute("position");
    const seam=new Map<string,Vector3>();
    const key=()=>point.toArray().map(n=>Math.round(n*1.e5)).join("/");
    for(let i=0;i<ref.count;i++) {
      point.fromBufferAttribute(ref,i);
      if(point.y<.11 || point.y>.13) continue;
      const position=new Vector3().fromBufferAttribute(positions,i);
      position.addScaledVector(offset.fromBufferAttribute(g.getAttribute("segmentOffset"),i),shift);
      seam.set(key(),shin.applyBoneTransform(i,position).applyMatrix4(shin.matrixWorld));
    }
    const skin=feet.geometry,head=skin.getAttribute("headRest");
    const matched=new Set<string>();
    for(let i=0;i<head.count;i++) {
      point.fromBufferAttribute(head,i);
      if(point.y<.11 || point.y>.13) continue;
      const id=key(),joint=seam.get(id);
      if(!joint) continue;
      const delta=feet.getVertexPosition(i,point).applyMatrix4(feet.matrixWorld).distanceTo(joint);
      assert.ok(delta<.00001,"Ankle gap "+delta+" m");
      matched.add(id);
    }
    assert.equal(matched.size,40);
    // Compression must leave the ankle triangles facing outwards.
    const ix=skin.index!,pos=skin.getAttribute("position");
    for(let k=0;k<ix.count;k+=3) {
      const i=ix.getX(k);
      if(head.getY(i)<.04 || head.getY(i)>.13) continue;
      const area=(attr:typeof pos,target:Vector3)=>{
        point.fromBufferAttribute(attr,i);
        a.fromBufferAttribute(attr,ix.getX(k+1)).sub(point);
        b.fromBufferAttribute(attr,ix.getX(k+2)).sub(point);
        return target.crossVectors(a,b);
      };
      assert.ok(area(head,original).dot(area(pos,fitted))>0);
    }
  }
  for(const ratio of [0,2]) {
    p.ratio=ratio;
    look.apply({...p,sex:1,build:2,frame:2,stature:2,adiposity:4,thighs:3});
    const walk=motion("walk"),shift=kneeShift(p.ratio,"walk");
    walk(.897,false);
    verify(shift);
    walk(.897);
    verify(shift);
    const first=feet.geometry.getAttribute("position").array.slice();
    const kneel=motion("hero");
    kneel(.5);
    verify(0);
    kneel(.5,false);
    // Without a length offset, each unsplit ankle normal must
    // match the fitted triangles on the registered foot.
    const g=feet.geometry,ref=g.getAttribute("headRest"),actual=g.getAttribute("normal");
    const copy=g.clone();
    copy.computeVertexNormals();
    const expected=copy.getAttribute("normal");
    const indices=new Map<string,number>();
    for(let i=0;i<ref.count;i++) if(ref.getY(i)>.078 && ref.getY(i)<.111) {
      const id=point.fromBufferAttribute(ref,i).toArray().map(x=>Math.round(1.e5*x)).join();
      indices.set(id,indices.has(id) ? -1 : i);
    }
    let samples=0;
    for(const i of indices.values()) if(i>=0) {
      const dot=a.fromBufferAttribute(actual,i).dot(b.fromBufferAttribute(expected,i));
      assert.ok(dot>.9999,"Stale ankle normal at "+i);
      samples++;
    }
    assert.ok(samples>15);
    walk(.124,false);
    verify(shift);
    walk(.897);
    verify(shift);
    assert.deepEqual(feet.geometry.getAttribute("position").array,first);
  }
});

it("keeps the registered feet available behind shoes and restores the same ten nail beds",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const meshes=scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
  const skin=meshes.find(m=>!Array.isArray(m.material) && m.material.name.endsWith(".body"))!;
  const base=skin.geometry.getAttribute("position") as BufferAttribute;
  skin.geometry.setAttribute("headRest",base);
  const feet=footSurface(skin,trainingMesh(parseTraining(unpack("training")),skin));
  const mesh=scene.getObjectByName("Foot surface") as SkinnedMesh;
  const source=mesh.geometry;
  const rest=source.getAttribute("position") as BufferAttribute;
  const p={...profile(0,0),sex:0,footwear:0,nails:0};
  feet.fit(p);
  scene.updateMatrixWorld(true);
  feet.move(false,0);
  assert.equal(scene.getObjectByName("Toenails"),undefined);
  feet.move(true,0);
  const toes=scene.getObjectByName("Toenails") as SkinnedMesh;
  const {enamel}=toeFinish(toes);
  assert.equal(enamel.value,0);
  const nails=toes.geometry.getAttribute("position").array.slice();
  const joints=toes.geometry.getAttribute("skinIndex");
  const starts=toes.geometry.getAttribute("nailChart");
  const boundaries=[0,0];
  for(let i=0;i<starts.count;i++) {
    if(starts.getX(i)!==-1 || starts.getY(i)!==0 || starts.getZ(i)!==1) continue;
    const bone=skin.skeleton.bones[joints.getX(i)]!.name;
    assert.equal(starts.getW(i),boundaries[0]!+boundaries[1]!);
    assert.match(bone,/^(Left|Right)ToeBase$/);
    boundaries[Number(bone.startsWith("Right"))]!++;
  }
  assert.deepEqual(boundaries,[5,5]);
  const version=rest.version;
  feet.fit({...p,sex:1,frame:2,build:2,footwear:1,nails:2});
  feet.move(true,.112);
  assert.ok(rest.version>version && !toes.visible);
  assert.equal(mesh.geometry,source);
  const depth=mesh.customDepthMaterial;
  assert.ok(depth);
  const shader={uniforms:{},vertexShader:"#include <begin_vertex>",
    fragmentShader:"#include <clipping_planes_fragment>"} as WebGLProgramParametersWithUniforms;
  depth.onBeforeCompile(shader,undefined!);
  assert.ok(shader.vertexShader.includes("collarP=position;"));
  assert.ok(shader.fragmentShader.includes(shoeLiner));
  assert.equal(shader.uniforms.shod!.value,.112);
  feet.move(false,.022);
  assert.equal(shader.uniforms.shod!.value,.022);
  assert.equal(mesh.customDepthMaterial,depth);
  feet.move(true,0);
  assert.equal(mesh.customDepthMaterial,undefined);
  assert.ok(toes.visible);
  assert.equal(enamel.value,2);
  assert.notDeepEqual(toes.geometry.getAttribute("position").array,nails);
  feet.move(false,0);
  assert.ok(!toes.visible && mesh.geometry===source);
  feet.fit({...p,surface:1});
  feet.move(true,0);
  assert.ok(!toes.visible && mesh.geometry===source);
  feet.fit(p);
  feet.move(true,0);
  assert.ok(toes.visible && mesh.geometry!==source);
  assert.equal(enamel.value,0);
  assert.deepEqual(toes.geometry.getAttribute("position").array,nails);
});

// Normals alone can hide a ridge until it reaches the silhouette.
// Measure the dihedral angles of the two caps, above the welt.
function capAngle(shoe:SkinnedMesh["geometry"]) {
  const p=shoe.getAttribute("position"),part=shoe.getAttribute("shoePiece"),ix=shoe.index!;
  const inside=(i:number)=>p.getZ(i)>.155 && p.getY(i)>.003;
  const edges=new Map<number,Vector3>();
  let pairs=0,angle=0;
  for(let i=0;i<ix.count;i+=3) {
    if(part.getX(ix.getX(i))) continue;
    const ids=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];
    if(!ids.some(inside)) continue;
    const a=new Vector3().fromBufferAttribute(p,ids[0]!);
    const b=new Vector3().fromBufferAttribute(p,ids[1]!);
    const c=new Vector3().fromBufferAttribute(p,ids[2]!);
    const n=b.sub(a).cross(c.sub(a)).normalize();
    for(let k=0;k<3;k++) {
      const u=ids[k]!,v=ids[(k+1)%3]!;
      if(!inside(u) || !inside(v)) continue;
      const key=Math.min(u,v)*p.count+Math.max(u,v);
      const prior=edges.get(key);
      if(!prior) edges.set(key,n);
      else {
        pairs++;
        angle=Math.max(angle,n.angleTo(prior));
      }
    }
  }
  assert.ok(pairs>300);
  return angle*180/Math.PI;
}

it("seats each shoe collar and keeps its welt off the support plane at toe-off",async()=>{
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async()=>({width:1,height:1})});
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(file("athlete.glb")).buffer,"");
  const pose=makePose(scene,captures);
  const meshes=scene.getObjectsByProperty("isSkinnedMesh",true) as SkinnedMesh[];
  const skin=meshes.find(m=>!Array.isArray(m.material) && m.material.name.endsWith(".body"))!;
  const data=parseTraining(unpack("training")),body=trainingMesh(data,skin);
  const rack=shoeRack(skin,mannequin(skin,body,data),parseCollection(unpack("footwear"),footwear));
  const trim=rack.mesh.getObjectByName("Shoe lining") as SkinnedMesh;
  const cords=rack.mesh.getObjectByName("Laces") as SkinnedMesh;
  const point=new Vector3();
  for(const sex of [0,1]) for(let pair=1;pair<=6;pair++) {
    const p={...profile(0,0),sex,footwear:pair};
    rack.apply(p);
    const shoe=rack.mesh.geometry;
    const panels=shoe.getAttribute("shoePiece"),faces=shoe.index!;
    assert.equal(panels.count,shoe.getAttribute("position").count);
    const pieces=new Set(panels.array);
    assert.ok(pieces.has(0) && pieces.has(2));
    assert.equal(pieces.has(1),pair<5);
    // The tread channel follows the curved sole in the shoe's rest
    // space. Keep it off the upper, laces and exposed sock.
    const depth=shoe.getAttribute("treadDepth"),down=shoe.getAttribute("normal");
    assert.equal(depth.count,panels.count);
    let wall=0,core=0;
    for(let i=0;i<panels.count;i++) {
      const d=depth.getX(i);
      if(pair<=2 || panels.getX(i)!==2) assert.equal(d,0);
      else if(d<24) wall++;
      else if(d>128 && down.getY(i)<-.72) core++;
    }
    if(pair>2) assert.ok(wall>30 && core>10);
    // The shader selects fabric by island. An interpolated panel
    // number would put slivers of cotton across the leather or tread.
    for(let i=0;i<faces.count;i+=3) {
      const k=panels.getX(faces.getX(i));
      assert.equal(panels.getX(faces.getX(i+1)),k);
      assert.equal(panels.getX(faces.getX(i+2)),k);
    }
    if(pair>=3 && pair<=5) {
      const angle=capAngle(shoe);
      assert.ok(angle<(pair===5 ? 26 : 36),"Leather cap angle "+angle+"°");
    }
    if(pair===5) {
      const pos=shoe.getAttribute("position"),normal=shoe.getAttribute("normal");
      const seen=new Map<string,Vector3>();
      let splits=0;
      for(let i=0;i<pos.count;i++) {
        if(panels.getX(i) || pos.getY(i)<.036 || pos.getY(i)>.162) continue;
        const key=[pos.getX(i),pos.getY(i),pos.getZ(i)].map(v=>Math.round(1.e5*v)).join(",");
        const prior=seen.get(key);
        point.fromBufferAttribute(normal,i);
        if(!prior) seen.set(key,point.clone());
        else {
          assert.ok(point.dot(prior)>.999,"Split normal across the ankle");
          splits++;
        }
      }
      assert.ok(splits>8);
    }
    const bands=shoeOpenings(shoe);
    assert.equal(soleSeams(shoe).length,2);
    assert.equal(bands.length,pair<5 ? 6 : 2);
    assert.ok(bands[0]!.center.x*bands[1]!.center.x<0);
    assert.ok(rack.footing && (rack.footing.rise??0)>0);
    pose("calf",sample("calf",.5),.86,0,rack.footing);
    scene.updateMatrixWorld(true);
    const liner=rack.show("calf",true);
    for(const band of bands.slice(0,2)) {
      assert.ok(band.points.every(p=>p.y>liner));
    }
    const lift=rack.lift();
    const g=trim.geometry,index=g.getAttribute("seam"),pos=g.getAttribute("position");
    if(pair<=2) {
      let highest=-Infinity,foam=false;
      for(let i=0;i<pos.count;i++) {
        if(index.getW(i)===pair) foam=true;
        if(index.getW(i)<0 && pos.getZ(i)>.048) highest=Math.max(highest,pos.getY(i));
      }
      // The lining's free edge sits well inside the heel cup. The
      // padded collar should meet the upper and roll over the tongue.
      assert.ok(foam && highest>.104 && highest<.127,"Tongue height "+highest+" m");
    }
    let low=Infinity;
    for(let i=0;i<pos.count;i++) if(index.getZ(i)===2)
      low=Math.min(low,trim.getVertexPosition(i,point).applyMatrix4(trim.matrixWorld).y+lift);
    assert.ok(low>-.0001 && low<.021,"Welt height "+low+" m");
    if(cords.visible) {
      const strand=cords.geometry.getAttribute("braid");
      const parts=new Set(Array.from({length:strand.count},(_,i)=>strand.getZ(i)));
      assert.deepEqual(parts,new Set([0,1,2]));
      const fall=cords.morphTargetInfluences!.slice();
      assert.ok(fall.every(v=>v>.2 && v<.99));
      pose("walk",sample("walk",.09),.86,0,rack.footing);
      scene.updateMatrixWorld(true);
      rack.show("walk",true);
      const turn=cords.morphTargetInfluences!;
      assert.ok(Math.abs(turn[0]!-turn[1]!)>.2);
      const shifts=cords.geometry.morphAttributes.position!;
      for(let j=0;j<2;j++) {
        const slide=shifts[j]!,pos=cords.geometry.getAttribute("position");
        let tip=0;
        for(let i=0;i<slide.count;i++) {
          const amount=point.fromBufferAttribute(slide,i).length();
          if(strand.getZ(i)===1 || (pos.getX(i)<0)!==!!j) assert.equal(amount,0);
          if(strand.getZ(i)===2) tip=Math.max(tip,amount);
        }
        assert.ok(tip>.002 && tip<.007);
      }
      pose("calf",sample("calf",.5),.86,0,rack.footing);
      scene.updateMatrixWorld(true);
      rack.show("calf",true);
      assert.deepEqual(cords.morphTargetInfluences,fall);
    }
    rack.show("table",false);
    rack.apply(p);
    assert.equal(rack.mesh.geometry,shoe);
    assert.equal(shoeOpenings(shoe),bands);
  }
});

it("limits the raised shoe liner to the toe chart with the hands in front of the body",()=>{
  // The same predicate is inserted in the shared skin and depth shaders.
  // Its scalar comparisons and boolean operators have identical semantics
  // in GLSL and JS. Exercise the emitted expression on bind-space samples.
  const expression=shoeLiner.match(/if\(([^{};]+)\) discard;/)?.[1];
  assert.ok(expression);
  const gate=new Script(expression);
  const hidden=(y:number,z:number)=>gate.runInNewContext({browPoint:{y,z}});
  assert.equal(hidden(.031,.179),true,"toe");
  assert.equal(hidden(.018,.145),true,"ball");
  assert.equal(hidden(.035,.14),false,"instep");
  assert.equal(hidden(1.622,.181),false,"nose");
  assert.equal(hidden(.996,.312),false,"fingertip");
  assert.equal(hidden(1.356,.211),false,"upper arm");
});
