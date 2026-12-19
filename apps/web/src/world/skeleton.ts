// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { marker } from "./load";
import { field, joint, type Vec } from "./model";
import type { Camera } from "./render";

const chains = [
  [0, 1, 2, 3, 4, 5],
  [0, 6, 7, 8],
  [0, 9, 10, 11],
  [3, 12, 13, 14],
  [3, 15, 16, 17],
  [5, 18, 19, 20, 21],
  [4, 24, 25, 26, 27, 28, 29, 30, 31, 32],
];

const stance = [
  [0, 5],
  [6, 9],
  [6, 7, 8],
  [9, 10, 11],
];

export function skeleton(
  canvas: HTMLCanvasElement,
  cam: Camera,
  p: Float32Array,
  portrait: boolean,
  captured = false,
  load = false,
) {
  const g = canvas.getContext("2d")!;
  const [w, h] = cam.screen;
  const css = canvas.width / canvas.clientWidth;
  g.clearRect(0, 0, w, h);
  const project = ([a, b, c]: Vec) => {
    const x = a - cam.target[0],
      y = b - cam.target[1],
      z = c - cam.target[2];
    const dot = (i: number) => x * cam.eye[i]! + y * cam.eye[i + 1]! + z * cam.eye[i + 2]!;
    return [w / 2 + dot(0) * cam.scale, h / 2 - dot(3) * cam.scale] as const;
  };
  const bone = (i: number) => project(joint(p, i));
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const chain of captured ? stance : chains) {
    g.beginPath();
    for (const i of chain) g.lineTo(...bone(i));
    g.strokeStyle = "#121022ae";
    g.lineWidth = css * 4;
    g.stroke();
    g.strokeStyle = "#ffedac";
    g.lineWidth = css * 1.7;
    g.stroke();
    g.fillStyle = "#fffdec";
    for (const i of chain) {
      g.beginPath();
      g.arc(...bone(i), css * (i > 17 ? 2 : 3), 0, Math.PI * 2);
      g.lineWidth = css * 1.5;
      g.strokeStyle = "#151630";
      g.fill();
      g.stroke();
    }
  }
  if (load) {
    const at = project(marker(p, true)),
      rest = project(marker(p, false));
    g.beginPath();
    g.moveTo(...rest);
    g.lineTo(...at);
    g.lineWidth = css * 2;
    g.strokeStyle = "#ff9861";
    g.stroke();
    g.beginPath();
    g.arc(...rest, css * 6, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(...at, css * 3, 0, Math.PI * 2);
    g.fillStyle = "#a6ffe4";
    g.fill();
  }
  if (captured) return;
  if (portrait) {
    // Eye joints have independent gaze rotations. Draw their forward axes.
    for (const i of [22, 23]) {
      const [x, y, z] = joint(p, i),
        o = i * 8;
      const a = p[o]!,
        b = p[o + 1]!,
        c = p[o + 2]!,
        d = p[o + 3]!;
      const end = project([
        x + 0.09 * (a * c + b * d),
        y + 0.09 * (b * c - a * d),
        z + 0.045 * (1 - 2 * (a * a + b * b)),
      ]);
      g.lineWidth = css * 1.7;
      g.strokeStyle = "#94ffde";
      g.beginPath();
      g.moveTo(...bone(i));
      g.lineTo(...end);
      g.stroke();
      g.beginPath();
      g.arc(...bone(i), css * 3, 0, Math.PI * 2);
      g.stroke();
    }
  }
  // Project the same eight nodes per ring as the displacement texture,
  // including their actual displacements. The core follows the leg bone.
  const radius = [0.043, 0.043, 0.047, 0.057, 0.069, 0.076, 0.073, 0.067, 0.068];
  for (const side of [0, 1]) {
    const k = 7 + side * 3,
      f = 8 * k,
      ankle = joint(p, k + 1),
      knee = joint(p, k);
    const u = p[f]!,
      v = p[f + 1]!,
      s = p[f + 2]!,
      wq = p[f + 3]!;
    function node(r: number, j: number) {
      const n = field + (side * 72 + 8 * r + (j % 8)) * 4;
      const a = (j * Math.PI) / 4,
        rad = radius[r]!;
      const x = rad * Math.sin(a) + p[n]!,
        y = p[n + 1]!,
        z = rad * Math.cos(a) + p[n + 2]!;
      const m = 2 * (v * z - s * y),
        l = 2 * (s * x - u * z),
        t = 2 * (u * y - v * x);
      const base = (i: number) => ankle[i]! + ((knee[i]! - ankle[i]!) * r) / 8;
      return project([
        base(0) + x + wq * m + v * t - s * l,
        base(1) + y + wq * l + s * m - u * t,
        base(2) + z + wq * t + u * l - v * m,
      ]);
    }
    g.strokeStyle = "#94ffdeca";
    g.lineWidth = css * 0.85;
    g.beginPath();
    for (let r = 0; r <= 8; r++)
      for (let j = 0; j < 8; j++) {
        g.moveTo(...node(r, j));
        g.lineTo(...node(r, j + 1));
        if (r > 0) {
          g.moveTo(...node(r, j));
          g.lineTo(...node(r - 1, j));
        }
      }
    g.stroke();
  }
}
