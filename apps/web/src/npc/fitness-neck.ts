import * as T from "three";
import type { Profile } from "./roster";
import type { garmentSurface } from "./fitness-surface";
import { preserveFlex } from "./fitness-flex";
import { adiposity } from "./fitness-physique";

const {smoothstep:smooth,clamp}=T.MathUtils;
const hill=(x:number)=>Math.exp(-x*x);

// Measure the skull in the rib cage frame, after retargeting. A character
// leaning forward, moving on screen, or turning as a unit has zero change.
// The mastoid, manubrium, and medial clavicle points are rig landmarks.
// Shortening is a visual driver, not a measurement of muscle force.
export function neckMotion(skin:T.SkinnedMesh) {
  const {bones,boneInverses}=skin.skeleton;
  const chest=bones.findIndex(b=>b.name==="Spine2"),skull=bones.findIndex(b=>b.name==="Head");
  const relative=new T.Matrix4(),angles=new T.Euler(0,0,0,"YXZ");
  const sides=[1,-1].map(sign=>{
    const mastoid=new T.Vector3(.063*sign,1.582,.022);
    const sternum=new T.Vector3(.012*sign,1.411,.109);
    const collar=new T.Vector3(.044*sign,1.417,.102);
    const length=(v:T.Vector3)=>.62*v.distanceTo(sternum)+.38*v.distanceTo(collar);
    return {mastoid,length,base:length(mastoid),sign};
  });
  const delta=new T.Vector3(),pose={value:new T.Vector4()};
  const contraction=(index:number)=>{
    const {mastoid,length,base,sign}=sides[index]!;
    const distance=length(delta.copy(mastoid).applyMatrix4(relative));
    const shortening=(base-distance)/base;
    const turn=sign*(-angles.y-1.13*angles.z);
    return clamp(.52*turn+1.7*shortening+.32*angles.x,0,1);
  };
  return {
    pose,
    sample() {
      relative.multiplyMatrices(bones[chest]!.matrixWorld,boneInverses[chest]!).invert()
        .multiply(bones[skull]!.matrixWorld).multiply(boneInverses[skull]!);
      angles.setFromRotationMatrix(relative,"YXZ");
      return pose.value.set(contraction(0),contraction(1),clamp(angles.x,-.67,.82),clamp(angles.z,-.72,.72));
    },
  };
}

// Neck and shoulder share a welded surface. The two heads on each side
// approach the ear together. The broader rear fibres fan out along the
// upper trapezius. All widths and amplitudes here are in bind metres.
function section(p:T.Vector3) {
  const x=Math.abs(p.x),y=p.y,z=p.z;
  const t=clamp((y-1.407)/.128,0,1);
  const angle=Math.atan2(x,z-(.008+.017*t));
  const front=smooth(z,.011,.075);
  const rear=1-smooth(z,-.022,.02);
  const gate=smooth(y,1.397,1.421)*(1-smooth(y,1.488,1.508))*(1-smooth(x,.091,.124));
  const path=angle-(.118+.866*t+.32*t*t);
  const u=path*.066;
  const width=.005+.0072*Math.sin(Math.PI*t);
  const medial=hill(u/width);
  const lateral=hill((u-.021*(1-t))/(.007+.006*t));
  const edge=hill((u+.014)/.007)+.65*hill((u-.027)/.012);
  const cord=medial+.61*lateral-.33*edge;
  const throat=front*hill((y-1.468)/.013)*hill(x/.012);
  const hollow=front*hill(x/.014)*hill((y-1.416)/.014);
  const trap=rear*(.93*hill((x-.029-.21*(1.48-y))/.024)-.55*hill(x/.011));
  const column=hill((y-1.463)/.044);
  const sternum=hill((y-1.421-.107*x+.002*Math.sin(59*x))/.006)*smooth(x,.004,.024);
  return [
    gate*(.00109*cord+.0012*trap*column-.00156*hollow+.00135*front*sternum),
    gate*throat*.00322,
    gate*(p.x>0 ? 1 : 0)*(.0018*cord+.00105*trap*column),
    gate*(p.x<0 ? 1 : 0)*(.0018*cord+.00105*trap*column),
    gate*column*(.0012*(1-front)+.0011*front*hill((y-1.444)/.014)-.0011*front*hill((y-1.457)/.007)),
  ];
}

export function neckShape(surface:ReturnType<typeof garmentSurface>,skin:T.SkinnedMesh,boundary:(i:number)=>boolean) {
  const g=surface.geometry;
  const rest=g.getAttribute("headRest"),start=g.morphAttributes.position!.length;
  const vectors=new T.BufferGeometry().setIndex(g.index);
  vectors.setAttribute("position",rest);
  surface.normals(vectors);
  const normal=vectors.getAttribute("normal").clone();
  const carrier=new Float32Array(rest.count);
  const fields=Array.from({length:5},()=>new T.BufferAttribute(new Float32Array(rest.count*3),3));
  const p=new T.Vector3(),n=new T.Vector3();
  for(let i=0;i<rest.count;i++) {
    p.fromBufferAttribute(rest,i);
    if(boundary(i) || Math.abs(p.x)>.124 || p.y<=1.397 || p.y>=1.508) continue;
    carrier[i]=smooth(p.y,1.397,1.421)*(1-smooth(p.y,1.488,1.508))*(1-smooth(Math.abs(p.x),.091,.124));
    n.fromBufferAttribute(normal,i);
    for(const [k,length] of section(p).entries()) {
      fields[k]!.setXYZ(i,n.x*length,n.y*length,n.z*length);
    }
  }
  // Use the renderer's relative morph path for both the surface and
  // its shadow. Build the normal changes once per mesh.
  const target=rest.clone() as T.BufferAttribute;
  vectors.setAttribute("position",target);
  for(const field of fields) {
    for(let i=0;i<rest.count;i++) {
      p.fromBufferAttribute(rest,i).add(n.fromBufferAttribute(field,i));
      target.setXYZ(i,p.x,p.y,p.z);
    }
    preserveFlex(g,rest,target,field,normal,carrier);
    surface.normals(vectors);
    const normals=vectors.getAttribute("normal").clone() as T.BufferAttribute;
    for(let i=0;i<rest.count;i++) {
      if(boundary(i)) n.setScalar(0);
      else n.fromBufferAttribute(normals,i).sub(p.fromBufferAttribute(normal,i));
      normals.setXYZ(i,n.x,n.y,n.z);
    }
    g.morphAttributes.position!.push(field);
    g.morphAttributes.normal!.push(normals);
  }
  const motion=neckMotion(skin);
  let prominence=0,definition=0;
  return {
    pose:motion.pose,
    fit(p:Profile) {
      const cover=1-.68*adiposity(p);
      prominence=(.33+.6*p.sex)*cover;
      definition=(.72+.24*p.definition+.093*p.build)*cover;
    },
    move(mesh:T.SkinnedMesh) {
      const v=motion.sample(),w=mesh.morphTargetInfluences!;
      w[start]=definition;
      w[start+1]=prominence;
      w[start+2]=v.x*definition;
      w[start+3]=v.y*definition;
      w[start+4]=Math.max(0,v.z)*definition;
    },
  };
}
