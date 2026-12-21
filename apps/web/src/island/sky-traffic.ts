// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { districtCenter } from "./atlas";
import { phases } from "./bay";
import { bayOffset, day, ticksPerSecond, type V3, type View } from "./model";
import { amber, aqua, blend, carbon, ceramic, coral, Panels, tau } from "./sky-parts";
import { spaceport } from "./sky-people";

const limit = 96;
export const trafficBoxes = limit * 25 + 240;
const indigo: V3 = [.02,.07,.24], steel: V3 = [.2,.28,.37];
const liveries: V3[] = [amber, ceramic, [.019,.46,.54], [.73,.14,.04], [.075,.16,.36]];
const corridors = [[0, 4], [1, 7], [3, 5], [2, 8]] as const;

// Loops relative to the Bay spire. The pontoon runs share an altitude,
// as do the two branches. Crossing lines fly in separate layers.
const loops = [
  { opens: 3, x: -10, z: -48, rx: 18, rz: 34, lift:  9, period: 13, light: aqua },
  { opens: 4, x:   6, z:  53, rx: 18, rz: 39, lift:  9, period: 14, light: amber },
  { opens: 5, x:   0, z:   6, rx: 24, rz: 86, lift: 13, period: 26, light: ceramic },
  { opens: 6, x:  11, z: -48, rx: 39, rz: 17, lift: 17, period: 15, light: amber },
  { opens: 6, x:  11, z:  58, rx: 45, rz: 17, lift: 17, period: 17, light: aqua },
  { opens: 7, x:   2, z:   2, rx: 22, rz: 34, lift: 21, period: 12, light: coral },
  { opens: 8, x:   2, z:   6, rx: 35, rz: 94, lift: 25, period: 29, light: amber },
];

// Borrow every other departure from each of the four crosstown routes.
// Keep slot zero on the camera route even when all seven loops are active.
const departures = [1, 2, 4, 7];

// These slots supply up to seven groups of three from the paid fleet. The
// lead car slows through the tight turns. Wing cars follow on concentric
// paths, so a change of occupancy cannot move another car or its camera.
function shuttle(u: Int32Array, scale: number, seconds: number, slot: number) {
  const line = slot % loops.length, wing = Math.floor(slot / loops.length);
  const route = loops[line]!, phase = u[bayOffset]!;
  if (phase < route.opens || phase >= phases.length || u.length < bayOffset + 7) return;
  const dir = line % 2 ? -1 : 1;
  const angle = dir * (tau * seconds / (route.period * scale) + line * 1.7 - (wing ? .55 / scale : 0));
  const spread = wing === 0 ? 0 : wing === 1 ? -6 : 6;
  const rx = route.rx * scale + spread, rz = route.rz * scale + spread;
  const c = Math.cos(angle), s = Math.sin(angle);
  const x = u[bayOffset + 1]! + route.x * scale + rx * c;
  const z = u[bayOffset + 3]! + route.z * scale + rz * s;
  // The final halo rises to 242. Keep the highest shuttle at 263.5
  // beneath the crosstown turn at 267, allowing for both cars' heave.
  const y = Math.min(238.5, u[bayOffset + 4]!) + route.lift;
  // Before the upper gardens open, descend over the outer pontoons.
  // Use kit progress to climb back out ahead of the new decks.
  const progress = u[bayOffset + 5]! / Math.max(1, u[bayOffset + 6]!);
  const approach = phase < 5 ? blend((Math.abs(z - u[bayOffset + 3]!) / scale - 34) / 40)
    * (phase === 4 ? 1 - blend(progress) : 1) : 0;
  return {x, z, y: y + (114 - y) * approach + .36 * Math.sin(angle * 3),
    yaw: Math.atan2(dir * rz * c, -dir * rx * s), light: route.light};
}

/** Two straights with semicircular ends. Cruise above the center of the
 * avenue, climbing before a turn so even the tallest tower is clear.
 * Slots are independent of occupancy. Adding a fare never moves a rider. */
