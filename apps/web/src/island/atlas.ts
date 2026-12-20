// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Ground } from "./ground";
import type { Camera } from "./render";

export const islands = [
  ["Bellwater", "Delta channels"],
  ["Northglass", "Glacial inlets"],
  ["Ember Sound", "Open caldera"],
  ["The Comb", "Windblown ridges"],
  ["Lantern Keys", "Reef lagoons"],
  ["Stairfall", "Limestone steps"],
  ["Rain Crown", "Cloud forest"],
  ["The Cut", "Industrial estuary"],
] as const;

export function familySeed(seed: number, family: number) {
  return Math.max(0, seed - (seed % 8)) + family || 8;
}

/** The chart is sampled from the same elevation field as the vehicles. Draw
 * roads after relief so a single lane stays visible across a steep slope. */
export function chart(canvas: HTMLCanvasElement, field: Ground, cam: Camera, survey: Int32Array, local: boolean) {
  const size = canvas.width, n = local ? 108 : 384, span = local ? Math.min(field.side, 264) : field.side;
  const origin = (c: number) => Math.max(0, Math.min(c - span / 2, field.side - span));
  const left = origin(cam.x), top = origin(cam.z), scale = size / span;
  const pen = canvas.getContext("2d")!;
  const pixels = pen.createImageData(n, n);
  const roads: number[] = [];
  for (let i = 0; i < n * n; i++) {
    const x = i % n, z = Math.floor(i / n);
    const { ground, water, sand, road } = field.surface(left + (x + .5) * span / n, top + (z + .5) * span / n);
    const v = Math.min(1, Math.max(0, (ground - 64) / 115)), shore = Math.min(1, water / 14);
    const contour = Math.floor(ground % 12) === 0 ? 0.87 : 1;
    const light = (1 + .84 * v) * contour;
    pixels.data[i * 4] = water ? 43 - shore * 27 : (73 + 104 * sand) * light;
    pixels.data[i * 4 + 1] = water ? 131 - shore * 72 : (106 + 47 * sand) * light;
    pixels.data[i * 4 + 2] = water ? 150 - shore * 70 : (83 + 29 * sand) * light;
    pixels.data[i * 4 + 3] = 255;
    if (road > 0 && road < 7 && !water) roads.push(x, z);
    else if (road >= 7 && !water) {
      pixels.data[i * 4] = road === 9 ? 136 : 161;
      pixels.data[i * 4 + 1] = 115;
      pixels.data[i * 4 + 2] = 99;
    }
  }
  const base = document.createElement("canvas");
  base.width = base.height = n;
  base.getContext("2d")!.putImageData(pixels, 0, 0);
  pen.drawImage(base, 0, 0, size, size);
  pen.fillStyle = "#e3d6b6";
  const px = size / n;
  for (let i = 0; i < roads.length; i += 2) pen.fillRect(roads[i]! * px, roads[i + 1]! * px, px + .5, px + .5);
  pen.lineWidth = 3;
  pen.strokeStyle = "#fff";
  pen.beginPath();
  pen.arc((survey[6]! - left) * scale, (survey[7]! - top) * scale, 11, 0, Math.PI * 2);
  pen.stroke();
  if (survey[34]) {
    const x = (survey[32]! - left) * scale, y = (survey[33]! - top) * scale;
    pen.fillStyle = survey[34] === 1 ? "#7ae7cd" : "#ff774d";
    pen.strokeStyle = "#222";
    pen.beginPath();
    pen.moveTo(x, y - 12);
    pen.lineTo(x + 12, y);
    pen.lineTo(x, y + 12);
    pen.lineTo(x - 12, y);
    pen.closePath();
    pen.fill();
    pen.stroke();
  }
  pen.save();
  pen.translate((cam.x - left) * scale, (cam.z - top) * scale);
  pen.rotate(-cam.yaw);
  pen.beginPath();
  pen.moveTo(0, -20);
  pen.lineTo(13, 14);
  pen.lineTo(0, 9);
  pen.lineTo(-13, 14);
  pen.closePath();
  pen.fillStyle = "#ffd27a";
  pen.strokeStyle = "#211f19";
  pen.fill();
  pen.stroke();
  pen.restore();
}
