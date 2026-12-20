// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { boxFloats } from "./animals";
import type { V3 } from "./model";
import type { Body, Ride } from "./rides";

// The fourth color component encodes the finish and the part's bank angle.
// RGB is diffuse reflectance in linear light, in the same space as the island.
const enamel = 1, glass = 2, lamp = 3, matte = 4;
const pine: V3 = [.024,.237,.216], mint: V3 = [.066,.414,.34], ink: V3 = [.014,.021,.028];
const dark: V3 = [.042,.054,.066], tire: V3 = [.021,.024,.027], steel: V3 = [.19,.23,.26];
const light: V3 = [.61,.66,.7], cream: V3 = [.84,.764,.54], canopy: V3 = [.018,.046,.068];
const amber: V3 = [.93,.235,.023], cherry: V3 = [.68,.026,.012], blue: V3 = [.049,.136,.29];
const bone: V3 = [.79,.81,.75], teak: V3 = [.38,.147,.045], cork: V3 = [.7,.44,.19];
const sides = [-1,1] as const;

type Panel = (a: number, h: number, d: number, length: number, height: number, width: number, color: V3,
  finish?: number, pitch?: number, bank?: number, yaw?: number) => void;

export function drawFleet(bodies: Record<Ride, Body>, out: Float32Array, eye: V3) {
  let count = 0;
  for (const kind of ["truck", "skiff", "glider"] as const) {
    const b = bodies[kind], { x, y, z } = b;
    if (!x) continue;
    const near = Math.hypot(x-eye[0], y-eye[1], z-eye[2]) < 200;
    const co = Math.cos(b.yaw), si = Math.sin(b.yaw), cp = Math.cos(b.pitch), sp = Math.sin(b.pitch);
    const cb = Math.cos(b.bank), sb = Math.sin(b.bank);
    const panel: Panel = (a, h, d, length, height, width, color, finish = enamel, pitch = 0, bank = 0, yaw = 0) => {
      if ((count + 1)*boxFloats > out.length) return;
      const vertical = cb*h - sb*d, right = sb*h + cb*d, forward = cp*a - sp*vertical;
      // Compose local rotations with the chassis transform. The front axle
      // steers and rolls on a slope without pulling the hub out of the rim.
      let heading = b.yaw, tilt = b.pitch, roll = b.bank + bank;
      if (pitch || yaw) {
        const c = Math.cos(pitch), s = Math.sin(pitch), f = Math.cos(yaw), r = Math.sin(yaw);
        const u = s*cb - c*r*sb;
        heading += Math.atan2(s*sb + c*r*cb, c*f*cp - u*sp);
        tilt = Math.asin(Math.max(-1, Math.min(1, c*f*sp + u*cp)));
        roll = bank + Math.atan2(r*sp + f*sb*cp, -s*f*sp + (c*cb + s*r*sb)*cp);
      }
      const i = count++*boxFloats;
      out[i] = x + co*forward - si*right;
      out[i+1] = y + sp*a + cp*vertical;
      out[i+2] = z + si*forward + co*right;
      out[i+3] = heading;
      out[i+4] = length; out[i+5] = height; out[i+6] = width; out[i+7] = tilt;
      out[i+8] = color[0]; out[i+9] = color[1]; out[i+10] = color[2];
      out[i+11] = 8*finish + Math.atan2(Math.sin(roll), Math.cos(roll));
    };
    if (kind === "truck") pickup(panel, b, near);
    else if (kind === "skiff") launch(panel, b, near);
    else glider(panel, b, near);
  }
  return count;
}

