// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Contact, tissue } from "../npc/contact";
import { mix, state, type Vec } from "./model";

// A vertex on the outer calf, in the packed coordinates used by both
// renderers. The importer checks its position, normal and bone weights.
export const point: Vec = [-4492, 6424, 2676];
export const normal: Vec = [-78, 5, -100];
export const shift: Vec = [0.02, 0.023, 0.11];
export const bind = point.map((x, i) => (x * 1.8) / 32768 - shift[i]!) as Vec;
export const bend = (time: number, pace: number, depth: number) =>
  depth * (0.5 - 0.5 * Math.cos(((time % 4) * 2 * Math.PI * (pace + 1)) / 4));

const hz = 240;
const samples = 4 * hz;
// Replay fixed 100 ms load pulses at the top and bottom of each squat.
// Two coupled damped oscillators come from the NPC motion lab. Because
// the system is linear in load, one response supplies all three buttons.
export function response(pace: number, depth: number) {
  const contact = new Contact();
  const data = new Float32Array(samples * 2);
  const interval = samples / (2 * (pace + 1));
  // Warm the periodic motion before recording one cycle for frame seeking.
  for (let i = -samples; i < samples; i++) {
    const tick = (i + samples) % samples;
    const t = bend(tick / hz, pace, depth);
    if (i >= 0) {
      data[2 * i] = contact.depth;
      data[2 * i + 1] = contact.inner;
    }
    contact.step(tissue(...bind, "squat", 60 * t), tick % interval < 24 ? 1 : 0);
  }
  return data;
}
export function applyLoad(p: Float32Array, data: Float32Array, time: number, strength: number) {
  const t = time * hz,
    i = Math.floor(t);
  const a = 2 * (i % samples),
    b = (a + 2) % data.length;
  for (let k = 0; k < 2; k++) {
    const metres = mix(data[a + k]!, data[b + k]!, t - i) * strength;
    p[state + k] = (metres * 8192) / 127;
  }
}
export const indentation = (p: Float32Array) => (p[state]! * 127) / 8192;

// This vertex belongs entirely to shin 4. Match the normalized dual
// quaternion in the vertex shader, including its packing translation.
export function marker(p: Float32Array, loaded: boolean): Vec {
  const i = 4 * 8;
  const f = 1 / Math.hypot(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!);
  const q = (k: number) => p[i + k]! * f;
  const x = q(0),
    y = q(1),
    z = q(2),
    w = q(3);
  const [a, b, c] = point.map(
    (value, k) => (value * 1.8) / 32768 - (loaded ? (normal[k]! * p[state]!) / 8192 : 0),
  ) as Vec;
  const u = y * c - z * b + w * a + q(4),
    v = z * a - x * c + w * b + q(5),
    t = x * b - y * a + w * c + q(6);
  return [
    a + 2 * (y * t - z * v + w * q(4) - x * q(7)),
    b + 2 * (z * u - x * t + w * q(5) - y * q(7)),
    c + 2 * (x * v - y * u + w * q(6) - z * q(7)),
  ];
}
