import { Vector3 } from "three";
import { hairLoad } from "./fitness-hair-load";
import type { RigPath } from "./fitness-inertia";
import type { Impact } from "./fitness-impact";
import type { TransitionTissue } from "./fitness-kinetic-transition";

// A tassel and a ribbon have a bound end on the head and a free tip,
// like a tied lock. Resolve gravity, drag, and inertia in the same
// moving frame, with a shorter and more strongly damped second mode.
function curve(id:number,fabric:number,path:RigPath,period:number,wind:number) {
  const tassel=id===21,bonnet=id===22;
  const point=tassel ? new Vector3(-.096,1.729,.091) :
    bonnet ? new Vector3(0,1.549,.152) : new Vector3(-.055,1.607,-.093);
  const length=tassel ? .076 : bonnet ? .091 : .061;
  const weight=fabric===7 || fabric===8 ? .13 : fabric===2 || fabric===5 ? .49 : .862;
  const mode={length,rate:Math.sqrt(9.80665/length+47.5),drag:tassel ? 5.39 : 6.73,
    weight,lift:tassel ? .137 : fabric===6 ? .372 : .271};
  const rest=[point.clone().setY(point.y+.44*length),point,point.clone().setY(point.y-.56*length)];
  const force=hairLoad([{rest,pin:0,wave:.474,kind:"fall"}],[mode],path,period,wind);
  const high=new Vector3();
  const sample=(phase:number,hits:readonly Impact[],out:Vector3)=>{
    force(0,phase,hits,out,high);
    out.addScaledVector(high,.713).divideScalar(length);
    out.y=Math.min(-.414,out.y-1);
    // The tie rests against a firm backing at the nape. Let the
    // hanging section swing away from the fabric, never through it.
    if(bonnet) out.z=Math.max(-.123,out.z);
    else if(tassel) out.x=Math.min(.061,out.x);
    else out.z=Math.min(.101,out.z);
    out.normalize();
    out.y+=1;
    return out.multiplyScalar(length*.771);
  };
  return {id,fabric,path,period,wind,sample};
}

type Cycle=ReturnType<typeof curve>;

export function ribbonMotion() {
  let current:Cycle|undefined,prior:Cycle|undefined,token:Vector3[]|undefined;
  let held=false;
  const before=new Vector3(),previous=new Vector3(),hold=new Vector3();
  return (out:Vector3,id:number,fabric:number,path:RigPath,period:number,wind:number,
    phase:number,hits:readonly Impact[],bridge?:TransitionTissue)=>{
    const same=(c:Cycle|undefined,key:RigPath|undefined,seconds:number)=>
      c && c.id===id && c.fabric===fabric && c.wind===wind && c.period===seconds && c.path===key;
    if(!bridge || !bridge.path || bridge.amount>=1) {
      prior=undefined;
      token=undefined;
      held=false;
    } else if(bridge.from!==token || !same(prior,bridge.path,bridge.duration)) {
      const reuse=same(current,bridge.path,bridge.duration);
      held=!!token && !!reuse;
      if(held) hold.copy(previous);
      prior=reuse ? current : curve(id,fabric,bridge.path,bridge.duration,wind);
      token=bridge.from;
    }
    if(!current || !same(current,path,period)) current=curve(id,fabric,path,period,wind);
    current.sample(phase,hits,out);
    if(prior && bridge)
      out.lerp(held ? hold : prior.sample(bridge.phase,hits,before),1-bridge.amount);
    previous.copy(out);
  };
}