export function taxi(v: View, side: number, seconds: number, i = 0) {
  if (!v.civic!.taxis || v.civic!.fog) {
    const dock = spaceport(side, false, v);
    return { x: dock.x + 10, y: dock.deck + .72, z: dock.z - 5, yaw: -Math.PI / 2 };
  }
  const slot = Math.floor(i / 2);
  if (slot < 3 * loops.length && i % 8 === departures[slot % 4] && v.urban?.[bayOffset]) {
    const flight = shuttle(v.urban, side / 1024, seconds, slot);
    if (flight) return flight;
  }
  const route = i % corridors.length, [a, b] = corridors[route]!;
  const top = districtCenter(v.urban!, a), bottom = districtCenter(v.urban!, b);
  const scale = side / 1024, radius = (bottom.z - top.z)/2;
  const center = (top.x + bottom.x) / 2, room = Math.min(center, side - center) - 16*scale;
  const line = Math.min(268*scale, room), east = Math.min(radius, room - line/2);
  const arc = Math.PI * radius, half = line + arc;
  const phase = (seconds * (14 + route * 1.5) + line*.5 + half * (Math.floor(i / 4) * .763932 + route*.3)) % (half*2);
  const sign = phase >= half ? -1 : 1;
  const t = phase % half, angle = Math.max(0, (t - line)/radius);
  const x = center + (Math.min(line,t) - line/2 + Math.sin(angle)*east)*sign;
  const z = top.z + radius*(1 - Math.cos(angle)*sign);
  const climb = blend((Math.abs(t - line/2) - 15*scale) / (line/2 - 15*scale));
  const yaw = Math.atan2(radius*Math.sin(angle), east*Math.cos(angle)) + (sign > 0 ? 0 : Math.PI);
  return {x, z, y: 119 + (148 + 12*route)*climb + 17*route + .33*Math.sin(seconds*2.7 + i), yaw};
}

export function taxis(p: Panels, v: View, side: number, seconds: number, eye: V3) {
  const count = v.civic!.fog ? 1 : Math.max(1, Math.min(limit, v.civic!.taxis));
  for (let i = 0; i < count; i++) {
    const car = taxi(v, side, seconds, i);
    const {x, y, z, yaw} = car;
    const distance = Math.hypot(x-eye[0], y-eye[1], z-eye[2]);
    if (distance > 1050) continue;
    const close = distance < 235, body = liveries[i % liveries.length]!;
    p.frame(x, y, z, yaw);
    if ("light" in car) {
      // A long cabin and two luminous nacelles distinguish local service
      // from the shorter four-fan cars on the crosstown routes.
      p.part(0, 0, 0, 6.8, 1.24, 2.62, ceramic);
      p.part(.28, .77, 0, 5.97, 1.08, 2.55, indigo, 2);
      p.part(-.08, 1.36, 0, 5.32, .23, 2.62, car.light, 3);
      p.part(3.41, .25, 0, .1, .28, 2.1, ceramic, 3);
      for (let s = -1; s <= 1; s += 2) {
        p.part(-.5, -.22, s * 1.71, 4.98, .8, 1.11, carbon);
        p.part(-.5, -.31, s * 2.27, 4.73, .29, .10, car.light, 3);
        p.part(-3, -.22, s * 1.71, .18, .6, .92, car.light, 3);
        if (close) {
          p.part(-2.76, .54, s * 1.24, .3, 1.13, .33, coral, 3);
          for (let k = -1; k <= 1; k++) p.part(k * 1.54, .82, s * 1.29, .16, .9, .09, carbon);
        }
      }
      continue;
    }
    p.part(0, 0, 0, 5.43, 1, 2.39, body);
    p.part(-.27, .73, 0, 3.93, .91, 2.21, indigo, 2);
    p.part(-.44, 1.25, 0, 3.3, .19, 2.32, body);
    if (close) {
      p.part(-.31, -.57, 0, 4.39, .26, 2.1, carbon);
      p.part(2.01, .78, 0, 1.14, .15, 2.21, indigo, 2, -.84);
      p.part(-.09, 1.44, 0, .91, .24, .48, amber, 3);
      p.part(-.2, .81, 0, .126, .73, 2.28, carbon);
      p.part(-1.98, .81, 0, .185, .87, 2.25, body);
      p.part(2.73, .28, 0, .076, .216, 2.03, ceramic, 3);
    }
    for (let s = -1; s <= 1; s += 2) {
      p.part(-2.754, .132, s*.89, .144, .218, .477, coral, 3);
      p.part(0, -.05, s*1.36, 3.97, .275, .65, carbon);
      for (let end = -1; end <= 1; end += 2) {
        p.part(end*1.82, -.036, s*1.74, 1.38, .45, .86, body);
        if (close) p.part(end*1.82, .15, s*1.74, 1.1, .23, .72, carbon);
        p.part(end*1.82, -.28, s*1.74, .91, .146, .65, aqua, 3);
      }
    }
  }
}

