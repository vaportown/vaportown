import { DataTexture, LinearFilter, MathUtils, Matrix4, RGBAFormat, Vector3, type SkinnedMesh } from "three";
import type { Profile } from "./roster";
import { patterns } from "./fitness-patterns";
import { legCoverage, legEvaluator } from "./fitness-kinetic-leg";
import type { bindContours } from "./fitness-layers";

type Field=ReturnType<typeof bindContours>;

// An orthographic section over each thigh. X points towards the outside
// of the leg. Z follows the femur towards the knee. Resolve the upper
// envelope of all visible layers, including a turned edge over the leg.
const width=73,rows=97,pitch=.004,offsetX=36,offsetZ=76;
const clamp=MathUtils.clamp;

export function lapMap() {
  const data=new Uint8Array(2*width*rows*4);
  const map=new DataTexture(data,width,rows*2,RGBAFormat);
  map.minFilter=map.magFilter=LinearFilter;
  return {
    map,
    surface:[new Matrix4(),new Matrix4()],
    height:data,
  };
}
export type LapMap=ReturnType<typeof lapMap>;

export class LegSection {
  readonly origin=new Vector3();
  readonly axis=new Vector3();
  readonly space=new Matrix4();
  readonly chart=new Float32Array(width*rows);
  private readonly buffer=new Float32Array(width*rows);
  private readonly metric=new Matrix4();
  private readonly corners:Vector3[]=[];
  readonly side:number;
  // Under a skirt, a single height is ambiguous where the thigh
  // turns down the side. A second section uses precisely the same
  // posed faces, viewed along the width of the leg.
  readonly flank?:LegSection;
  private readonly edge?:Vector3[];
  constructor(readonly index:number,sideView=false) {
    this.side=index ? -1 : 1;
    if(sideView) {
      this.flank=new LegSection(index);
      this.edge=[new Vector3(),new Vector3(),new Vector3()];
    }
  }
  private edgePoint(i:number,q:Vector3) {
    return this.edge![i]!.set((q.y-.047)/pitch+offsetX,(q.x-offsetX)*pitch,q.z);
  }
  widthAt(y:number,z:number) {
    return this.flank?.at(y-.047,z)??-1;
  }

