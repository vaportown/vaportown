import { Vector3 } from "three";

export type Mode={omega:number;decay:number};

// Free motion for x'' + 2*decay*x' + (omega² + decay²)*x = 0.
// omega is the damped angular frequency. State is [position, velocity].
function transition({omega,decay}:Mode,t:number) {
  const e=Math.exp(-decay*t), c=e*Math.cos(omega*t), s=e*Math.sin(omega*t)/omega;
  return {xx:c+decay*s,xv:s,vx:-(omega*omega+decay*decay)*s,vv:c-decay*s};
}

// Solve the repeating boundary condition once. On each interval the load
// is linear. A linear particular solution plus the free motion above gives
// the exact response to that interpolant, even between recorded poses.
export function periodicSpring(load:Vector3[],mode:Mode,duration:number) {
  const {omega,decay}=mode;
  if(load.length<2 || !(duration>=.6 && duration<=6 && omega>0 && decay>0) ||
    !Number.isFinite(omega+decay) || !load.every(v=>Number.isFinite(v.x+v.y+v.z)))
    throw RangeError("Invalid spring track");
  const n=load.length,dt=duration/n,k=omega*omega+decay*decay;
  const step=transition(mode,dt),loop=transition(mode,duration);
  const det=(1-loop.xx)*(1-loop.vv)-loop.xv*loop.vx;
  if(!(det>1e-12)) throw RangeError("Unresolved spring period");
  const samples=load.map((a,i)=>{
    const slope=load[(i+1)%n]!.clone().sub(a).divideScalar(k*dt);
    const start=a.clone().addScaledVector(slope,-2*decay).divideScalar(k);
    return {slope,start,x:new Vector3(),v:new Vector3()};
  });
  const x=new Vector3(),v=new Vector3();
  function integrate() {
    for(const s of samples) {
      s.x.copy(x).sub(s.start);
      s.v.copy(v).sub(s.slope);
      x.copy(s.start).addScaledVector(s.slope,dt).addScaledVector(s.x,step.xx).addScaledVector(s.v,step.xv);
      v.copy(s.slope).addScaledVector(s.x,step.vx).addScaledVector(s.v,step.vv);
    }
  }
  integrate();
  // (I - F(T)) state(0) = state(T | initial state = 0).
  const end=x.clone();
  x.multiplyScalar(1-loop.vv).addScaledVector(v,loop.xv).divideScalar(det);
  v.multiplyScalar(1-loop.xx).addScaledVector(end,loop.vx).divideScalar(det);
  integrate();
  return (phase:number,out:Vector3)=>{
    const t=Number.isFinite(phase) ? (phase-Math.floor(phase))*n : 0;
    const sample=samples[Math.floor(t)%n]!,tau=(t-Math.floor(t))*dt;
    const e=Math.exp(-decay*tau),s=e*Math.sin(omega*tau)/omega;
    return out.copy(sample.start).addScaledVector(sample.slope,tau)
      .addScaledVector(sample.x,e*Math.cos(omega*tau)+decay*s).addScaledVector(sample.v,s);
  };
}

// The captured transforms contain quantization and small IK adjustments.
// Smooth over a short interval in seconds, then attenuate isolated spikes
// continuously. Gravity is relative to the already loaded standing shape.
export function smoothedDrive(path:Vector3[],duration:number) {
  const n=path.length;
  if(n!==96 || !(duration>=.6 && duration<=6))
    throw RangeError("Invalid drive samples");
  const dt=duration/n;
  const drive=path.map((p,i)=>p.clone().multiplyScalar(2)
    .sub(path[(i+1)%n]!).sub(path[(i+n-1)%n]!).divideScalar(dt*dt));
  const sigma=Math.max(.56,.014/dt),radius=Math.ceil(3*sigma);
  const weights=Array.from({length:radius*2+1},(_,i)=>Math.exp(-.5*((i-radius)/sigma)**2));
  const weight=weights.reduce((a,b)=>a+b);
  return drive.map((_,i)=>{
    const load=new Vector3();
    for(let j=0;j<weights.length;j++) load.addScaledVector(drive[(i+j-radius+n)%n]!,weights[j]!/weight);
    return load;
  });
}

export function physicalLoad(load:Vector3,scale?:Vector3) {
  if(scale) load.multiply(scale);
  return load.divideScalar(Math.sqrt(1+load.lengthSq()/(34*34)));
}

export function baseLoad(path:Vector3[],duration:number,gravity?:Vector3[],scale?:Vector3) {
  if(gravity && gravity.length!==path.length) throw RangeError("Invalid drive samples");
  return smoothedDrive(path,duration).map((load,i)=>{
    physicalLoad(load,scale);
    if(gravity) load.add(gravity[i]!);
    return scale ? load.divide(scale) : load;
  });
}
