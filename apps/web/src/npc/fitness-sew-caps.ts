import { MathUtils, type BufferGeometry, type SkinnedMesh, Vector3 } from "three";
import { bindWaist } from "./fitness-sew-hip";
import { bindJersey } from "./fitness-fabric-jersey";
import { press } from "./fitness-sew-press";

const {smoothstep:smooth,lerp,clamp}=MathUtils;
const columns=36,tau=2*Math.PI;
const around=(i:number)=>(i+columns)%columns;
const turn=(angle:number)=>columns*(.5+angle/tau);

// Sample the edited biceps and triceps in planes normal to the upper
// arm. A jersey wraps their convex support and bridges the muscle
// grooves. Keep the extension of each row off the axillary surface.
function cap(g:BufferGeometry,skin:SkinnedMesh,side:string) {
  const skeleton=skin.skeleton,s=side==="Left" ? 1 : -1;
  const index=(part:string)=>skeleton.bones.findIndex(b=>b.name===side+part);
  const bone=index("Arm"),end=index("ForeArm");
  const position=(id:number)=>new Vector3().setFromMatrixPosition(skeleton.boneInverses[id]!.clone().invert());
  const root=position(bone),axis=position(end).sub(root).normalize();
  const a=new Vector3(0,0,s).cross(axis).normalize(),b=axis.clone().cross(a).multiplyScalar(s);
  const v=new Vector3();
  const source=skin.geometry,positionAt=source.getAttribute("position");
  const ids=source.getAttribute("skinIndex"),weights=source.getAttribute("skinWeight");
  const rows=6,first=.073,step=.02;
  const radius=new Float32Array(columns*rows);
  const cx=-.003,cz=-.006;
  for(let i=0;i<positionAt.count;i++) {
    if(positionAt.getX(i)*s<.143 || positionAt.getY(i)<1.167) continue;
    let weight=0;
    for(let k=0;k<4;k++) if(ids.getComponent(i,k)===bone) weight+=weights.getComponent(i,k);
    if(weight<.202) continue;
    v.fromBufferAttribute(positionAt,i).sub(root);
    const h=v.dot(axis);
    if(h<first-.024 || h>first+(rows-1)*step+.024) continue;
    const x=v.dot(a)-cx,z=v.dot(b)-cz;
    if(x*x+z*z>.12*.12) continue;
    for(let row=0;row<rows;row++) {
      const d=Math.abs(h-first-row*step);
      if(d>.027) continue;
      for(let j=0;j<columns;j++) {
        const t=(j/columns-.5)*tau;
        const r=x*Math.cos(t)+z*Math.sin(t)-.147*d;
        const id=row*columns+j;
        radius[id]=Math.max(radius[id]!,r);
      }
    }
  }
  function contact(h:number,u:number) {
    const y=clamp((h-first)/step,0,rows-1.00001),j=Math.floor(y),i=Math.floor(u);
    const at=(k:number)=>lerp(radius[k*columns+around(i)]!,radius[k*columns+around(i+1)]!,u-i);
    return lerp(at(j),at(j+1),y-j);
  }

  const p=g.getAttribute("position"),map=g.getAttribute("uv"),hem=g.getAttribute("binding");
  const section:{id:number;h:number;angle:number;r:number}[]=[],edge:{u:number;h:number}[]=[];
  let length=0;
  for(let i=0;i<p.count;i++) {
    if(p.getX(i)*s<.149 || p.getY(i)<1.139 || map.getY(i)<.461) continue;
    v.fromBufferAttribute(p,i).sub(root);
    const x=v.dot(a)-cx,z=v.dot(b)-cz,h=v.dot(axis);
    const angle=Math.atan2(z,x);
    section.push({id:i,h,angle,r:Math.hypot(x,z)});
    if(hem.getX(i)===0 && h>.058) {
      edge.push({u:turn(angle),h});
      length+=h;
    }
  }
  if(edge.length<7) return;
  const size=clamp(length/edge.length+.009,.129,.162);

  // Keep every stitch on the aperture in the same narrow band. Use
  // a fractional sleeve length inside it so neighbouring rows do not
  // collapse onto the corrected edge in wider upper-arm profiles.
  for(const {id,h,angle,r} of section) {
    const u=turn(angle);
    let sourceLength=0,w=0;
    for(const q of edge) {
      const d=Math.abs(u-q.u),weight=1/(.27+Math.min(d,columns-d)**2)**2;
      sourceLength+=weight*q.h;
      w+=weight;
    }
    const end=hem.getX(id)===0 ? h : sourceLength/w;
    const progress=h/Math.max(.024,end);
    if(progress<.08) continue;
    const rim=size-.002*Math.cos(angle);
    const l=h+(rim-end)*smooth(progress,.24,.983);
    const support=contact(l,u);
    if(support<.017) continue;
    const border=1-smooth(hem.getX(id),.003,.021);
    const depth=support+.0087-.0004*border;
    const pad=.0048*smooth(Math.cos(angle),.11,.86)*Math.exp(-((h-.048)**2)/.00084);
    const dr=pad+clamp(depth-r,-.031,.058)*smooth(progress,.205,.73);
    v.copy(root).addScaledVector(axis,l).addScaledVector(a,cx+(r+dr)*Math.cos(angle))
      .addScaledVector(b,cz+(r+dr)*Math.sin(angle));
    p.setXYZ(id,v.x,v.y,v.z);
  }
}

