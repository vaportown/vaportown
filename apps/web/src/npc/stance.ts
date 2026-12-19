import * as T from "three";

// Estimated landmarks for HSR0081-Body-074 only, in the converted mesh frame.
const v = (x: number, y: number, z: number) => new T.Vector3(x,y,z);
const legs = [
  { hip:v(-.09,.91,-.064), knee:v(-.192,.51,.108), ankle:v(-.279,.107,.068) },
  { hip:v(.089,.91,-.046), knee:v(.066,.51,-.063), ankle:v(.034,.107,-.086) },
];
const pelvis = legs[0]!.hip.clone().lerp(legs[1]!.hip,.5);

// Intersect the two segment spheres and preserve the captured bend plane.
export function stance(depth: number) {
  const t = Number.isFinite(depth) ? T.MathUtils.clamp(depth,0,1) : 0;
  const shift = v(0,-.123*t,-.113*t);
  const pitch = new T.Quaternion().setFromAxisAngle(v(1,0,0), .28*t);
  const targets = legs.map(({hip,knee,ankle}) => {
    const thigh = hip.distanceTo(knee), shin = ankle.distanceTo(knee);
    const target = hip.clone().add(shift);
    const axis = target.clone().sub(ankle);
    const distance = axis.length();
    axis.normalize();
    const along = (shin*shin - thigh*thigh + distance*distance)/(2*distance);
    const pole = knee.clone().sub(ankle).projectOnPlane(axis).normalize();
    const joint = ankle.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,shin*shin-along*along)));
    return { hip:target, knee:joint, ankle:ankle.clone() };
  });
  return { shift, pitch, targets };
}

export function rigStance(group: T.Group, face: T.Vector3) {
  const restFace = face.clone();
  // Torso, pelvis, two femurs, two shins and one stationary shoe frame.
  const bones = Array.from({length:7}, () => new T.Bone());
  const skeleton = new T.Skeleton(bones);
  group.add(...bones);
  const surfaces = group.getObjectsByProperty("isMesh", true) as T.Mesh[];
  for (const source of surfaces) {
    const geometry = source.geometry;
    const p = geometry.getAttribute("position");
    const indices = new T.Uint16BufferAttribute(new Uint16Array(p.count*4),4);
    const weights = new T.Float32BufferAttribute(new Float32Array(p.count*4),4);
    for (let i=0;i<p.count;i++) {
      const y = p.getY(i);
      const side = p.getX(i) - .34*p.getZ(i) < -.04 ? 0 : 1;
      const thigh = 2 + side, shin = 4 + side;
      const top = T.MathUtils.smoothstep(y,.91,1.13);
      const hip = T.MathUtils.smoothstep(y,.76,.962);
      const knee = T.MathUtils.smoothstep(y,.43,.59);
      const ankle = T.MathUtils.smoothstep(y,.125,.218);
      if (y >= .7) {
        indices.setXYZW(i,0,1,thigh,0);
        weights.setXYZW(i,top,(1-top)*hip,(1-top)*(1-hip),0);
      } else {
        indices.setXYZW(i,thigh,shin,6,0);
        weights.setXYZW(i,knee,(1-knee)*ankle,1-ankle,0);
      }
    }
    geometry.setAttribute("skinIndex",indices);
    geometry.setAttribute("skinWeight",weights);
    const surface = new T.SkinnedMesh(geometry, source.material);
    surface.bind(skeleton,new T.Matrix4());
    surface.castShadow = true;
    surface.frustumCulled = false;
    source.removeFromParent();
    group.add(surface);
  }
  function update(depth: number) {
    const {shift,pitch,targets} = stance(depth);
    const torso = bones[0]!;
    torso.quaternion.copy(pitch);
    torso.position.copy(pelvis).add(shift).sub(pelvis.clone().applyQuaternion(pitch));
    face.copy(restFace).applyQuaternion(pitch).add(torso.position);
    bones[1]!.position.copy(shift);
    function segment(bone: T.Bone, start: T.Vector3, end: T.Vector3, a: T.Vector3, b: T.Vector3) {
      bone.quaternion.setFromUnitVectors(end.clone().sub(start).normalize(),b.clone().sub(a).normalize());
      bone.position.copy(a).sub(start.clone().applyQuaternion(bone.quaternion));
    }
    targets.forEach((target,i) => {
      const rest = legs[i]!;
      segment(bones[2+i]!,rest.hip,rest.knee,target.hip,target.knee);
      segment(bones[4+i]!,rest.ankle,rest.knee,target.ankle,target.knee);
    });
    group.updateMatrixWorld(true);
  }
  return {update, dispose: () => skeleton.dispose()};
}
