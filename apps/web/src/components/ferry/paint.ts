// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const ink = "#14203d";
export const brass = "#efb857";
export const ivory = "#fff0d4";
export const red = "#eb4736";
export const tau = Math.PI * 2;
export const { cos, sin } = Math;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (n: number) => Math.min(1, Math.max(0, n));
export const ease = (a: number, b: number, t: number) => {
  const u = clamp((t - a) / (b - a));
  return u * u * (3 - 2 * u);
};

// The same roofs, stars and knots belong to the passenger on every visit.
export function sequence(seed: number) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  };
}

type Pigment = string | CanvasGradient;

// Coordinates are in the illustrator’s 480-point frame. Cache the pen work
// separately from its placement so a moving character needs no path parsing.
const plates = new Map<string, Path2D>();

export class Paint {
  constructor(readonly ctx: CanvasRenderingContext2D) {}

  path(d: string, fill: Pigment | null, stroke?: Pigment, weight = 1.5) {
    let shape = plates.get(d);
    if (!shape) { shape = new Path2D(d); plates.set(d, shape); }
    const c = this.ctx;
    if (fill) { c.fillStyle = fill; c.fill(shape); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = weight; c.stroke(shape); }
    return shape;
  }

  line(color: Pigment, width: number, ...points: number[]) {
    const c = this.ctx;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }

  rect(color: Pigment, x: number, y: number, w: number, h: number, r = 0) {
    const c = this.ctx;
    c.fillStyle = color;
    if (!r) { c.fillRect(x, y, w, h); return; }
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }

  oval(color: Pigment, x: number, y: number, rx: number, ry = rx, angle = 0) {
    const c = this.ctx;
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, tau);
    c.fillStyle = color;
    c.fill();
  }

  wash(y: number, bottom: number, ...colors: string[]) {
    const gradient = this.ctx.createLinearGradient(0, y, 0, bottom);
    colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
    return gradient;
  }

  glow(x: number, y: number, radius: number, color: string) {
    const glow = this.ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, color);
    glow.addColorStop(1, color.slice(0, 7) + "00");
    this.rect(glow, x - radius, y - radius, radius * 2, radius * 2);
  }

  at(x: number, y: number, scale = 1, angle = 0) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    if (angle) c.rotate(angle);
    if (scale !== 1) c.scale(scale, scale);
  }

  end() { this.ctx.restore(); }
}
