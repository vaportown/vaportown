// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { drawFleet } from "./ride-art";
import type { V3 } from "./model";
import type { Camera } from "./render";

export type Ride = "truck" | "skiff" | "glider";
export interface Terrain {
  side: number;
  surface(x: number, z: number): { ground: number; water: number; flowX: number; flowZ: number; road: number; sand: number };
  voxel(x: number, y: number, z: number): number;
}

export interface Controls {
  /** Signed pedal and stick positions. Positive steers right, lifts the nose, or drives forward. */
  throttle: number;
  steer: number;
  brake: boolean;
  lift?: number;
}

const kinds: readonly Ride[] = ["truck", "skiff", "glider"];
const idle: Controls = { throttle: 0, steer: 0, brake: true };
const coast: Controls = { ...idle, brake: false };
const dt = 1 / 120, gravity = 28, axle = 2.65, track = 1.74, rideHeight = 1.62;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const angle = (n: number) => Math.atan2(Math.sin(n), Math.cos(n));
const axis = (n = 0) => Number.isFinite(n) ? clamp(n, -1, 1) : 0;
const approach = (n: number, target: number, amount: number) => n + clamp(target - n, -amount, amount);
const hard = (m: number) => (m >= 2 && m <= 5) || (m >= 16 && m <= 31);

/** Chassis coordinates are forward, up, and right. Heading runs from +x toward +z.
 * Pitch lifts the nose, bank lowers the right wing. Distances are in world voxels. */
export interface Body {
  x: number; y: number; z: number;
  yaw: number; pitch: number; bank: number;
  speed: number; slip: number; rise: number;
  pitchRate: number; bankRate: number;
  steer: number; spin: number; power: number; brake: number;
  impact: number; clearance: number;
  wheels: number[];
}

function at(x: number, y: number, z: number, yaw: number): Body {
  return { x, y, z, yaw, pitch: 0, bank: 0, speed: 0, slip: 0, rise: 0, pitchRate: 0, bankRate: 0,
    steer: 0, spin: 0, power: 0, brake: 0, impact: 0, clearance: 0, wheels: [-.68, -.68, -.68, -.68] };
}

function copy(b: Body): Body { return { ...b, wheels: [...b.wheels] }; }

// For local saves, validate the complete pose before replacing any member of the fleet.
function parseBody(value: unknown, side: number): Body | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>, result = at(0, 0, 0, 0);
  if (!Array.isArray(raw.wheels) || raw.wheels.length !== 4) return null;
  for (let i = 0; i < 4; i++) {
    const v: unknown = raw.wheels[i];
    if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 2) return null;
    result.wheels[i] = v;
  }
  for (const key of Object.keys(result) as (keyof Body)[]) {
    if (key === "wheels") continue;
    const n = raw[key];
    if (typeof n !== "number" || !Number.isFinite(n) || Math.abs(n) > side + 500) return null;
    result[key] = n;
  }
  const { x, y, z, pitch, bank, speed, slip, rise, power, steer, brake } = result;
  const hidden = x === 0 && y === 0 && z === 0;
  return (hidden || x >= 2 && x < side - 2 && z >= 2 && z < side - 2) && y >= 0 && y <= 500
    && Math.max(Math.abs(power), Math.abs(steer)) <= 1 && (brake === 0 || brake === 1)
    && Math.max(Math.abs(pitch), Math.abs(bank)) < 1.6 && Math.max(Math.abs(speed), Math.abs(slip), Math.abs(rise)) <= 70
    ? result : null;
}

/** One of each vehicle persists in the world. An unattended pickup parks, a skiff
 * ties up, and a glider continues its descent. Only the occupied seat takes input. */
export class Fleet {
  private readonly bodies: Record<Ride, Body>;
  private readonly starts: Record<Ride, V3>;
  private readonly shade = new Float32Array(16);
  private seated: Ride | null = null;
  private carry = 0;
  private trail = 0;
  private boom = 0;
  private travelTime = 0;

