import { MathUtils, Object3D, Quaternion, Vector3 } from "three";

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
