import { lowerPanel } from "./fitness-underwear";
import { thighShare } from "./fitness-kinetic-adductors";
import { MathUtils, type Matrix4, type SkinnedMesh, Vector2, Vector3, Vector4 } from "three";
import { fabrics, getFabricIndex } from "./fitness-fabric-presets";
import type { Profile } from "./roster";

// Ease changes the relaxed circumference. Use the same weft compliance
// and shortening for the cut panel and the motion transmitted underneath.
export function jerseyPressure(ease:number,weft:number,take=.075) {
  const pressure=[.93,1,.84,.72][ease]!;
  return {pressure,stiffness:weft/(weft+600),shortening:take*pressure};
}

// Relative panel tension under a fixed circumferential extension. Use
// the strain from the relaxed cut to the fitted circumference, bounded
// so stiffer textiles cannot pin the whole surface to the skeleton.
export function seatSupport(p:Profile) {
  const panel=lowerPanel(p);
  const {stiffness,shortening}=jerseyPressure(p.ease,fabrics[getFabricIndex(p,"bottom")]!.response.weft,panel?.take);
  const stress=stiffness*shortening/(1-shortening);
  const fit=2*stress/(stress+.045);
  if(panel) return panel.cover*fit;
  if(p.bottom===2) return fit;
  if(p.bottom===0 || p.bottom===1) return .38+.29*fit;
  return p.ease===1 ? .30*fit : 0;
}

const smooth=MathUtils.smoothstep;
const seatLobe=(a:number)=>Math.max(0,1-a*a)**3;

// Read the fitted posterior projection in metres. Unlike a body-type
// constant, the result includes the independent hip, thigh and mass edits.
// The four otherwise unused entries in the last row of hipBasis carry
// right and left fold activation, depth and textile tension respectively.
function fitSeat(frame:Matrix4,body:SkinnedMesh,p?:Profile) {
  const point=body.geometry.getAttribute("position");
  let depth=.067;
  for(let i=0;i<point.count;i++) {
    const x=Math.abs(point.getX(i)),h=point.getY(i);
    if(x>.029 && x<.168 && h>.842 && h<1.015) depth=Math.max(depth,-point.getZ(i));
  }
  const f=frame.elements;
  f[3]=f[7]=0;
  f[11]=Math.min(.211,depth);
  f[15]=p ? seatSupport(p) : 0;
}

// A short, predominantly medial attachment, as seen in PMID 33462737
// and PMID 37220258. Flexion lengthens the underside and softens the fold.
// Three lobes put the displaced volume back to either side of the crease.
// Their signed integral along an unbounded straight section is zero.
function seatPatch(p:Vector3,depth:number,support:number,out:Vector4,load:Vector3) {
  const x=Math.abs(p.x),h=p.y,z=p.z;
  load.setScalar(0);
  if(h<.638 || h>1.07 || z>.005 || x>.255 || !depth) return out.setScalar(0);
  const mass=smooth(depth,.071,.212);
  const reach=smooth(x,.007,.041)*(1-smooth(x,.047+.016*mass,.115+.042*mass));
  const rear=1-smooth(z,-.043,.005);
  const d=h-.794+.016*mass-.14*(x-.065),r=.041+.02*mass;
  const caudal=seatLobe((d+.042)/(1.34*r));
  const cranial=seatLobe((d-.047)/(1.72*r));
  const crease=seatLobe(d/r)-.25*caudal-(.665/1.72)*cranial;
  const fold=(.005+.0051*mass)*(1-.24*support)*reach*crease;

  // Under a supported bend, material moves both forwards and distally
  // along the femur. The lateral thigh receives part of
  // the displaced volume. Directional model only (PMID 26032324).
  const belt=(1-smooth(z,-.067,-.003))*(1-smooth(x,.204,.254));
  const pad=seatLobe((x-.080-.008*mass)/.109)*seatLobe((h-.832)/.104);
  const lateral=seatLobe((x-.145-.026*mass)/.111)*seatLobe((h-.79)/.144);
  const along=seatLobe((x-.087-.01*mass)/.117)*seatLobe((h-.734)/.09);
  const force=(.0054+.0051*mass)*belt*smooth(x,.006,.048)*(1-.12*support);
  load.set(-.16*pad-.35*along,pad-.54*along,.62*lateral*Math.sign(p.x)).multiplyScalar(force);
  // A tensioned knit lifts a patch while allowing it to spread. The
  // two components are the curl of a compact potential in the sagittal
  // plane. This preserves volume to first order before boundary tapering.
  const u=(h-.893)/.155,v=(z+depth-.009)/.11,w=(x-.085-.012*mass)/.142;
  const s=Math.max(0,1-u*u-v*v-w*w);
  const shape=rear*(.0058+.0032*mass)*s*s*smooth(x,.002,.041);
  const drive=support*shape;
  return out.set(drive*(s-6*v*v),drive*(.66/.155)*u*v,rear*fold,shape*s);
}

