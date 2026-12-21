// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as THREE from "three";
import { bayOffset, type View } from "../model";
import { phases } from "../bay";
import { project } from "./coordinates";
import { Blocks, masonry, type Point } from "./mesh";

// Use the construction report, including its supply and mobility gates. This
// is a representation of the same project as scripts/island/bay.rs, in metres
// off Mission Bay. The island and its towers are speculative.
export const projectSite = project(-122.379, 37.764);

const pearl = 0xf6e4b9, copper = 0xbf6d46, steel = 0x38595d, glass = 0x60acbc;
const gold = 0xf8bb51, leaves = 0x79aa53, tau = 2 * Math.PI;
const hub: Point = [0, 4, 0], center: Point = [0, 74, 0];
const lagoons: Point[] = [[-10, 68, -80], [6, 74, 92]];
const gardens: Point[] = [[-34, 98, -47], [50, 93, -50], [56, 98, 62], [-37, 100, 55]];
const upper: Point[] = [[-15, 130, -30], [20, 134, 35]];
const radial = ([x,y,z]: Point, r: number, a: number, h = 0): Point =>
  [x + r * Math.cos(a), y + h, z + r * Math.sin(a)];

// Tapered shells and ribbed decks. The last ring can close to a point or
// leave an oculus. The profile gives height, radius, and surface colour.
function shell(b: Blocks, p: Point, profile: Point[], petals = 0) {
  const n = petals ? petals * 4 : 24;
  function node(i: number, [h,r]: Point) {
    const a = i * tau / n;
    return radial(p, petals ? r * (1 + .1 * Math.cos(petals * a)) : r, a, h);
  }
  for (let j = 1; j < profile.length; j++) {
    const u = profile[j-1]!, v = profile[j]!;
    for (let i = 0; i < n; i++) {
      const a = node(i,u), c = node(i+1,u), d = node(i+1,v), e = node(i,v);
      if (!u[1]) b.triangle(a,d,e,v[2]);
      else if (!v[1]) b.triangle(a,c,d,v[2]);
      else b.quad(a,c,d,e,v[2]);
    }
  }
}

function beam(b: Blocks, a: Point, c: Point, w: number, h: number, color: number) {
  const dx = c[0] - a[0], dz = c[2] - a[2], d = Math.hypot(dx,dz) || 1;
  const u = dz / d, v = -dx / d;
  function corner([x,y,z]: Point, side: number, dy: number): Point {
    return [x + side*u*w/2,y+dy,z + side*v*w/2];
  }
  const ends = (p: Point) => [corner(p,-1,0), corner(p,1,0), corner(p,1,h), corner(p,-1,h)];
  const start = ends(a), end = ends(c);
  for (let i = 0; i < 4; i++) {
    const j = (i+1)%4;
    b.quad(start[i]!,end[i]!,end[j]!,start[j]!,color);
  }
}

function link(b: Blocks, a: Point, c: Point) {
  beam(b,a,c,4.8,1.2,steel);
  beam(b,[a[0],a[1]+1.2,a[2]],[c[0],c[1]+1.2,c[2]],4,.35,pearl);
}

function garden(b: Blocks, p: Point, r: number, floating = true) {
  shell(b,p,[[-9,0,0],[-7,r*.34,steel],[-3,r*.84,copper],[-1,r,pearl],[0,r,gold],[0,0,leaves]],8);
  const n = floating ? 8 : 10;
  for (let i = 0; i < n; i++) {
    const a = i * tau / n;
    const [x,y,z] = radial(p,r*.62,a);
    const h = floating ? 6 + 3*(i%3) : 12 + 4*(i%4);
    b.box(x,y,z,r*.32,h,r*.32,i%2 ? pearl : 0xc6ded1,Math.cos(a),Math.sin(a),true);
    b.box(x,y+h,z,r*.36,.55,r*.36,copper,Math.cos(a),Math.sin(a));
    const tree = radial(p, r*.8, a+Math.PI/n);
    b.box(...tree,.55,3,.55,steel);
    shell(b,tree,[[2,0,0],[3,1.5,0x427651],[6,0,leaves]]);
  }
}

