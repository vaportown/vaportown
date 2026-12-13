// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Four independent unit lights. Keep colour and the strength of each source
// out of the bake so the score can relight the hall without solving it again.
const nx = 9, ny = 9, nz = 25, size = [nx, ny, nz];
const step = [2 / (nx - 1), 1.4 / (ny - 1), 6 / (nz - 1)];
const stride = [1, 2 * nx - 1, (2 * nx - 1) * (2 * ny - 1)];

function hall() {
  // Put the patch edges on the probe lattice. Each material specifies
  // diffuse reflectance and, for emitters, channel and radiance.
  const patches = [];
  function face(n, sign, cols, rows, material) {
    const u = (n + 1) % 3, v = (n + 2) % 3;
    for (let i = 1; i < cols.length; i++) for (let j = 1; j < rows.length; j++) {
      const a = cols[i - 1], b = cols[i], c = rows[j - 1], d = rows[j];
      const centre = [];
      centre[n] = sign > 0 ? 0 : size[n] - 1;
      centre[u] = (a + b) / 2;
      centre[v] = (c + d) / 2;
      const [rho, channel, light = 1] = material(a, c);
      patches.push({n, sign, u, v, a, b, c, d, centre, rho, channel, light});
    }
  }
  const x = [0, 1, 3, 5, 7, 8], y = [0, 5, 7, 8];
  const z = [0, 4, 5, 9, 10, 14, 15, 19, 20, 24];
  const rib = depth => depth % 5 === 4;
  for (const side of [1, -1]) face(0, side, y, z, (h, depth) =>
    rib(depth) ? [.09] : h === 5 ? [.04, side === 1 ? 0 : 1] : [.52]);
  face(1, -1, z, x, (depth, col) =>
    rib(depth) ? [.09] : col === 1 || col === 5 ? [.04, col === 1 ? 0 : 1, .55] : [.43]);
  face(1, 1, [0, 2, 5, 9, 13, 16, 20, 24], [0, 1, 4, 7, 8], (depth, col) =>
    col > 0 && col < 7 && depth < 16 ? [.26, 3, depth === 0 ? 1 : .12] : [.32]);
  face(2, -1, [0, 2, 6, 8], [0, 2, 6, 8], (col, h) => col === 2 && h === 2 ? [0, 2] : [.48]);
  return patches;
}

// Integrate the projected solid angle of a rectangular source at the
// receiver's centre. The primitive includes both cosines of the form factor.
// The hall is convex. Every facing pair sees each other and light directed
// through the open front escapes.
function span(x, y0, y1, d) {
  const r = Math.sqrt(d * d + x * x);
  return Math.atan2((y1 - y0) * r, r * r + y0 * y1) / r;
}

function transfer(receiver, source) {
  const {n, u, v, a, b, c, d} = source, p = receiver.centre;
  const distance = Math.abs(source.centre[n] - p[n]) * step[n];
  if (!distance) return 0;
  const x0 = (a - p[u]) * step[u], x1 = (b - p[u]) * step[u];
  const y0 = (c - p[v]) * step[v], y1 = (d - p[v]) * step[v];
  const scale = 1 / (2 * Math.PI);
  if (receiver.n === u)
    return receiver.sign * distance * scale * (span(x0, y0, y1, distance) - span(x1, y0, y1, distance));
  if (receiver.n === v)
    return receiver.sign * distance * scale * (span(y0, x0, x1, distance) - span(y1, x0, x1, distance));
  return scale * (x1 * span(x1, y0, y1, distance) - x0 * span(x0, y0, y1, distance)
    + y1 * span(y1, x0, x1, distance) - y0 * span(y0, x0, x1, distance));
}

