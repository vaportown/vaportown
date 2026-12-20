// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { districtCenter } from "./atlas";
import type { V3, View } from "./model";
import { amber, aqua, blend, carbon, ceramic, coral, Panels, tau } from "./sky-parts";

const maximum = 128, detailLimit = 512, populationLimit = 2048;
export const swarmBoxes = populationLimit + detailLimit * 3 + 20;
const mint: V3 = [.12, 1, .36], violet: V3 = [.49,.17,1];
const hues = [aqua, amber, mint, coral, violet];

export function colony(v: View, side: number, seconds: number, i = 0) {
  const flock = v.civic!.flocks?.[i];
  const {x, z} = districtCenter(v.urban!, flock?.district ?? i % 9);
  const phase = tau * (i * .382 + seconds / 46);
  const charge = flock?.battery ?? 1;
  // First colony runs cargo down the water side of the Embarcadero.
  // Inland formations keep their lowest member above the build ceiling.
  return {
    x: x + (i ? 62 * Math.sin(phase) : 151 * side / 1024 + 10 * Math.sin(phase)),
    z: z + (i ? 55 * Math.cos(phase) : -16 * side / 1024 + 34 * Math.sin(phase)),
    y: (i ? 291 + (i % 3) * 25 : 123) + 18 * charge + 11 * Math.cos(2 * phase),
    yaw: i ? -phase : -.24 + .4 * Math.sin(phase),
    width: flock?.spacing ?? 1, pulse: flock?.pulse ?? 1, charge,
  };
}

// A controller points each craft at a moving slot. Once per sample, solve
// bounded local corrections in that moving frame. No state depends on
// whether a colony was in the frustum, or how long the tab was asleep.
const hash = (x: number, y: number, z: number) => ((x * 193 ^ y * 43 ^ z * 331) & 511);
const cell = 3.8;
export class Flocks {
  private readonly bucket = new Int16Array(512);
  private readonly next = new Int16Array(maximum);
  private readonly X = new Float32Array(maximum);
  private readonly Y = new Float32Array(maximum);
  private readonly Z = new Float32Array(maximum);
  private readonly V = new Float32Array(maximum);
  private readonly tint: [number, number, number] = [0, 0, 0];

  private targets(count: number, kind: number, t: number, width: number, lift: number) {
    const { X, Y, Z, V, bucket, next } = this;
    bucket.fill(-1);
    const drum = blend((Math.sin(t * .338 - 1.5) - .1) * 1.85);
    for (let i = 0; i < count; i++) {
      const f = i / count, side = i % 2 ? -1 : 1;
      const u = Math.floor(i / 2) % 8 / 7, rib = Math.floor(i / 16);
      const a = tau*f, beat = t*2.5 - u*3.3 - rib*.36;
      let x: number, y: number, z: number;
      if (kind === 0) {
        // A flexing pair of delta wings folds into a load-bearing
        // rectangle. Its perimeter is sampled in arc order on each side.
        const spread = 1 - .043 * rib;
        const wing = (1.4 + 20*u)*spread;
        const frameX = Math.max(-11, Math.min(11, 19.5 - 39*f));
        const frameZ = Math.min(8.5, 39*f, 39*(1-f));
        const shape = Math.max(drum, lift);
        const angle = side * (f * Math.PI) + t*.62;
        const hoop = 18 + 2*Math.sin(3*angle + t);
        x = (8 - 8*u*u - rib*2.3)*(1-shape) + hoop*Math.sin(angle)*.39*drum + lift*frameX;
        y = (.6 + (2 + u*6.9)*Math.sin(beat))*(1-shape) + hoop*Math.sin(angle)*drum + lift*(rib%2)*1.8;
        z = wing*side*(1-shape) + hoop*Math.cos(angle)*drum + lift*side*frameZ;
      } else if (kind === 1) {
        // A school, trailing a wave from head to tail.
        x = 41*f - 20;
        y = 6*Math.sin(a - t) + 2.8*Math.sin(i*2.399 + t);
        z = 7*Math.sin(a + t*.9) + 3.7*Math.cos(i*2.399 + t);
      } else if (kind === 2) {
        const radius = 3 + 16 * Math.sqrt(f);
        x = radius * Math.cos(5*a + t*.7);
        z = radius * Math.sin(5*a + t*.7);
        y = 22*f - 11 + 2.3*Math.sin(a + t);
      } else if (kind === 3) {
        const arm = i % 5 * tau / 5 + t*.48 + .47*Math.sin(3*a - t);
        x = 21*f*Math.cos(arm);
        z = 21*f*Math.sin(arm);
        y = (1-f)*13 + 5*Math.sin(beat);
      } else {
        const ring = a*3 + t*.85;
        x = 13*Math.sin(ring);
        y = 18*Math.sin(2*a + t*.5);
        z = 13*Math.cos(ring);
      }
      X[i] = x*width;
      Y[i] = y*width;
      Z[i] = z*width;
      V[i] = Math.cos(beat) * (kind ? .5 : u) * (1 - lift);
      const key = hash(Math.floor(X[i]!/cell), Math.floor(Y[i]!/cell), Math.floor(Z[i]!/cell));
      next[i] = bucket[key]!;
      bucket[key] = i;
    }
  }

