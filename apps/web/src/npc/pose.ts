import { neckBinding } from "./fitness-neck-bind";
import { bareContact } from "./fitness-contact";
import { heelBalance } from "./fitness-kinetic-heel";
import { raiseGirdle } from "./fitness-scapula";
import { supportingFingers } from "./fitness-hand-floor";
import { handPostures, type HandAction } from "./fitness-hands";
import { MathUtils, Matrix4, Object3D, Quaternion, SkinnedMesh, Vector3 } from "three";
import { fitCapture, type Captures, type FootPlacement } from "./fitness-capture";
import { stepPath } from "./stance";

const shoulderRig=new WeakSet<SkinnedMesh["geometry"]>();

// The MPFB suit and neck have different weights at the collar. Give both
// surfaces the same transition from torso to clavicle to sleeve in bind space.
export function bindShoulders(mesh: SkinnedMesh) {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  if (!position || !skinIndex || !skinWeight || shoulderRig.has(mesh.geometry)) return;
  shoulderRig.add(mesh.geometry);
  const finishNeck=neckBinding(mesh);
  const index = (name: string) => mesh.skeleton.bones.findIndex(b => b.name === name);
  const spine = index("Spine2");
  const neck = index("Neck");
  // Fade the source rib weights into the upper spine below the
  // shoulder. Replacing the last row all at once buckles the fitted
  // front when the two vertebrae turn by different amounts.
  if(spine>=0) for(let i=0;i<position.count;i++) {
    const y=position.getY(i),x=Math.abs(position.getX(i));
    if(y<1.126 || y>=1.23 || x>.226) continue;
    const rise=MathUtils.smoothstep(y,1.126,1.23)*MathUtils.smoothstep(position.getZ(i),.018,.108)
      *MathUtils.smoothstep(x,.019,.058)*(1-MathUtils.smoothstep(x,.179,.226));
    if(!rise) continue;
    let root=-1;
    for(let k=0;k<4;k++) if(skinIndex.getComponent(i,k)===spine) root=k;
    if(root<0) continue;
    for(let k=0;k<4;k++) {
      const w=skinWeight.getComponent(i,k);
      skinWeight.setComponent(i,k,w*(1-rise)+(k===root ? rise : 0));
    }
  }
  for (const side of ["Left", "Right"]) {
    const shoulder = index(side + "Shoulder");
    const arm = index(side + "Arm");
    if (Math.min(spine, neck, shoulder, arm) < 0) continue;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) * (side === "Left" ? 1 : -1);
      const y = position.getY(i);
      if (x < .04 || x > .32 || y < 1.23 || y > 1.515) continue;
      // Anchor the front of the chest below the pectoral fold. The
      // clavicle carries the upper edge while the torso supports the base.
      const chest = MathUtils.smoothstep(position.getZ(i), .08, .15) *
        (1 - MathUtils.smoothstep(x, .125, .226)) * (1 - MathUtils.smoothstep(y, 1.28, 1.36));
      const lift = MathUtils.smoothstep(x, .04, .26) * MathUtils.smoothstep(y, 1.23, 1.35) * (1 - 0.25 * chest);
      // Spread rotation across the deltoid. A shorter blend pinches the
      // upper arm against the collar as it passes shoulder height.
      const inner = 0.017 * (1 - MathUtils.smoothstep(y, 1.28, 1.34));
      // The anterior fold stays closer to the chest than the back of the
      // arm. Taper the cap into the clavicle as it approaches the neck.
      const wrap = 0.18 * (position.getZ(i) - .02) + .35 * Math.max(0, y - 1.39);
      // Leave the lower ribs on the torso during abduction.
      const trunk = (1 - MathUtils.smoothstep(x, .148, .223)) * (1 - MathUtils.smoothstep(y, 1.273, 1.394));
      const cap = MathUtils.smoothstep(x + inner - wrap, .118, .32) * (1 - .125 * chest) * (1 - .78 * trunk);
      // Taper the clavicle and spine weights along the humerus. A
      // blend based only on width pulls the inside of a raised biceps
      // toward the ribs almost as far as the elbow.
      const along = .66966 * (x - .181) - .74265 * (y - 1.398);
      const away = .74265 * (x - .181) + .66966 * (y - 1.398);
      const radius = Math.hypot(away, position.getZ(i) - .02);
      const shaft = MathUtils.smoothstep(along, .078, .15) * MathUtils.smoothstep(x, .16, .221)
        * (1 - MathUtils.smoothstep(radius, .066, .088));
      const sleeve = cap + (1 - cap) * shaft;
      const collar = MathUtils.smoothstep(y, 1.425, 1.53);
      const torso = (1 - sleeve) * (1 - lift);
      skinIndex.setXYZW(i, spine, neck, shoulder, arm);
      skinWeight.setXYZW(i, torso * (1 - collar), torso * collar, (1 - sleeve) * lift, sleeve);
    }
  }
  finishNeck?.();
}

