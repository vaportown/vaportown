// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Restore the missing skin, then partition the surface into fitted
// materials and interchangeable sections. Bind coordinates are metres.
import assert from "node:assert/strict";
const turn = Math.PI * 2;
const clamp = (n) => Math.min(1, Math.max(0, n));
const smooth = (v, a, b) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mul = (v, s) => v.map((x) => x * s);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const lerp = (a, b, t) => a.map((x, i) => x + t * (b[i] - x));
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];
const loop = (n, f) => Array.from({ length: n }, (_, j) => f((turn * j) / n, j));
const at = (a, i) => a[((i % a.length) + a.length) % a.length];

// Rotate and, if needed, reverse a closed ring to minimize the total
// squared distance across the join. Keep the original boundary vertices.
function align(a, b) {
  let best = Infinity,
    out;
  for (const sign of [1, -1])
    for (let k = 0; k < b.length; k++) {
      const ring = b.map((_, i) => at(b, k + sign * i));
      let cost = 0;
      for (let j = 0; j < a.length; j++) {
        const d = sub(a[j].p, at(ring, Math.round((j * b.length) / a.length)).p);
        cost += dot(d, d);
      }
      if (cost < best) {
        out = ring;
        best = cost;
      }
    }
  return out;
}
export const top = [42, 109, 115];
const denim = [49, 60, 84],
  welt = [27, 59, 70],
  thread = [197, 140, 77],
  belt = [104, 57, 34];

// Use a decaying harmonic extension of the measured error at the five
// exposed loops. This moves the nearest rows of the reference into line
// with the sample without pulling the torso toward the suit's silhouette.
function surface(base, quads, reference) {
  const ids = [...new Set(quads.flat())],
    neighbors = new Map(ids.map((id) => [id, new Set()]));
  for (const q of quads)
    for (const [j, a] of q.entries()) {
      const b = at(q, j + 1);
      neighbors.get(a).add(b);
      neighbors.get(b).add(a);
    }
  const mean = (i, field) => {
    const adj = neighbors.get(i);
    const sum = [0, 0, 0];
    for (const k of adj) for (let j = 0; j < 3; j++) sum[j] += field.get(k)[j];
    return mul(sum, 1 / adj.size);
  };
  let delta = new Map(
    ids.map((i) => [i, base.exposed.has(i) ? sub(base.exposed.get(i).p, base.points[i]) : [0, 0, 0]]),
  );
  for (let pass = 0; pass < 24; pass++) {
    delta = new Map(ids.map((i) => [i, base.exposed.has(i) ? delta.get(i) : mul(mean(i, delta), 0.88)]));
  }
  let points = new Map(
    ids.map((i) => [i, base.exposed.get(i)?.p ?? base.points[i].map((x, k) => x + delta.get(i)[k])]),
  );
  // Keep this a smooth, featureless fitting mannequin at every resolution.
  for (let pass = 0; pass < 4; pass++) {
    points = new Map(
      ids.map((i) => {
        const p = points.get(i),
          [x, y, z] = p;
        const chest = reference ? 0 : smooth(y, 1.22, 1.25) * (1 - smooth(y, 1.29, 1.33)) * smooth(z, 0.134, 0.18);
        const pelvis = smooth(y, 0.74, 0.79) * (1 - smooth(y, 0.85, 0.9)) * (1 - smooth(Math.abs(x), 0.032, 0.06));
        return [i, lerp(p, mean(i, points), Math.max(chest, pelvis) * 0.62)];
      }),
    );
  }
  // Bridge the fine, uneven topology at the front with a smooth cap.
  for (const p of points.values()) {
    const [x, y, z] = p;
    const d = Math.hypot(Math.abs(x) - 0.096, y - 1.269);
    const w = smooth(z, 0.126, 0.174) * (1 - smooth(d, 0.037, 0.082));
    if (!reference) p[2] += (0.197 - 6.9 * d * d - z) * w;
  }
  // Fit Theo's chest between the common waist, armpits and neckline.
  // Bake normals after the transition, so the edges shade continuously.
  if (reference)
    for (const [i, other] of points) {
      const p = reference.get(i).p;
      const f = smooth(p[1], 1.068, 1.17) * (1 - smooth(p[1], 1.356, 1.452)) * smooth(p[2], 0.057, 0.119);
      points.set(i, lerp(p, other, f));
    }
  const normals = new Map(ids.map((i) => [i, [0, 0, 0]]));
  for (const q of quads) {
    const [a, b, c, d] = q.map((i) => points.get(i));
    const n = cross(sub(c, a), sub(d, b));
    for (const k of q) for (let j = 0; j < 3; j++) normals.get(k)[j] += n[j];
  }
  const field = new Map();
  for (const i of ids) {
    const exposed = base.exposed.get(i);
    const p = points.get(i);
    const [x, y] = p;
    const joint = exposed ? [exposed.j0, exposed.j1, exposed.w] : weights(p, base.influences[i]);
    // Raise the waist slightly at the centre. The resulting scalar field
    // is interpolated along each edge when cutting the band and ankle.
    const h = y + 0.009 * (x / 0.16) ** 2 * smooth(y, 0.89, 0.95) * (1 - smooth(y, 1.05, 1.12));
    field.set(i, { id: i, p, n: exposed?.n ?? unit(normals.get(i)), joint, h });
  }
  return field;
}

