import { MathUtils, Vector3 } from "three";

// Back the turned edge of the compression waistband with a rounded
// second course. The fabric follows a short roll into its own return.
// Leave the final attachment at its measured depth.
export function seatWaist(reference:Vector3[],anchor:Vector3[],normal:Vector3[],distances:number[]) {
  const q=new Vector3(),smooth=MathUtils.smoothstep;
  for(let i=0;i<anchor.length;i++) {
    const p=reference[i]!,n=normal[i]!,v=anchor[i]!,s=distances[i]!;
    if(p.y<.95 || p.z>.04 || s>.034) continue;
    const back=1-smooth(p.z,-.056,.04);
    const course=smooth(s,0,.009)*(1-smooth(s,.009,.034));
    const depth=q.subVectors(v,p).dot(n);
    const fold=Math.min(.00114,Math.max(0,.00542-depth));
    v.addScaledVector(n,fold*course*back*smooth(p.y,.95,.988));
  }
}
