// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as THREE from "three";

export interface Incident {
  kind: "wildfire" | "flood" | "quake";
  time: number;
  x: number;
  z: number;
  ground: number;
  water: number;
  radius: number;
  wind?: number;
  groundAt(x: number, z: number): number;
  sites: {
    x: number;
    z: number;
    y: number;
    h: number;
    heat: number;
    age?: number;
    w?: number;
    d?: number;
    u?: number;
    v?: number;
    phase: "standing" | "falling" | "clearing" | "building";
    progress: number;
  }[];
}

type Site = Incident["sites"][number];
const { sin, cos, PI } = Math;
const tau = PI * 2;
const fract = (x: number) => x - Math.floor(x);
const navy = 0x193149, amber = 0xff980c, steel = 0x455669;

// Each batch reuses one transform and streams only its active prefix. Work in
// incident-relative coordinates so distant districts keep sub-metre detail.
class Batch extends THREE.InstancedMesh {
  private readonly transform = new THREE.Matrix4();
  private readonly tint = new THREE.Color();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private readonly capacity: number) {
    super(geometry, material, capacity);
    this.setColorAt(0, this.tint);
    this.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.frustumCulled = false;
    this.count = 0;
  }

  private emit(color: number) {
    if (this.count >= this.capacity) return;
    this.setColorAt(this.count, this.tint.setHex(color));
    this.setMatrixAt(this.count++, this.transform);
  }

  part(x: number, y: number, z: number, w: number, h: number, d: number, color: number, yaw = 0) {
    const u = cos(yaw), v = sin(yaw);
    this.transform.set(
      w*u, 0, -d*v, x,
      0, h, 0, y,
      w*v, 0, d*u, z,
      0, 0, 0, 1,
    );
    this.emit(color);
  }

  beam(x: number, y: number, z: number, a: number, b: number, c: number, width: number, ink: number) {
    const dx = a - x, dy = b - y, dz = c - z;
    const span = Math.hypot(dx, dz), length = Math.hypot(span, dy);
    if (length < .001) return;
    const u = span ? -dz / span : 1, v = span ? dx / span : 0;
    this.transform.set(
      u*width, dx, -v*dy*width/length, (x+a)/2,
      0, dy, (v*dx-u*dz)*width/length, (y+b)/2,
      v*width, dz, u*dy*width/length, (z+c)/2,
      0, 0, 0, 1,
    );
    this.emit(ink);
  }

  upload() {
    this.visible = this.count > 0;
    if (!this.visible) return;
    for (const attribute of [this.instanceMatrix, this.instanceColor!]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }
}

// The water level comes from the simulation. Reuse a terrain sample grid
// while it rises or recedes, so higher ground interrupts the moving front.
class Inundation extends THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  private readonly clock = { value: 0 };
  private readonly floor = new THREE.BufferAttribute(new Float32Array(49 * 49), 1);
  private cx = NaN;
  private cz = NaN;

  constructor() {
    super(new THREE.PlaneGeometry(2, 2, 48, 48).rotateX(-PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.geometry.setAttribute("bed", this.floor);
    this.renderOrder = 1;
    this.visible = false;
    this.material.forceSinglePass = true;
    this.material.onBeforeCompile = shader => {
      shader.uniforms.rainTime = this.clock;
      const varying = "varying vec3 waves;\n";
      shader.vertexShader = varying + "attribute float bed;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", `
        #include <begin_vertex>
        waves = vec3(position.xz, modelMatrix[3].y - bed);`);
      shader.fragmentShader = varying + "uniform float rainTime;\n" + shader.fragmentShader.replace(
        "#include <color_fragment>", `
        vec2 p = waves.xy;
        float r = length(p) + .024*sin(14.*p.x+16.*p.y) + .03*sin(10.*p.y-4.*p.x);
        p += vec2(.016*sin(36.*p.y+rainTime*.2), .032*cos(31.*p.x-7.*p.y-rainTime*.15));
        float ripple = sin(135.*p.x+217.*p.y-rainTime*3.+2.*sin(p.x*57.+rainTime))
                     * cos(96.*p.y-24.*p.x-rainTime);
        float depth = waves.z + .05*ripple;
        float glint = smoothstep(.56,.98,ripple) * (1.-smoothstep(.003,.014,fwidth(p.y)));
        float foam = (1.-smoothstep(.02,.24,depth)) * (.38+.26*ripple);
        vec3 tide = mix(vec3(.08,.34,.41),vec3(.016,.094,.17),smoothstep(.0,3.0,depth));
        diffuseColor.rgb = mix(tide,vec3(.60,.91,.94),glint*.44+foam);
        diffuseColor.a = smoothstep(.0,.14,depth)*(1.-smoothstep(.76,.99,r))*.78;`);
    };
  }

  update(s: Incident) {
    this.visible = s.kind === "flood" && s.water > -10 && s.radius > 0;
    if (!this.visible) return;
    this.clock.value = s.time;
    this.position.y = s.water;
    if (this.cx === s.x && this.cz === s.z && this.scale.x === s.radius) return;
    this.cx = s.x;
    this.cz = s.z;
    this.scale.set(s.radius, 1, s.radius);
    const points = this.geometry.getAttribute("position");
    for (let i = 0; i < points.count; i++) {
      const x = s.x + s.radius * points.getX(i), z = s.z + s.radius * points.getZ(i);
      this.floor.setX(i, s.groundAt(x, z));
    }
    this.floor.needsUpdate = true;
  }
}

