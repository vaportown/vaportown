import * as T from "three";
import { legDiagram } from "./anatomy";

// Estimated from cross sections of the converted meshes, in meters.
const v = (x: number, y: number, z: number) => new T.Vector3(x,y,z);
export const athlete = "HSR0081-Body-074";
export const stretch = "HSR0102-Body-073";
export const clasp = "HSR0042-Body-018";
type Leg = { hip:T.Vector3; knee:T.Vector3; ankle:T.Vector3 };
const landmarks: Record<string,Leg[]> = {
  [athlete]: [
  { hip:v(-.09,.91,-.064), knee:v(-.192,.51,.108), ankle:v(-.279,.107,.068) },
  { hip:v(.089,.91,-.046), knee:v(.066,.51,-.063), ankle:v(.034,.107,-.086) },
  ],
  [clasp]: [
    { hip:v(-.102,.96,-.061), knee:v(-.13,.52,-.036), ankle:v(-.17,.109,-.078) },
    { hip:v(.105,.96,-.061), knee:v(.134,.52,-.038), ankle:v(.18,.109,-.093) },
  ],
  [stretch]: [
    { hip:v(-.13,.889,.134), knee:v(-.19,.529,.193), ankle:v(-.193,.784,-.132) },
    { hip:v(.054,.889,.104), knee:v(.035,.49,.098), ankle:v(-.016,.106,.081) },
  ],
};
export const scanMotions = (id:string) => id===stretch ? ["squat","pulse","calf","hinge"] :
  ["squat","pulse","walk","march","calf","hinge","chair"];

// A stance foot travels at constant belt speed. Match that speed at both
// ends of swing so the toe doesn't stop abruptly on touchdown.
export function stepPath(phase: number, stride: number, lift: number) {
  const cycle = phase - Math.floor(phase);
  const u = Math.max(0, 2*cycle-1);
  return v(0,lift*Math.sin(Math.PI*u)**2,stride*(.5-2*cycle+2*u*u*(3-2*u)));
}

// Intersect the segment spheres. A nearly straight leg has an ill-conditioned
// bend plane, so guide additional flexion along the shoe rather than sideways.
export function stance(depth: number, motion = "squat", range = 1, soles?: T.Vector3[][], id=athlete) {
  const legs=landmarks[id];
  if (!legs || !scanMotions(id).includes(motion)) throw Error("Unsupported scan movement");
  const single = id===stretch;
  const pelvis = legs[0]!.hip.clone().lerp(legs[1]!.hip,.5);
  const t = Number.isFinite(depth) ? T.MathUtils.clamp(depth,0,1) : 0;
  const amplitude = Number.isFinite(range) ? T.MathUtils.clamp(range,0,1)*(single ? .48 : 1) : 0;
  const stepping = motion === "walk" || motion === "march";
  const bend = amplitude * (motion === "pulse" ? .65+.35*t : motion === "chair" ? .9 :
    motion === "hinge" ? .36*t : stepping ? .32 : motion === "calf" ? 0 : t);
  const shift = v(0,-.123*bend,-.113*bend);
  if (stepping) shift.x = -.036*amplitude*Math.sin(2*Math.PI*t);
  const pitch = new T.Quaternion().setFromAxisAngle(v(1,0,0), motion === "hinge" ? .68*t*amplitude : .28*bend);
  const heel = new T.Quaternion().setFromAxisAngle(v(1,0,0), motion === "calf" ? .26*t*amplitude : 0);
  const feet = legs.map(({ankle},i) => {
    if (stepping) return stepPath(t+i*.5,motion === "walk" ? .25*amplitude : 0,
      (motion === "walk" ? .078 : .16)*amplitude);
    const pivot = v(0,0,single ? .292 : id===clasp ? (i===0 ? .153 : .127) : i === 0 ? .26 : .132);
    const delta = ankle.clone().sub(pivot).applyQuaternion(heel).add(pivot).sub(ankle);
    const sole = soles?.[i];
    if (motion === "calf" && sole?.length) {
      const sample = v(0,0,0);
      let low = Infinity;
      for (const p of sole) low=Math.min(low,sample.copy(p).sub(ankle).applyQuaternion(heel).y);
      delta.y = -low-ankle.y;
    }
    return delta;
  });
  if (motion === "calf") shift.copy(feet[0]!).lerp(feet[1]!,single ? 1 : .5);
  const targets = legs.map(({hip,knee,ankle},i) => {
    if (single && i===0) {
      // The raised shoe is fused to the palm. Carry both in the torso frame.
      const carry = (p:T.Vector3) => p.clone().sub(pelvis).applyQuaternion(pitch).add(pelvis).add(shift);
      return {hip:carry(hip),knee:carry(knee),ankle:carry(ankle),
        flexion:T.MathUtils.radToDeg(knee.clone().sub(hip).angleTo(ankle.clone().sub(knee)))};
    }
    const thigh = hip.distanceTo(knee), shin = ankle.distanceTo(knee);
    const foot = ankle.clone().add(feet[i]!);
    const target = hip.clone().add(shift);
    const axis = target.clone().sub(foot);
    const distance = axis.length();
    axis.normalize();
    const along = (shin*shin - thigh*thigh + distance*distance)/(2*distance);
    const restAxis = hip.clone().sub(ankle).normalize();
    const pole = knee.clone().sub(ankle).projectOnPlane(restAxis).normalize()
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(restAxis,axis));
    const shortening = Math.max(0,hip.distanceTo(ankle)-distance);
    const forward = v(i===0 ? -.16 : .075,0,1).projectOnPlane(axis).normalize();
    // Avoid a hard end to the transition: /world interpolates 33 sampled poses.
    pole.lerp(forward,shortening/(shortening+.012)).normalize();
    const joint = foot.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,shin*shin-along*along)));
    const flexion = T.MathUtils.radToDeg(joint.clone().sub(target).angleTo(foot.clone().sub(joint)));
    return { hip:target, knee:joint, ankle:foot, flexion };
  });
  return { shift, pitch, targets, heel, pelvis };
}

