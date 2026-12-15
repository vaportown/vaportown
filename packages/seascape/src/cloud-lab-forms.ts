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
): CloudScaffoldData {
  const [nx, ny, nz] = grid;
  const cacheKey = `${preset}|${seed >>> 0}|${nx}x${ny}x${nz}`;
  const cached = scaffoldCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    scaffoldCache.delete(cacheKey);
    scaffoldCache.set(cacheKey, cached);
    return cached;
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

  if (preset === "cumulus") {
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

  // Any voxel whose smooth-union SDF stays <= -0.84 encodes to 0.
  // A lobe can only affect an encoded byte (either raising from floor or
  // smooth-blending with a neighbor that reaches > -0.84) when ell > -0.84 - blend.
  const floorD = -0.84 - blend;
  const field = new Float32Array(totalVoxels);
  field.fill(floorD);

  const splatLobe = (
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
  ) => {
    const rMin = Math.min(rx, ry, rz);
    const invRx = 1 / rx;
    const invRy = 1 / ry;
    const invRz = 1 / rz;
    // Exact radius multiplier where ell = rMin * (1 - dist) >= floorD
    const rel = 1.0 + Math.abs(floorD) / rMin;
    const rel2 = rel * rel;
    const ex = rx * rel;
    const ey = ry * rel;
    const ez = rz * rel;

    const ix0 = Math.max(0, Math.floor((cx - ex + spanX * 0.5) * invStepX));
    const ix1 = Math.min(nx - 1, Math.ceil((cx + ex + spanX * 0.5) * invStepX));
    const iy0 = Math.max(0, Math.floor((cy - ey - originY + spanY * 0.5) * invStepY));
    const iy1 = Math.min(ny - 1, Math.ceil((cy + ey - originY + spanY * 0.5) * invStepY));
    const iz0 = Math.max(0, Math.floor((cz - ez + spanZ * 0.5) * invStepZ));
    const iz1 = Math.min(nz - 1, Math.ceil((cz + ez + spanZ * 0.5) * invStepZ));

    if (ix0 > ix1 || iy0 > iy1 || iz0 > iz1) return;

    for (let iz = iz0; iz <= iz1; iz++) {
      const wz = (iz + 0.5) * stepZ - spanZ * 0.5;
      const nz2 = (wz - cz) * invRz;
      const dz2 = nz2 * nz2;
      if (dz2 >= rel2) continue;
      const zOff = iz * ny;

      for (let iy = iy0; iy <= iy1; iy++) {
        const wy = (iy + 0.5) * stepY - spanY * 0.5 + originY;
        const ny2 = (wy - cy) * invRy;
        const dyz2 = dz2 + ny2 * ny2;
        if (dyz2 >= rel2) continue;
        let idx = (zOff + iy) * nx + ix0;

        for (let ix = ix0; ix <= ix1; ix++, idx++) {
          const wx = (ix + 0.5) * stepX - spanX * 0.5;
          const nx2 = (wx - cx) * invRx;
          const d2 = dyz2 + nx2 * nx2;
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
  };

  for (let i = 0; i < lobes.length; i++) {
    const [cx, cy, cz, rx, ry, rz] = lobes[i]!;
    if (!blanket) {
      splatLobe(cx, cy, cz, rx, ry, rz);
      continue;
    }
    // For periodic stratocumulus blanket, splat wrapped images only when lobe reaches boundary
    const rMin = Math.min(rx, ry, rz);
    const rel = 1.0 + Math.abs(floorD) / rMin;
    const ex = rx * rel;
    const ez = rz * rel;
    const halfX = spanX * 0.5;
    const halfZ = spanZ * 0.5;
    const oxList = cx - ex < -halfX ? [0, spanX] : cx + ex > halfX ? [0, -spanX] : [0];
    const ozList = cz - ez < -halfZ ? [0, spanZ] : cz + ez > halfZ ? [0, -spanZ] : [0];
    for (let a = 0; a < oxList.length; a++) {
      for (let b = 0; b < ozList.length; b++) {
        splatLobe(cx + oxList[a]!, cy, cz + ozList[b]!, rx, ry, rz);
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

  const result: CloudScaffoldData = { data, offset, grid };
  if (scaffoldCache.size >= SCAFFOLD_CACHE_LIMIT) {
    const oldest = scaffoldCache.keys().next().value;
    if (oldest !== undefined) scaffoldCache.delete(oldest);
  }
  scaffoldCache.set(cacheKey, result);
  return result;
}