function pickup(p: Panel, b: Body, near: boolean) {
  // Long chassis, short overhangs, open bed, and a two-tone utility cab.
  p(0,-.41,0,8.7,.45,2.86,ink,matte);
  p(0,-.04,0,8.45,.57,3.51,pine);
  p(.42,.49,0,3.22,1.36,3.73,pine);
  p(3.05,.58,0,2.56,.93,3.68,mint);
  p(2.96,1.04,0,2.48,.16,3.74,pine);
  p(3.03,1.16,0,2.06,.13,1.7,mint);
  p(.38,1.65,0,2.41,1.16,3.46,canopy,glass);
  p(1.67,1.64,0,.2,1.28,3.47,canopy,glass,.36);
  p(-.96,1.6,0,.28,1.43,3.66,pine);
  p(-1.116,1.7,0,.11,.93,3,canopy,glass);
  p(.34,2.3,0,2.98,.24,3.8,cream);
  p(.34,2.44,0,2.47,.09,3.55,cream);
  p(-2.73,.29,0,2.98,.18,3.56,teak,matte);
  p(-4.12,.61,0,.26,1.05,3.73,pine);
  p(-4.266,.64,0,.09,.66,2.94,mint);
  p(-4.332,.85,0,.1,.16,.7,ink);
  p(-4.31,1.1,0,.17,.12,3.76,steel);
  p(-4.37,-.11,0,.29,.33,4.14,light);
  p(4.35,-.1,0,.34,.38,4.06,light);
  p(4.313,.6,0,.13,.91,2.6,ink,matte);
  p(-4.54,-.09,0,.07,.25,.82,cream);
  p(-2.07,.66,-.44,1.16,.64,2.04,amber);
  p(-2.07,1.01,-.44,1.2,.14,2.12,dark);
  if (near) {
    for (let i = 0; i < 5; i++) p(4.39,.28+i*.148,0,.09,.055,2.34,steel);
    for (let i = -3; i <= 3; i++) p(-2.75,.384,.417*i,2.9,.05,.063,cork,matte);
    p(-4.53,-.27,.97,.42,.18,.24,dark);
    p(-3.42,.6,.94,.8,.6,.97,steel);
    p(-3.42,.94,.94,.42,.1,.91,amber);
    p(-3.64,1.42,.94,.09,.91,.09,steel);
    p(-3.28,1.42,.94,.09,.91,.09,steel);
    p(-3.46,1.83,.94,.44,.12,.1,dark);
  }
  for (const d of sides) {
    p(-2.74,.6,1.76*d,3.14,1.01,.27,pine);
    p(-2.74,1.12,1.76*d,3.18,.12,.31,steel);
    p(-2.09,.68,-.44+d*.63,1.26,.83,.118,ink,matte);
    p(.32,.97,1.88*d,3.64,.18,.072,cream);
    p(1.71,1.68,1.775*d,.18,1.24,.15,pine,enamel,.36);
    p(-.34,1.7,1.76*d,.12,1.2,.12,pine);
    p(.01,-.56,1.94*d,3.05,.16,.51,steel);
    p(4.35,.65,1.5*d,.16,.62,.68,cream,lamp);
    p(4.37,.26,1.65*d,.13,.2,.35,amber,lamp);
    p(-4.29,.67,1.61*d,.13,.58,.38,b.brake ? [1,.052,.009] : cherry,b.brake ? lamp : enamel);
    p(-4.3,.29,1.61*d,.15,.17,.38,amber);
    if (near) {
      p(1.48,1.44,1.99*d,.14,.11,.62,dark);
      p(1.48,1.63,2.29*d,.22,.53,.38,ink);
      p(1.356,1.64,2.3*d,.04,.42,.26,steel,glass);
      p(-.23,.69,1.91*d,.52,.108,.08,light);
      p(-.79,.39,1.877*d,.048,1.28,.05,ink);
      p(.24,2.57,1.45*d,2.58,.12,.12,steel);
      p(-4.327,.58,.96*d,.06,.18,.21,cream);
      p(4.57,-.07,.93*d,.16,.49,.17,dark);
    }
  }
  for (let i = 0; i < 4; i++) {
    const side = i%2 ? 1 : -1, a = i < 2 ? 2.65 : -2.65;
    const h = b.wheels[i]!, d = side*1.74;
    const yaw = i < 2 ? b.steer*(.63 / (1+.00135*b.speed*b.speed)) : 0;
    const co = Math.cos(yaw), si = Math.sin(yaw);
    p(a,.55,d,2.34,.26,.9,pine);
    p(a,.69,d,2.14,.13,.87,mint);
    p(a,h,d,1.36,1.36,.75,tire,matte,0,0,yaw);
    // Treads turn around a solid hub. Keep the silhouette at every distance.
    for (let k = 0; k < 12; k++) {
      const theta = k*Math.PI/6 - b.spin, dx = .76*Math.cos(theta);
      p(a + dx*co, h + .76*Math.sin(theta), d + dx*si, .317,.412,.78, k%2 ? tire : dark,matte,theta,0,yaw);
    }
    const rim = (depth: number, w: number, color: V3, pitch = 0) =>
      p(a - si*side*depth,h,d + co*side*depth,w,w,.117,color,enamel,pitch,0,yaw);
    rim(.385,.82,steel);
    if (near) {
      rim(.393,.8,steel,.785);
      rim(.432,.54,ink);
      for (let k = 0; k < 3; k++)
        p(a-si*side*.46,h,d+co*side*.46,.78,.108,.088,light,enamel,k*Math.PI/3-b.spin,0,yaw);
      rim(.501,.26,amber);
    }
  }
}

