// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Offline import of just the clothed CC0 MPFB sample. No GLTF loader or
// texture atlases ship to players. See README.md for the pinned source.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { Matrix4, Vector3 } from "three";
import sharp from "sharp";

const src = await readFile(process.argv[2]);
if (
  createHash("sha256").update(src).digest("hex") !== "63c645a2a863b9972e9a9c2ed576a1de4c390b8475508e1473e69c87a3ee299c"
) {
  throw Error("Expected mpfb.glb from the pinned TalkingHead revision.");
}
const end = 20 + src.readUInt32LE(12);
const glb = JSON.parse(src.subarray(20, end));
const part = (i) => {
  const v = glb.bufferViews[i],
    start = end + 8 + (v.byteOffset ?? 0);
  return src.subarray(start, start + v.byteLength);
};
function read(i) {
  const a = glb.accessors[i];
  if (a.sparse) {
    const { indices, values, count } = a.sparse;
    if (a.type !== "VEC3" || a.bufferView != null || indices.componentType !== 5123)
      throw Error("Unexpected morph layout");
    const index = part(indices.bufferView),
      data = part(values.bufferView),
      out = new Float32Array(3 * a.count);
    for (let j = 0; j < count; j++)
      for (let k = 0; k < 3; k++) out[3 * index.readUInt16LE(2 * j) + k] = data.readFloatLE(12 * j + 4 * k);
    return out;
  }
  const v = part(a.bufferView);
  const Type = { 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array }[a.componentType];
  return new Type(
    v.buffer,
    v.byteOffset + (a.byteOffset ?? 0),
    a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type],
  );
}
const skin = glb.skins[0],
  inv = read(skin.inverseBindMatrices);
const rest = skin.joints.map((_, i) =>
  new Matrix4()
    .fromArray(inv, i * 16)
    .invert()
    .elements.slice(12, 15),
);
// Joint palette. Finger weights follow the hand. Secondary controls take
// the remaining slots, including a chain that carries the scarf.
const ids = [0, 11, 12, 15, 35, 36, 1, 3, 4, 6, 8, 9, 17, 18, 19, 49, 50, 51, 44, 45, 46, 47, 38, 41];
const joints = ids.map((i) => rest[i]);
const chain = 9;
for (let i = 0; i < chain; i++) joints.push([0.054 + i * 0.075, 1.492 - 0.023 * i, -0.081 - 0.012 * i]);
function bone(i) {
  if (i === 2 || i === 7 || i === 5 || i === 10) return i < 6 ? (i === 2 ? 6 : 8) : i === 7 ? 9 : 11;
  if (i === 13 || i === 14 || i === 16 || i === 48) return 3;
  if (i >= 20 && i <= 34) return 14;
  if (i >= 52) return 17;
  if (i >= 37 && i <= 43 && i !== 38 && i !== 41) return 5;
  const b = ids.indexOf(i);
  if (b < 0) throw Error("Unknown joint " + i);
  return b;
}
const zero = [0, 0, 0],
  up = [0, 1, 0],
  vtx = [],
  indices = [];
