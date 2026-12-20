// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/** Scene pixels for each screen pixel along one edge, from sharpest to cheapest. */
export const steps = [1, 0.85, 0.72, 0.6, 0.5, 0.42, 0.34] as const;

/** Start near a number of scene pixels that this kind of device can draw. */
export function firstStep(pixels: number, small: boolean): number {
  const most = small ? 700_000 : 2_600_000;
  const i = steps.findIndex((s) => pixels * s * s <= most);
  return i < 0 ? steps.length - 1 : i;
}

/**
 * Choose how finely to draw the scene. The picture always fills the screen's own
 * pixels, so a step changes how fast detail settles and never how large a pixel looks.
 * Only late frames count as slow. `cost` is the graphics time when the browser reports
 * it, and it reads high on a chip that is saving power, so it can hold a step up back
 * but never cause a step down.
 */
export function sharpness(first: number) {
  let at = first, gap = 16, work = 0, frames = 0, calm = 0, wait = 180;
  let trial: { from: number; gap: number } | undefined, stuck = false;
  return (frameGap: number, cost: number): number => {
    gap += (frameGap - gap) * 0.06;
    work += (cost - work) * 0.08;
    if (++frames < 50) return at;
    if (trial) {
      // Undo a step that did not shorten the frames. Something else is slow.
      const { from, gap: was } = trial;
      trial = undefined;
      if (gap > was * 0.93) {
        stuck = true;
        frames = 0;
        return (at = from);
      }
    }
    const slow = gap > 19.5;
    if (slow && at < steps.length - 1 && !stuck) {
      trial = { from: at, gap };
      frames = calm = 0;
      // Each retreat makes the next climb wait longer, so the picture does not swing.
      wait = Math.min(wait * 2, 7200);
      return ++at;
    }
    if (!slow) stuck = false;
    const grown = at > 0 ? (steps[at - 1]! / steps[at]!) ** 2 : 1;
    calm = gap < 18 && work * grown < 15 ? calm + 1 : 0;
    if (at > 0 && calm > wait) {
      frames = calm = 0;
      return --at;
    }
    return at;
  };
}