// Follow the free hand to the elbow by connectivity rather than cutting the
// fingers at a coordinate threshold where they nearly touch the thigh.
function freeHand(geometry:T.BufferGeometry) {
  const p=geometry.getAttribute("position"), indices=geometry.index;
  const parent=new Map<string,string>();
  const key=(i:number)=>`${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
  function root(k:string):string {
    let r=k;
    while (parent.has(r)) r=parent.get(r)!;
    if (k!==r) parent.set(k,r);
    return r;
  }
  for(let i=0;i<(indices?.count??p.count);i+=3) {
    const tri=[0,1,2].map(j=>indices?.getX(i+j)??i+j);
    if (tri.some(j=>p.getY(j)>.98)) continue;
    const a=root(key(tri[0]!));
    for(const j of tri.slice(1)) {
      const b=root(key(j));
      if(a!==b) parent.set(b,a);
    }
  }
  const hands=new Set<string>();
  for(let i=0;i<p.count;i++) if(p.getX(i)>.185 && p.getY(i)<.96) hands.add(root(key(i)));
  return (i:number)=>hands.has(root(key(i)));
}

export function rigStance(group: T.Group, face: T.Vector3, id=athlete) {
  const legs=landmarks[id]!;
  const restFace = face.clone();
  const soles: T.Vector3[][] = [[],[]];
  const bones = Array.from({length:9}, () => new T.Bone());
  const skeleton = new T.Skeleton(bones);
  group.add(...bones);
  const surfaces = group.getObjectsByProperty("isMesh", true) as T.Mesh[];
  for (const source of surfaces) {
    const geometry = source.geometry;
    const p = geometry.getAttribute("position");
    const hand = id===stretch ? freeHand(geometry) : undefined;
    const indices = new T.Uint16BufferAttribute(new Uint16Array(p.count*4),4);
    const weights = new T.Float32BufferAttribute(new Float32Array(p.count*4),4);
    for (let i=0;i<p.count;i++) {
      const y = p.getY(i);
      const x = p.getX(i), z=p.getZ(i);
      const lateral = id===athlete ? (y < .22 ? x+.14 : x-.34*z+.04) : x;
      const side = id===stretch ? 1 : lateral < 0 ? 0 : 1;
      const held = id===stretch && y>.44 && (x<-.079 || z<0 || hand?.(i));
      if (held) {
        indices.setXYZW(i,0,0,0,0);
        weights.setXYZW(i,1,0,0,0);
        continue;
      }
      if (y<.04) soles[side]!.push(new T.Vector3().fromBufferAttribute(p,i));
      const thigh = 2 + side, shin = 4 + side;
      const top = T.MathUtils.smoothstep(y,.91,1.13);
      const midline = 1-T.MathUtils.smoothstep(Math.abs(lateral),0,.11);
      const hip = T.MathUtils.smoothstep(y,.69,.95-.15*midline);
      const knee = T.MathUtils.smoothstep(y-legs[side]!.knee.y,-.08,.08);
      const ankle = T.MathUtils.smoothstep(y,.125,.218);
      if (y >= .69) {
        const tail = id!==athlete ? 0 : T.MathUtils.smoothstep(-p.getZ(i),.193,.235) *
          (1-T.MathUtils.smoothstep(Math.abs(p.getX(i)),.085,.13)) *
          (1-T.MathUtils.smoothstep(y,1.28,1.64)) * T.MathUtils.smoothstep(y,1.14,1.21);
        indices.setXYZW(i,0,1,thigh,8);
        weights.setXYZW(i,top-tail,(1-top)*hip,(1-top)*(1-hip),tail);
      } else {
        indices.setXYZW(i,thigh,shin,6+side,0);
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
  const diagram = legDiagram(group);
  const root = v(0,1.61,-.21);
  let lag=0, velocity=0, lastPitch=0;
  function update(depth: number, motion = "squat", range = 1, mode="off", dt=0) {
    const {shift,pitch,targets,heel,pelvis} = stance(depth,motion,range,soles,id);
    const torso = bones[0]!;
    torso.quaternion.copy(pitch);
    torso.position.copy(pelvis).add(shift).sub(pelvis.clone().applyQuaternion(pitch));
    const angle = 2*Math.asin(pitch.x);
    if (dt>0) {
      lag += lastPitch-angle;
      const steps = Math.ceil(dt*240), h = dt/steps;
      for (let i=0;i<steps;i++) {
        velocity -= (190*lag + 16*velocity)*h;
        lag += velocity*h;
      }
    } else lag = velocity = 0;
    lastPitch = angle;
    const tail = bones[8]!;
    tail.quaternion.setFromAxisAngle(v(1,0,0),angle+T.MathUtils.clamp(lag,-.07,.11));
    tail.position.copy(root).applyQuaternion(pitch).add(torso.position).sub(root.clone().applyQuaternion(tail.quaternion));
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
      const shoe = bones[6+i]!;
      shoe.quaternion.copy(heel);
      shoe.position.copy(target.ankle).sub(rest.ankle.clone().applyQuaternion(heel));
    });
    diagram.update(targets,mode);
    group.updateMatrixWorld(true);
    return targets;
  }
  update(0);
  return {update, dispose() {diagram.dispose(); skeleton.dispose();}};
}
