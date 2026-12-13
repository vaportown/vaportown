// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {clamp, mix, pitchAt} from './motion.mjs';
import {drum} from './part-art.mjs';

// Width and opening of the lip outline. The wave engine morphs adjacent
// vowels over a fraction of the note, capping the source duration at 1.2 s.
const lips = {a: [1.31,.65], e: [1.51,.36], i: [1.57,.17], o: [.81,.61], u: [.57,.33], m: [.92,0]};
export function mouth(patch, duration, age, level) {
  const vowels = patch.vowels?.length ? patch.vowels : ['a'];
  const length = Math.max(.0001, (patch.vowelGlide ?? .35) * Math.min(1.2, duration));
  const at = clamp(age / length) * (vowels.length - 1), index = Math.floor(at);
  const a = lips[vowels[index]] ?? lips.a, b = lips[vowels[index + 1]] ?? a;
  const width = mix(a[0], b[0], at - index), height = mix(a[1], b[1], at - index);
  return {width: mix(.93, width, level), height: height * level};
}

// The keyboard, drum pads and two enlarged scores all have the same zero:
// the silver bridge. The approach is measured in played quarter notes.
export const reach = 6;
export const keyEdge = .723;

// A beam must land on its own slice of a shared note, including in the
// middle of a bend. Both the note mesh and the light use this projection.
export function deckMark(stage, note, pitch, pad) {
  const {deck, slots} = stage;
  const slot = slots.get(note);
  const lane = pad >= 0 ? .095*(.58+.39*note.level) : Math.min(.045, deck.width*.63);
  const centre = pad >= 0 ? deck.pads[pad] : deck.at(pitch);
  const shift = slot ? lane*slot.offset*1.38 : 0;
  return {centre: centre+shift, shift, size: slot ? lane*slot.width*1.26 : lane};
}
const black = [false, true, false, true, false, false, true, false, true, false, true, false];
const degree = [0, .5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6];
const natural = pitch => Math.floor(pitch / 12) * 7 + degree[(pitch % 12 + 12) % 12];
function keyboard(low, high, edge) {
  // Leave at least two octaves under a single note. Start and end
  // on a white key so the black keys always straddle a seam.
  const middle = Math.floor((low + high) / 2);
  low = Math.min(Math.floor(low) - 1, middle - 12);
  high = Math.max(Math.ceil(high) + 1, middle + 12);
  if (black[(low % 12 + 12) % 12]) low--;
  if (black[(high % 12 + 12) % 12]) high++;
  const width = edge * 2 / (natural(high) - natural(low) + 1);
  function at(pitch) {
    const i = Math.floor(pitch);
    const pos = mix(natural(i), natural(i + 1), pitch - i);
    return Math.min(edge, Math.max(-edge, -edge + (pos - natural(low) + .5) * width));
  }
  const keys = [];
  for (let pitch = low; pitch <= high; pitch++) {
    const sharp = black[(pitch % 12 + 12) % 12];
    keys.push({x: at(pitch), pitch, sharp, width: width * (sharp ? .59 : 1)});
  }
  keys.sort((a, b) => Number(a.sharp) - Number(b.sharp));
  return {at, keys, width};
}

const pads = [-.931, -.793, .793, .931];
const defaultRange = [48, 72];

// A wet sine multiplied by a second sine yields a pair of sidebands.
// Keep the original pitch underfoot. The wall plots the frequencies
// you hear, including their fractional positions between the keys.
const frequency = pitch => 440 * 2 ** ((pitch - 69) / 12);
const semitone = hz => 69 + 12 * Math.log2(Math.abs(hz) / 440);
const floorHz = 16, ceilingHz = 20000;
export function sidebands(pitch, hz) {
  const f = frequency(pitch);
  return [Math.abs(f - hz), f + hz].map(n => n >= floorHz && n <= ceilingHz ? semitone(n) : null);
}

// Clip the signed difference before taking its absolute value. A single
// segment can cross both edges of the gap around zero between two samples.
function audible(a, b, emit) {
  for (const sign of a < b ? [-1, 1] : [1, -1]) {
    const low = Math.max(Math.min(a, b), sign < 0 ? -ceilingHz : floorHz);
    const high = Math.min(Math.max(a, b), sign < 0 ? -floorHz : ceilingHz);
    if (low <= high) emit(a < b ? low : high, a < b ? high : low);
  }
}

export function wallPitches(voice, pitch, fx) {
  return voice.part.inst === 'sine' && fx.ring >= .75 ? sidebands(pitch, fx.ringHz) : [pitch];
}

