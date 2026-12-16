// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {asLines} from './text.mjs';

// The key beside the drum rows and the live score use the same short names.
export const drumName = {k: 'Kick', s: 'Snare', c: 'Clap', r: 'Rim', h: 'Hat', o: 'Open', p: 'Pedal', cr: 'Crash', rd: 'Ride', rb: 'Bell', ht: 'Tom↑', mt: 'Tom', lt: 'Tom↓',
  sh: 'Shakr', tb: 'Tamb', cb: 'Cowbl', cl: 'Clave', wb: 'Block', tr: 'Tri', cgh: 'Conga', cgl: 'Cnga↓', bgh: 'Bongo', bgl: 'Bngo↓', gu: 'Guiro', sn: 'Snap', tk: 'Taiko',
  rise: 'Riser', fall: 'Down', rev: 'Rev', imp: 'Impct', nz: 'Noise'};

// Preserve the spelling of each step so that one moving mark can follow the written rhythm.
// Unknown notation stays visible in full and simply has no step cursor.
const pitchedToken = /[.\-]|[udbsagpnq]*(?:[A-G][bs]?-?\d|[1-9xXoDU])(?:\+[udbsagpnq]*(?:[A-G][bs]?-?\d|[1-9xXoDU]))*/gy;
const drumToken = /[.\-xXo1-9rtf]/gy;

export function clipBars(text, kit) {
  const frame = !kit && /^[KRV]/.test(text) ? text[0] : '';
  const bars = text.slice(frame.length).split(',').map(raw => {
    const groups = raw.split('_');
    const tokens = [];
    let offset = 0;
    for (const [g, group] of groups.entries()) {
      const matcher = kit ? drumToken : pitchedToken;
      matcher.lastIndex = 0;
      const steps = [...group.matchAll(matcher)];
      if (steps.reduce((count, match) => count + match[0].length, 0) !== group.length) return {raw, tokens: []};
      for (const [s, match] of steps.entries()) {
        tokens.push({from: offset + match.index, to: offset + match.index + match[0].length,
          at: (g + s / steps.length) / groups.length, end: (g + (s + 1) / steps.length) / groups.length});
      }
      offset += group.length + 1;
    }
    return {raw, tokens};
  });
  return {frame, bars};
}

// Swing displaces the midpoint of each pair. Undo it to read the printed grid under the transport.
export function writtenBar(now, section, track) {
  const beat = Math.max(0, (now - section.start) * section.tempo / 60);
  const swing = track.swing.amount / 100;
  const unit = track.swing.grid === 8 ? 1 : .5;
  const pair = Math.floor(beat / unit), phase = beat / unit - pair;
  const straight = swing === .5 || track.meter[1] === 8 ? beat
    : (pair + (phase < swing ? .5 * phase / swing : .5 + .5 * (phase - swing) / (1 - swing))) * unit;
  const bars = Math.min(section.bars - 1e-8, straight / section.beatsPerBar);
  return {bar: Math.floor(bars), phase: bars % 1};
}

// A delayed chord tone can ring into the next syllable. Keep the pitches
// associated with the latest written attack under that word in the score.
export function sungChord(notes, part) {
  let word = '', beat = -Infinity;
  const pitches = new Set();
  for (const e of notes) {
    if (e.part !== part || !e.word || e.beat < beat) continue;
    if (e.beat !== beat) {
      pitches.clear();
      word = e.word; beat = e.beat;
    }
    pitches.add(e.pitch);
  }
  return {word, pitches};
}

// Preview a strummed chord once, at its first note. Keep the individual
// intervals for playback, as a wide strum can leave gaps between notes.
export function lyricLines({parts, events}) {
  const voices = new Map();
  for (const e of events) {
    if (!e.word || parts[e.part].hidden) continue;
    if (!voices.has(e.part)) voices.set(e.part, {part: e.part, notes: [], until: [], beats: new Map()});
    const {notes, until, beats} = voices.get(e.part);
    notes.push(e);
    // Events arrive in time order. Once this end has passed, every note
    // before it has ended too, so a seek can stop looking backwards.
    until.push(Math.max(until.at(-1) ?? 0, e.t + e.d));
    if (!beats.has(e.beat)) beats.set(e.beat, e);
  }
  return [...voices.values()].map(({part, notes, until, beats}) => ({part, notes, until, cues: [...beats.values()]}));
}

function firstAfter(notes, now) {
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (notes[mid].t <= now) lo = mid + 1; else hi = mid;
  }
  return lo;
}

function currentLyric({notes, until}, now) {
  let current;
  for (let i = firstAfter(notes, now) - 1; i >= 0 && until[i] > now; i--) {
    const e = notes[i];
    if (e.t + e.d > now && (!current || e.beat >= current.beat)) current = e;
  }
  return current;
}

// Seek straight to each voice's current word. A few upcoming attacks suffice
// even for the fastest subdivisions. Give sounding notes first choice of space.
export function lyricWindow(lines, now, focus) {
  const visible = [];
  for (const line of lines) {
    if (focus != null && focus >= 0 && line.part !== focus) continue;
    const {cues} = line, current = currentLyric(line, now);
    if (current) visible.push(current);
    const lo = firstAfter(cues, now);
    for (let i = lo; i < lo + 3 && i < cues.length && cues[i].t <= now + 1.25; i++) visible.push(cues[i]);
  }
  return visible.sort((a, b) => a.t - b.t || a.part - b.part);
}

