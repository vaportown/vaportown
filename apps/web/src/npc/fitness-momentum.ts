import { MathUtils, Quaternion, Vector3, type Object3D } from "three";
import { hinge } from "./fitness-capture";
import { impactDuration, probes, type Impact } from "./fitness-impact";
import { actorScale, adiposity } from "./fitness-physique";
import type { Profile } from "./roster";

// Standing reactions use a slower sway mode and a faster trunk mode.
// The speed control prescribes an initial velocity of the soft material,
// not a force. Coupling fractions below are animation parameters. For
// measured standing perturbations and pressure travel see PMID 34797437.
const supported=new Set(["idle","scan","talk","curl","raise","chair","squat","pulse"]);
const share=[.112,.066,.046,.080,.061,.029,.026];
function response(t:number,rate:number,decay:number) {
  const u=t*decay;
  return Math.sin(rate*t)/rate*Math.exp(-u)*(1+u);
}

function standing(model:Object3D) {
  const joint=(name:string)=>model.getObjectByName(name)!;
  const v=()=>new Vector3(),q=()=>new Quaternion();
  const hips=joint("Hips"),back=joint("Spine"),upper=joint("Spine2"),neck=joint("Neck");
  const a=v(),b=v(),tmp=v(),turn=q(),parent=q();
  const attitude=(node:Object3D,out:Quaternion)=>out.setFromRotationMatrix(node.matrixWorld).normalize();
  const point=(node:Object3D,out:Vector3)=>out.setFromMatrixPosition(node.matrixWorld);
  function orient(node:Object3D,world:Quaternion) {
    node.quaternion.copy(attitude(node.parent!,parent)).invert().multiply(world);
    node.updateWorldMatrix(false,false);
  }
  const legs=["Left","Right"].map((side,i)=>{
    const thigh=joint(side+"UpLeg"),shin=joint(side+"Leg"),foot=joint(side+"Foot");
    const start=v(),knee=v(),anchor=v(),goal=v(),pole=v();
    const top=q(),middle=q(),ankle=q();
    const sign=i ? -1 : 1;
    let thighLength=0,shinLength=0,span2=0;
    return {
      start,goal,
      capture(rise:number) {
        point(thigh,start);point(shin,knee);point(foot,anchor);
        attitude(thigh,top);attitude(shin,middle);attitude(foot,ankle);
        thighLength=start.distanceTo(knee);
        shinLength=knee.distanceTo(anchor);
        const span=start.distanceTo(anchor),product=thighLength*shinLength;
        const flex=a.subVectors(start,knee).angleTo(b.subVectors(knee,anchor));
        // A straight knee yields by bending, with vanishing vertical
        // travel at full extension. Never drive the joint past straight.
        const gain=Math.hypot(.086,product*Math.sin(flex)/span);
        const yieldAngle=rise/gain;
        const bend=rise<=0 ? flex-yieldAngle : flex*(1-Math.tanh(yieldAngle/Math.max(1e-6,flex)));
        span2=thighLength**2+shinLength**2+2*product*Math.cos(bend);
      },
      locate(center:Vector3,axis:Vector3,half:number) {
        goal.copy(center).addScaledVector(axis,half*sign);
        goal.y=anchor.y+Math.sqrt(Math.max(0,span2-(goal.x-anchor.x)**2-(goal.z-anchor.z)**2));
      },
      solve() {
        const from=a.subVectors(anchor,start).normalize(),to=b.subVectors(anchor,goal).normalize();
        pole.subVectors(knee,start).projectOnPlane(from);
        if(pole.lengthSq()<1e-8) pole.set(0,0,1);
        pole.applyQuaternion(turn.setFromUnitVectors(from,to));
        const bend=hinge(goal,anchor,pole,thighLength,shinLength);
        turn.setFromUnitVectors(a.subVectors(knee,start).normalize(),b.subVectors(bend,goal).normalize());
        orient(thigh,top.premultiply(turn));
        turn.setFromUnitVectors(a.subVectors(anchor,knee).normalize(),b.subVectors(anchor,bend).normalize());
        orient(shin,middle.premultiply(turn));
        orient(foot,ankle);
      },
    };
  });
  const first=legs[0]!,second=legs[1]!;
  const drift=v(),torque=v(),scale=v(),axis=v(),mid=v(),pivot=v();
  const hip=q(),lumbar=q(),chest=q(),head=q();
  const shoulder=["Left","Right"].map((side,i)=>{
    const collar=joint(side+"Shoulder"),arm=joint(side+"Arm");
    const base=q(),world=q();
    return (travel:number)=>{
      attitude(collar,base);
      world.copy(base).multiply(arm.quaternion);
      turn.setFromAxisAngle(tmp.set(0,0,1),(i ? -1 : 1)*travel);
      orient(collar,base.premultiply(turn));
      arm.quaternion.copy(base).invert().multiply(world);
    };
  });
  function rotate(node:Object3D,rest:Quaternion,gain:number) {
    const extension=node===neck ? 0 : (node===back ? 1.24 : -1.18)*drift.y;
    tmp.set(drift.z+gain*torque.z+extension,0,-drift.x-gain*torque.x);
    const angle=tmp.length();
    if(angle) rest.premultiply(turn.setFromAxisAngle(tmp.divideScalar(angle),angle));
    orient(node,rest);
  }
  return (events:readonly Impact[],profile:Profile)=>{
    drift.setScalar(0);torque.setScalar(0);
    for(let i=0;i<events.length;i++) {
      const {age,velocity,target=0}=events[i]!;
      const fraction=share[target];
      if(!fraction || !(age>0 && age<impactDuration) || !Number.isFinite(velocity.lengthSq())) continue;
      const lever=target ? probes[target-1]!.y-.93 : .2;
      // Limit incoming momentum, not position. This keeps older impulses
      // continuous when an additional pulse arrives. The ankle sits
      // closer to the heel than to the toes, limiting backward sway.
      const budget=velocity.z<0 ? .050 : Math.abs(velocity.x)>0 ? .148 : .113;
      let prior=0;
      for(let j=0;j<i;j++) {
        const earlier=events[j]!,lag=Math.max(0,earlier.age-age)*5.2;
        const speed=earlier.velocity.length();
        if(Number.isFinite(lag) && Number.isFinite(speed))
          prior+=(share[earlier.target??0]??0)*speed*(1+lag)*Math.exp(-lag);
      }
      const speed=velocity.length();
      if(!speed) continue;
      const mass=budget*(Math.tanh((prior+fraction*speed)/budget)-Math.tanh(prior/budget))/speed;
      const gain=mass*(1-MathUtils.smootherstep(age,1.16,impactDuration));
      drift.addScaledVector(velocity,gain*response(age,4.6,5.2));
      torque.addScaledVector(velocity,5*lever*gain*response(age,9.3,7.8));
    }
    if(!drift.lengthSq() && !torque.lengthSq()) return;
    scale.set(...actorScale(profile)).multiplyScalar(1-.12*adiposity(profile));
    drift.divide(scale);torque.divide(scale);

    attitude(hips,hip);attitude(back,lumbar);attitude(upper,chest);attitude(neck,head);
    point(hips,pivot);
    for(const leg of legs) leg.capture(drift.y);
    mid.copy(first.start).lerp(second.start,.5);
    axis.subVectors(first.start,second.start);
    const width=axis.length();
    axis.setY(0).normalize();
    // Both legs constrain one rigid pelvic span. Solve its projected
    // width while holding the two ankle positions and foot rotations.
    let half=width*.5;
    a.copy(mid).add(drift);
    for(let i=0;i<4;i++) {
      for(const leg of legs) leg.locate(a,axis,half);
      half=.5*Math.sqrt(Math.max(0,width*width-(first.goal.y-second.goal.y)**2));
    }
    turn.setFromUnitVectors(a.subVectors(first.start,second.start).normalize(),
      b.subVectors(first.goal,second.goal).normalize());
    const next=tmp.copy(first.goal).lerp(second.goal,.5);
    model.position.add(next.sub(mid.sub(pivot).applyQuaternion(turn).add(pivot)));
    model.updateWorldMatrix(false,true);
    orient(hips,hip.premultiply(turn));
    for(const leg of legs) leg.solve();
    rotate(back,lumbar,.65);
    upper.parent!.updateWorldMatrix(true,false);
    rotate(upper,chest,1.38);
    rotate(neck,head,.22);
    if(drift.y) {
      for(const lift of shoulder) lift(1.84*drift.y+1.03*torque.y);
    }
    model.updateMatrixWorld(true);
  };
}

const reactions=new WeakMap<Object3D,ReturnType<typeof standing>>();
export function standingImpact(model:Object3D,motion:string,profile:Profile,events:readonly Impact[]) {
  if(!events.length || !supported.has(motion)) return;
  let apply=reactions.get(model);
  if(!apply) {apply=standing(model);reactions.set(model,apply);}
  apply(events,profile);
}