export function wallTraces(bar, fx) {
  const pitches = wallPitches(bar.voice, bar.pitch, fx);
  if (pitches.length === 1) return [bar];
  if (!bar.curve?.length) return pitches.flatMap((pitch, band) => pitch == null ? [] : [{...bar, pitch, band}]);
  const traces = [];
  for (const [band, sign] of [-1, 1].entries()) {
    let t = Math.max(0, bar.start), a = frequency(bar.pitch) + sign * fx.ringHz, trace;
    for (const point of bar.curve) {
      const b = frequency(point.pitch) + sign * (point.ringHz ?? fx.ringHz);
      audible(a, b, (first, last) => {
        if (first === last && a !== b) return;
        const from = first === a ? t : mix(t, point.offset, (first-a)/(b-a));
        const to = last === b ? point.offset : mix(t, point.offset, (last-a)/(b-a));
        if (to <= from) return;
        if (trace?.curve.at(-1).offset !== from) {
          trace = {...bar, band, from, pitch: semitone(first), curve: []};
          traces.push(trace);
        }
        trace.curve.push({offset: to, pitch: semitone(last)});
      });
      a = b;
      t = point.offset;
    }
  }
  return traces;
}

// Split a chord's unisons at their original onset. A neighbouring part
// releasing early must not move the rest of a held note across the key.
function unisons(voices) {
  const groups = new Map(), slots = new WeakMap();
  for (const {part, notes} of voices) for (const note of notes) {
    const key = part.kind === 'kit' ? -1 - drum(note.lane) : (note.pitch ?? 60) + 128;
    if (!groups.has(key)) groups.set(key, new Map());
    const attacks = groups.get(key), prior = attacks.get(note.t);
    if (!prior) attacks.set(note.t, note);
    else if (Array.isArray(prior)) prior.push(note);
    else attacks.set(note.t, [prior, note]);
  }
  for (const group of groups.values()) for (const notes of group.values()) {
    if (!Array.isArray(notes)) continue;
    notes.forEach((note, i) => slots.set(note, {offset: (i+.5)/notes.length-.5, width: 1/notes.length}));
  }
  return slots;
}

// Fixed ranges over the song prevent a modulation or an octave jump from
// silently remapping a pitch. Walls magnify one instrument at a time.
export function scoreStage(song) {
  const bounds = new Map(), ranges = [];
  for (const {index, notes, part, tables, patches} of song.voices) {
    if (part.kind === 'kit' || !notes.length) continue;
    let lo = Infinity, hi = -Infinity, bottom = Infinity, top = -Infinity;
    for (const note of notes) {
      lo = Math.min(lo, note.pitch);
      hi = Math.max(hi, note.pitch);
      if (part.inst === 'sine') {
        // A patch belongs to the written note. Inserts follow the playhead,
        // including when lag carries the attack or sustain into a new scene.
        const first = song.sceneAt(note.t).index, end = note.t + note.d;
        for (let i = first; i < tables.length && song.sections[i].start < end; i++) {
          const ring = tables[i].get('ring')?.ramp;
          if (!ring?.[0]?.some(v => v >= 75)) continue;
          const patch = patches[note.section];
          const glide = patch.glide ? note.glideFrom ?? note.pitch : note.pitch;
          const vib = Math.abs(patch.vib ?? 0)*.01, bend = patch.bend ?? 0;
          const low = frequency(Math.min(note.pitch, glide) + Math.min(0, bend) - vib);
          const high = frequency(Math.max(note.pitch, glide) + Math.max(0, bend) + vib);
          const carrier = (ring[1] ?? [317]).map(hz => Math.min(12000, Math.max(0, hz)));
          const min = Math.min(...carrier), max = Math.max(...carrier);
          const include = (a, b) => {
            bottom = Math.min(bottom, semitone(a), semitone(b));
            top = Math.max(top, semitone(a), semitone(b));
          };
          audible(low - max, high - min, include);
          audible(low + min, high + max, include);
        }
      }
    }
    if (!Number.isFinite(lo + hi)) continue;
    const range = [Math.max(-12, lo), Math.min(144, hi)];
    ranges.push(range);
    bounds.set(index, keyboard(Math.min(range[0], bottom), Math.max(range[1], top), 1));
  }
  const [lo, hi] = ranges.length ? [Math.min(...ranges.map(r => r[0])), Math.max(...ranges.map(r => r[1]))] : defaultRange;
  const deck = keyboard(lo, hi, keyEdge);
  deck.pads = pads;
  const kit = {keys: [], pads: [-.75, -.25, .25, .75], width: .5};
  const slots = unisons(song.voices);
  return {deck, slots, forPart: i => bounds.get(i) ?? kit};
}

export function timbre(patch) {
  if (patch.engine === 'fm') return 4;
  return {sine: 0, tri: 1, saw: 2, pulse: 3}[patch.osc?.[0]?.wave] ?? 5;
}

// Instruments being featured stay on their own walls through a pan sweep.
// When there is one soloist, give the opposite wall to the accompaniment.
export function wallParts(places) {
  const playing = places.filter(p => !p.trailing);
  if (!playing.length) return [];
  const lead = playing[0], second = playing[1]?.primary ? playing[1]
    : playing.find(p => p.icon.bass && !lead.icon.bass)
    ?? playing.find(p => p !== lead && !p.icon.drum) ?? playing[1];
  return [lead, second].filter(Boolean).map(p => p.player.voice.index);
}

