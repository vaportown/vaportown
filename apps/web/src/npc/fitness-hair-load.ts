import { MathUtils, Matrix4, Vector3 } from "three";
import type { RigPath } from "./fitness-inertia";
import { headImpactGain, impactDuration, type Impact } from "./fitness-impact";
import type { Lock } from "./fitness-locks";

const gravity=9.80665;
const tau=2*Math.PI;
const {sin,cos,exp,sqrt}=Math;
const {smoothstep:smooth}=MathUtils;

export interface Bend {
  length:number;
  rate:number;
  drag:number;
  weight:number;
  lift:number;
}

export function bend(lock:Lock):Bend {
  const rest=lock.rest,k=lock.pin;
  let length=0;
  for(let i=k+1;i<rest.length;i++) length+=rest[i]!.distanceTo(rest[i-1]!);
  const radius=rest[k]!.distanceTo(rest.at(-1)!);
  const free=lock.kind==="fall" || lock.kind==="tail" || lock.kind==="plait";
  const bound=lock.kind==="knot";
  const braid=lock.kind==="plait";
  const twist=lock.kind==="curl";
  const root=lock.kind==="sweep" || lock.kind==="stubble";
  const wisp=lock.kind==="wisp";
  const l=Math.max(.005,.81*radius+.19*length);
  // Gravity gives the low mode of a hanging lock. Shorter sections
  // retain more of the bending stiffness set by the comb and the tie.
  const spring=free ? (braid ? 10 : 5.1) : bound ? 1320 : root ? 560 : twist ? 465 : wisp ? 162 : 237;
  const variation=braid ? 1 : .865+.286*lock.grain;
  const drag=(free ? (braid ? 3.9 : 3.35) : bound ? 17 : root ? 10 : twist ? 8.8 : 7.4)*variation;
  const rate=sqrt(gravity/l+spring*(lock.memory??1))*variation;
  const weight=free ? braid ? .84 : 1 : bound ? .11 : root ? .36 : twist ? .52 : wisp ? .89 : .62;
  const lift=(free ? .45 : root ? .075 : .24)*(braid ? .54 : variation);
  return {length:l,rate,drag,weight,lift};
}

// Propagate a damped oscillator under a constant load per interval.
// Solve (I - F(period)) q(0) = q(period | q(0)=0) so a seek to any
// time returns the same settled cycle, including through the loop seam.
function response(acceleration:Float64Array,out:Float32Array,offset:number,n:number,
                  period:number,rate:number,drag:number,weight:number) {
  const dt=period/n,k=rate*rate+drag*drag;
  const wave=sin(rate*dt)/rate, cosine=cos(rate*dt),fall=exp(-drag*dt);
  const xx=fall*(cosine+drag*wave),xv=fall*wave,vx=-k*xv,vv=fall*(cosine-drag*wave);
  const ax=weight*(1-xx)/k,av=-weight*vx/k;
  const a=exp(-drag*period),s=a*sin(rate*period)/rate,c=a*cos(rate*period);
  const det=1-2*c+a*a;
  for(let axis=0;axis<3;axis++) {
    let x=0,v=0;
    for(let pass=0;pass<2;pass++) {
      for(let i=axis;i<n*3;i+=3) {
        if(pass) out[offset+i]=x;
        const f=acceleration[i]!,next=xx*x+xv*v+ax*f;
        v=vx*x+vv*v+av*f;
        x=next;
      }
      const pos=x;
      x=(x*(1-c+drag*s)+v*s)/det;
      v=(v*(1-c-drag*s)-k*s*pos)/det;
    }
  }
}

export function headPath(track?:RigPath) {
  if(!track) return Array.from({length:48},()=>new Matrix4());
  const k=track.indices.get("Head");
  if(k===undefined || track.frames.length<3 || track.frames.length>1024 || !Number.isFinite(track.distance))
    throw RangeError("Invalid hair pose track");
  return track.frames.map(f=>{
    const p=f[k];
    if(!p || !p.elements.every(Number.isFinite)) throw RangeError("Invalid head transform");
    return p;
  });
}

