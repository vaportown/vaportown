import { partyAction, partyPose } from "./fitness-kinetic-party-pose";
import { Euler, MathUtils, Matrix4, Quaternion, Vector3, type Object3D, type SkinnedMesh } from "three";
import { hinge } from "./fitness-capture";
import { digitFrame, grasp, type Posture } from "./fitness-hands";
import { adiposity } from "./fitness-physique";
import type { Profile } from "./roster";

const articles=[
  {length:0,radius:0,grip:0},
  {length:.071,radius:.0031,grip:.032},
  {length:.083,radius:.00394,grip:.035},
  {length:.088,radius:.0077,grip:.048},
  {length:.018,radius:.0037,grip:.012},
  {length:.024,radius:.004,grip:.017},
] as const;
export const dimensions=(kind:number)=>articles[kind]??articles[0];
const free=new Set(["idle","scan","talk","explain","listen","lean","shrug","walk"]);
export const compatible=(motion:string)=>free.has(motion);

// Studio coordinates, in metres. Local +Z runs from the end at the lips
// through the finger contact. For a hand prop, +Y follows the handle
// from the grip to its free end and +Z faces out from the palm.
export type MouthState={
  phase:number;kind:number;side:number;reach:number;grip:number;contact:number;
  attention:number;jaw:number;inhale:number;exhale:number;chewing:number;
  lip:Vector3;prop:Matrix4;
};
export type MouthPlan={key:string;state:MouthState;apply(phase:number):void;refresh():void};

const rise=MathUtils.smootherstep;
function timing(s:MouthState,phase:number,seconds:number) {
  const t=s.phase=phase-Math.floor(phase);
  const window=(a:number,b:number,c:number,d:number)=>rise(t,a,b)-rise(t,c,d);
  const transfer=s.kind>=4;
  const fast=1-MathUtils.smoothstep(seconds,1.95,3.12);
  // Hold a shorter arc on a short recording, without accelerating the
  // lip closure. All events share a loop with stationary endpoints.
  s.reach=fast*.41+(1-fast*.41)*window(.064-.058*fast,.424,transfer?.563:.618,.937+.057*fast);
  s.attention=window(.011,.301,.536,.858);
  s.contact=window(.411,.449,transfer?.53:.593,transfer?.56:.622);
  s.grip=transfer ? 1-window(.491,.565,.892,.989) : 1;
  s.inhale=transfer ? 0 : window(.444,.486,.556,.605);
  s.exhale=transfer ? 0 : window(.632,.738,.849,.993);
  const chew=s.kind===4 ? window(.548,.619,.92,.998) : 0;
  const wave=.5-.5*Math.cos((t-.548)*2*Math.PI*seconds*1.57);
  s.chewing=chew*wave;
  s.jaw=window(.324,.42,transfer?.53:.587,transfer?.612:.647)*(transfer?.74:s.kind===3?.56:.32)+.39*s.chewing;
}

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const rot=()=>new Quaternion();
const matrix=()=>new Matrix4();
function basis(z:Vector3,y:Vector3) {
  z.normalize();
  y.projectOnPlane(z).normalize();
  return rot().setFromRotationMatrix(matrix().makeBasis(v().crossVectors(y,z),y,z));
}

// PIP and DIP angles below are absolute segment directions in the
// local hand frame. Thumb opposition takes the pad around the shaft.
const release:Posture={
  thumb:[[-16,-21,14],[-7,-17,28],[-1,-7,21]],opposition:[12,33,35],
  digits:[[-4,12,32,41],[0,29,64,85],[3,33,70,93],[6,39,75,103]],
};
function hold(kind:number):Posture {
  if(kind<3) return {
    thumb:[[-14,-18,21],[2,-18,31],[10,-3,22]],opposition:[13,32,49],
    digits:[[kind===1?3.4:1.4,13,25,40],[-.3,21,33,49],[3,37,79,116],[5,43,85,126]],
  };
  const wide=kind===3;
  return {
    thumb:wide ? [[-8,-25,16.8],[-2,-25,26],[6,-8,23]] : [[-8,-23,19.1],[-3,-24,27.8],[6,-10,23]],
    opposition:[13,55,68],
    digits:[[wide?-5:-2.7,20,wide?63:71,wide?104:126],[2,46,95,128],[4,54,107,150],[6,51,104,148]],
  };
}

