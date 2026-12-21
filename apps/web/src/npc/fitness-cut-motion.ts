import { type Skeleton, Matrix4, Vector3, MathUtils } from "three";
import { solveCloth, textiles } from "./fitness-cloth";
import { panelImpacts, type Impact } from "./fitness-impact";
import { garmentPalette } from "./fitness-panels";
import { type CutChart, pin } from "./fitness-cut-chart";
import { type RigPath } from "./fitness-inertia";
import type { outerPattern } from "./fitness-cut-style";

const {min,max,PI,ceil,floor}=Math;
const {lerp,smoothstep:smooth,clamp,euclideanModulo:wrap}=MathUtils;
const tau=2*PI;
type Pattern=ReturnType<typeof outerPattern> & {start?:number};

// Use an independent open grid on the outer sheet. The two fronts may
// separate in wind, but the yoke remains fixed to the shoulder. Step
// stretch, bias shear and bend with the same cloth solver as the lining.
function freePanel(plan:Pattern,chart:CutChart,skeleton:Skeleton) {
  const {start:top=1.489,end,depth,free,open}=plan;
  const columns=open ? 19 : 18,rows=max(5,1+ceil((top-end)/.078)),count=rows*columns;
  const points=new Float32Array(count*3),normals=points.slice();
  const limits=new Float32Array(count),gaps=limits.slice();
  const joints:string[][]=[],weights:number[][]=[];
  const a=pin();
  for(let i=0;i<count;i++) {
    const x=(i%columns)/(open ? columns-1 : columns),y=floor(i/columns)/(rows-1);
    const angle=open ? lerp(.13,tau-.13,x) : x*tau;
    const h=lerp(top,end,y);
    chart.anchor(angle,h,a,false);
    a.point.addScaledVector(a.axis,depth).toArray(points,3*i);
    a.axis.toArray(normals,3*i);
    const ids=a.weights.flatMap((w,k)=>w>0 ? [k] : []);
    joints.push(ids.map(k=>skeleton.bones[a.bones[k]!]!.name));
    weights.push(ids.map(k=>a.weights[k]!));
    const edge=open ? 1-smooth(min(x,1-x),0,.184) : 0;
    const give=smooth(y,0,.38)*(.21+.79*y);
    limits[i]=give*((free ? .067 : .023)+.026*edge);
    gaps[i]=give*.0038;
  }
  const grid={points,limits,gaps,columns,open};
  const q=new Vector3(),axis=new Vector3(),base=new Vector3();
  function trace(path:RigPath,seconds:number,fabric:number,wind:number) {
    const palette=garmentPalette(path,joints,weights);
    const drivers=path.frames.map(f=>{
      const guide=new Float32Array(points.length),outward=guide.slice();
      for(let i=0;i<count;i++) {
        const m=palette(f,i);
        q.fromArray(points,3*i).applyMatrix4(m).toArray(guide,3*i);
        q.fromArray(normals,3*i).transformDirection(m).toArray(outward,3*i);
      }
      return {guide,outward,capsules:new Float32Array(0)};
    });
    const frames=solveCloth(grid,drivers,textiles[fabric]!,seconds,{wind,travel:path.distance,gravity:9.80665});
    for(let j=0;j<frames.length;j++) {
      const frame=frames[j]!;
      for(let i=0;i<count;i++) {
        const m=palette(path.frames[j]!,i);
        if(m.determinant()<.05) q.setScalar(0);
        else q.fromArray(frame,3*i).applyMatrix4(m.invert()).sub(base.fromArray(points,3*i));
        q.clampLength(0,limits[i]!).toArray(frame,3*i);
      }
    }
    const inverse=new Matrix4();
    const impulse=panelImpacts(grid,fabric,(phase,i)=>{
      const m=palette(path.frames[Math.round(wrap(phase,1)*frames.length)%frames.length]!,i);
      return m.determinant()<.05 ? inverse.identity() : inverse.copy(m).invert();
    });
    return {frames,impulse,path,seconds,fabric,wind};
  }
  let solution:ReturnType<typeof trace>|undefined;
  const change=new Float32Array(points.length);
  function sample(path:RigPath,phase:number,seconds:number,fabric:number,wind:number,events:readonly Impact[]) {
    if(!solution || solution.path!==path || solution.seconds!==seconds || solution.fabric!==fabric || solution.wind!==wind)
      solution=trace(path,seconds,fabric,wind);
    const {frames,impulse}=solution;
    const time=wrap(phase,1)*frames.length,k=floor(time);
    const a=frames[k]!,b=frames[(k+1)%frames.length]!;
    for(let j=0;j<change.length;j++) change[j]=lerp(a[j]!,b[j]!,time-k);
    if(events.length) impulse(events,change);
    for(let i=0;i<count;i++) {
      q.fromArray(change,3*i);
      axis.fromArray(normals,3*i);
      q.addScaledVector(axis,max(0,-gaps[i]!-q.dot(axis)));
      q.clampLength(0,limits[i]!).toArray(change,3*i);
    }
  }
  const uv=plan.geometry.getAttribute("chart");
  const index=new Uint16Array(4*uv.count),blend=new Float32Array(index.length);
  for(let i=0;i<uv.count;i++) {
    const angle=uv.getX(i),h=uv.getY(i);
    const x=open ? clamp((angle-.13)/(tau-.26),0,.99999)*(columns-1) : wrap(angle/tau,1)*columns;
    const y=clamp((top-h)/(top-end),0,.99999)*(rows-1);
    const l=floor(x),k=floor(y);
    for(let j=0;j<4;j++) {
      const a=l+(j&1),b=k+(j>>1);
      index[4*i+j]=3*(b*columns+a%columns);
      blend[4*i+j]=(1-Math.abs(a-x))*(1-Math.abs(b-y));
    }
  }
  function at(i:number,out:Vector3) {
    out.setScalar(0);
    for(let k=4*i;k<4*i+4;k++) {
      const j=index[k]!,w=blend[k]!;
      out.x+=change[j]!*w;out.y+=change[j+1]!*w;out.z+=change[j+2]!*w;
    }
  }
  return {sample,at};
}

