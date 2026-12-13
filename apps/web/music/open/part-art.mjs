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

export function drum(lane) {
  if (lane === 'k') return 0;
  if (['s', 'sn', 'r', 'c', 'cl'].includes(lane)) return 2;
  if (['h', 'o', 'p', 'rd', 'sh', 'cr', 'rb', 'tb'].includes(lane)) return 3;
  return 1;
}
export function drumType(notes) {
  const counts = [0, 0, 0, 0];
  for (const note of notes) counts[drum(note.lane)]++;
  const kind = counts.indexOf(Math.max(...counts));
  return counts[kind] > notes.length*.65 ? kind : 1;
}
const families = {bass: 'Bass', pluck: 'Pluck', plucked: 'String', bowed: 'Bowed', keys: 'Keys', mallets: 'Mallet',
  pad: 'Pad', lead: 'Lead', brass: 'Brass', winds: 'Wind', voice: 'Voice', field: 'Field'};
export function partLabel(part, notes, lanes) {
  if (part.inst === 'bell') return 'FM bell';
  if (part.kind !== 'kit') return families[part.family] ?? part.name;
  // Several distinct sounds share each pad. Name a kit by the actual
  // lane it plays, falling back to the group when the hats alternate.
  const hits = new Map();
  let hats = 0;
  for (const {lane} of notes) {
    hits.set(lane, (hits.get(lane) ?? 0) + 1);
    if (lanes[lane]?.choke === 'hat') hats++;
  }
  for (const [lane, count] of hits) if (count > notes.length*.65) return lanes[lane]?.name ?? 'Kit';
  return hats > notes.length*.65 ? 'Hats' : 'Kit';
}

// As in Vapor's session marks, each row stores three bits. Read the first
// two from the outside in on both sides. The family sets the silhouette,
// and the patch and part pick the crown, chin, and depth of each column.
export function avatar(part) {
  let seed = 2166136261;
  for (const ch of part.inst + '/' + part.id) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
  const pick = (a, b, bit) => (seed >> bit) & 1 ? a : b;
  const bass = part.family === 'bass', drum = part.kind === 'kit';
  const pad = ['pad', 'bowed', 'voice'].includes(part.family);
  const lead = ['lead', 'winds', 'brass'].includes(part.family);
  const keys = ['keys', 'mallets'].includes(part.family);
  const rows = bass ? [1, pick(7, 3, 4), 5, 7, pick(3, 5, 3)]
    : drum ? [1, pick(6, 7, 1), pick(1, 5, 13), pick(3, 7, 8), pick(1, 2, 5)]
    : pad ? [1, 3, 5, pick(6, 7, 7), pick(4, 1, 12)]
    : lead ? [1, pick(6, 3, 9), 1, pick(7, 6, 8), pick(5, 2, 2)]
    : keys ? [1, 7, 1, pick(6, 7, 2), 7]
    : [1, pick(6, 2, 12), pick(5, 1, 6), pick(3, 6, 3), pick(2, 4, 2)];
  const cells = [];
  for (let row = 0; row < 5; row++) {
    for (let x = -2; x <= 2; x++) {
      const column = 2 - Math.abs(x);
      if (!(rows[row] & (1 << column))) continue;
      const core = row > 0 && row < 4 && column > 0;
      const layers = core ? 3 : (bass || (row + column > 0 && (seed >> (row * 3 + column) & 1))) ? 2 : 1;
      for (let layer = 0; layer < layers; layer++) {
        cells.push({x, y: 2 - row, z: (layers - 1) * .5 - layer, front: layer === 0});
      }
    }
  }
  const bell = part.inst === 'bell';
  const strings = !bell && ['pluck', 'plucked', 'bowed'].includes(part.family);
  return {seed, phase: seed / 4294967296 * 2 * Math.PI, rows, cells, bass, drum, pad, lead, keys, strings, bell};
}
