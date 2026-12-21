// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { districtCenter } from "./atlas";
import { phases } from "./bay";
import type { Ground } from "./ground";
import { bayOffset, Stat, type V3, type View } from "./model";
import { amber, aqua, blend, carbon, ceramic, Panels, tau } from "./sky-parts";

type Street = Pick<Ground, "surface" | "voxel" | "side">;
const skin: V3[] = [[.64,.32,.18], [.39,.165,.08], [.94,.59,.38], [.26,.094,.048], [.72,.41,.22]];
const coats: V3[] = [[.05,.28,.42], [.75,.08,.03], [.086,.4,.25], [.7,.49,.24], [.18,.12,.29], [.97,.55,.05], ceramic, [.55,.13,.25]];
const boots: V3 = [.067,.04,.028], navy: V3 = [.043,.094,.195], orange: V3 = [1,.175,.012];
const darkHair: V3 = [.052,.018,.012], silver: V3 = [.42,.36,.29];
const closeLimit = 64;
const farLimit = 192;
export const pedestrianBoxes = closeLimit * 36 + farLimit * 3;

function walkable(field: Street, x: number, z: number) {
  const {ground, water, road} = field.surface(x, z);
  if (road === 0 || water > .4 || field.voxel(x, ground + .1, z) || field.voxel(x, ground + 1, z)) return null;
  return ground;
}

/** A named resident gets a reserved place on the avenue. Follow the
 * district in her schedule. Search in both directions after a street edit. */
export function resident(v: View, field: Street, seconds: number) {
  const person = v.civic!.person;
  const { x, z } = districtCenter(v.urban!, person.district);
  if (person.pose === "orbit" || person.pose === "ferry") {
    const port = spaceport(field.side, person.pose === "orbit", v);
    return { x: port.x + 7, y: port.deck, z: port.z + 4, stride: 0, pace: 0, yaw: 0, safe: true };
  }
  const t = seconds * .066, walk = person.pose === "walk";
  const offset = walk ? Math.sin(t) * 23 : 17;
  const speed = walk ? Math.cos(t) : 0;
  const stride = speed < 0 ? 46 - offset : offset;
  const yaw = walk ? Math.PI * blend(.5 - speed * 3) : 0;
  const start = x + .5 + offset, sidewalk = z + 8.4;
  for (let k = 0; k <= 40; k++) {
    const a = start + (k % 2 ? k + 1 : -k) * .5;
    const y = walkable(field, a, sidewalk);
    if (y !== null) return { x: a, y, z: sidewalk, stride, pace: Math.min(1, Math.abs(speed)*2), yaw, safe: true };
  }
  return { x: start, y: field.surface(start, sidewalk).ground, z: sidewalk, stride, pace: 0, yaw: 0, safe: false };
}

/** The Bay settlement occupies the old launch site. Move both ends of
 * the ascent down the channel, keeping the original pier for replays. */
export function spaceport(side: number, orbit: boolean, v: View) {
  const phase = v.urban?.[bayOffset] ?? 0;
  const south = phase > 0 && phase < phases.length;
  return { x: (orbit ? 778 : south ? 675 : 691) * side / 1024,
    z: (south ? 820 : 644) * side / 1024, deck: orbit ? 433 : 67 };
}

