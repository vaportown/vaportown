import { BufferAttribute, MathUtils, Object3D, SkinnedMesh, Vector3 } from "three";

// A single illustrative elbow flexor. The muscle belly shortens as the
// insertion on the forearm approaches the origin. No patient parameters.
export function flexor(origin: Vector3, elbow: Vector3, wrist: Vector3) {
  const insertion = wrist.clone().lerpVectors(elbow, wrist, .17);
  const restLength = origin.distanceTo(elbow) + elbow.distanceTo(insertion);
  const length = Math.max(.68 * restLength, origin.distanceTo(insertion));
  // Preserve the volume of a spindle with a fixed longitudinal profile.
  const scale = restLength > 0 ? Math.sqrt(restLength / length) : 1;
  return { length, restLength, scale, expansion: .032 * (scale - 1) };
}

// Sample the same field on any number of independently tessellated layers.
export function armField(start: Vector3, end: Vector3, point: Vector3) {
  const axis = end.clone().sub(start);
  const relative = point.clone().sub(start);
  const t = relative.dot(axis) / axis.lengthSq();
  if (!(t > 0 && t < 1)) return 0;
  const radial = relative.addScaledVector(axis, -t);
  const front = MathUtils.smoothstep(radial.z, -.018, .04);
  const falloff = 1 - MathUtils.smoothstep(radial.length(), .066, .089);
  return front * falloff * Math.sin(Math.PI * t) ** 2;
}

export function bindArms(model: Object3D, layers: Map<SkinnedMesh, BufferAttribute>) {
  const arms = ["Left", "Right"].map(side => {
    const upper = model.getObjectByName(side + "Arm")!;
    const lower = model.getObjectByName(side + "ForeArm")!;
    const hand = model.getObjectByName(side + "Hand")!;
    const start = upper.getWorldPosition(new Vector3());
    const end = lower.getWorldPosition(new Vector3());
    const bindings = Array.from(layers, ([mesh, base]) => {
      const { position, normal } = mesh.geometry.attributes;
      const samples: { i: number; p: Vector3; offset: Vector3 }[] = [];
      for (let i = 0; i < base.count; i++) {
        const p = new Vector3().fromBufferAttribute(base, i);
        const weight = armField(start, end, p);
        if (weight > 0 && Math.abs(p.x) > .21) samples.push({ i, p, offset: new Vector3().fromBufferAttribute(normal!, i).multiplyScalar(weight) });
      }
      return (expansion: number) => {
        const v = new Vector3();
        for (const { i, p, offset } of samples) {
          v.copy(p).addScaledVector(offset, expansion);
          base.setXYZ(i, v.x, v.y, v.z);
          position!.setXYZ(i, v.x, v.y, v.z);
        }
        position!.needsUpdate = true;
      };
    });
    return () => {
      const a = upper.getWorldPosition(new Vector3());
      const b = lower.getWorldPosition(new Vector3());
      const c = hand.getWorldPosition(new Vector3());
      const state = flexor(a, b, c);
      for (const apply of bindings) apply(state.expansion);
    };
  });
  return () => { for (const update of arms) update(); };
}
