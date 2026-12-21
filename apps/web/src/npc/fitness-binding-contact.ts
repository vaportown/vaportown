import * as T from "three";
import type { cutPanel } from "./fitness-activewear";
import type { knitMesh } from "./fitness-knit-mesh";

const seating=.00018,minimum=.0016;

// After rounding an armhole, the tape can sit over a different triangle
// than the original cut. Find the local fans once. A ray through the
// whole figure might strike the other side of the arm.
export function bindingDepth({edges,samples,singlet}:ReturnType<typeof cutPanel>,
  fabric:ReturnType<typeof knitMesh>,surfaces:T.BufferGeometry[]) {
  const fans=surfaces.map(()=>new Map<number,number[]>());
  for(const [i] of edges) {
    const {source,a,b}=samples[i]!;
    const fan=fans[source]!;
    if(!fan.has(a)) fan.set(a,[]);
    if(!fan.has(b)) fan.set(b,[]);
  }
  surfaces.forEach((g,source)=>{
    const index=g.index!,fan=fans[source]!;
    for(let t=0;t<index.count;t++) fan.get(index.getX(t))?.push(t-t%3);
  });
  const neighborhood=new Map<number,Set<number>>();
  const count=surfaces.length;
  for(const [id] of edges) {
    const {source,a,b}=samples[id]!;
    const table=fans[source]!;
    const adjacent=new Set<number>();
    for(const v of [a,b]) for(const tri of table.get(v)!) adjacent.add(tri*count+source);
    neighborhood.set(id,adjacent);
  }
  fabric.splits.forEach(([a,b],k)=>{
    const id=k+samples.length;
    if(fabric.distances[id]===0)
      neighborhood.set(id,new Set([...neighborhood.get(a)!,...neighborhood.get(b)!]));
  });
  // Each face gets one test per edge, including edges subdivided twice.
  const strips=fabric.edges.map(([i,j])=>[...new Set([...neighborhood.get(i)!,...neighborhood.get(j)!])]);
  const ray=new T.Ray(),hit=new T.Vector3();
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  function read(face:number) {
    const source=face%count,g=surfaces[source]!;
    const p=g.getAttribute("position"),t=(face-source)/count,ix=g.index!;
    a.fromBufferAttribute(p,ix.getX(t));
    b.fromBufferAttribute(p,ix.getX(t+1));
    c.fromBufferAttribute(p,ix.getX(t+2));
  }
  function depth(i:number,point:T.Vector3,normal:T.Vector3,d:number) {
    ray.origin.copy(point);
    ray.direction.copy(normal).negate();
    let nearest=.006;
    for(const face of neighborhood.get(i)!) {
      read(face);
      if(ray.intersectTriangle(a,b,c,false,hit)) nearest=Math.min(nearest,hit.distanceTo(point));
    }
    return T.MathUtils.clamp((nearest<.006 ? nearest : d)-seating,.00168,singlet ? .0049 : .00435);
  }

  // Two seated endpoints can straddle a ridge. Project their segment
  // onto each local triangle along the mean normal. Each barycentric
  // coordinate clips the interval to a half-plane. Signed separation
  // varies linearly there so its minimum is at an interval endpoint.
  const lift=new Float32Array(fabric.points.length);
  const axis=new T.Vector3(),p=new T.Vector3(),q=new T.Vector3(),n=new T.Vector3();
  const from=new T.Vector3(),to=new T.Vector3(),grad=new T.Vector3();
  let lo=0,hi=1;
  function clip(start:number,end:number) {
    if(start<0 && end<0) return false;
    if(start<0) lo=Math.max(lo,start/(start-end));
    if(end<0) hi=Math.min(hi,start/(start-end));
    return lo<=hi;
  }
  function seat(pos:T.BufferAttribute,last:(i:number)=>number,normal:T.Vector3[],turn:Float32Array) {
    lift.fill(0);
    for(let k=0;k<fabric.edges.length;k++) {
      const [i,j]=fabric.edges[k]!;
      if(singlet && fabric.points[i]!.y<1.09) continue;
      p.fromBufferAttribute(pos,last(i));
      q.fromBufferAttribute(pos,last(j));
      if(p.distanceToSquared(q)<.0008**2) continue;
      axis.addVectors(normal[i]!,normal[j]!).normalize();
      let correction=0;
      for(const face of strips[k]!) {
        read(face);
        b.sub(a);
        c.sub(a);
        n.crossVectors(b,c);
        const den=n.dot(axis);
        if(den<=1.e-12) continue;
        from.subVectors(p,a);
        to.subVectors(q,a);
        // Barycentric numerators, all sharing denominator den.
        grad.crossVectors(c,axis);
        const u=from.dot(grad),v=to.dot(grad);
        lo=0;
        hi=1;
        if(!clip(u,v)) continue;
        grad.crossVectors(axis,b);
        const s=from.dot(grad),t=to.dot(grad);
        if(!clip(s,t) || !clip(den-u-s,den-v-t)) continue;
        const x=from.dot(n),slope=to.dot(n)-x;
        const gap=x+slope*(slope<0 ? hi : lo);
        const rate=Math.min(n.dot(normal[i]!),n.dot(normal[j]!));
        if(rate>den*.5) correction=Math.max(correction,(.00006*den-gap)/rate);
      }
      if(correction>0) {
        lift[i]=Math.max(lift[i]!,correction);
        lift[j]=Math.max(lift[j]!,correction);
      }
    }
    for(const [i] of fabric.edges) if(lift[i]!>0) {
      const id=last(i);
      p.fromBufferAttribute(pos,id).addScaledVector(normal[i]!,Math.min(lift[i]!,turn[i]!-minimum));
      pos.setXYZ(id,p.x,p.y,p.z);
    }
  }
  return {depth,seat};
}
