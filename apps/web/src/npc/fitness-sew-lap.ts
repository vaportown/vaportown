import { MathUtils, type BufferGeometry, type Vector3 } from "three";

// A horizontal lap may intersect the waist cylinder twice at one
// height. Rasterize its upper surface in a second chart, oblique to
// both the thigh and the trunk, to keep the overhanging hem outside.
// Samples are in the pelvis frame and include the posed fabric folds.
export function lapSurface(g:BufferGeometry,acrossLegs=false,accepts?:(id:number)=>boolean) {
  const p=g.getAttribute("cutPosition");
  const floor=acrossLegs ? .519 : .656;
  const half=acrossLegs ? .325 : .29;
  const live=new Uint8Array(p.count),ids:number[]=[],faces:number[]=[];
  const ix=g.index!.array;
  for(let i=0;i<p.count;i++) {
    if(p.getY(i)<floor || p.getY(i)>1.11 || p.getZ(i)<-.098 || Math.abs(p.getX(i))>half) continue;
    if(accepts && !accepts(i)) continue;
    live[i]=1;
    ids.push(i);
  }
  for(let i=0;i<ix.length;i+=3) {
    const a=ix[i]!,b=ix[i+1]!,c=ix[i+2]!;
    if(live[a] && live[b] && live[c]) faces.push(a,b,c);
  }
  // A waist follows the curved abdomen. An apron spans both legs,
  // so its second chart is a sheet swept along the front of the
  // thighs. Turn the sheet towards the knees as the wearer sits.
  let up=.8,forward=.6;
  const step=acrossLegs ? .006 : .0075,width=128,rows=acrossLegs ? 122 : 80;
  // Keep valid depths positive since negative samples mark air.
  const center=acrossLegs ? -.11 : .704;
  const space=new Float32Array(width*rows),height=space.slice();
  const data=new Float32Array(3*p.count);
  const col=acrossLegs ? (x:number)=>width*.5+x/.0055 :
    (x:number,h:number)=>width*(.5+Math.atan2(x,h)/(2*Math.PI));
  const level=acrossLegs ? .814 : .895;
  const row=(y:number,z:number)=>rows*.5+(up*(z-.148)-forward*(y-level))/step;
  function update(read:(id:number)=>Vector3,tilt=0) {
    if(acrossLegs) {
      up=Math.sin(tilt);
      forward=Math.cos(tilt);
    }
    height.fill(-1);
    for(const id of ids) {
      const q=read(id);
      const h=up*q.y+forward*q.z-center;
      data[id*3]=col(q.x,h);
      data[id*3+1]=row(q.y,q.z);
      data[id*3+2]=acrossLegs ? h : Math.sqrt(q.x*q.x+h*h);
    }
    for(let i=0;i<faces.length;i+=3) {
      const a=faces[i]!*3,b=faces[i+1]!*3,c=faces[i+2]!*3;
      const x=data[a]!,y=data[a+1]!,z=data[a+2]!;
      const u=data[b]!-x,v=data[b+1]!-y,w=data[b+2]!-z;
      const k=data[c]!-x,l=data[c+1]!-y,h=data[c+2]!-z;
      const det=u*l-v*k;
      if(det>=-1.e-6) continue;
      if(!acrossLegs && (Math.abs(u)>width*.5 || Math.abs(k)>width*.5)) continue;
      const x1=Math.max(0,Math.ceil(x+Math.min(0,u,k)));
      const y1=Math.max(0,Math.ceil(y+Math.min(0,v,l)));
      const x2=Math.min(width-1,x+Math.max(0,u,k));
      const y2=Math.min(rows-1,y+Math.max(0,v,l));
      for(let r=y1;r<=y2;r++) for(let j=x1;j<=x2;j++) {
        const m=((j-x)*l-(r-y)*k)/det,n=(u*(r-y)-v*(j-x))/det;
        if(m<-.00001 || n<-.00001 || m+n>1.00001) continue;
        const index=r*width+j;
        height[index]=Math.max(height[index]!,z+w*m+h*n);
      }
    }
    for(let j=width+1;j<space.length-width-1;j++) {
      const z=height[j]!;
      const a=height[j-1]!,b=height[j+1]!,c=height[j-width]!,d=height[j+width]!;
      if(z<0) space[j]=Math.max(a,b,c,d)-.011;
      else {
        const q=(a<0 ? z : a)+(b<0 ? z : b)+(c<0 ? z : c)+(d<0 ? z : d);
        space[j]=Math.max(z-.00077,.353*z+.16175*q);
      }
    }
  }
  function project(q:Vector3,clearance:number,gain:number) {
    const h=up*q.y+forward*q.z-center;
    const r=acrossLegs ? h : Math.sqrt(q.x*q.x+h*h);
    if(r<.024) return;
    const x=col(q.x,h),y=row(q.y,q.z);
    const i=Math.floor(x),j=Math.floor(y);
    if(i<1 || i>=width-2 || j<1 || j>=rows-2) return;
    const k=j*width+i;
    const a=MathUtils.lerp(space[k]!,space[k+1]!,x-i);
    const b=MathUtils.lerp(space[k+width]!,space[k+width+1]!,x-i);
    const overlap=MathUtils.lerp(a,b,y-j)+clearance-r;
    if(overlap<=0) return;
    if(acrossLegs) {
      const d=gain*Math.min(.079,overlap);
      q.y+=up*d;
      q.z+=forward*d;
      return;
    }
    const t=gain*Math.min(.042,overlap)/r;
    q.x+=q.x*t;
    q.y+=up*h*t;
    q.z+=forward*h*t;
  }
  return {update,project};
}