// Keep each completed stage as one draw. A long simulation step can finish
// several stages. Rewinding a save hides later additions in the same frame.
function stage(phase: number) {
  const b = new Blocks();
  if (phase === 1) {
    shell(b,hub,[[-8,18,0],[-2,19,steel],[0,17,pearl],[0,0,copper]]);
    shell(b,hub,[[0,13,0],[24,8,glass],[34,7,steel],[36,8,copper],[36,0,pearl]],8);
  } else if (phase === 2) {
    shell(b,hub,[[-7,30,0],[-2,28,steel],[-.1,27,pearl],[-.1,16,leaves]]);
    shell(b,hub,[[36,7,0],[65,6,glass],[70,14,pearl],[72,14,copper],[72,5,leaves],[95,3,glass],[96,0,gold]]);
    for (let i = 0; i < 8; i++) {
      const a = tau*i/8, elbow = radial(hub,21,a+.2,24);
      beam(b,radial(hub,23,a,-1),elbow,2,3,pearl);
      beam(b,elbow,radial(hub,6,a+.4,60),2,3,pearl);
    }
  } else if (phase === 3 || phase === 4) {
    const [x,,z] = lagoons[phase-3]!;
    garden(b,[x,3,z],phase === 3 ? 18 : 20,false);
  } else if (phase === 5) {
    for (const p of lagoons) {
      shell(b,p,[[3-p[1],6,0],[-20,3,glass],[-4,8,pearl]],5);
      garden(b,p,23);
      link(b,p,center);
    }
  } else if (phase === 6) {
    gardens.forEach((p,i) => {
      garden(b,p,14);
      link(b,lagoons[i>>1]!,p);
      link(b,center,p);
    });
  } else if (phase === 7) {
    link(b,upper[0]!,upper[1]!);
    upper.forEach((p,i) => {
      garden(b,p,16);
      link(b,gardens[2*i]!,p);
      link(b,gardens[2*i+1]!,p);
      beam(b,[0,98,0],p,2,2,steel);
    });
  } else if (phase === 8) {
    lagoons.forEach(([x,y,z],i) => {
      const p: Point = [x,142,z];
      shell(b,p,[[y-142,4,0],[-15,3,glass],[-5,6,pearl]],5);
      garden(b,p,25);
      link(b,p,upper[i]!);
    });
    link(b,gardens[0]!,gardens[3]!);
    link(b,gardens[1]!,gardens[2]!);
    shell(b,hub,[[96,2,0],[151,4,glass],[166,26,copper],[170,28,gold],[172,20,pearl],[167,4,steel]],8);
  }
  return b.geometry();
}

const limit = 128;
export class Growth extends THREE.Group {
  private readonly material = masonry();
  private readonly stages: THREE.Mesh[] = [];
  private readonly drones = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({color:0xffde82}), limit);
  private readonly transform = new THREE.Object3D();

  constructor() {
    super();
    this.position.set(projectSite.x,0,projectSite.z);
    this.drones.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.drones.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,95,0),210);
    this.drones.count = 0;
    this.add(this.drones);
  }

  update(v: View, seconds: number) {
    const phase = Math.min(phases.length - 1, v.urban?.[bayOffset] ?? 0);
    while (this.stages.length < phase) {
      const mesh = new THREE.Mesh(stage(this.stages.length+1),this.material);
      mesh.receiveShadow = mesh.castShadow = true;
      this.stages.push(mesh);
      this.add(mesh);
    }
    this.stages.forEach((mesh,i) => { mesh.visible = i < phase; });
    const civic = v.civic;
    this.drones.count = phase && civic ? Math.min(limit,civic.drones) : 0;
    if (!this.drones.count || !civic) return;
    const columns = Math.max(1, Math.min(4, civic.flocks?.length ?? civic.colonies));
    const top = (v.urban![bayOffset + 4]! - v.urban![bayOffset + 2]!) + 4;
    for (let i = 0; i < this.drones.count; i++) {
      const group = i % columns, k = Math.floor(i / columns);
      const flock = civic.flocks?.[group];
      const angle = seconds * (.16 + group*.027) + tau*group/columns - k*.052;
      const pulse = seconds*.64 + k*.32 + (flock?.role ?? group);
      const r = (phase < 3 ? 36 : 81) + 10*Math.cos(pulse);
      const h = top + 18 + 10*Math.sin(pulse) + 5*Math.cos(angle*3);
      this.transform.position.set(r*Math.cos(angle),h,r*Math.sin(angle));
      this.transform.rotation.set(0,-angle,.3*Math.sin(pulse));
      this.transform.scale.set(.86,.48,1.45);
      this.transform.updateMatrix();
      this.drones.setMatrixAt(i,this.transform.matrix);
    }
    this.drones.instanceMatrix.needsUpdate = true;
  }
}