function launch(p: Panel, b: Body, near: boolean) {
  // A shallow keel and flared clinker planks make the waterline readable.
  p(-.7,-.28,0,6.94,.82,2.75,blue);
  p(-.93,.06,0,6.04,.34,3.07,blue);
  p(2.48,.17,0,1.41,.76,1.68,blue,enamel,.18);
  p(3.36,.31,0,1.21,.64,.85,blue,enamel,.23);
  p(4.18,.74,0,1.24,.86,.47,blue,enamel,.26);
  p(4.86,1.01,0,.17,1.55,.48,bone,enamel,-.11);
  p(4.86,1.73,0,.36,.17,.62,teak);
  p(-.93,.35,0,6.15,.31,3.04,teak,matte);
  p(-3.94,.74,0,.27,1.37,3.65,blue);
  p(-4.49,.89,0,1.17,1.04,1.18,dark,enamel,0,0,b.steer*.38);
  p(-4.49,1.41,0,1.12,.21,1.09,amber);
  p(-4.35,-.23,0,.65,1.28,.62,ink);
  p(-1.14,.97,0,.97,.27,3.16,cork);
  p(1.83,.97,0,.85,.29,3.03,cork);
  p(.62,1.2,0,.82,1.33,1.84,bone);
  p(.87,2.03,0,.15,.89,1.98,canopy,glass,.28);
  p(.72,2.49,0,.15,.12,2.08,steel);
  if (near) {
    for (let i = -3; i <= 3; i++) p(-.98,.511,i*.39,5.92,.055,.071,cork,matte);
    p(-3.21,.85,1.11,.95,.78,.88,amber);
    p(-3.21,1.24,1.11,.97,.15,.91,dark);
    p(.05,1.62,0,.13,.12,.79,dark,enamel,0,b.steer*1.3);
    p(.05,1.62,0,.13,.79,.12,dark,enamel,0,b.steer*1.3);
    p(-3.7,2.21,-1.46,.067,2.49,.067,steel);
    p(-3.7,3.46,-1.46,.19,.25,.19,bone,lamp);
    p(-4.19,2.95,-1.46,1.02,.57,.074,amber,enamel,.13*Math.sin(b.spin));
  }
  for (const d of sides) {
    for (let i = 0; i < 4; i++) {
      const h = -.12+i*.412, span = 1.54+i*.109;
      const tint = i === 0 ? cherry : i === 3 ? bone : blue;
      p(-.98,h,d*span,6.15,.452,.22,tint);
      p(3.3,h+.18,d*span*.56,3.54,.442,.214,tint,enamel,.117,0,-d*.507);
    }
    p(-.94,1.37,d*1.88,6.31,.14,.32,teak);
    p(3.3,1.55,d*1.08,3.56,.15,.33,teak,enamel,.117,0,-d*.507);
    p(.91,2.03,d,.15,.95,.11,steel,enamel,.28);
    p(1.82,1.52,1.82*d,.33,.17,.22,d > 0 ? [0,.79,.44] : cherry,lamp);
    if (near) {
      for (const a of [-3.36, 1.5]) p(a,1.49,1.82*d,.47,.12,.17,steel);
      p(-2.21,.79,d*2.082,.48,1.35,.46,bone);
      p(-2.21,1.31,d*2.082,.5,.19,.48,amber);
      p(-2.21,.29,d*2.082,.5,.19,.48,amber);
    }
  }
}