// In score view, reserve the playhead for the words in progress. Fill the
// remaining row from the timeline, jumping past the width of each label by
// binary search even when the entire performance is in view.
export function scoreLyrics(lines, now, focus, {plotL, plotR}, {x0, pps}, advance) {
  const voices = focus != null && focus >= 0 ? lines.filter(line => line.part === focus) : lines;
  const labels = [];
  let width = 0, letters = 0;
  for (const line of voices) {
    const cue = currentLyric(line, now);
    if (!cue) continue;
    const w = cue.word.length * advance + 9;
    if (width + w > plotR - plotL || letters + cue.word.length > 256) continue;
    labels.push({cue, x: width, w, current: true});
    width += w + 3;
    letters += cue.word.length;
    if (labels.length === 8) break;
  }
  const count = labels.length, start = Math.max(plotL, Math.min(plotR - width, x0 + 4));
  for (const label of labels) label.x += start;
  function fill(from, to) {
    while (from + advance + 9 <= to && letters < 256) {
      let cue;
      const t = now + (from - x0) / pps;
      for (const {cues} of voices) {
        let i = firstAfter(cues, t);
        const first = cues[i];
        if (!first) continue;
        for (let j = 0; j < count; j++) {
          const sung = labels[j].cue;
          if (first.part === sung.part && first.beat === sung.beat) { i++; break; }
        }
        if (cues[i] && (!cue || cues[i].t < cue.t)) cue = cues[i];
      }
      if (!cue) break;
      const x = x0 + (cue.t - now) * pps, w = cue.word.length * advance + 9;
      if (x + w > to || letters + cue.word.length > 256) break;
      labels.push({cue, x, w, current: false});
      from = x + w + 3;
      letters += cue.word.length;
    }
  }
  fill(start + width, plotR);
  fill(plotL, start - 3);
  return labels;
}

// Keep the caption next to the note head. Stack simultaneous words if they
// share a key, and leave a preview out if it would obscure another caption.
export function placeLyrics(cues, now, project, bounds, reserved) {
  const placed = [], free = bounds.right - bounds.left;
  if (free < 40) return placed;
  const overlaps = (a, b) => a.left < b.right + 3 && a.right + 3 > b.left && a.top < b.bottom + 3 && a.bottom + 3 > b.top;
  nextCue: for (const cue of cues) {
    if (placed.length === 8) break;
    const current = cue.t <= now, [x, y] = project(cue.pitch, Math.max(0, cue.t - now));
    if (x < bounds.left || x > bounds.right) continue;
    const width = Math.min(free, cue.word.length * 8 + 12);
    // A scene change can fill the space above a pair of close notes on a
    // phone. Try the two sides of the note before moving a word up a row.
    const anchors = current ? [x - width / 2, x + 10, x - width - 10] : [x - width / 2];
    for (let row = 0; row < (current ? 3 : 1); row++) {
      const top = Math.round(y) - 26 - row * 24;
      if (top < bounds.top) break;
      if (top + 20 > bounds.bottom) continue;
      for (const anchor of anchors) {
        const left = Math.max(bounds.left, Math.min(bounds.right - width, Math.round(anchor)));
        const box = {cue, current, left, right: left + width, top, bottom: top + 20};
        if (reserved.some(r => overlaps(box, r)) || placed.some(r => overlaps(box, r))) continue;
        placed.push(box);
        continue nextCue;
      }
    }
  }
  return placed;
}

// Diff individual clauses in a scene so changing a single part doesn't paint every line as edited.
export function scoreEdits(before, after) {
  const stanzas = text => new Map(text.split('/').filter(Boolean).map(line => {
    const key = /^v\d+(?:\.|$)/.test(line) ? '$title' : line.split(/[:=]/, 1)[0];
    return [key, line];
  }));
  const old = stanzas(before), next = stanzas(after), edits = [];
  for (const key of new Set([...next.keys(), ...old.keys()])) {
    const a = old.get(key), b = next.get(key);
    if (a === b) continue;
    const left = a ? asLines(a).split('\n') : [], right = b ? asLines(b).split('\n') : [];
    let start = 0, end = 0;
    while (start < left.length && start < right.length && left[start] === right[start]) start++;
    while (end < left.length - start && end < right.length - start && left[left.length - 1 - end] === right[right.length - 1 - end]) end++;
    for (const [sign, lines] of [['−', left], ['+', right]]) {
      for (const line of lines.slice(start, lines.length - end)) edits.push({sign, line, scope: key});
    }
  }
  return edits;
}

// Hidden kit events are emitted solely by the written transition. Ordinary kits also
// perform the fill/build; label their actual hits as kit activity during that cue.
export function transitionCues(performance, index, sounding) {
  const cues = new Map();
  const ensure = i => {
    if (!cues.has(i)) cues.set(i, {index: i, value: performance.sections[i].into, effects: new Set(), kit: new Set()});
    return cues.get(i);
  };
  const current = performance.sections[index];
  if (current.into && current.into !== 'none') ensure(index);
  for (const event of sounding) {
    const section = performance.sections[event.section], part = performance.parts[event.part];
    if (!event.lane || !section?.into || section.into === 'none') continue;
    if (part.hidden) {
      ensure(event.section).effects.add(event.lane);
      continue;
    }
    if (part.kind !== 'kit') continue;
    const beat = 60 / section.tempo;
    const onDownbeat = event.t === section.end;
    const during = section.into.split('.').some(word => {
      if (onDownbeat) return /^(?:fill|build\d*|crash|drop)$/.test(word);
      if (word === 'fill') return event.t >= section.end - 2 * beat - .003;
      if (!/^build\d*$/.test(word)) return false;
      const bars = Math.min(section.bars, 8, Math.max(1, Number(word.slice(5)) || 1));
      return event.t >= section.end - bars * section.beatsPerBar * beat;
    });
    if (during) ensure(event.section).kit.add(event.lane);
  }
  return [...cues.values()];
}
