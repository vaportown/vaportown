// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The sky, sun, and trough replace one another in the shared premultiplied
// buffer. The panel applies its opacity once, even where several wakes cross.
export const REFLECTIONS = {
  dark: { sky: [14, 56, 78], sun: [73, 50, 21] },
  // Similar brightness keeps the blue and gold legible over light themes.
  // The white cores of sunlit waves supply the change in brightness.
  light: { sky: [163, 240, 255], sun: [255, 225, 125] },
} as const;

export const WAKE_SAMPLES = 8;
export const WAKE_SHAPE = { x: 0.82, y: 1.17, width: 49 } as const;
const LIFETIME_MS = 1650;
const INTERVAL_MS = 55;
const STRIDE = 4;

/** Coalesce mouse events before sampling a short wake in document pixels. */
export class PointerWake {
  private readonly samples = new Float64Array(WAKE_SAMPLES * STRIDE);
  private pendingX: number | null = null;
  private pendingY = 0;
  private count = 0;
  // Each vec4 holds the original position, radius in CSS pixels, and strength.
  readonly crests = new Float32Array(WAKE_SAMPLES * STRIDE);

  get active() {
    return this.pendingX !== null || this.count > 0;
  }

  clear() {
    this.pendingX = null;
    this.pendingY = 0;
    this.count = 0;
    this.samples.fill(0);
    this.crests.fill(0);
  }

  move(x: number, y: number) {
    if (!Number.isFinite(Math.fround(x)) || !Number.isFinite(Math.fround(y))) return;
    this.pendingX = x;
    this.pendingY = y;
  }

  private sample(now: number) {
    if (this.pendingX === null) return;
    const elapsed = this.count ? now - this.samples[2]! : Infinity;
    if (elapsed < INTERVAL_MS) return;
    const x = this.pendingX;
    const y = this.pendingY;
    this.pendingX = null;
    const distance = Math.hypot(x - this.samples[0]!, y - this.samples[1]!);
    if (elapsed < LIFETIME_MS && distance < 5) return;
    this.samples.copyWithin(STRIDE, 0, this.samples.length - STRIDE);
    this.samples[0] = x;
    this.samples[1] = y;
    this.samples[2] = now;
    this.samples[3] = 0.55 + 0.45 * Math.min(1, distance / elapsed);
    this.count = Math.min(WAKE_SAMPLES, this.count + 1);
  }

  /** Age the wake on a real clock, independent of the island's time controls. */
  update(now: number): number {
    this.sample(now);
    for (let n = 0; n < this.count; n += 1) {
      const i = n * STRIDE;
      const age = Math.max(0, (now - this.samples[i + 2]!) / LIFETIME_MS);
      if (age >= 1) {
        this.samples.fill(0, i);
        this.crests.fill(0, i);
        this.count = n;
        break;
      }
      // As the trail fills, fade the oldest three before they leave the buffer.
      const tail = n - (WAKE_SAMPLES - 3);
      const fade = tail < 0
        ? 1
        : Math.max(0, 1 - (now - this.samples[tail * STRIDE + 2]!) / (3 * INTERVAL_MS));
      this.crests[i] = this.samples[i]!;
      this.crests[i + 1] = this.samples[i + 1]!;
      this.crests[i + 2] = 12 + 145 * age;
      this.crests[i + 3] = this.samples[i + 3]! * Math.min(1, age * 22) * (1 - age) ** 2 * fade;
    }
    return this.count;
  }

  /** Canvas 2D counterpart to wakeAt. Only check distances near a crest. */
  strengthAt(x: number, y: number): number {
    let strength = 0;
    for (let i = 0; i < this.count * STRIDE; i += STRIDE) {
      const dx = (x - this.crests[i]!) * WAKE_SHAPE.x;
      const dy = (y - this.crests[i + 1]!) * WAKE_SHAPE.y;
      const r = this.crests[i + 2]!;
      if (Math.abs(dx) > r + WAKE_SHAPE.width || Math.abs(dy) > r + WAKE_SHAPE.width) continue;
      const front = Math.abs(Math.sqrt(dx * dx + dy * dy) - r);
      strength = Math.max(strength, this.crests[i + 3]! * (1 - front / WAKE_SHAPE.width));
    }
    return strength;
  }
}
