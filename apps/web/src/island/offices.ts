// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { districtCenter } from "./atlas";
import { structureTop, type Ground } from "./ground";
import { offices } from "./office-directory";
import type { Camera } from "./render";

export { offices };

export function companyName(i: number) {
  const { name, status } = offices[i]!;
  return name + (status === "observed" ? "" : " · " + status);
}

export function companyColor(i: number) {
  const palette: Record<string, string> = {
    OpenAI: "#0b7562", Cursor: "#3e4457", Salesforce: "#076eb5", Anthropic: "#a44728",
    NVIDIA: "#477111", Databricks: "#bf4136", Google: "#255ccc", "Scale AI": "#654aa3",
    Uber: "#22252b", GitHub: "#41305a", Adobe: "#bb2724", Airbnb: "#bd3857",
  };
  return palette[offices[i]!.name] ?? ["#28626a", "#5f4989", "#8f4a30", "#265181", "#783953"][i % 5]!;
}

function parcel(i: number, field: Ground, u: Int32Array) {
  const { base, dx, dz } = offices[i]!, scale = field.side / 1024;
  const origin = base === 9 ? { x: 432 * scale, z: 560 * scale }
    : base === 10 ? { x: 576 * scale, z: 640 * scale } : districtCenter(u, base);
  // Only intervening blocks expand. Each door keeps its offset from the avenue.
  const offset = (d: number) => d + (base > 8 ? (scale - 1) * Math.floor(d / 48) * 48 : 0);
  const x = origin.x + offset(dx), z = origin.z + offset(dz);
  const side = (d: number) => (d + 480) % 48 >= 24 ? 1 : -1;
  return { i, x, z, sx: side(dx), sz: side(dz), revision: -1,
    ground: 0, support: 0, top: 0, front: 0, flank: 0 };
}
export type OfficeSite = ReturnType<typeof parcel>;
// Mirror the city builder's masonry set. A player's beams, glass, and
// slabs (24..26) can't re-establish an office on a demolished site.
const masonry = (m: number) => (m >= 16 && m <= 23) || (m >= 27 && m <= 31);
const cache = new WeakMap<Ground, OfficeSite[]>();

// Find the outer face above the actual entrance. A remodel can add a
// projecting awning. A missing wall loses its sign even if the roof survives.
function face(f: Ground, s: OfficeSite, dx: number, dz: number) {
  const limit = offices[s.i]!.name === "Salesforce" ? 13 : 7;
  for (let r = limit; r >= 5; r--) {
    for (let k = -2; k <= 2; k++) {
      const m = f.voxel(s.x + dx * r + dz * k, s.ground + 5, s.z + dz * r - dx * k);
      if (masonry(m)) return r + .58;
    }
  }
  return 0;
}

export function officeSites(field: Ground, u: Int32Array) {
  let sites = cache.get(field);
  if (!sites) {
    sites = offices.map((_, i) => parcel(i, field, u));
    cache.set(field, sites);
  }
  for (const s of sites) {
    const stamp = field.roofRevision(s.x, s.z, offices[s.i]!.name === "Salesforce" ? 13 : 7);
    const ground = Math.floor(field.surface(s.x, s.z).ground);
    if (s.revision === stamp && s.ground === ground) continue;
    s.revision = stamp;
    s.ground = ground;
    // The center column supports the rooftop board. Isolated debris at
    // the perimeter can't bring a demolished office back onto the map.
    s.support = s.ground;
    for (let y = 255; y >= s.ground; y--) {
      if (masonry(field.voxel(s.x, y, s.z))) { s.support = y + 1; break; }
    }
    // The center of a sawtooth roof can be several floors below its
    // tallest tooth. Raise the panel past every ridge in the parcel.
    s.top = structureTop(field, s.x, s.z, s.support, Math.min(255, s.support + 12), 6);
    s.front = face(field, s, 0, s.sz);
    s.flank = face(field, s, s.sx, 0);
  }
  return sites;
}

export function standing(s: OfficeSite) {
  return s.support >= s.ground + 5;
}

export function addressView(i: number, field: Ground, u: Int32Array, street = false, aspect = 1.6): Camera {
  const s = officeSites(field, u)[i]!;
  const x = s.x + .5, z = s.z + .5;
  if (street && (s.front || s.flank)) {
    const yaw = s.front ? (s.sz > 0 ? 0 : Math.PI) : s.sx * Math.PI / 2;
    const depth = s.front || s.flank;
    return { x, z, y: s.ground + 5, yaw, pitch: .035,
      far: depth + Math.min(16, Math.max(11, 9 / aspect)) };
  }
  // Stay above the street on the short grid to avoid the next tower.
  return { x, z, y: standing(s) ? s.top + 1.9 : s.ground + 3, yaw: s.sx * 1.5,
    pitch: .38, far: aspect < 1 ? 26 : 24 };
}