function weights([x, y, z], rig) {
  const side = x > 0 ? "Left" : "Right",
    leg = x > 0 ? 6 : 9;
  if (y < 0.23) return [leg + 1, leg + 2, smooth(y, 0.08, 0.2)];
  if (y < 0.61) return [leg, leg + 1, smooth(y, 0.425, 0.606)];
  if (y < 0.95) {
    // Spread the bend from the upper thigh to the pelvis. A sharp
    // change on the front of the hip folds the surface back on itself.
    const fore = smooth(z, -0.08, 0.11);
    const u = clamp((0.951 - y) / 0.341);
    const f = smooth(u + 0.64 * fore * u * (1 - u), 0, 1);
    const centre = smooth(Math.abs(x), 0.004, 0.091);
    return [0, leg, 1 - f * (centre + (1 - centre) * (1 - smooth(y, 0.675, 0.801)))];
  }
  if (y <= 1.025) return [0, 0, 1];
  if (y <= 1.12) return [0, 1, 1 - smooth(y, 1.025, 1.12)];
  if (y <= 1.24) return [1, 2, 1 - smooth(y, 1.12, 1.24)];
  const arm = rig.get(side + "Arm") ?? 0;
  if (arm > 0 && (y > 1.307 || Math.abs(x) > 0.169)) {
    const total = [...rig.values()].reduce((a, b) => a + b, 0);
    return [x > 0 ? 12 : 15, 3, arm / total];
  }
  if (y > 1.438) return [3, 4, 1 - smooth(y, 1.438, 1.506) * (1 - smooth(Math.abs(x), 0.056, 0.095))];
  return [2, 3, 1 - smooth(y, 1.24, 1.307)];
}

