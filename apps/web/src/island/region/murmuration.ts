// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import type { LocalWeatherInput } from "@vaportown/seascape/local-weather";
import type { City } from "./blocks";
import { hash } from "./districts";
import type { Incident } from "./response";

const { sin, cos, PI } = Math;
const smooth = T.MathUtils.smoothstep, tau = 2 * PI, spacing = 380;
const flockSize = 48;
type Roost = { x: number; z: number; roof: number; seed: number; occupied: boolean };

function survey(city: City, x: number, z: number, seed: number): Roost {
  const place = city.world?.position(x, z);
  const phase = place ? hash(place.lon * 1e4, place.lat * 1e4, seed) : hash(x, z, seed);
  let roof = 0, occupied = false;
  // Reserve the whole turning circle, including the leeward drift, ahead
  // of the flight. Birds don't have to jump vertically over each parapet.
  for (const { home, y } of city.nearby(x, z, 350)) {
    if (home.minX > x + 126 || home.maxX < x - 126 || home.minZ > z + 126 || home.maxZ < z - 126) continue;
    roof = Math.max(roof, y + home.height + Math.min(42, 4 + home.height * .2));
    occupied = true;
  }
  if (occupied) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    roof = Math.max(roof, city.terrain.height(x + i * 32, z + j * 32));
  }
  return { x, z, roof, seed: phase, occupied };
}

// Each bird follows the same thermals with a phase lag along each arm
// of its chevron. The two lines open and fold as the leader turns.
function path(out: T.Vector3, t: number, i: number, seed: number, drones: boolean, alarm: number) {
  const phase = seed * tau;
  if (drones) {
    const a = tau * i / flockSize + t * .22 + phase;
    const wave = a * 3 - t * .47;
    const fold = (1 - cos(.31 * t)) * .5 * (1 - alarm);
    const r = 38 + 9 * fold * cos(wave) + alarm * 22;
    out.set(r * cos(a), 21 * fold * sin(wave) + 10 * sin(a + phase), r * sin(a));
  } else {
    const row = Math.ceil(i / 2), side = i % 2 ? -1 : 1;
    const a = t * .258 + phase - row * .071;
    const beat = phase + i * 2.4 + t * .64;
    const r = 48 + row * side * (1.9 + .64 * sin(a * 2) + .7 * alarm);
    out.set(r * cos(a) + 4 * sin(a * 3), 5 * sin(2 * a) + 2 * sin(beat) + side * alarm * row,
      r * sin(a) + 4 * cos(a * 2));
  }
  out.y += alarm * 24;
}

const feather = new T.Color(0x223748), silver = new T.Color(0xd6e0dc);
const shell = new T.Color(0x24374c), amber = new T.Color(0xffac39), sea = new T.Color(0x4be5ff);
const glow = new T.Color(0xfff7d8);

// A camera intersects at most four active roosts. Each agent occupies
// eight triangles, with no per-bird nodes, textures, or shadow passes.
const capacity = 4 * flockSize * 8 * 3;
export class Flight extends T.Group {
  private readonly positions = new T.BufferAttribute(new Float32Array(capacity * 3), 3);
  private readonly colors = new T.BufferAttribute(new Float32Array(capacity * 4), 4);
  private readonly buffer = new T.BufferGeometry();
  private readonly roosts = new Map<number, Roost>();
  private city?: City;
  private revision = -1;
  private cursor = 0;
  private readonly point = new T.Vector3();
  private readonly before = new T.Vector3();
  private readonly after = new T.Vector3();
  private readonly direction = new T.Vector3();
  private readonly side = new T.Vector3();
  private readonly normal = new T.Vector3();
  private readonly light = new T.Color();

  constructor(private readonly seed = 1) {
    super();
    this.buffer.setAttribute("position", this.positions.setUsage(T.DynamicDrawUsage));
    this.buffer.setAttribute("color", this.colors.setUsage(T.DynamicDrawUsage));
    const material = new T.MeshBasicMaterial({
      vertexColors: true, side: T.DoubleSide, transparent: true, depthWrite: false,
    });
    material.forceSinglePass = true;
    const mesh = new T.Mesh(this.buffer, material);
    mesh.frustumCulled = false;
    this.add(mesh);
    this.buffer.setDrawRange(0, 0);
  }