/** One launch may clear per quarter day. Compress the 23-second shot
 * into that shift at high speed. Use elapsed civic time so a slower
 * tempo never rewinds a flight. The last second is a hold at the pier. */
export function launchClock(v: View, ahead = 0) {
  const physical = v.launchAge === undefined ? 0 : (v.launchAge + ahead) / ticksPerSecond;
  const start = v.civic?.launchTick ?? -1;
  if (start < 0 || v.elapsed === undefined) return physical;
  return Math.max(physical, (v.elapsed - start + ahead) * 24 / (day / 4));
}

export function rocket(v: View, size: number, ahead: number) {
  const dock = spaceport(size, false, v), station = spaceport(size, true, v);
  const age = launchClock(v, ahead);
  const ascent = blend(Math.min(14, age)/14);
  // Return the observation point to the barge between launches.
  const track = ascent * (1 - blend((age - 17)/6));
  return {
    x: dock.x + (station.x - dock.x) * track * track,
    y: dock.deck + 13.8 + (station.deck - dock.deck) * track,
    z: dock.z, age, track,
  };
}

function platform(p: Panels, size: number, orbit: boolean, modules: number, v: View) {
  const dock = spaceport(size, orbit, v);
  p.frame(dock.x, dock.deck, dock.z);
  p.part(0, -1.6, 0, 34, 3, 25, carbon);
  p.part(0, -.18, 0, 32, .36, 23, steel);
  for (let s = -1; s <= 1; s += 2) {
    p.part(0, .04, s*10.8, 31, .09, .32, amber);
    p.part(0, -.6, s*12.61, 32, .52, .37, orbit ? aqua : amber, 3);
    if (orbit) {
      p.part(s*25, -2, 0, 23, 2.2, 2.7, ceramic);
      for (let j = 0; j < 5; j++) {
        p.part(s*(19 + 5*j), -1, 0, 4.67, .41, 44, indigo, 2);
        p.part(s*(19 + 5*j), -.78, 0, .16, .08, 43.89, ceramic);
      }
    } else {
      p.part(0, -3.41, s*8.2, 34.85, 3.2, 5.52, coral);
      p.part(-9, 13, s*3, 1, 26, 1, steel);
      p.part(-9, 26, s*3, 1, .8, 1, coral, 3);
    }
  }
  if (!orbit) {
    for (let j = 0; j < 7; j++) p.part(-9, 1 + 4*j, 0, 2.12, .52, 7.2, amber);
    p.part(-6, 17, 0, 7, .64, 3.14, steel);
    for (let i = 0; i < 16; i++) {
      const a = tau*i/16;
      p.part(5*Math.cos(a), .042, 5*Math.sin(a), 1.35, .08, .27, ceramic, 1, 0, a + Math.PI/2);
    }
    for (let i = 0; i < 4; i++) {
      p.part(-11+i*3, .91, 8.6, 2.45, 1.82, 2.46, i%2 ? coral : indigo);
      p.part(-11+i*3, .92, 9.87, .38, 1.83, .09, ceramic);
    }
  } else {
    for (let i = 0; i < Math.min(modules, 12); i++) {
      const x = (i%6 - 2.5)*5, y = Math.floor(i/6)*4.4;
      p.part(x, y+2.15, -7, 4.92, 4.25, 6.3, ceramic);
      p.part(x, y+2.38, -3.81, 3.76, 1.3, .2, indigo, 2);
      p.part(x, y+3.56, -3.74, 2.69, .18, .14, aqua, 3);
    }
  }
}