// One shaft in the space of the palm, one point in the space of the
// head. Solve the wrist from those constraints, then locate the elbow
// on its anatomical reach circle. This preserves both bone lengths.
function article(model:Object3D,skin:SkinnedMesh,anchor:Vector3,bulk:number,kind:number,side:number,seconds:number,key:string):MouthPlan {
  const {bones,boneInverses}=skin.skeleton;
  const joints=new Map<string,Object3D>(),points=new Map<string,Vector3>(),rest=new Map<string,Quaternion>();
  const inverse=(b:Object3D)=>boneInverses[bones.indexOf(b as typeof bones[number])]!;
  const name=side ? "Right" : "Left",sign=side ? -1 : 1;
  for(const [i,b] of bones.entries()) {
    if(!b.name.startsWith(name) && !["Head","Spine2","Neck"].includes(b.name)) continue;
    const bind=boneInverses[i]!.clone().invert();
    joints.set(b.name,b);
    points.set(b.name,v().setFromMatrixPosition(bind));
    rest.set(b.name,rot().setFromRotationMatrix(bind).normalize());
  }
  const joint=(id:string)=>joints.get(id)!;
  const arm=joint(name+"Arm"),elbow=joint(name+"ForeArm"),hand=joint(name+"Hand");
  const head=joint("Head"),neck=joint("Neck"),spine=joint("Spine2");
  const delta=(a:Object3D,b:Object3D)=>v().subVectors(points.get(b.name)!,points.get(a.name)!);
  const upper=delta(arm,elbow),lower=delta(elbow,hand),u=upper.length(),l=lower.length();
  const normal=v().crossVectors(upper,lower);
  const upperToArm=basis(upper,normal.clone()).invert().multiply(rest.get(arm.name)!);
  const lowerToElbow=basis(lower,normal).invert().multiply(rest.get(elbow.name)!);
  const toWrist=rest.get(hand.name)!,fromWrist=toWrist.clone().invert();
  const {along,across,dorsal,fingers}=digitFrame(name,points,rest,joint);
  const palm=(a:number,b:number,c:number)=>v().addScaledVector(along,a).addScaledVector(across,b).addScaledVector(dorsal,c);
  const party=partyAction(kind);
  const posture=party ? grasp : hold(kind);
  const digits=fingers.map(f=>({chain:f.chain,held:f.pose(posture,!party),open:f.pose(release)}));
  const pinch=kind>=3,wide=kind===3;
  // Mounted at the actual hold on the opposed pads. These station
  // coordinates use the high-detail surface in the same hand frame.
  const mounts=[
    [0.143774,-0.012167,-0.018879,-0.489,0.031,0.765],
    [0.146552,-0.013100,-0.020846,-0.482,0.038,1.036],
    [0.115921,-0.029564,-0.051737,-0.277,0.746,0.354],
    [0.113177,-0.029120,-0.050074,-0.265,1.100,0.344],
    [0.113019,-0.034372,-0.050070,-0.265,0.916,0.224],
  ] as const;
  const [x,y,z,ax,ay,az]=party ? [.09254,0,-.034875,-.00768,-1,-.00724] as const : mounts[kind-1]!;
  const mount=palm(x,y,z);
  const shaft=palm(ax,ay,az);
  const axis=party ? basis(along.clone().projectOnPlane(shaft.normalize()),shaft)
    : basis(shaft,pinch?palm(.84,0,.54):palm(.57,-.825,.16));
  const offset=mount.addScaledVector(v(0,0,1).applyQuaternion(axis),-dimensions(kind).grip);
  const aim=basis(v(sign*(wide?.06:pinch?-.35:.11),pinch?-.33:-.16,1),
    v(pinch&&!wide?.24*sign:0,1,0)).multiply(axis.clone().invert());
  const home=basis(v(-sign*.38,pinch?.42:.09,.86),pinch?v(sign*.21,-.84,.52):v(-sign*.12,-.98,.07))
    .multiply(basis(along,across).invert());
  const lip=anchor.clone();
  lip.x+=sign*(kind===5?.01:.004);
  const s:MouthState={phase:0,kind,side,reach:0,grip:1,contact:0,attention:0,jaw:0,inhale:0,exhale:0,chewing:0,lip:v(),prop:matrix()};
  const root=matrix(),m=matrix(),skull=matrix(),torso=matrix();
  const read=(b:Object3D,out:Matrix4)=>{
    b.updateWorldMatrix(true,false);
    return out.multiplyMatrices(root,b.matrixWorld);
  };
  const face=()=>{
    model.updateWorldMatrix(true,false);
    root.copy(model.matrixWorld).invert();
    read(head,skull).multiply(inverse(head));
    s.lip.copy(lip).applyMatrix4(skull);
  };
  const position=v(),q=rot(),tmp=rot();
  const refresh=()=>{
    face();
    read(hand,m);
    q.setFromRotationMatrix(m).normalize().multiply(fromWrist);
    position.copy(offset).applyQuaternion(q).add(v().setFromMatrixPosition(m));
    s.prop.makeRotationFromQuaternion(q.multiply(axis)).setPosition(position);
  };
  const place=(origin:Vector3,wrist:Vector3,bend:Vector3,turn:Quaternion)=>{
    const a=v().subVectors(bend,origin),b=v().subVectors(wrist,bend),plane=v().crossVectors(a,b);
    const upperPose=basis(a,plane.clone()).multiply(upperToArm);
    const lowerPose=basis(b,plane).multiply(lowerToElbow);
    arm.quaternion.copy(tmp.setFromRotationMatrix(read(arm.parent!,m)).normalize().invert()).multiply(upperPose);
    elbow.quaternion.copy(upperPose).invert().multiply(lowerPose);
    hand.quaternion.copy(lowerPose).invert().multiply(turn).multiply(toWrist);
    for(const digit of digits) for(let j=0;j<3;j++) {
      digit.chain[j]!.quaternion.slerpQuaternions(digit.open[j]!,digit.held[j]!,s.grip);
    }
    arm.updateWorldMatrix(true,true);
    refresh();
  };
  if(party)return {
    key,state:s,refresh,
    apply(phase:number) {
      face();
      read(spine,torso).multiply(inverse(spine));
      const origin=v().setFromMatrixPosition(read(arm,m));
      const {wrist,bend,turn}=partyPose(s,phase,seconds,bulk,torso,origin,u,l,axis);
      place(origin,wrist,bend,turn);
    },
  };
  // Respect a fully authored gaze until it would force the wrist
  // back onto its shoulder. A head turn can otherwise spend the last
  // reach reserve or flip the elbow during a nod. Distribute the
  // correction over both cervical joints before locating the lips.
  const original=[neck,head].map(b=>({b,source:b.quaternion.clone(),result:b.quaternion.clone()}));
  const limit=(a:number,start:number,room:number)=>Math.abs(a)<=start ? a :
    Math.sign(a)*(start+room*Math.tanh((Math.abs(a)-start)/room));
  const apply=(phase:number)=>{
    timing(s,phase,seconds);
    if(original.every(x=>x.result.equals(x.b.quaternion))) {
      for(const x of original) x.b.quaternion.copy(x.source);
    }
    for(const x of original) x.source.copy(x.b.quaternion);
    face();
    read(spine,torso).multiply(inverse(spine));
    const chest=rot().setFromRotationMatrix(torso).normalize(),gaze=rot().setFromRotationMatrix(skull).normalize();
    const a0=new Euler().setFromQuaternion(chest.clone().invert().multiply(gaze),"YXZ");
    const pitch=limit(a0.x,a0.x>0?.115:.34,.136),yaw=limit(a0.y,sign*a0.y>0?.152:.31,.139);
    const roll=limit(a0.z,.116,.119),weight=rise(s.reach,.17,.88);
    if(weight>0 && (pitch!==a0.x || yaw!==a0.y || roll!==a0.z)) {
      const aimed=chest.clone().multiply(rot().setFromEuler(a0.set(pitch,yaw,roll,"YXZ")));
      const correction=rot().slerp(aimed.multiply(gaze.clone().invert()),weight);
      const neckAim=rot().slerp(correction,.49).multiply(rot().setFromRotationMatrix(read(neck,m)).normalize());
      const skullAim=correction.multiply(rot().setFromRotationMatrix(read(head,m)).normalize());
      neck.quaternion.setFromRotationMatrix(read(neck.parent!,m)).normalize().invert().multiply(neckAim);
      head.quaternion.copy(neckAim).invert().multiply(skullAim);
      face();
      gaze.setFromRotationMatrix(skull).normalize();
    }
    for(const x of original) x.result.copy(x.b.quaternion);
    const lift=s.reach,arc=4*lift*(1-lift);
    const turn=chest.clone().multiply(home).slerp(chest.clone().slerp(gaze,.64).multiply(aim),lift);
    const origin=v().setFromMatrixPosition(read(arm,m));
    const wrist=v(),pole=v(sign*(.123+.068*bulk),-.221,-.143+.113*lift).applyQuaternion(chest);
    const solve=()=>{
      wrist.set(sign*(.231+bulk*.042),1.127,.232+bulk*.047).applyMatrix4(torso)
        .lerp(position.copy(s.lip).sub(v().copy(offset).applyQuaternion(turn)),lift)
        .add(v(sign*.039,.002,.084+.039*bulk).applyQuaternion(chest).multiplyScalar(arc));
      return hinge(origin,wrist,pole.clone(),u,l);
    };
    let bend=solve();
    if(lift>.441) {
      // Turning toward a raised hand can send the near forearm through
      // the front of the torso. Sweep the whole forearm against a chest
      // envelope in the rib cage frame. Use the remaining rotation
      // about the lip contact to bring the hand out in front.
      const toChest=m.copy(torso).invert();
      const size=v(.219+.022*bulk,.187+.014*bulk,.184+.035*bulk);
      const center=v(0,1.298,.047);
      const a=bend.clone().applyMatrix4(toChest).sub(center).divide(size);
      const ray=wrist.clone().applyMatrix4(toChest).sub(center).divide(size).sub(a);
      const projection=MathUtils.clamp(-ray.dot(a)/ray.lengthSq(),0,1);
      const d=a.addScaledVector(ray,projection).length();
      const avoid=.274*rise(lift,.441,.859)*MathUtils.smoothstep(1.198-d,0,.416);
      if(avoid>0) {
        turn.premultiply(rot().setFromAxisAngle(v(1,0,0).applyQuaternion(chest),-avoid));
        bend=solve();
      }
    }
    place(origin,wrist,bend,turn);
  };
  return {key,state:s,apply,refresh};
}

