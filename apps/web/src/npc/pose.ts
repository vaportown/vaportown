import { MathUtils, Object3D, Quaternion, SkinnedMesh, Vector3 } from "three";

// The MPFB suit and neck have different weights at the collar. Give both
// surfaces the same transition from torso to clavicle to sleeve in bind space.
function bindShoulders(mesh: SkinnedMesh) {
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
    if (node instanceof SkinnedMesh && /(\.body|casualsuit01)$/.test(node.material.name)) bindShoulders(node);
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
  return (movement: string, angle: number) => {
    const a = MathUtils.degToRad(angle);
    const bend = movement === "squat" ? a : 0;
    const raise = movement === "raise" ? a : .16;
    const curl = movement === "curl" ? a : .12;
    root.position.setScalar(0);
    orient("Spine", pitch(bend * .27));
    orient("Neck", pitch(.05 * bend));
    for (const [side, sign] of [["Left", 1], ["Right", -1]] as const) {
      const leg = (name: string, child: string, r: number) => {
        const d = positions.get(side + child)!.clone().sub(positions.get(side + name)!);
        const length = Math.hypot(d.y, d.z);
        aim(side + name, side + child, new Vector3(d.x, -length * Math.cos(r), length * Math.sin(r)));
      };
      leg("UpLeg", "Leg", .61 * bend);
      leg("Leg", "Foot", -.39 * bend);
      orient(side + "Foot", new Quaternion());
      // Share elevation with the clavicle. aim() below still targets the
      // requested upper-arm angle in world space, not relative to this lift.
      const elevation = .285 * MathUtils.smoothstep(raise, .35, 2.45);
      const shoulder = joint(side + "Shoulder");
      shoulder.quaternion.copy(rest.get("Spine2")!).invert().multiply(rest.get(shoulder.name)!)
        .premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, sign), elevation));
      const upper = new Vector3(sign * Math.sin(raise), -Math.cos(raise), 0);
      aim(side + "Arm", side + "ForeArm", upper.clone());
      const forearm = upper.multiplyScalar(Math.cos(curl)).add(new Vector3(0, 0, Math.sin(curl)));
      aim(side + "ForeArm", side + "Hand", forearm.clone());
      aim(side + "Hand", side + "HandMiddle1", forearm);
    }
    root.position.copy(ankle.clone().sub(point("LeftFoot")));
    root.updateMatrixWorld(true);
    const thigh = point("LeftUpLeg").sub(point("LeftLeg"));
    const shin = point("LeftLeg").sub(point("LeftFoot"));
    const arm = point("LeftArm").sub(point("LeftForeArm"));
    const wrist = point("LeftForeArm").sub(point("LeftHand"));
    return MathUtils.radToDeg(movement === "squat" ? thigh.angleTo(shin) :
      movement === "curl" ? arm.angleTo(wrist) : arm.angleTo(new Vector3(0, 1, 0)));
  };
}