const patch=new Vector4(),spread=new Vector3(),axis=new Vector3(),normal=new Vector3();
export function seatShift(p:Vector3,out:Vector3,frame:Matrix4,balance:Vector4) {
  if(p.y<.638 || p.y>1.07 || p.z>.005 || Math.abs(p.x)>.255) return out;
  const row=frame.elements,i=p.x>0 ? 8 : 0;
  if(!row[11]) return out;
  const c=seatPatch(p,row[11],row[15],patch,spread);
  const load=i ? balance.w : balance.z;
  const up=c.x+load*spread.x;
  const forward=c.y+c.z*row[i ? 7 : 3]!+c.w*(i ? balance.y : balance.x)+load*spread.y;
  axis.fromArray(row,i).cross(normal.fromArray(row,i+4));
  out.addScaledVector(axis,load*spread.z);
  return out.set(
    out.x+up*row[i]!+forward*row[i+4]!,
    out.y+up*row[i+1]!+forward*row[i+5]!,
    out.z+up*row[i+2]!+forward*row[i+6]!,
  );
}

// Measure signed flux of the lifted contact patch. Each triangle
// contributes its posed area vector dotted with the mean material
// displacement. The common factors 1/2 and 1/3 cancel in the balance.
// Integrate on the coarse material triangles and use the same correction
// on both render surfaces, with an independent balance for each side.
export function seatConstraint(frame:Matrix4) {
  type Site={r:Vector3;p:Vector3;mode:Vector4;flow:Vector3;w:number[]};
  type Face={a:Site;b:Site;c:Site;sum:Vector4;flow:Vector3;side:number};
  let points:Site[]=[],faces:Face[]=[];
  // XY are signed flux corrections. ZW carry the estimated external
  // support for the right and left sides over the same fitted surface.
  const balance=new Vector4(0,0,0,0),pressure=new Vector2();
  const a=new Vector3(),b=new Vector3(),sum=new Vector3(),q=new Vector3(),lateral=new Vector3();
  function fit(body:SkinnedMesh,names:number[],p?:Profile) {
    points=[];
    faces=[];
    balance.setScalar(0);
    frame.elements[11]=0;
    if(!p) return;
    fitSeat(frame,body,p);
    const g=body.geometry,point=g.getAttribute("position"),ix=g.index!;
    const weights=g.getAttribute("skinWeight"),ids=g.getAttribute("skinIndex");
    const registered=new Map<number,Site>(),retained=new Set<Site>();
    function read(i:number) {
      let t=registered.get(i);
      if(t) return t;
      const r=new Vector3().fromBufferAttribute(point,i);
      if(r.y<.58 || r.y>1.126 || r.z>.097) return;
      const w=new Array<number>(names.length).fill(0);
      for(let k=0;k<4;k++) {
        const j=names.indexOf(ids.getComponent(i,k));
        if(j>=0) w[j]=w[j]!+weights.getComponent(i,k);
      }
      const flow=new Vector3();
      const mode=seatPatch(r,frame.elements[11],frame.elements[15],new Vector4(),flow);
      t={r,p:new Vector3(),w,mode,flow};
      registered.set(i,t);
      return t;
    }
    for(let i=0;i<ix.count;i+=3) {
      const ia=ix.getX(i),ib=ix.getX(i+1),ic=ix.getX(i+2);
      if(Math.min(point.getZ(ia),point.getZ(ib),point.getZ(ic))>=.005) continue;
      const a=read(ia),b=read(ib),c=read(ic);
      if(!a || !b || !c) continue;
      for(let side=0;side<2;side++) {
        const sum=new Vector4(0,0,0,0);
        const flow=new Vector3();
        for(const site of [a,b,c]) if((site.r.x>0)===(side===1)) {
          sum.add(site.mode);
          flow.add(site.flow);
        }
        if(sum.lengthSq()+flow.lengthSq()>1.e-20) {
          faces.push({a,b,c,sum,flow,side});
          retained.add(a).add(b).add(c);
        }
      }
    }
    points=[...retained];
  }
  type Surface={sample(p:Vector3,out:Vector3):Vector3};
  function move(mats:Matrix4[],roll:Vector4,load:number[],tissue?:Surface,expansion?:Surface) {
    if(!points.length) return;
    // Evaluate the area at the midpoint of the known displacement.
    // This captures the first change of normal across the loaded patch.
    const data=frame.elements;
    lateral.setFromMatrixColumn(frame,0).cross(q.setFromMatrixColumn(frame,1));
    for(const {r,p,w,mode,flow} of points) {
      const leg=w[0]!+w[1]!,share=thighShare(r.y,r.z,roll,w[1]!,w[0]!);
      const thigh=share/Math.max(.0001,leg),rest=(1-share)/Math.max(.0001,1-leg);
      p.setScalar(0);
      for(let j=0;j<w.length;j++) if(w[j]) p.addScaledVector(q.copy(r).applyMatrix4(mats[j]!),w[j]!*(j<2 ? thigh : rest));
      if(tissue) p.add(tissue.sample(r,q));
      // Balance the crease on the expanded, weight-bearing surface.
      expansion?.sample(r,p);
      const side=r.x>0 ? 1 : 0,i=side*8,k=load[side]!;
      const up=.5*(mode.x+flow.x*k);
      const forward=.5*(mode.y+mode.z*data[3+4*side]!+flow.y*k);
      p.addScaledVector(lateral,.5*flow.z*k);
      p.x+=up*data[i]!+forward*data[i+4]!;
      p.y+=up*data[i+1]!+forward*data[i+5]!;
      p.z+=up*data[i+2]!+forward*data[i+6]!;
    }
    balance.set(0,0,load[0]!,load[1]!);
    pressure.setScalar(0);
    for(const face of faces) {
      a.subVectors(face.b.p,face.a.p);
      b.subVectors(face.c.p,face.a.p);
      sum.crossVectors(a,b);
      const s=face.side,i=s*8,coeff=face.sum;
      const up=sum.x*data[i]!+sum.y*data[i+1]!+sum.z*data[i+2]!;
      const forward=sum.x*data[i+4]!+sum.y*data[i+5]!+sum.z*data[i+6]!;
      const lift=face.flow.x*up+face.flow.y*forward+face.flow.z*sum.dot(lateral);
      const flux=coeff.x*up+(coeff.y+coeff.z*data[3+s*4]!)*forward+lift*load[s]!;
      balance.setComponent(s,balance.getComponent(s)+flux);
      pressure.setComponent(s,pressure.getComponent(s)+coeff.w*forward);
    }
    for(let s=0;s<2;s++) {
      const area=pressure.getComponent(s);
      const correction=area< -1.e-9 ? -balance.getComponent(s)/area : 0;
      balance.setComponent(s,MathUtils.clamp(correction,-.76,.76));
    }
  }
  return {balance,fit,move};
}

