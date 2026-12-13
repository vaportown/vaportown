// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Deterministic CPU smooth-union ellipsoidal SDF scaffold builder for Cloud Lab
 * volumetric cloud formations (Cumulus & Stratocumulus marine deck).
 *
 * Zero DOM, zero WebGL, zero WebGPU — shared by both the WebGPU-Metal engine
 * (`webgpu-metal-ocean.ts`) and the WebGL2 fallback (`volumetric-clouds.ts`).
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

export function buildCloudScaffold(
  preset: CloudLabPresetId,
  seed: number,
  grid: readonly [number, number, number] = [112, 80, 112],
): CloudScaffoldData {
  const spec = CLOUD_LAB_PRESETS[preset];
  const [nx, ny, nz] = grid;
  const data = new Uint8Array(nx * ny * nz);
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
  const lobeCount = lobes.length;
  const lobeCx = new Float32Array(lobeCount);
  const lobeCy = new Float32Array(lobeCount);
  const lobeCz = new Float32Array(lobeCount);
  const lobeInvRx = new Float32Array(lobeCount);
  const lobeInvRy = new Float32Array(lobeCount);
  const lobeInvRz = new Float32Array(lobeCount);
  const lobeRmin = new Float32Array(lobeCount);

  for (let i = 0; i < lobeCount; i++) {
    const [cx, cy, cz, rx, ry, rz] = lobes[i]!;
    lobeCx[i] = cx;
    lobeCy[i] = cy;
    lobeCz[i] = cz;
    lobeInvRx[i] = 1 / rx;
    lobeInvRy[i] = 1 / ry;
    lobeInvRz[i] = 1 / rz;
    lobeRmin[i] = Math.min(rx, ry, rz);
  }

  const invBlend4 = 1 / (4 * blend);
  let idx = 0;

  for (let iz = 0; iz < nz; iz++) {
    const wz = ((iz + 0.5) / nz - 0.5) * spanZ;
    for (let iy = 0; iy < ny; iy++) {
      const wy = ((iy + 0.5) / ny - 0.5) * spanY + originY;
      for (let ix = 0; ix < nx; ix++) {
        const wx = ((ix + 0.5) / nx - 0.5) * spanX;
        let d = -2.0;
        for (let l = 0; l < lobeCount; l++) {
          let dx = wx - lobeCx[l]!;
          let dz = wz - lobeCz[l]!;
          if (blanket) {
            if (dx > spanX * 0.5) dx -= spanX;
            else if (dx < -spanX * 0.5) dx += spanX;
            if (dz > spanZ * 0.5) dz -= spanZ;
            else if (dz < -spanZ * 0.5) dz += spanZ;
          }
          const dy = wy - lobeCy[l]!;
          const nx2 = dx * lobeInvRx[l]!;
          const ny2 = dy * lobeInvRy[l]!;
          const nz2 = dz * lobeInvRz[l]!;
          const ell = lobeRmin[l]! * (1.0 - Math.sqrt(nx2 * nx2 + ny2 * ny2 + nz2 * nz2));
          // Polynomial smooth maximum (exact Cloud Lab forms.mjs smooth union)
          const h = Math.max(blend - Math.abs(d - ell), 0.0);
          d = Math.max(d, ell) + h * h * invBlend4;
        }
        // Encode into [0, 255] matching Cloud Lab's `(tex.x - 0.5) * 1.68`
        const enc = Math.max(0, Math.min(1, d / 1.68 + 0.5));
        data[idx++] = Math.round(enc * 255);
      }
    }
  }

  return { data, offset, grid };
}