// Each instrument carries a short section of its own roll. The middle
// of the strip is the very same beat as the strike line below. A held
// note extends across it, including one held from the previous scene.
export function measures(stage, song, frame, places, aspect, motion) {
  if (!motion || frame.tail > 0) return [];
  const main = places.filter(p => p.primary);
  const seats = Math.max(1, places.filter(p => !p.primary && !p.counter && !p.trailing).length);
  const result = new Map();
  for (const p of places) {
    if (p.visibility <= .012) continue;
    const {voice} = p.player, {primary, counter} = p;
    const span = primary ? 4 : 2;
    const width = primary ? Math.min(.54, aspect*.79/main.length, p.size*2.33)
      : counter ? Math.min(.244, aspect*.23)
      : p.trailing ? p.size*1.73 : Math.min(.152, aspect*.77/seats);
    const w = Math.min(width, Math.max(.001, .972*aspect - 2*Math.abs(p.u)));
    const h = primary ? Math.min(.079, w*.225) : counter ? w*.211 : Math.min(.028,w*.5);
    const y = primary ? Math.min(.265, p.y + .706*p.size + h*.58) : p.y+.68*p.size+h*.65;
    result.set(voice.index, {place:p, span, w, h, y, marks:[]});
  }
  for (const row of song.window(frame,2,2)) {
    const {voice, note, pitch, start, end} = row;
    const strip = result.get(voice.index);
    if (!strip) continue;
    const {span} = strip;
    const x0 = Math.max(-.5,start/span), x1 = Math.min(.5,end/span);
    if (x0 >= x1) continue;
    const ruler = stage.forPart(voice.index);
    const y = note.lane ? ruler.pads[drum(note.lane)] : ruler.at(pitch);
    strip.marks.push({x0,x1,y,note,active:start<=0 && end>0});
  }
  return [...result.values()].filter(s => !s.place.trailing || s.marks.some(mark => mark.active));
}

export function phrases(song, frame, motion) {
  if (!motion) return [];
  const delay = Math.max(.001, Math.min(2.9, frame.buses.echo.beats * frame.spb));
  const taps = 3, past = frame.beat - song.beatAt(frame.t - taps * delay);
  const rows = song.window(frame, Math.max(0, past), reach);
  const bars = [], echoes = [];
  for (const row of rows) {
    const {note, voice, index, start, end, pitch, fx} = row;
    const kit = voice.part.kind === 'kit', patch = voice.patches[note.section];
    const level = note.level;
    const target = note.pitch ?? 60;
    const bar = {voice, note, index, fx, start: kit ? start - .083 : start, end: kit ? start + .083 : end, pitch, target, level,
      pad: kit ? drum(note.lane) : -1, ring: !!note.ring, wave: timbre(patch), patch};
    if (bar.end > 0) bars.push(bar);
    if (kit || note.delay < .035) continue;
    for (let tap = 1; tap <= taps; tap++) {
      const time = song.beatAt(note.t + tap * delay) - frame.beat;
      if (time > reach) break;
      const gain = note.delay * Math.min(.95, clamp(frame.buses.echo.fb / 100)) ** (tap - 1);
      if (gain < .035) break;
      if (time >= 0) echoes.push({...bar, start: time, end: time + .106, pitch: target, level: gain,
        echo: (frame.buses.echo.ping ?? true) ? (tap % 2 ? -1 : 1) : note.pan});
    }
  }
  // Match the voice's portamento, bend and vibrato, including through a
  // tempo change. Share the curve between the wall and the floor.
  const budget = Math.max(1, Math.min(24, Math.floor(4096/Math.max(1,bars.length))));
  for (const bar of bars) {
    const {patch, note, start, end} = bar;
    const glide = note.glideFrom != null && !!patch.glide;
    const sec = bar.voice.part.inst === 'sine' && song.sceneAt(Math.max(frame.t, note.t));
    const ring = sec && bar.voice.tables[sec.index].get('ring');
    const sweep = ring && ring.ramp[1]?.length > 1;
    if (bar.pad >= 0 || !(glide || patch.bend || patch.vib || sweep)) continue;
    const lo = Math.max(0, start), hi = Math.min(reach, end);
    const steps = Math.min(budget, 8+Math.floor(6*(hi-lo)));
    bar.curve = [];
    for (let i = 1; i <= steps; i++) {
      const offset = mix(lo, hi, (i/steps)**(glide ? 2 : 1));
      const age = song.timeAt(frame.beat + offset) - note.t;
      const point = {offset, pitch: pitchAt(note, patch, Math.max(0,age))};
      if (sweep) {
        const t = note.t + age;
        const u = ring.scope === 'scene' ? (t - sec.start) / (sec.end - sec.start) : t / song.seconds;
        point.ringHz = Math.min(12000, Math.max(0, mix(...ring.ramp[1], clamp(u))));
      }
      bar.curve.push(point);
    }
  }
  return [...echoes, ...bars];
}
