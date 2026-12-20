// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const coarsest = 7;

/**
 * Choose how many screen pixels one scene pixel covers. Larger pixels cost less.
 * A display capped at 30 frames a second is not slow. A step that does not shorten
 * the frames is undone, and sharpness returns when a device has time to spare.
 */
export function sharpness() {
  let mean = 16, frames = 0, good = 0, wait = 600, stuck = false;
  let finest: number | undefined, trial: { px: number; mean: number } | undefined;
  return (gap: number, px: number): number => {
    finest ??= px;
    mean = mean * 0.95 + gap * 0.05;
    if (++frames < 90) return px;
    if (trial) {
      const { px: before, mean: was } = trial;
      trial = undefined;
      if (mean > was * 0.9) {
        stuck = true;
        frames = 0;
        return before;
      }
    }
    if (mean > 40 && px < coarsest && !stuck) {
      trial = { px, mean };
      frames = good = 0;
      return px + 1;
    }
    good = mean < 20 ? good + 1 : 0;
    if (good) stuck = false;
    if (good > wait && px > finest) {
      wait *= 2;
      frames = good = 0;
      return px - 1;
    }
    return px;
  };
}
