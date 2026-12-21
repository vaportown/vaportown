// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import type { LocalWeatherInput } from "@vaportown/seascape/local-weather";
import type { City } from "./blocks";
import { hash } from "./districts";

const { sin, cos, PI } = Math;
const smooth = T.MathUtils.smoothstep, tau = 2 * PI, spacing = 380;
const flockSize = 19;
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
function path(out: T.Vector3, t: number, i: number, seed: number) {
  const phase = seed * tau;
  const row = Math.ceil(i / 2), side = i % 2 ? -1 : 1;
  const a = t * .258 + phase - row * .071;
  const beat = phase + i * 2.4 + t * .64;
  const r = 48 + row * side * (1.9 + .64 * sin(a * 2));
  out.set(r * cos(a) + 4 * sin(a * 3), 5 * sin(2 * a) + 2 * sin(beat),
    r * sin(a) + 4 * cos(a * 2));
}

const feather = new T.Color(0x223748), silver = new T.Color(0xd6e0dc);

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
    weather: LocalWeatherInput | null, night=0) {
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
        if (r.occupied) this.pass(r, elapsed, weather, (1-night) * visibility * (1 - smooth(distance, 175, 320)));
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

  private pass(r: Roost, elapsed: number, weather: LocalWeatherInput | null, alpha: number) {
    const clock = elapsed + r.seed * 54;
    const t = clock % 54;
    const storm = weather?.stormActivity ?? 0;
    alpha *= smooth(t, 0, 2.6) * (1 - smooth(t, 21, 25)) * (1 - .65 * (weather?.fogAmount ?? 0));
    alpha *= 1 - smooth(storm, .34, .86);
    if (alpha < .01) return;
    const wind = (weather?.windFromDeg ?? 270) * PI / 180;
    const drift = Math.min(14, weather?.windSpeedMps ?? 2) *  (.7 + .3 * sin(.41 * t));
    const ox = r.x - sin(wind) * drift, oz = r.z + cos(wind) * drift;
    const oy = r.roof + 28 + 5 * r.seed;
    const { point, before, after, direction, side, normal } = this;
    const dt = .12;
    for (let i = 0; i < flockSize; i++) {
      path(point, t, i, r.seed);
      path(before, t - dt, i, r.seed);
      path(after, t + dt, i, r.seed);
      direction.subVectors(after, before).normalize();
      side.set(-direction.z, 0, direction.x).normalize();
      // Coordinated turn. Project acceleration onto the local lateral axis
      // and bank toward the centre of curvature, with a 55 degree limit.
      const lateral = before.add(after).addScaledVector(point, -2).dot(side) / (dt * dt);
      const roll = T.MathUtils.clamp(Math.atan2(lateral, 9.81), -.96, .96);
      side.applyAxisAngle(direction, roll);
      normal.crossVectors(side, direction);
      point.set(point.x + ox, point.y + oy, point.z + oz);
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

  private v(x: number, y: number, z: number, color: T.Color, alpha: number) {
    const { point: p, side: r, normal: u, direction: d } = this;
    this.positions.setXYZ(this.cursor, p.x + x*r.x + y*u.x + z*d.x,
      p.y + x*r.y + y*u.y + z*d.y, p.z + x*r.z + y*u.z + z*d.z);
    this.colors.setXYZW(this.cursor++, color.r, color.g, color.b, alpha);
  }
}