  update(x: number, z: number, range: number, elapsed: number, city: City,
    weather: LocalWeatherInput | null, incident: Incident | undefined) {
    const revision = city.world?.revision ?? 0;
    if (city !== this.city || revision !== this.revision) {
      this.city = city;
      this.revision = revision;
      this.roosts.clear();
    }
    this.cursor = 0;
    const visibility = smooth(range, 30, 105) * (1 - smooth(range, 1100, 2200));
    if (visibility > 0 && Number.isFinite(x + z + elapsed)) {
      const col = Math.round(x / spacing), row = Math.round(z / spacing);
      for (const [id, r] of this.roosts) if (Math.hypot(x - r.x, z - r.z) > 320) this.roosts.delete(id);
      for (let i = col - 1; i <= col + 1; i++) for (let j = row - 1; j <= row + 1; j++) {
        const cx = i * spacing, cz = j * spacing, id = i * 4096 + j;
        const distance = Math.hypot(x - cx, z - cz);
        if (distance >= 320) continue;
        let r = this.roosts.get(id);
        if (!r) {
          if (city.pending) continue;
          r = survey(city, cx, cz, this.seed);
          this.roosts.set(id, r);
        }
        if (r.occupied) this.pass(r, elapsed, weather, incident, visibility * (1 - smooth(distance, 175, 320)));
      }
    }
    this.visible = this.cursor > 0;
    this.buffer.setDrawRange(0, this.cursor);
    if (this.visible) for (const attr of [this.positions, this.colors]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.cursor * attr.itemSize);
      attr.needsUpdate = true;
    }
  }

  private pass(r: Roost, elapsed: number, weather: LocalWeatherInput | null, event: Incident | undefined, alpha: number) {
    const clock = elapsed + r.seed * 54;
    const drones = clock % 54 < 27, t = clock % 27;
    const storm = weather?.stormActivity ?? 0;
    alpha *= smooth(t, 0, 2.6) * (1 - smooth(t, 21, 25)) * (1 - .65 * (weather?.fogAmount ?? 0));
    if (!drones) alpha *= 1 - smooth(storm, .34, .86);
    if (alpha < .01) return;
    const alarm = event ? (1 - smooth(Math.hypot(event.x - r.x, event.z - r.z), 80, event.radius + 180)) *
      smooth(event.time, 0, 3) * (1 - smooth(event.time, 11, 18)) : 0;
    const wind = (weather?.windFromDeg ?? 270) * PI / 180;
    const drift = Math.min(14, weather?.windSpeedMps ?? 2) * (drones ? .3 : 1) * (.7 + .3 * sin(.41 * t));
    const ox = r.x - sin(wind) * drift, oz = r.z + cos(wind) * drift;
    const oy = r.roof + (drones ? 54 : 28) + 5 * r.seed;
    const { point, before, after, direction, side, normal } = this;
    const dt = .12;
    for (let i = 0; i < (drones ? flockSize : 19); i++) {
      path(point, t, i, r.seed, drones, alarm);
      path(before, t - dt, i, r.seed, drones, alarm);
      path(after, t + dt, i, r.seed, drones, alarm);
      direction.subVectors(after, before).normalize();
      side.set(-direction.z, 0, direction.x).normalize();
      // Coordinated turn. Project acceleration onto the local lateral axis
      // and bank toward the centre of curvature, with a 55 degree limit.
      const lateral = before.add(after).addScaledVector(point, -2).dot(side) / (dt * dt);
      const roll = T.MathUtils.clamp(Math.atan2(lateral, 9.81), -.96, .96);
      side.applyAxisAngle(direction, roll);
      normal.crossVectors(side, direction);
      point.set(point.x + ox, point.y + oy, point.z + oz);
      if (drones) {
        const wave = .5 + .5 * cos(i * tau / flockSize * 2 - t * 1.8);
        const led = this.light.copy(sea).lerp(amber, alarm).lerp(glow, wave ** 5);
        for (let s = -1; s <= 1; s += 2) {
          this.v(0, .38, .9, shell, alpha); this.v(s * 1.2, 0, -.28, shell, alpha); this.v(0, .38, -.9, shell, alpha);
          this.v(0, .4, .7, led, alpha); this.v(s * .86, 0, -.3, led, alpha); this.v(0, -.5, .2, glow, alpha);
          this.v(0, .4, .7, led, alpha); this.v(s * .86, 0, -.3, led, alpha); this.v(0, .4, -.65, led, alpha);
          this.v(0, -.5, .2, led, alpha); this.v(s * .86, 0, -.3, led, alpha); this.v(0, .4, -.65, led, alpha);
        }
      } else {
        const phase = t * 22 + i * 1.71;
        const lift = sin(phase) * smooth(cos(t * 1.3 + i * .42), -.6, .5) * .64;
        for (let s = -1; s <= 1; s += 2) {
          this.v(0, .08, .54, silver, alpha); this.v(s * .14, .05, 0, feather, alpha); this.v(0, 0, -.58, feather, alpha);
          this.v(0, 0, .24, feather, alpha); this.v(s * .58, .17 + lift * .55, .19, silver, alpha); this.v(0, 0, -.19, feather, alpha);
          this.v(0, 0, -.19, feather, alpha); this.v(s * .58, .17 + lift * .55, .19, silver, alpha); this.v(s * 1.01, lift, -.26, feather, alpha);
          this.v(0, 0, -.25, feather, alpha); this.v(s * .23, .07, -.57, silver, alpha); this.v(0, 0, -.49, feather, alpha);
        }
      }
    }
  }

  private v(x: number, y: number, z: number, color: T.Color, alpha: number) {
    const { point: p, side: r, normal: u, direction: d } = this;
    this.positions.setXYZ(this.cursor, p.x + x*r.x + y*u.x + z*d.x,
      p.y + x*r.y + y*u.y + z*d.y, p.z + x*r.z + y*u.z + z*d.z);
    this.colors.setXYZW(this.cursor++, color.r, color.g, color.b, alpha);
  }
}