export function launches(p: Panels, v: View, size: number, ahead: number) {
  platform(p, size, false, 0, v);
  if (v.civic!.station || v.civic!.launches) platform(p, size, true, v.civic!.station, v);
  const {x, y, z, age} = rocket(v, size, ahead);
  // The delivered capsule stays on the station while the next stack
  // rises at the barge. No descending vehicle on the camera's way back.
  const waiting = age > 17;
  if (waiting || v.civic!.launches > 1) {
    const station = spaceport(size, true, v);
    p.frame(station.x - 8, station.deck, station.z + 4);
    p.part(0, 1.6, 0, 4.48, 3.2, 4.48, ceramic);
    p.part(0, 3.5, 0, 4.56, .67, 4.56, indigo, 2);
    p.part(0, 4.6, 0, 3.81, 1.6, 3.81, ceramic);
    p.part(0, 5.96, 0, 2.73, 1.14, 2.73, ceramic);
    p.part(0, 6.93, 0, 1.43, .88, 1.43, coral);
  }
  const pad = spaceport(size, false, v);
  p.frame(waiting ? pad.x : x, waiting ? pad.deck + 13.8 : y, z);
  p.part(0, -1.1, 0, 4.48, 20.9, 4.48, ceramic);
  p.part(0, 1.28, 0, 4.58, .58, 4.58, coral);
  p.part(0, .68, 0, 4.58, .16, 4.58, coral);
  p.part(0, -8, 0, 4.57, 1.26, 4.57, carbon);
  p.part(0, 4.49, 0, 4.56, 1.71, 4.56, indigo, 2);
  p.part(0, 9.81, 0, 3.81, 1, 3.81, ceramic);
  p.part(0, 11, 0, 2.73, 1.43, 2.73, ceramic);
  p.part(0, 12.24, 0, 1.43, 1.14, 1.43, coral);
  const burn = age > 0 && age < 12;
  for (let i = 0; i < 4; i++) {
    const angle = tau * i/4, dx = Math.cos(angle), dz = Math.sin(angle);
    p.part(2.62*dx, -8.72, 2.62*dz, 1.37, 6, .53, carbon, 1, .23, angle);
    p.part(2.25*dx, -3, 2.25*dz, .16, 5.1, .24, steel, 1, 0, angle);
    p.part(dx, -12.17, dz, 1.48, 1.69, 1.48, carbon);
    if (burn) {
      const length = 1 + (6 + Math.sin(19*age+i))*blend(age*.5)*(1-blend((age-10)/2));
      p.part(dx, -12.84-length*.5, dz, 1.39, length, 1.39, i%2 ? amber : ceramic, 3);
    }
  }
  if (burn) {
    for (let i = 0; i < 46; i++) {
      const t = (age*1.3 + i*.391) % 1;
      const spread = (.7 + t*5)*blend(age);
      const scale = (.17 + .63*(1-t)) * (1 - blend((age-10)/2));
      p.part(Math.sin(i*2.4)*spread, -13 - t*26*blend(age*.5), Math.cos(i*2.4)*spread, scale, scale*2.25, scale, i%3 ? amber : coral, 3);
    }
  }
}
