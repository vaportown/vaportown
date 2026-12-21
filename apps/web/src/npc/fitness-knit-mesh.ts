import { MathUtils, Vector3, type BufferAttribute } from "three";
import type { cutPanel } from "./fitness-activewear";

type Cut=ReturnType<typeof cutPanel>;
type Edge=[number,number];
type Mesh=ReturnType<typeof subdivide>;
const panels=new WeakMap<Cut,Mesh>();

// Keep the pattern grading, relaxation length, and contact constraints on
// the original material samples. Only subdivide the fitted surface. The
// two rig sizes share this construction across all actors in the scene.
export function knitMesh(panel:Cut) {
  let mesh=panels.get(panel);
  if(!mesh) panels.set(panel,mesh=subdivide(panel));
  return mesh;
}

function subdivide(cut:Cut) {
  const points=cut.points.slice(),distances=cut.distances.slice();
  const splits:Edge[]=[];
  let indices=cut.indices,edges=cut.edges;
  for(let pass=0;pass<2;pass++) {
    const count=points.length;
    const split=new Map<number,number>();
    const key=(a:number,b:number)=>Math.min(a,b)*count+Math.max(a,b);
    const border=new Set(edges.map(([a,b])=>key(a,b)));
    function midpoint(a:number,b:number) {
      const k=key(a,b),known=split.get(k);
      if(known!==undefined) return known;
      const p=points[a]!,q=points[b]!;
      const y=.5*(p.y+q.y),z=.5*(p.z+q.z);
      const rim=border.has(k);
      // Resolve the shoulder, armhole, seat, and thigh. The wide flat
      // areas over the upper back and pelvis can use a longer chord.
      const limit=rim ? .0065 : cut.top ? (y>1.303 || z>.128 ? .0106 : .014) :
        y<.81 || z<.008 ? .012 : .015;
      if(p.distanceToSquared(q)<=limit*limit) return -1;
      const i=points.length;
      split.set(k,i);
      points.push(p.clone().lerp(q,.5));
      splits.push([a,b]);
      distances.push(rim ? 0 : Math.max(.00001,(distances[a]!+distances[b]!)*.5));
      return i;
    }
    const out:number[]=[];
    function emit(a:number,b:number,c:number,x:number,y:number) {
      if(y<0) out.push(a,x,c,x,b,c);
      else {
        out.push(x,b,y);
        // Two split edges leave a quad. Choose its shorter diagonal.
        if(points[a]!.distanceToSquared(points[y]!)<points[x]!.distanceToSquared(points[c]!))
          out.push(a,x,y,a,y,c);
        else out.push(a,x,c,x,y,c);
      }
    }
    for(let i=0;i<indices.length;i+=3) {
      const a=indices[i]!,b=indices[i+1]!,c=indices[i+2]!;
      const x=midpoint(a,b),y=midpoint(b,c),z=midpoint(c,a);
      if(x>=0 && y>=0 && z>=0) out.push(a,x,z,b,y,x,c,z,y,x,y,z);
      else if(x>=0 && z<0) emit(a,b,c,x,y);
      else if(y>=0 && x<0) emit(b,c,a,y,z);
      else if(z>=0 && y<0) emit(c,a,b,z,x);
      else out.push(a,b,c);
    }
    if(!split.size) break;
    indices=out;
    const opened:Edge[]=[];
    for(const [a,b] of edges) {
      const id=split.get(key(a,b));
      if(id===undefined) opened.push([a,b]);
      else opened.push([a,id],[id,b]);
    }
    edges=opened;
  }
  const ring=points.map(()=>new Set<number>());
  for(let i=0;i<indices.length;i+=3) for(let k=0;k<3;k++) {
    const a=indices[i+k]!,b=indices[i+(k+1)%3]!;
    ring[a]!.add(b);
    ring[b]!.add(a);
  }
  return {points,indices,edges,ring,splits,distances};
}

// A cubic Hermite midpoint on each shared edge. The normal component
// comes from its two endpoint tangent planes. Limit the sagitta where
// the backing folds sharply into the armpit or inner thigh.
export function curveKnit(mesh:Mesh,reference:Vector3[],anchor:Vector3[],normal:Vector3[],
  chart:BufferAttribute,clearance:Float32Array) {
  const delta=new Vector3();
  let id=mesh.points.length-mesh.splits.length;
  for(const [a,b] of mesh.splits) {
    reference[id]!.lerpVectors(reference[a]!,reference[b]!,.5);
    const axis=normal[id]!.lerpVectors(normal[a]!,normal[b]!,.5).normalize();
    delta.subVectors(anchor[b]!,anchor[a]!);
    const h=.125*(delta.dot(normal[b]!)-delta.dot(normal[a]!));
    const max=Math.min(.0012,.063*delta.length());
    anchor[id]!.lerpVectors(anchor[a]!,anchor[b]!,.5).addScaledVector(axis,MathUtils.clamp(h,-max,max));
    for(let k=0;k<4;k++) chart.setComponent(id,k,(chart.getComponent(a,k)+chart.getComponent(b,k))*.5);
    clearance[id]=(clearance[a]!+clearance[b]!)*.5;
    id++;
  }
}