export function fit(vertices, indices, vertex, base) {
  const quads = base.missing(),
    field = surface(base, quads),
    alternate = surface({ ...base, points: base.male }, quads, field);
  const cuts = new Map(),
    assigned = new Map(),
    rim = new Set();
  function make(p, n, mat, c, joint, part) {
    const v = vertices[vertex(p, n, c, mat, ...joint)];
    v.part = part;
    return v;
  }
  function join(a, b, closed = true) {
    const u = a.length - Number(!closed),
      v = b.length - Number(!closed);
    let x = 0,
      y = 0;
    while (x < u || y < v) {
      const left = at(a, x),
        right = at(b, y);
      if ((x + 1) * v <= (y + 1) * u) indices.push(left.id, at(a, ++x).id, right.id);
      else indices.push(left.id, at(b, ++y).id, right.id);
    }
  }
  // Each cut has one shared position and pose on both sides of the seam.
  function split(poly, h) {
    const low = [],
      high = [];
    for (const [j, a] of poly.entries()) {
      const b = at(poly, j + 1);
      if (a.h <= h) low.push(a);
      if (a.h >= h) high.push(a);
      if ((a.h - h) * (b.h - h) >= 0) continue;
      const key = [Math.min(a.id, b.id), Math.max(a.id, b.id), h].join();
      if (!cuts.has(key)) {
        const t = (h - a.h) / (b.h - a.h);
        const p = lerp(a.p, b.p, t);
        cuts.set(key, { id: -cuts.size - 1, p, n: unit(lerp(a.n, b.n, t)), joint: weights(p, new Map()), h });
      }
      const edge = cuts.get(key);
      low.push(edge);
      high.push(edge);
    }
    return [low, high];
  }
  function paint(poly, mat, part) {
    if (poly.length < 3) return;
    const list = poly.map((v) => {
      if (v.h === 0.162) rim.add(v);
      const key = [v.id, mat, part].join();
      if (!assigned.has(key)) {
        const [x, y, z] = v.p;
        let color = mat === 1 ? top : denim,
          p = v.p,
          n = v.n;
        if (part === 3) {
          const lift = smooth(v.h, 0.966, 0.978) * (1 - smooth(v.h, 1.013, 1.025));
          const outward = unit([x * 0.68, 0, z - 0.03]);
          p = p.map((q, i) => q + 0.011 * lift * outward[i]);
          n = unit([outward[0], (v.h < 1 ? -1 : 1) * (1 - lift), outward[2]]);
          color = mul(belt, 0.54 + 0.51 * lift);
        }
        if (mat === 7) {
          const seam = smooth(Math.abs(n[0]), 0.94, 0.995) * smooth(Math.abs(x), 0.15, 0.19);
          color = mul(denim, 1 - 0.17 * seam - 0.08 * (1 - smooth(y, 0.16, 0.23)));
        }
        if (mat === 1 && v.h <= 1.025) color = welt;
        const point = make(p, n, mat, color, v.joint, part);
        if (mat === 1 && v.id >= 0) {
          const other = alternate.get(v.id);
          const delta = sub(other.p, p);
          if (Math.hypot(...delta) > 0.00002) point.frame = { delta, normal: other.n };
        }
        assigned.set(key, point.id);
      }
      return assigned.get(key);
    });
    for (let j = 2; j < list.length; j++) indices.push(list[0], list[j - 1], list[j]);
  }
  // Tee and denim follow the one connected surface. Exchange the flat
  // waistband for the raised band and the feet for boots without overlap.
  for (const q of quads) {
    const [foot, above] = split(
      q.map((i) => field.get(i)),
      0.162,
    );
    const [leg, upper] = split(above, 0.966);
    const [band, tee] = split(upper, 1.025);
    paint(foot, 7, 6);
    paint(leg, 7, 0);
    paint(tee, 1, 0);
    paint(band, 7, 5);
    const [bottom, rest] = split(band, 0.978);
    const [mid, top] = split(rest, 1.013);
    for (const strip of [bottom, mid, top]) paint(strip, 6, 3);
  }
  // Curved brass buckle. Both it and the band follow the pelvis.
  const buckle = (x, y, lip) => {
    const u = x / 152;
    return make(
      [x * 0.001, y * 0.001, 0.045 + 0.116 * Math.cos(u) + (y - 1000) * 0.00026 + lip * 0.001],
      [u, -0.26, 1],
      8,
      lip > 2 ? thread : mul(thread, 0.63),
      [0, 0, 1],
      3,
    );
  };
  const rect = (x, y, lip) => [
    buckle(-x, 1000 - y, lip),
    buckle(x, 1000 - y, lip),
    buckle(x, 1000 + y, lip),
    buckle(-x, 1000 + y, lip),
  ];
  const outer = rect(31, 21, 6),
    inner = rect(23, 14, 6);
  join(rect(31, 21, -3), outer);
  join(outer, inner);
  join(inner, rect(23, 14, -3));
  join([buckle(-27, 997, 6), buckle(5, 997, 6)], [buckle(-27, 1003, 6), buckle(5, 1003, 6)], false);
  return function boot(ring, side) {
    const angle = ({ p }) => Math.atan2(p[2] - 0.018, p[0] - side * 0.191);
    const row = [...rim]
      .filter((v) => v.p[0] * side > 0)
      .sort((a, b) => angle(a) - angle(b))
      .map((v) => make(v.p, v.n, 6, [33, 43, 61], v.joint, 4));
    join(row, align(row, ring));
  };
}

