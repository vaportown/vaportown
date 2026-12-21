import * as T from "three";
import type { shoulderSlide } from "./fitness-flex";

const smooth=T.MathUtils.smoothstep;
const wall=[.063,.169,.184,.248] as const;
const height=[1.125,1.292,1.31,1.394] as const;
const band=(v:number,[a,b,c,d]:readonly [number,number,number,number])=>smooth(v,a,b)*(1-smooth(v,c,d));
const profile=(v:string,[a,b,c,d]:readonly [number,number,number,number])=>
  `smoothstep(${a},${b},${v})*(1.-smoothstep(${c},${d},${v}))`;
export const axillaryTravel=`
  float sidewall=${profile("x",wall)};
  float axis=${profile("h",height)};
`;

type Point={
  id:number;
  aliases:number[];
  start:T.Vector3;
  x:T.Vector3;
  normal:T.Vector3;
  delta:T.Vector3;
  freedom:number;
  travel:number;
};
type Face={a:Point;b:Point;c:Point;area:number;cross:T.Vector3};

// A reaching arm can carry the back of the axilla across itself in
// the width of a single triangle. Protect its area in the plane of
// the surrounding skin. Each step uses one set of normals and sums
// the displacements before moving any point, including at UV seams.
function patch() {
  const points:Point[]=[],faces:Face[]=[];
  const u=new T.Vector3(),v=new T.Vector3(),axis=new T.Vector3();
  const ga=new T.Vector3(),gb=new T.Vector3(),gc=new T.Vector3();
  function step() {
    for(const p of points) {
      p.normal.setScalar(0);
      p.delta.setScalar(0);
    }
    for(const {a,b,c,cross} of faces) {
      cross.crossVectors(u.subVectors(b.x,a.x),v.subVectors(c.x,a.x));
      a.normal.add(cross);
      b.normal.add(cross);
      c.normal.add(cross);
    }
    for(const p of points) p.normal.normalize();
    for(const {a,b,c,cross,area} of faces) {
      axis.addVectors(a.normal,b.normal).add(c.normal).normalize();
      const projected=axis.dot(cross);
      const small=Math.max(0,.40*area-projected);
      const crease=Math.max(0,.70*cross.length()-projected);
      if(!small && !crease) continue;
      // Gradients of dot(n, (b-a) cross (c-a)) for fixed n.
      ga.crossVectors(axis,u.subVectors(c.x,b.x));
      gb.crossVectors(axis,u.subVectors(a.x,c.x));
      gc.crossVectors(axis,u.subVectors(b.x,a.x));
      const norm=a.freedom*ga.lengthSq()+b.freedom*gb.lengthSq()+c.freedom*gc.lengthSq();
      const pressure=.65*(small+.65*crease)/(norm+.25*area);
      a.delta.addScaledVector(ga,a.freedom*pressure);
      b.delta.addScaledVector(gb,b.freedom*pressure);
      c.delta.addScaledVector(gc,c.freedom*pressure);
    }
    for(const p of points) p.x.add(p.delta);
  }
  return {faces,points,step};
}

export function posteriorFold(mesh:T.SkinnedMesh,weld:number[],fixed:(i:number)=>boolean,
    shoulders:ReturnType<typeof shoulderSlide>) {
  const g=mesh.geometry,p=g.getAttribute("position"),index=g.index!;
  const offset=new T.BufferAttribute(new Float32Array(p.count*3),3).setUsage(T.DynamicDrawUsage);
  g.setAttribute("armFold",offset);
  const sides=[patch(),patch()];
  const a=new T.Vector3(),b=new T.Vector3();
  let dirty=false;
  function fit() {
    const sites:(Point|undefined)[]=new Array(p.count);
    for(const side of sides) {
      side.faces.length=0;
      side.points.length=0;
    }
    const point=(i:number)=>{
      const j=weld[i]!;
      const saved=sites[j];
      if(saved) return saved;
      const start=new T.Vector3().fromBufferAttribute(p,j);
      const d=Math.hypot((Math.abs(start.x)-.203)/.044,(start.y-1.296)/.044,(start.z+.023)/.051);
      const freedom=fixed(j) ? 0 : 1-smooth(d,.53,1.91);
      const travel=band(Math.abs(start.x),wall)*band(start.y,height);
      const item={id:j,travel,aliases:[] as number[],start,x:new T.Vector3(),normal:new T.Vector3(),delta:new T.Vector3(),freedom};
      sites[j]=item;
      sides[start.x>0?0:1]!.points.push(item);
      return item;
    };
    const eligible=new Uint8Array(p.count);
    for(let i=0;i<p.count;i++) {
      if(Math.abs(p.getY(i)-1.296)>.084 || Math.abs(Math.abs(p.getX(i))-.203)>.084 ||
          Math.abs(p.getZ(i)+.023)>.098) continue;
      if(point(i).freedom>.04) eligible[i]=1;
    }
    for(let i=0;i<index.count;i+=3) {
      const r=index.getX(i),s=index.getX(i+1),t=index.getX(i+2);
      if(!eligible[r] && !eligible[s] && !eligible[t]) continue;
      const x=point(r),y=point(s),z=point(t);
      const area=a.subVectors(y.start,x.start).cross(b.subVectors(z.start,x.start)).length();
      if(area>1e-10) sides[x.start.x>0?0:1]!.faces.push({a:x,b:y,c:z,area,cross:new T.Vector3()});
    }
    for(let i=0;i<p.count;i++) sites[weld[i]!]?.aliases.push(i);
  }
  function move() {
    if(dirty) offset.array.fill(0);
    let active=false;
    for(let i=0;i<2;i++) {
      const {x:lift,y:reach}=shoulders.drive.value[i]!;
      const slide=shoulders.direction.value[i]!;
      const gain=smooth(reach,.18,.62)*(1-smooth(lift,.65,.87));
      if(!gain) continue;
      const side=sides[i]!;
      active=true;
      // Start from the current pose on every sample. A seek must not
      // inherit the deformation from a previously displayed frame.
      for(const q of side.points) {
        mesh.getVertexPosition(q.id,q.start).addScaledVector(slide,q.travel);
        q.x.copy(q.start);
      }
      for(let j=0;j<7;j++) side.step();
      for(const q of side.points) {
        a.subVectors(q.x,q.start).clampLength(0,.005).multiplyScalar(gain);
        for(const id of q.aliases) offset.setXYZ(id,a.x,a.y,a.z);
      }
    }
    if(dirty || active) offset.needsUpdate=true;
    dirty=active;
  }
  return {fit,move};
}
