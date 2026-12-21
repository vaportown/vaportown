import * as T from "three";
import { sounds, type Head } from "./fitness-head";
import { mouthLight, type oralContact } from "./fitness-oral";
import type { facePerformance } from "./fitness-voice";

const cache=new WeakMap<Head,{position:T.BufferAttribute;normal:T.BufferAttribute}[]>();

// Build relative normal deltas once per template. The rig already has
// gaze, blink, smile, and inner-brow targets. Append to their indices.
function speechShapes(data:Head,source:T.BufferGeometry,jaw:number) {
  const saved=cache.get(data);
  if(saved) return saved;
  const work=new T.BufferGeometry();
  const position=source.getAttribute("position");
  const p=new T.Float32BufferAttribute(new Float32Array(position.count*3),3);
  work.setIndex(source.index);
  work.setAttribute("position",p);
  const rest=Float32Array.from(p.array,(_,i)=>position.getComponent(Math.floor(i/3),i%3));
  p.copyArray(rest);
  work.computeVertexNormals();
  const normals=new Float32Array(work.getAttribute("normal").array);
  const result=sounds.map(sound=>{
    const block=data.blocks.get("sound:"+sound)!;
    const offset=new Float32Array(rest.length);
    for(let i=0;i<block.length;i+=4) {
      const j=block[i]!*3;
      for(let k=0;k<3;k++) offset[j+k]=block[i+k+1]!/data.unit;
    }
    // The transferred jaw opening mainly lowers the bottom lip. The
    // upper lip also rolls up over the incisors. Keep the lower lip and
    // the back of the mouth out of this correction.
    if(sound==="open") {
      const index=source.getAttribute("skinIndex"),weights=source.getAttribute("skinWeight");
      for(let i=0;i<position.count;i++) {
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        if(y<1.574 || y>1.603 || z<.128 || Math.abs(x)>.033) continue;
        let lower=false;
        for(let k=0;k<4;k++) if(index.getComponent(i,k)===jaw && weights.getComponent(i,k)>.1) lower=true;
        if(lower) continue;
        const lip=Math.exp(-((x/.021)**2)-((y-1.582)/.011)**2);
        offset[3*i+1]=offset[3*i+1]!+.0067*lip*T.MathUtils.smoothstep(z,.128,.151);
      }
    }
    if(sound==="draw" || sound==="round" || sound==="wide") {
      for(let i=0;i<position.count;i++) {
        const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
        if(y<1.533 || y>1.655 || z<.06 || Math.abs(x)>.084) continue;
        const gate=T.MathUtils.smoothstep(z,.067,.123)*T.MathUtils.smoothstep(y,1.533,1.552)*
          (1-T.MathUtils.smoothstep(y,1.637,1.65));
        // Shorten and lift the cheek as the corner retracts. Rounding
        // draws the commissure inward while preserving the central lip.
        const pad=gate*Math.exp(-(((Math.abs(x)-.044)/.024)**2)-((y-1.612)/.024)**2);
        const corner=gate*Math.exp(-(((Math.abs(x)-.024)/.016)**2)-((y-1.583)/.014)**2);
        const lateral=Math.tanh(121*x);
        const pull=sound==="draw" ? 1 : sound==="wide" ? .23 : -.43;
        offset[3*i]=offset[3*i]!+lateral*(.0018*pad+.0033*corner)*pull;
        offset[3*i+1]=offset[3*i+1]!+(.0046*pad+.0022*corner)*pull;
        offset[3*i+2]=offset[3*i+2]!+(.0029*pad-.0017*corner)*pull;
      }
    }
    for(let i=0;i<rest.length;i++) p.array[i]=rest[i]!+offset[i]!;
    work.computeVertexNormals();
    const normal=Float32Array.from(work.getAttribute("normal").array,(v,i)=>v-normals[i]!);
    return {position:new T.BufferAttribute(offset,3),normal:new T.BufferAttribute(normal,3)};
  });
  cache.set(data,result);
  return result;
}

// Apply the same outer-brow lift to the hairs as to the skin. Reuse
// the attachment map so the roots follow the animated arch on both
// sides, even when the eyebrow shape or spacing changes.
export function animateBrows(skin:T.SkinnedMesh,brows:T.SkinnedMesh,transfer:(v:Float32Array)=>Float32Array) {
  const position=brows.geometry.morphAttributes.position!;
  const normal=brows.geometry.morphAttributes.normal;
  const slot=skin.morphTargetDictionary!["sound:arch"]!;
  function map(source:T.BufferAttribute|T.InterleavedBufferAttribute) {
    return new T.BufferAttribute(transfer(source.array as Float32Array).slice(),3);
  }
  const index=position.length;
  position.push(map(skin.geometry.morphAttributes.position![slot]!));
  if(normal) normal.push(map(skin.geometry.morphAttributes.normal![slot]!));
  const values=brows.morphTargetInfluences!,ids=brows.morphTargetDictionary!;
  ids["sound:arch"]=index;
  values.push(0);
  return ()=>{
    values[index]=skin.morphTargetInfluences![slot]!;
    values[ids.browInnerUp!]=skin.morphTargetInfluences![skin.morphTargetDictionary!.browInnerUp!]!;
  };
}

