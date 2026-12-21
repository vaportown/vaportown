// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import * as T from "three";
import type { LocalWeatherInput } from "@vaportown/seascape/local-weather";
import type { City } from "./blocks";
import { hash } from "./districts";
import { community, locationAt, wet } from "./fauna";
import { Wildlife } from "./fauna-mesh";
import { monumentHeight } from "./monuments";

const { sin, cos, PI } = Math;
const smooth = T.MathUtils.smoothstep, tau = 2 * PI, spacing = 380;
const flockSize = 19;
type Bird = NonNullable<ReturnType<typeof community>>["shore"];
type Roost = { x: number; z: number; roof: number; seed: number; occupied: boolean; bird:Bird };

function survey(city: City, x: number, z: number, seed: number): Roost {
  const place = city.world?.position(x, z);
  const phase = place ? hash(place.lon * 1e4, place.lat * 1e4, seed) : hash(x, z, seed);
  let roof = 0, occupied = false;
  // Reserve the whole turning circle, including the leeward drift, ahead
  // of the flight. Birds don't have to jump vertically over each parapet.
  for (const { home, y } of city.nearby(x, z, 350)) {
    if (home.minX > x + 126 || home.maxX < x - 126 || home.minZ > z + 126 || home.maxZ < z - 126) continue;
    const {lon,lat}=locationAt(city,home.x,home.z);
    const height=monumentHeight(home,lon,lat);
    roof = Math.max(roof, y + height + Math.min(42, 4 + height * .2));
    occupied = true;
  }
  let bird:Bird;
  const local=community(locationAt(city,x,z));
  if(local?.shore)for(let i=-2;i<=2 && !bird;i++)for(let j=-2;j<=2;j++){
    if(wet(city,x+i*72,z+j*72)){bird=local.shore;break;}
  }
  occupied ||= !!bird;
  if (occupied) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    roof = Math.max(roof, city.terrain.height(x + i * 32, z + j * 32));
  }
  return { x, z, roof, seed: phase, occupied, bird };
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

const bill=new T.Color(0xedac43), white=new T.Color(0xfaf9ef), ochre=new T.Color(0xdabe92);
const grey=new T.Color(0x959fa2), slate=new T.Color(0x465665), brown=new T.Color(0x635448);
const feather = new T.Color(0x223748), silver = new T.Color(0xd6e0dc);

// A camera intersects at most four active roosts. Each agent occupies
// eight triangles in the large flock. Coastal groups trade numbers for
// bill, neck, head and wing geometry inside the same vertex budget.
const capacity = 4 * flockSize * 8 * 3;
export class Flight extends T.Group {
  readonly wildlife=new Wildlife();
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
  private wingScale=1;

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
    this.add(mesh,this.wildlife);
    this.buffer.setDrawRange(0, 0);
  }

  update(x: number, z: number, range: number, elapsed: number, city: City,
    weather: LocalWeatherInput | null, night=0, tideMeters=0) {
    const revision = city.detailMap?.revision ?? city.world?.revision ?? 0;
    if (city !== this.city || revision !== this.revision) {
      this.city = city;
      this.revision = revision;
      this.roosts.clear();
      this.wildlife.reset();
    }
    this.wildlife.update(city,x,z,range,elapsed,this.seed,night,tideMeters,weather?.stormActivity??0);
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
    this.visible = this.cursor > 0 || this.wildlife.visible;
    this.buffer.setDrawRange(0, this.cursor);
    if (this.cursor) for (const attr of [this.positions, this.colors]) {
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
    const pelican=r.bird==="brownPelican", egret=r.bird==="littleEgret";
    const count=egret?3:pelican?6:r.bird?9:flockSize;
    const oy = r.roof + (r.bird?14:28) + 5 * r.seed;
    const primaries=egret?white:pelican?brown:feather;
    const mantle=egret?white:pelican?brown:r.bird==="westernGull"?slate:r.bird?grey:silver;
    this.wingScale=pelican?1.08:egret?.49:r.bird?.71:.52;
    const { point, before, after, direction, side, normal } = this;
    const dt = .12;
    for (let i = 0; i < count; i++) {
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
      const phase = t * (pelican?14:egret?19:r.bird?23:29) + i * 1.71;
      const lift = sin(phase) * smooth(cos(t * 1.3 + i * .42), -.6, .5) * .64;
      for (let s = -1; s <= 1; s += 2) {
        const belly=r.bird?white:feather;
        this.v(0, .08, .43, mantle, alpha); this.v(s * .14, .05, 0, belly, alpha); this.v(0, 0, -.48, belly, alpha);
        this.v(0, 0, .24, mantle, alpha); this.v(s * .58, .17 + lift * .55, .19, mantle, alpha); this.v(0, 0, -.19, mantle, alpha);
        this.v(0, 0, -.19, mantle, alpha); this.v(s * .58, .17 + lift * .55, .19, mantle, alpha); this.v(s * 1.01, lift, -.26, primaries, alpha);
        this.v(0, 0, -.25, belly, alpha); this.v(s * .18, .07, -.48, belly, alpha); this.v(0, 0, -.42, belly, alpha);
        if(r.bird){
          const head=pelican?ochre:white;
          this.v(0,.06,.13,head,alpha);this.v(.07*s,.145,.36,head,alpha);this.v(0,.115,.48,head,alpha);
          const tip=egret?feather:bill;
          this.v(0,.15,.4,tip,alpha);this.v(.046*s,.085,.38,tip,alpha);this.v(0,.092,pelican||egret?.72:.53,tip,alpha);
          if(egret){
            this.v(.053*s,.02,-.22,feather,alpha);this.v(.026*s,0,-.22,feather,alpha);
            this.v(.065*s,-.07,-.76,bill,alpha);
          }
        }
      }
    }
  }

  private v(x: number, y: number, z: number, color: T.Color, alpha: number) {
    const { point: p, side: r, normal: u, direction: d } = this;
    x*=this.wingScale;y*=this.wingScale;z*=this.wingScale;
    this.positions.setXYZ(this.cursor, p.x + x*r.x + y*u.x + z*d.x,
      p.y + x*r.y + y*u.y + z*d.y, p.z + x*r.z + y*u.z + z*d.z);
    this.colors.setXYZW(this.cursor++, color.r, color.g, color.b, alpha);
  }
}
