// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {clamp, smooth} from './motion.mjs';
import {drum} from './part-art.mjs';

// The force comes from the note itself. A drum strikes radially, a bass
// pushes out its sides and a string sends a wave up one rank of cubes.
// The instrument and the two eyes stay attached throughout the gesture.
export function articulation(place, frame, motion) {
  const {icon, player, primary} = place;
  if (!motion || !player.strikes.length) return null;
  let strength = 0, pitch = 0, age = 0, kick = false;
  for (const s of player.strikes) {
    const n = player.voice.notes[s.index];
    const drumHit = s.lane === 'k';
    const length = icon.pad ? .74 : drumHit ? .34 : icon.bass ? .29 : icon.drum ? .152 : .264;
    const span = Math.min(length, Math.max(.095, n.gap*.97));
    if (s.age >= span) continue;
    const peak = Math.min(.066, span*.29);
    const travel = smooth(0, peak, s.age) * smooth(span, peak, s.age);
    const entry = n.rest > frame.spb*.94;
    const accent = Math.abs(n.beat - Math.round(n.beat)) < .026;
    const power = travel * (.56 + .44*s.vel) * (.54 + .38*smooth(.68,.97,s.vel)
      + (entry ? .58 : accent ? .34 : 0));
    if (power <= strength) continue;
    strength = power;
    pitch = s.pitch;
    age = s.age / span;
    kick = drumHit;
  }
  if (strength === 0) return null;
  const level = Math.sqrt(clamp(player.fx.level));
  const open = strength * (primary ? 1 : place.counter ? .84 : .57) * level * (1-smooth(0,.28,frame.tail));
  const column = (Math.round(pitch) % 11 - 5) / 2.5;
  return {open, column, age, kick};
}

// Match the rotation order used by the instrument's vertex shader and
// project the actual attachment, including turns made by dragging.
export function projectPeg(p, [x, y, z], turn, tilt) {
  const a = p.tilt + tilt*2.2, b = p.yaw + turn*2.4, c = p.roll;
  const ty = y*Math.cos(a)-z*Math.sin(a), tz = y*Math.sin(a)+z*Math.cos(a);
  const tx = x*Math.cos(b)-tz*Math.sin(b), dz = x*Math.sin(b)+tz*Math.cos(b);
  const unit = p.size/5, depth = 1 - unit*dz/1.45;
  return [(p.u + unit*(tx*Math.cos(c)-ty*Math.sin(c)))/depth,
    (p.y + unit*(tx*Math.sin(c)+ty*Math.cos(c)))/depth, depth*p.depth];
}

export function stringEnd(i) {
  return [.349*i, -2.882 + .82*(i/5)**2, 1.993];
}

const key = [-3,-2.5,-2,-1.5,-1,0,.5,1,1.5,2,2.5,3];
export function attachment(place, strike) {
  const {icon, player} = place;
  const {family} = player.voice.part;
  const pitch = Math.round(strike.pitch);
  const side = pitch%2 ? 1 : -1;
  if (icon.strings) return stringEnd(pitch%11-5);
  if (icon.drum) {
    if (icon.drumType === 3) return [side*1.9,.9,1.61];
    if (icon.drumType === 1) return [drum(strike.lane) < 2 ? -1.17 : 1.17,-1.43,1.85];
    return [0,-1.72,1.95];
  }
  if (icon.bass) return [side*1.36,-1.44,2.02];
  if (family === 'mallets') return [(pitch%8-3.5)*.53,-1.38-.24*strike.hit,1.91];
  if (icon.keys) {
    const x = key[pitch%12], sharp = !Number.isInteger(x);
    return [.58*x, sharp ? -1.49 : -2.07, sharp ? 2.07 : 1.83];
  }
  if (icon.bell) return [(pitch%3-1)*1.47,-2.03,1.97];
  if (family === 'winds') return [(pitch%9-4)*.45,-2.48+.134*(pitch%9),1.71];
  if (family === 'brass') return [side*1.72,-1.38,2];
  if (family === 'voice') return [0,-1.38,1.91];
  if (icon.pad || family === 'field') return [(pitch%12-5.5)*.337,-1.36,1.85];
  return [0,-1.78,1.9];
}