export function facialMotion(model:T.Object3D,skin:T.SkinnedMesh,data:Head) {
  const g=skin.geometry,values=skin.morphTargetInfluences!,targets=skin.morphTargetDictionary!;
  if(!g.morphTargetsRelative || !g.morphAttributes.position || !g.morphAttributes.normal)
    throw Error("Missing face targets");
  // Some imported facial units contain small deltas on the shoulder
  // seam. The neighbouring arm patch follows only the bones there.
  const rest=g.getAttribute("position");
  for(let i=0;i<rest.count;i++) {
    const y=rest.getY(i);
    if(y>=1.54) continue;
    const w=T.MathUtils.smoothstep(y,1.518,1.54);
    for(const group of [g.morphAttributes.position,g.morphAttributes.normal])
      for(const attr of group) attr.setXYZ(i,w*attr.getX(i),w*attr.getY(i),w*attr.getZ(i));
  }
  const base=values.length;
  speechShapes(data,g,skin.skeleton.bones.findIndex(b=>b.name==="Jaw")).forEach(({position,normal},index)=>{
    g.morphAttributes.position!.push(position);
    g.morphAttributes.normal!.push(normal);
    targets["sound:"+sounds[index]]=base+index;
    values.push(0);
  });
  const head=model.getObjectByName("Head")!,headBind=head.quaternion.clone();
  const nod=new T.Euler(),turn=new T.Quaternion();
  const pitch=(name:string)=>{
    const bone=model.getObjectByName(name)!,bind=bone.quaternion.clone();
    const axis=new T.Vector3(1,0,0).applyQuaternion(head.getWorldQuaternion(new T.Quaternion()).invert());
    return (angle:number)=>bone.quaternion.setFromAxisAngle(axis,angle).multiply(bind);
  };
  const jaw=pitch("Jaw"),left=pitch("LeftEye"),right=pitch("RightEye");
  return (action:ReturnType<typeof facePerformance>,portrait:boolean,seconds:number,vertical:number,horizontal:number,natural:boolean)=>{
    for(let i=0;i<sounds.length;i++) values[base+i]=action[sounds[i]!];
    values[targets.mouthSmileLeft!]=action.left;
    values[targets.mouthSmileRight!]=action.right;
    values[targets.browInnerUp!]=action.brow;
    jaw(action.jaw);
    left(-vertical);
    right(-vertical);
    if(portrait) {
      const t=natural ? seconds : 0;
      const yaw=natural ? .029*Math.sin(t*1.79)+.038*horizontal : 0;
      nod.set(.015*Math.sin(t*2.62)+.014*action.open,yaw,.018*Math.sin(t*1.08),"YXZ");
      head.quaternion.copy(headBind).multiply(turn.setFromEuler(nod));
    }
    // Neck triangles in the chest volume integral carry some jaw
    // weight. Publish the new head and child transforms before sampling
    // that integral, including when seeking to a previous syllable.
    head.updateWorldMatrix(true,true);
  };
}

// The exported lower teeth split their weight evenly between the skull
// and mandible. They should be rigid on the jaw. The tongue follows the
// floor of the mouth and stays behind the incisors.
export function bindMouth(mesh:T.SkinnedMesh,tongue:boolean,mouth:ReturnType<typeof oralContact>) {
  const index=mesh.geometry.getAttribute("skinIndex");
  const weight=mesh.geometry.getAttribute("skinWeight");
  const jaw=mesh.skeleton.bones.findIndex(b=>b.name==="Jaw");
  const head=mesh.skeleton.bones.findIndex(b=>b.name==="Head");
  if(jaw<0 || head<0) throw Error("Missing jaw");
  for(let i=0;i<index.count;i++) {
    let lower=false;
    for(let j=0;j<4;j++) if(index.getComponent(i,j)===jaw && weight.getComponent(i,j)>.1) lower=true;
    index.setXYZW(i,head,jaw,0,0);
    const influence=tongue ? .72 : Number(lower);
    weight.setXYZW(i,1-influence,influence,0,0);
  }
  index.needsUpdate=weight.needsUpdate=true;
  const m=mesh.material as T.MeshStandardMaterial;
  m.roughness=tongue ? .57 : .43;
  m.color.setHex(tongue ? 0x9a6358 : 0xf2e4d1);
  // Attenuate the direct studio light inside the oral cavity.
  m.customProgramCacheKey=()=>tongue ? "tongue" : "teeth";
  m.onBeforeCompile=shader=>mouthLight(shader,mouth,tongue);
}
