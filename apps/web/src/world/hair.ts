// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { bones, bound, mix, record } from "./model";

// Radial samples of the shared head in mm, about (0,1668,48).
// Every 20 degrees down from the crown and every 30 from the forehead.
// Continue the last rows past the ears without following the ear folds.
const profile = [
  [104, 104, 104, 104, 104, 104, 104],
  [107, 106, 104, 103, 104, 106, 105],
  [111, 108, 102, 98, 101, 108, 107],
  [112, 107, 93, 89, 95, 105, 107],
  [112, 104, 85, 81, 88, 100, 105],
  [112, 105, 85, 80, 87, 96, 101],
  [115, 111, 95, 82, 89, 94, 97],
  [115, 110, 99, 94, 97, 100, 102],
];
const { PI, cos, sin, abs } = Math;
const tau = PI * 2;
const smooth = (x: number, a: number, b: number) => {
  const t = bound((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function root(a: number, t: number) {
  const u = (abs(a) * 6) / PI,
    v = (t * 9) / PI;
  const j = Math.min(Math.floor(u), 5),
    i = Math.min(Math.floor(v), 6);
  const arc = (r: number) => mix(profile[r]![j]!, profile[r]![j + 1]!, u - j);
  return mix(arc(i), arc(i + 1), v - i);
}
function line(a: number) {
  const b = abs(a);
  return (
    1.218 +
    0.028 * cos(7 * a) +
    0.282 * smooth(b, 0.37, 0.98) +
    0.337 * (1 - smooth(abs(b - 1.238), 0.033, 0.242)) +
    0.827 * smooth(b, 1.633, 2.413)
  );
}

const start = 16 + 12 * bones;
const scale = 32768 / 1800;
// Strips and curls use the same vertex records as the imported hair.
// They join the normal triangle and voxel passes. No new draw calls.
export function hair(model: Uint8Array, style: number) {
  const header = new DataView(model.buffer);
  const n = header.getUint32(8, true);
  const first = start + n * record;
  const vertices: number[] = [],
    triangles: number[] = [];
  function vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, tone: number) {
    const i = n + vertices.length / 9;
    const f = 127 / (Math.hypot(nx, ny, nz) || 1);
    vertices.push(x * scale, y * scale, z * scale, nx * f, ny * f, nz * f, 81 * tone, 45 * tone, 37 * tone);
    return i;
  }
  function strip(cols: number, rows: number, f: (a: number, h: number) => number, closed = true) {
    const prev = new Uint16Array(cols);
    for (let r = 0; r <= rows; r++) {
      const row = new Uint16Array(cols);
      if (r === 0 || (closed && r === rows)) row.fill(f(0, r / rows));
      else for (let i = 0; i < cols; i++) row[i] = f((i * tau) / cols - PI, r / rows);
      if (r)
        for (let i = 0; i < cols; i++) {
          const j = (i + 1) % cols;
          if (row[i] !== row[j]) triangles.push(prev[i]!, row[i]!, row[j]!);
          if (prev[i] !== prev[j]) triangles.push(prev[i]!, row[j]!, prev[j]!);
        }
      prev.set(row);
    }
  }
  function tuft(x: number, y: number, z: number, rx: number, ry: number, rz: number, tone: number, bun = false) {
    strip(bun ? 48 : 8, bun ? 20 : 5, (a, h) => {
      const t = h * PI;
      const nx = sin(a) * sin(t),
        ny = cos(t),
        nz = cos(a) * sin(t);
      const band = sin(13 * a + 5 * t) * sin(t);
      const r = 1 + (bun ? 0.072 * band : 0.047 * sin(5 * a + 7 * t) * sin(t));
      return vertex(
        x + nx * rx * r,
        y + ny * ry * r,
        z + nz * rz * r,
        nx / rx,
        ny / ry,
        nz / rz,
        tone * (0.88 + 0.12 * ny + (bun ? 0.156 : 0.068) * band),
      );
    });
  }
  const bob = style === 3;
  strip(
    bob ? 108 : 84,
    bob ? 28 : 19,
    (a, h) => {
      const b = abs(a),
        side = smooth(b, 0.534, 0.947);
      const curl = bob ? side * smooth(h, 0.49, 1) : 0;
      const wave = style === 5 ? 1 - smooth(b, 0.75, 1.55) : 0;
      const part = wave * (1 - smooth(abs(a - 0.44), 0.047, 0.39));
      const fringe = bob ? 0.145 * (1 - side) : wave * (0.236 - 0.231 * a) - 0.29 * part;
      const t = (line(a) + fringe) * h;
      const u = bob ? mix(t, 1.541, smooth(h, 0.445, 0.77) * side) : t;
      const lane = mix(a * 27 + 3 * sin(a + h * 1.9) + 1.52 * h, 16 * a - 29 * h + 8 * sin(h * 2.5 + a * 0.76), wave);
      const gloss = sin(lane) + 0.39 * sin(2 * lane + 1);
      const taper = 1 - smooth(h, 0.86, 1);
      let volume = 6;
      if (style === 1) volume = 4 + 6 * (1 - h);
      if (bob) volume = 10 + 6 * side;
      if (style === 5) volume = 4 + 16 * (1 - h) + wave * 9 - 10 * part;
      if (style === 8) volume = 12 + 2 * sin(lane);
      const rise = smooth(h, 0, 0.36);
      const peak = style === 5 ? 20 : bob ? 15 : style === 1 ? 10 : 6;
      const r = mix(
        104 + peak,
        root(a, u) - 1.8 + (volume + 2 + gloss * (bob ? 2.2 : 1.33 + 1.38 * wave)) * taper + curl * (14 + 1.69 * gloss),
        rise,
      );
      const nx = sin(a) * sin(u),
        ny = cos(u),
        nz = cos(a) * sin(u);
      const x = r * nx * (1 - 0.088 * curl);
      const y = 1668 + r * ny - (114 + 6 * sin(a * 7) + 4 * cos(a * 13)) * curl;
      const z = 48 + r * nz - 9 * curl;
      return vertex(
        x,
        y,
        z,
        nx + 0.064 * rise * cos(lane) * cos(a),
        ny - 0.25 * curl,
        nz - 0.064 * rise * cos(lane) * sin(a),
        0.888 +
          (0.115 + 0.036 * wave) * gloss -
          0.176 * part +
          0.058 * cos(13 * a - 3 * h) +
          0.107 * ny -
          0.19 * (1 - taper),
      );
    },
    false,
  );
  if (style === 2) {
    // A staggered spiral keeps neighbouring curls from lining up in rows.
    for (let i = 0; i < 107; i++) {
      const a = ((i * 2.399963) % tau) - PI;
      const f = Math.sqrt((i + 0.41) / 107),
        t = (line(a) - 0.105) * f;
      const len = root(a, t) + 4 + 2 * sin(i * 37);
      const r = (12.5 + 3.1 * cos(i * 47)) * (1 - 0.29 * smooth(f, 0.78, 1));
      tuft(
        len * sin(a) * sin(t),
        1668 + len * cos(t),
        48 + len * cos(a) * sin(t),
        r * 1.16,
        r,
        r * 1.16,
        0.98 + 0.183 * sin(i * 5.7),
      );
    }
  }
  if (style === 4) tuft(0, 1726, -59, 55, 53, 48, 1.08, true);

  if (style === 7)
    for (const side of [-1, 1]) {
      tuft(74 * side, 1745, -7, 47, 46, 45, 1.1, true);
    }
  if (style === 8) {
    // Alternating ridges turn along the axis of each lock. Shorter locks
    // frame the brow. The longest sit above the scarf as the head turns.
    for (let i = 0; i < 32; i++) {
      const a = (i * tau) / 32 - PI;
      const t = line(a) * (0.5 + 0.08 * sin(i * 2.65)),
        len = root(a, t);
      const radius = 9.31 + 1.53 * cos(11 * i);
      const y0 = 1668 + len * cos(t);
      const hem = 1686 - 102 * smooth(abs(a), 0.46, 1.52) + 13 * cos(4.3 * i) + 6 * sin(2.2 * i);
      const z = 48 + len * sin(t) * cos(a),
        x = len * sin(t) * sin(a);
      const tone = 0.87 + 0.17 * sin(i * 17);
      strip(8, 17, (b, h) => {
        const u = smooth(h, 0, 0.51);
        const lane = 2 * b + 21 * h;
        const r = radius * (0.988 + 0.108 * sin(lane)) * Math.min(1, 5 * Math.sin(PI * h));
        const dx = sin(b),
          dz = cos(b);
        const band = 1.06 + 0.059 * sin(i + 6 * h) + 0.035 * cos(i * 8);
        return vertex(
          mix(x, 94 * sin(a) * band, u) + dx * r + 5.5 * sin(i + 5 * h),
          mix(y0, hem, h),
          mix(z, 48 + 110 * cos(a) * band, u) + dz * r + 2 * cos(i + 6 * h),
          dx,
          0.34 - h * 0.62,
          dz,
          tone * (0.984 + 0.168 * sin(lane)),
        );
      });
    }
  }
  const count = vertices.length / 9;
  const out = new Uint8Array(model.length + record * count + triangles.length * 2);
  out.set(model.subarray(0, first));
  const view = new DataView(out.buffer);
  view.setUint32(8, n + count, true);
  view.setUint32(12, header.getUint32(12, true) + triangles.length, true);
  for (let i = 0; i < count; i++) {
    const o = first + record * i,
      k = i * 9;
    for (let j = 0; j < 3; j++) {
      const q = Math.round(vertices[k + j]!);
      if (q < -32768 || q > 32767) throw Error("Hair outside bind space");
      view.setInt16(o + j * 2, q, true);
      out[o + 12 + j] = Math.round(vertices[k + 3 + j]!);
      out[o + 8 + j] = Math.round(vertices[k + 6 + j]!);
    }
    out[o + 6] = 5;
    out[o + 15] = out[o + 19] = 5;
    out[o + 11] = out[o + 23] = 255;
  }
  out.set(model.subarray(first), first + count * record);
  new Uint16Array(out.buffer, model.length + count * record).set(triangles);
  return out;
}
