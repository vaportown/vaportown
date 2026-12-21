import { Quaternion, Vector3, type SkinnedMesh } from "three";
import type { Profile } from "./roster";

// The captured motion stays available under the original Stand and
// Look around entries. A stance adjusts their foot and trunk targets.
export const stanceOptions={
  stance:["Recorded","At ease","Catalogue","Three-quarter","Stride","Wide"],
  stanceSide:["Left support","Right support"],
  stanceWeight:["By pose","Subtle","Defined","Strong"],
  stanceArm:["By pose","Relax both","Bend free arm","Hand at waist"],
};

export const stanceAvailable=(motion:string)=>motion==="idle" || motion==="scan";

// Pose controls act on the existing quiet captures. The two ankles
// are fixed world anchors. The pelvis leans into the selected leg,
// the thorax counters its roll and the gaze retains the source motion.
// Pose references
// https://www.getty.edu/education/k-12-learning/strike-a-pose-exploring-contrapposto/
// https://www.profoto.com/lu/en/studio-solutions/tips-tricks/5-tips-on-posing-your-model-during-a-photoshoot
// Distances below belong to the unscaled rig. These are composition
// choices for catalog views, not measured clinical load ratios.
const forms=[
  {half:.127,step:0,shift:0,roll:0,turn:0,open:.10,arm:0},
  {half:.131,step:.076,shift:.045,roll:.064,turn:.049,open:.22,arm:1},
  {half:.096,step:.109,shift:.030,roll:.051,turn:.081,open:.18,arm:2},
  {half:.106,step:.124,shift:.064,roll:.105,turn:.449,open:.248,arm:3},
  {half:.095,step:.224,shift:.036,roll:.099,turn:.062,open:.158,arm:2},
  {half:.177,step:.055,shift:.065,roll:.113,turn:-.071,open:.243,arm:1},
] as const;
const up=new Vector3(0,1,0),depth=new Vector3(0,0,1),lateral=new Vector3(1,0,0);
const yaw=(a:number)=>new Quaternion().setFromAxisAngle(up,a);
const tilt=(a:number)=>new Quaternion().setFromAxisAngle(depth,a);
const pitch=(a:number)=>new Quaternion().setFromAxisAngle(lateral,a);

type Source={frames:Float32Array;count:number};
const levels=new WeakMap<Source,{center:number;level:Quaternion[]}>();
// Look around has a persistent lateral lean. Recenter the captured
// rotation of each link, retaining the small changes around that mean.
// Otherwise the original preference for one side doubles the tilt
// when mirrored, and can straighten the resting knee.
function levelSpine(clip:Source) {
  const prior=levels.get(clip);
  if(prior)return prior;
  const q=new Quaternion(),x=new Vector3();
  const stride=clip.frames.length/clip.count;
  const level=[3,7,11,15].map(start=>{
    const v=new Vector3();
    for(let i=start;i<clip.frames.length;i+=stride)
      v.add(x.copy(lateral).applyQuaternion(q.fromArray(clip.frames,i)));
    const roll=Math.atan2(v.y,Math.hypot(v.x,v.z));
    const heading=Math.atan2(-v.z,v.x);
    return yaw(heading).multiply(tilt(roll)).invert();
  });
  let sum=0;
  for(let i=0;i<clip.frames.length;i+=stride)sum+=clip.frames[i]!;
  const measured={level,center:sum/clip.count};
  levels.set(clip,measured);
  return measured;
}

export function stanceKey(p:Profile) {
  if(!p.stance && !p.stanceArm)return "";
  return [p.stance,p.stanceSide,p.stanceWeight,p.stanceArm].join("/");
}

// A line of support at the belt follows both the body and the outside
// of the fitted pattern. Sample the neutral cut to avoid a dependence
// on whether the previous view had a moving jacket or skirt.
function beltPoint(side:number,meshes:(SkinnedMesh|undefined)[]) {
  const anchor=new Vector3(side*.142,1.055,.098);
  let outward=.127;
  for(const mesh of meshes) {
    if(!mesh?.visible)continue;
    const p=mesh.geometry.getAttribute("cutPosition")??mesh.geometry.getAttribute("position");
    for(let i=0;i<p.count;i++) {
      const x=side*p.getX(i),y=p.getY(i),z=p.getZ(i);
      if(x<.061 || x>.305 || z<-.012 || Math.abs(y-anchor.y)>.068)continue;
      const depth=.846*x+.533*z-.21*Math.abs(y-anchor.y);
      if(depth>outward) {
        outward=depth;
        anchor.x=side*x;
        anchor.z=z;
      }
    }
  }
  return anchor;
}

export type StandingPose=NonNullable<ReturnType<typeof standingPose>>;

