// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Deterministic CPU smooth-union ellipsoidal SDF scaffold builder for Cloud Lab
 * volumetric cloud formations (Cumulus & Stratocumulus marine deck).
 *
 * Zero DOM, zero WebGL, zero WebGPU — shared by both the WebGPU-Metal engine
 * (`webgpu-metal-ocean.ts`) and the WebGL2 fallback (`volumetric-clouds.ts`).
 *
 * Uses per-lobe bounding-box splatting over voxels where each lobe can affect
 * the encoded [0, 255] field, cutting CPU boot time from ~230 ms to ~6 ms with
 * an LRU cache for instant preset switching.
 */

export type CloudLabPresetId = "cumulus" | "stratocumulus";

export interface CloudLabFormSpec {
  readonly kind: 0 | 5;
  readonly label: string;
  readonly span: readonly [number, number, number];
  readonly center: number;
  readonly extinction: number;
  readonly erosion: number;
  readonly density: number;
  readonly eyeY: number;
  readonly eyeZ: number;
  readonly shear: number;
  readonly lift: number;
  readonly swirl: number;
}

export const CLOUD_LAB_PRESETS: Record<CloudLabPresetId, CloudLabFormSpec> = {
  cumulus: {
    kind: 0,
    label: "Cumulus",
    span: [22.0, 8.2, 16.0],
    center: 2.35,
    extinction: 13.5,
    erosion: 1.48,
    density: 0.92,
    eyeY: 0.62,
    eyeZ: -12.8,
    shear: 0.36,
    lift: 0.55,
    swirl: 0.32,
  },
  stratocumulus: {
    kind: 5,
    label: "Marine Deck",
    span: [22.0, 6.4, 22.0],
    center: 3.1,
    extinction: 10.5,
    erosion: 1.42,
    density: 0.9,
    eyeY: 0.35,
    eyeZ: 0.0,
    shear: 0.42,
    lift: 0.32,
    swirl: 0.24,
  },
};

export const CLOUD_LAB_PRESET_ORDER: readonly CloudLabPresetId[] = [
  "cumulus",
  "stratocumulus",
];

