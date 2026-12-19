// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT
// Asset credit is embedded in the model. This tool accepts the one published
// HSR0081 asset only, never paths from the viewer or proprietary scans.
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import sharp from "sharp";
import meshopt from "meshoptimizer";
import { Quaternion, Vector3, Triangle } from "three";
import { point, normal, bind, shift as translation } from "../../apps/web/src/world/load.ts";
import { tissue } from "../../apps/web/src/npc/contact.ts";
import { stance } from "../../apps/web/src/npc/stance.ts";

const { MeshoptSimplifier, MeshoptEncoder } = meshopt;
const bodyBudget = 22_000;
const totalBudget = 42_000;

// Decode the two known primitives of the hash-pinned LOD1. The small
// untextured patch has linear colors, the rest uses a single sRGB atlas.
const bytes = await readFile("apps/web/public/npc/HSR0081-Body-074.glb");
assert.equal(
  createHash("sha256").update(bytes).digest("hex"),
  "e3b1352f632fe1de328f30f0de57049e62278811aca804c925752c608a0f1260",
);
const n = bytes.readUInt32LE(12);
const document = JSON.parse(bytes.toString("utf8", 20, 20 + n)),
  bin = bytes.subarray(28 + n);
const views = document.bufferViews.map((v) => bin.subarray(v.byteOffset, v.byteOffset + v.byteLength));
const { data: pixels, info } = await sharp(views[0]).removeAlpha().raw().toBuffer({ resolveWithObject: true });
assert.deepEqual([info.width, info.height, info.channels], [4096, 4096, 3]);
const shift = new Vector3(...translation);
const anchor = new Vector3(...bind);
const radius = tissue(...bind, "squat", 0).radius;
const midpoint = (a, b) => a.map((x, i) => (x + b[i]) * 0.5);
const norm = (p) => {
  const n = Math.hypot(...p) || 1;
  return p.map((x) => x / n);
};
const clamp = (n, max) => Math.min(max, Math.max(0, n));
const quantize = (p) => [
  Math.round(((p[0] + shift.x) * 32768) / 1.8),
  Math.round(((p[1] + shift.y) * 32768) / 1.8),
  Math.round(((p[2] + shift.z) * 32768) / 1.8),
];
function sample([u, v]) {
  const x = clamp(u * 4096 - 0.5, 4094.999),
    y = clamp(v * 4096 - 0.5, 4094.999);
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j;
  return [0, 1, 2].map((k) => {
    const q = k + 3 * (j * 4096 + i);
    return (
      (1 - g) * ((1 - f) * pixels[q] + f * pixels[q + 3]) + g * ((1 - f) * pixels[q + 12288] + f * pixels[q + 12291])
    );
  });
}
const floatView = (v) => new Float32Array(v.buffer, v.byteOffset, v.byteLength / 4);
const main = floatView(views[2]),
  patch = floatView(views[3]),
  ids = new Uint32Array(views[1].buffer, views[1].byteOffset, views[1].byteLength / 4);
const points = [],
  seen = new Map();
function add(pos, normal, color) {
  const p = quantize(pos),
    hash = p.join(",");
  const old = seen.get(hash);
  if (old !== undefined) {
    const v = points[old];
    for (let k = 0; k < 3; k++) {
      v.color[k] += (color[k] - v.color[k]) / (v.count + 1);
      v.normal[k] += normal[k];
    }
    v.count++;
    return old;
  }
  const id = points.length;
  seen.set(hash, id);
  points.push({ p, pos, color, normal, count: 1 });
  return id;
}
const triple = (a, i) => [a[i], a[i + 1], a[i + 2]];
const source = [];
for (let j = 0; j < main.length; j += 8) {
  const uv = [main[j + 6], main[j + 7]];
  source.push({ id: add(triple(main, j), triple(main, j + 3), sample(uv)), uv });
}
const facial = (c) => points[c.id].pos[1] > 1.515 && points[c.id].pos[2] > -0.012;
const faces = [],
  ordinary = [];
