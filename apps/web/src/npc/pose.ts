import { MathUtils, Matrix4, Object3D, Quaternion, SkinnedMesh, Vector3 } from "three";
import { stepPath } from "./stance";

// The MPFB suit and neck have different weights at the collar. Give both
// surfaces the same transition from torso to clavicle to sleeve in bind space.
export function bindShoulders(mesh: SkinnedMesh) {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  if (!position || !skinIndex || !skinWeight) return;
  const index = (name: string) => mesh.skeleton.bones.findIndex(b => b.name === name);
  const spine = index("Spine2");
  const neck = index("Neck");
  for (const side of ["Left", "Right"]) {
    const shoulder = index(side + "Shoulder");
    const arm = index(side + "Arm");
    if (Math.min(spine, neck, shoulder, arm) < 0) continue;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) * (side === "Left" ? 1 : -1);
      const y = position.getY(i);
      if (x < .04 || x > .29 || y < 1.26 || y > 1.515) continue;
      const lift = MathUtils.smoothstep(x, .052, .19) * MathUtils.smoothstep(y, 1.26, 1.43);
      const sleeve = MathUtils.smoothstep(x, .143, .262);
      const collar = MathUtils.smoothstep(y, 1.425, 1.53);
      const torso = (1 - sleeve) * (1 - lift);
      skinIndex.setXYZW(i, spine, neck, shoulder, arm);
      skinWeight.setXYZW(i, torso * (1 - collar), torso * collar, (1 - sleeve) * lift, sleeve);
    }
  }
}

// GLTFLoader can come from a different Three.js installation in workspace
// tests. Its meshes carry the same public type flag but not the constructor.
function skinned(node:Object3D):node is SkinnedMesh {
  return "isSkinnedMesh" in node && node.isSkinnedMesh===true;
}

export function makePose(root: Object3D) {
  root.updateMatrixWorld(true);
  const joint = (name: string) => {
    const bone = root.getObjectByName(name);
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
  let lastShift=0;
  return (movement: string, angle: number, amplitude = 1, kneeShift = 0) => {
    if(kneeShift!==lastShift) {
      for(const adjust of segments) adjust(kneeShift);
      lastShift=kneeShift;
    }
    const a = MathUtils.degToRad(angle);
    const phase = angle * Math.PI / 50;
    const cycle = (1 - Math.cos(phase)) / 2;
    const walk = movement === "walk";
    const hero = movement === "hero";
    const seated = hero || movement === "heels";
    const table = movement === "cat" || movement === "table";
    const floor = seated || table;
    const arch = movement === "cat" ? (cycle - .5) * amplitude : 0;
    const height = table ? .412 : (hero ? .074 : .158) + .078 * amplitude * cycle;
    const chair = movement === "chair";
    const bend = movement === "squat" ? a : chair ? 1.18 :
      movement === "pulse" ? 1.37 - .42 * amplitude * cycle : 0;
    const raise = movement === "raise" ? a : .16;
    const curl = movement === "curl" ? a : .12;
    root.position.setScalar(0);
    orient("Hips", pitch(table ? 1.21 : 0));
    const lean = table ? 1.45 : seated ? .08 : bend * .34;
    orient("Spine", pitch(lean - .34 * arch));
    orient("Spine1", pitch(lean + .04 * arch));
    orient("Spine2", pitch(lean + .38 * arch));
    orient("Neck", pitch(table ? 1.25 + .72 * arch : .05 * bend));
    const stride = stepPath(angle/100,.36*amplitude,0).z;
    const walkHeight = .853 - .026 * (stride / .2) ** 2;
    for (const [side, sign] of [["Left", 1], ["Right", -1]] as const) {
      const leg = (name: string, child: string, r: number) => {
        const d = positions.get(side + child)!.clone().sub(positions.get(side + name)!);
        const length = Math.hypot(d.y, d.z);
        aim(side + name, side + child, new Vector3(d.x, -length * Math.cos(r), length * Math.sin(r)));
      };
      leg("UpLeg", "Leg", .61 * bend);
      leg("Leg", "Foot", -.39 * bend);
      orient(side + "Foot", new Quaternion());
      if (movement === "calf") orient(side + "Foot", pitch(.46 * amplitude * cycle));
      if (floor) {
        const spread = hero ? .014 : .027;
        const length = positions.get(side + "UpLeg")!.distanceTo(positions.get(side + "Leg")!);
        const forward = Math.sqrt(Math.max(0, length ** 2 - height ** 2 - spread ** 2));
        aim(side + "UpLeg", side + "Leg", new Vector3(sign * spread, -height, forward));
        aim(side + "Leg", side + "Foot", new Vector3(sign * (hero ? .125 : -.038), .033, -.43));
        orient(side + "Foot", pitch(2.43));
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
      // Share elevation with the clavicle. aim() below still targets the
      // requested upper-arm angle in world space, not relative to this lift.
      const elevation = chair ? .24 : .285 * MathUtils.smoothstep(raise, .35, 2.45);
      const shoulder = joint(side + "Shoulder");
      shoulder.quaternion.copy(rest.get("Spine2")!).invert().multiply(rest.get(shoulder.name)!)
        .premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, sign), elevation));
      const upper = new Vector3(sign * Math.sin(raise), -Math.cos(raise), 0);
      if (chair) upper.set(sign * .17, .65, .76);
      if (movement === "pulse" || movement === "squat") upper.z = 1.2 * bend;
      if (seated) upper.set(.05 * sign, -1, .085);
      if (walk) upper.z = -sign * stride * 1.55;
      if (table) upper.set(.04 * sign, -1, .06 + .061 * arch);
      aim(side + "Arm", side + "ForeArm", upper.clone());
      const forearm = upper.normalize().multiplyScalar(Math.cos(curl)).add(new Vector3(0, 0, Math.sin(curl)));
      if (movement === "pulse" || movement === "squat") forearm.y += .36 * bend;
      if (seated) forearm.set(-sign * .066, -.158 - .08 * amplitude * cycle + (hero ? .032 : 0), .175);
      if (table) forearm.set(-sign * .025, -1, .11);
      aim(side + "ForeArm", side + "Hand", forearm.clone());
      aim(side + "Hand", side + "HandMiddle1", floor ? new Vector3(0, table ? -.14 : -.38, 1) : forearm);
      if (table || seated) {
        const wrist = side + "Hand";
        const along = positions.get(wrist + "Middle3")!.clone().sub(positions.get(wrist)!).normalize();
        const across = positions.get(wrist + "Pinky1")!.clone().sub(positions.get(wrist + "Index1")!)
          .multiplyScalar(sign).projectOnPlane(along).normalize();
        const palm = new Matrix4().makeBasis(across, along.clone().cross(across), along);
        orient(wrist, pitch(table ? -.074 : .33).multiply(new Quaternion().setFromRotationMatrix(palm).invert()));
      }
    }
    if (floor) root.position.copy(new Vector3(0, .049, table ? -.04 : .27).sub(point("LeftLeg"))).setX(0);
    else if (walk) root.position.copy(new Vector3(0, .073 + walkHeight, 0).sub(point("LeftUpLeg"))).setX(0);
    else root.position.copy(ankle.clone().sub(point("LeftFoot")));
    if (movement === "calf") {
      const r = .46 * amplitude * cycle;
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