function glider(p: Panel, b: Body, near: boolean) {
  // Streamlined pod, rear boom, high aspect ratio wings and split elevators.
  p(.82,.07,0,4.87,.98,1.36,bone);
  p(.91,-.27,0,3.81,.67,1.01,blue);
  p(3.22,.05,0,1.33,.79,1.08,amber);
  p(3.92,.08,0,.44,.49,.6,bone);
  p(.86,.62,0,2.56,.89,1.12,canopy,glass);
  p(2.34,.57,0,.93,.56,1.04,canopy,glass,-.52);
  p(-.64,.48,0,1.2,.64,1.07,canopy,glass,.47);
  p(-3.18,.05,0,4.77,.49,.55,bone);
  p(-5.11,.99,0,.86,2.41,.22,amber,enamel,.31);
  p(-5.34,1.81,0,.75,.58,.26,blue,enamel,.31);
  p(.63,-.91,0,1.18,1.02,.45,tire,matte);
  p(-4.83,-.5,0,.58,.62,.22,tire,matte);
  p(-4.8,-.19,0,.12,.55,.14,steel);
  for (const d of sides) {
    p(.42,.03,.685*d,4.98,.15,.078,amber);
    p(-3.42,.057,.29*d,3.91,.09,.074,blue);
    p(-4.74,.49,d*1.25,1.15,.19,2.67,bone,enamel,0,0,-.1*d);
    p(-5.36,.49,d*1.32,.4,.131,2.32,amber,enamel,-b.pitch*.46);
    // Wing tips rise in a shallow dihedral. Differential ailerons follow the stick.
    for (let i = 0; i < 4; i++) {
      const span = 1.22+i*1.8;
      p(.52-i*.19,.36+.056*span,d*span,2.38-i*.24,.282-i*.025,1.82,bone,enamel,0,-.056*d);
      p(1.7-i*.31,.349+.056*span,d*span,.18,.208-i*.021,1.825,blue,enamel,0,-.056*d);
      p(-.78-i*.066,.356+.056*span,d*span,.35,.144,1.79,i < 2 ? bone : amber,enamel,i < 2 ? .08 : b.steer*d*.5,-.056*d);
    }
    p(-.21,.78,d*7.75,1.63,.211,.54,amber);
    p(-.46,1.02,d*8,1.04,.77,.15,blue,enamel,.23);
    p(-.53,1.42,d*8,.53,.12,.161,d > 0 ? [0,.79,.44] : cherry,lamp);
    if (near) {
      for (let i = 0; i < 2; i++) p(.05-i*.07,.817+i*.016,d*(6.94+i*.32),1.6,.064,.164,amber);
      p(.31,.71,.57*d,.083,.83,.099,steel);
      p(.62,-.92,d*.238,.39,.42,.077,light);
      p(-5.12,1.22,d*.126,.83,.19,.066,bone,enamel,.31);
    }
  }
  p(4.12,.04,0,.26,.47,.48,ink);
  p(4.24,.04,0,.12,2.37,.141,steel,enamel,0,b.spin);
  for (const d of sides) p(4.24,.04+d*1.14*Math.cos(b.spin),d*1.14*Math.sin(b.spin),.16,.16,.148,amber,enamel,0,b.spin);
}
