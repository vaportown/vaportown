import { handPhrase } from "./fitness-kinetic-dialogue";
import { running, walking } from "./fitness-motion";
import { MathUtils, Quaternion, Vector3, type Object3D } from "three";

// Captured motion ends at the wrist. Define a few coordinated finger
// postures in an orthogonal palm frame, then blend local joint rotations.
// Angles are segment directions in degrees (not additive bend angles).
// The thumb has its own plane of opposition.
type Direction=readonly [number,number,number];
type Finger=readonly [number,number,number,number];
export type Posture={thumb:readonly Direction[];digits:readonly Finger[];opposition?:Direction};
export type HandAction={gesture:number;phase:number;broad?:boolean};
export function handContact(motion:string) {
  if(["pickup","hoist","carry"].includes(motion)) return "grip";
  if(["table","cat","heels","hero"].includes(motion)) return "planted";
  return "";
}
const open:Posture={
  thumb:[[-19,-16,18],[-12,-9,35],[-6,-8,24]],
  digits:[[-8,7,12,17],[0,8,13,19],[4,10,14,21],[10,14,19,25]],
};
const relaxed:Posture={
  thumb:[[-15,-18,21],[-4,-10,36],[1,-10,24]],
  digits:[[-2,16,34,45],[-.46,19,39,51],[3.2,23,45,59],[1.9,28,51,68]],
};
// Take the thumb out of the plane swept by the index before turning
// it toward the palm. A direct interpolation crosses the middle joint.
const abducted:Posture={
  thumb:[[-20,-24,10],[-6,-28,14],[2,-12,20]],opposition:[12,42,54],digits:relaxed.digits,
};
const closed:Posture={
  thumb:[[-13.065,-27.8,19.342],[3.581,-32.64,22.651],[13.75,-4.531,19.04]],
  opposition:[15.664,60.091,56.85],
  digits:[[.75,71.35,149.57,206.18],[-.56,76.83,162.47,223.01],
    [3.5,69.47,147.57,204.27],[3.05,64.37,139.45,196.8]],
};
// Fit the finger pads to the two different palm surfaces. The narrower
// hypothenar eminence needs more flexion at the fourth and fifth digits.
const narrow:Posture={
  thumb:[[-9.911,-27.8,20.678],[1.179,-32.64,24.939],[13.75,-3.816,19.04]],
  opposition:[18.996,52.123,56.85],
  digits:[[.75,72.14,151.44,212.2],[-.56,78.52,166.47,227.79],
    [3.5,71.79,153.09,210.86],[3.05,68.72,149.79,209.15]],
};
// The grip swivels relative to the tote. The middle knuckle sits on
// its rotation axis. The bar lies 34 mm into the palm and 10 mm back.
// Fitted against the skin of both hands, including thumb opposition.
export const handle={name:"Tote grips",knuckle:.216,depth:.018,inset:.034,back:.010,radius:.0095};
export const grasp:Posture={
  thumb:[[-7.04,-22.05,23.56],[.54,-31.22,20.02],[16.39,-14.04,12.6]],
  opposition:[17.82,40.28,5.93],
  digits:[[.6,48,98.8,160.8],[-.15,53.7,118,174.8],[3.8,47,92.2,161],[2.48,32,57.6,118.4]],
};

