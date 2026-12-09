// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// What the score view says about the music, worked out once per score: the function and
// numeral of each chord, how each melody note sits against its chord, the ideas a melody
// repeats, how busy the music is, and which drum hits are flams or rolls.
//
// Pure: no DOM, no clock. The chord reader is passed in (the engine's `theory.parseChord`),
// so the same code runs in the page and under `node --test`.

/** Harmonic function of a chord in its key. */
export const fn = {tonic: 0, predominant: 1, dominant: 2, borrowed: 3, chromatic: 4};
export const fnNames = ['tonic', 'predominant', 'dominant', 'borrowed', 'chromatic'];
/** How a note sits against the sounding chord and key. */
export const tone = {none: 0, chord: 1, colour: 2, passing: 3, chromatic: 4};
export const toneNames = ['', 'chord tone', 'colour tone', 'passing or neighbour', 'chromatic'];

const mod12 = n => ((n % 12) + 12) % 12;
const maskOf = pcs => { let m = 0; for (const pc of pcs) m |= 1 << mod12(pc); return m; };
const has = (mask, pc) => (mask >> mod12(pc)) & 1;
const major = [0, 2, 4, 5, 7, 9, 11], minor = [0, 2, 3, 5, 7, 8, 10];
const sharpNumerals = ['I', '♭II', 'II', '♭III', 'III', 'IV', '♯IV', 'V', '♭VI', 'VI', '♭VII', 'VII'];

/** A chord symbol written for reading: `bVII13` as ♭VII13, `V7b9` as V7♭9, `viidim` as vii°, `V_3` as V/3. */
export function romanText(symbol, parsed, key) {
  let text = String(symbol);
  if (parsed?.spelled) {
    // A chord spelled by letter: name its degree in the key instead.
    const degree = mod12(parsed.root - (key?.tonic ?? 0)), q = parsed.quality ?? '';
    const minorish = /^(m(?!aj)|dim|o|h)/.test(q);
    let numeral = sharpNumerals[degree];
    if (minorish) numeral = numeral.toLowerCase();
    text = numeral + (minorish ? q.replace(/^m(?!aj)/, '') : q);
  } else {
    text = text.replace(/^b(?=[IViv])/, '♭').replace(/^s(?=[IViv])/, '♯');
    // A lower-case numeral already says minor.
    text = text.replace(/^([♭♯]?(?:vii|iii|vi|iv|ii|v|i))m(?!aj)/, '$1');
  }
  return text
    .replace(/m7b5|h7?/g, 'ø').replace(/dim7/g, '°7').replace(/dim|(?<=[ivIV])o(?=\d|$)/g, '°')
    .replace(/(?<!su)s(\d+)/g, '♯$1').replace(/b(\d+)/g, '♭$1').replace(/_/, '/');
}

/** The function of a chord in its key: tonic, predominant, dominant, borrowed from the parallel mode, or chromatic. */
export function chordFunction(parsed, key) {
  const tonic = key?.tonic ?? 0, steps = key?.steps?.length ? key.steps : major;
  const scale = maskOf(steps.map(s => s + tonic));
  const degree = mod12(parsed.root - tonic);
  const tones = Object.entries(parsed.tones ?? {}).filter(([d]) => Number(d) <= 7).map(([, s]) => parsed.root + s);
  const third = parsed.tones?.['3'], seventh = parsed.tones?.['7'];
  const dominantShape = third === 4 && (seventh === undefined || seventh === 10);
  if ((degree === 7 || degree === 11) && third === 4) return fn.dominant;     // V and VII with a leading tone, in any mode
  if (tones.every(pc => has(scale, pc))) {
    if (degree === 0 || degree === 3 || degree === 4 || degree === 9) return fn.tonic;
    if (degree === 7 || degree === 11 || degree === 10) return fn.dominant;
    return fn.predominant;
  }
  // Modal interchange: everything in the parallel major or the parallel natural minor.
  for (const mode of [major, minor]) { const parallel = maskOf(mode.map(s => s + tonic)); if (tones.every(pc => has(parallel, pc))) return fn.borrowed; }
  // Anything else, a secondary dominant (a dominant shape on another degree) among them, is chromatic.
  void dominantShape;
  return fn.chromatic;
}

/**
 * Every chord of the piece, in time order, with consecutive repeats in a scene merged.
 * Each knows its numeral, function, the pitch classes of its triad and of its extensions, and the key's scale.
 */
