export { fabrics } from "./fitness-fabric-presets";

export const cycleSeconds=3.2;
export const running=(motion:string)=>motion==="run" || motion==="sprint";
export const walking=(motion:string)=>motion==="walk" || motion==="brisk" || motion==="backwards";

// Steady-state response of a driven, damped spring. Use the playback
// cycle as playback so seeking does not depend on frame history.
export function hemTravel(motion:string,phase:number,flex:number,duration=cycleSeconds) {
  const walk=walking(motion);
  const drive=walk ? .009 : motion==="pulse" ? .007 :
    ["squat","raise","calf","cat"].includes(motion) ? .005 : 0;
  if(!(duration>=1 && duration<=6) || !drive || !Number.isFinite(phase) || !(flex>0 && flex<=2)) return 0;
  const cycles=walk || motion==="pulse" ? 2 : 1;
  const omega=cycles*2*Math.PI/duration;
  const ratio=omega*Math.sqrt(flex)/6;
  const stiffness=1-ratio*ratio,damping=.86*ratio;
  const lag=Math.atan2(damping,stiffness);
  return Math.max(-.025,Math.min(.025,drive*flex*Math.sin(cycles*2*Math.PI*phase-lag)/Math.hypot(stiffness,damping)));
}

// Time here is the elapsed performance in seconds. It keeps advancing
// across gait loops. Both eyes settle on a target between short saccades.
// Design reference: Lee, Badler, and Badler, Eyes Alive (SIGGRAPH 2002).
const ramp=(t:number,start:number,end:number)=>{
  const v=Math.min(1,Math.max(0,(t-start)/(end-start)));
  return v*v*(3-2*v);
};

export function eyePose(seconds:number,gaze:number,seed:number) {
  if(gaze===1) return {blink:0,horizontal:0,vertical:0};
  const time=Number.isFinite(seconds) ? seconds : 0;
  const interval=12.3+.23*(seed%8), offset=.126*(seed%11);
  const t=(time+offset)-interval*Math.floor((time+offset)/interval);
  const ease=(a:number,b:number)=>ramp(t,a,b);
  const close=(at:number)=>ease(at-.079,at)*(1-ease(at+.028,at+.171));
  const blink=close(1.91)+close(6.38)+close(interval-1.06);
  if(gaze===2 || gaze===3) return {blink,horizontal:gaze===2 ? .45 : -.45,vertical:0};
  const fixation=(a:number,b:number)=>ease(a,a+.045)-ease(b,b+.052);
  const side=seed%2 ? 1 : -1;
  const horizontal=side*(.078*fixation(.53,.95)-.17*fixation(1.91,2.79)+
    .056*fixation(3.21,3.92)+.021*fixation(4.3,4.47)+.24*fixation(5.51,6.34)-
    .09*fixation(7.94,8.52)+.056*fixation(9.18,9.7)-.11*fixation(interval-1.08,interval-.36));
  const vertical=.017*fixation(.53,1.05)-.086*fixation(1.92,2.91)+
    .037*fixation(4.04,4.29)-.047*fixation(6.4,7.16)+.031*fixation(8.81,9.38);
  return {blink,horizontal,vertical};
}

// A silent conversation gesture. The recording has no facial capture
// or audio. Smoothly interpolate lip targets through two short phrases.
const shapes=[
  [0,0,0,0],[.064,.16,0,.14],[.104,.65,0,.36],[.14,.12,0,.14],
  [.18,.47,.55,0],[.212,.27,.7,0],[.263,.82,0,.21],[.302,.13,0,.36],
  [.335,.32,0,.41],[.375,.04,0,0],[.45,0,0,0],[.508,.59,.18,0],
  [.543,.24,.5,0],[.592,.76,0,.26],[.63,.35,.45,0],[.654,.11,.68,0],
  [.697,.88,0,.39],[.73,.05,0,0],[.775,.43,.11,0],[.808,.18,.27,0],
  [.859,.42,0,.53],[.91,0,0,0],[1,0,0,0],
] as const;
export function articulation(phase:number) {
  const t=Number.isFinite(phase) ? phase-Math.floor(phase) : 0;
  let i=1;
  while(i<shapes.length-1 && shapes[i]![0]<t) i++;
  const a=shapes[i-1]!,b=shapes[i]!;
  const weight=ramp(t,a[0],b[0]);
  const sample=(j:1|2|3)=>a[j]+(b[j]-a[j])*weight;
  return {open:sample(1),round:sample(2),wide:sample(3)};
}
