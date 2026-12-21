import { MathUtils, type BufferGeometry, type Vector3, type Skeleton } from "three";

// All pattern dimensions are metres in the unscaled garment frame.
// Walk a tape around a horizontal section. A taut tape bridges hollows
// between contact points, as a bias strip or elastic band does.
type Point={x:number;z:number};
const tau=Math.PI*2,steps=96;
const cross=(a:Point,b:Point,c:Point)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x);
const lerp=MathUtils.lerp;
export function tape(points:Point[],center=0,axis?:number) {
  if(points.length<3) return undefined;
  points.sort((a,b)=>a.x-b.x || a.z-b.z);
  const hull:Point[]=[];
  const trace=(start:number,end:number,direction:number)=>{
    const n=hull.length;
    for(let i=start;i!==end;i+=direction) {
      const p=points[i]!;
      while(hull.length>=n+2 && cross(hull.at(-2)!,hull.at(-1)!,p)<=1.e-11) hull.pop();
      hull.push(p);
    }
    hull.pop();
  };
  trace(0,points.length,1);
  trace(points.length-1,-1,-1);
  if(hull.length<3) return undefined;
  let lo=Infinity,hi=-Infinity;
  for(const p of hull) {lo=Math.min(lo,p.z);hi=Math.max(hi,p.z);}
  const origin=axis??(lo+hi)*.5;
  const radii=new Float32Array(steps+1);
  let girth=0;
  for(let j=0;j<hull.length;j++) {
    const a=hull[j]!,b=hull[(j+1)%hull.length]!;
    const dx=b.x-a.x,dz=b.z-a.z;
    girth+=Math.hypot(dx,dz);
    const start=Math.atan2(a.x-center,a.z-origin),end=Math.atan2(b.x-center,b.z-origin);
    // Hull points run from the centre front toward the negative side.
    // Only process the angular span covered by this edge.
    const angle=end>start ? end-tau : end;
    if(start-angle>Math.PI) return undefined;
    const at=Math.ceil(angle*steps/tau-1.e-6);
    const stop=Math.floor(start*steps/tau+1.e-6);
    for(let k=at;k<=stop;k++) {
      const t=k*tau/steps;
      const d=Math.sin(t)*dz-Math.cos(t)*dx;
      if(Math.abs(d)<1.e-11) continue;
      const index=(k+steps)%steps;
      radii[index]=Math.max(radii[index]!,((a.x-center)*dz-(a.z-origin)*dx)/d);
    }
  }
  radii[steps]=radii[0]!;
  const length=new Float32Array(steps+1);
  const chord=2*(1-Math.cos(tau/steps));
  for(let i=1;i<=steps;i++) {
    const a=radii[i-1]!,b=radii[i]!;
    if(!(a>.002)) return undefined;
    length[i]=length[i-1]!+Math.sqrt((b-a)**2+chord*a*b);
  }
  const correction=girth/length[steps]!;
  for(let i=0;i<=steps;i++) length[i]=length[i]!*correction;
  return {center,origin,girth,radii,length,hull};
}

type Tape=NonNullable<ReturnType<typeof tape>>;
type Station=Tape & {height:number};
type Position=ReturnType<BufferGeometry["getAttribute"]>;

// Exclude sleeves and arms before passing the tape through the section.
// Include a margin above and below the requested range for long edges.
export function torsoFaces(body:BufferGeometry,skeleton:Skeleton,low:number,high:number,limit=.14,p:Position=body.getAttribute("position")) {
  const indices=body.index!.array;
  const ids=body.getAttribute("skinIndex"),weights=body.getAttribute("skinWeight");
  const include=new Uint8Array(p.count),faces:number[]=[];
  const arm=skeleton.bones.map(b=>/Arm$|Hand/.test(b.name));
  for(let i=0;i<p.count;i++) {
    if(p.getY(i)<low || p.getY(i)>high) continue;
    let amount=0;
    for(let k=0;k<4;k++) if(arm[ids.getComponent(i,k)]) amount+=weights.getComponent(i,k);
    if(amount<limit) include[i]=1;
  }
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i]!,b=indices[i+1]!,c=indices[i+2]!;
    if(include[a] && include[b] && include[c]) faces.push(a,b,c);
  }
  return faces;
}

