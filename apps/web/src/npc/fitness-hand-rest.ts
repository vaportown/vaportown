import { Euler, Matrix4, Quaternion, Vector3, type Bone, type Object3D, type SkinnedMesh } from "three";
import { hinge } from "./fitness-capture";
import { lapSections, type LapMap, type LegSection } from "./fitness-hand-support";
import { digitFit, extendedPads, padLever, palmFit } from "./fitness-palm-fit";
import type { Profile } from "./roster";
import type { bindContours } from "./fitness-layers";

const names=["Thumb","Index","Middle","Ring","Pinky"];
// Relax the wide bind spread. A single rotation at each metacarpal
// carries through all phalanges. Radians towards the little finger.
const spread=[.075,.119,-.016,-.095,-.174];
const axis=new Vector3(1,0,0),flat=.054;
const tilt=(angle:number)=>new Quaternion().setFromAxisAngle(axis,angle);
const xShift=(v:Vector3,sign:number)=>v.setX(v.x*sign);

function handFit(mesh:SkinnedMesh,index:number) {
  const sign=index ? -1 : 1;
  const side=index ? "Right" : "Left";
  const {bones,boneInverses}=mesh.skeleton;
  function joint(name:string) {
    const id=bones.findIndex(b=>b.name===side+name);
    const rest=boneInverses[id]!.clone().invert();
    return {id,bone:bones[id]!,point:new Vector3().setFromMatrixPosition(rest),
      rest:new Quaternion().setFromRotationMatrix(rest)};
  }
  const shoulder=joint("Arm").bone,elbow=joint("ForeArm").bone,wrist=joint("Hand");
  const along=joint("HandMiddle3").point.sub(wrist.point).normalize();
  const across=joint("HandPinky1").point.sub(joint("HandIndex1").point)
    .multiplyScalar(sign).projectOnPlane(along).normalize();
  const chart=new Quaternion().setFromRotationMatrix(new Matrix4()
    .makeBasis(across,along.clone().cross(across),along)).invert();
  const neutral=tilt(flat).multiply(chart);

  // Resolve the thumb's opposition before fitting it across the inside
  // of the knee. This is the same basis used to pose a supporting hand.
  const digits=names.map((name,i)=>{
    const rotation=tilt(i ? -.063 : -.76);
    const joints=[1,2,3].map(k=>joint("Hand"+name+k));
    const origin=xShift(joints[0]!.point.clone().sub(wrist.point).applyQuaternion(neutral),sign);
    const pivot=joints.map(j=>xShift(j.point.clone().sub(wrist.point).applyQuaternion(neutral),sign)
      .sub(origin).applyQuaternion(rotation).add(origin));
    const rest=rotation.clone().multiply(neutral);
    return {joints,origin,pivot,rotation,rest,pads:new Map<number,ReturnType<typeof padLever>>()};
  });

  // Use the fitted, subdivided hand. Keep one sample from the underside
  // of each small patch so seam duplication cannot bias the solution.
  const g=mesh.geometry,p=g.getAttribute("position"),region=g.getAttribute("phalange");
  const id=g.getAttribute("skinIndex"),mass=g.getAttribute("skinWeight");
  const bottom=new Map<number,Vector3>(),lowest=new Map<number,number>();
  const point=new Vector3(),v=new Vector3();
  for(let i=0;i<p.count;i++) {
    if(sign*p.getX(i)<0) continue;
    xShift(point.fromBufferAttribute(p,i).sub(wrist.point).applyQuaternion(neutral),sign);
    const station=region.getX(i),digit=region.getW(i);
    if(point.z>.012 && point.z<.109 && point.y<.006 && (digit<0 || station<.07)) {
      const key=256*Math.floor(point.x/.006)+Math.floor(point.z/.006);
      if((bottom.get(key)?.y??1)>point.y) bottom.set(key,point.clone());
    }
    if(digit<0 || station<=0) continue;
    const part=digits[digit%5]!;
    const w=part.joints.map(j=>{
      let m=0;
      for(let k=0;k<4;k++) if(id.getComponent(i,k)===j.id) m+=mass.getComponent(i,k);
      return m;
    });
    v.subVectors(point,part.origin).applyQuaternion(part.rotation).add(part.origin);
    point.lerp(v,w[0]!+w[1]!+w[2]!);
    if(point.y>.015) continue;
    const key=1000000*digit+256*Math.floor(point.x/.0035)+Math.floor(point.z/.0035);
    if((lowest.get(key)??1)<=point.y) continue;
    lowest.set(key,point.y);
    part.pads.set(key,padLever(point,part.pivot,w,station));
  }
  const pads=Array.from(bottom.values()),tips=digits.map(d=>Array.from(d.pads.values()));

  const limits=tips.flatMap((d,i)=>i===0 ? [] : extendedPads(d,spread[i]!));
  const m=new Matrix4(),a=new Vector3(),b=new Vector3(),c=new Vector3();
  const scale=new Vector3(),r=new Vector3(),q=new Quaternion(),parent=new Quaternion();
  function orientation(inverse:Matrix4,bone:Object3D,out:Quaternion) {
    m.multiplyMatrices(inverse,bone.matrixWorld).decompose(r,out,scale);
    return out.normalize();
  }
  function aim(inverse:Matrix4,bone:Bone,from:Vector3,to:Vector3) {
    orientation(inverse,bone,q).premultiply(parent.setFromUnitVectors(from.normalize(),to.normalize()));
    bone.quaternion.copy(orientation(inverse,bone.parent!,parent).invert()).multiply(q);
    bone.updateMatrixWorld(true);
  }
  return (inverse:Matrix4,leg:LegSection,map:LapMap)=>{
    // Cancel actor scale once. Preserve the pole selected by the chest
    // and upper-arm clearance pass and keep both bone lengths fixed.
    a.setFromMatrixPosition(shoulder.matrixWorld).applyMatrix4(inverse);
    b.setFromMatrixPosition(elbow.matrixWorld).applyMatrix4(inverse);
    c.setFromMatrixPosition(wrist.bone.matrixWorld).applyMatrix4(inverse);
    const upper=a.distanceTo(b),lower=b.distanceTo(c);
    const fit=palmFit(leg,pads,a.clone().applyMatrix4(leg.space),upper+lower,limits);
    if(!fit) return;
    const target=fit.p.clone().applyMatrix4(m.copy(leg.space).invert());
    const bend=hinge(a,target,b.clone().sub(a),upper,lower);
    aim(inverse,shoulder,b.sub(a),bend.clone().sub(a));
    c.setFromMatrixPosition(wrist.bone.matrixWorld).applyMatrix4(inverse);
    aim(inverse,elbow,c.sub(bend),target.sub(bend));

    const palm=tilt(Math.atan2(-leg.axis.y,leg.axis.z))
      .multiply(new Quaternion().setFromEuler(new Euler(fit.pitch,sign*fit.yaw,sign*fit.roll,"YXZ")));
    for(const pad of pads) leg.press(map,v.copy(pad).applyQuaternion(fit.q).add(fit.p),.015);
    const hand=palm.clone().multiply(neutral).multiply(wrist.rest);
    wrist.bone.quaternion.copy(orientation(inverse,elbow,parent).invert()).multiply(hand);
    for(let i=0;i<digits.length;i++) {
      const digit=digits[i]!;
      const turns=digitFit(leg,fit,tips[i]!,i===0,spread[i]!);
      for(const pad of tips[i]!) {
        point.copy(pad.root);
        for(let k=0;k<3;k++) point.add(v.copy(pad.levers[k]!).applyQuaternion(turns[k]!));
        leg.press(map,point.applyQuaternion(fit.q).add(fit.p),i===4 ? .009 : i===0 ? .012 : .0105);
      }
      parent.copy(hand);
      for(let k=0;k<3;k++) {
        const {bone,rest}=digit.joints[k]!,turn=turns[k]!;
        turn.y*=sign;
        turn.z*=sign;
        q.copy(palm).multiply(turn).multiply(digit.rest).multiply(rest);
        bone.quaternion.copy(parent.invert()).multiply(q);
        parent.copy(q);
      }
    }
    wrist.bone.updateMatrixWorld(true);
  };
}

export function restingHands(skin:SkinnedMesh,model:Object3D,suit:SkinnedMesh,field:ReturnType<typeof bindContours>,profile:Profile,map:LapMap) {
  const sections=lapSections(skin,field,map,profile);
  const inverse=new Matrix4();
  let hands:ReturnType<typeof handFit>[]|undefined;
  const pieces=["Skin surface","Knee surface","Compression shorts","Thong","Lower garment","Shorts","Upper garment"];
  return (hand:SkinnedMesh)=>{
    const layers:SkinnedMesh[]=[];
    for(const name of pieces) {
      const mesh=model.getObjectByName(name) as SkinnedMesh|undefined;
      if(mesh?.isSkinnedMesh && mesh.visible) layers.push(mesh);
    }
    if(suit.visible) layers.push(suit);
    inverse.copy(skin.matrixWorld).invert();
    const legs=sections(inverse,layers);
    hands??=[handFit(hand,0),handFit(hand,1)];
    for(let i=0;i<2;i++) hands[i]!(inverse,legs[i]!,map);
    return map;
  };
}
