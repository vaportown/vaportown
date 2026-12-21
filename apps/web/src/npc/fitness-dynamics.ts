import { Vector3 } from "three";
import type { Mode } from "./fitness-oscillator";

type Region={primary:Mode;compression:Mode;axis:"y"|"z";gain:number;share:number;limit:number};
const stiffness=(m:Mode)=>m.omega*m.omega+m.decay*m.decay;

// A short-range isotropic spring in parallel with a stiffer normal mode.
// As the region stretches, radial stiffness and damping rise together.
// Strain-dependent stiffness is motivated by PMID 37276651. The coefficients
// below are design parameters for this reduced model, not measured tissue.
export function tissueStep(region:Region,h:number) {
  const {primary,compression,axis,limit,gain,share}=region;
  const k=stiffness(primary);
  const linear=new Vector3(k,k,k),drag=new Vector3().setScalar(primary.decay);
  linear[axis]=stiffness(compression);
  drag[axis]=compression.decay;
  const scale=(1-share)*gain/limit;
  const hardening=1.6*k*scale*scale,viscosity=.38*Math.sqrt(k)*scale*scale;
  const q=h*h*.25;
  const ax=1+h*drag.x,ay=1+h*drag.y,az=1+h*drag.z;
  const bx=ax+q*linear.x,by=ay+q*linear.y,bz=az+q*linear.z;
  const a=h*viscosity,b=a+q*hardening;
  // Active recruitment adds an isotropic spring and parallel damper
  // to the slow mode. Freeze the fraction at the step midpoint. For
  // fixed recruitment the same discrete energy balance still holds.
  const brake=.5*h*Math.sqrt(k),bias=brake+q*k;
  return {
    linear,drag,hardening,viscosity,brake,bias,
    // Integrate q' = v and v' = load - grad V - 2 D v at the midpoint.
    // Use the discrete gradient of V = q.Kq/2 + hardening*|q|^4/4:
    // Newton only has to solve for u = (|q0|² + |q1|²)/2. This makes the
    // change in energy equal to external work minus damping on each step.
    advance(x:Vector3,v:Vector3,load:Vector3,active=0) {
      const x0=x.x,y0=x.y,z0=x.z;
      const tx=.5*h*v.x+q*load.x,ty=.5*h*v.y+q*load.y,tz=.5*h*v.z+q*load.z;
      const r0=x.lengthSq();
      let u=(x0+tx)**2+(y0+ty)**2+(z0+tz)**2;
      let X=0,Y=0,Z=0;
      for(let i=0;i<6;i++) {
        const t=a*u+brake*active,w=b*u+bias*active;
        const mx=((ax+t)*x0+tx)/(bx+w),my=((ay+t)*y0+ty)/(by+w),mz=((az+t)*z0+tz)/(bz+w);
        X=2*mx-x0;
        Y=2*my-y0;
        Z=2*mz-z0;
        const f=u-.5*(r0+X*X+Y*Y+Z*Z);
        if(Math.abs(f)<1e-15+1e-10*u) break;
        const slope=X*(a*x0-b*mx)/(bx+w)+Y*(a*y0-b*my)/(by+w)+Z*(a*z0-b*mz)/(bz+w);
        u=Math.max(0,u-f/(1-2*slope));
      }
      v.set(2*(X-x0)/h-v.x,2*(Y-y0)/h-v.y,2*(Z-z0)/h-v.z);
      x.set(X,Y,Z);
    },
  };
}

