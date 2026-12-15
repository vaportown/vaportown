// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { CodingModelRecord } from "../data/model-comparison";

export interface ChartPoint {
  model: CodingModelRecord;
  x: number;
  y: number;
}

export const TARGET_SIZE = 24;

// Near ties can be a single pixel apart. Join the closest hit targets until
// each has room for a tap. Keep the marks at the original data coordinates.
export function chartTargets(points: ChartPoint[]) {
  const targets = points.map(p => ({ x: p.x, y: p.y, points: [p] }));
  for (;;) {
    let closest = TARGET_SIZE;
    let first = -1, second = -1;
    for (const [i, a] of targets.entries()) {
      for (let j = i + 1; j < targets.length; j++) {
        const b = targets[j]!;
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        if (distance < closest) {
          closest = distance;
          first = i;
          second = j;
        }
      }
    }
    if (first < 0) return targets;
    const target = targets[first]!;
    target.points.push(...targets.splice(second, 1)[0]!.points);
    target.x = target.points.reduce((sum, p) => sum + p.x, 0) / target.points.length;
    target.y = target.points.reduce((sum, p) => sum + p.y, 0) / target.points.length;
  }
}
