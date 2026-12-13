// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

const familyHue = {drums: [.86, .86, .88], bass: [.36, .55, 1], keys: [1, .71, .33], pad: [.71, .55, 1], pluck: [.37, .92, .83], lead: [1, .42, .55],
  mallets: [.99, .88, .28], voice: [.94, .67, .99], winds: [.53, .94, .67], brass: [.98, .57, .24], bowed: [.77, .71, .99], plucked: [.99, .8, .55], field: [.55, .62, .68]};

/** A colour for each part: by family, shifted when a family appears twice so no two parts share one. */
export function partColours(parts) {
  const chosen = familyColours(parts);
  // Neighbouring families can land close together (keys and plucked are both amber): turn the later one round the wheel.
  chosen.forEach((colour, i) => {
    const others = chosen.slice(0, i).filter((_, j) => !parts[j].hidden);
    const distance = rgb => others.reduce((d, other) => Math.min(d, Math.hypot(...rgb.map((v, k) => v - other[k]))), 2);
    let best = distance(colour);
    // Rotating silver about grey always gives silver. Tint the extra kits
    // before looking for the nearest unoccupied hue.
    const base = parts[i].family === 'drums' ? [.98, .58, .29] : colour;
    for (let turn = 1; turn <= 12 && best < .28; turn++) {
      const candidate = rotateHue(base, 47 * turn), gap = distance(candidate);
      if (gap > best) { best = gap; chosen[i] = candidate; }
    }
  });
  return chosen;
}
function rotateHue([r, g, b], degrees) {
  // Rodrigues rotation about the grey axis keeps lightness roughly where it was.
  const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sqrt(1 / 3) * Math.sin(a), k = (1 - c) / 3;
  const clamp = v => Math.min(1, Math.max(0, v));
  return [clamp(r * (c + k) + g * (k - s) + b * (k + s)), clamp(r * (k + s) + g * (c + k) + b * (k - s)), clamp(r * (k - s) + g * (k + s) + b * (c + k))];
}
function familyColours(parts) {
  const seen = new Map();
  return parts.map(part => {
    const base = familyHue[part.family] ?? [.8, .8, .8], n = seen.get(part.family) ?? 0;
    seen.set(part.family, n + 1);
    if (!n) return base;
    const [r, g, b] = base, k = n % 2 ? .22 : -.18;      // rotate toward a neighbour hue and change lightness
    return [Math.min(1, Math.max(0, r * (1 - k) + g * k + .08 * n)), Math.min(1, Math.max(0, g * (1 - k) + b * k)), Math.min(1, Math.max(0, b * (1 - k) + r * k + .05))];
  });
}
export const cssColour = ([r, g, b]) => `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;

export const closed = hz => hz > 0 ? Math.min(1, Math.max(0, 1 - Math.log2(hz / 220) / Math.log2(11000 / 220))) : 0;
export const opened = hz => hz > 0 ? Math.min(1, Math.max(0, Math.log2(hz / 60) / Math.log2(2500 / 60))) : 0;