const mix = (a, b, w) => a.map((x, i) => x + (b[i] - x) * w);
const scale = (v, s) => v.map((x) => x * s);
const add = (a, b) => a.map((x, i) => x + b[i]);
const unit = (a) => scale(a, 1 / (Math.hypot(...a) || 1));
const clamp = (n, m = 1) => Math.max(0, Math.min(m, n));
const vec = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];
function vertex(p, n, c, mat, j0, j1 = j0, w = 1, blink = zero, smile = zero, mask = 255) {
  if (vtx.length >= 65535) throw Error("Vertex budget");
  if (!p.every(Number.isFinite) || !c.every(Number.isFinite)) throw Error("Invalid vertex");
  return vtx.push({ p, n: unit(n), c, mat, j0, j1, w, blink, smile, mask }) - 1;
}
const tri = (a, b, c) => indices.push(a, b, c);
const quad = (a, b, c, d) => {
  tri(a, b, c);
  tri(a, c, d);
};
const gauss = (n, center, width) => Math.exp(-(((n - center) / width) ** 2));
async function importPart(id) {
  const mesh = glb.meshes[id],
    p = mesh.primitives[0],
    t = p.attributes;
  const positions = read(t.POSITION),
    normals = read(t.NORMAL),
    uv = read(t.TEXCOORD_0);
  const joint = read(t.JOINTS_0),
    weight = read(t.WEIGHTS_0),
    faces = read(p.indices);
  const src = glb.materials[p.material].pbrMetallicRoughness.baseColorTexture.index;
  const image = part(glb.images[glb.textures[src].source].bufferView);
  const { data, info } = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const texel = (i) => {
    const u = Math.round(clamp(uv[2 * i]) * (info.width - 1)),
      v = Math.round(clamp(uv[2 * i + 1]) * (info.height - 1));
    const off = (v * info.width + u) * 4;
    return [...data.subarray(off, off + 4)];
  };
  const target = (name) => {
    const names = mesh.extras?.targetNames ?? [];
    const ids = [name + "Left", name + "Right"]
      .map((n) => names.indexOf(n))
      .filter((i) => i >= 0)
      .map((i) => read(p.targets[i].POSITION));
    return (j) => ids.reduce((a, b) => add(a, vec(b, j)), zero);
  };
  const blink = target("eyeBlink"),
    smile = target("mouthSmile");
  const map = new Map();
  function place(i) {
    if (map.has(i)) return map.get(i);
    let pos = vec(positions, i),
      n = vec(normals, i);
    const [x, y, z] = pos,
      ax = Math.abs(x);
    const a = new Map();
    for (let k = 4 * i; k < 4 * i + 4; k++) {
      const j = bone(joint[k]);
      a.set(j, (a.get(j) || 0) + weight[k]);
    }
    let [[b, w], [d, l] = [0, 0]] = [...a].sort((a, b) => b[1] - a[1]);
    if (!l) d = b;
    const [r, g, h, alpha] = texel(i);
    let color = [r, g, h],
      mat = id,
      mask = 255;
    if (id === 0) {
      const lip = ax < 0.031 && y > 1.569 && y < 1.599 && z > 0.141 ? gauss(y, 1.584, 0.007) * gauss(ax, 0, 0.025) : 0;
      const flush = gauss(ax, 0.046, 0.027) * gauss(y, 1.624, 0.016) * clamp((z - 0.095) * 36);
      color = mix(mix([r * 1.02, g * 0.968, h * 0.94], [230, 116, 98], 0.36 * flush), [173, 61, 57], 0.56 * lip);
      // Leather bracers and fingerless gloves.
      if (ax > 0.395 && y < 1.18) {
        const wrist = z + 0.56 * (1.09 - y);
        if (wrist > 0.115 && wrist < 0.28) {
          mat = 6;
          color = wrist < 0.128 || (wrist > 0.19 && wrist < 0.205) ? [209, 142, 62] : [61, 59, 72];
        }
      }
    } else if (id === 1) {
      const top = y > 0.991 && uv[2 * i + 1] < 0.91;
      const value = (r + g + h) / 3;
      // Canvas jacket and indigo trousers retain the original seams.
      mat = top ? 1 : 7;
      color = scale(top ? [47, 119, 127] : [54, 62, 84], 0.68 + value / 256);
      if (top) {
        pos = add(pos, scale(n, 0.005 + gauss(y, 1.1, 0.08) * 0.008));
        if ((y < 1.023 && ax < 0.2) || (ax > 0.213 && y < 1.305)) color = [33, 64, 84];
      } else {
        pos = add(pos, scale(n, 0.003 + 0.007 * gauss(y, 0.61, 0.22)));
      }
    } else if (id === 2) {
      color = [248, 231, 205];
    } else if (id === 5) {
      color = scale([87, 43, 39], 0.46 + (r + g + h) / 250);
      // Keep the opaque core of the swept hair even on the coarse grids.
      mask = alpha;
      if (y < 1.614 && z < -0.057) {
        pos = [x * 1.32, y, (z + 0.101) * 1.17 - 0.109];
      }
    }
    const index = vertex(pos, n, color, mat, b, d, w / (w + l), blink(i), smile(i), mask);
    map.set(i, index);
    return index;
  }
  for (let o = 0; o < faces.length; o += 3) {
    const a = faces[o],
      b = faces[o + 1],
      c = faces[o + 2];
    if (id === 0 && positions[3 * a + 1] < 0.1 && positions[3 * b + 1] < 0.1 && positions[3 * c + 1] < 0.1) continue;
    const vs = [place(a), place(b), place(c)];
    if (id === 5 && vs.every((j) => vtx[j].mask < 38)) continue;
    tri(...vs);
  }
}
for (const part of [0, 1, 2, 5]) await importPart(part);