// Neighboring attachment sites can exchange force through a continuous
// fitted panel. Work in the material frame of each site so a rigid
// rotation of the torso or a knee bend does not stretch the panel.
// The spring and dashpot act only on differential motion. The free
// response to a common displacement is unchanged.
export type Tie={linear:Vector3;drag:Vector3};
const dimensions=["x","y","z"] as const;
export function coupledStep(region:Region,h:number,tie:Tie) {
  const law=tissueStep(region,h);
  const q=h*h*.25,a=h*law.viscosity,b=a+q*law.hardening;
  const rows=dimensions.map(key=>{
    const start=1+h*law.drag[key],shear=h*tie.drag[key];
    const cross=shear+q*tie.linear[key];
    return {key,start,base:start+q*law.linear[key]+cross,cross,shear};
  });
  const u=new Vector3(),w=new Vector3(),L=new Vector3(),R=new Vector3();
  return {
    ...law,
    // Eliminate the velocities in both midpoint equations. For fixed
    // strains on left and right, each axis is a 2 by 2 symmetric solve.
    // Its analytic derivative leaves a two-variable Newton iteration.
    advance(l:Vector3,vl:Vector3,r:Vector3,vr:Vector3,fl:Vector3,fr:Vector3,left=0,right=0) {
      u.copy(vl).multiplyScalar(.5*h).addScaledVector(fl,q);
      w.copy(vr).multiplyScalar(.5*h).addScaledVector(fr,q);
      let s=L.addVectors(l,u).lengthSq(),t=R.addVectors(r,w).lengthSq();
      const dl=law.brake*left,dr=law.brake*right,kl=law.bias*left,kr=law.bias*right;
      const l0=l.lengthSq(),r0=r.lengthSq();
      for(let i=0;i<7;i++) {
        let ll=1,lr=0,rl=0,rr=1;
        for(const {key,start,base,cross,shear} of rows) {
          const x=l[key],y=r[key],shift=shear*(x-y);
          const p=(start+a*s+dl)*x+u[key]+shift;
          const z=(start+a*t+dr)*y+w[key]-shift;
          const A=base+b*s+kl,B=base+b*t+kr;
          const det=A*B-cross*cross;
          const m=(B*p+cross*z)/det,n=(A*z+cross*p)/det;
          const X=L[key]=2*m-x,Y=R[key]=2*n-y;
          const left=2*(a*x-b*m)/det,right=2*(a*y-b*n)/det;
          ll-=X*B*left;
          lr-=X*cross*right;
          rl-=Y*cross*left;
          rr-=Y*A*right;
        }
        const f=s-.5*(l0+L.lengthSq()),g=t-.5*(r0+R.lengthSq());
        if(Math.max(Math.abs(f),Math.abs(g))<1e-15+1e-10*(s+t)) break;
        const det=ll*rr-lr*rl;
        s=Math.max(0,s-(rr*f-lr*g)/det);
        t=Math.max(0,t-(ll*g-rl*f)/det);
      }
      vl.negate().addScaledVector(u.subVectors(L,l),2/h);
      vr.negate().addScaledVector(w.subVectors(R,r),2/h);
      l.copy(L);
      r.copy(R);
    },
  };
}

// Solve the damped limit cycle once per edited motion. Retaining both
// position and velocity makes backward seeks and looped playback agree.
type Sample={x:Vector3;v:Vector3};
function curve(samples:Sample[],dt:number) {
  const n=samples.length;
  return (phase:number,out:Vector3)=>{
    const t=Number.isFinite(phase) ? (phase-Math.floor(phase))*n : 0;
    const j=Math.floor(t),a=samples[j%n]!,b=samples[(j+1)%n]!,u=t-j,w=1-u;
    return out.copy(a.x).multiplyScalar(w*w*(1+2*u)).addScaledVector(b.x,u*u*(1+2*w))
      .addScaledVector(a.v,dt*u*w*w).addScaledVector(b.v,-dt*u*u*w);
  };
}

function cycle(loads:Vector3[][],region:Region,duration:number,tie?:Tie,left?:number[],right?:number[]) {
  const n=loads[0]!.length;
  if(n<2 || !(duration>=.6 && duration<=6) ||
    [left,right].some(active=>active && (active.length!==n || !active.every(x=>x>=0 && x<=1))) ||
    !loads.every(load=>load.length===n && load.every(a=>Number.isFinite(a.x+a.y+a.z))))
    throw RangeError("Invalid tissue load");
  const timing=stiffness(region.compression);
  const rate=Math.sqrt((left || right ? 1.46 : 1)*timing+(tie ? 2*Math.max(tie.linear.x,tie.linear.y,tie.linear.z) : 0));
  const count=Math.max(1,Math.ceil(duration*rate/(.19*n)));
  const h=duration/(n*count),dt=duration/n;
  const tracks=loads.map(load=>({
    load,x:new Vector3(),v:new Vector3(),f:new Vector3(),
    samples:load.map(()=>({x:new Vector3(),v:new Vector3()})),
  }));
  const a=tracks[0]!,b=tracks[1];
  const single=tissueStep(region,h);
  const pair=tie && coupledStep(region,h,tie);
  for(let pass=0;pass<14;pass++) {
    for(let i=0;i<n;i++) {
      for(const {samples,x,v} of tracks) {
        samples[i]!.x.copy(x);
        samples[i]!.v.copy(v);
      }
      for(let j=0;j<count;j++) {
        const u=(j+.5)/count;
        const l=left ? (1-u)*left[i]!+u*left[(i+1)%n]! : 0;
        const r=right ? (1-u)*right[i]!+u*right[(i+1)%n]! : 0;
        for(const {f,load} of tracks) f.lerpVectors(load[i]!,load[(i+1)%n]!,u);
        if(pair && b) pair.advance(a.x,a.v,b.x,b.v,a.f,b.f,l,r);
        else single.advance(a.x,a.v,a.f,l);
      }
    }
    if(tracks.every(({x,v,samples})=>{
      const start=samples[0]!;
      return x.distanceToSquared(start.x)+v.distanceToSquared(start.v)/(rate*rate)<1e-20;
    })) break;
  }
  return tracks.map(t=>curve(t.samples,dt));
}

export function periodicTissue(load:Vector3[],region:Region,duration:number,active?:number[]) {
  return cycle([load],region,duration,undefined,active)[0]!;
}

export function periodicPair(a:Vector3[],b:Vector3[],region:Region,tie:Tie,duration:number,left?:number[],right?:number[]) {
  return cycle([a,b],region,duration,tie,left,right);
}
