import { foldCurvature } from "./fitness-muscle-curvature";
import { MathUtils, Vector3, type BufferGeometry } from "three";
import { adiposity } from "./fitness-physique";
import type { Profile } from "./roster";

const smooth=MathUtils.smoothstep;

// Relax short ridges where multiple body targets accumulate, without
// shrinking the fitted torso. Surface area vectors are the gradients of
// signed volume, up to a common constant on this closed interior patch.
// Work on welded vertices so both sides of each UV seam stay coincident.
export function torsoFilter(g:BufferGeometry,canonical:Uint32Array,members:number[][],
    near:Set<number>[],fade:Float32Array) {
  const p=g.getAttribute("position"),index=g.index!;
  const rows=members.map(([id],k)=>{
    const i=id!,x=Math.abs(p.getX(i)),h=p.getY(i),z=p.getZ(i);
    const group=smooth(h,.684,.8)*(1-smooth(h,1.335,1.42));
    const upper=smooth(h,1.16,1.24);
    const front=smooth(z,.006,.068);
    const above=smooth(h,.88,.987);
    const leg=smooth(x,.036,.084)*(1-front);
    const blade=(1-smooth(z,-.031,.009))*(1-smooth(x,.124,.188));
    const upperGain=.38*front+.94*blade;
    const gate=group*(above+(1-above)*leg)*(1-upper*(1-upperGain))*fade[i]!;
    if(!gate || !near[k]!.size) return;
    const adj=Array.from(near[k]!,id=>members[id]![0]!);
    return {i,gate,blade:blade*upper,adj,copies:members[k]!,normal:new Vector3(),distance:0};
  });
  const bends=foldCurvature(g,canonical,members,fade);
  const active=rows.filter((row):row is NonNullable<typeof row>=>!!row);
  type Vertex=typeof rows[number];
  const faces:{i:number;j:number;k:number;u:Vertex;v:Vertex;w:Vertex}[]=[];
  for(let t=0;t<index.count;t+=3) {
    const i=index.getX(t),j=index.getX(t+1),k=index.getX(t+2);
    const u=rows[canonical[i]!],v=rows[canonical[j]!],w=rows[canonical[k]!];
    if(u || v || w) faces.push({i,j,k,u,v,w});
  }
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  return (profile:Profile)=>{
    const soft=adiposity(profile);
    const gain=.34+.26*soft;
    let target=0;
    for(let pass=0;pass<=4;pass++) {
      let enclosed=0;
      for(const row of active) row.normal.setScalar(0);
      for(const {i,j,k,u,v,w} of faces) {
        a.fromBufferAttribute(p,i);
        b.fromBufferAttribute(p,j).sub(a).cross(c.fromBufferAttribute(p,k).sub(a));
        enclosed+=b.dot(a);
        u?.normal.add(b);
        v?.normal.add(b);
        w?.normal.add(b);
      }
      if(!pass) target=enclosed;
      let volume=0,total=0;
      for(const row of active) {
        const {i,adj,gate,normal}=row;
        const area=normal.length();
        normal.divideScalar(Math.max(1e-9,area));
        total+=gate*area;
        if(pass===4) {
          row.distance=0;
          continue;
        }
        a.fromBufferAttribute(p,i);
        let sum=0,weight=0;
        for(const j of adj) {
          b.fromBufferAttribute(p,j).sub(a);
          const w=1/Math.max(.003,b.length());
          sum+=normal.dot(b)*w;
          weight+=w;
        }
        row.distance=sum/weight*(1+row.blade*(.53-.35*soft));
        volume+=gate*area*row.distance;
      }
      if(total<=1e-12) return;
      // Cancel the finite-step error of the last update too. Boundary
      // triangles outside this patch are stationary and subtract out.
      const correction=(volume+(enclosed-target)/gain)/total;
      for(const {i,gate,distance,normal,copies} of active) {
        a.fromBufferAttribute(p,i).addScaledVector(normal,gain*gate*(distance-correction));
        for(const j of copies) p.setXYZ(j,a.x,a.y,a.z);
      }
      // Sweep in both directions before the final volume projection.
      if(pass<4) for(let repeat=0;repeat<4;repeat++) bends(!!(repeat%2));
    }
  };
}