// A shaped cross section swept through successive levels in rest space.
const tau = 2 * Math.PI;
function rings(levels, count, build, cap = false) {
  const start = vtx.length;
  for (let r = 0; r < levels; r++)
    for (let k = 0; k < count; k++) {
      const a = build(r, k / (count - 1));
      if (r && k) quad(a - count - 1, a - 1, a, a - count);
      if (cap && (r === 0 || r === levels - 1) && k > 1) tri(start + r * count, a - 1, a);
    }
}
function tube(points, color, radius, material, joint, sides = 7, flex) {
  const at = (i) => new Vector3(...points[i]);
  rings(
    points.length,
    sides + 1,
    (i, t) => {
      const d = at(Math.min(i + 1, points.length - 1))
        .sub(at(Math.max(i - 1, 0)))
        .normalize();
      const u = new Vector3(...(Math.abs(d.z) < 0.95 ? [0, 0, 1] : up)).cross(d).normalize();
      const n = new Vector3()
        .crossVectors(d, u)
        .multiplyScalar(Math.sin(tau * t))
        .addScaledVector(u, Math.cos(tau * t));
      const r = typeof radius === "function" ? radius(i) : radius;
      const point = at(i).addScaledVector(n, r).toArray();
      const index = vertex(point, n.toArray(), typeof color === "function" ? color(i, t) : color, material, joint);
      if (flex) flex(vtx[index], i, t);
      return index;
    },
    true,
  );
}
const path = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
const rust = [216, 65, 32],
  saffron = [252, 175, 63],
  ink = [33, 43, 61],
  brass = [218, 152, 71];
