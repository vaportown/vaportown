import { Quaternion, Vector3, type Object3D } from "three";

export const onPalms=(motion:string)=>motion==="cat" || motion==="table";

// Absolute pitch corrections at the three joints of each digit. Fit the
// proximal arch and the distal pad to the plane independently. A single
// rotation at every knuckle left the ring pad above the supporting hand.
// Radians in the pose frame, digits ordered from thumb to little finger.
const neutral=[
  [-.699,-.577,-.601],[-.281,-.317,-.327],[-.201,-.271,-.252],
  [-.04,-.259,-.278],[-.052,-.287,-.321],
] as const;
const broad=[
  [-.741,-.578,-.592],[-.314,-.315,-.311],[-.226,-.272,-.234],
  [-.085,-.246,-.261],[-.083,-.289,-.31],
] as const;

// Solve in the wrist frame. Rebuild from the bind rotations on each
// sample so a scrub from carrying a load never retains the grip curl.
export function supportingFingers(joint:(name:string)=>Object3D) {
  const hands=["Left","Right"].map(side=>{
    const name=side+"Hand";
    const wrist=joint(name);
    const fingers=["Thumb","Index","Middle","Ring","Pinky"].map(digit=>[1,2,3].map(k=>{
      const bone=joint(name+digit+k);
      return {bone,rest:bone.quaternion.clone()};
    }));
    return {wrist,fingers};
  });
  const x=new Vector3(1,0,0);
  const basis=new Quaternion(),axis=new Vector3(),turn=new Quaternion();
  return (table:boolean,wide=false)=>{
    for(const {wrist,fingers} of hands) {
      wrist.getWorldQuaternion(basis);
      for(let i=0;i<5;i++) {
        axis.copy(x).applyQuaternion(turn.copy(basis).invert());
        const target=(wide ? broad : neutral)[i]!;
        let last=0;
        for(let k=0;k<3;k++) {
          const {bone,rest}=fingers[i]![k]!;
          const angle=table ? target[k]! : i===0 ? -.76 : -.063;
          bone.quaternion.copy(rest);
          if(angle!==last) bone.quaternion.premultiply(turn.setFromAxisAngle(axis,angle-last));
          axis.applyQuaternion(turn.copy(rest).invert());
          last=angle;
        }
      }
    }
  };
}