// The base clothing can move several centimetres under a loose layer.
// Transfer its barycentric displacement before the secondary solve and
// reject only the part of the latter that would compress the lining.
export function layerMotion(plan:Pattern,chart:CutChart,skeleton:Skeleton,axis:Float32Array,mobile=true,guard?:()=>void) {
  const {geometry:g}=plan;
  const p=g.getAttribute("position"),style=g.getAttribute("border");
  const rest=Float32Array.from(p.array),under=new Float32Array(rest.length);
  const panel=mobile ? freePanel(plan,chart,skeleton) : undefined;
  const contact=chart.updates();
  const q=new Vector3(),normal=new Vector3();
  return (path:RigPath|undefined,phase:number,seconds:number,fabric:number,wind:number,events:readonly Impact[],crowd:boolean)=>{
    if(panel && path) panel.sample(path,phase,seconds,fabric,wind,events);
    contact(under);
    const cloth=textiles[fabric]!;
    const space=clamp(.0032-.56*cloth.thickness,.00052,.00291);
    for(let i=0;i<p.count;i++) {
      const j=3*i;
      if(panel && path) panel.at(i,q);
      else q.setScalar(0);
      normal.fromArray(axis,j);
      q.multiplyScalar(style.getW(i));
      q.addScaledVector(normal,max(0,-space-q.dot(normal)));
      p.setXYZ(i,rest[j]!+under[j]!+q.x,rest[j+1]!+under[j+1]!+q.y,rest[j+2]!+under[j+2]!+q.z);
    }
    guard?.();
    p.needsUpdate=true;
    if(!crowd) g.computeVertexNormals();
  };
}
