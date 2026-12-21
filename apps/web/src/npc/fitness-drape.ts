import { vestSupport } from "./fitness-fabric-visibility";
import * as T from "three";
import { press } from "./fitness-sew-press";

// Relax a tailored shell in the standing bind pose. Weld UV splits before
// constraining edge lengths, then scatter the offsets back to the render mesh.
// Contact is a local tangent plane, so this cannot resolve self-intersection.
export function tailor(mesh:T.BufferGeometry,shorts:boolean,loft:number,flex:number,trousers=false,zip=false,vest=false) {
  if(!Number.isFinite(flex) || flex<=0 || !Number.isFinite(loft) || loft<=0) throw RangeError("Invalid fabric response");
  const position=mesh.getAttribute("position"),normal=mesh.getAttribute("normal");
  const weld=new Map<string,number>();
  const first:number[]=[];
  const points:T.Vector3[]=[], axes:T.Vector3[]=[], free:number[]=[],band:number[]=[];
  const ids=Uint32Array.from({length:position.count},(_,i)=>{
    const p=new T.Vector3().fromBufferAttribute(position,i);
    const key=p.toArray().map(x=>Math.round(x*1e5)).join(",");
    let id=weld.get(key);
    if(id===undefined) {
      id=points.length;
      weld.set(key,id);
      points.push(p);
      first.push(i);
      axes.push(new T.Vector3());
      const weight=trousers ? T.MathUtils.smoothstep(p.y,.078,.15)*(1-T.MathUtils.smoothstep(p.y,.76,.976))
        : shorts ? T.MathUtils.smoothstep(p.y,.63,.7)*(1-T.MathUtils.smoothstep(p.y,.72,.974))
        : T.MathUtils.smoothstep(p.y,.91,.98)*(1-T.MathUtils.smoothstep(p.y,1.045,1.355));
      // The cut-and-sewn waist rib holds the lower jacket against
      // the tee. Keep ease through the abdomen above the ribbing.
      const hold=zip ? 1-T.MathUtils.smoothstep(p.y,.996,1.078) : 0;
      band.push(hold);
      free.push(weight*(1-.977*hold));
    }
    axes[id]!.add(new T.Vector3().fromBufferAttribute(normal,i));
    return id;
  });
  // Keep the fabric clear of the knee recess. Imported vertex normals
  // turn sharply here and would expand the cloth back into the leg.
  if(trousers) points.forEach((p,i)=>{
    const forward=new T.Vector3(p.x-Math.sign(p.x)*(.196-.096*p.y),0,p.z-.031).normalize();
    const knee=1-T.MathUtils.smoothstep(Math.abs(p.y-.467),.06,.18);
    axes[i]!.normalize().lerp(forward,.78*knee);
  });
  // Heat-bonded tape reduces the local stretch and resists sharp
  // folding. Keep the fabric between the two bands free to buckle.
  const support=vest ? Float32Array.from(points,vestSupport) : undefined;
  const close=shorts && !trousers;
  const flank=points.map(p=>close ? T.MathUtils.smoothstep(Math.abs(p.x),.102,.169)
    *(1-T.MathUtils.smoothstep(Math.abs(p.z-.025),.036,.128)) : 0);
  // Two layers cannot retain their full loft at the inner armhole.
  // Taper the thickness through the underarm so the offset surface
  // does not turn inside-out at the small-radius seam.
  const gusset=shorts ? undefined : Float32Array.from(points,p=>{
    const x=Math.abs(p.x);
    return T.MathUtils.smoothstep(x,.113,.175)*(1-T.MathUtils.smoothstep(x,.259,.31))*
      T.MathUtils.smoothstep(p.y,1.17,1.23)*(1-T.MathUtils.smoothstep(p.y,1.302,1.383))*
      (1-T.MathUtils.smoothstep(Math.abs(p.z-.021),.038,.11));
  });
  const room=trousers ? Math.min(1.43,Math.sqrt(loft)) : loft;
  const rest=points.map((p,i)=>{
    // Cut a straighter lower leg than the underlying compression layer.
    const cuff=trousers ? .014*(1-T.MathUtils.smoothstep(p.y,.13,.36))+
      .003*(1-T.MathUtils.smoothstep(p.y,.32,.65)) : 0;
    const pad=.00112*(support?.[i]??0);
    return p.clone().addScaledVector(axes[i]!.normalize(),(.006+pad-.00176*band[i]!+cuff-.0024*flank[i]!-.0047*(gusset?.[i]??0))*room);
  });
  if(!shorts && mesh.index) {
    const face=Uint32Array.from(mesh.index.array,j=>ids[j]!);
    const front=press(rest,face,room,flex);
    for(const p of rest) front(p);
  }
  const x=rest.map((p,i)=>p.clone().addScaledVector(axes[i]!,free[i]!*(trousers ? .006 : .011-.008*flank[i]!)*room));
  // Resist sharp creases by constraining the span across each shared
  // edge. Soft weaves keep more freedom to bend than stiff ones.
  const edges:[number,number,number,number][]=[];
  const triangles:number[]=[];
  const opposite=new Map<number,number>();
  const ix=mesh.index;
  const vertex=(i:number)=>ids[ix ? ix.getX(i) : i]!;
  for(let i=0;i<(ix?.count??ids.length);i+=3) for(let j=0;j<3;j++) {
    const a=vertex(i+j),b=vertex(i+(j+1)%3);
    const key=Math.min(a,b)*points.length+Math.max(a,b);
    const c=vertex(i+(j+2)%3),other=opposite.get(key);
    const stiff=support ? .5*(support[a]!+support[b]!) : 0;
    if(j===0 && free[a]!+free[b]!+free[c]!>0) triangles.push(a,b,c);
    if(other!==undefined) {
      if(other!==c && free[c]!+free[other]!>0)
        edges.push([c,other,rest[c]!.distanceTo(rest[other]!),Math.min(.45,(.12+.19*stiff)/flex)]);
      continue;
    }
    opposite.set(key,c);
    if(free[a]!+free[b]!>0)
      edges.push([a,b,rest[a]!.distanceTo(rest[b]!)*(1+(trousers ? .018 : .035-.026*stiff)*room*(free[a]!+free[b]!)),.76+.151*stiff]);
  }
  const delta=new T.Vector3();
  const links=new Float64Array(5*edges.length);
  edges.forEach(([a,b,span,stiffness],i)=>{
    const k=i*5,s=stiffness/(free[a]!+free[b]!);
    links[k]=a;links[k+1]=b;links[k+2]=span;
    links[k+3]=s*free[a]!;links[k+4]=s*free[b]!;
  });
  function project(positions:T.Vector3[]) {
    for(let j=0;j<links.length;j+=5) {
      const a=positions[links[j]!]!,b=positions[links[j+1]!]!;
      const x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
      const correction=1-links[j+2]!/Math.max(Math.sqrt(x*x+y*y+z*z),1e-6);
      const left=links[j+3]!*correction,right=links[j+4]!*correction;
      a.x+=x*left;a.y+=y*left;a.z+=z*left;
      b.x-=x*right;b.y-=y*right;b.z-=z*right;
    }
  }
  for(let step=0;step<12;step++) {
    for(let i=0;i<x.length;i++) x[i]!.y-=.0012*flex*free[i]!;
    project(x);
    for(let i=0;i<x.length;i++) {
      const gap=delta.subVectors(x[i]!,rest[i]!).dot(axes[i]!);
      if(gap<0) x[i]!.addScaledVector(axes[i]!,-gap);
    }
  }
  const offsets=new Float32Array(ids.length*3);
  ids.forEach((id,i)=>delta.subVectors(x[id]!,points[id]!).toArray(offsets,i*3));
  const cut=new T.BufferAttribute(offsets,3);
  const correction=new T.BufferAttribute(new Float32Array(offsets.length),3);
  const active=Array.from(new Set(edges.flatMap(e=>[e[0],e[1]])));
  const buffer=()=>points.map(()=>new T.Vector3());
  const anchor=buffer(),contact=buffer(),posed=buffer(),axis=buffer();
  const adjacent=points.map(()=>new Set<number>());
  for(let i=0;i<triangles.length;i+=3) for(let j=0;j<3;j++){
    const a=triangles[i+j]!,b=triangles[i+(j+1)%3]!;
    adjacent[a]!.add(b);
    adjacent[b]!.add(a);
  }
  const rings=adjacent.map(set=>Array.from(set));
  const average=buffer();
  const tangent=new T.Vector3(),face=new T.Vector3();
  const restArea=Float32Array.from({length:triangles.length/3},(_,i)=>{
    const a=points[triangles[i*3]!]!;
    return face.subVectors(points[triangles[i*3+1]!]!,a).cross(tangent.subVectors(points[triangles[i*3+2]!]!,a)).length();
  });
  const u=new T.Vector3(),v=new T.Vector3(),g=new T.Vector3();
  // Edge springs alone allow a triangle to turn inside out. Project its
  // signed area along the backing normal while leaving pinned points fixed.
  function unfold() {
    for(let t=0;t<triangles.length;t+=3) {
      const i=triangles[t]!,j=triangles[t+1]!,k=triangles[t+2]!;
      const a=posed[i]!,b=posed[j]!,c=posed[k]!;
      face.subVectors(contact[j]!,contact[i]!).cross(tangent.subVectors(contact[k]!,contact[i]!));
      const size=face.length();
      if(size<1e-8) continue;
      face.multiplyScalar(1/size);
      // A nearly degenerate backing face gives an unstable contact
      // direction. Fade the face correction as its area drops to zero.
      const influence=T.MathUtils.smoothstep(size,0,.16*restArea[t/3]!);
      const gap=delta.subVectors(a,contact[i]!).add(tangent.subVectors(b,contact[j]!))
        .add(tangent.subVectors(c,contact[k]!)).dot(face)/3;
      const clearance=.003-.0025*(gusset?.[i]??0);
      if(gap<clearance) {
        const lift=Math.min(.004,.58*(clearance-gap))*influence;
        a.addScaledVector(face,lift*free[i]!);
        b.addScaledVector(face,lift*free[j]!);
        c.addScaledVector(face,lift*free[k]!);
      }
      const loss=.32*size-delta.subVectors(b,a).cross(tangent.subVectors(c,a)).dot(face);
      if(loss<=0) continue;
      u.subVectors(b,c).cross(face);
      v.subVectors(c,a).cross(face);
      g.subVectors(a,b).cross(face);
      const weight=free[i]!*u.lengthSq()+free[j]!*v.lengthSq()+free[k]!*g.lengthSq();
      const step=influence*Math.min(.22,.85*loss/Math.max(weight,1e-7));
      a.addScaledVector(u,step*free[i]!);
      b.addScaledVector(v,step*free[j]!);
      c.addScaledVector(g,step*free[k]!);
    }
  }
  // Rebuild the deformed rest state on every seek. The driver returns
  // points in the rig's local frame, including the current joint angles.
  function fit(transform:(index:number,v:T.Vector3)=>void,travel:number,wind=0,crowd=false) {
    const motion=Number.isFinite(travel) ? T.MathUtils.clamp(travel,-.025,.025) : 0;
    for(const i of active) {
      const id=first[i]!;
      transform(id,anchor[i]!.copy(x[i]!));
      transform(id,contact[i]!.copy(points[i]!));
      axis[i]!.setScalar(0);
    }
    // Posed triangle normals include changes in skin weights across each
    // triangle. Rotating a rest normal alone misses these near a flexed hip.
    for(let t=0;t<triangles.length;t+=3) {
      const a=triangles[t]!,b=triangles[t+1]!,c=triangles[t+2]!;
      face.subVectors(contact[b]!,contact[a]!).cross(tangent.subVectors(contact[c]!,contact[a]!));
      axis[a]!.add(face);
      axis[b]!.add(face);
      axis[c]!.add(face);
    }
    for(const i of active) {
      const n=axis[i]!.normalize();
      if(n.lengthSq()<.5) n.subVectors(anchor[i]!,contact[i]!).normalize();
      const v=posed[i]!.copy(anchor[i]!);
      v.y+=motion*free[i]!;
      v.z-=.45*motion*free[i]!;
      const air=wind*n.x;
      v.addScaledVector(n,.0011*flex*free[i]!*air*Math.abs(air));
    }
    // Local stretch and bending constraints share the same cut lengths
    // in every pose. Tethers limit shear where opposite panels approach.
    for(let k=0;k<(crowd ? 2 : 5);k++) {
      project(posed);
      for(const i of active) {
        if(!free[i]) continue;
        const v=posed[i]!,n=axis[i]!,a=anchor[i]!;
        v.y-=.0014*flex*free[i]!*Math.max(0,-n.y);
        delta.subVectors(v,a).clampLength(0,.027*free[i]!*flex);
        v.copy(a).addScaledVector(delta,.93);
        const gap=delta.subVectors(v,contact[i]!).dot(n);
        const clearance=(.0055-.00173*band[i]!+.002*free[i]!-.003*flank[i]!)*(1-.837*(gusset?.[i]??0));
        if(gap<clearance) v.addScaledVector(n,clearance-gap);
      }
    }
    // Filter displacement, not positions. The backing keeps its volume
    // where neighboring points travel in different directions.
    for(let pass=0;pass<(crowd ? 1 : 2);pass++) {
      for(const i of active) {
        const mean=average[i]!.setScalar(0);
        const ring=rings[i]!;
        for(let j=0;j<ring.length;j++){
          const k=ring[j]!;
          mean.add(posed[k]!).sub(contact[k]!);
        }
        mean.divideScalar(Math.max(1,ring.length));
      }
      for(const i of active) {
        const v=posed[i]!,n=axis[i]!;
        v.sub(contact[i]!).lerp(average[i]!,.54*free[i]!);
        const correction=.005-.0012*flank[i]!-.00435*(gusset?.[i]??0)-v.dot(n);
        if(correction>0 && free[i]) v.addScaledVector(n,correction);
        v.add(contact[i]!);
      }
    }
    for(let pass=0;pass<(crowd ? 1 : 2);pass++) unfold();
    for(const i of active) {
      const v=posed[i]!;
      if(flank[i]) {
        // The outer side of the shorts follows the thigh. A generous
        // loose allowance on the front would flare at the side seam.
        const excess=delta.subVectors(v,contact[i]!).dot(axis[i]!)-.0067*room;
        if(excess>0) v.addScaledVector(axis[i]!, -flank[i]!*excess);
      }
      v.sub(anchor[i]!);
    }
    for(let i=0;i<ids.length;i++) {
      const d=posed[ids[i]!]!;
      correction.setXYZ(i,d.x,d.y,d.z);
    }
    return correction;
  }
  return {cut,fit};
}


export function drape(mesh:T.BufferGeometry,shorts:boolean,loft:number,flex:number) {
  return tailor(mesh,shorts,loft,flex).cut;
}