function radiosity(patches, bounces) {
  const count = patches.length, emission = new Float32Array(count * 4);
  patches.forEach(({channel, light}, i) => { if (channel !== undefined) emission[i * 4 + channel] = light; });
  if (!bounces) return emission;
  const factors = new Float32Array(count * count);
  for (let i = 0; i < count; i++) for (let j = 0; j < count; j++)
    factors[i * count + j] = patches[i].rho * transfer(patches[i], patches[j]);
  let outgoing = emission.slice(), next = new Float32Array(count * 4);
  for (let k = 0; k < bounces; k++) {
    next.set(emission);
    for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) {
      const weight = factors[i * count + j];
      for (let c = 0; c < 4; c++) next[i * 4 + c] += weight * outgoing[j * 4 + c];
    }
    [outgoing, next] = [next, outgoing];
  }
  return outgoing;
}

// A probe sees each patch under its solid angle. Tabulate the integral to
// a corner once for every signed offset, including points on the emitters.
function solidAngles() {
  const tables = size.map(() => new Float32Array(stride[2] * (2 * nz - 1)));
  let i = 0;
  for (let z = 1 - nz; z < nz; z++) for (let y = 1 - ny; y < ny; y++) for (let x = 1 - nx; x < nx; x++) {
    const a = x * step[0], b = y * step[1], c = z * step[2], r = Math.sqrt(a * a + b * b + c * c);
    tables[0][i] = Math.atan2(b * c, Math.abs(a) * r);
    tables[1][i] = Math.atan2(c * a, Math.abs(b) * r);
    tables[2][i] = Math.atan2(a * b, Math.abs(c) * r);
    i++;
  }
  return tables;
}

export function bakeHall(bounces = 4) {
  const patches = hall(), light = radiosity(patches, bounces), angles = solidAngles();
  // Solve the left half of the hall. The other half swaps the window lights.
  const half = (nx + 1) / 2;
  const offsets = new Int16Array(half * ny * nz), field = new Float32Array(offsets.length * 4);
  const zero = (angles[0].length - 1) / 2;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < half; x++)
    offsets[x + half * (y + ny * z)] = x + y * stride[1] + z * stride[2];
  for (let i = 0; i < patches.length; i++) {
    const {n, u, v, a, b, c, d, centre} = patches[i], table = angles[n];
    const origin = zero + centre[n] * stride[n] + a * stride[u] + c * stride[v];
    const du = (b - a) * stride[u], dv = (d - c) * stride[v];
    const l = light[4 * i], r = light[4 * i + 1], sun = light[4 * i + 2], keys = light[4 * i + 3];
    for (let p = 0; p < offsets.length; p++) {
      const j = origin - offsets[p];
      const omega = table[j] - table[j + du] - table[j + dv] + table[j + du + dv];
      const index = 4 * p;
      field[index] += l * omega;
      field[index + 1] += r * omega;
      field[index + 2] += sun * omega;
      field[index + 3] += keys * omega;
    }
  }
  // A uniformly lit hemisphere occupies 2π. Reserve headroom for spill.
  const data = new Uint8Array(nx * ny * nz * 4);
  for (let row = 0; row < ny * nz; row++) for (let x = 0; x < half; x++) {
    const i = 4 * (row * nx + x), j = 4 * (row * nx + nx - 1 - x);
    for (let k = 0; k < 4; k++) {
      const value = field[4 * (row * half + x) + k] / (2.5 * Math.PI);
      data[i + k] = data[j + (k < 2 ? 1 - k : k)] = Math.round(255 * Math.min(1, Math.max(0, value)));
    }
  }
  return {data, width: nx, height: ny * nz, nx, ny, nz};
}

// The sampler interpolates within each XY slice. Address texel centres
// and interpolate between adjacent slices by hand, including the far face.
export const probeGLSL = `
uniform sampler2D hallProbe;
vec4 irradiance(vec3 p) {
  vec3 q = clamp((p + vec3(1., .6, 0.)) / vec3(2., 1.4, 6.), 0., 1.) * vec3(${nx-1}., ${ny-1}., ${nz-1}.);
  float z = min(floor(q.z), ${nz-2}.);
  vec2 uv = (q.xy + vec2(.5, .5 + z * ${ny}.)) / vec2(${nx}., ${ny * nz}.);
  return mix(texture(hallProbe, uv), texture(hallProbe, uv + vec2(0., 1. / ${nz}.)), q.z - z);
}`;
