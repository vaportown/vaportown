import { illuminate } from "./fitness-kinetic-party-lamp";
import { wristStation,wristTilt } from "./fitness-jewelry-size";
import { handPoint } from "./fitness-hand-rig";
import * as T from "three";
import { braceletAt,ringAt } from "./fitness-jewelry-presets";
import { ringGeometry,type Setting } from "./fitness-jewelry-bands";
import { braceletGeometry } from "./fitness-jewelry-bracelets";
import { wristRotation } from "./fitness-wrist";
import type { Profile } from "./roster";

const sides=["Left","Right"];
const digits=["Thumb","Index","Middle","Ring","Pinky"];
const clamp=T.MathUtils.clamp;
const smooth=T.MathUtils.smoothstep;

function clear(group:T.Group) {
  group.removeFromParent();
  for(const node of group.children) {
    const mesh=node as T.Mesh<T.BufferGeometry,T.Material>;
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}

// Rigid local frame on a finger or distal forearm. The transform gives
// millimetres in the measured section with the flexor side facing -Y.
function section(skin:T.SkinnedMesh,side:number,digit:number,setting:Setting) {
  const wrist=digit<0,thumb=digit===0;
  const {bones,boneInverses}=skin.skeleton;
  const prefix=sides[side]!,palm=prefix+"Hand",base=palm+(digits[digit]??"");
  const id=(name:string)=>bones.findIndex(b=>b.name===name);
  const inverse=skin.bindMatrix.clone().invert();
  const at=(name:string)=>new T.Vector3().setFromMatrixPosition(
    new T.Matrix4().multiplyMatrices(inverse,boneInverses[id(name)]!.clone().invert()));
  const first=thumb ? 2 : 1;
  const joint=wrist ? prefix+"ForeArm" : base+first;
  const index=id(joint),hand=id(palm);
  const pivot=at(palm);
  const start=wrist ? pivot : at(joint);
  const axis=wrist ? pivot.clone().sub(at(joint)) : at(base+(first+1)).sub(start);
  // The thumb metacarpal is inside the palm. Its second segment is
  // the first uncovered phalanx. The short pinky also needs more room
  // beyond its web. Keep broad bands between the neighbouring folds.
  const u=wrist ? -wristStation(setting.style,setting.size)
    : [.552,.534,.588,.611,.718][digit]!*axis.length();
  axis.normalize();
  const along=at(palm+"Middle1").sub(pivot).normalize();
  const across=at(palm+"Pinky1").sub(at(palm+"Index1")).projectOnPlane(along).normalize();
  const dorsal=along.cross(across).multiplyScalar(side ? -1 : 1);
  if(thumb)dorsal.multiplyScalar(.38).sub(across);
  const x=dorsal.cross(axis).normalize(),y=axis.clone().cross(x);
  const origin=start.clone().addScaledVector(axis,u);
  const frame=new T.Matrix4().makeBasis(x,y,axis).setPosition(origin);
  const cut=frame.clone().invert();
  const bone=bones[index]!,rest=boneInverses[index]!.clone().multiply(skin.bindMatrix);
  const target=new T.Matrix4(),relative=new T.Matrix4(),roll=new T.Matrix4();
  const tilt=new T.Quaternion();
  const swing=new T.Vector4(),q=new T.Quaternion(),turn=new T.Quaternion(),bend=new T.Quaternion(),dir=new T.Vector3();
  const handBind=boneInverses[hand]!.clone().multiply(skin.bindMatrix);
  const bonePose=new T.Matrix4(),local=new T.Matrix4();
  const name=(wrist ? "Bracelet " : "Ring ")+prefix+(wrist ? "" : " "+digits[digit]);
  const joints=wrist ? [index,hand] : [id(base+"1"),id(base+"2"),id(base+"3")];
  function orient() {
    bonePose.multiplyMatrices(bone.matrixWorld,rest);
    local.copy(bonePose).invert();
    if(wrist) {
      // Match the two rotations applied to the skin in fitness-wrist.
      // Follow the local bend at the band, not the full palm rotation.
      relative.multiplyMatrices(local,bones[hand]!.matrixWorld).multiply(handBind);
      q.setFromRotationMatrix(relative).normalize();
      const angle=wristRotation(q,axis,swing);
      turn.setFromAxisAngle(axis,angle*smooth(u,-.148,.014));
      dir.set(swing.x,swing.y,swing.z);
      bend.setFromAxisAngle(dir,swing.w*smooth(u,-.05,.034));
      roll.makeRotationFromQuaternion(bend.multiply(turn));
      dir.copy(pivot).applyMatrix4(roll).negate().add(pivot);
      roll.setPosition(dir);
      bonePose.multiply(roll);
      // The swing axis is invariant under its own rotation. Express it
      // in the rolled cuff frame before pitching about the strap centre.
      dir.set(swing.x,swing.y,swing.z).applyQuaternion(turn.conjugate()).transformDirection(cut);
      tilt.setFromAxisAngle(dir,wristTilt(u,swing.w));
    }
    return target.multiplyMatrices(bonePose,frame);
  }
  return {cut,frame,index,joints,name,orient,wrist,side,digit,tilt};
}
type Section=ReturnType<typeof section>;
type Shape={x:number;y:number;rx:number;ry:number};

// Split the actual triangles at the wearing station. A nearest vertex
// query alone is sensitive to topology, especially at the thumb web.
// Keep the candidates for neighbouring planes so the same section can
// be evaluated after skinning, including after a seek or grip change.
function sampleSection(mesh:T.SkinnedMesh,site:Section) {
  const evaluate=handPoint(mesh);
  const g=mesh.geometry;
  const positions=g.getAttribute("position"),weights=g.getAttribute("skinWeight"),joints=g.getAttribute("skinIndex");
  const slot=new Int32Array(positions.count),ids:number[]=[],edges:number[]=[];
  const point=new T.Vector3(),values:number[]=[];
  const size=site.wrist ? 49 : 22;
  for(let i=0;i<positions.count;i++) {
    point.fromBufferAttribute(positions,i);
    if((site.side===0)!==(point.x>0) || Math.abs(point.x)<.315)continue;
    point.applyMatrix4(site.cut).multiplyScalar(1000);
    if(Math.abs(point.z)>(site.wrist ? 26 : 15) || Math.abs(point.x)>size || Math.abs(point.y)>size)continue;
    let w=0;
    for(let k=0;k<4;k++)if(site.joints.includes(joints.getComponent(i,k)))w+=weights.getComponent(i,k);
    if(w<.295)continue;
    slot[i]=ids.push(i);
    values.push(point.x,point.y,point.z);
  }
  const index=g.index?.array;
  const count=index?.length??positions.count;
  const range=site.wrist ? 1 : 5.5;
  for(let i=0;i<count;i+=3) {
    const a=slot[index?.[i]??i]!,b=slot[index?.[i+1]??(i+1)]!,c=slot[index?.[i+2]??(i+2)]!;
    if(!a && !b && !c)continue;
    edge(a,b);edge(b,c);edge(c,a);
  }
  function edge(a:number,b:number) {
    if(!a || !b || a>b)return;
    const i=(a-1)*3,j=(b-1)*3;
    if(Math.min(values[i+2]!,values[j+2]!)>range || Math.max(values[i+2]!,values[j+2]!)< -range)return;
    edges.push(i,j);
  }
  const verts=new Float64Array(values);
  const bounds:Shape={x:0,y:0,rx:0,ry:0};
  function measure() {
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    for(let k=0;k<edges.length;k+=2) {
      const a=edges[k]!,b=edges[k+1]!,u=verts[a+2]!,v=verts[b+2]!;
      if(u*v>0 || u===v)continue;
      const f=u/(u-v);
      const x=verts[a]!*(1-f)+verts[b]!*f;
      const y=verts[a+1]!*(1-f)+verts[b+1]!*f;
      // Reject a disconnected edge on the other side of a shared web.
      if(!site.wrist && (Math.abs(x)>(site.digit===0 ? 16.1 : 13.75) || y< -21 || y>13))continue;
      x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
    }
    bounds.x=.5*(x0+x1);
    bounds.y=.5*(y0+y1);
    bounds.rx=.5*(x1-x0);
    bounds.ry=.5*(y1-y0);
    if(!(bounds.rx>3 && bounds.ry>3))return;
    return bounds;
  }
  const bind=measure();
  const radius=[10.4,9.614,9.981,9.836,7.865][site.digit]??30;
  const shape=bind ? {...bind} : {x:0,y:site.wrist ? 2 : -4,rx:radius,ry:.926*radius};
  const toLocal=new T.Matrix4();
  const active=ids.map(()=>false);
  for(const j of edges)active[j/3]=true;
  const sample=ids.flatMap((id,k)=>active[k] ? [{id,k:k*3}] : []);
  function update(pose:T.Matrix4) {
    if(site.wrist)return shape;
    toLocal.copy(pose).invert().multiply(mesh.matrixWorld);
    for(let i=0;i<sample.length;i++) {
      const {id,k}=sample[i]!;
      evaluate(id,point);
      point.applyMatrix4(toLocal).multiplyScalar(1000).toArray(verts,k);
    }
    return measure()??shape;
  }
  return {shape,update};
}

function mount(skin:T.SkinnedMesh,mesh:T.SkinnedMesh,model:T.Object3D,side:number,digit:number,config:Setting) {
  const site=section(skin,side,digit,config);
  const {shape,update}=sampleSection(site.wrist ? skin : mesh,site);
  const ease=site.wrist ? config.style===9 ? 1.12 : 1.465 : .243;
  const oval={x:shape.rx+ease,y:shape.ry+ease};
  const group=site.wrist ? braceletGeometry(site.name,config,oval) : ringGeometry(site.name,config,oval);
  group.matrixAutoUpdate=false;
  model.add(group);
  const fit=new T.Matrix4(),millimetre=new T.Vector3(.001,.001,.001);
  function position(root:T.Matrix4,support:boolean) {
    const pose=site.orient();
    const live=update(pose);
    // Distribute compression on the soft pad. Keep the back of a ring
    // in contact with the moving extensor side through a tightly curled
    // grip, without scaling the stone itself as the pad flattens.
    const height=live.y+live.ry;
    const x=shape.x+clamp(live.x-shape.x,-1.571,1.571);
    const y=shape.y+clamp(height-shape.y-shape.ry,-3.74,3.74)+(support ? .39 : 0);
    fit.makeRotationFromQuaternion(site.tilt).scale(millimetre).setPosition(.001*x,.001*y,0);
    group.matrix.multiplyMatrices(root,pose).multiply(fit);
    group.matrixWorldNeedsUpdate=true;
  }
  const lights=site.wrist && config.style>=10 ? group.children.map(o=>(o as T.Mesh<T.BufferGeometry,T.Material>).material) : [];
  return {group,position,lights};
}

// The unadorned actor pays no per-frame fitting or mesh cost. Rebuild
// only the edited slot, or refit all active slots after a shape change.
export function handJewelry(skin:T.SkinnedMesh,model:T.Object3D) {
  const slots=new Map<number,ReturnType<typeof mount>&{key:string}>();
  const root=new T.Matrix4();
  let profile:Profile|undefined,previous:T.SkinnedMesh|undefined,dirty=false,selected=false;
  function dispose() {
    for(const item of slots.values())clear(item.group);
    slots.clear();
    previous=undefined;
    selected=false;
  }
  return {
    fit(p:Profile) {
      profile=p;
      selected=false;
      for(let i=0;i<2;i++) {
        if(braceletAt(p,i).style)selected=true;
        for(let j=0;j<5;j++)if(ringAt(p,i,j).style)selected=true;
      }
      if(!selected)dispose();
      dirty=selected;
    },
    move(active:boolean,motion:string,detailed?:T.SkinnedMesh,phase=0) {
      if(!selected || !profile)return;
      if(!active) {
        for(const item of slots.values())item.group.visible=false;
        return;
      }
      const mesh=detailed??skin;
      if(dirty || previous!==mesh) {
        const p=profile;
        const fit=[p.sex,p.frame,p.stature,p.ratio,p.volume,p.adiposity,p.arms,p.definition,
          p.build,p.age,p.waist,Boolean(detailed)].join("/");
        for(let i=0;i<12;i++) {
          const side=i%2,digit=Math.floor(i/2)-1;
          const setting=digit<0 ? braceletAt(p,side) : ringAt(p,side,digit);
          const item=slots.get(i);
          if(!setting.style && !item)continue;
          const key=[fit,setting.style,setting.size,setting.metal,setting.finish,setting.gem].join("/");
          if(item?.key===key)continue;
          if(item){clear(item.group);slots.delete(i);}
          if(setting.style)slots.set(i,{key,...mount(skin,mesh,model,side,digit,setting)});
        }
        previous=mesh;
        dirty=false;
      }
      root.copy(model.matrixWorld).invert();
      const support=motion==="cat" || motion==="table";
      for(const item of slots.values()) {
        item.group.visible=true;
        item.position(root,support);
        for(const light of item.lights)illuminate(light,profile.partyColor,profile.pulse,phase);
      }
    },
    dispose,
  };
}