export function chordTimeline(performance, parseChord) {
  const out = [];
  for (const sec of performance.sections) {
    const key = sec.key ?? {tonic: 0, steps: major};
    const scaleMask = maskOf((key.steps?.length ? key.steps : major).map(s => s + key.tonic));
    for (const chord of sec.chords) {
      const last = out.at(-1);
      if (last && last.section === sec.index && last.name === chord.name && Math.abs(last.end - chord.start) < 1e-3) { last.end = chord.end; continue; }
      let parsed = null;
      try { parsed = parseChord(chord.symbol, key); } catch { /* an unknown symbol keeps its name and no numeral */ }
      const root = parsed?.root ?? chord.root ?? 0;
      const tones = parsed?.tones ?? {1: 0, 3: 4, 5: 7};
      const triad = [], colour = [];
      const sus = /sus/.test(parsed?.quality ?? '') && tones['3'] === undefined;
      for (const [degree, semis] of Object.entries(tones)) (Number(degree) <= 5 || (sus && (degree === '9' || degree === '11')) ? triad : colour).push(root + semis);
      out.push({
        start: chord.start, end: chord.end, name: chord.name, symbol: chord.symbol, section: sec.index,
        roman: parsed ? romanText(chord.symbol, parsed, key) : '', fn: parsed ? chordFunction(parsed, key) : fn.chromatic,
        root, bass: parsed?.bass ?? root, triadMask: maskOf(triad), colourMask: maskOf(colour), scaleMask, tonic: key.tonic,
      });
    }
  }
  return out;
}

/** The chord sounding at `t`, by binary search over a chord timeline. */
export function chordAt(chords, t) {
  let lo = 0, hi = chords.length - 1, found = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (chords[mid].start <= t + 1e-4) { found = mid; lo = mid + 1; } else hi = mid - 1; }
  return found < 0 ? (chords.length ? 0 : -1) : found;
}

/**
 * How each pitched note sits against its chord: a chord tone (root, third, fifth), a colour tone
 * (sevenths and extensions), a passing or neighbour note (in the key, moving by step), or chromatic.
 * Returns a byte per event; drums and fields are 0.
 */
export function classifyNotes(performance, chords) {
  const {events, parts} = performance, out = new Uint8Array(events.length);
  if (!chords.length) return out;
  // The previous and next note of the same part, for stepwise motion.
  const lastOf = new Map(), prev = new Int32Array(events.length).fill(-1), next = new Int32Array(events.length).fill(-1);
  events.forEach((e, i) => {
    if (parts[e.part]?.kind !== 'pitched') return;
    const before = lastOf.get(e.part);
    if (before !== undefined && e.t - events[before].t > .02) { prev[i] = before; next[before] = i; }
    else if (before !== undefined) { prev[i] = prev[before]; }
    lastOf.set(e.part, i);
  });
  for (let i = 0; i < events.length; i++) {
    const e = events[i], part = parts[e.part];
    if (part?.kind !== 'pitched' || e.pitch == null) continue;
    const chord = chords[chordAt(chords, e.t)], interval = mod12(e.pitch - chord.root);
    if (has(chord.triadMask, e.pitch)) { out[i] = tone.chord; continue; }
    if (has(chord.colourMask, e.pitch)) { out[i] = tone.colour; continue; }
    const inKey = has(chord.scaleMask, e.pitch);
    const step = j => j >= 0 && Math.abs(events[j].pitch - e.pitch) <= 2 && events[j].pitch !== e.pitch;
    const beat = 60 / Math.max(30, performance.sections[e.section]?.tempo ?? 120);
    const brief = e.d < beat * .75;
    if (inKey && brief && (step(prev[i]) || step(next[i]))) { out[i] = tone.passing; continue; }
    if (inKey && (interval === 2 || interval === 5 || interval === 9 || interval === 10 || interval === 11)) { out[i] = tone.colour; continue; }
    out[i] = inKey ? tone.passing : tone.chromatic;
  }
  return out;
}

/**
 * Repeated melodic ideas: runs of notes whose intervals and rhythm recur, at any transposition.
 * Each occurrence is {part, start, end, low, high, letter, prime}; `prime` marks a transposed return.
 * Hash n-grams of (interval, onset gap in sixteenths), then grow each first occurrence for as long as
 * every return still matches. Cost is near linear in the number of melody notes.
 */