  begin(knee:Vector3,hip:Vector3) {
    this.origin.copy(knee);
    const z=this.axis.subVectors(knee,hip).setX(0).normalize();
    this.space.set(this.side,0,0,-this.side*knee.x,
      0,z.z,-z.y,z.y*knee.z-z.z*knee.y,
      0,z.y,z.z,-z.y*knee.y-z.z*knee.z,
      0,0,0,1);
    this.flank?.chart.fill(-1);
    this.chart.fill(-1);
    this.corners.length=0;
  }
  // Rasterise triangle heights at texel centres. Opposite windings
  // can share the same chart, including the inside of a sewn hem.
  face(a:Vector3,b:Vector3,c:Vector3) {
    if(this.flank && Math.max(a.x,b.x,c.x)>offsetX+.027/pitch)
      this.flank.face(this.edgePoint(0,a),this.edgePoint(1,b),this.edgePoint(2,c));
    const x0=Math.max(0,Math.ceil(Math.min(a.x,b.x,c.x))),x1=Math.min(width-1,Math.floor(Math.max(a.x,b.x,c.x)));
    const z0=Math.max(0,Math.ceil(Math.min(a.z,b.z,c.z))),z1=Math.min(rows-1,Math.floor(Math.max(a.z,b.z,c.z)));
    if(x1<x0 || z1<z0) return;
    const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z;
    const det=bx*cz-cx*bz;
    if(Math.abs(det)<1e-8) return;
    const sign=det<0 ? -1 : 1,edge=det*sign+.00001;
    const u=cz*sign,v=-bz*sign,r=(b.y-a.y)/Math.abs(det),s=(c.y-a.y)/Math.abs(det);
    for(let j=z0;j<=z1;j++) {
      let p=u*(x0-a.x)-cx*sign*(j-a.z),q=v*(x0-a.x)+bx*sign*(j-a.z);
      let k=j*width+x0;
      for(let x=x0;x<=x1;x++,k++,p+=u,q+=v) {
        if(p<-.00001 || q<-.00001 || p+q>edge) continue;
        const y=a.y+p*r+q*s;
        if(y>this.chart[k]!) this.chart[k]=y;
      }
    }
  }
  project(point:Vector3,include=false) {
    if(include) this.corners.push(point);
    point.applyMatrix4(this.space);
    point.x=point.x/pitch+offsetX;
    point.z=point.z/pitch+offsetZ;
    return point;
  }
  // A narrow binding can peak between texel centres. When a vertex
  // rises above the bilinear section, distribute the missing height
  // over its four neighbours using the least-norm correction. Take
  // the maximum where folds meet to make the result order independent.
  private crests() {
    const a=this.chart,b=this.buffer;
    b.fill(0);
    for(const p of this.corners) {
      const x=Math.floor(p.x),z=Math.floor(p.z);
      if(x<0 || x>=width-1 || z<0 || z>=rows-1) continue;
      const u=p.x-x,v=p.z-z,i=z*width+x;
      const w=(1-v)*(1-u),r=(1-v)*u,s=v*(1-u),t=v*u;
      const y=a[i]!*w+a[i+1]!*r+a[i+width]!*s+a[i+width+1]!*t;
      if(p.y<=y) continue;
      const scale=Math.min(.005,(p.y-y)/(w*w+r*r+s*s+t*t));
      b[i]=Math.max(b[i]!,scale*w);
      b[i+1]=Math.max(b[i+1]!,scale*r);
      b[i+width]=Math.max(b[i+width]!,scale*s);
      b[i+width+1]=Math.max(b[i+width+1]!,scale*t);
    }
    for(let i=0;i<a.length;i++) a[i]=a[i]!+b[i]!;
  }
  finish(target?:LapMap) {
    this.flank?.finish();
    // Pad the lateral silhouettes with a downhill slope. A fingertip
    // can leave the surface without encountering a vertical step.
    const a=this.chart,b=this.buffer;
    for(let j=0;j<rows;j++) {
      const first=j*width,last=first+width-1;
      for(let i=first+1;i<=last;i++) a[i]=Math.max(a[i]!,a[i-1]!-.008);
      for(let i=last-1;i>=first;i--) a[i]=Math.max(a[i]!,a[i+1]!-.008);
      for(let i=first+1;i<last;i++) b[i]=.6*a[i]!+.2*(a[i-1]!+a[i+1]!);
      b[first]=a[first]!;
      b[last]=a[last]!;
    }
    for(let i=width;i<a.length;i++) b[i]=Math.max(b[i]!,b[i-width]!-.009);
    for(let i=a.length-width-1;i>=0;i--) b[i]=Math.max(b[i]!,b[i+width]!-.009);
    for(let i=0;i<a.length;i++) {
      const y=(i<width || i>=a.length-width) ? b[i]! : .6*b[i]!+.2*(b[i-width]!+b[i+width]!);
      // Avoid averaging away the outer ridge of a convex fold. The
      // finger solve and vertex contact use the same filtered height.
      const ridge=target ? clamp(1.18*(a[i]!-y),0,.0022) : 0;
      a[i]=y+ridge;
    }
    if(!target) return;
    this.crests();
    // A pair of normalised bytes supports linear filtering without a
    // floating point texture extension. One level is 7.8 micrometres.
    const base=this.index*width*rows;
    for(let i=0;i<a.length;i++) {
      const code=clamp(Math.round((a[i]!+.128)*65535/.512),0,65535);
      const k=4*(base+i);
      target.height[k]=code>>8;
      target.height[k+1]=code & 255;
      target.height[k+2]=0;
      target.height[k+3]=255;
    }
    const sx=1/(pitch*width),sz=1/(pitch*rows*2);
    this.metric.set(sx,0,0,(offsetX+.5)/width,0,1,0,0,
      0,0,sz,(this.index*rows+offsetZ+.5)/(2*rows),0,0,0,1);
    target.surface[this.index]!.multiplyMatrices(this.metric,this.space);
  }
  // Stamp a soft contact footprint over the same section used to
  // place the pad. The penumbra widens and fades as a finger lifts.
  press(target:LapMap,point:Vector3,size:number) {
    const gap=Math.max(0,point.y-this.at(point.x,point.z));
    if(gap>=.036) return;
    const u=point.x/pitch+offsetX,v=point.z/pitch+offsetZ;
    const r=(size+.46*gap)/pitch,inv=1/(r*r);
    const strength=255*(1-MathUtils.smoothstep(gap,.0004,.036))/(1+gap/.012);
    const x0=Math.max(0,Math.ceil(u-r)),x1=Math.min(width-1,Math.floor(u+r));
    const z0=Math.max(0,Math.ceil(v-r)),z1=Math.min(rows-1,Math.floor(v+r));
    const data=target.height;
    for(let z=z0;z<=z1;z++) {
      const peak=1-inv*(v-z)**2;
      let k=4*((z+rows*this.index)*width+x0)+2;
      for(let x=x0;x<=x1;x++,k+=4) {
        const t=peak-inv*(u-x)**2;
        if(t<=0) continue;
        const s=strength*t*t;
        if(s>data[k]!) data[k]=s;
      }
    }
  }
  at(x:number,z:number) {
    const u=clamp(x/pitch+offsetX,0,width-1.00001),v=clamp(z/pitch+offsetZ,0,rows-1.00001);
    const i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j,k=i+j*width;
    const a=this.chart;
    return (1-t)*((1-s)*a[k]!+s*a[k+1]!)+t*((1-s)*a[k+width]!+s*a[k+width+1]!);
  }
}