// Cut the painted sleeve along planes perpendicular to the arm. Duplicate
// only the hem vertices. Cloth and exposed skin keep the same bind weights.
export function sleeve(points, vertex, indices) {
  const coord = ([x, y]) => (Math.abs(x) - 0.181) * 0.669 - (y - 1.398) * 0.744;
  const d = points.map((v) => coord(v.p));
  if (Math.min(...d) >= 0.161 || points.every((v) => Math.abs(v.p[0]) < 0.18)) return false;
  function cut(poly, h, upper) {
    const result = [];
    for (const [i, a] of poly.entries()) {
      const b = at(poly, i + 1);
      const x = coord(a.p) - h,
        y = coord(b.p) - h;
      if (upper ? x >= 0 : x <= 0) result.push(a);
      if (x * y < 0) {
        const t = x / (x - y);
        // The cuff sits on the upper arm, well away from the elbow.
        const bone = a.p[0] > 0 ? 12 : 15;
        const amount = (v) => (v.j0 === bone ? v.w : v.j1 === bone ? 1 - v.w : 0);
        const w = amount(a) + (amount(b) - amount(a)) * t;
        result.push({ p: lerp(a.p, b.p, t), n: unit(lerp(a.n, b.n, t)), c: lerp(a.c, b.c, t), j0: bone, j1: 3, w });
      }
    }
    return result;
  }
  function face(poly, tint) {
    const row = poly.map((v) => {
      if (v.id !== undefined) {
        if (tint) {
          v.mat = 1;
          v.c = tint;
        }
        return v.id;
      }
      return vertex(v.p, v.n, tint ?? v.c, tint ? 1 : 0, v.j0, v.j1, v.w);
    });
    for (let i = 2; i < row.length; i++) indices.push(row[0], row[i - 1], row[i]);
  }
  face(cut(points, 0.147, false), top);
  face(cut(cut(points, 0.147, true), 0.161, false), welt);
  face(cut(points, 0.161, true));
  return true;
}

// Sample a band around the actual forearm contours. Its ring is raised a
// few millimetres along the normals and uses the same two skinning weights.
export function bracelet(vertices, indices, vertex, joints) {
  const a = joints[16],
    axis = unit(sub(joints[17], a));
  const x = unit(cross(axis, [0, 1, 0])),
    y = cross(axis, x);
  const candidates = [];
  const project = (p) => dot(sub(p, a), axis);
  for (let i = 0; i < indices.length; i += 3) {
    const f = indices.slice(i, i + 3).map((k) => vertices[k]);
    if (f.every((v) => v.p[0] < -0.34 && v.mat === 0)) candidates.push(f);
  }
  const atHeight = (h, lift, metal) => {
    const row = [];
    for (const f of candidates)
      for (const [j, p] of f.entries()) {
        const q = at(f, j + 1);
        const u = project(p.p) - h,
          v = project(q.p) - h;
        if (u < 0 && v >= 0) {
          const t = u / (u - v);
          const w = (p) => (p.j0 === 16 ? p.w : p.j1 === 16 ? 1 - p.w : 0);
          const pos = lerp(p.p, q.p, t);
          const arm = w(p) + t * (w(q) - w(p));
          const delta = sub(pos, a);
          row.push({ pos, arm, angle: Math.atan2(dot(delta, y), dot(delta, x)) });
        }
      }
    row.sort((a, b) => a.angle - b.angle);
    assert.ok(row.length >= 12);
    return loop(24, (angle) => {
      if (angle >= Math.PI) angle -= turn;
      let i = row.findIndex((p) => p.angle > angle);
      if (i < 0) i = row.length;
      const p = at(row, i - 1),
        q = at(row, i);
      const t = (angle - p.angle + (i === 0 ? turn : 0)) / (q.angle - p.angle + (q.angle < p.angle ? turn : 0));
      const n = x.map((s, j) => s * Math.cos(angle) + y[j] * Math.sin(angle));
      const pos = lerp(p.pos, q.pos, t).map((v, j) => v + lift * n[j]);
      const color = metal ? [207, 147, 69] : [97, 49, 33];
      return vertex(pos, n, color, metal ? 8 : 6, 16, 17, p.arm + t * (q.arm - p.arm));
    });
  };
  let last;
  for (const [h, lift, metal] of [
    [0.193, -0.002, 0],
    [0.193, 0.005, 0],
    [0.197, 0.006, 1],
    [0.201, 0.006, 0],
    [0.211, 0.006, 0],
    [0.215, 0.006, 1],
    [0.219, 0.005, 0],
    [0.219, -0.002, 0],
  ]) {
    const row = atHeight(h, lift, metal);
    if (last)
      for (let j = 0; j < row.length; j++)
        indices.push(last[j], at(last, j + 1), row[j], at(last, j + 1), at(row, j + 1), row[j]);
    last = row;
  }
}

