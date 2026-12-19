// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Vec } from "./model";

// The pair fits in 47 bits. Keep the color key separate at runtime so
// changing pigment can skip a grid build. Zero preserves the original Mira.
export const scales = [
  "shoulders",
  "chest",
  "waist",
  "hips",
  "thighs",
  "arms",
  "jaw",
  "nose",
  "mouth",
  "brows",
] as const;
export type Scale = (typeof scales)[number];
export type Shape = Record<Scale, number> & { body: number; style: number; face: number };
export type Colors = { tone: number; hair: number; eyes: number; beard: number };
export const faces = ["Classic", "Round", "Angular", "Tapered"];
export const styles = ["Ponytail", "Crop", "Curls", "Bob", "Bun", "Sweep", "Shaved", "Twins", "Twists"];
export const beards = ["None", "Stubble", "Beard", "Mustache"];
type Swatch = [string, string, Vec];
// Preserve baked skin variation and the highlights along each lock.
export const tones: Swatch[] = [
  ["Peach", "#e7aa88", [1, 1, 1]],
  ["Porcelain", "#f8cbb0", [1.09, 1.16, 1.21]],
  ["Sand", "#d99567", [0.96, 0.89, 0.76]],
  ["Olive", "#c58b69", [0.845, 0.822, 0.72]],
  ["Honey", "#b5774f", [0.795, 0.67, 0.55]],
  ["Umber", "#91563b", [0.626, 0.488, 0.443]],
  ["Mahogany", "#693e32", [0.465, 0.35, 0.35]],
  ["Espresso", "#4e302b", [0.355, 0.284, 0.31]],
];
export const colors: Swatch[] = [
  ["Chestnut", "#753c29", [1, 1, 1]],
  ["Midnight", "#292435", [0.37, 0.54, 0.78]],
  ["Espresso", "#46302a", [0.57, 0.63, 0.66]],
  ["Copper", "#bd542a", [1.79, 1.16, 0.79]],
  ["Honey", "#da9c49", [2.49, 3.01, 1.82]],
  ["Silver", "#c6c1c7", [2.22, 3.59, 4.19]],
  ["Plum", "#8c437d", [1.31, 0.985, 2.49]],
  ["Lagoon", "#278682", [0.53, 2.53, 2.77]],
];
export const eyes: Swatch[] = [
  ["Hazel", "#996a3e", [0.425, 0.288, 0.169]],
  ["Brown", "#574038", [0.26, 0.141, 0.088]],
  ["Blue", "#73a3c0", [0.205, 0.442, 0.631]],
  ["Green", "#689777", [0.219, 0.494, 0.326]],
  ["Gray", "#86929d", [0.397, 0.484, 0.524]],
];

export const limitFor = (field: Scale) => (field === "mouth" || field === "brows" ? 2 : 4);
export const shapeLimit = scales.reduce((n, k) => n * (2 * limitFor(k) + 1), 2 * styles.length * faces.length);
export const colorLimit = tones.length * colors.length * eyes.length * beards.length;
function digit(n: number, total: number) {
  if (!Number.isInteger(n) || n < 0 || n >= total) throw Error("Invalid character option");
  return n;
}
export function shapeKey(v: Shape) {
  let n = digit(v.body, 2);
  n = n * styles.length + digit(v.style, styles.length);
  n = n * faces.length + digit(v.face, faces.length);
  for (const field of scales) {
    const m = limitFor(field),
      r = 2 * m + 1;
    n = n * r + ((digit(v[field] + m, r) + m + 1) % r);
  }
  return n;
}
export function shapeOf(key: number): Shape {
  let n = digit(key, shapeLimit);
  const out = {} as Shape;
  for (let i = scales.length - 1; i >= 0; i--) {
    const field = scales[i]!,
      m = limitFor(field),
      r = 2 * m + 1,
      d = n % r;
    out[field] = d > m ? d - r : d;
    n = Math.floor(n / r);
  }
  out.face = n % faces.length;
  n = Math.floor(n / faces.length);
  out.style = n % styles.length;
  out.body = Math.floor(n / styles.length);
  return out;
}
export function colorKey(c: Colors) {
  return (
    ((digit(c.tone, tones.length) * colors.length + digit(c.hair, colors.length)) * eyes.length +
      digit(c.eyes, eyes.length)) *
      beards.length +
    digit(c.beard, beards.length)
  );
}
export function colorsOf(key: number): Colors {
  let n = digit(key, colorLimit);
  const beard = n % beards.length;
  n = Math.floor(n / beards.length);
  const iris = n % eyes.length;
  n = Math.floor(n / eyes.length);
  return { beard, eyes: iris, hair: n % colors.length, tone: Math.floor(n / colors.length) };
}
export const names = ["Mira", "Theo"];
export function preset(body: number) {
  return body === 0
    ? { shape: 0, colors: 0 }
    : {
        shape: shapeKey({ ...shapeOf(0), body, style: 1 }),
        colors: colorKey({ tone: 4, hair: 1, eyes: 1, beard: 1 }),
      };
}
export function pigment(key: number) {
  const c = colorsOf(key);
  return { skin: tones[c.tone]![2], hair: colors[c.hair]![2], eyes: eyes[c.eyes]![2], beard: c.beard };
}