export function findMotifs(performance, {roles = ['melody'], gram = 4, longest = 11, families = 12} = {}) {
  const {events, parts} = performance, found = [];
  let letter = 0;
  for (const part of parts) {
    if (part.hidden || part.kind !== 'pitched' || !roles.includes(part.role)) continue;
    // The part as a single line: of notes struck together, the top one.
    const line = [];
    for (const e of events) {
      if (e.part !== part.index) continue;
      const last = line.at(-1);
      if (last && Math.abs(e.t - last.t) < .03) { if (e.pitch > last.pitch) line[line.length - 1] = e; continue; }
      line.push(e);
    }
    const n = line.length;
    if (n < gram * 2 + 2) continue;
    // Feature i describes the move from note i-1 to note i; a long gap is a phrase break.
    const feature = new Array(n).fill(null);
    for (let i = 1; i < n; i++) {
      const gap = Math.round(((line[i].beat ?? 0) - (line[i - 1].beat ?? 0)) * 4);
      if (gap > 0 && gap <= 8) feature[i] = (line[i].pitch - line[i - 1].pitch) + ':' + gap;
    }
    const keyAt = i => {
      let key = '';
      for (let k = 1; k <= gram; k++) { const f = feature[i + k]; if (f == null) return null; key += f + ' '; }
      return key;
    };
    const buckets = new Map();
    for (let i = 0; i + gram < n; i++) {
      const key = keyAt(i);
      if (key == null || /^(0:\d+ )+$/.test(key)) continue;        // one note repeated is a rhythm, not a melody
      const bucket = buckets.get(key);
      if (bucket) bucket.push(i); else buckets.set(key, [i]);
    }
    const covered = new Uint8Array(n);
    for (let i = 0; i + gram < n && letter < families; i++) {
      if (covered[i]) continue;
      const bucket = buckets.get(keyAt(i));
      if (!bucket || bucket.length < 2) continue;
      let returns = [], end = i + gram;
      for (const j of bucket) if (j > end && !covered[j] && (!returns.length || j > returns.at(-1) + gram)) returns.push(j);
      if (!returns.length) continue;
      let length = gram;
      while (length < longest && i + length + 1 < n && feature[i + length + 1] != null && i + length + 1 < returns[0]
        && returns.every(j => j + length + 1 < n && feature[j + length + 1] === feature[i + length + 1])) length++;
      returns = returns.filter((j, k) => j > i + length && (!k || j > returns[k - 1] + length));
      const name = String.fromCharCode(65 + letter++);
      for (const [k, j] of [i, ...returns].entries()) {
        let low = 127, high = 0;
        for (let m = j; m <= j + length; m++) { covered[m] = 1; low = Math.min(low, line[m].pitch); high = Math.max(high, line[m].pitch); }
        const last = line[j + length];
        found.push({part: part.index, start: line[j].t, end: last.t + last.d, low, high, letter: name, prime: k > 0 && line[j].pitch !== line[i].pitch, first: k === 0});
      }
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** How much is happening, sampled every `step` seconds and smoothed: the sum of note velocities near each moment, 0..1. */
export function energyCurve(performance, step = .25) {
  const {events, parts, seconds} = performance, count = Math.max(2, Math.ceil(seconds / step) + 1);
  const raw = new Float32Array(count), out = new Float32Array(count);
  for (const e of events) {
    const part = parts[e.part];
    if (!part || part.hidden) continue;
    const weight = part.kind === 'kit' ? .55 : part.kind === 'field' ? .3 : 1;
    // A held note keeps contributing, less than its attack.
    const first = Math.max(0, Math.floor(e.t / step)), last = Math.min(count - 1, Math.floor((e.t + Math.min(e.d, 4)) / step));
    raw[first] += e.vel * weight;
    for (let k = first + 1; k <= last; k++) raw[k] += e.vel * weight * .25;
  }
  const radius = Math.max(1, Math.round(1 / step));                // about a second either side
  let max = 1e-6;
  for (let i = 0; i < count; i++) {
    let sum = 0, total = 0;
    for (let k = -radius; k <= radius; k++) { const j = i + k; if (j < 0 || j >= count) continue; const w = radius + 1 - Math.abs(k); sum += raw[j] * w; total += w; }
    out[i] = sum / total; if (out[i] > max) max = out[i];
  }
  for (let i = 0; i < count; i++) out[i] = Math.sqrt(out[i] / max);
  return {step, values: out};
}

/**
 * Drum hits that belong together: a flam is a grace hit just before another on the same drum,
 * and a roll is three or more hits on one drum in quick succession. Returns a flag byte per
 * event (1 grace, 2 in a roll) and the spans of the rolls.
 */
export function drumFigures(performance, {flam = .045, roll = .095} = {}) {
  const {events, parts} = performance, flags = new Uint8Array(events.length), rolls = [];
  const byLane = new Map();
  events.forEach((e, i) => {
    if (parts[e.part]?.kind !== 'kit' || e.lane == null) return;
    const key = e.part + ':' + e.lane, list = byLane.get(key);
    if (list) list.push(i); else byLane.set(key, [i]);
  });
  for (const list of byLane.values()) {
    for (let k = 0; k + 1 < list.length; k++) {
      const a = events[list[k]], b = events[list[k + 1]], gap = b.t - a.t;
      if (gap > .004 && gap < flam && a.vel < b.vel + .05) flags[list[k]] |= 1;
    }
    let run = 0;
    for (let k = 1; k <= list.length; k++) {
      const close = k < list.length && events[list[k]].t - events[list[k - 1]].t < roll;
      if (close) { run++; continue; }
      if (run >= 2) {
        const first = events[list[k - 1 - run]], last = events[list[k - 1]];
        for (let m = k - 1 - run; m < k; m++) flags[list[m]] |= 2;
        rolls.push({part: first.part, lane: first.lane, start: first.t, end: last.t + .02});
      }
      run = 0;
    }
  }
  return {flags, rolls};
}

/** Parts sorted into the lanes they are drawn in, top to bottom. */
export const laneKinds = ['melody', 'harmony', 'bass', 'drums', 'texture'];
export function laneOf(part) {
  if (part.kind === 'kit') return 'drums';
  if (part.kind === 'field') return 'texture';
  if (part.role === 'melody') return 'melody';
  if (part.role === 'bass') return 'bass';
  return 'harmony';
}
