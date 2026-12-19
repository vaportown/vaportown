// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export type Times = { mesh: number; voxels: number };

// A trial compares the same pose at the two ends of Split. Alternate
// their order. Each callback includes the wait for its draw to finish.
export function trial(reverse: boolean, draw: (split: number) => void): Times {
  const measure = (split: number) => {
    const start = performance.now();
    draw(split);
    return performance.now() - start;
  };
  if (reverse) {
    const voxels = measure(0);
    return { voxels, mesh: measure(1) };
  }
  const mesh = measure(1);
  return { mesh, voxels: measure(0) };
}

export function timeLabel(ms: number) {
  return ms < 0.05 ? "<0.1 ms" : ms.toFixed(1) + " ms";
}
