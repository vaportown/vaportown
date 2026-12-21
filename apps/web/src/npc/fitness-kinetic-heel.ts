import { cycleSeconds } from "./fitness-motion";

// Begin transferring weight before the heel lifts. The desired sagittal
// pressure location p follows a cosine ramp from the rear to the ball
// of the foot. The point-mass model p = z - h z''/g gives a periodic
// trajectory for the center z, with no pose history needed on a seek.
// Nominal centroid height h is one rig metre. The timing and distances
// are animation parameters. For the preparatory phase see PMID 15045509.
const preload=.154,forefoot=.161,distance=.13;
const sinc=(x:number)=>Math.abs(x)<1e-8 ? 1 : Math.sin(x)/x;
const harmonics=Array.from({length:12},(_,i)=>{
  const n=2*Math.PI*(i+1),x=n*preload;
  const weight=sinc(x)+.5*(sinc(x-Math.PI)+sinc(x+Math.PI));
  return -2*distance*preload*weight/(1+(n/cycleSeconds)**2/9.80665);
});

export function heelBalance(phase:number,amplitude:number,toe:{y:number;z:number}) {
  const t=phase-Math.floor(phase),u=Math.min(t,1-t);
  let center=forefoot-distance*preload;
  for(let i=0;i<harmonics.length;i++) center+=harmonics[i]!*Math.cos(2*Math.PI*(i+1)*u);
  const swing=Math.max(0,u-preload)/(.5-preload);
  const roll=.46*amplitude*Math.sin(Math.PI*.5*swing)**3;
  const advance=toe.z*(1-Math.cos(roll))-toe.y*Math.sin(roll);
  // The fitted stance centers project 36 to 47 mm ahead of the origin.
  // The leg and spine rotations advance the centroid by about .78 m/rad.
  const tilt=(center-.041-advance)*Math.min(amplitude/.86,1)/.78;
  return {roll,tilt};
}