export function standingPose(p:Profile,breadth=0,body?:SkinnedMesh,shirt?:SkinnedMesh,pants?:SkinnedMesh,tier?:SkinnedMesh) {
  const id=p.stance||0,form=forms[id];
  if(!form || (!id && !p.stanceArm))return;
  const arm=p.stanceArm || form.arm;
  const support=p.stanceSide ? -1 : 1;
  const strength=[1,.64,1.154,1.362][p.stanceWeight]??1;
  const turn=support*form.turn,rotation=yaw(turn);
  const roll=support*form.roll*strength;
  const step=form.step*(.59+.41*strength);
  const half=Math.max(.083+.7*breadth,form.half+.66*breadth);
  const lateralShift=Math.min(form.shift*strength,.808*half);
  const pelvis=support*.65*form.roll*(.69+.31*strength);
  const waist=arm===3 ? beltPoint(support,[body,shirt,pants,tier]) : undefined;
  const chain=[
    yaw(turn+pelvis).multiply(tilt(roll)),
    yaw(turn+.5*pelvis).multiply(tilt(.37*roll)),
    yaw(turn-.27*pelvis).multiply(tilt(-.33*roll)),
    yaw(turn-.67*pelvis).multiply(tilt(-.55*roll)),
    yaw(.70*turn).multiply(tilt(-.20*roll)),
    yaw(.31*turn).multiply(tilt(.11*roll)),
  ];
  // A shorter step and smaller counter-tilt keep the catalogue pose
  // upright. Let the gaze rise with the collar, retaining the recorded
  // movement of the head relative to the chest.
  const catalogue=id===2;
  if(catalogue) {
    chain[4]!.multiply(pitch(-.048));
    chain[5]!.multiply(pitch(-.047));
  }
  const legs=[1,-1].map((side,i)=>{
    const planted=side===support;
    const angle=side*(planted ? form.open : id===3 ? .129 : .048);
    const footprint=new Vector3(side*half,0,(planted ? -.38 : .62)*step).applyQuaternion(rotation);
    const knee=yaw(turn+angle*(planted ? .84 : .71));
    const axis=new Vector3(0,0,1).applyQuaternion(knee);
    const shoe=yaw(turn+angle);
    const face=turn-.62*pelvis;
    // The arm opposite the forward foot advances in the stride.
    const swing=id===4 && p.stanceArm!==1 ? (planted ? -.245 : .184) : planted ? .022 : -.031;
    const bend=arm===2 && !planted && (id!==4 || !!p.stanceArm);
    // Retract the collarbone in its own plane. The sleeve solver is
    // free to open the arm for a fuller coat or a broader hip. Keep
    // the resting palm close to the line of the forearm.
    const hang=catalogue && arm!==3;
    const retract=hang ? bend ? .09 : .15 : 0;
    const angular=side*((bend ? .053 : planted ? .022 : -.018)-(hang ? .05 : 0));
    const shoulder=yaw(face+side*retract).multiply(tilt(-.54*roll+.012));
    const upper=yaw(face).multiply(tilt(angular))
      .multiply(pitch((swing+(bend ? .089 : 0))*strength+(hang ? .076 : 0)));
    const flex=bend ? -.483*strength : arm===1 ? .048 : 0;
    const lower=upper.clone().multiply(pitch(flex));
    if(hang && !bend) lower.multiply(pitch(-.046)).multiply(tilt(-side*.045));
    const hand=lower.clone().multiply(tilt(side*(bend ? .107 : hang ? .039 : -.048)));
    return {i,planted,footprint,shoe,knee,axis,controls:[shoulder,upper,lower,hand]};
  });
  const q=new Quaternion(),root=new Vector3(),pole=new Vector3();
  function offset(channels:Float32Array,index:number,change:Quaternion) {
    q.fromArray(channels,index).premultiply(change).normalize().toArray(channels,index);
  }
  return {
    support,waist,legs,id,
    move(channels:Float32Array,clip:Source) {
      if(id) {
        // Preserve the recorded breathing and slow sway about a new
        // balance point. The IK ceiling will limit the loaded hip.
        root.fromArray(channels);
        const {level,center}=levelSpine(clip);
        root.x=.003+.69*(root.x-center)+support*lateralShift;
        root.z=.69*(root.z-.01)+.016+(.12-.76*lateralShift/(2*half))*step;
        root.applyQuaternion(rotation).toArray(channels);
        for(let j=0;j<chain.length;j++) {
          const i=3+4*j;
          if(j<4)offset(channels,i,level[j]!);
          offset(channels,i,chain[j]!);
        }
      }
      for(const leg of legs) {
        const start=27+leg.i*30;
        for(let i=0;i<4;i++)offset(channels,start+4*i,leg.controls[i]!);
        if(!id)continue;
        leg.shoe.toArray(channels,start+16);
        leg.shoe.toArray(channels,start+20);
        channels[start+24]=leg.footprint.x;
        channels[start+26]=leg.footprint.z;
        // A pole gives direction only. Retain small captured changes
        // in that direction without yawing either grounded shoe.
        pole.fromArray(channels,start+27).applyQuaternion(rotation)
          .lerp(leg.axis,.851).normalize().toArray(channels,start+27);
      }
    },
  };
}