for (let j = 0; j < ids.length; j += 3) {
  const corners = triple(ids, j).map((i) => source[i]);
  if (corners.every(facial)) faces.push(corners);
  else ordinary.push(...corners.map((c) => c.id));
}
for (let j = 0; j < patch.length; j += 9) {
  const color = triple(patch, j + 6).map((c) => 255 * (c < 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
  ordinary.push(add(triple(patch, j), triple(patch, j + 3), color));
}
// Texture seams duplicate positions with different normals. Average
// adjacent face normals before refining a patch, including across UV cuts.
const surface = [...ordinary, ...faces.flatMap((tri) => tri.map((c) => c.id))];
const normalSum = points.map(() => new Vector3());
const adjacency = points.map(() => new Set());
for (let i = 0; i < surface.length; i += 3) {
  const tri = triple(surface, i);
  const [a, b, c] = tri.map((q) => new Vector3(...points[q].pos));
  const face = b.sub(a).cross(c.sub(a)).normalize();
  for (const j of tri) {
    normalSum[j].add(face);
    for (const k of tri) if (j !== k) adjacency[j].add(k);
  }
}
for (const v of normalSum) v.normalize();
for (const [j, p] of points.entries()) {
  const weighted = normalSum[j].clone().multiplyScalar(2);
  for (const k of adjacency[j]) {
    const w = Math.max(0, normalSum[k].dot(normalSum[j]));
    weighted.addScaledVector(normalSum[k], w * w);
  }
  p.normal = weighted.normalize().toArray();
}
const xyz = Float32Array.from(points.flatMap((v) => v.pos));
await MeshoptSimplifier.ready;
const [body, err] = MeshoptSimplifier.simplify(Uint32Array.from(ordinary), xyz, 3, 3 * bodyBudget, 0.005, [
  "LockBorder",
]);
console.log({ original: points.length, faces: faces.length, body: body.length / 3, err });
// Budget extra vertices for texture changes inside facial triangles.
// Paired edges use the same midpoint to keep the triangles watertight.
// Preserve all borders between the detailed part and the simplified body.
const key = (a, b) => Math.min(a, b) * 1e6 + Math.max(a, b);
let triangles = faces;
for (let pass = 0; pass < 5; pass++) {
  const edges = new Map();
  for (const tri of triangles)
    for (let k = 0; k < 3; k++) {
      const u = tri[k],
        v = tri[(k + 1) % 3],
        index = key(u.id, v.id);
      if (edges.has(index)) {
        edges.get(index).count++;
        continue;
      }
      const a = points[u.id],
        b = points[v.id];
      const pos = midpoint(a.pos, b.pos),
        uv = midpoint(u.uv, v.uv),
        color = sample(uv);
      const [x, y, z] = pos;
      const distance = Math.hypot(...a.pos.map((q, i) => q - b.pos[i]));
      const residual = Math.max(...color.map((q, i) => Math.abs(q - 0.5 * (a.color[i] + b.color[i]))));
      const contrast = Math.max(...a.color.map((q, i) => Math.abs(q - b.color[i])));
      const center = Math.abs(x + 0.02) < 0.061 && y < 1.68 && y > 1.54 && z > 0.012;
      const eye = center && y > 1.596 && y < 1.648;
      const strength = eye ? 1.75 : center ? 1 : 0.48;
      const score = 1000 * distance * strength * (0.29 + Math.min(1.8, (residual + 0.16 * contrast) / 15));
      edges.set(index, { pos, color, normal: norm(midpoint(a.normal, b.normal)), count: 1, score });
    }
  const candidates = [...edges.values()]
    .filter((e) => e.count === 2 && e.score > 1.3)
    .sort((a, b) => b.score - a.score);
  const cut = Math.min(candidates.length, Math.floor((totalBudget - body.length / 3 - triangles.length) / 2));
  if (cut < 1) break;
  for (let i = 0; i < cut; i++) {
    const e = candidates[i];
    e.id = add(e.pos, e.normal, e.color);
  }
  const result = [];
  for (const tri of triangles) {
    const mid = tri.map((u, k) => {
      const v = tri[(k + 1) % 3],
        id = edges.get(key(u.id, v.id)).id;
      return id === undefined ? null : { id, uv: midpoint(u.uv, v.uv) };
    });
    const count = mid.filter(Boolean).length;
    if (!count) {
      result.push(tri);
      continue;
    }
    const k = count === 2 ? (mid.indexOf(null) + 1) % 3 : mid.findIndex(Boolean);
    const next = (k + 1) % 3,
      last = (k + 2) % 3;
    const a = tri[k],
      b = tri[next],
      c = tri[last],
      d = mid[k],
      e = mid[next],
      f = mid[last];
    if (count === 1) result.push([a, d, c], [d, b, c]);
    else if (count === 2) result.push([a, d, c], [d, e, c], [d, b, e]);
    else result.push([a, d, f], [d, b, e], [f, e, c], [d, e, f]);
  }
  triangles = result;
  console.log({ pass, cut, triangles: triangles.length });
}
// For each simplified vertex, estimate color from the nearby original
// surface. Use the original UVs when sampling, even across chart cuts.
function fitColors() {
  const sizes = points.map((p) => new Vector3(...p.pos));
  const fitted = points.map(() => ({ neighbors: new Map(), rgb: [0, 0, 0], weight: 0 }));
  const bins = new Map();
  const bucket = (x) => Math.floor(x / 0.02);
  const key3 = (x, y, z) => x * 65536 + y * 256 + z;
  for (let j = 0; j < body.length; j += 3) {
    const nodes = triple(body, j);
    const tri = new Triangle(...nodes.map((q) => sizes[q]));
    const entry = { nodes, tri, normal: tri.getNormal(new Vector3()) };
    const i = nodes.map((k) => points[k].pos);
    const lo = [0, 1, 2].map((k) => bucket(Math.min(...i.map((p) => p[k])) - 0.006));
    const hi = [0, 1, 2].map((k) => bucket(Math.max(...i.map((p) => p[k])) + 0.006));
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const h = key3(x, y, z);
          if (!bins.has(h)) bins.set(h, []);
          bins.get(h).push(entry);
        }
  }
  const P = new Vector3(),
    N = new Vector3(),
    closest = new Vector3(),
    query = new Vector3(),
    bary = new Vector3();
  const samples = [
    [1 / 3, 1 / 3, 1 / 3],
    [0.8, 0.1, 0.1],
    [0.1, 0.8, 0.1],
    [0.1, 0.1, 0.8],
    [0.475, 0.475, 0.05],
    [0.475, 0.05, 0.475],
    [0.05, 0.475, 0.475],
  ];
  for (let j = 0; j < ids.length; j += 3) {
    const abc = triple(ids, j).map((q) => source[q]);
    if (abc.every(facial)) continue;
    const [a, b, c] = abc.map((q) => sizes[q.id]);
    const tri = new Triangle(a, b, c);
    tri.getNormal(N);
    const area = tri.getArea();
    for (const [u, v, w] of samples) {
      P.copy(a).multiplyScalar(u).addScaledVector(b, v).addScaledVector(c, w);
      const group = bins.get(key3(bucket(P.x), bucket(P.y), bucket(P.z)));
      let best = null,
        min = 0.006 ** 2;
      for (const elem of group || []) {
        if (N.dot(elem.normal) < 0.25) continue;
        elem.tri.closestPointToPoint(P, query);
        const d = P.distanceToSquared(query);
        if (d < min) {
          min = d;
          best = elem;
          closest.copy(query);
        }
      }
      if (!best || !best.tri.getBarycoord(closest, bary)) continue;
      const color = sample([0, 1].map((k) => u * abc[0].uv[k] + v * abc[1].uv[k] + w * abc[2].uv[k]));
      const coords = bary.toArray();
      for (let l = 0; l < 3; l++) {
        const f = fitted[best.nodes[l]],
          weight = coords[l] * area;
        for (let k = 0; k < 3; k++) {
          const id = best.nodes[k];
          f.neighbors.set(id, (f.neighbors.get(id) || 0) + weight * coords[k]);
          f.rgb[k] += weight * color[k];
        }
        f.weight += weight;
      }
    }
  }
  // Gauss-Seidel sweeps on the area-weighted least squares system.
  // Retain a weak prior from the original texture for sparsely hit vertices.
  const smoothWeight = 0.07;
  for (let pass = 0; pass < 5; pass++) {
    for (const [id, { weight, rgb, neighbors }] of fitted.entries()) {
      if (weight <= 0 || !neighbors.get(id)) continue;
      const v = points[id];
      v.before ??= v.color.slice();
      const sum = rgb.slice();
      for (const [i, w] of neighbors) if (id !== i) for (let k = 0; k < 3; k++) sum[k] -= w * points[i].color[k];
      v.color = sum.map((x, k) =>
        clamp((x + smoothWeight * weight * v.before[k]) / (neighbors.get(id) + smoothWeight * weight), 255),
      );
    }
  }
}
fitColors();

const all = [...body, ...triangles.flatMap((t) => t.map((v) => v.id))];
await MeshoptEncoder.ready;
const indices = Uint32Array.from(all);
const [remap, count] = MeshoptEncoder.reorderMesh(indices, true, true);
// A cyclic permutation preserves the winding. End each triangle with
// its newest vertex so repeated edge patterns survive column compression.
for (let j = 0; j < indices.length; j += 3) {
  const a = indices[j],
    b = indices[j + 1],
    c = indices[j + 2];
  if (a > b && a > c) indices.set([b, c, a], j);
  else if (b > c) indices.set([c, a, b], j);
}
const mesh = new Array(count);
for (const [i, q] of remap.entries()) if (q < count) mesh[q] = points[i];
const smooth = (y, a, b) => {
  const t = clamp((y - a) / (b - a), 1);
  return t * t * (3 - 2 * t);
};
// Keep the two strongest influences, including the narrow overlap
// between the upper leg and torso blends.
function joints([x, y, z]) {
  const side = x - 0.34 * z < -0.04 ? 0 : 1;
  const hip = smooth(y, 0.76, 0.962),
    knee = smooth(y, 0.43, 0.59),
    ankle = smooth(y, 0.125, 0.218);
  if (y >= 0.7) {
    const t = smooth(y, 0.91, 1.13);
    const [a, b] = [
      [0, t],
      [1, (1 - t) * hip],
      [2 + side, (1 - t) * (1 - hip)],
    ].sort((u, v) => v[1] - u[1]);
    return [a[0], b[0], a[1] / (a[1] + b[1])];
  }
  if (y > 0.218) return [2 + side, 4 + side, knee];
  return [4 + side, 6, ankle];
}
const header = 16 + 33 * 12,
  length = header + 24 * mesh.length + indices.length * 2;
assert.ok(mesh.length < 65536 && indices.length <= 300000 && length < 1_000_000);
let anchored = false;
const model = Buffer.alloc(length);
model.write("VD01");
for (const [i, n] of [33, mesh.length, indices.length].entries()) model.writeUInt32LE(n, 4 + 4 * i);
for (const [i, v] of mesh.entries()) {
  const j = header + 24 * i;
  const [a, b, w] = joints(v.pos);
  v.p.forEach((x, k) => model.writeInt16LE(x, j + 2 * k));
  model[j + 6] = 6;
  v.color.forEach((c, k) => (model[j + 8 + k] = Math.round(clamp(c, 255))));
  // Differences from green keep skin and neutral clothing compressible.
  model[j + 8] -= model[j + 9];
  model[j + 10] -= model[j + 9];
  model[j + 11] = Math.round(w * 255);
  norm(v.normal).forEach((x, k) => model.writeInt8(Math.round(127 * x), j + 12 + k));
  // The two morph channels normally carry blink and smile. For this
  // scan bake the NPC surface and inner response profiles at one site.
  const d = anchor.distanceToSquared(new Vector3(...v.pos)) / radius ** 2;
  if (d < 1) {
    const falloff = (1 - d) ** 3;
    norm(v.normal).forEach((x, k) => {
      model.writeInt8(Math.round(-127 * x * falloff), j + 16 + k);
      model.writeInt8(Math.round(-127 * x * (Math.sqrt(falloff) - falloff)), j + 20 + k);
    });
  }
  if (v.p.every((x, k) => x === point[k])) {
    assert.deepEqual([b, w], [4, 0]);
    assert.deepEqual(
      normal,
      [0, 1, 2].map((k) => -model.readInt8(j + 16 + k)),
    );
    anchored = true;
  }
  model[j + 15] = a;
  model[j + 19] = b;
  model[j + 23] = 255;
}
assert.ok(anchored);
indices.forEach((idx, i) => model.writeUInt16LE(idx, header + 24 * mesh.length + 2 * i));
const columns = Buffer.from(model);
let cursor = header;
for (const [first, n, stride] of [
  [header, mesh.length, 24],
  [header + mesh.length * 24, indices.length, 2],
]) {
  for (let j = 0; j < stride; j++) {
    let prev = 0;
    for (let i = first + j; i < first + n * stride; i += stride) {
      columns[cursor++] = model[i] - prev;
      prev = model[i];
    }
  }
}

// Put the face in the same fine lattice as the first model. Subtract the
// packing translation from each individual rigid transform at playback.
const base = stance(0).targets;
const pelvis = base[0].hip.clone().lerp(base[1].hip, 0.5);
const restFace = new Vector3(0, 1.63, -0.045);
function link(a, b, c, d) {
  const q = new Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), d.clone().sub(c).normalize());
  return [q, c.clone().sub(a.clone().applyQuaternion(q))];
}
function dual([q, t]) {
  const v = t.clone().sub(shift.clone().applyQuaternion(q));
  const d = new Quaternion(v.x * 0.5, v.y * 0.5, v.z * 0.5, 0).multiply(q);
  return [...q.toArray(), ...d.toArray()];
}
// Near full extension one knee bends rapidly. Cubic key spacing
// bounds the interpolation error with 33 samples (see world.test.ts).
const table = [];
for (let i = 0; i <= 32; i++) {
  const { pitch, shift: delta, targets } = stance((i / 32) ** 3);
  const root = pelvis.clone().add(delta);
  const offset = root.clone().sub(pelvis.clone().applyQuaternion(pitch));
  const transforms = [
    [pitch, offset],
    [new Quaternion(), delta],
    ...targets.map((t, k) => link(base[k].hip, base[k].knee, t.hip, t.knee)),
    ...targets.map((t, k) => link(base[k].ankle, base[k].knee, t.ankle, t.knee)),
    [new Quaternion(), new Vector3()],
  ];
  const face = restFace.clone().applyQuaternion(pitch).add(offset);
  const markers = [root, face, ...targets.flatMap((t) => [t.hip, t.knee, t.ankle])];
  table.push(...transforms.flatMap(dual), ...markers.flatMap((p) => p.toArray()));
}
assert.equal(table.length, 33 * 80);
const meta = Buffer.alloc(512);
const credit =
  "VS01 Digital Reality Lab · HSRD-100 (2025) · HSR0081-Body-074 · https://huggingface.co/datasets/digitalrealitylab/HSRD-100 · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · LOD1 reoriented, resized and color-filled for /npc, resampled and rigged for /world. Standing scan, synthetic motion.";
assert.ok(Buffer.byteLength(credit) < 512);
meta.write(credit);
const out = Buffer.concat([meta, Buffer.from(Float32Array.from(table).buffer), columns]);
assert.ok(out.length <= 1_000_000);
const zip = gzipSync(out, { level: 9 });
console.log({ vertices: mesh.length, triangles: indices.length / 3, length, raw: out.length, bytes: zip.length });
await writeFile("apps/web/src/world/athlete.bin", zip);