// GLTFLoader can come from a different Three.js installation in workspace
// tests. Its meshes carry the same public type flag but not the constructor.
function skinned(node:Object3D):node is SkinnedMesh {
  return "isSkinnedMesh" in node && node.isSkinnedMesh===true;
}

export function makePose(root: Object3D, captures?:Captures, prop?:Object3D) {
  const joints=new Map<string,Object3D>();
  root.traverse(o=>{if(!joints.has(o.name)) joints.set(o.name,o);});
  root.updateMatrixWorld(true);
  const joint = (name: string) => {
    const bone = joints.get(name);
    if (!bone) throw Error(`Missing joint ${name}`);
    return bone;
  };
  const point = (name: string) => joint(name).getWorldPosition(new Vector3());
  const rest = new Map<string, Quaternion>();
  const positions = new Map<string, Vector3>();
  root.traverse(node => {
    if (skinned(node) && !Array.isArray(node.material) && /(\.body|casualsuit01)$/.test(node.material.name)) bindShoulders(node);
    rest.set(node.name, node.getWorldQuaternion(new Quaternion()));
    positions.set(node.name, node.getWorldPosition(new Vector3()));
  });
  function orient(name: string, rotation: Quaternion) {
    const bone = joint(name);
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(new Quaternion()).invert())
      .multiply(rotation).multiply(rest.get(name)!);
  }
  function aim(name: string, child: string, direction: Vector3) {
    const from = positions.get(child)!.clone().sub(positions.get(name)!).normalize();
    orient(name, new Quaternion().setFromUnitVectors(from, direction.normalize()));
  }
  const pitch = (a: number) => new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), a);
  const ankle = point("LeftFoot");
  const toe = point("LeftToeBase").sub(ankle);
  const sole: {mesh:SkinnedMesh;index:number}[] = [];
  const contact=new Vector3();
  root.traverse(node => {
    if (!skinned(node) || Array.isArray(node.material) || !node.material.name.endsWith(".body")) return;
    const p = node.geometry.getAttribute("position");
    for (let i=0;i<p.count;i++) if (p.getY(i)<.035) sole.push({mesh:node,index:i});
  });
  const segments=["Left","Right"].map(side=>{
    const knee=joint(side+"Leg"),foot=joint(side+"Foot");
    const bindKnee=knee.position.clone(),bindFoot=foot.position.clone();
    const restKnee=positions.get(knee.name)!.clone();
    const thigh=restKnee.clone().sub(positions.get(side+"UpLeg")!);
    const shin=positions.get(foot.name)!.clone().sub(restKnee);
    return (shift:number)=>{
      // Move the bind knee along the hip-to-ankle axis. Rotate each local
      // offset back into its parent frame so the ankle target stays fixed.
      const delta=thigh.clone().add(shin).normalize().multiplyScalar(shift);
      positions.get(knee.name)!.copy(restKnee).add(delta);
      knee.position.copy(bindKnee).add(delta.clone().applyQuaternion(rest.get(side+"UpLeg")!.clone().invert()));
      foot.position.copy(bindFoot).sub(delta.applyQuaternion(rest.get(knee.name)!.clone().invert()));
    };
  });
  const plant=supportingFingers(joint);
  const fingers=handPostures(positions,rest,joint);
  const mesh=sole[0]?.mesh;
  const support=captures && mesh ? bareContact(mesh) : undefined;
  const replay=captures && fitCapture(root,positions,orient,point,prop,support);
  const extra=["Head","LeftToeBase","RightToeBase"].map(name=>{
    const bone=joint(name);
    return {bone,bind:bone.quaternion.clone()};
  });
  let captured=false;
  let lastShift=0;
  return (movement: string, angle: number, amplitude = 1, kneeShift = 0, footing?:FootPlacement, action?:HandAction) => {
    if(kneeShift!==lastShift) {
      for(const adjust of segments) adjust(kneeShift);
      lastShift=kneeShift;
    }
    const take=captures?.get(movement);
    if(take && replay) {
      for(const shape of fingers) shape(movement,angle/100,action);
      captured=true;
      return replay(take,angle/100,footing,movement);
    }
    // A portrait can pose the head between procedural body samples.
    for(const {bone,bind} of extra) bone.quaternion.copy(bind);
    if(captured) {
      if(prop) prop.visible=false;
      captured=false;
    }
    const a = MathUtils.degToRad(angle);
    const phase = angle * Math.PI / 50;
    const cycle = (1 - Math.cos(phase)) / 2;
    const calf=movement==="calf" ? heelBalance(angle/100,amplitude,toe) : undefined;
    const tilt=calf?.tilt??0;
    const walk = movement === "walk";
    const hero = movement === "hero";
    const seated = hero || movement === "heels";
    const table = movement === "cat" || movement === "table";
    const floor = seated || table;
    const arch = movement === "cat" ? (cycle - .5) * amplitude : 0;
    // The anterior knee supports the shin. Keep the hand and toe
    // contact heights while changing the distance to the floor.
    let floorZ=table ? -.04 : .27;
    const kneeHeight=.062;
    const rise=footing?.kneel??0;
    const height = table ? .461-kneeHeight : (hero ? .137 : .178) + rise + (.078-.27*rise) * amplitude * cycle;
    const chair = movement === "chair";
    const bend = movement === "squat" ? a : chair ? 1.18 :
      movement === "pulse" ? 1.37 - .42 * amplitude * cycle : 0;
    const raise = movement === "raise" ? a : .16;
    const curl = movement === "curl" ? a : .12;
    root.position.setScalar(0);
    orient("Hips", pitch(table ? 1.311 : .18*tilt));
    const lean = table ? 1.45 : seated ? .08 : bend * .34 + .42*tilt;
    orient("Spine", pitch(lean - .34 * arch));
    orient("Spine1", pitch(lean + .04 * arch));
    orient("Spine2", pitch(lean + .38 * arch));
    orient("Neck", pitch(table ? 1.25 + .72 * arch : .05 * bend + .21*tilt));
    const stride = stepPath(angle/100,.36*amplitude,0).z;
    const walkHeight = .853 - .026 * (stride / .2) ** 2;
    for (const [side, sign] of [["Left", 1], ["Right", -1]] as const) {
      const leg = (name: string, child: string, r: number) => {
        const d = positions.get(side + child)!.clone().sub(positions.get(side + name)!);
        const length = Math.hypot(d.y, d.z);
        aim(side + name, side + child, new Vector3(d.x, -length * Math.cos(r), length * Math.sin(r)));
      };
      leg("UpLeg", "Leg", .61 * bend - tilt);
      leg("Leg", "Foot", -.39 * bend - tilt);
      orient(side + "Foot", new Quaternion());
      if (calf) {
        // Raise the heel around the ball while the toes stay planted.
        orient(side + "Foot",pitch(calf.roll));
        orient(side + "ToeBase",new Quaternion());
      }
      if (floor) {
        const spread = hero ? .014 : .027;
        const length = positions.get(side + "UpLeg")!.distanceTo(positions.get(side + "Leg")!);
        const forward = Math.sqrt(Math.max(0, length ** 2 - height ** 2 - spread ** 2));
        if(table && sign>0) {
          // Keep the supporting palms at the same horizontal target.
          const start=Math.sqrt(Math.max(0,length**2-.412**2-spread**2));
          floorZ+=forward-start;
        }
        aim(side + "UpLeg", side + "Leg", new Vector3(sign * spread, -height, forward));
        // Lower the distal shin as the foot points. In Hero the shins
        // splay to the sides, so the ankle comes slightly lower.
        const ankleHeight=hero ? .0475 : seated ? .052 : .082;
        aim(side + "Leg", side + "Foot", new Vector3(sign * (hero ? .125 : -.038), ankleHeight-kneeHeight, -.43));
        orient(side + "Foot", pitch(hero ? 2.623 : seated ? 2.599 : 2.43));
      } else if (walk) {
        // Solve the knee from the two segment lengths and a moving ankle target.
        const {y: lift,z} = stepPath(angle/100 + (sign < 0 ? .5 : 0),.36*amplitude,.079*amplitude);
        const h = walkHeight - lift;
        const segment = (p: string, q: string) => {
          const delta = positions.get(side + p)!.clone().sub(positions.get(side + q)!);
          return Math.hypot(delta.y, delta.z);
        };
        const thigh = segment("UpLeg", "Leg");
        const shin = segment("Leg", "Foot");
        const reach = Math.hypot(h, z);
        const alpha = Math.atan2(z, h);
        const offset = (u: number, v: number) => Math.acos(MathUtils.clamp((reach ** 2 + u ** 2 - v ** 2) / (2 * u * reach), -1, 1));
        leg("UpLeg", "Leg", alpha + offset(thigh, shin));
        leg("Leg", "Foot", alpha - offset(shin, thigh));
        orient(side + "Foot", pitch(2.7 * lift));
      }
      // Orient the socket first, then aim the humerus at the requested
      // world angle. Captured shoulder paths bypass this procedural pose.
      const reach = MathUtils.smoothstep(bend, 0, 1.45);
      const girdle = raiseGirdle(raise);
      const elevation = chair ? .46 : .08 * reach + girdle.elevation;
      const protraction = chair ? .16 : .30 * reach - girdle.retraction;
      const shoulder = joint(side + "Shoulder");
      shoulder.quaternion.copy(rest.get("Spine2")!).invert().multiply(rest.get(shoulder.name)!)
        .premultiply(new Quaternion().setFromAxisAngle(new Vector3(-1, 0, 0), girdle.posterior))
        .premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, sign), elevation))
        .premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, -sign, 0), protraction));
      const upper = new Vector3(sign * Math.sin(raise), -Math.cos(raise), 0);
      if (chair) upper.set(sign * .17, .65, .76);
      if (movement === "pulse" || movement === "squat") upper.z = 1.2 * bend;
      if (seated) upper.set(.05 * sign, -1, .085);
      if (walk) upper.z = -sign * stride * 1.55;
      if (table) upper.set(.04 * sign, -1, .06 + .061 * arch);
      aim(side + "Arm", side + "ForeArm", upper.clone());
      // Rotate around the posed upper arm. This preserves the elbow
      // target and the hand supports in floor poses.
      const twist = table ? .48 : chair ? -.18 : .30 * reach - girdle.external;
      if (twist) {
        const arm = joint(side + "Arm");
        const turn = new Quaternion().setFromAxisAngle(upper.clone().normalize(), sign * twist);
        const world = arm.getWorldQuaternion(new Quaternion()).premultiply(turn);
        arm.quaternion.copy(shoulder.getWorldQuaternion(new Quaternion()).invert()).multiply(world);
      }
      const forearm = upper.clone().normalize().multiplyScalar(Math.cos(curl)).add(new Vector3(0, 0, Math.sin(curl)));
      if (movement === "pulse" || movement === "squat") forearm.y += .36 * bend;
      if (seated) forearm.set(-sign * .066, -.158 - .08 * amplitude * cycle + (hero ? .032 : 0), .175);
      if (table) forearm.set(-sign * .025, -1, .11);
      if ((movement === "pulse" || movement === "squat") && bend > 0) {
        // The two reach directions define one hinge plane. Ease both
        // upper-arm and forearm rotation towards it as the load comes
        // forward. Leave the hand at its own world-space bearing.
        const arm = side + "Arm", elbow = side + "ForeArm", wrist = side + "Hand";
        const humerus = positions.get(elbow)!.clone().sub(positions.get(arm)!);
        const radius = positions.get(wrist)!.clone().sub(positions.get(elbow)!);
        const crease = humerus.cross(radius).normalize();
        const plane = upper.clone().cross(forearm).normalize();
        const gain = MathUtils.smootherstep(bend, .03, 1.21);
        const align = (name: string) => {
          const q = joint(name).getWorldQuaternion(new Quaternion()).multiply(rest.get(name)!.clone().invert());
          const from = crease.clone().applyQuaternion(q);
          const onto = new Quaternion().setFromUnitVectors(from, plane);
          orient(name, q.slerp(onto.multiply(q), gain));
        };
        align(arm);
        aim(elbow, wrist, forearm.clone());
        align(elbow);
      } else aim(side + "ForeArm", side + "Hand", forearm.clone());
      aim(side + "Hand", side + "HandMiddle1", floor ? new Vector3(0, table ? -.14 : -.38, 1) : forearm);
      if (table || seated) {
        const wrist = side + "Hand";
        const along = positions.get(wrist + "Middle3")!.clone().sub(positions.get(wrist)!).normalize();
        const across = positions.get(wrist + "Pinky1")!.clone().sub(positions.get(wrist + "Index1")!)
          .multiplyScalar(sign).projectOnPlane(along).normalize();
        const palm = new Matrix4().makeBasis(across, along.clone().cross(across), along);
        orient(wrist, pitch(table ? .19 : Math.asin(height/.418)+0.054).multiply(new Quaternion().setFromRotationMatrix(palm).invert()));
      }
    }
    for(const shape of fingers) shape(movement,angle/100,action);
    if(floor) plant(table,action?.broad);
    if (floor) root.position.copy(new Vector3(0,kneeHeight,floorZ).sub(point("LeftLeg"))).setX(0);
    else if (walk) root.position.copy(new Vector3(0, .073 + walkHeight, 0).sub(point("LeftUpLeg"))).setX(0);
    else root.position.copy(ankle.clone().sub(point("LeftFoot")));
    if (calf) {
      const r = calf.roll;
      root.position.add(toe).sub(toe.clone().applyQuaternion(pitch(r)));
      // Measure the posed toes: their skin blends several joint transforms.
      root.updateMatrixWorld(true);
      let low=Infinity;
      for (const {mesh,index} of sole) {
        mesh.getVertexPosition(index,contact).applyMatrix4(mesh.matrixWorld);
        low=Math.min(low,contact.y);
      }
      if (sole.length) root.position.y-=low;
    }
    root.updateMatrixWorld(true);
    const thigh = point("LeftUpLeg").sub(point("LeftLeg"));
    const shin = point("LeftLeg").sub(point("LeftFoot"));
    const arm = point("LeftArm").sub(point("LeftForeArm"));
    const wrist = point("LeftForeArm").sub(point("LeftHand"));
    return MathUtils.radToDeg(movement === "squat" || chair || movement === "pulse" ? thigh.angleTo(shin) :
      movement === "curl" ? arm.angleTo(wrist) : arm.angleTo(new Vector3(0, 1, 0)));
  };
}