for (const side of [-1, 1]) {
  // Eyebrow ribbons and lash lines keep their silhouette after downsampling.
  const profile = (t, lid) => {
    const x = 0.015 + 0.038 * t,
      y = (lid ? 1.65 : 1.667) + 0.006 * Math.sin(t * 3.1) - (lid ? 0 : 0.004 * t);
    const v = vtx.filter(
      (q) => q.mat === 0 && Math.abs(q.p[0] - side * x) < 0.005 && Math.abs(q.p[1] - y) < 0.005 && q.p[2] > 0.11,
    );
    const z = Math.max(0.128, ...v.map((q) => q.p[2]));
    return [side * x, y, z + 0.001];
  };
  tube(
    path(16, (t) => profile(t, false)),
    [78, 43, 38],
    (i) => 0.00048 + 0.00194 * Math.sin(0.58 + i * 0.16),
    3,
    5,
  );
  const lid = path(21, (t) => [
    side * (0.0168 + 0.032 * t),
    1.6495 + 0.0059 * Math.sin(t * Math.PI) + 0.002 * t,
    0.1431 + 0.0059 * Math.sin(t * 2.97) - 0.003 * t,
  ]);
  tube(
    lid,
    [56, 29, 34],
    (i) => 0.00032 + 0.00066 * Math.sin(i * 0.113),
    3,
    5,
    6,
    (v, i) => {
      v.blink = [0, -0.0096 * Math.sin((i * Math.PI) / 20) - 0.001, 0.0009];
    },
  );
  // Copper locks drape over the temples. Tapered dark grooves survive
  // reduction to the portrait grid without a separate hair texture.
  for (let k = 0; k < 6; k++) {
    const lock = path(23, (t) => {
      const x = 0.064 + 0.013 * Math.sin(t * 2.25) + k * 0.0012;
      const p = 1.73 - t * (0.102 + 0.014 * Math.sin(k * 1.4)) - 0.006 * Math.sin(5 * t);
      return [x * side, p, 0.104 - 0.004 * k + 0.017 * Math.sin(4 * t) - 0.025 * t];
    });
    tube(
      lock,
      (i, u) => scale([83, 43, 38], 0.98 + 0.17 * Math.sin(k * 4.19) + 0.13 * Math.cos(7 * u)),
      (i) => 0.0001 + 0.0075 * (1 - i / 23) ** 1.4,
      5,
      5,
      6,
    );
  }
  // A brass hoop sits just below the earlobe.
  tube(
    path(24, (t) => [
      side * (0.076 + 0.0055 * Math.cos(t * tau)),
      1.607 + 0.008 * Math.sin(t * tau),
      0.053 + 0.003 * Math.cos(t * tau),
    ]),
    saffron,
    0.0015,
    8,
    5,
  );
  const x = side * 0.191,
    j = side > 0 ? 8 : 11;
  const shoe = [
    [0, 0.052, 0.136, 0.081, ink],
    [0.012, 0.054, 0.137, 0.081, ink],
    [0.017, 0.054, 0.136, 0.081, brass],
    [0.023, 0.051, 0.135, 0.081, [102, 51, 40]],
    [0.042, 0.049, 0.129, 0.079, [125, 62, 43]],
    [0.057, 0.047, 0.121, 0.074, [127, 63, 42]],
    [0.084, 0.044, 0.085, 0.035, [75, 48, 51]],
    [0.12, 0.046, 0.061, 0.016, [90, 52, 41]],
    [0.141, 0.049, 0.059, 0.019, [109, 57, 40]],
    [0.142, 0.052, 0.061, 0.019, brass],
    [0.16, 0.053, 0.062, 0.018, brass],
    [0.165, 0.047, 0.059, 0.018, ink],
  ];
  rings(
    shoe.length,
    21,
    (r, t) => {
      const [y, rx, rz, z, c] = shoe[r],
        a = tau * t;
      const u = Math.cos(a),
        v = Math.sin(a),
        power = (k) => Math.sign(k) * Math.abs(k) ** 0.77;
      return vertex(
        [x + rx * power(u) + side * 0.019 * v, y, z + rz * power(v)],
        [u, r === 0 ? -1 : r > 3 && r < 7 ? 0.67 : 0, v],
        c,
        6,
        j,
      );
    },
    true,
  );
  for (let i = 0; i < 5; i++) {
    const y = 0.065 + i * 0.012,
      z = 0.18 - 0.024 * Math.min(i, 3) - 0.011;
    tube(
      [
        [x - 0.029 + side * 0.008, y, z - 0.017],
        [x + side * 0.01, y + 0.005, z],
        [x + 0.029 + side * 0.008, y, z - 0.017],
      ],
      brass,
      0.0037,
      8,
      j,
    );
  }
}
// Swept fringe with an asymmetric part, and a clasp at the tie.
for (let k = 0; k < 14; k++) {
  const lane = path(27, (t) => {
    const a = 0.45 - (1.9 + 0.1 * Math.sin(k)) * t;
    const sweep = Math.sin(Math.PI * t);
    const u = k / 13;
    const y = 1.76 - 0.087 * t - 0.027 * sweep + u * (0.01 + 0.041 * sweep) + 0.006 * Math.sin(4 * t + k * 0.97);
    const x = (0.079 + 0.013 * sweep - 0.005 * u) * Math.sin(a) - 0.009 * sweep;
    const z = 0.052 + (0.1 - 0.033 * u) * Math.cos(a) + 0.014 * sweep - 0.049 * (1 - t) ** 9;
    return [x, y, z];
  });
  tube(
    lane,
    (i, t) => scale([94, 43, 35], 0.93 + 0.14 * Math.sin(k * 2.6) + 0.08 * Math.cos(13 * t) + 0.08 * Math.sin(i / 3)),
    (i) => 0.00055 + 0.0062 * Math.sin((i / 26) * Math.PI) ** 1.1,
    5,
    5,
  );
}
tube(
  path(23, (t) => [0.033 * Math.cos(t * tau), 1.647 + 0.023 * Math.sin(t * tau), -0.107 - 0.012 * Math.sin(t * tau)]),
  brass,
  0.004,
  8,
  18,
);
rings(5, 33, (r, t) => {
  const a = tau * t;
  return vertex(
    [0.18 * Math.sin(a), 0.947 + (0.058 * r) / 4, 0.024 + 0.13 * Math.cos(a)],
    [Math.sin(a), 0, Math.cos(a)],
    r === 0 || r === 4 ? [59, 39, 41] : [98, 58, 44],
    6,
    0,
  );
});
// Ribbed cowl, a rolled hem and a double stripe at the free end.
rings(13, 37, (r, t) => {
  const a = t * tau,
    h = r / 12,
    s = Math.sin(a),
    c = Math.cos(a);
  const width = 0.089 + 0.046 * (1 - h) + 0.005 * Math.cos(r * 1.55);
  return vertex(
    [
      c * width,
      1.438 + h * 0.099 - 0.038 * Math.max(0, s) * (1 - h) + 0.009 * Math.sin(a * 2 + h * 4),
      0.023 + s * (width + 0.019 - 0.015 * h),
    ],
    [c, 0.34 + Math.sin(r * 1.55) * 0.58, s],
    scale(r === 2 ? saffron : rust, 1 + 0.09 * Math.sin(1.5 * r)),
    4,
    4,
    3,
    h,
  );
});
rings(49, 11, (r, t) => {
  const u = t * 2 - 1,
    x = (r / 48) * (chain - 1),
    b = Math.min(chain - 2, Math.floor(x));
  const p = mix(joints[24 + b], joints[25 + b], x - b);
  const edge = r >= 41 && (r === 41 || r === 42 || r === 45 || r === 46);
  return vertex(
    add(p, [0, u * 0.053, 0.007 * Math.cos(u * 4 + r * 0.21)]),
    [0, 0.26 * Math.sin(u * 4 + r * 0.21), 1],
    edge || Math.abs(u) > 0.96 ? saffron : rust,
    4,
    24 + b,
    25 + b,
    1 - (x - b),
  );
});
// Encode positions in 1.8 m / 32768 units. A lattice center is exact at
// every power-of-two pitch, even in the smallest face patch.
const header = 16 + joints.length * 12,
  bytes = Buffer.alloc(header + vtx.length * 24 + indices.length * 2);