export function mouthReach(model:Object3D) {
  const skin=model.getObjectByName("Human") as SkinnedMesh;
  const rest=skin.geometry.getAttribute("headRest")??skin.geometry.getAttribute("position");
  const indices=[.158,.16].map(z=>{
    let best=.39e-6,index=-1;
    for(let i=0;i<rest.count;i++) {
      if(rest.getZ(i)<.14 || Math.abs(rest.getY(i)-1.58)>.005) continue;
      const d=rest.getX(i)**2+(rest.getY(i)-1.5799)**2+(rest.getZ(i)-z)**2;
      if(d<best) {best=d;index=i;}
    }
    return index;
  });
  const anchor=v(0,1.5799,.163);
  let bulk=0,identity="",active:MouthPlan|undefined;
  return {
    fit(p:Profile) {
      const position=skin.geometry.getAttribute("position");
      const [a,b]=indices;
      if(a!==undefined && b!==undefined && a>=0 && b>=0) {
        anchor.fromBufferAttribute(position,a).lerp(v().fromBufferAttribute(position,b),.5);
        anchor.z+=.004;
      }
      bulk=Math.min(1,adiposity(p)*.61+p.build*.093+(p.chest===3?.15:0)+(p.top>3?.05:0));
      identity=[anchor.x,anchor.y,anchor.z,bulk].join(",");
    },
    plan(kind:number,side:number,motion:string,duration:number) {
      if((!dimensions(kind).length && !partyAction(kind)) || (side!==0 && side!==1) || !compatible(motion) || !Number.isFinite(duration) || duration<=0)
        return undefined;
      const key=[kind,side,duration,identity].join(",");
      if(active?.key!==key) active=article(model,skin,anchor,bulk,kind,side,duration,key);
      return active;
    },
  };
}