export const seatGLSL=`
  uniform vec4 seatBalance;
  float seatLobe(float q) {
    float r=max(0.,1.-q*q);
    return r*r*r;
  }
  vec3 seatShift(vec3 p) {
    float x=abs(p.x),h=p.y,z=p.z;
    float depth=hipBasis[2].w,support=hipBasis[3].w;
    if(h<.638 || h>1.07 || z>.005 || x>.255 || depth==0.) return vec3(0.);
    float mass=smoothstep(.071,.212,depth);
    float foldGain=p.x>0. ? hipBasis[1].w : hipBasis[0].w;
    float reach=smoothstep(.007,.041,x)*(1.-smoothstep(.047+.016*mass,.115+.042*mass,x));
    float rear=1.-smoothstep(-.043,.005,z);
    float d=h-.794+.016*mass-.14*(x-.065),r=.041+.02*mass;
    float caudal=seatLobe((d+.042)/(1.34*r));
    float cranial=seatLobe((d-.047)/(1.72*r));
    float crease=seatLobe(d/r)-.25*caudal-(.665/1.72)*cranial;
    float forward=(.005+.0051*mass)*(1.-.24*support)*reach*foldGain*crease;
    float belt=(1.-smoothstep(-.067,-.003,z))*(1.-smoothstep(.204,.254,x));
    float pad=seatLobe((x-.080-.008*mass)/.109)*seatLobe((h-.832)/.104);
    float lateral=seatLobe((x-.145-.026*mass)/.111)*seatLobe((h-.79)/.144);
    float along=seatLobe((x-.087-.01*mass)/.117)*seatLobe((h-.734)/.09);
    float force=(.0054+.0051*mass)*belt*smoothstep(.006,.048,x)*(1.-.12*support);
    float load=force*(p.x>0. ? seatBalance.w : seatBalance.z);
    float u=(h-.893)/.155,v=(z+depth-.009)/.11,w=(x-.085-.012*mass)/.142;
    float s=max(0.,1.-u*u-v*v-w*w);
    float shape=(.0058+.0032*mass)*s*s*smoothstep(.002,.041,x);
    float driver=support*shape;
    forward+=shape*s*(p.x>0. ? seatBalance.y : seatBalance.x);
    float up=driver*(s-6.*v*v);
    forward+=driver*(.66/.155)*u*v;
    int i=p.x>0. ? 2 : 0;
    up=rear*up-load*(.16*pad+.35*along);
    forward=rear*forward+load*(pad-.54*along);
    vec3 axis=hipBasis[i].xyz,f=hipBasis[i+1].xyz;
    return up*axis+forward*f+(.62*sign(p.x)*lateral*load)*cross(axis,f);
  }
`;
