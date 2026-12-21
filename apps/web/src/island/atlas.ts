// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { structureTop, type Ground } from "./ground";
import { bayOffset, districtOffset } from "./model";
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

// On the 1024 map, +x is east and +z is south. Larger maps keep the
// shorelines in proportion but have the same vertical build limit.
export const skylines = [
  {
    yaw: -1.22, landmarks: ["Oriental Pearl Tower", "Shanghai Tower", "Shanghai World Financial Center"],
    districts: ["Lujiazui", "The Bund", "Jing’an", "Hongkou", "Yangpu", "Century Park", "Expo", "Xuhui", "Zhangjiang"],
  },
  {
    yaw: -1.65, landmarks: ["Empire State Building", "Chrysler Building", "One World Trade Center"],
    districts: ["Midtown", "Lower Manhattan", "Upper Manhattan", "Long Island City", "DUMBO", "Brooklyn Heights", "Jersey City", "Hoboken", "Astoria"],
  },
  {
    yaw: 1.94, landmarks: ["Transamerica Pyramid", "Salesforce Tower", "Coit Tower"],
    districts: ["Financial District", "Oakland", "Telegraph Hill", "Richmond", "Mission", "Sunset", "Marin", "Alameda", "Bayview"],
  },
  {
    yaw: -.79, landmarks: ["El Morro", "Catedral de San Juan Bautista", "El Capitolio"],
    districts: ["Old San Juan", "Condado", "Puerta de Tierra", "Santurce", "Isla Verde", "Hato Rey", "Cataño", "Miramar", "Río Piedras"],
  },
] as const;

export function districtCenter(urban: Int32Array, index: number) {
  const start = districtOffset + index * 2;
  return { x: urban[start]!, z: urban[start + 1]! };
}

/** Jobs reorder at each delivery. Stay at the chosen address even after
 * the last lift, when a different crew takes first place in the list. */
export function workHeight(urban: Int32Array, focus: Pick<Camera, "x" | "y" | "z">) {
  for (let i = 0; i < urban[1]!; i++) {
    const start = 20 + 4 * i;
    if (urban[start]! + .5 === focus.x && urban[start + 2]! + .5 === focus.z) {
      return urban[start + 1]! + 6;
    }
  }
  return focus.y;
}

/** Leave the name blank on long crossings between districts. */
export function districtAt(city: number, side: number, urban: Int32Array, x: number, z: number) {
  const districts = skylines[city - 1]!.districts;
  let best = (side / 8) ** 2, name = "";
  for (let i = 0; i < districts.length; i++) {
    const c = districtCenter(urban, i), d = (x - c.x) ** 2 + (z - c.z) ** 2;
    if (d < best) { name = districts[i]!; best = d; }
  }
  return name;
}

/** Frame the waterfront, an open worksite, or one of the three landmarks.
 * The height comes from the simulation so the camera can return to a site
 * after the robots add floors or the player takes them down. */
export function cityView(field: Pick<Ground, "side" | "orbitLevel" | "voxel">, city: number, urban: Int32Array, aspect: number, stop: "home" | "site" | number): Camera {
  const skyline = skylines[city - 1]!, scale = field.side / 1024;
  const wide = aspect >= 1, tan = Math.tan((wide ? 23 : 30) * Math.PI / 180);
  if (stop === "home") {
    const { x, z } = districtCenter(urban, 0), ground = field.orbitLevel(x, z);
    const height = Math.max(36, Math.max(urban[16]!, urban[17]!) - ground);
    if (city === 3 && urban[bayOffset]) return { x: x + 6 * scale, z: z + (wide ? 78 : 26) * scale, y: ground + (wide ? 52 : 72),
      yaw: 1.21, pitch: wide ? .45 : .56, far: Math.max(345 * scale, 82 * scale / (tan * aspect)) };
    // The larger Lujiazui blocks separate the Pearl and the financial
    // center along the river. Look upstream to split all three silhouettes.
    let yaw: number = skyline.yaw;
    if (city === 1 && scale > 1) yaw = -2.06;
    if (city === 4 && !wide) yaw = .15;
    const far = Math.max(244 * scale, height * (wide ? .88 : 1.15) / tan, 86 * scale / (tan * aspect));
    return { x, z, y: ground + height * (wide ? .41 : .55), far, yaw, pitch: .27 };
  }
  const index = stop === "site" ? 8 : 10 + stop * 2;
  const x = urban[index]! + .5, z = urban[index + 1]! + .5;
  const ground = field.orbitLevel(x, z);
  const top = stop === "site" ? urban[19]! : structureTop(field, x - .5, z - .5, Math.floor(ground), urban[16 + stop]!, 14);
  // A portrait screen has a status panel above the building and the
  // controls below it. Aim higher so both ends fit in the open area.
  const building = stop !== "site", height = Math.max(8, top - ground);
  const y = ground + height * (building ? (wide ? .48 : .55) : .93);
  const far = building
    ? Math.max(wide ? 85 : 114, height * (wide ? .76 : 1.1) / tan, 31 / (tan * aspect))
    : Math.max(56, Math.min(110, height * .7), 17 / (tan * aspect));
  // Prefer the side facing the water. In dense blocks, look for an angle
  // where the neighboring roofs leave a view of the tower or work deck.
  const heading = city === 3 && stop === 2 ? 2.7 : skyline.yaw;
  let yaw: number = heading, pitch = .32, best = Infinity;
  const tilts = building ? [.32, .5, .72, .96] : [.54, .72, .96, 1.18];
  const levels = building ? [.25, .55, .85] : [.85];
  for (const angle of [0, -.6, .6, -1.2, 1.2, -1.8, 1.8, -2.4, 2.4, Math.PI]) {
    const turn = heading + angle, a = Math.sin(turn), b = Math.cos(turn);
    for (const tilt of tilts) {
      const span = Math.cos(tilt) * far, rise = Math.sin(tilt) * far;
      let cost = tilt + Math.abs(angle) * .12;
      for (const level of levels) for (const side of [-6, 0, 6]) {
        // Cast toward each face from the eye. Stop before entering the
        // landmark's own 48-voxel square or the robot's 16-voxel pad.
        const stopAt = (building ? 20 : 9) / Math.max(Math.abs(a), Math.abs(b));
        for (let d = span; d >= stopAt; d -= 3) {
          const i = d / span, offset = side * (1 - i);
          const u = x + a * d + b * offset, v = z + b * d - a * offset;
          const h = (y + rise) * i + (ground + level * height) * (1 - i);
          const m = field.voxel(u, h, v);
          if (m > 1 && m < 32 || field.orbitLevel(u, v) > h) {
            cost += i + level;
            break;
          }
        }
      }
      if (cost < best) { best = cost; yaw = turn; pitch = tilt; }
    }
  }
  return { x, y, z, far, yaw, pitch };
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
