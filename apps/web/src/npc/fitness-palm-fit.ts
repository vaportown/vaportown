import { Euler, MathUtils, Matrix3, Quaternion, Vector3 } from "three";
import type { LegSection } from "./fitness-hand-support";

const clamp=MathUtils.clamp,yaw=-.14;
const positive=(x:number)=>x<-.008 ? 0 : x>.008 ? x : (x+.008)**2/.032;

// Reach the high part of the thigh while leaving some elbow flexion.
// The highest vertex can jump between folds. Use a soft maximum in
// a transverse strip just behind the knuckles. All lengths in metres.
function placement(leg:LegSection,shoulder:Vector3,reach:number) {
  let z=-.205,x=.02,y=.13;
  for(let i=0;i<4;i++) {
    let peak=-1,sum=0,moment=0;
    for(let j=-17;j<=18;j++) {
      // Average along the thigh so a moving hem crossing one row
      // cannot shift the resting hand sideways as it passes.
      const u=j*.004,t=z+.075;
      let h=6*leg.at(u,t);
      for(let k=1;k<=5;k++)
        h+=(6-k)*(leg.at(u,t-.004*k)+leg.at(u,t+.004*k));
      h/=36;
      peak=Math.max(peak,h);
      const w=Math.exp(h/.009);
      moment+=w*j;
      sum+=w;
    }
    if(peak<.012 || !sum) return;
    y=peak+.022;
    x=.027+.004*moment/sum;
    const dz=Math.sqrt(Math.max(0,(.951*reach)**2-(x-shoulder.x)**2-(y-shoulder.y)**2));
    const next=shoulder.z+dz;
    // C1 clamp, eight millimetres either side of the free reach.
    z=-.285+positive(next+.285)-positive(next+.181);
  }
  return new Vector3(x,y,z);
}

// Fit the underside of the palm to a convex thigh. Use the contact
// normal for the distance and the pitch and roll axes for the first
// derivatives. Only attract the pads close to the surface. The arch
// between the thumb and the heel should not pull the palm down.
export function palmFit(leg:LegSection,pads:Vector3[],shoulder:Vector3,reach:number,limits:Vector3[]=[]) {
  const p=placement(leg,shoulder,reach);
  if(!p || !pads.length) return;
  const center=p.y,cs=Math.cos(yaw),sn=Math.sin(yaw);
  let pitch=.06,roll=-.2;
  const angles=new Euler(pitch,yaw,roll,"YXZ");
  const q=new Quaternion(),matrix=new Matrix3();
  const u=new Vector3(cs,0,-sn),v=new Vector3(),r=new Vector3(),torque=new Vector3();
  const n=new Vector3(),delta=new Vector3();
  for(let k=0;k<10;k++) {
    q.setFromEuler(angles.set(pitch,yaw,roll));
    v.set(0,0,1).applyQuaternion(q);
    // Normal equations for vertical translation, pitch, and roll.
    let a=.34**2,b=0,c=0,d=.04**2,e=0,f=.032**2;
    delta.set(a*(center-p.y),d*(.03-pitch),f*(-.21-roll));
    for(let i=0;i<pads.length+limits.length;i++) {
      const tip=i>=pads.length;
      const point=tip ? limits[i-pads.length]! : pads[i]!;
      r.copy(point).applyQuaternion(q);
      const x=p.x+r.x,z=p.z+r.z,dist=p.y+r.y-leg.at(x,z);
      if(dist>(tip ? 0 : .025)) continue;
      n.set(leg.at(x-.002,z)-leg.at(x+.002,z),.004,leg.at(x,z-.002)-leg.at(x,z+.002)).normalize();
      const h=n.y*dist;
      if(h>.015) continue;
      torque.crossVectors(r,n);
      const t=n.y,j=torque.dot(u),l=torque.dot(v);
      const w=tip ? .82 : h<0 ? 3.2**2 : .32**2*(1-MathUtils.smoothstep(h,.005,.015));
      a+=w*t*t; b+=w*t*j; c+=w*t*l;
      d+=w*j*j; e+=w*j*l; f+=w*l*l;
      delta.x-=w*h*t;
      delta.y-=w*h*j;
      delta.z-=w*h*l;
    }
    delta.applyMatrix3(matrix.set(a,b,c,b,d,e,c,e,f).invert());
    p.y=clamp(p.y+clamp(delta.x,-.021,.021),center-.05,center+.062);
    pitch=clamp(pitch+clamp(delta.y,-.18,.18),-.36,.42);
    roll=clamp(roll+clamp(delta.z,-.18,.18),-.68,.38);
    if(Math.abs(delta.x)<.00001 && Math.abs(delta.y)+Math.abs(delta.z)<.0005) break;
  }
  q.setFromEuler(angles.set(pitch,yaw,roll));
  let gap=Infinity;
  for(const point of pads) {
    r.copy(point).applyQuaternion(q).add(p);
    gap=Math.min(gap,r.y-leg.at(r.x,r.z));
  }
  p.y-=clamp(.65*gap,-.016,.028);
  return {p,q,pitch,yaw,roll};
}

