import { MathUtils, Vector3, type BufferAttribute } from "three";
import { ribEdge, waistEdge, underwearCut, type Underwear } from "./fitness-underwear";
import type { knitMesh } from "./fitness-knit-mesh";

const smooth=MathUtils.smoothstep;

// Measure from the actual sewn curves after relaxation. A distance to a
// horizontal cutting plane makes an elastic twice as wide on a sloping
// hip, and vanishes along the shoulder where both strap edges cut a face.
// Walk connected fabric only. The other leg can be a millimetre away.
export function tapeWidths(cut:Underwear,cloth:ReturnType<typeof knitMesh>,overlay=false) {
  const {points,ring,edges}=cloth;
  function onBand(p:Vector3) {
    const x=Math.abs(p.x);
    const level="hem" in cut ? ribEdge(cut,x,p.z) : waistEdge(cut,x,p.z);
    return Math.abs(level-(overlay ? .006 : 0)-p.y)<.006;
  }
  // A single triangle can touch both sides of a strap. Interpolating
  // the nearer distance would draw piping right through its middle.
  // Transport the two distances separately, then take the minimum
  // at the shading point. The band follows its own measurement.
  const base=edges.map(([i])=>onBand(points[i]!));
  const neck=edges.map(([i])=>{
    if(cut.kind!=="contour" && cut.kind!=="rib") return false;
    const {x,y,z}=points[i]!;
    return underwearCut(cut,false,x,y,z,true)<underwearCut(cut,false,x,y,z,false);
  });
  const hem=cut.width+.019;
  const belt=new Float32Array(points.length),outer=belt.slice(),inner=belt.slice();
  const stack=new Uint32Array(points.length),seen=stack.slice();
  const v=new Vector3(),q=new Vector3();
  return (fit:Vector3[],pattern:BufferAttribute,chart:BufferAttribute,widths:BufferAttribute)=>{
    belt.fill(hem**2);
    outer.fill(.022**2);
    inner.fill(.022**2);
    seen.fill(0);
    for(let k=0;k<edges.length;k++) {
      const [a,b]=edges[k]!,origin=fit[a]!,waist=base[k]!;
      const limit=(waist ? hem : .022)**2,trim=neck[k] ? inner : outer;
      const length=v.subVectors(fit[b]!,origin).lengthSq();
      stack[0]=a;
      seen[a]=k+1;
      let end=1;
      for(let j=0;j<end;j++) {
        const i=stack[j]!;
        q.subVectors(fit[i]!,origin);
        const t=MathUtils.clamp(q.dot(v)/Math.max(1.e-13,length),0,1);
        const d=q.addScaledVector(v,-t).lengthSq();
        if(d>limit) continue;
        if(waist && d<belt[i]!) belt[i]=d;
        if(d<trim[i]!) trim[i]=d;
        for(const next of ring[i]!) if(seen[next]!==k+1) {
          stack[end++]=next;
          seen[next]=k+1;
        }
      }
    }
    for(let i=0;i<points.length;i++) {
      const a=Math.sqrt(inner[i]!),b=Math.sqrt(outer[i]!);
      widths.setXY(i,a,b);
      pattern.setW(i,Math.min(a,b));
      chart.setZ(i,Math.sqrt(belt[i]!));
    }
    widths.needsUpdate=pattern.needsUpdate=true;
  };
}

// A doubled front piece spans the junction of the moving thighs. Give
// it a rounded, bias-cut crown, fading to zero before the folded binding.
export function shapeFront(cut:Underwear,p:Vector3,point:Vector3,distance:number,male:boolean) {
  if("hem" in cut || p.z<=.039 || p.y>.987 || Math.abs(p.x)>.11) return;
  const long=cut.kind==="boxer" || cut.kind==="trunk";
  const front=smooth(p.z,.039,.102);
  const height=smooth(p.y,.786,.856)*(1-smooth(p.y,.88,.987));
  const seat=1-smooth(Math.abs(p.x),.003,.090);
  const seam=smooth(distance,.003,.037);
  const allowance=(male ? .0083 : .003)+(long ? .0028 : 0);
  point.z+=allowance*front*height*seat*seam;
}
