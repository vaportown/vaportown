import { MathUtils, Vector2, Vector3, Vector4 } from "three";
import { scalpCenter, type Surface } from "./fitness-follicles";
import { openCrown, brimSpan, hatHeight, hatRise } from "./fitness-headwear";
import type { Groom } from "./fitness-locks";
import type { Profile } from "./roster";

const {sin,cos,PI}=Math;
const {clamp,lerp,smoothstep:smooth}=MathUtils;
const tau=2*PI;

// Front clearance for the fitted peak and top of the crown, in metres.
export function hatAllowance(p:Profile) {
  if(!p.headwear || p.surface) return 0;
  const forward=p.headwear===27 ? .023 : .001*(brimSpan(p)+13);
  return Math.max(forward,hatHeight(p));
}

// This plane is fixed in head space. The rear tie, interior band and
// pressure on the hair all use this seat through tilts and turns.
export function hatSeat(p:Profile) {
  const id=p.headwear,fit=p.hatFit;
  const low=id===3 || id===16 || id===23;
  const level=low ? -11 : id===8 ? 7 : id===6 || id===7 ? -2 : 2;
  const y=level+(fit===1 ? -9 : fit===2 ? 11 : 0);
  const pitch=(low ? .279 : .213)+(fit===4 ? .243 : 0);
  const roll=fit===3 ? .204 : id===6 ? -.113 : 0;
  return new Vector4(-roll,1,-pitch,-scalpCenter.y-y*.001+pitch*scalpCenter.z);
}

export function tieHeight(p:Profile,point:Vector3) {
  if(!p.headwear || openCrown(p.headwear)) return point;
  const plane=hatSeat(p);
  const h=-plane.w-plane.x*point.x-plane.z*point.z;
  const guard=p.headwear===23 || p.headwear===24 ? .047 : 0;
  const y=Math.min(point.y,h-guard-(p.style===2 ? .041 : .017));
  point.z+=.204*(point.y-y)-.48*guard;
  point.y=y;
  return point;
}

// Leave the roots on the scalp. As the hair feeds under the band, press
// out loft over several centimetres instead of ending every guide at
// the edge. Tails and knots use the lowered tie and keep their shape.
export function hatPressure(shape:Groom,surface:Surface,p:Profile) {
  const seat=hatSeat(p);
  const band=p.headwear===32 ? 0 : p.headwear>=29 ? p.hatTrim===1 ? .0071 : .0126 :
    openCrown(p.headwear) ? p.headwear===11 ? .044 : .021 : 0;
  const d=new Vector3(),q=new Vector3();
  for(const lock of shape.locks) {
    if(lock.kind==="tail" || lock.kind==="plait" || lock.kind==="knot") continue;
    const release=lock.kind==="fall" || lock.kind==="fringe" || lock.kind==="curl" ? -.087 : -.031;
    for(const point of lock.rest) {
      const h=point.x*seat.x+point.y+point.z*seat.z+seat.w;
      const lift=band ? 1-smooth(h,band-.004,band+.064) : 1;
      const pressure=smooth(h,release,-.002)*lift;
      if(!pressure) continue;
      d.subVectors(point,scalpCenter);
      const length=d.length();
      const a=Math.atan2(d.x,d.z),b=Math.acos(clamp(d.y/length,-1,1));
      const r=surface(a,b,0,q).distanceTo(scalpCenter);
      if(length<=r) continue;
      // Ease the free section out of the cap over an ear's height.
      const free=.0027+Math.max(0,-.002-h)*.149;
      const compressed=free*Math.tanh((length-r)/free);
      point.addScaledVector(d,pressure*(r+compressed-length)/length);
    }
  }
  const id=p.headwear;
  const drop=id===16 ? .018 : id===2 ? .024 : id===4 ? .022 : id===5 || id===19 ? .009 :
    id===25 ? .014 : id===17 ? .002 : 0;
  const width=brimSpan(p)*.001;
  const brim=new Vector2(Math.max(.001,width),drop ? drop+(p.hatBrim===4 ? width*.25 : 0) : 0);
  return {seat,band,brim};
}

// The construction chart uses millimetres around the scalp centre.
// Intersect the tilted seat with the fitted scalp in each direction.
// Average over adjacent samples to remove the mesh's facet pattern.
export function hatFrame(surface:Surface,p:Profile) {
  const seat=hatSeat(p),id=p.headwear;
  const y0=1000*(-seat.w-scalpCenter.y-seat.z*scalpCenter.z);
  const base=(x:number,z:number)=>y0-seat.x*x-seat.z*z;
  const count=96,q=new Vector3();
  const thickness=id===3 ? 8.7 : id===8 || id===9 ? 11 : id>=29 ? 3.28 : 6.8;
  const measured=Float32Array.from({length:count},(_,i)=>{
    const a=tau*i/count;
    let low=.48,high=2.418;
    for(let j=0;j<12;j++) {
      const b=(low+high)*.5;
      surface(a,b,0,q);
      if(q.x*seat.x+q.y+q.z*seat.z+seat.w>0) low=b;
      else high=b;
    }
    return 1000*Math.hypot(q.x,q.z-scalpCenter.z);
  });
  const sample=(i:number)=>measured[(i+count)%count]!;
  const contour=measured.map((r,i)=>Math.max(r-1.6,
    (sample(i-3)+sample(i+3)+3*(sample(i-2)+sample(i+2))+6*(sample(i-1)+sample(i+1))+8*r)/28));
  const radius=(a:number)=>{
    const u=a/tau*count,k=Math.floor(u);
    return thickness+lerp(contour[(k+2*count)%count]!,contour[(k+1+2*count)%count]!,u-k);
  };
  const at=(a:number,r:number,h:number)=>{
    const x=sin(a)*r,z=cos(a)*r;
    return new Vector3(x,h+base(x,z),z);
  };
  const rim=(a:number,h=0,d=0)=>at(a,radius(a)+d,h);
  const top=1000*(surface(0,0).y-scalpCenter.y);
  const arc=Array.from({length:count},(_,i)=>rim(i*tau/count).distanceTo(rim((i+1)*tau/count))).reduce((a,b)=>a+b,0);
  // Keep darts, folds and crown depressions above the edited skull.
  const clear=(v:Vector3,gap:number)=>{
    const r=v.length();
    const a=Math.atan2(v.x,v.z),b=Math.acos(clamp(v.y/r,-1,1));
    const boundary=surface(a,b,0,q).distanceTo(scalpCenter)*1000+gap;
    return r<boundary ? v.multiplyScalar(boundary/r) : v;
  };
  return {id,base,rim,at,top,radius,arc,clear,reach:brimSpan(p),rise:hatRise[id]!};
}
export type HatFrame=ReturnType<typeof hatFrame>;