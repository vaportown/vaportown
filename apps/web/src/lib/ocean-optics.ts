// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Same approximation as roughSeaFresnel in packages/seascape/src/water-foundation.ts.
// Elevation above the local surface is the complement of the angle to its normal.
export function waterReflectance(elevation: number, sigma: number): number {
  const ndv = Math.max(Math.sin(elevation * Math.PI / 180), 0.001);
  return 0.02 + 0.98 * (1 - ndv) ** (5 * Math.exp(-2.69 * sigma)) / (1 + 22.7 * sigma ** 1.5);
}