export type PalmPlacement=NonNullable<ReturnType<typeof palmFit>>;

// Precompute the weighted lever arms once per hand fit. Each view or
// scrub then needs three rotations per digit, independent of rig depth.
export function padLever(point:Vector3,pivot:Vector3[],w:number[],station:number) {
  const levers=pivot.map((center,i)=>{
    const v=point.clone().sub(center).multiplyScalar(w[i]!);
    const next=pivot[i+1];
    if(next) v.addScaledVector(next.clone().sub(center),w[i+1]!+(w[i+2]??0));
    return v;
  });
  const root=point.clone();
  for(const v of levers) root.sub(v);
  return {root,levers,station};
}

type Pad=ReturnType<typeof padLever>;

function bend(turns:Quaternion[],axis:Vector3,fan:Quaternion,curl:number,thumbRoot?:number) {
  const thumb=thumbRoot!==undefined;
  turns[0]!.setFromAxisAngle(axis,thumb ? thumbRoot : .76*curl);
  turns[1]!.setFromAxisAngle(axis,thumb ? .39*thumbRoot+.61*curl : curl+.094);
  turns[2]!.setFromAxisAngle(axis,thumb ? curl : curl+.17);
  for(const q of turns) q.premultiply(fan);
}

// On rising cloth the wrist starts to turn before the fingertips reach
// full extension. These samples limit the initial palm pitch and roll.
export function extendedPads(pads:Pad[],angle:number) {
  const rotations=[new Quaternion(),new Quaternion(),new Quaternion()];
  const fan=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),angle);
  bend(rotations,new Vector3(1,0,0),fan,-.315);
  const v=new Vector3();
  return pads.filter(pad=>pad.station>2.38).map(pad=>{
    const point=pad.root.clone();
    for(let k=0;k<3;k++) point.add(v.copy(pad.levers[k]!).applyQuaternion(rotations[k]!));
    return point;
  });
}

export function digitFit(leg:LegSection,palm:PalmPlacement,pads:Pad[],thumb:boolean,angle=0) {
  const axis=thumb ? new Vector3(.63,0,.78).normalize() : new Vector3(1,0,0);
  const rotations=[new Quaternion(),new Quaternion(),new Quaternion()];
  const fan=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),angle);
  const point=new Vector3(),v=new Vector3();
  // The thenar pad often bears weight before the thumb reaches
  // the knee. Set opposition from the clearance at the first knuckle.
  // The two distal joints remain free to follow the inside contour.
  let root=0;
  if(thumb) {
    let base=1;
    for(const pad of pads) {
      if(pad.station<.81 || pad.station>1.23) continue;
      point.copy(pad.root);
      for(const lever of pad.levers) point.add(lever);
      point.applyQuaternion(palm.q).add(palm.p);
      base=Math.min(base,point.y-leg.at(point.x,point.z));
    }
    root=clamp((base-.002)/.037,-.22,.39);
  }
  function gap(curl:number) {
    bend(rotations,axis,fan,curl,thumb ? root : undefined);
    let all=1,tip=1;
    for(const pad of pads) {
      if(thumb && pad.station<1.36) continue;
      point.copy(pad.root);
      for(let k=0;k<3;k++) point.add(v.copy(pad.levers[k]!).applyQuaternion(rotations[k]!));
      point.applyQuaternion(palm.q).add(palm.p);
      const h=point.y-leg.at(point.x,point.z);
      if(pad.station>2.2) tip=Math.min(tip,h);
      all=Math.min(all,h);
    }
    // Let the pad compress slightly before the proximal fold stops a digit.
    return Math.min(tip+.0004,all+(thumb ? .0034 : .0016));
  }
  let lo=-.58,hi=thumb ? 1.48 : 1.08;
  for(let i=0;i<10;i++) {
    const mid=.5*(lo+hi);
    if(gap(mid)<0) hi=mid;
    else lo=mid;
  }
  gap((lo+hi)*.5);
  return rotations;
}