// Both limbs are two rigid links. During stance the foot travels backward
// at the walking speed, then lifts and comes forward during recovery.
function human(p: Panels, id: number, seconds: number, stride: number, pace: number, working: boolean, seated: boolean, far: boolean) {
  const lina = id === 0, carrying = !lina && id % 7 === 3;
  const coat = lina ? orange : coats[id % coats.length]!, face = skin[id % skin.length]!;
  const hair = id % 4 === 1 ? boots : id % 7 === 2 ? silver : darkHair, jeans = id % 3 ? navy : carbon;
  const k = stride / 1.36, bob = pace * .036 * Math.sin(tau * (2 * k - .25));
  const hip = seated ? .56 : .92 + bob;
  if (far) {
    p.part(0, .46, 0, .29, .88, .37, jeans, 4);
    p.part(0, 1.21, 0, .38, .72, .59, coat, 4);
    p.part(0, 1.72, 0, .35, .35, .37, face, 4);
    return;
  }
  const glance = .24 * Math.sin(seconds * 1.37 + id) + .12 * Math.sin(tau * k);
  const lean = working ? -.19 : -.064 * pace;
  p.part(0, hip, 0, .34, .24, .44, jeans, 4);
  p.part(-lean*.32, hip + .32, 0, .34, .63, .47, coat, 4, lean);
  p.part(.05 - lean*.51, hip + .813, 0, .334, .369, .347, face, 4, 0, glance);
  p.part(-.076 - lean*.51, hip + .922, 0, .242, .271, .386, hair, 4, 0, glance);
  p.part(.034 - lean*.51, hip + 1.005, 0, .39, .1, .39, hair, 4, 0, glance);
  if (lina) {
    p.part(-.18, hip + .784, 0, .2, .36, .22, hair, 4, .18);
    p.part(.05 - lean*.51, hip + 1.077, 0, .436, .15, .431, amber, 1, 0, glance);
    p.part(.084 - lean*.51, hip + 1.008, 0, .54, .048, .48, amber, 1, 0, glance);
    p.part(.042 - lean*.32, hip + .262, 0, .38, .077, .508, ceramic, 1, lean);
    p.part(-.198, hip + .347, 0, .187, .456, .394, carbon);
    p.part(-.3, hip + .4, 0, .038, .105, .234, aqua, 3);
    if (working) {
      p.part(.64, .61, 0, .4, 1.22, .61, carbon);
      p.part(.43, 1.07, 0, .046, .16, .42, aqua, 3);
      p.part(.63, 1.22, 0, .46, .067, .65, amber);
    }
  } else {
    if (id%4 === 1) {
      p.part(.06, hip + 1.057, 0, .41, .085, .42, jeans);
      p.part(.3, hip + 1.021, 0, .14, .031, .4, jeans);
    } else if (id%4 === 2) {
      p.part(-.143, hip+.814, 0, .17, .45, .39, hair, 4, .21);
      p.part(-.25, hip+.601, 0, .133, .24, .155, hair, 4, .14);
    }
    if (carrying) p.part(.39, hip + .24, 0, .41, .38, .56, coats[3]!);
    else if (id%3 === 1) p.part(-.191, hip+.311, 0, .2, .413, .32, boots);
  }
  if (seated) {
    p.part(-.05, .406, 0, .48, .09, 1, boots);
    p.part(-.07, .19, 0, .33, .38, .6, carbon);
  }
  for (let s = -1; s <= 1; s += 2) {
    p.part(.218 - lean*.51 - s * .09 * Math.sin(glance), hip + .831, s*.082 + .16*Math.sin(glance), .035, .045, .043, carbon, 4);
    const step = k + (s === 1 ? .5 : 0), u = step - Math.floor(step);
    const toe = seated ? .481 : (u < .5 ? .34 - 1.36 * u : -.34 * Math.cos(tau * (u - .5))) * pace;
    const h = .1 + (u < .5 ? 0 : .19 * Math.sin(tau * (u - .5)) * pace);
    const dy = hip - h, distance = Math.hypot(toe, dy);
    const bend = Math.sqrt(Math.max(0, .452 ** 2 - distance ** 2 / 4)) / distance;
    const knee = toe * .5 + dy * bend, height = hip - dy * .5 + toe * bend;
    p.part(knee * .5, (hip + height)*.5, s*.122, .202, .52, .208, jeans, 4, Math.atan2(knee, hip - height));
    p.part((knee + toe)*.5, (height + h)*.5, s*.122, .162, .47, .182, jeans, 4, Math.atan2(toe - knee, height - h));
    p.part(toe + .069, h - .022, s*.122, .31, .142, .195, boots, 4);
    const hand = working || carrying ? .335 : -.83 * toe;
    const lift = working ? .257 + .082 * Math.sin(4*seconds + s) : carrying ? .155 : -.054;
    p.part(.034 + hand*.18, hip + .39, s*.302, .184, .39, .152, coat, 4, hand*.57);
    p.part(hand*.65 + .044, hip + (.23 + lift)*.5, s*.302, .14, .331, .146, coat, 4, Math.atan2(hand*.66 + .06, .23 - lift));
    p.part(hand + .082, hip + lift, s*.302, .133, .16, .142, face, 4);
  }
}