  constructor(private readonly terrain: Terrain, travel: Int32Array) {
    const x = travel[0]! + .5, z = travel[1]! + .5, heading = travel[2]! / 1000;
    this.starts = {
      truck: [x, z, heading],
      skiff: [travel[3]! + .5, travel[4]! + .5, travel[5]! / 1000],
      glider: [x - Math.cos(heading) * 14, z - Math.sin(heading) * 14, heading],
    };
    this.bodies = { truck: at(0, 0, 0, 0), skiff: at(0, 0, 0, 0), glider: at(0, 0, 0, 0) };
    for (const kind of kinds) this.place(kind);
  }

  get mounted() { return this.seated; }
  get speed() { return this.seated ? this.bodies[this.seated].speed : 0; }
  get altitude() { return this.seated ? this.bodies[this.seated].clearance : 0; }
  get blocked() { return !!this.seated && this.bodies[this.seated].impact > 0; }

  position(kind: Ride): V3 {
    const b = this.bodies[kind];
    return [b.x, b.y, b.z];
  }

  snapshot() {
    const { truck, skiff, glider } = this.bodies;
    return { truck: copy(truck), skiff: copy(skiff), glider: copy(glider), mounted: this.seated, carry: this.carry };
  }

  restore(data: unknown): boolean {
    if (!data || typeof data !== "object") return false;
    const { truck, skiff, glider, mounted, carry } = data as ReturnType<Fleet["snapshot"]>;
    const a = parseBody(truck, this.terrain.side), b = parseBody(skiff, this.terrain.side), c = parseBody(glider, this.terrain.side);
    if (!a || !b || !c || (mounted !== null && !kinds.includes(mounted))
        || !Number.isFinite(carry) || carry < 0 || carry > dt) return false;
    const restored = { truck: a, skiff: b, glider: c };
    if (mounted && !restored[mounted].x) return false;
    Object.assign(this.bodies, restored);
    this.seated = mounted;
    this.carry = carry;
    this.resetCamera();
    return true;
  }

