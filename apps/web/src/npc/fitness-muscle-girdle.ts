import { axillaryContact, axillaryGLSL, axillarySlide, foldAxis, foldOffset } from "./fitness-muscle-axilla";
import { MathUtils, Vector3, Vector4, type Matrix4, type SkinnedMesh } from "three";
import { adiposity, bodyKey, strengths } from "./fitness-physique";
import type { Profile } from "./roster";

const smooth=MathUtils.smoothstep;
const bell=(x:number,y:number,z:number)=>Math.exp(-x*x-y*y-z*z);

function envelope(p:Vector3,out:Vector4) {
  const x=Math.abs(p.x),h=p.y,z=p.z;
  if(x<.012 || x>.381 || z<-.118 || h<1.125 || h>1.534) return out.setScalar(0);
  const relief=axillarySlide(p)*smooth(h,1.125,1.196)*(1-smooth(h,1.473,1.534))*(1-smooth(x,.32,.381));
  if(x>.26 || z<.017 || h>1.49) return out.set(0,0,0,relief);
  // Stay medial to the compressed anterior axillary fold. Farther
  // forward the muscle can cover the full width of the chest.
  const edge=.078*smooth(z,.068,.148);
  const w=smooth(x,.012,.058)*smooth(z,.017,.093)*(1-smooth(x,.110+edge,.182+edge))*
    smooth(h,1.125,1.196)*(1-smooth(h,1.473,1.534));
  return out.set(
    bell((x-.115)/.069,(h-1.376+.22*(x-.108))/.041,(z-.111)/.104),
    bell((x-.103)/.083,(h-1.304-.35*(x-.081))/.066,(z-.136)/.145),
    bell((x-.095)/.110,(h-1.27)/.108,(z-.145)/.174),
    0,
  ).multiplyScalar(w).setW(relief);
}
type Tilt={upper:number;lower:number;up:number;side:number;area:number;slide:number;axis:Vector3};
const pressure=():Tilt=>({upper:0,lower:0,up:0,side:0,area:0,slide:0,axis:new Vector3()});

// First variation of signed mesh volume over each muscle. The posed
// area of a triangle is the cross product of two skinned edges. Expand
// both edges in columns of the joint transforms and sum the coefficients
// once at fit time. Per frame only the occupied pairs need evaluating.
function surfaceAreas(meshes:SkinnedMesh[]) {
  const n=4*(meshes[0]?.skeleton.bones.length??0);
  const cols=Array.from({length:n},()=>new Vector3());
  const u=new Float64Array(n),v=new Float64Array(n);
  const ids:number[]=[],bones=new Set<number>();
  const tables=[new Map<number,Vector4>(),new Map<number,Vector4>()];
  const a=new Vector3(),b=new Vector4(),q=new Vector4();
  for(const {geometry:g} of meshes) {
    const p=g.getAttribute("position"),ix=g.index!;
    const j=g.getAttribute("skinIndex"),w=g.getAttribute("skinWeight");
    const shape=new Float32Array(4*p.count);
    for(let i=0;i<p.count;i++) envelope(a.fromBufferAttribute(p,i),q).toArray(shape,4*i);
    for(let i=0;i<ix.count;i+=3) {
      const ia=ix.getX(i),ib=ix.getX(i+1),ic=ix.getX(i+2);
      q.fromArray(shape,4*ia).add(b.fromArray(shape,4*ib)).add(b.fromArray(shape,4*ic));
      if(q.lengthSq()<1e-13) continue;
      const table=tables[p.getX(ia)+p.getX(ib)+p.getX(ic)>0 ? 0 : 1]!;
      ids.length=0;
      for(let k=0;k<3;k++) {
        const id=ix.getX(i+k);
        for(let h=0;h<4;h++) {
          const s=w.getComponent(id,h);
          if(!s) continue;
          const bone=j.getComponent(id,h);
          if(!ids.includes(bone)) ids.push(bone);
          const dx=k===2 ? 0 : (k ? s : -s),dy=k===1 ? 0 : (k ? s : -s);
          for(let m=0;m<4;m++) {
            const slot=4*bone+m,value=m===3 ? 1 : p.getComponent(id,m);
            u[slot]=u[slot]!+value*dx;
            v[slot]=v[slot]!+value*dy;
          }
        }
      }
      for(const l of ids) for(const r of ids) if(l<=r) {
        for(let m=4*l;m<4*l+4;m++) for(let k=Math.max(m+1,4*r);k<4*r+4;k++) {
          const factor=u[m]!*v[k]!-v[m]!*u[k]!;
          if(!factor) continue;
          const key=m*n+k;
          let sum=table.get(key);
          if(!sum) table.set(key,sum=new Vector4(0,0,0,0));
          sum.addScaledVector(q,factor);
        }
      }
      for(const id of ids) {
        u.fill(0,id*4,id*4+4);
        v.fill(0,id*4,id*4+4);
      }
    }
  }
  const pairs=tables.map(t=>[...t].flatMap(([id,w])=>{
    if(w.lengthSq()<1e-16) return [];
    const i=Math.floor(id/n),j=id%n;
    bones.add(i>>2);bones.add(j>>2);
    return [{l:cols[i]!,r:cols[j]!,w}];
  }));
  const sums=[pressure(),pressure()];
  return (relative:(id:number)=>Matrix4,across:Vector3,up:Vector3,front:Vector3)=>{
    for(const id of bones) {
      const matrix=relative(id);
      for(let k=0;k<4;k++) cols[4*id+k]!.setFromMatrixColumn(matrix,k);
    }
    for(let side=0;side<2;side++) {
      const s=sums[side]!;
      foldAxis(1-2*side,across,up,front,s.axis);
      s.upper=s.lower=s.side=s.up=s.area=s.slide=0;
      for(const {l,r,w} of pairs[side]!) {
        a.crossVectors(l,r);
        const z=a.dot(front);
        s.upper+=z*w.x;
        s.lower+=z*w.y;
        s.up+=a.dot(up)*w.y;
        s.side+=a.dot(across)*w.y*(1-2*side);
        s.area+=z*w.z;
        s.slide+=a.dot(s.axis)*w.w;
      }
    }
    return sums;
  };
}