bytes.write("VW01");
for (const [i, n] of [joints.length, vtx.length, indices.length].entries()) bytes.writeUInt32LE(n, 4 + i * 4);
joints.flat().forEach((v, i) => bytes.writeFloatLE(v, 16 + i * 4));
for (const [i, v] of vtx.entries()) {
  const o = header + i * 24;
  v.p.forEach((x, j) => bytes.writeInt16LE(Math.round((x * 32768) / 1.8), o + 2 * j));
  bytes[o + 6] = v.mat;
  v.c.forEach((x, j) => (bytes[o + 8 + j] = Math.round(clamp(x, 255))));
  bytes[o + 11] = Math.round(255 * v.w);
  for (const [k, s] of [
    [v.n, 127],
    [v.blink, 8192],
    [v.smile, 8192],
  ].entries()) {
    s[0].forEach((x, j) => bytes.writeInt8(Math.max(-127, Math.min(127, Math.round(x * s[1]))), o + 12 + k * 4 + j));
  }
  bytes[o + 15] = v.j0;
  bytes[o + 19] = v.j1;
  bytes[o + 23] = v.mask;
}
indices.forEach((x, i) => bytes.writeUInt16LE(x, header + 24 * vtx.length + 2 * i));
// Columns of byte deltas compress repeated joint weights, nearby positions
// and ordered triangle strips. Restore the exact interleaved upload in the worker.
const columns = Buffer.from(bytes);
columns.write("VD01");
let cursor = header;
for (const [first, n, stride] of [
  [header, vtx.length, 24],
  [header + 24 * vtx.length, indices.length, 2],
]) {
  for (let j = 0; j < stride; j++) {
    let prev = 0;
    for (let i = first + j; i < first + stride * n; i += stride) {
      columns[cursor++] = bytes[i] - prev;
      prev = bytes[i];
    }
  }
}
const packed = gzipSync(columns, { level: 9 });
console.log({ vertices: vtx.length, triangles: indices.length / 3, raw: bytes.length, download: packed.length });
await writeFile(new URL("../../apps/web/src/world/mira.bin", import.meta.url), packed);