// Horizontal offsets from the spire and absolute deck levels in bay.rs.
// Stay between the pavilions on the pontoons. The bridge endpoints are
// inside the towers, so use the open middle of each span.
function pontoon(phase: number, x: number, z: number, r: number, half: number) {
  return [
    [phase, x-r,69,z-half, x-r,69,z+half], [phase, x+r,69,z-half, x+r,69,z+half],
    [phase, x-half,69,z-r, x+half,69,z-r], [phase, x-half,69,z+r, x+half,69,z+r],
  ] as const;
}

// Trees stand six cells in from the rim on either map. Walk outside
// the trees on the small decks and inside them on the larger ones.
const promenades = [3, 5].map(inset => [
  ...pontoon(3, -10, -80, 18 - inset, 6),
  ...pontoon(4, 6, 92, 20 - inset, 7),
  [5, -10,134,-80, 0,140,0], [5, 6,140,92, 0,140,0],
  [6, -10,134,-80, 50,159,-50], [6, 6,140,92, 56,164,62],
  [7, 50,159,-50, -15,196,-30],
  [8, -34,164,-47, -37,166,55], [8, 50,159,-50, 56,164,62],
] as const);

export function pedestrians(p: Panels, v: View, field: Street, eye: V3, seconds: number) {
  const city = v.civic!, lina = resident(v, field, seconds);
  let near = 0, far = 0;
  if (city.population && lina.safe && Math.hypot(lina.x - eye[0], lina.y - eye[1], lina.z - eye[2]) < 210) {
    p.frame(lina.x, lina.y, lina.z, lina.yaw);
    human(p, 0, seconds, lina.stride, lina.pace, city.person.pose === "work" || city.person.pose === "orbit", city.person.pose === "rest", false);
    near++;
  }
  // Mirror a 72-voxel stretch of sidewalk in both directions. Group
  // commuters into pairs with the same cadence and different stride phase.
  const night = v.stat[Stat.time]! > 5100;
  const u = v.urban!, phase = u[bayOffset] ?? 0, scale = field.side / 1024;
  if (phase >= 3 && phase < phases.length && city.population) {
    const cx = u[bayOffset + 1]! + .5, cz = u[bayOffset + 3]! + .5;
    for (const [route, [opens,x0,y0,z0,x1,y1,z1]] of promenades[scale - 1]!.entries()) {
      if (phase < opens) break;
      const dx = (x1 - x0) * scale, dz = (z1 - z0) * scale;
      const length = Math.hypot(dx,dz), steps = Math.max(Math.abs(dx), Math.abs(dz));
      const bridge = opens >= 5, reach = bridge ? .25 : .5, lane = bridge ? .55 : .65;
      const a = cx + x0 * scale, b = cz + z0 * scale;
      if (Math.hypot(a + dx/2 - eye[0], (y0+y1)/2 - eye[1], b + dz/2 - eye[2]) > 365 + length * reach) continue;
      const count = night ? 2 : bridge ? 8 : 4;
      for (let i = 0; i < count; i++) {
        // An oval slows each walker through the turn. Integrate distance
        // along the span for the same foot cadence on both map sizes.
        const half = length * reach, id = 220 + route * 8 + i;
        const t = seconds * (1.48 + .07 * (route % 4)) / half + route * 1.28 + i * tau / count;
        const c = Math.cos(t), s = Math.sin(t), f = .5 - c * reach;
        const x = a + dx*f - lane*s*dz/length, z = b + dz*f + lane*s*dx/length;
        const j = Math.abs(dx) > Math.abs(dz) ? Math.abs(Math.floor(x) - Math.floor(a))
          : Math.abs(Math.floor(z) - Math.floor(b));
        const q = j / steps;
        // Match the rounded centerline and integer arch, then verify the
        // surface in the current frame. An edit can remove any segment.
        let h = Math.round(y0 + (y1-y0)*q) + (bridge ? Math.floor(32*j*(steps-j)/(steps*steps)) : 0);
        if (bridge && field.voxel(x,h+1,z) === 28) h++;
        else if (bridge && !field.voxel(x,h,z) && field.voxel(x,h-1,z) === 28) h--;
        if (field.voxel(x,h,z) !== (bridge ? 28 : 19) || field.voxel(x,h+1,z) ||
            field.voxel(x,h+2,z) || field.voxel(x,h+3,z)) continue;
        const dist = Math.hypot(x - eye[0], h+1 - eye[1], z - eye[2]);
        const simple = dist > 46 || near >= closeLimit;
        if (dist > 365 || (simple && far >= farLimit)) continue;
        const stride = half * (2*Math.floor(t / Math.PI) + 1 - (s < 0 ? -c : c));
        p.frame(x, h+1, z, Math.atan2(dz,dx) + Math.atan2(lane*c,half*s));
        human(p, id, seconds, stride, Math.min(1, Math.abs(s)*2), false, false, simple);
        if (simple) far++;
        else near++;
      }
    }
  }
  for (let d = 0; d < city.districts.length; d++) {
    const {x, z} = districtCenter(v.urban!, d);
    if (Math.abs(x - eye[0]) > 250 || Math.abs(z - eye[2]) > 250) continue;
    const pop = city.districts[d]!.population;
    const n = Math.min(night ? 32 : 80, Math.ceil(pop / (night ? 260 : 100)));
    for (let i = 0; i < n; i++) {
      const lane = i % 4, north = lane >= 2, pair = Math.floor(i / 8);
      const sign = lane % 2 ? 1 : -1;
      const speed = 1.33 + .08 * ((lane + d) % 4);
      const gap = 5.2 * Math.sin(1.4 + pair*17.479 + lane*1.76 + d);
      const t = (144 + pair * 14.4 + gap + lane * 19 + seconds * speed + (i & 4 ? .5*Math.sin(pair*2.02) : 0)) % 144;
      const dir = t < 72 ? 1 : -1, progress = 36 - Math.abs(t - 72);
      const track = sign * ((north ? 5.37 : 6.62) + (i & 4 ? .76 : 0) + (dir === 1 ? 1.45 : 0));
      const a = x + .5 + (north ? track : progress), b = z + .5 + (north ? progress : track);
      const id = 1 + (17 * d + 13 * i) % 211;
      const dist = Math.hypot(a - eye[0], b - eye[2], 72 - eye[1]);
      if (dist > 195 || (Math.abs(a - lina.x) < 1.2 && Math.abs(b - lina.z) < 1.1)) continue;
      // Keep the short portrait shot unobstructed in a crosswalk crowd.
      const dx = eye[0] - lina.x, dz = eye[2] - lina.z;
      const along = (a-lina.x)*dx + (b-lina.z)*dz;
      if (dist < 6 && dx*dx + dz*dz < 40 && along > 0 && Math.abs((a-lina.x)*dz - (b-lina.z)*dx) < 3.58) continue;
      const simple = dist > 46 || near >= closeLimit;
      if (simple && far >= farLimit) continue;
      const h = walkable(field, a, b);
      if (h === null) continue;
      p.frame(a, h, b, (north ? Math.PI / 2 : 0) + (dir < 0 ? Math.PI : 0));
      human(p, id, seconds, t + id*.16, 1, false, false, simple);
      if (simple) far++;
      else near++;
    }
  }
}