  draw(p: Panels, v: View, size: number, eye: V3, seconds: number, glider?: V3) {
    const {X, Y, Z, V, bucket, next} = this, city = v.civic!;
    let available = Math.min(city.drones, populationLimit), detailed = 0;
    const groups = Math.min(20, city.colonies);
    for (let group = 0; group < groups && available > 0; group++) {
      const flock = city.flocks?.[group];
      const count = Math.min(available, maximum, flock?.members ?? Math.ceil(available / (groups - group)));
      available -= count;
      const flight = colony(v, size, seconds, group), {x, y, z, yaw, width, pulse, charge} = flight;
      const dist = Math.hypot(eye[0] - x, eye[1] - y, eye[2] - z);
      if (dist > 1100) continue;
      const kind = flock?.role ?? group % 5;
      const t = seconds + group*2.23;
      const lift = kind === 0 && city.freight > 0 ? blend((-Math.sin(t*.338 - 1.5)-.5)*3) * blend(t*.5 - 1) : 0;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const near = dist < 355;
      this.targets(count, kind, t, width, lift);
      if (lift > .01) {
        p.frame(x, y - 1.1, z, yaw);
        p.part(0, 0, 0, 19*lift*width, .48*lift, 14*lift*width, carbon);
        p.part(0, .25, 0, 18.6*lift*width, .13*lift, 13.5*lift*width, aqua, 2);
      }
      for (let i = 0; i < count; i++) {
        let a = X[i]!, b = Y[i]!, d = Z[i]!, velocity = V[i]!;
        if (near) {
          let da = 0, db = 0, dd = 0, align = 0, n = 0;
          const u = Math.floor(a/cell), w = Math.floor(b/cell), q = Math.floor(d/cell);
          for (let j = 0; j < 27 && n < 8; j++) {
            const key = hash(u + j%3 - 1, w + Math.floor(j/3)%3 - 1, q + Math.floor(j/9) - 1);
            for (let k = bucket[key]!; k >= 0 && n < 8; k = next[k]!) {
              if (k === i) continue;
              const dx = a-X[k]!, dy = b-Y[k]!, dz = d-Z[k]!, r2 = dx*dx+dy*dy+dz*dz;
              if (r2 >= cell*cell) continue;
              const weight = 1-r2/(cell*cell);
              const gain = weight*(Math.max(0, 1.19 / Math.sqrt(.012+r2) - .53) - .04);
              da += dx*gain;
              db += dy*gain;
              dd += dz*gain;
              align += (V[k]! - velocity)*weight;
              n++;
            }
          }
          // Bound the distance a craft can leave its tether in dense turns.
          const limit = Math.min(1, 1.45/Math.sqrt(.001 + da*da + db*db + dd*dd));
          velocity += align*.12;
          a += da*limit;
          b += db*limit + velocity*.36;
          d += dd*limit;
        }
        let px = x + c*a - s*d, py = y + b, pz = z + s*a + c*d;
        if (glider) {
          const dx = px - glider[0], dy = py - glider[1], dz = pz - glider[2];
          const r = Math.hypot(dx, dy, dz);
          if (r < 16) {
            const push = 8 * blend((16-r)/13) / Math.max(.01, r);
            px += push*dx;
            py += push*dy;
            pz += push*dz;
          }
        }
        const wave = Math.sin(4*t + (city.fog ? -1 : 1) * i * .16 * pulse);
        const hue = charge < .15 ? coral : hues[kind]!, crest = kind ? ceramic : amber;
        const peak = blend((wave - .58)*2.64), color = this.tint;
        for (let j = 0; j < 3; j++) color[j] = hue[j]! + (crest[j]! - hue[j]!) * peak;
        const scale = .77 + .23 * charge + .16 * wave;
        p.frame(px, py, pz, yaw);
        if (near && detailed < detailLimit) {
          detailed++;
          p.part(0, 0, 0, 1.29, .48, .65, carbon, 1, velocity*.37);
          p.part(0, 0, 0, .52, .3, 1.61, ceramic, 1, velocity*.37);
          p.part(.34, .1, 0, .79*scale, .72*scale, .81*scale, color, 3, velocity*.37);
          p.part(-.55, -.07, 0, .34, .37, .48, color, 3);
        } else p.part(0, 0, 0, 1.3*scale, 1.16*scale, 1.4*scale, color, 3);
      }
    }
  }
}
