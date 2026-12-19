// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Keep the orbit, lids, brows and eyeballs registered while shaping the
// face. A single rest-space edit applies to both blink endpoints too.
const bell = (d, r) => Math.exp(-((d / r) ** 2));
function sculpt([x, y, z]) {
  const cheek = bell(y - 1.621, 0.025);
  const nose = bell(x, 0.012) * bell(y - 1.62, 0.019);
  const chin = bell(y - 1.553, 0.019);
  const front = Math.max(0, Math.min(1, (z - 0.063) / 0.052));
  const orbit = front * bell(Math.abs(x) - 0.0324, 0.029) * bell(y - 1.6515, 0.019);
  const lip = front * bell(y - 1.584, 0.012) * bell(x, 0.031);
  return [
    x * (1 + front * (0.025 * cheek - 0.062 * bell(y - 1.575, 0.027))) - orbit * 0.108 * (x - 0.0324 * Math.sign(x)),
    y +
      front * (0.002 * chin + 0.00067 * bell(y - 1.626, 0.026) * Math.sin(x * 49)) -
      0.119 * orbit * (y - 1.6515) +
      0.0024 * lip * (x / 0.021) ** 2,
    z + front * (0.0027 * nose + 0.002 * chin + 0.0013 * cheek) + 0.0012 * lip,
  ];
}
function refine(q) {
  const [x, y, z] = q.p;
  if (y <= 1.5 || z < 0.062 || q.mat > 3) return;
  const p = sculpt(q.p);
  const tip = (a, s = 1) => sculpt(q.p.map((x, i) => x + a[i] * s)).map((x, i) => x - p[i]);
  // Transform normals by the cofactor of the local deformation gradient.
  const [a, b, c] = [
    [0.0001, 0, 0],
    [0, 0.0001, 0],
    [0, 0, 0.0001],
  ].map((v) => tip(v));
  const n = q.n.map((_, j) => {
    const u = (j + 1) % 3,
      v = (j + 2) % 3;
    return (
      q.n[0] * (b[u] * c[v] - b[v] * c[u]) + q.n[1] * (c[u] * a[v] - c[v] * a[u]) + q.n[2] * (a[u] * b[v] - a[v] * b[u])
    );
  });
  const length = Math.hypot(...n);
  if (length > 0) q.n = n.map((x) => x / length);
  q.blink = tip(q.blink);
  q.smile = tip(q.smile);
  q.p = p;
}

// Bake short-range occlusion into the pigment at import. Each Fibonacci
// direction gets a temporary orthographic depth buffer. Weight by the
// incident cosine so glancing surfaces don't darken an entire cheek.
// Never include movable accessories in this shadow.
export function portrait(vertices, indices) {
  for (const v of vertices) refine(v);
  const edge = 512,
    views = 80,
    pitch = edge / 0.47;
  const map = new Int32Array(vertices.length).fill(-1);
  const points = vertices.filter((v) => v.p[1] > 1.47 && v.part <= 1 && v.mask >= 52);
  const batch = [];
  for (const [i, v] of points.entries()) map[v.id] = i;
  for (let i = 0; i < indices.length; i += 3) {
    const a = map[indices[i]],
      b = map[indices[i + 1]],
      c = map[indices[i + 2]];
    if (a >= 0 && b >= 0 && c >= 0) batch.push(a, b, c);
  }
  const array = () => new Float64Array(points.length);
  const x = array(),
    y = array(),
    z = array(),
    coverage = array(),
    weight = array();
  const depth = new Float32Array(edge * edge);
  for (let j = 0; j < views; j++) {
    const h = 1 - (2 * (j + 0.5)) / views,
      t = j * Math.PI * (3 - Math.sqrt(5));
    const r = Math.sqrt(1 - h * h),
      u = Math.cos(t),
      v = Math.sin(t);
    for (let i = 0; i < points.length; i++) {
      const p = points[i].p,
        a = p[0],
        b = p[1] - 1.64,
        c = p[2] - 0.025;
      x[i] = edge * 0.5 + pitch * (v * a - u * c);
      y[i] = edge * 0.5 + pitch * (r * b - h * (u * a + v * c));
      z[i] = h * b + r * (u * a + v * c);
    }
    depth.fill(-1);
    for (let k = 0; k < batch.length; k += 3) {
      const a = batch[k],
        b = batch[k + 1],
        c = batch[k + 2];
      const dx = x[b] - x[a],
        dy = y[b] - y[a],
        ex = x[c] - x[a],
        ey = y[c] - y[a];
      const area = dx * ey - dy * ex;
      if (Math.abs(area) < 0.001) continue;
      const minX = Math.max(0, Math.ceil(Math.min(x[a], x[b], x[c])));
      const maxX = Math.min(edge - 1, Math.max(x[a], x[b], x[c]));
      const minY = Math.max(0, Math.ceil(Math.min(y[a], y[b], y[c])));
      const maxY = Math.min(edge - 1, Math.max(y[a], y[b], y[c]));
      for (let py = minY; py <= maxY; py++)
        for (let px = minX; px <= maxX; px++) {
          const s = ((px - x[a]) * ey - (py - y[a]) * ex) / area;
          const t = ((py - y[a]) * dx - (px - x[a]) * dy) / area;
          if (s < 0 || t < 0 || s + t > 1) continue;
          const i = py * edge + px;
          depth[i] = Math.max(depth[i], z[a] + s * (z[b] - z[a]) + t * (z[c] - z[a]));
        }
    }
    for (let i = 0; i < points.length; i++) {
      const [a, b, c] = points[i].n,
        w = r * (u * a + v * c) + h * b;
      if (w <= 0) continue;
      const gap = depth[Math.round(y[i]) * edge + Math.round(x[i])] - z[i];
      weight[i] += w;
      if (gap * w > 0.00085 && gap < 0.066) coverage[i] += w * Math.min(1, (0.066 - gap) / 0.04);
    }
  }
  for (const [i, q] of points.entries()) {
    const occlusion = coverage[i] / (weight[i] || 1);
    // More light survives in the red channel. Eye whites, hair grooves
    // and the skin do not all attenuate the same way.
    const loss = q.mat === 0 ? [0.5, 0.64, 0.69] : q.mat === 2 ? [0.4, 0.43, 0.45] : [0.42, 0.46, 0.5];
    q.c = q.c.map((c, k) => c * (1 - loss[k] * occlusion));
  }
}