// Collect the intersections of the measurement planes and all triangle
// edges in one pass. This avoids a dependence on tessellation density.
export function sections(points:Vector3[]|Position,indices:ArrayLike<number>,first:number,last:number,interval:number,
  leg=0,axis?:number,scale?:readonly [number,number,number],underneath?:ReadonlyMap<number,readonly Point[]>) {
  if(!(last>first) || !(interval>0) || !Number.isFinite(last-first+interval))
    throw RangeError("Invalid garment measurement interval");
  const rows=Math.ceil((last-first)/interval)+1;
  const spacing=(last-first)/(rows-1);
  const samples=Array.from({length:rows},()=>[] as Point[]);
  const list=Array.isArray(points);
  const x=(i:number)=>list ? points[i]!.x : points.getX(i);
  const y=(i:number)=>list ? points[i]!.y : points.getY(i);
  const z=(i:number)=>list ? points[i]!.z : points.getZ(i);
  for(let j=0;j<indices.length;j+=3) {
    for(let k=0;k<3;k++) {
      const a=indices[j+k]!,b=indices[j+(k+1)%3]!;
      const lo=y(a),hi=y(b);
      if(hi<=lo || hi<first || lo>=last) continue;
      const start=Math.max(0,1+Math.floor((lo-first)/spacing));
      const stop=Math.min(rows-1,Math.floor((hi-first)/spacing));
      for(let row=start;row<=stop;row++) {
        const h=first+spacing*row;
        if(underneath && !underneath.has(h)) continue;
        const t=(h-lo)/(hi-lo);
        const u=lerp(x(a),x(b),t),v=lerp(z(a),z(b),t);
        if(leg && u*leg<0) continue;
        samples[row]!.push(scale ? {x:u*scale[0],z:v*scale[2]} : {x:u,z:v});
      }
    }
  }
  const result:Station[]=[];
  for(const [j,pts] of samples.entries()) {
    if(!pts.length) continue;
    const height=first+j*spacing;
    // Where a cut leaves skin exposed, a taut tape follows the body.
    // Skip empty planes above so a missing garment stays unmeasured.
    const inner=underneath?.get(height);
    if(inner) pts.push(...inner);
    let min=Infinity,max=-Infinity;
    for(const p of pts) {min=Math.min(min,p.x);max=Math.max(max,p.x);}
    const band=tape(pts,leg ? .5*(min+max) : 0,axis===undefined ? axis : axis*(scale?.[2]??1));
    if(band) result.push({...band,height});
  }
  return result;
}

export type Section=ReturnType<typeof sections>;
export function bandAt(bands:Section) {
  const guide={length:0,girth:0,radius:0,offset:0,ux:0,uz:0,front:0};
  return (p:Vector3)=>{
    if(!bands.length) return undefined;
    let i=0;
    while(i<bands.length-1 && p.y>bands[i+1]!.height) i++;
    const a=bands[i]!,b=bands[i+1]??a;
    const h=a===b ? 0 : MathUtils.clamp((p.y-a.height)/(b.height-a.height),0,1);
    const dx=p.x-lerp(a.center,b.center,h),dz=p.z-lerp(a.origin,b.origin,h);
    const r=Math.hypot(dx,dz);
    if(r<.001) return undefined;
    const u=MathUtils.euclideanModulo(Math.atan2(dx,dz)/tau,1)*steps;
    const j=Math.min(steps-1,Math.floor(u));
    const at=(a:Float32Array,b:Float32Array)=>lerp(lerp(a[j]!,a[j+1]!,u-j),lerp(b[j]!,b[j+1]!,u-j),h);
    guide.radius=at(a.radii,b.radii);
    guide.offset=guide.radius-r;
    guide.length=at(a.length,b.length);
    guide.girth=lerp(a.girth,b.girth,h);
    guide.ux=dx/r;
    guide.uz=dz/r;
    guide.front=dz;
    return guide;
  };
}