function roofHeight(site: Site) {
  if (site.phase === "building") return site.h*site.progress;
  if (site.phase === "clearing") return 0;
  if (site.phase === "standing") return site.h;
  // Follow the initial downward velocity of the released structural bays.
  const t = site.age ?? site.progress*5;
  return Math.max(.5, site.h - 1.1*t - 4.905*t*t);
}

function plumeMaterial() {
  const material = new THREE.MeshLambertMaterial({ transparent: true, opacity: .58, depthWrite: false });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\n diffuseColor.a *= pow(abs(dot(normal,normalize(vViewPosition))),2.7);");
  };
  return material;
}

function flare() {
  const geo = new THREE.IcosahedronGeometry(.5, 1);
  const pos = geo.getAttribute("position");
  const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  for (let i = 0; i < pos.count; i++) {
    const height = pos.getY(i) + .5;
    const width = 1.25 - .84*height;
    pos.setXYZ(i,pos.getX(i)*width,pos.getY(i),pos.getZ(i)*width);
    colors.setXYZ(i,1,2.25*(1-height)**2+.05,.9-height*.8);
  }
  return geo.setAttribute("color",colors);
}

export class ResponseCrews extends THREE.Group {
  private readonly solids = new Batch(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), 3200);
  private readonly lights = new Batch(flare(), new THREE.MeshBasicMaterial({vertexColors:true}), 720);
  private readonly vapor = new Batch(new THREE.IcosahedronGeometry(.5, 1),
    plumeMaterial(), 512);
  private readonly drops = new Batch(new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: .54, depthWrite: false }), 1400);
  private readonly water = new Inundation();

  constructor() {
    super();
    this.vapor.renderOrder = 2;
    this.drops.renderOrder = 3;
    this.add(this.solids, this.lights, this.vapor, this.drops, this.water);
  }

  private responder(s: Incident, site: Site, direction: number, offset: number) {
    const b = this.solids;
    // Walk a narrow circuit along the frontage and turn at its ends.
    const along = Math.min(12, (site.w ?? 12)*.42);
    const t = direction + s.time*1.58/along + offset*PI;
    const across = (site.d ?? 12)/1.8 + 2.9 + .78*sin(t);
    const rx = site.u ?? 1, rz = site.v ?? 0;
    const x = site.x - s.x + rz*across + rx*along*cos(t);
    const z = site.z - s.z - rx*across + rz*along*cos(t);
    const a = Math.atan2(rz,rx) + Math.atan2(-.78*cos(t),-along*sin(t)) - PI/2;
    const ground = s.groundAt(x + s.x, z + s.z);
    if (s.water > ground + .35) return;
    const u = -sin(a), v = cos(a), gait = s.time * 6.7 + offset * PI;
    const y = ground + .14;
    const bob = .036 * Math.cos(gait*2);
    b.part(x, y+1.17+bob, z, .27, .56, .46, 0xff6511, a + PI/2);
    b.part(x, y+1.13+bob, z, .29, .09, .48, 0xe6fd95, a + PI/2);
    b.part(x, y+1.60+bob, z, .22, .26, .22, 0xbb8058, a + PI/2);
    b.part(x+.04*u, y+1.74+bob, z+.04*v, .35, .14, .31, 0xffcf3e, a + PI/2);
    for (const side of [-1, 1]) {
      const stride = side * sin(gait), lift = Math.max(0, side * cos(gait));
      const hx = x - .12*v*side, hz = z + .12*u*side;
      const k = .15*stride+.16*lift, f = .31*stride;
      const knee = y+.49+.09*lift, foot = y+.06+.16*lift;
      b.beam(hx,y+.94+bob,hz,hx+k*u,knee,hz+k*v,.17,navy);
      b.beam(hx+k*u,knee,hz+k*v,hx+f*u,foot,hz+f*v,.15,steel);
      b.part(hx+(f+.05)*u,foot,hz+(f+.05)*v,.28,.13,.17,navy,a+PI/2);
      const sx = x - .28*v*side, sz = z + .28*u*side;
      const elbow = -.14*stride, hand = elbow+.16-.11*stride;
      b.beam(sx,y+1.37+bob,sz,sx+elbow*u,y+1.1+bob,sz+elbow*v,.13,0xe55519);
      b.beam(sx+elbow*u,y+1.1+bob,sz+elbow*v,sx+hand*u,y+.91+bob,sz+hand*v,.12,navy);
    }
  }

  private crane(s: Incident, site: Site, angle: number) {
    const b = this.solids;
    const bearing = Math.atan2(site.v ?? 0,site.u ?? 1) - PI/2;
    const a = bearing + PI + .48*sin(.46*s.time + angle);
    const reach = (site.d ?? 12)/1.8 + 5.8;
    const x = site.x - s.x + reach*cos(bearing), z = site.z - s.z + reach*sin(bearing);
    const ground = s.groundAt(x + s.x, z + s.z);
    const top = Math.max(site.y + site.h + 9, ground + 16);
    const u = cos(a), v = sin(a);
    const offset = 11 + 4*sin(s.time*.71+angle);
    const lower = site.y + Math.max(2,site.progress*site.h);
    const lift = lower + (top - 2 - lower)*(.5+.47*sin(s.time*1.26+angle));
    b.part(x,ground+.5,z,4,1,4,steel);
    for (const i of [-1,1]) for (const j of [-1,1]) {
      b.part(x+.65*i,(ground+top)/2,z+.65*j,.19,top-ground,.19,amber);
    }
    const spans = Math.min(38, Math.ceil((top-ground)/2.6));
    for (let i = 0; i < spans; i++) {
      const y = ground + (top-ground)*i/spans;
      const height = (top-ground)/spans;
      const dx = i%2 === 0 ? .65 : -.65;
      for (const side of [-.65,.65]) {
        b.beam(x+dx,y,z+side,x-dx,y+height,z+side,.14,amber);
        b.beam(x+side,y,z+dx,x+side,y+height,z-dx,.14,amber);
      }
    }
    b.part(x,top+2,z,.68,4,.68,amber);
    b.part(x+6*u,top,z+6*v,27,.74,1.1,amber,a);
    b.part(x-6*u,top-.9,z-6*v,2.8,1.4,1.7,steel,a);
    b.part(x+1.6*u,top-1.3,z+1.6*v,1.7,2,1.6,0x3b647e,a);
    for (const d of [-7,9,18]) {
      b.beam(x,top+4,z,x+u*d,top,z+v*d,.1,steel);
    }
    const hx = x+offset*u, hz = z+offset*v;
    b.beam(hx,top,hz,hx,lift,hz,.09,steel);
    b.part(hx,lift,hz,4.6,.62,1.1,0xe2dfca,a);
    this.lights.part(x,top+4.3,z,.5,.5,.5,0xff3413);
  }

  private drone(s: Incident, site: Site, phase: number) {
    const b = this.solids, a = phase+s.time*.75;
    const dx = 6*cos(a), dz = 6*sin(a);
    const x = site.x-s.x+dx, z = site.z-s.z+dz;
    const roof = site.y + roofHeight(site);
    const y = Math.max(s.water, roof) + 7 + 1.5*sin(2*a);
    b.part(x,y,z,1.24,.48,.85,0xfc6023,a);
    b.part(x,y-.32,z,.8,.32,.68,steel,a);
    for (let i = 0; i < 4; i++) {
      const yaw = a + (i+.5)*PI/2, rx = x + cos(yaw), rz = z + sin(yaw);
      b.beam(x,y,z,rx,y+.12,rz,.12,navy);
      b.part(rx,y+.22,rz,1,.05,.14,steel,yaw+s.time*9);
      this.lights.part(rx,y+.1,rz,.17,.12,.17,i < 2 ? 0xfc4033 : 0x72ffbf);
    }
    if (site.heat < .12) return;
    // A directed jet gains downward speed as it crosses the roof.
    for (let i = 0; i < 18; i++) {
      const p = fract(i/18 + s.time*1.55);
      this.drops.part(x-dx*p,y-.6-1.4*p-(y-roof-2)*p*p,z-dz*p,.26,.56,.26,0x95eaff);
    }
  }

  private plume(s: Incident, site: Site, phase: number) {
    const heat = Math.min(1, site.heat);
    const fire = heat > .05;
    const age = site.age ?? site.progress*5;
    const scale = fire ? heat : Math.sin(PI * Math.min(1,age/5));
    if (scale <= .001) return;
    const roof = roofHeight(site);
    for (let i = 0; i < 9; i++) {
      const t = fract(s.time*(fire ? .23 : .48)+i/9+phase);
      const a = i*2.4+phase;
      const x = site.x-s.x+cos(a)*3, z = site.z-s.z+sin(a)*3;
      const y = site.y + (fire ? roof : .7);
      const w = Math.sqrt(Math.sin(PI*t)) * (7+9*t) * scale;
      this.vapor.part(x+t*t*13*Math.cos(s.wind??.32),y+t*(fire ? 32 : 10),z+t*t*13*Math.sin(s.wind??.32),w,w*1.25,w,
        fire ? (i%2 ? 0x544950 : 0x403a3d) : 0xb8a388,a);
      if (!fire) continue;
      const height = scale*(7+3*sin(9*s.time+a)+1.7*sin(7*s.time-3*a));
      this.lights.part(x,y+.22*height,z,3*heat,height,3*heat,0xff9511,a);
      this.lights.part(x+heat*sin(a),y+.1*height,z+heat*cos(a),2.5*heat,height*.55,2.5*heat,0xffdd4e,a);
      this.lights.part(x+8*t,y+17*t,z+sin(a+7*t)*2,.22*heat,.4*heat,.22*heat,0xff8726);
    }
  }

  private rain(s: Incident) {
    const radius = s.radius;
    for (let i = 0; i < 920; i++) {
      const p = fract(i*.75487766 + s.time*.72), a = i*2.39996;
      const d = Math.sqrt(fract(i*.56984))*radius;
      const x = cos(a)*d + (p-.5)*8, z = sin(a)*d;
      const y = s.water + (1-p)*46;
      this.drops.beam(x,y,z,x-.28,y+1.61,z,.064,0xc7ecff);
      if (p > .94) this.drops.part(x,s.water+.14,z,.18,.35,.18,0xe4fcff);
    }
  }

  update(s: Incident) {
    this.position.set(s.x, 0, s.z);
    this.solids.count = this.lights.count = this.vapor.count = this.drops.count = 0;
    this.water.update(s);
    if (this.water.visible) this.rain(s);
    let plumes = 0, crews = 0, drones = 0, cranes = 0;
    for (const site of s.sites) {
      // Derive paths from site coordinates so adding another affected
      // building does not teleport every worker and drone.
      const a = tau * fract(site.x*.718 + site.z*.311);
      const active = site.phase === "clearing" || (site.phase === "building" && site.progress < 1);
      if ((site.heat > .05 || site.phase === "falling") && plumes++ < 24) this.plume(s,site,a);
      if ((site.heat > .05 || active) && drones++ < 16) this.drone(s,site,a);
      if (!active) continue;
      if (crews++ < 24) {
        this.responder(s,site,a,0);
        this.responder(s,site,a,1);
      }
      if (site.phase === "building" && cranes++ < 10) this.crane(s,site,a);
    }
    this.solids.upload();
    this.lights.upload();
    this.vapor.upload();
    this.drops.upload();
  }
}