// Evaluate the acceleration of a material point on the head, including
// angular and centripetal terms. Integrate in the moving scalp frame.
// The neutral style already includes gravity in the upright pose.
export function hairLoad(locks:Pick<Lock,"kind"|"rest"|"pin"|"wave">[],modes:Bend[],track:RigPath|undefined,period:number,wind:number) {
  if(!(period>=.6 && period<=8) || !Number.isFinite(wind) || Math.abs(wind)>16)
    throw RangeError("Invalid hair forcing");
  const matrices=headPath(track);
  const n=matrices.length,dt=period/n;
  const forward=MathUtils.clamp((track?.distance??0)/period,-6,10);
  const velocities=new Float64Array(n*3);
  const local=new Float64Array(n*3),filtered=new Float64Array(n*3);
  // A section drawn tight between the scalp and a tie does not need
  // a second simulation. Reserve response curves only for free ends.
  const offsets=new Int32Array(locks.length);
  let length=0;
  for(let k=0;k<locks.length;k++) {
    const lock=locks[k]!;
    if(lock.pin===lock.rest.length-1) {offsets[k]=-1;continue;}
    offsets[k]=length;
    length+=6*n;
  }
  const values=new Float32Array(length);
  const p=new Vector3();
  for(let k=0;k<locks.length;k++) {
    const offset=offsets[k]!;
    if(offset<0) continue;
    const lock=locks[k]!,mode=modes[k]!,rest=lock.rest;
    const braid=lock.kind==="plait";
    const point=rest[Math.round(.47*lock.pin+.53*(rest.length-1))]!;
    const a=braid ? 0 : point.x,b=point.y,z=braid ? -.112 : point.z;
    for(let i=0;i<n;i++) {
      p.set(a,b,z).applyMatrix4(matrices[i]!);
      p.toArray(velocities,i*3);
    }
    for(let j=0;j<n;j++) {
      const i=3*j,lo=(i+3*n-3)%(3*n),hi=(i+3)%(3*n);
      const m=matrices[j]!.elements;
      const gust=tau*j/n;
      const v0=wind*(1+.12*sin(2*gust)+.075*sin(5*gust+(braid ? 0 : lock.wave)));
      const vx=v0-(velocities[hi]!-velocities[lo]!)/(2*dt);
      const vy=-(velocities[hi+1]!-velocities[lo+1]!)/(2*dt);
      const vz=-forward-(velocities[hi+2]!-velocities[lo+2]!)/(2*dt);
      const drag=mode.lift*Math.min(8,sqrt(vx*vx+vy*vy+vz*vz));
      const x=(2*velocities[i]!-velocities[lo]!-velocities[hi]!)/(dt*dt);
      const y=(2*velocities[i+1]!-velocities[lo+1]!-velocities[hi+1]!)/(dt*dt);
      const h=(2*velocities[i+2]!-velocities[lo+2]!-velocities[hi+2]!)/(dt*dt);
      const f=1/sqrt(1+(x*x+y*y+h*h)/1296);
      const rx=x*f+vx*drag,ry=y*f+vy*drag-gravity,rz=h*f+vz*drag;
      local[i]=rx*m[0]+ry*m[1]+rz*m[2];
      local[i+1]=rx*m[4]+ry*m[5]+rz*m[6]+gravity;
      local[i+2]=rx*m[8]+ry*m[9]+rz*m[10];
    }
    for(let i=0;i<3*n;i++) {
      // Suppress quantisation noise while keeping the first landing peak.
      const prev=local[(i+3*n-3)%(3*n)]!,next=local[(i+3)%(3*n)]!;
      filtered[i]=.50*local[i]!+.17*prev+.33*next;
    }
    response(filtered,values,offset,n,period,mode.rate,mode.drag,mode.weight);
    response(filtered,values,offset+3*n,n,period,mode.rate*2.53,mode.drag*1.84,mode.weight);
  }
  const velocity=new Vector3();
  const dir=new Vector3();
  return (k:number,phase:number,impacts:readonly Impact[],primary:Vector3,secondary:Vector3,mix=1)=>{
    const index=(phase-Math.floor(phase))*n;
    const frame=Math.floor(index)%n,alpha=index-Math.floor(index);
    const offset=offsets[k]!;
    if(offset<0) {primary.setScalar(0);secondary.setScalar(0);return;}
    const a=offset+frame*3,b=offset+((frame+1)%n)*3;
    primary.fromArray(values,a).lerp(dir.fromArray(values,b),alpha).multiplyScalar(mix);
    secondary.fromArray(values,a+3*n).lerp(dir.fromArray(values,b+3*n),alpha).multiplyScalar(mix);
    const mode=modes[k]!;
    for(const hit of impacts) {
      if(!(hit.age>0 && hit.age<impactDuration && Number.isFinite(hit.phase+hit.velocity.lengthSq()))) continue;
      const t=hit.age;
      const m=matrices[Math.floor((hit.phase-Math.floor(hit.phase))*n)%n]!.elements;
      const {x,y,z}=hit.velocity;
      velocity.set(x*m[0]+y*m[1]+z*m[2],x*m[4]+y*m[5]+z*m[6],x*m[8]+y*m[9]+z*m[10]);
      const gain=mode.weight*headImpactGain(hit)*(1-smooth(t,impactDuration-.28,impactDuration));
      primary.addScaledVector(velocity,gain*exp(-t*mode.drag)*sin(t*mode.rate)/mode.rate);
      secondary.addScaledVector(velocity,gain*exp(-1.84*t*mode.drag)*sin(2.53*t*mode.rate)/(2.53*mode.rate));
    }
  };
}
