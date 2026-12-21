import { patellaSpan } from "./fitness-knee-light";
import { MathUtils, Matrix4, type Vector3, type BufferGeometry, type Skeleton } from "three";

// Moving least squares surface of the posed wearer. Each vertex votes for
// a tangent plane. Smooth compact weights keep the projection continuous
// as the nearest triangle and the active neighbourhood change.
export function contactSurface(g:BufferGeometry,skeleton:Skeleton,low:number,high:number,trackKnee=false) {
  const p=g.getAttribute("position"),ix=g.index!;
  const bones=g.getAttribute("skinIndex"),weights=g.getAttribute("skinWeight");
  const keep=(i:number)=>p.getY(i)>=low && p.getY(i)<=high;
  const incident:number[]=[],active=new Set<number>();
  for(let i=0;i<ix.count;i+=3) {
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2);
    if(keep(a) || keep(b) || keep(c)) {
      incident.push(a,b,c);
      active.add(a);active.add(b);active.add(c);
    }
  }
  // Only the requested band and its incident faces need to be posed.
  // Pack those samples together so every bucket follows offsets into
  // the same array of point, unit normal pairs.
  const ids=Uint32Array.from(active),rank=new Uint32Array(p.count);
  const matrices=new Map<number,Matrix4>();
  const palette:Array<Matrix4["elements"]>=[];
  const coefficients=new Float64Array(4*ids.length);
  for(let j=0;j<ids.length;j++) {
    const i=ids[j]!;
    rank[i]=6*j;
    for(let k=0;k<4;k++) {
      const w=weights.getComponent(i,k);
      if(w<=0) continue;
      const id=bones.getComponent(i,k);
      if(!matrices.has(id)) matrices.set(id,new Matrix4());
      palette[4*j+k]=matrices.get(id)!.elements;
      coefficients[4*j+k]=w;
    }
  }
  // Match the patella arc used by contourShader. Linear skinning alone
  // flattens the front of the knee under a deep fold. Share the rotation
  // of each bone pair across all points on its curved surface.
  type Bend={u:Matrix4["elements"];v:Matrix4["elements"];angle:number;ratio:number;inverse:number};
  const arcs=new Map<number,Bend>();
  const tracks:{arc:Bend;span:number;center:number}[]=[];
  const smooth=MathUtils.smoothstep;
  if(trackKnee) for(let j=0;j<ids.length;j++) {
    const id=ids[j]!,y=p.getY(id),z=p.getZ(id);
    const radius=patellaSpan(z);
    if(y<=.355 || y>=.672 || !radius || !coefficients[4*j] || !coefficients[4*j+1]) continue;
    const key=skeleton.bones.length*bones.getX(id)+bones.getY(id);
    if(!arcs.has(key)) arcs.set(key,{u:palette[4*j]!,v:palette[4*j+1]!,angle:0,ratio:0,inverse:0});
    const a=(y-.515)/.055,b=(Math.abs(p.getX(id))-.136)/.042;
    const span=(1-smooth(Math.abs(y-.514),.127,.154))*radius;
    tracks[j]={arc:arcs.get(key)!,span,center:.62*Math.exp(-a*a-b*b)};
  }
  const faces=Uint32Array.from(incident,i=>rank[i]!);
  const samples=new Float64Array(6*ids.length);
  const width=.058,width2=width*width;
  const buckets=new Int32Array(32*32*32).fill(-1);
  const hash=(x:number,y:number,z:number)=>(x&31)+((y&31)<<5)+((z&31)<<10);
  const next=new Int32Array(samples.length);
  function update(inverse:Matrix4) {
    for(const [i,m] of matrices) m.multiplyMatrices(inverse,skeleton.bones[i]!.matrixWorld).multiply(skeleton.boneInverses[i]!);
    for(const arc of arcs.values()) {
      const {u,v}=arc;
      const length=Math.hypot(u[8],u[9],u[10])*Math.hypot(v[8],v[9],v[10]);
      const cosine=(u[8]*v[8]+u[9]*v[9]+u[10]*v[10])/Math.max(length,1.e-8);
      arc.angle=Math.acos(MathUtils.clamp(cosine,-.99999,.99999));
      arc.ratio=.45+.19*smooth(arc.angle,.48,1.58);
      arc.inverse=1/Math.sin(arc.angle);
    }
    buckets.fill(-1);
    for(let j=0;j<ids.length;j++) {
      const id=ids[j]!,x=p.getX(id),y=p.getY(id),z=p.getZ(id);
      let a=0,b=0,c=0;
      for(let k=4*j;k<4*j+4;k++) {
        const w=coefficients[k]!;
        if(!w) continue;
        const m=palette[k]!;
        a+=w*(m[0]*x+m[4]*y+m[8]*z+m[12]);
        b+=w*(m[1]*x+m[5]*y+m[9]*z+m[13]);
        c+=w*(m[2]*x+m[6]*y+m[10]*z+m[14]);
      }
      const track=tracks[j];
      if(track) {
        const {arc:{u,v,angle,ratio,inverse},span,center}=track;
        const upper=coefficients[4*j]!,lower=coefficients[4*j+1]!;
        const t=MathUtils.clamp(lower+center*(ratio-.5),0,1);
        const du=span*(Math.sin((1-t)*angle)*inverse-upper);
        const dv=span*(Math.sin(t*angle)*inverse-lower);
        a+=du*u[8]+dv*v[8];
        b+=du*u[9]+dv*v[9];
        c+=du*u[10]+dv*v[10];
      }
      const i=j*6;
      samples[i]=a;samples[i+1]=b;samples[i+2]=c;
      samples[i+3]=samples[i+4]=samples[i+5]=0;
      const key=hash(Math.floor(a/width),Math.floor(b/width),Math.floor(c/width));
      next[i]=buckets[key]!;
      buckets[key]=i;
    }
    for(let j=0;j<faces.length;j+=3) {
      const a=faces[j]!,b=faces[j+1]!,c=faces[j+2]!;
      const x=samples[b]!-samples[a]!,y=samples[b+1]!-samples[a+1]!,z=samples[b+2]!-samples[a+2]!;
      const u=samples[c]!-samples[a]!,v=samples[c+1]!-samples[a+1]!,w=samples[c+2]!-samples[a+2]!;
      const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
      for(let k=j;k<j+3;k++) {
        const i=faces[k]!+3;
        samples[i]=samples[i]!+nx;
        samples[i+1]=samples[i+1]!+ny;
        samples[i+2]=samples[i+2]!+nz;
      }
    }
    for(let i=3;i<samples.length;i+=6) {
      const x=samples[i]!,y=samples[i+1]!,z=samples[i+2]!;
      const scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
      samples[i]=x*scale;samples[i+1]=y*scale;samples[i+2]=z*scale;
    }
  }
  function project(point:Vector3,clearance:number,amount=1) {
    const x=point.x,y=point.y,z=point.z;
    const u=Math.floor(x/width),v=Math.floor(y/width),w=Math.floor(z/width);
    const rx=x-u*width,ry=y-v*width,rz=z-w*width;
    let total=0,d=0,nx=0,ny=0,nz=0;
    for(let dx=-1;dx<=1;dx++) {
      const ax=dx<0 ? rx*rx : dx>0 ? (width-rx)**2 : 0;
      for(let dy=-1;dy<=1;dy++) {
        const ay=ax+(dy<0 ? ry*ry : dy>0 ? (width-ry)**2 : 0);
        if(ay>=width2) continue;
        for(let dz=-1;dz<=1;dz++) {
          const az=ay+(dz<0 ? rz*rz : dz>0 ? (width-rz)**2 : 0);
          if(az>=width2) continue;
          for(let i=buckets[hash(u+dx,v+dy,w+dz)]!;i>=0;i=next[i]!) {
            const xx=x-samples[i]!,yy=y-samples[i+1]!,zz=z-samples[i+2]!;
            const h=1-(xx*xx+yy*yy+zz*zz)/width2;
            if(h<=0) continue;
            const a=samples[i+3]!,b=samples[i+4]!,c=samples[i+5]!,k=h*h*h*h;
            total+=k;
            nx+=k*a;ny+=k*b;nz+=k*c;
            d+=k*(xx*a+yy*b+zz*c);
          }
        }
      }
    }
    const r=nx*nx+ny*ny+nz*nz;
    if(r<.1*total*total || total<.00001) return;
    const push=clearance-d/total;
    if(push<=0) return;
    const f=amount*Math.min(.047,push)*Math.min(1,total/.002)/Math.sqrt(r);
    point.x+=nx*f;
    point.y+=ny*f;
    point.z+=nz*f;
  }
  return {update,project};
}