function rasterizer(mesh:SkinnedMesh,field:Field,profile:Profile,underCloth:boolean) {
  const g=mesh.geometry,ix=g.index!,p=g.getAttribute("cutPosition")??g.getAttribute("position");
  // A free skirt can change its position at every sample. Always
  // pick candidate faces in the same, unposed pattern coordinates.
  const outfit=patterns(profile);
  const free=(mesh.name==="Lower garment" && outfit.bottom?.cut==="skirt") ||
    (mesh.name==="Upper garment" && outfit.top?.cut==="dress");
  const y0=free ? .33 : .446,y1=free ? .91 : .878,z0=free ? -.02 : .049;
  const probe=g.getAttribute("headRest")??g.getAttribute("pattern")??p;
  const leg=legEvaluator(mesh,field,profile),visible=underCloth ? ()=>true : legCoverage(mesh,profile);
  const points=new Array<Vector3|undefined>(p.count);
  const indices:number[]=[],faces:number[]=[];
  const owner=new Uint8Array(p.count);
  const {start,count}=g.drawRange;
  const end=Math.min(ix.count,start+count);
  for(let t=start;t<end;t+=3) {
    const a=ix.getX(t),b=ix.getX(t+1),c=ix.getX(t+2);
    if(Math.max(p.getY(a),p.getY(b),p.getY(c))<y0 || Math.min(p.getY(a),p.getY(b),p.getY(c))>y1) continue;
    const z=Math.max(probe.getZ(a),probe.getZ(b),probe.getZ(c));
    if(z<z0 && (!underCloth || z<.011 || Math.max(p.getY(a),p.getY(b),p.getY(c))<.614 ||
      Math.max(Math.abs(p.getX(a)),Math.abs(p.getX(b)),Math.abs(p.getX(c)))<.131)) continue;
    if(!visible(a) && !visible(b) && !visible(c)) continue;
    const side=Number(p.getX(a)+p.getX(b)+p.getX(c)<0);
    for(const i of [a,b,c]) if(!points[i]) {
      points[i]=new Vector3();
      indices.push(i);
      owner[i]=side;
    }
    faces.push(a,b,c,side);
  }
  const local=new Matrix4();
  return {start,count,draw(inverse:Matrix4,legs:LegSection[]) {
    local.multiplyMatrices(inverse,mesh.matrixWorld);
    leg.prepare();
    for(const i of indices) legs[owner[i]!]!.project(leg.pose(i,points[i]!).applyMatrix4(local),!underCloth);
    for(let i=0;i<faces.length;i+=4) {
      const side=faces[i+3]!,a=faces[i]!,b=faces[i+1]!,c=faces[i+2]!;
      if(owner[a]===side && owner[b]===side && owner[c]===side)
        legs[side]!.face(points[a]!,points[b]!,points[c]!);
    }
  }};
}

// A cloth constraint needs the complete leg even below covered regions.
// Its CPU-only pass can skip encoding and the contact texture update.
export function lapSections(skin:SkinnedMesh,field:Field,map:LapMap|undefined,profile:Profile,underCloth=false) {
  const legs=[new LegSection(0,underCloth),new LegSection(1,underCloth)];
  const joints=["Left","Right"].map(side=>({
    hip:skin.skeleton.getBoneByName(side+"UpLeg")!,knee:skin.skeleton.getBoneByName(side+"Leg")!,
  }));
  const cache=new WeakMap<SkinnedMesh["geometry"],ReturnType<typeof rasterizer>>();
  const hip=new Vector3(),knee=new Vector3();
  return (inverse:Matrix4,meshes:SkinnedMesh[])=>{
    for(let i=0;i<2;i++) {
      const joint=joints[i]!;
      knee.setFromMatrixPosition(joint.knee.matrixWorld).applyMatrix4(inverse);
      hip.setFromMatrixPosition(joint.hip.matrixWorld).applyMatrix4(inverse);
      legs[i]!.begin(knee,hip);
    }
    for(const mesh of meshes) {
      const g=mesh.geometry;
      let surface=cache.get(g);
      if(!surface || surface.start!==g.drawRange.start || surface.count!==g.drawRange.count) {
        surface=rasterizer(mesh,field,profile,underCloth);
        cache.set(g,surface);
      }
      surface.draw(inverse,legs);
    }
    for(const leg of legs) leg.finish(map);
    if(map) map.map.needsUpdate=true;
    return legs;
  };
}