  mount(kind: Ride): boolean {
    if (!kinds.includes(kind) || (!this.bodies[kind].x && !this.place(kind))) return false;
    this.seated = kind;
    this.resetCamera();
    return true;
  }
  /** Return to orbit from anywhere, including midair. */
  leave() { this.seated = null; }
  /** Look for standing room beside a door or gunwale before transferring control. */
  exit(): V3 | null {
    if (!this.seated) return null;
    const b = this.bodies[this.seated];
    if (b.clearance > 3 || Math.abs(b.speed) > 5) return null;
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    for (const d of [-3.4, 3.4, -5, 5]) for (const a of [0, -2.6, 2.6, -5.8, 5.8]) {
      const x = b.x + a*c - d*s, z = b.z + a*s + d*c;
      if (!this.inside(x, z, 1)) continue;
      const h = this.terrain.surface(x, z);
      if (Math.abs(h.ground - b.y) > 3 || h.water > .6) continue;
      let clear = true;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const u = x + i*.7, v = z + j*.7, floor = this.terrain.surface(u, v);
        if (Math.abs(floor.ground - h.ground) > .62 || floor.water > .8 || this.wall(u, v, floor.ground, floor.ground + 3.5)) clear = false;
      }
      if (clear && !this.occupied(this.seated, x, h.ground + 1.6, z)) {
        this.leave();
        return [x, h.ground, z];
      }
    }
    return null;
  }

  recover(): boolean {
    if (!this.seated || !this.place(this.seated)) return false;
    this.resetCamera();
    return true;
  }

  private inside(x: number, z: number, r = 0) {
    return x >= r && z >= r && x < this.terrain.side - r && z < this.terrain.side - r;
  }

  private wall(x: number, z: number, bottom: number, top: number, foliage = false) {
    if (!this.inside(x, z)) return true;
    for (let y = Math.max(0, Math.floor(bottom)); y <= Math.min(255, Math.floor(top)); y++) {
      const m = this.terrain.voxel(Math.floor(x), y, Math.floor(z));
      if (hard(m) || (foliage && m >= 8 && m <= 15)) return true;
    }
    return false;
  }

  private occupied(kind: Ride, x: number, y: number, z: number) {
    for (const other of kinds) {
      if (kind === other) continue;
      const b = this.bodies[other];
      const dx = x - b.x, dz = z - b.z;
      if (!b.x || dx*dx + dz*dz > 125 || Math.abs(b.y - y) > 2.4) continue;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      const along = Math.abs(dx*c + dz*s), across = Math.abs(dz*c - dx*s);
      if (other === "glider") {
        if (along < 1.6 && across < 8.1 || along < 5.3 && across < 1) return true;
      } else if (along < 4.35 && across < 2.1) return true;
    }
    return false;
  }

  // A blocked launch pad can result from an edit, a flood, or another parked
  // vehicle. Only move the vehicle once the replacement footprint is usable.
  private place(kind: Ride) {
    const [ox, oz, yaw] = this.starts[kind], boat = kind === "skiff";
    for (let i = 0; i < 400; i++) {
      const r = Math.sqrt(i) * 4.5, theta = i * 2.399963,
        x = ox + Math.cos(theta) * r, z = oz + Math.sin(theta) * r;
      if (!this.inside(x, z, kind === "glider" ? 11 : 6)) continue;
      const p = this.terrain.surface(x, z);
      if (boat ? p.water < 1 : p.water > .55 || (!p.road && i > 0 && i < 40)) continue;
      const v = at(x, p.ground + (boat ? p.water : kind === "truck" ? rideHeight : 1.4), z, yaw);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      if (!boat) {
        const front = this.terrain.surface(x + axle*c, z + axle*s), rear = this.terrain.surface(x - axle*c, z - axle*s);
        v.pitch = clamp(Math.atan2(front.ground - rear.ground, axle * 2), -.3, .3);
      }
      if (this.collision(kind, v, x, z, yaw)) continue;
      if (kinds.some(other => other !== kind && Math.hypot(x - this.bodies[other].x, z - this.bodies[other].z) < 11)) continue;
      this.bodies[kind] = v;
      return true;
    }
    return false;
  }

  /** Subdivide each frame for contact, including on low refresh displays. Drop
   * elapsed time outside play rather than simulating a background tab on return. */
  update(seconds: number, controls: Controls, windX = 0, windZ = 0) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const input = { throttle: axis(controls.throttle), steer: axis(controls.steer), brake: controls.brake, lift: axis(controls.lift) };
    this.carry += Math.min(.25, seconds);
    while (this.carry + 1e-10 >= dt) {
      this.carry = Math.max(0, this.carry - dt);
      for (const kind of kinds) {
        const b = this.bodies[kind], active = kind === this.seated, drive = active ? input : idle;
        if (!b.x) continue;
        b.steer = approach(b.steer, drive.steer, dt * (drive.steer === 0 ? 5 : 3.7));
        b.power = approach(b.power, drive.brake ? 0 : drive.throttle, dt * 4);
        // Opposing the motion brakes until the transmission can reverse.
        // Keep the saved lamp switch binary even with a light pedal.
        const opposing = Math.abs(b.speed) > 1 && drive.throttle * b.speed < 0;
        const brake = drive.brake ? 1 : opposing ? Math.abs(drive.throttle) : 0;
        b.brake = Number(brake > 0);
        b.impact = Math.max(0, b.impact - dt);
        let turn = 0;
        if (kind === "truck") turn = this.truck(b, brake);
        if (kind === "skiff") turn = this.skiff(b, active, brake);
        if (kind === "glider") turn = this.wing(b, active ? input : coast, windX, windZ);
        this.advance(kind, b, turn);
      }
      if (this.seated) {
        const b = this.bodies[this.seated];
        this.trail += angle(b.yaw - this.trail) * dt * 10;
        this.travelTime += dt;
      }
    }
  }

  /** Independent wheel struts. Positive normal load buys a shared friction budget
   * for braking, propulsion and cornering. Both limits fall when a wheel lifts. */
  private truck(b: Body, brake: number) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), p = Math.sin(b.pitch), q = Math.sin(b.bank);
    let load = 0, torque = 0, twist = 0, grip = 0, drag = 0, water = 0, low = -Infinity;
    for (let i = 0; i < 4; i++) {
      const a = i < 2 ? axle : -axle, d = i % 2 ? track : -track;
      const x = b.x + a*c - d*s, z = b.z + a*s + d*c;
      if (!this.inside(x, z)) continue;
      const h = this.terrain.surface(x, z);
      // Sweep the round tire over road lips and short ledges.
      const fore = this.terrain.surface(x + c*.48, z + s*.48), aft = this.terrain.surface(x - c*.48, z - s*.48);
      const support = Math.max(h.ground, fore.ground - .14, aft.ground - .14);
      const extension = b.y + a*p - d*q - support;
      const down = -b.rise - a*b.pitchRate + d*b.bankRate;
      const force = extension >= rideHeight + .42 ? 0 : clamp(7 + (rideHeight - extension)*48 + down*5, 0, 56);
      const sand = h.road ? 0 : h.sand, wet = Math.min(1, h.water * .9);
      b.wheels[i] = clamp(.94 - extension, -1.1, -.21);
      load += force;
      torque += a*force;
      twist -= d*force;
      grip += force * (h.road ? 1.12 : .82 - .32*sand) * (1 - wet*.69);
      drag += (h.road ? .7 : 1.35 + 2.7*sand) * force / gravity;
      water += Math.min(2, h.water) / 4;
      low = Math.max(low, support - a*p + d*q);
    }
    b.rise += (load - gravity) * dt;
    b.y += b.rise * dt;
    if (b.y < low + 1.04) { b.y = low + 1.04; b.rise = Math.max(0, b.rise); }
    b.clearance = Math.max(0, b.y - low - rideHeight);
    const v = Math.abs(b.speed);
    const turn = Math.tan(b.steer * (.63 / (1 + .00135*v*v))) * b.speed / (axle*2);
    // Lateral acceleration is speed times yaw rate. Limit the requested
    // turn once so more steering cannot widen a grip-limited turn.
    const maxYaw = Math.min(1.22, grip / Math.max(.1, v));
    const steering = clamp(turn, -maxYaw, maxYaw);
    const slope = -gravity * p, camber = gravity * q;
    const throttle = b.power * (b.power > 0 ? 19 : 11);
    const holding = !b.power && v < .7;
    const stop = clamp(-b.speed / dt - slope, -32, 32);
    const drive = holding ? stop : brake ? stop*brake : throttle;
    const side = steering*b.speed - b.slip * (16 - 11*brake) - camber;
    const fraction = Math.min(1, grip / Math.max(.01, Math.hypot(drive, side)));
    const ax = drive*fraction + (load > 0 ? slope : 0);
    b.speed += dt*(ax + steering*b.slip - b.speed*(.019*v + water*1.3));
    if (!holding) b.speed = approach(b.speed, 0, dt*drag*(1-brake));
    b.slip += dt*(side*fraction + (load > 0 ? camber : 0) - steering*b.speed);
    if (water > 1.25) b.impact = .25;
    b.pitchRate += dt*(torque / 6.8 + .062*ax - b.pitchRate*1.5);
    b.bankRate += dt*(twist / 3.4 - .12*steering*b.speed - b.bankRate*1.8);
    b.pitch = clamp(b.pitch + b.pitchRate*dt, -.75, .75);
    b.bank = clamp(b.bank + b.bankRate*dt, -.72, .72);
    b.spin = angle(b.spin + b.speed*dt/.94);
    return steering;
  }

  /** Six hull stations displace water. The engine pushes against the water
   * at the stern and the keel can run aground even with the bow afloat. */
  private skiff(b: Body, active: boolean, brake: number) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    let lift = 0, torque = 0, twist = 0, x = 0, z = 0, afloat = 0, keel = -Infinity, prop = 0;
    for (const a of [-3.2, 0, 3.2]) for (const d of [-1.12, 1.12]) {
      const u = b.x + a*c - d*s, v = b.z + a*s + d*c;
      if (!this.inside(u, v)) continue;
      const h = this.terrain.surface(u, v);
      const trim = a*Math.sin(b.pitch) - d*Math.sin(b.bank);
      const immersion = clamp(h.ground + h.water - b.y - trim + .68, 0, Math.min(h.water, 1.65));
      const speed = b.rise + a*b.pitchRate - d*b.bankRate;
      const force = clamp((gravity/.68 - 10*speed) * immersion / 6, 0, 26);
      lift += force;
      torque += force*a;
      twist -= force*d;
      x += h.flowX / 6;
      z += h.flowZ / 6;
      afloat += Math.min(1, h.water / .8) / 6;
      if (a < 0) prop += Math.min(1, h.water / .75) / 2;
      keel = Math.max(keel, h.ground + .68 - trim);
    }
    b.rise += dt*(lift - gravity);
    b.y += dt*b.rise;
    if (b.y < keel) { b.y = keel; b.rise = Math.max(0, b.rise); }
    b.clearance = Math.max(0, b.y - Math.max(keel, this.level(b.x,b.z)));
    const forward = b.speed - (x*c + z*s), side = b.slip - (z*c - x*s);
    const turn = b.steer * clamp(forward*.106 + b.power*.3, -1.15, 1.15) * afloat;
    b.pitchRate += dt*(torque / 7 + Math.max(0,b.power)*1.7 - b.pitchRate*3.5 - 22*b.pitch);
    b.bankRate += dt*(twist / 2 + turn*b.speed*.23 - b.bankRate*3.6 - 18*b.bank);
    b.pitch = clamp(b.pitch + b.pitchRate*dt, -.48, .48);
    b.bank = clamp(b.bank + b.bankRate*dt, -.5, .5);
    if (!active) { b.speed = 0; b.slip = 0; return 0; }
    b.speed += dt*(prop*b.power*(b.power > 0 ? 12 : 7) - forward*(.42 + Math.abs(forward)*.012) + turn*b.slip);
    b.slip += dt*(-side*2.45 - turn*b.speed*.72);
    b.speed = approach(b.speed, 0, dt*((1 - afloat)*26 + 16*brake));
    if (afloat < .72) b.impact = .25;
    b.spin = angle(b.spin + (b.speed + b.power)*dt);
    return turn;
  }

  /** Auto-trim against the flight path. Lift is perpendicular to relative air
   * velocity, so a bank spends vertical lift on turning and an unpowered wing
   * in still air must trade height for range. */
  private wing(b: Body, control: Controls, windX: number, windZ: number) {
    const floor = this.level(b.x, b.z) + 1.4;
    b.clearance = Math.max(0, b.y - floor);
    const thrust = Math.max(0, b.power), brake = control.brake ? 1 : Math.max(0, -control.throttle);
    b.spin = angle(b.spin + (24*thrust + b.speed*.1)*dt);
    if (b.clearance < .02 && b.rise <= 0) {
      b.y = floor;
      b.rise = 0;
      b.slip = 0;
      b.bank = approach(b.bank, 0, 3*dt);
      // Wait for enough throttle to climb in level trim before launching.
      if (control.throttle < .35 || control.brake || b.impact > 0) {
        b.pitch = approach(b.pitch, 0, dt);
        b.speed = approach(b.speed, 0, dt*(9+brake*20));
        return b.steer * b.speed * .06;
      }
      // A short bungee launch clears the vehicle parked just ahead on the runway.
      b.speed = Math.max(23, b.speed);
      b.rise = 20.5;
      b.pitch = .16;
    }
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    const wx = clamp(windX*.24, -9, 9), wz = clamp(windZ*.24, -9, 9);
    const ahead = this.level(b.x + wx, b.z + wz), behind = this.level(b.x - wx, b.z - wz);
    const up = clamp((ahead - behind)*.48, -5, 8) * Math.exp(-b.clearance/80);
    const f = Math.max(0, b.speed - wx*c - wz*s), v = b.rise - up;
    const air = Math.max(.1, Math.hypot(f,v)), path = Math.atan2(v, Math.max(.1, f));
    const pressure = .045 * air*air * Math.exp(-Math.max(0, b.y-64)/1100);
    // Ease out of a dive before touching down. The motor and air brake govern
    // climb and descent when the pilot leaves the pitch control centered.
    const landing = brake > 0 && b.clearance < 9;
    const climb = clamp(.42*thrust - .135 - .22*brake + .38*axis(control.lift), landing ? -.18 : -.59, .48);
    const trim = gravity / Math.max(7, pressure * Math.cos(b.bank));
    const target = clamp((trim - .19)*.21 + .36*(climb - path), -.09, .285);
    b.pitch = approach(b.pitch, clamp(path + target, -.75, .78), dt*1.32);
    const alpha = b.pitch - path;
    const stall = Math.max(0, Math.abs(alpha) - .3);
    const cl = clamp(.19 + alpha*4.75, -1.1, 1.52) / (1 + 12*stall*stall);
    const lift = pressure*cl;
    const drag = pressure*(.052 + .085*cl*cl + brake*.22 + .45*stall);
    const left = Math.min(b.x, this.terrain.side - b.x), across = Math.min(b.z, this.terrain.side - b.z);
    let steering = b.steer;
    if (Math.min(left, across) < 52 && Math.abs(steering) < .1) {
      const towardCenter = angle(Math.atan2(this.terrain.side/2 - b.z, this.terrain.side/2 - b.x) - b.yaw);
      steering = clamp(towardCenter*2, -1, 1);
    }
    b.bank = approach(b.bank, steering * Math.min(.95, .08 + b.clearance*.086), dt*1.88);
    const vertical = lift*Math.cos(b.bank), along = 13.2*thrust - drag;
    b.speed = clamp(b.speed + dt*(along*f - vertical*v)/air, 0, 48);
    b.rise += dt*((along*v + vertical*f)/air - gravity);
    b.slip += dt*((wz*c - wx*s)*Math.min(1, b.clearance/36) - b.slip)*1.9;
    b.y += b.rise*dt;
    if (b.y > 360) { b.y = 360; b.rise = Math.min(0, b.rise); }
    if (b.y < floor) { b.y = floor; b.rise = 0; }
    return clamp(lift*Math.sin(b.bank)/air, -1.35, 1.35);
  }

  private level(x: number, z: number) {
    const edge = this.terrain.side - .001;
    const h = this.terrain.surface(clamp(x, 0, edge), clamp(z, 0, edge));
    return h.ground + h.water;
  }

  // Substeps move the fastest nose less than half a voxel. Check a ring
  // of points around the hull and the wing tips before accepting a step.
  private collision(kind: Ride, b: Body, x: number, z: number, yaw: number) {
    const c = Math.cos(yaw), s = Math.sin(yaw), p = Math.sin(b.pitch), q = Math.sin(b.bank);
    const air = kind === "glider", sea = kind === "skiff";
    const nearby = kinds.some(k => k !== kind && Math.abs(x - this.bodies[k].x) < 21 && Math.abs(z - this.bodies[k].z) < 21);
    const test = (a: number, d: number, bottom: number, top: number) => {
      const u = x + a*c - d*s, v = z + a*s + d*c, y = b.y + a*p - d*q;
      if (!this.inside(u, v, .5)) return true;
      const h = this.terrain.surface(u,v);
      if (kind === "truck" && a*b.speed > 0 && h.water > 1.65) return true;
      if (nearby && this.occupied(kind, u, y, v)) return true;
      return h.ground > y + bottom + .18 || this.wall(u, v, y + bottom, y + top);
    };
    if (air) {
      for (let d = -8; d <= 8; d++) {
        if (test(.9, d, .25, .91)) return true;
      }
    }
    const width = air ? .8 : 2, bottom = sea ? -.48 : -.68;
    for (let a = -4; a <= 4; a++) {
      const w = sea && a > 1 ? width - .47*(a-1) : width;
      const top = air ? .9 : sea ? 1.26 : Math.abs(a) < 2 ? 2.42 : 1.08;
      if (test(a, w, bottom, top) || test(a, -w, bottom, top)) return true;
      if (Math.abs(a) === 4 && (test(a, 0, bottom, top) || test(a, w/2, bottom, top) || test(a, -w/2, bottom, top))) return true;
    }
    return false;
  }

  private advance(kind: Ride, b: Body, turn: number) {
    b.rise = clamp(b.rise, -48, 48);
    b.y = clamp(b.y, 0, 500);
    b.speed = clamp(b.speed, -14, 50);
    b.slip = clamp(b.slip, -18, 18);
    if (Math.abs(b.speed)+Math.abs(b.slip)+Math.abs(turn) < 1e-6) return;
    const yaw = angle(b.yaw + turn*dt), c = Math.cos(yaw), s = Math.sin(yaw);
    const x = b.x + (b.speed*c - b.slip*s)*dt, z = b.z + (b.speed*s + b.slip*c)*dt;
    if (this.collision(kind, b, x, z, yaw)) {
      b.impact = .65;
      b.speed = 0;
      b.slip = 0;
      if (kind === "glider") b.rise = Math.min(0, b.rise);
      return;
    }
    b.x = x; b.z = z; b.yaw = yaw;
  }

  private resetCamera() {
    if (this.seated) this.trail = this.bodies[this.seated].yaw;
    this.boom = 0;
    this.travelTime = 0;
  }

  /** Sweep the chase camera outward from the seat. A wall retracts the boom
   * immediately. Extension after the obstruction passes is damped. */
  camera(aspect = 1.6, look = 0): Camera | null {
    if (!this.seated) return null;
    const b = this.bodies[this.seated], air = this.seated === "glider";
    const heading = this.trail + look, c = Math.cos(heading), s = Math.sin(heading);
    const wide = Math.max(.36, Math.min(1, aspect));
    const target = (air ? 27 : 21) + Math.abs(b.speed)*.1 + (1 / wide - 1)*(air ? 19 : 3);
    const pitch = air ? .285 - clamp(b.pitch*.43, -.15, .23) : .275 - clamp(b.pitch*.33, -.14, .14);
    const high = b.y + (air ? 1.7 : 2.88);
    const ray = (tilt: number) => {
      const horizontal = Math.cos(tilt), vertical = Math.sin(tilt);
      for (let i = 0; i <= target; i += .45) {
        const x = b.x - c*i*horizontal, z = b.z - s*i*horizontal, y = high + i*vertical;
        if (!this.inside(x,z)) continue;
        if (this.level(x,z) + .84 > y || this.wall(x,z,y-.58,y+.58,true)) return Math.max(0, i - 1);
      }
      return target;
    };
    let tilt = pitch, far = ray(tilt);
    if (far < 10) {
      for (const attempt of [pitch+.28, pitch+.62, 1.32]) {
        const clear = ray(attempt);
        if (clear > far + 2) { far = clear; tilt = attempt; }
        if (far > 12) break;
      }
    }
    const extend = 1 - Math.exp(-5 * this.travelTime);
    this.boom = this.boom ? Math.min(far, this.boom + (far-this.boom)*extend) : far;
    this.travelTime = 0;
    return { x: b.x, y: high, z: b.z, yaw: -Math.PI/2 - heading, pitch: tilt, far: Math.max(.01, this.boom) };
  }

  boxes(out: Float32Array, eye: V3) { return drawFleet(this.bodies, out, eye); }

  shadows() {
    for (let i = 0; i < kinds.length; i++) {
      const b = this.bodies[kinds[i]!];
      this.shade.set([b.x,b.y,b.z,b.yaw], i*4);
    }
    this.shade.set([this.bodies.truck.speed,this.bodies.skiff.speed,this.bodies.glider.speed,Number(this.seated === "truck")], 12);
    return this.shade;
  }
}
