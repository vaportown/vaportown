import * as T from "three";
import { shoeLast, seatFoot, type ShoeLast } from "./fitness-sole-last";
import { pumpOpening } from "./fitness-sole-pump";
import type { Profile } from "./roster";

const {smoothstep:smooth,lerp}=T.MathUtils;

// The working coordinates follow the side-independent last. Reapply
// the arch after the contact solver has written the neutral foot,
// before interpolating nail plates from the deformed triangles.
export function heelSeat(g:T.BufferGeometry,free:(i:number)=>boolean) {
  const v=new T.Vector3();
  const pos=g.getAttribute("position"),ref=g.getAttribute("headRest");
  return (drop:number,last?:ShoeLast)=>{
    const rim=last && !last.open ? pumpOpening(last) : undefined;
    for(let i=0;i<pos.count;i++) {
      if(!free(i) || ref.getY(i)>.111) continue;
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      v.set(Math.abs(x)*1000-196,y*1000,z*1000);
      if(rim) {
        // Press the edges into the vamp without flattening the
        // visible tendons or drawing the ankle into the heel cup.
        fitRim(v,rim);
        const side=1-smooth(y,.024,.059);
        const toe=smooth(z,.111,.164);
        const tip=smooth(z,.145,.204);
        v.x=lerp(v.x,3.14+(.827-.204*tip)*(v.x-3.14),side);
        v.y=lerp(v.y,Math.min(v.y,62-27*toe-11*tip),smooth(z,.091,.116));
      }
      seatFoot(v,drop);
      pos.setXYZ(i,Math.sign(x)*(.196+v.x*.001),v.y*.001,v.z*.001);
    }
    pos.needsUpdate=true;
  };
}

// Use the same graded edge as the upper. Ease the instep in above the
// rolled trim, including on the long lateral side of a pointed toe.
function fitRim(v:T.Vector3,edge:T.Vector3[]) {
  const dx=v.x-4.1,dz=v.z-53;
  const length=Math.hypot(dx,dz);
  if(length<1) return;
  let crossing=Infinity,h=0;
  for(let i=1;i<edge.length;i++) {
    const a=edge[i-1]!,b=edge[i]!;
    const u=a.x-4.1,w=a.z-53;
    const x=b.x-a.x,z=b.z-a.z;
    const d=dx*z-dz*x;
    if(Math.abs(d)<1.e-7) continue;
    const t=(u*dz-w*dx)/d;
    if(t<0 || t>1) continue;
    const r=(u*z-w*x)/d;
    if(r<=0 || r>=crossing) continue;
    crossing=r;
    h=lerp(a.y,b.y,t);
  }
  if(crossing===Infinity) return;
  const reach=Math.max(.1,crossing-3.27/length);
  const pinch=1-smooth(v.y-h,4.14,25.7);
  const scale=lerp(1,Math.min(1,reach),pinch);
  v.x=4.1+scale*dx;
  v.z=53+scale*dz;
}

// A low collar compresses the foot below its rolled lining. The
// instep on the bare scan extends beyond a tightened shoe during
// plantar flexion, especially on the medial side of a low cut.
export function insideLast(source:T.BufferGeometry,free:(i:number)=>boolean) {
  const fit=source.clone();
  const pos=fit.getAttribute("position"),rest=source.getAttribute("position");
  const normal=fit.getAttribute("normal"),ref=source.getAttribute("normal");
  const seat=heelSeat(fit,free);
  return (p:Profile)=>{
    pos.array.set(rest.array);
    const last=shoeLast(p);
    if(last.flat || last.raised) seat(last.drop,last);
    else for(let i=0;i<pos.count;i++) {
      const y=pos.getY(i);
      if(!free(i) || y<.026 || y>.111) continue;
      const x=pos.getX(i),z=pos.getZ(i);
      const cx=p.sex ? .201 : .197;
      const cz=p.sex ? .027 : .021;
      const dx=Math.abs(x)-cx,dz=z-cz;
      const a=dx/.0289,b=dz/.0427;
      const press=1-smooth(y,.071,.098);
      const scale=lerp(1,Math.min(1,.986/Math.max(.01,Math.hypot(a,b))),press);
      pos.setXYZ(i,Math.sign(x)*(cx+dx*scale),y,cz+dz*scale);
    }
    fit.computeVertexNormals();
    const v=new T.Vector3(),n=new T.Vector3();
    for(let i=0;i<pos.count;i++) {
      const y=pos.getY(i);
      if(free(i) && y<.079) continue;
      n.fromBufferAttribute(normal,i).lerp(v.fromBufferAttribute(ref,i),free(i) ? smooth(y,.079,.097) : 1).normalize();
      normal.setXYZ(i,n.x,n.y,n.z);
    }
    pos.needsUpdate=normal.needsUpdate=true;
    if(source.hasAttribute("covered")) fit.setAttribute("covered",source.getAttribute("covered"));
    return fit;
  };
}