export function shortSleeves(g:BufferGeometry,skin:SkinnedMesh,frontPanel=true) {
  bindJersey(g);
  cap(g,skin,"Left");cap(g,skin,"Right");
  if(!frontPanel) return;
  const p=g.getAttribute("position");
  const points=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i));
  const front=press(points,g.index!.array,.79,.78);
  points.forEach((v,i)=>{
    front(v);
    p.setZ(i,v.z);
  });
  p.needsUpdate=true;
}

type Weights=ReturnType<BufferGeometry["getAttribute"]>;
const bindings=new WeakMap<BufferGeometry,{ids:Weights;weights:Weights}>();

// A cuff can slide several centimetres over a larger upper arm. The
// old split between clavicle and humerus then rotates the edge through
// the skin on an overhead reach. Re-sample the loaded arm near each
// stitch after fitting, retaining the cap's attachment to the torso.
export function bindShortSleeves(g:BufferGeometry,skin:SkinnedMesh,active:boolean,waist?:BufferGeometry,elastic=false) {
  const ids=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const reference=bindings.get(g);
  if(reference) {
    ids.array.set(reference.ids.array);
    weights.array.set(reference.weights.array);
    ids.needsUpdate=weights.needsUpdate=true;
  }
  // The belt receives its fitted weights from the detailed body later
  // in the same pass. Keep one neutral copy for both fits.
  if(!active && !waist && !elastic) return;
  if(!reference) bindings.set(g,{ids:ids.clone(),weights:weights.clone()});
  if(waist) bindWaist(g,waist);
  if(!active) return;
  const body=skin.geometry,points=body.getAttribute("position");
  const bones=body.getAttribute("skinIndex"),load=body.getAttribute("skinWeight");
  const p=g.getAttribute("position"),uv=g.getAttribute("uv"),trim=g.getAttribute("binding");
  const v=new Vector3(),q=new Vector3();
  for(const side of ["Left","Right"]) {
    const s=side==="Left" ? 1 : -1;
    const {bones:rig,boneInverses}=skin.skeleton;
    const arm=rig.findIndex(b=>b.name===side+"Arm");
    const elbow=rig.findIndex(b=>b.name===side+"ForeArm");
    const pivot=(b:number)=>new Vector3().setFromMatrixPosition(boneInverses[b]!.clone().invert());
    const root=pivot(arm),axis=pivot(elbow).sub(root).normalize();
    const near:number[]=[];
    for(let i=0;i<points.count;i++) {
      if(s*points.getX(i)<.147 || points.getY(i)<1.119) continue;
      for(let k=0;k<4;k++) if(bones.getComponent(i,k)===arm && load.getComponent(i,k)>.166) near.push(i);
    }
    const joint=new Map<number,number>();
    function add(index:number,value:number) {
      if(value>0) joint.set(index,(joint.get(index)??0)+value);
    }
    for(let i=0;i<p.count;i++) {
      if(p.getX(i)*s<.149 || p.getY(i)<1.139 || uv.getY(i)<.461) continue;
      v.fromBufferAttribute(p,i);
      const along=q.copy(v).sub(root).dot(axis);
      // Both UV copies of the sewn edge must retain exactly the
      // original skinning, even where the arm folds onto the chest.
      const alpha=.97*smooth(along,.038,.114)*smooth(trim.getZ(i),0,.046);
      if(!alpha) continue;
      joint.clear();
      let total=0;
      for(const j of near) {
        const d=q.fromBufferAttribute(points,j).distanceToSquared(v);
        if(d>.043**2) continue;
        const u=1-d/(.043**2),w=u*u/(d+.00008);
        total+=w;
        for(let k=0;k<4;k++) add(bones.getComponent(j,k),w*load.getComponent(j,k));
      }
      if(!total) continue;
      for(let k=0;k<4;k++) add(ids.getComponent(i,k),weights.getComponent(i,k)*total*(1-alpha)/alpha);
      const ordered=[...joint].sort((a,b)=>b[1]-a[1]).slice(0,4);
      const mass=ordered.reduce((sum,v)=>sum+v[1],0);
      for(let k=0;k<4;k++) {
        ids.setComponent(i,k,ordered[k]?.[0]??0);
        weights.setComponent(i,k,(ordered[k]?.[1]??0)/mass);
      }
    }
  }
  ids.needsUpdate=weights.needsUpdate=true;
}