// Two superficial paths share a humeral attachment. The clavicular
// path follows the collar, the sternocostal one follows the thorax.
// Their lengths change differently in flexion and abduction (PMIDs
// 18691376, 21064160). Coordinates and compliance are rig-specific.
export function pectoralMotion() {
  let areas=[pressure(),pressure()],current=surfaceAreas([]);
  let fitKey:string|undefined,base:SkinnedMesh|undefined,limb:SkinnedMesh|undefined,fold:SkinnedMesh|undefined;
  let release=[axillaryContact(undefined,1),axillaryContact(undefined,-1)];
  const drift={value:[new Vector3(),new Vector3()]};
  const q=new Vector4();
  const folds={value:[new Vector4(),new Vector4()]};
  const collar=new Vector3(),sternum=new Vector3(),insertion=new Vector3();
  let thickness=.032,travel=.008;
  // Approximate conservation of volume in a shortening muscle bundle.
  // Limit the strain because the chords omit wrapping and tendon glide.
  function radius(length:number,neutral:number) {
    const strain=.32*Math.tanh((length-neutral)/(.32*neutral));
    return thickness*(1/Math.sqrt(1+strain)-1);
  }
  return {
    folds,drift,
    fit(p:Profile,body?:SkinnedMesh,skin?:SkinnedMesh,arm?:SkinnedMesh) {
      const key=[bodyKey(p),p.surface,p.top,p.bottom,p.sleeves,p.support].join('/');
      if(key!==fitKey || base!==body || limb!==skin || fold!==arm) {
        release=[axillaryContact(arm,1),axillaryContact(arm,-1)];
        fold=arm;
        current=surfaceAreas(body && skin ? [body,skin] : []);
        fitKey=key;
        base=body;
        limb=skin;
      }
      const tone=strengths(p).pectorals;
      thickness=(.027+.042*tone)*(1-.51*adiposity(p));
      travel=.008+.003*adiposity(p)+.0006*p.chest;
    },
    refresh(relative:(id:number)=>Matrix4,across:Vector3,up:Vector3,front:Vector3) {
      areas=current(relative,across,up,front);
    },
    move(side:number,spine:Matrix4,clavicle:Matrix4,arm:Matrix4,up:Vector3,across:Vector3,forward:number,
      relative:(id:number)=>Matrix4,reach:number) {
      collar.set(side*.078,1.409,.052).applyMatrix4(clavicle);
      sternum.set(side*.028,1.287,.081).applyMatrix4(spine);
      insertion.set(side*.222,1.334,.042).applyMatrix4(arm);
      const u=radius(insertion.distanceTo(collar),.144);
      const l=radius(insertion.distanceTo(sternum),.147);
      const rise=insertion.sub(sternum).dot(up);
      const i=side>0 ? 0 : 1;
      const lift=travel*Math.tanh((rise-.009)/.122);
      const lateral=.34*lift+.005*Math.tanh((side*insertion.dot(across)-.143)/.046);
      const k=areas[i]!;
      const slip=release[i]!(relative,k.axis,reach);
      const displaced=u*k.upper+l*k.lower+lift*k.up+lateral*k.side+slip*k.slide;
      const load=MathUtils.clamp(-displaced/Math.max(.011,k.area),-.015,.015);
      folds.value[i]!.set(u,l,lift,MathUtils.smoothstep(-forward,.124,.838));
      drift.value[i]!.set(lateral,load,slip);
    },
    sample(p:Vector3,out:Vector3) {
      const i=p.x>0 ? 0 : 1;
      const v=folds.value[i]!,d=drift.value[i]!;
      envelope(p,q);
      out.set(Math.sign(p.x)*d.x*q.y,v.z*q.y,v.x*q.x+v.y*q.y+d.y*q.z);
      return foldOffset(Math.sign(p.x),d.z*q.w,out);
    },
  };
}

export const pectoralGLSL=`
  uniform vec4 pecResponse[2];
  ${axillaryGLSL}
  uniform vec3 pecDrift[2];
  vec3 pectoralFold(vec3 p,vec4 response,vec3 drift) {
    if(p.z<.017 || p.x>.26 || p.y>1.49) return vec3(0.);
    float edge=.078*smoothstep(.068,.148,p.z);
    float front=smoothstep(.017,.093,p.z)*(1.-smoothstep(.110+edge,.182+edge,p.x));
    float clav=shoulderPatch(vec3((p.x-.115)/.069,(p.y-1.376+.22*(p.x-.108))/.041,(p.z-.111)/.104));
    float stern=shoulderPatch(vec3((p.x-.103)/.083,(p.y-1.304-.35*(p.x-.081))/.066,(p.z-.136)/.145));
    float wall=shoulderPatch(vec3((p.x-.095)/.110,(p.y-1.27)/.108,(p.z-.145)/.174));
    return front*vec3(drift.x*stern,response.z*stern,clav*response.x+stern*response.y+drift.y*wall);
  }
`;
