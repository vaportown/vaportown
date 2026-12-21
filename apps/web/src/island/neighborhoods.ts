// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { structureTop, type Ground } from "./ground";
import type { Camera } from "./render";

// Bounds follow geography::grids in the 1,024-column plan. Adjacent blocks
// share a street. Assign its center line to the block east or south of it.
type Stop = readonly [name: string, west: number, north: number, east: number, south: number, yaw: number];
const ferry = "Ferry Building";
const areas: Record<string, Stop[]> = {
  "Waterfront and downtown": [
    [ferry, 576, 368, 624, 416, 1.92],
    ["Mission Bay", 576, 640, 624, 784, 2.08],
    ["SoMa", 432, 560, 624, 608, .48],
    ["Western SoMa", 336, 512, 432, 608, -.68],
    ["Embarcadero", 528, 328, 576, 368, 2.28],
    ["Chinatown", 432, 328, 528, 368, -2.6],
    ["North Beach", 432, 232, 480, 328, 2.77],
    ["Russian Hill", 336, 272, 432, 368, -2.38],
  ],
  "Western neighborhoods": [
    ["Pacific Heights", 240, 320, 336, 368, -2.65],
    ["Western Addition", 336, 368, 432, 512, -.81],
    ["Divisadero", 296, 368, 336, 560, -.42],
    ["Ocean Beach", 56, 368, 104, 560, -1.12],
    ["Parkside", 48, 832, 240, 928, -.9],
    ["Lake Merced", 48, 928, 240, 976, -.48],
  ],
  "Southern neighborhoods": [
    ["Castro", 336, 640, 384, 736, -.6],
    ["Twin Peaks", 240, 640, 336, 832, -1.16],
    ["Noe Valley", 336, 736, 384, 832, -.54],
    ["Bernal Heights", 432, 832, 576, 888, .37],
    ["Ingleside", 240, 832, 336, 976, -.5],
    ["Excelsior", 336, 832, 432, 976, .62],
    ["County line", 48, 976, 432, 1016, 1.08],
  ],
  "Across the bay": [
    ["West Oakland", 736, 552, 784, 696, -1.86],
    ["Uptown Oakland", 784, 408, 976, 504, -1.27],
    ["Temescal", 832, 312, 976, 408, -2.43],
    ["Berkeley", 880, 168, 976, 312, -1.15],
    ["North Berkeley", 928, 24, 976, 168, -2.34],
    ["East Bay hills", 976, 24, 1016, 696, 1.98],
    ["Alameda waterfront", 760, 760, 952, 808, -2.83],
    ["Alameda Point", 712, 808, 760, 856, -1.07],
    ["South Shore", 760, 904, 952, 952, .52],
    ["Sausalito", 248, 32, 296, 80, .81],
    ["Marin Headlands", 56, 32, 152, 128, -1.83],
  ],
};

export const neighborhoodStops = Object.values(areas).flat();

export function neighborhood(x: number, z: number, side = 1024): string {
  const stop = neighborhoodStops.find(([, w, n, e, s]) => x >= w && x < e && z >= n && z < s);
  if (!stop) return "";
  if (stop[0] === ferry) {
    const block = 48 * 1024 / side;
    if (x < stop[3] - block || z >= stop[2] + block) return "";
  }
  return stop[0];
}

type Skyline = Pick<Ground, "side" | "orbitLevel" | "voxel">;

export function neighborhoodView(field: Skyline, stop: Stop, aspect: number): Camera {
  const [name, w, n, e, s, heading] = stop, market = name === ferry;
  // Doubling the map adds blocks. The clock stays one half block from the corner.
  const scale = field.side / 1024;
  const x = (market ? e * scale - 24 : (w + e) * scale / 2) + .5;
  const z = (market ? n * scale + 24 : (n + s) * scale / 2) + .5;
  const roof = (u: number, v: number) => {
    const bed = field.orbitLevel(u, v);
    return Math.max(bed, structureTop(field, Math.floor(u), Math.floor(v), Math.floor(bed), 255));
  };
  const ground = field.orbitLevel(x, z);
  let top = roof(x, z);
  if (!market) {
    // Cross streets run through many of the centers. Sample the adjoining
    // blocks so a jump keeps up with construction on either side.
    for (const i of [-16, -8, 0, 8, 16]) for (const j of [-16, -8, 0, 8, 16]) {
      top = Math.max(top, roof(x + i, z + j));
    }
  }
  const height = Math.max(top - ground, 12), y = ground + height * (market ? .53 : .64);
  const tan = Math.tan((aspect < 1 ? 30 : 23) * Math.PI / 180);
  const far = Math.max(market ? 88 : 132, height * .96 / tan, (market ? 24 : 40) / (tan * aspect));
  // Test the foreground on both sides of the centerline. Prefer the
  // waterfront approach unless another heading offers a lower sight line.
  let pitch = 0, yaw = heading, best = Infinity;
  for (const turn of [0, -.55, .55, -1.1, 1.1, -1.75, 1.75, -2.43, 2.43, Math.PI]) {
    const angle = heading + turn, a = Math.sin(angle), b = Math.cos(angle);
    let tilt = market ? .29 : .45;
    for (let d = market ? 19 : 22; d < far * Math.cos(tilt); d += 4) {
      for (const offset of [-7, 0, 7]) {
        const high = roof(x + a * d + b * offset, z + b * d - a * offset);
        tilt = Math.max(tilt, Math.atan2(high + 4 - y, d));
      }
    }
    const cost = tilt + .12 * Math.abs(turn);
    if (cost < best) { best = cost; yaw = angle; pitch = tilt; }
  }
  return { x, y, z, yaw, pitch, far };
}

export function neighborhoods(field: Ground, visit: (camera: Camera) => void) {
  const nav = document.getElementById("neighborhoods")!;
  const select = document.createElement("select"), go = document.createElement("button");
  select.setAttribute("aria-label", "Neighborhood");
  for (const [area, stops] of Object.entries(areas)) {
    const group = document.createElement("optgroup");
    group.label = area;
    for (const [name] of stops) group.append(new Option(name, name));
    select.append(group);
  }
  go.type = "button";
  go.textContent = "Go";
  go.onclick = () => {
    const stop = neighborhoodStops[select.selectedIndex];
    if (stop) visit(neighborhoodView(field, stop, innerWidth / innerHeight));
  };
  nav.replaceChildren(select, go);
  nav.hidden = false;
}