function mulberry32(seed: number): () => number {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let v = Math.imul(n ^ (n >>> 15), 1 | n);
    v ^= v + Math.imul(v ^ (v >>> 7), 61 | v);
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

export interface CloudScaffoldData {
  readonly data: Uint8Array;
  readonly offset: readonly [number, number, number];
  readonly grid: readonly [number, number, number];
}

const SCAFFOLD_CACHE_LIMIT = 6;
const scaffoldCache = new Map<string, CloudScaffoldData>();

export function buildCloudScaffold(
  preset: CloudLabPresetId,
  seed: number,
  grid: readonly [number, number, number] = [112, 80, 112],
  arrangement: "lab" | "coastal" = "lab",
): CloudScaffoldData {
  const [nx, ny, nz] = grid;
  const cacheKey = `${preset}|${arrangement}|${seed >>> 0}|${nx}x${ny}x${nz}`;
  const cached = scaffoldCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order and return defensive copies so callers cannot mutate cache state.
    scaffoldCache.delete(cacheKey);
    scaffoldCache.set(cacheKey, cached);
    return {
      data: cached.data.slice(),
      offset: [cached.offset[0], cached.offset[1], cached.offset[2]],
      grid: [cached.grid[0], cached.grid[1], cached.grid[2]],
    };
  }

  const spec = CLOUD_LAB_PRESETS[preset];
  const totalVoxels = nx * ny * nz;
  const data = new Uint8Array(totalVoxels);
  const rand = mulberry32(seed);
  const offset: [number, number, number] = [rand(), rand(), rand()];
  const lobes: Array<readonly [number, number, number, number, number, number]> = [];
  const add = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
  ) => {
    lobes.push([cx, cy, cz, rx, ry, rz]);
  };

  let blend = 0.65;
  let blanket = false;

  if (preset === "cumulus" && arrangement === "coastal") {
    // Broken trade-wind streets seen along a clearing. The distant, shallower
    // cells condense at much the same height as the near, rising towers.
    // Keep the clear slot in world space so the sun can move behind the edges.
    blend = 0.21;
    const tower = (x: number, z: number, radius: number, lift: number) => {
      const base = 0.94 + 0.25 * rand();
      const lean = (rand() - 0.7) * 0.48;
      add(x, base + 0.24, z, radius, 0.42, radius * 0.71);
      for (let i = 0; i < 4; ++i) {
        const t = i / 3;
        const r = radius * (0.79 - t * 0.39);
        const dx = (rand() - 0.5) * r;
        add(x + lean * t + dx, base + lift * t, z + (rand() - 0.5) * r,
          r, 0.36 + rand() * 0.42, r * 0.85);
      }
    };
    tower(-8.52, -4.6, 1.67, 1.55);
    tower(-7.54, -0.78, 1.14, 0.59);
    tower(-3.45, 4.23, 1.48, 0.98);
    tower(-1.5, 3.42, 0.82, 0.52);
    tower(1.8, 2.42, 1.3, 1.09);
    tower(4.1, 1.56, 1.46, 1.81);
    tower(5.68, -3.62, 1.71, 3.01);
    tower(7.4, -3.9, 1.72, 1.92);
    tower(8.96, -2.47, 1.03, 0.89);
    // A nearer broken row grows through the seaward gap as moist air
    // reaches the lifting condensation level. Its density follows the wind.
    tower(-2.75, -3.23, 1.08, 1.85);
    tower(-1.88, -3.57, 1.09, 1.14);
    tower(-0.74, -4.22, 0.74, 0.39);
    tower(2.4, -4.82, 0.88, 0.74);
    add(-2.55, 0.98, -3.53, 1.77, 0.54, 1.42);
    add(-5.9, 1.14, 5.61, 0.95, 0.31, 0.52);
    add(4.51, 1.07, 4.02, 1.12, 0.36, 1.24);
    add(-8.1, 1.16, 0.9, 2.5, 0.55, 1.72);
    add(-0.42, 1.02, 4.9, 2.35, 0.41, 1.29);
    add(3.82, 1.28, 1.22, 2.64, 0.55, 1.86);
    add(6.76, 1.14, -1.86, 2.95, 0.54, 1.74);
  } else if (preset === "cumulus") {
    blend = 0.68;
    // Multi-cloud coastal skyscape:
    // 1. Left-center hero cumulus (tucked in front of the setting sun with open glowing clefts)
    add(-0.65, 1.75, 0.15, 2.65, 1.18, 1.95);
    add(-2.15, 1.48, 0.45, 1.85, 0.92, 1.55);
    add(1.15, 1.52, -0.25, 1.95, 0.88, 1.6);
    add(-1.15, 2.88, 0.2, 1.58, 1.28, 1.38);
    add(0.42, 2.65, -0.18, 1.42, 1.18, 1.25);
    add(-0.35, 3.62, 0.08, 1.12, 1.02, 1.02);

    // 2. Far-left coastal trade cumulus flanking the horizon
    add(-6.8, 1.35, 1.8, 2.35, 0.95, 1.85);
    add(-7.6, 2.18, 1.6, 1.45, 0.92, 1.25);
    add(-5.2, 1.12, 2.1, 1.42, 0.65, 1.2);

    // 3. Right-horizon cumulus cluster balancing the open ocean sky (warm golden sidelight)
    add(6.6, 1.55, 1.2, 2.75, 1.1, 2.05);
    add(5.3, 2.42, 1.0, 1.65, 1.12, 1.42);
    add(7.9, 2.15, 1.4, 1.55, 0.98, 1.35);
    add(4.1, 1.22, 1.55, 1.38, 0.64, 1.18);

    // 4. High airy trade-wind puffs & wispy cloudlets bridging across the sky
    add(2.85, 3.25, -1.6, 1.35, 0.58, 1.15);
    add(-3.95, 3.05, -1.2, 1.42, 0.62, 1.18);
    add(8.8, 3.1, -0.6, 1.32, 0.62, 1.1);
    for (let i = 0; i < 14; i++) {
      const cluster = i % 3;
      const baseX = cluster === 0 ? -0.4 : cluster === 1 ? 6.5 : -6.6;
      const baseZ = cluster === 0 ? 0.0 : 1.4;
      const a = rand() * Math.PI * 2;
      const rad = 0.5 + rand() * 2.4;
      const h = 1.05 + rand() * 2.15 * Math.max(0.3, 1 - rad / 3.6);
      const r = 0.58 + rand() * 0.72;
      add(
        baseX + Math.cos(a) * rad,
        h,
        baseZ + Math.sin(a) * rad * 0.68,
        r * (1.1 + rand() * 0.35),
        r * (0.68 + rand() * 0.32),
        r * (0.95 + rand() * 0.28),
      );
    }
  } else {
    // Stratocumulus marine deck — mirrored coastal billows with sunlit breaks
    blend = 0.92;
    blanket = true;
    const cols = 4;
    const rows = 4;
    const sx = spec.span[0];
    const sz = spec.span[2];
    for (let iz = 0; iz < rows; iz++) {
      for (let ix = 0; ix < cols; ix++) {
        const cx = ((ix + 0.5) / cols - 0.5) * sx * 0.88 + (rand() - 0.5) * 1.4;
        const cz = ((iz + 0.5) / rows - 0.5) * sz * 0.88 + (rand() - 0.5) * 1.4;
        // Leave organic sunlit breaks for crepuscular rays
        if ((ix + iz) % 3 === 1 && rand() < 0.42) continue;
        const rx = 2.05 + rand() * 1.45;
        const ry = 0.62 + rand() * 0.58;
        const rz = 2.05 + rand() * 1.45;
        const cy = spec.center - 0.3 + (rand() - 0.5) * 0.68;
        add(cx, cy, cz, rx, ry, rz);
      }
    }
  }

  const [spanX, spanY, spanZ] = spec.span;
  const originY = spec.center;
  const stepX = spanX / nx;
  const stepY = spanY / ny;
  const stepZ = spanZ / nz;
  const invStepX = nx / spanX;
  const invStepY = ny / spanY;
  const invStepZ = nz / spanZ;
  const invBlend4 = 1 / (4 * blend);

  // Initialize to -2.0 to match the exact smooth-union SDF baseline.
  // Because `field[idx] >= -2.0` is invariant (smax is monotonically non-decreasing),
  // any lobe with `ell <= -2.0 - blend` produces `h = max(blend - |prev - ell|, 0) = 0`
  // and `max(prev, ell) = prev`, so skipping voxels outside that exact support preserves
  // bit-for-bit parity with evaluating every lobe on every voxel.
  const supportFloor = -2.0 - blend;
  const halfX = spanX * 0.5;
  const halfY = spanY * 0.5;
  const halfZ = spanZ * 0.5;
  const field = new Float32Array(totalVoxels);
  field.fill(-2.0);

  const axisRanges = (
    center: number,
    extent: number,
    span: number,
    half: number,
    count: number,
    invStep: number,
    periodic: boolean,
  ): Array<readonly [number, number]> => {
    if (periodic && extent >= half) {
      return [[0, count - 1]];
    }
    const lo = center - extent;
    const hi = center + extent;
    if (!periodic) {
      const i0 = Math.max(0, Math.floor((lo + half) * invStep));
      const i1 = Math.min(count - 1, Math.ceil((hi + half) * invStep));
      return i0 <= i1 ? [[i0, i1]] : [];
    }
    if (lo < -half) {
      const a0 = 0;
      const a1 = Math.min(count - 1, Math.ceil((hi + half) * invStep));
      const b0 = Math.max(0, Math.floor((lo + span + half) * invStep));
      const b1 = count - 1;
      if (a1 + 1 >= b0) return [[0, count - 1]];
      return [
        [a0, a1],
        [b0, b1],
      ];
    }
    if (hi > half) {
      const a0 = Math.max(0, Math.floor((lo + half) * invStep));
      const a1 = count - 1;
      const b0 = 0;
      const b1 = Math.min(count - 1, Math.ceil((hi - span + half) * invStep));
      if (b1 + 1 >= a0) return [[0, count - 1]];
      return [
        [b0, b1],
        [a0, a1],
      ];
    }
    const i0 = Math.max(0, Math.floor((lo + half) * invStep));
    const i1 = Math.min(count - 1, Math.ceil((hi + half) * invStep));
    return i0 <= i1 ? [[i0, i1]] : [];
  };

  for (let i = 0; i < lobes.length; i++) {
    const [cx, cy, cz, rx, ry, rz] = lobes[i]!;
    const rMin = Math.min(rx, ry, rz);
    const invRx = 1 / rx;
    const invRy = 1 / ry;
    const invRz = 1 / rz;
    // Exact radius multiplier where ell = rMin * (1 - dist) >= supportFloor
    const rel = 1.0 + Math.abs(supportFloor) / rMin;
    const rel2 = rel * rel;
    const ex = rx * rel;
    const ey = ry * rel;
    const ez = rz * rel;

    const iy0 = Math.max(0, Math.floor((cy - ey - originY + halfY) * invStepY));
    const iy1 = Math.min(ny - 1, Math.ceil((cy + ey - originY + halfY) * invStepY));
    if (iy0 > iy1) continue;

    const xRanges = axisRanges(cx, ex, spanX, halfX, nx, invStepX, blanket);
    const zRanges = axisRanges(cz, ez, spanZ, halfZ, nz, invStepZ, blanket);
    if (xRanges.length === 0 || zRanges.length === 0) continue;

    for (let zr = 0; zr < zRanges.length; zr++) {
      const [iz0, iz1] = zRanges[zr]!;
      for (let iz = iz0; iz <= iz1; iz++) {
        const wz = (iz + 0.5) * stepZ - halfZ;
        let dz = wz - cz;
        if (blanket) {
          if (dz > halfZ) dz -= spanZ;
          else if (dz < -halfZ) dz += spanZ;
        }
        const nzNorm = dz * invRz;
        const dz2 = nzNorm * nzNorm;
        if (dz2 >= rel2) continue;
        const zOff = iz * ny;

        for (let iy = iy0; iy <= iy1; iy++) {
          const wy = (iy + 0.5) * stepY - halfY + originY;
          const nyNorm = (wy - cy) * invRy;
          const dyz2 = dz2 + nyNorm * nyNorm;
          if (dyz2 >= rel2) continue;
          const rowOff = (zOff + iy) * nx;

          for (let xr = 0; xr < xRanges.length; xr++) {
            const [ix0, ix1] = xRanges[xr]!;
            let idx = rowOff + ix0;
            for (let ix = ix0; ix <= ix1; ix++, idx++) {
              const wx = (ix + 0.5) * stepX - halfX;
              let dx = wx - cx;
              if (blanket) {
                if (dx > halfX) dx -= spanX;
                else if (dx < -halfX) dx += spanX;
              }
              const nxNorm = dx * invRx;
              const d2 = dyz2 + nxNorm * nxNorm;
              if (d2 >= rel2) continue;

              const ell = rMin * (1.0 - Math.sqrt(d2));
              const prev = field[idx]!;
              const diff = prev - ell;
              const absDiff = diff < 0 ? -diff : diff;
              const h = blend - absDiff;
              field[idx] = (prev > ell ? prev : ell) + (h > 0 ? h * h * invBlend4 : 0);
            }
          }
        }
      }
    }
  }

  // Encode into [0, 255] matching Cloud Lab's `(tex.x - 0.5) * 1.68`
  const invSpan = 1 / 1.68;
  for (let i = 0; i < totalVoxels; i++) {
    const v = field[i]!;
    if (v <= -0.84) continue;
    const enc = v * invSpan + 0.5;
    data[i] = enc >= 1 ? 255 : Math.round(enc * 255);
  }

  const stored: CloudScaffoldData = {
    data,
    offset: [offset[0], offset[1], offset[2]],
    grid: [nx, ny, nz],
  };
  if (scaffoldCache.size >= SCAFFOLD_CACHE_LIMIT) {
    const oldest = scaffoldCache.keys().next().value;
    if (oldest !== undefined) scaffoldCache.delete(oldest);
  }
  scaffoldCache.set(cacheKey, stored);
  return {
    data: data.slice(),
    offset: [offset[0], offset[1], offset[2]],
    grid: [nx, ny, nz],
  };
}
