// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { Ground } from "./ground";
import type { V3 } from "./model";
import { companyColor, companyName, offices, officeSites, standing } from "./offices";
import type { Renderer } from "./render";

export function identity(i: number) {
  const {name} = offices[i]!;
  const mark = document.createElement("span");
  mark.className = "company-mark";
  mark.setAttribute("aria-hidden", "true");
  if (["OpenAI", "GitHub", "Cursor", "AWS"].includes(name)) {
    const icon = new Image(18, 18);
    icon.src = "/marks/" + name.toLowerCase() + ".svg";
    icon.alt = "";
    mark.append(icon);
  } else {
    mark.style.backgroundColor = companyColor(i);
    mark.dataset.initial = name[0]!;
  }
  return mark;
}

interface Rect { left: number; top: number; right: number; bottom: number }
const overlap = (a: Rect, b: Rect) => a.right + 6 > b.left && a.bottom + 5 > b.top &&
  b.right + 6 > a.left && b.bottom + 5 > a.top;
const priority = ["Salesforce", "OpenAI", "Anthropic", "Google", "Cursor", "NVIDIA", "Scale AI", "GitHub",
  "Databricks", "Figma", "Uber", "Exa", "Thinking Machines Lab"];
function rank(i: number) {
  const index = priority.indexOf(offices[i]!.name);
  return index < 0 ? priority.length : index;
}

// Anchor labels to actual rooftops in the final camera, after terrain
// clearance. Omit projection jitter so that temporal sampling can't move text.
export function companyPins(field: Ground, visit: (i: number) => void) {
  const layer = document.getElementById("company-pins")!;
  const panels = ["facts", "wind", "bar", "bay"].map(id => document.getElementById(id)!);
  const pins = offices.map((office, i) => {
    const b = document.createElement("button");
    b.append(identity(i), companyName(i));
    b.type = "button";
    b.title = office.address + " · " + office.area;
    b.dataset.office = String(i);
    b.onclick = () => visit(i);
    layer.append(b);
    return { b, i, w: 0, h: 0 };
  }).sort((a, b) => rank(a.i) - rank(b.i));
  let fixed: Rect[] = [], resize = true;
  const watch = new ResizeObserver(() => { resize = true; });
  for (const p of [...panels, layer, pins[0]!.b]) watch.observe(p);

  return (pic: Renderer, u: Int32Array, show: boolean) => {
    if (!show || pic.cam.far < 52) {
      if (!layer.hidden) layer.hidden = true;
      return;
    }
    if (layer.hidden) { layer.hidden = false; resize = true; }
    if (resize) {
      fixed = panels.map(p => p.getBoundingClientRect());
      for (const p of pins) { p.w = p.b.offsetWidth; p.h = p.b.offsetHeight; }
      resize = false;
    }
    const { O, D, R, U, tan } = pic, sites = officeSites(field, u);
    const width = innerWidth, height = innerHeight, max = width < 520 ? 4 : width < 920 ? 6 : 9;
    const used = fixed.slice(), names = new Set<string>();
    pins: for (const { b, i, w, h } of pins) {
      const s = sites[i]!, name = offices[i]!.name;
      const x = s.x + .5 - O[0], y = s.top + 4.2 - O[1], z = s.z + .5 - O[2];
      const dot = (a: V3) => x * a[0] + y * a[1] + z * a[2];
      const depth = dot(D);
      let placed = false;
      if (standing(s) && depth > 22 && names.size < max && !names.has(name)) {
        const cx = Math.round(width * .5 * (1 + dot(R) / (depth * tan[0])));
        const cy = Math.round(height * .5 * (1 - dot(U) / (depth * tan[1])));
        const left = cx - Math.round(w / 2);
        if (left > 5 && left + w < width - 5 && cy < height - 6) {
          // A projected dot on a nearer tower would name the wrong tenant.
          // Check from the rooftop up and stop after clearing the voxel grid.
          const distance = Math.hypot(x, y, z);
          for (let d = 2; d < distance; d += 2) {
            const t = 1 - d / distance, level = O[1] + t * y;
            if (level >= 256) break;
            if (field.voxel(Math.floor(O[0] + t * x), Math.floor(level), Math.floor(O[2] + t * z))) {
              b.classList.remove("visible");
              continue pins;
            }
          }
          for (const stem of [15, 57]) {
            const top = cy - h - stem;
            if (top < 7) break;
            const r = {left, top, right: left + w, bottom: top + h};
            const leader = {left: cx, top, right: cx, bottom: cy};
            if (used.some(other => overlap(r, other) || overlap(leader, other))) continue;
            const at = `translate(${left}px, ${top}px)`;
            if (b.style.transform !== at) b.style.transform = at;
            b.classList.toggle("lifted", stem > 15);
            placed = true;
            names.add(name);
            used.push(r, leader);
            break;
          }
        }
      }
      b.classList.toggle("visible", placed);
    }
  };
}