// Gesture clips and two-point holds must construct the same palm frame.
// Return bind-relative joint rotations so the wrist is free to turn.
export function digitFrame(side:string,positions:Map<string,Vector3>,rest:Map<string,Quaternion>,joint:(name:string)=>Object3D) {
  const j=side==="Right";
  const wrist=side+"Hand";
  const delta=(a:string,b:string)=>positions.get(wrist+b)!.clone().sub(positions.get(wrist+a)!);
  const along=delta("","Middle1").normalize();
  const across=delta("Index1","Pinky1").projectOnPlane(along).normalize();
  const dorsal=along.clone().cross(across).multiplyScalar(j ? -1 : 1);
  const fingers=["Thumb","Index","Middle","Ring","Pinky"].map((name,index)=>{
    const chain=[1,2,3].map(k=>joint(wrist+name+k));
    const bind=chain.map(b=>b.quaternion.clone());
    const pose=(posture:Posture,curled=false)=>{
      let parent=rest.get(wrist)!;
      return chain.map((bone,k)=>{
        const current=name+(1+Math.min(k,1)),next=name+(2+Math.min(k,1));
        const direction=delta(current,next).normalize();
        const target=new Vector3();
        if(index===0) {
          const [x,y,z]=posture.thumb[k]!;
          target.addScaledVector(across,x).addScaledVector(dorsal,y).addScaledVector(along,z);
        } else {
          const angles=posture.digits[index-1]!;
          const angle=MathUtils.degToRad(angles[k+1]!);
          target.addScaledVector(across,Math.tan(MathUtils.degToRad(angles[0])))
            .addScaledVector(dorsal,-Math.sin(angle)).addScaledVector(along,Math.cos(angle));
        }
        const world=new Quaternion().setFromUnitVectors(direction,target.normalize()).multiply(rest.get(bone.name)!);
        // Swing alone presents the back of the thumb to the grip.
        // Rotate the pad around its own axis before returning to the
        // local joint frame. Left and right palms turn opposite ways.
        if(index===0 && posture.opposition) {
          const angle=MathUtils.degToRad(posture.opposition[k]!)*(j ? -1 : 1);
          world.premultiply(new Quaternion().setFromAxisAngle(target,angle));
        }
        if(index && (curled || posture===closed || posture===narrow)) {
          // When the fingertip curls past the palm, shortest-arc swing
          // alone can turn the nail inward. Carry the flexion axis
          // along the finger even across a half-turn.
          const reference=rest.get(bone.name)!;
          const turn=world.clone().multiply(reference.clone().invert());
          const up=direction.clone().cross(across).normalize().applyQuaternion(turn);
          const normal=target.clone().cross(across).normalize();
          const angle=Math.atan2(target.dot(new Vector3().crossVectors(up,normal)),up.dot(normal));
          world.premultiply(new Quaternion().setFromAxisAngle(target,angle));
        }
        const local=parent.clone().invert().multiply(world);
        parent=world;
        return local;
      });
    };
    return {chain,bind,pose};
  });
  return {along,across,dorsal,fingers};
}

export function handPostures(positions:Map<string,Vector3>,rest:Map<string,Quaternion>,joint:(name:string)=>Object3D) {
  return ["Left","Right"].map((side,j)=>{
    const fingers=digitFrame(side,positions,rest,joint).fingers.map(({chain,bind,pose},index)=>{
      const extended=pose(open),base=pose(relaxed),flexed=pose(closed),small=pose(narrow),grip=pose(grasp);
      const swing=index===0 ? pose(abducted) : undefined;
      return (amount:number,holding:boolean,support:boolean,action?:HandAction)=>{
        if(action && !holding && !support) {
          switch(action.gesture) {
            case 1:amount=0;break;
            case 2:amount=-1;break;
            case 3:amount=1;break;
            case 4: {
              // The little finger leads closure. The thumb folds across
              // the fingers last and clears them first on release.
              const wave=.5-.5*Math.cos(2*Math.PI*action.phase);
              const onset=index===0 ? .31 : .037*(4-index);
              amount=2*MathUtils.smootherstep(wave,onset,.79+onset*.63)-1;
              break;
            }
            case 5:amount=index===1 ? -1 : index===0 ? .42 : .8;break;
          }
        }
        const close=action?.broad===false ? small : flexed;
        const end=amount<0 ? extended : close;
        for(let i=0;i<3;i++) {
          const q=chain[i]!.quaternion;
          if(support || holding) q.copy((support ? bind : grip)[i]!);
          else if(swing && (action?.gesture===4 || amount>0)) {
            const moving=action?.gesture===4;
            // An automatic curl has a common phase for all digits.
            // Delay opposition as the four fingers make room for it.
            const u=moving ? (1+amount)*.5 : amount*(.06+.94*amount);
            if(u<.5) q.slerpQuaternions((moving ? extended : base)[i]!,swing[i]!,MathUtils.smoothstep(u,0,.5));
            else q.slerpQuaternions(swing[i]!,close[i]!,MathUtils.smoothstep(u,.5,1));
          } else q.slerpQuaternions(base[i]!,end[i]!,Math.abs(amount));
        }
      };
    });
    return (movement:string,phase:number,action?:HandAction)=>{
      const wave=Math.sin(phase*Math.PI*2+(j ? Math.PI : 0));
      const contact=handContact(movement);
      const support=contact==="planted",held=contact==="grip";
      const amount=running(movement) ? .79+.06*wave : movement==="curl" ? .91 :
        walking(movement) ? .055+.075*wave : movement==="jump" ? -.47+.28*wave :
        movement==="talk" ? -.4+.34*wave : ["raise","squat","pulse","chair"].includes(movement) ? -.65 :
        handPhrase(movement,!!j,phase)??.04*wave;
      for(const apply of fingers) apply(amount,held,support,action);
    };
  });
}