// Sample both fields in bind space. Below the neck one signed vector
// per vertex shares storage with the eyelid delta. The scan only stores
// contact in this channel below the knee.
export function limbFields(vertices, joints) {
  for (const v of vertices) {
    const [px, py] = v.p;
    const ax = Math.abs(px);
    // A tapered radial field about the femur, driven by knee flexion as
    // in NPC. This is an authored contour for Mira, independent of the atlas.
    if (py > 0.545 && py < 0.884 && v.part === 0 && ax > 0.016) {
      const leg = px > 0 ? 6 : 9;
      const t = (py - 0.545) / 0.339;
      const a = joints[leg],
        b = joints[leg + 1];
      const p = lerp(a, b, (py - a[1]) / (b[1] - a[1]));
      const dir = unit([px - p[0], 0, v.p[2] - p[2]]);
      const envelope = (4 * t * (1 - t)) ** 2 * smooth(ax, 0.016, 0.074);
      // The front firms and the opposing contour eases slightly.
      const weight = envelope * (1.36 * smooth(dir[2], -0.74, 0.74) - 0.36);
      v.blink = mul(dir, (weight * 127) / 8192);
    }
    if (ax < 0.08 || py < 1.16 || py > 1.49 || v.part !== 0) continue;
    const i = px > 0 ? 12 : 15;
    if (ax < 0.276 && py > 1.246) {
      const amount = v.j0 === i ? v.w : v.j1 === i ? 1 - v.w : 0;
      const reach = smooth(ax, 0.106, 0.244) * smooth(py + 0.59 * Math.max(0, ax - 0.152), 1.267, 1.394);
      const smoothWeight = smooth(ax, 0.075, 0.101) * (1 - smooth(ax, 0.241, 0.276)) * smooth(py, 1.246, 1.313);
      if (amount > 0 || (reach > 0 && py > 1.321 && v.p[2] < 0.112)) {
        v.j0 = i;
        v.j1 = 3;
        v.w = amount + (reach - amount) * smoothWeight;
      }
    }
    if (ax < 0.21 || py > 1.45) continue;
    const axis = sub(joints[i + 1], joints[i]),
      p = sub(v.p, joints[i]);
    const t = dot(axis, p) / dot(axis, axis);
    if (t <= 0 || t >= 1) continue;
    const r = sub(p, mul(axis, t));
    const f = smooth(r[2], -0.018, 0.04) * (1 - smooth(Math.hypot(...r), 0.066, 0.089)) * Math.sin(Math.PI * t) ** 2;
    v.blink = mul(v.n, (f * 127) / 8192);
  }
  // Keep the small collar triangles from following the arm past the
  // neck. At the front of the elbow, blend along the bent arm axis.
  // Abrupt changes of influence in either patch can fold a moving face.
  for (const v of vertices) {
    const [px, y, z] = v.p,
      x = Math.abs(px);
    const arm = px > 0 ? 12 : 15;
    const first = v.j0 === arm;
    if (!first && v.j1 !== arm) continue;
    const other = first ? v.j1 : v.j0;
    let w = first ? v.w : 1 - v.w;
    if (other === 3 && x < 0.132 && y > 1.365) w *= 1 - smooth(y, 1.365, 1.423) * (1 - smooth(x, 0.075, 0.132));
    if (other === arm + 1 && x > 0.26 && x < 0.44) {
      const d = (x - 0.352) * 0.579 - (y - 1.208) * 0.62 + (z - 0.019) * 0.516;
      const f = (1 - smooth(Math.abs(d), 0.014, 0.062)) * smooth(z, 0.016, 0.051);
      w += f * (1 - smooth(d, -0.065, 0.065) - w);
    }
    v.w = first ? w : 1 - w;
  }
}
