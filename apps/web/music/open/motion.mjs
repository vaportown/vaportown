// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {closed, opened, partColours} from './part-art.mjs';

export const tau = Math.PI * 2;
export const clamp = x => Math.max(0, Math.min(1, x));
export const mix = (a, b, f) => a + (b - a) * f;
export function smooth(a, b, x) {
  const f = clamp((x - a) / (b - a));
  return f * f * (3 - 2 * f);
}

// A random-access picture of the mix. The transport, a seek, and an offline
// frame all ask the same question. Nothing here integrates the previous frame.
function through(list, t) {
  let lo = 0, hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (list[mid].t <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function readHead(sec, now) {
  const words = sec.into?.split('.') ?? [];
  const x = clamp((now - sec.start) / (sec.end - sec.start));
  const fade = words.includes('fade') ? clamp(2 - 2 * x) : 1;
  const length = Math.min(60 / sec.tempo, sec.end - sec.start), begin = sec.end - length;
  if (now < begin || now >= sec.end || !words.length) return {t: now, fade, brake: 0, chop: 0, cut: false};
  // The mixer's tape edits address the last beat, including the effect returns.
  const u = (now - begin) / length, brake = words.includes('brake') ? u : 0;
  const chop = words.map(word => /^chop(\d*)$/.exec(word)).find(Boolean);
  const repeats = chop ? Math.min(32, Math.max(2, Number(chop[1] || 4))) : 1;
  const head = u * (1 - .5 * brake), cut = u >= .5 && words.includes('cut');
  const t = chop || brake ? begin + (head % (1 / repeats)) * length : now;
  return {t, cut, brake, chop: Math.floor(head * repeats), fade: cut ? 0 : fade * clamp((1 - brake) * 4)};
}

function recover(since, length) {
  if (since < 0 || since >= length) return 0;
  const x = (since - .004) / Math.max(.001, length - .004);
  return Math.min(1, since / .004) * (.5 + .5 * Math.cos(Math.PI * clamp((x - .08) / .92)));
}

function controls(table, {x: progress, total, beat, spb, sec, sinceKick}) {
  const value = (key, argument = 0, fallback = 0) => {
    const entry = table.get(key), ramp = entry?.ramp[argument];
    if (!ramp?.length) return fallback;
    return ramp.length === 1 ? ramp[0] : mix(ramp[0], ramp[1], entry.scope === 'scene' ? progress : total);
  };
  const amount = name => clamp(value(name) / 100);
  const send = name => Math.min(1.5, Math.max(0, value(name) / 100));
  const hz = (name, fallback) => Math.min(12000, Math.max(0, value(name, 1, fallback)));
  const apanDepth = amount('apan'), duckDepth = amount('duck');
  const tremDepth = amount('trem'), tremRate = table.has('trem') ? (value('trem', 1) || 8) / 4 : 0;
  const stutRate = Math.max(0, value('stut') / 4), stutDepth = stutRate ? clamp(value('stut', 1, 100) / 100) : 0;
  const autopan = apanDepth * Math.sin(tau * beat / ((value('apan', 1) || 2) * sec.beatsPerBar));
  const trem = tremDepth * (.5 - .5 * Math.cos(tau * beat * tremRate));
  const stutter = (stutRate * beat) % 1 >= .5 ? stutDepth : 0;
  const division = value('duck', 1), grid = division ? 4 / division : 0;
  const length = Math.max(.1, spb * .8);
  const since = grid ? (beat % grid) * spb : sinceKick;
  const duck = duckDepth * .88 * recover(since, grid ? Math.min(length, grid * spb * .95) : length);
  const volume = Math.min(2, 10 ** (value('vol') / 20));
  return {
    level: volume * (1 - trem) * (1 - stutter) * (1 - duck), volume, duck, trem, stutter,
    tremDepth, tremRate, stutDepth, stutRate, duckDepth, apanDepth,
    dip: duck * smooth(0, .045, since),
    pan: Math.min(1, Math.max(-1, value('pan') / 100 + autopan)), width: 2 * clamp(value('wide', 0, 100) / 200),
    lowPass: closed(value('lp')), highPass: opened(value('hp')), resonance: clamp(value('lp', 1) / 100),
    bass: clamp((value('lo') + 24) / 48) * 2 - 1, mid: clamp((value('mid') + 24) / 48) * 2 - 1,
    treble: clamp((value('hi') + value('tone') * .08 + 24) / 48) * 2 - 1,
    ring: amount('ring'), ringHz: hz('ring', 317), drive: amount('drive'), fold: amount('fold'),
    crush: amount('crush'), dispersion: amount('disp'), frequency: hz('disp', 510),
    compression: amount('comp'), lift: amount('lift'), chorus: amount('cho'), phaser: amount('pha'),
    flanger: amount('fla'), rotary: amount('rotary'), wow: amount('wow'),
    delay: send('dly'), room: send('rev'), cloud: send('grain'),
  };
}

export function pitchAt(e, patch, age) {
  let pitch = e.pitch ?? 60;
  if (e.glideFrom != null && patch.glide) {
    const start = 2 ** ((e.glideFrom - pitch) / 12);
    pitch += 12 * Math.log2(mix(1, start, Math.exp(-3 * age / patch.glide)));
  }
  if (patch.bend) pitch += patch.bend * smooth(.5, 1, age / Math.max(.001, e.d));
  if (patch.vib) pitch += .01 * patch.vib * Math.sin(age * tau * (patch.vibRate ?? 5)) * clamp((age - (patch.vibDelay ?? 0)) / .3);
  return pitch;
}

// The score is sorted by played onset. Index end beats in a Fenwick tree
// of prefix maxima, so a single sustained chord behind many short notes
// does not force a scan of every intervening strike on each frame.
function noteWindow(notes) {
  // latest[i] covers the last (i & -i) notes of the first i entries.
  const latest = new Float64Array(notes.length + 1);
  for (let i = 1; i <= notes.length; i++) {
    latest[i] = Math.max(latest[i], notes[i - 1].end);
    const parent = i + (i & -i);
    if (parent <= notes.length) latest[parent] = Math.max(latest[parent], latest[i]);
  }
  return (frame, pastBeats = 0, aheadBeats = 0) => {
    if (!frame) return [];
    const {beat, t} = frame, lo = beat - pastBeats, hi = beat + aheadBeats;
    const past = [], future = [];
    let right = through(notes, beat), left = right;
    // Keep the 2,048 closest attacks in dense scores. A strike at the
    // playhead goes first and a played note wins a tie with an incoming one.
    while (past.length + future.length < 2048) {
      while (left && notes[left - 1].end < lo) left -= latest[left] < lo ? (left & -left) : 1;
      const a = notes[left - 1], b = notes[right];
      const incoming = b && b.t <= hi && (!a || b.t - beat < beat - a.t);
      if (!a && !incoming) break;
      const {voice, index, t: start, end, fx} = incoming ? notes[right++] : notes[--left];
      const note = voice.notes[index];
      const pitch = pitchAt(note, voice.patches[note.section], Math.max(0, t - note.t));
      (incoming ? future : past).push({note, voice, index, start: start - beat, end: end - beat, pitch, fx});
    }
    return past.reverse().concat(future);
  };
}

// A lamp can flash on the sample. A body takes time to change direction.
// A smooth impulse peaks at 68 ms and returns to rest on its own.
// Sampling it from each attack keeps jumps and seeks identical.
function spring(age) {
  if (age < 0 || age > .6) return 0;
  const x = age / .068;
  return x * x * Math.exp(2 - 2 * x);
}

function voiceAt(voice, frame) {
  const {t, sec, spb, buses} = frame;
  const {part, notes, until, patches, tables} = voice;
  const fx = controls(tables[sec.index], frame);
  const end = through(notes, t), latest = notes[end - 1];
  const pitch = latest ? pitchAt(latest, patches[latest.section], t - latest.t) : part.center ?? 60;
  let attack = 0, level = 0, room = 0, echo = 0, echoSide = 0;
  let bounce = 0, body = 0, height = 0, weight = 0;
  const delay = Math.max(.001, Math.min(2.9, buses.echo.beats * spb));
  const strikes = [];
  // Prefix maxima keep a chord or a long bed alive across any number of
  // shorter attacks. Never assume a limit on the number of notes per beat.
  for (let j = end - 1; j >= 0 && until[j] >= t; j--) {
    const e = notes[j], age = t - e.t, patch = patches[e.section];
    const kit = part.kind === 'kit', duration = kit ? .035 : e.d;
    const env = patch.aenv ?? patch.env;
    const release = kit ? (e.lane === 'k' ? .11 : .06) : e.ring ? .45 : Math.max(.08, env?.r ?? patch.release ?? .16);
    const key = Math.min(1, (age + .015) / Math.max(.012, env?.a ?? 0));
    const sustain = mix(1, env?.s ?? 1, smooth(0, Math.max(.01, env?.d ?? 0), age - (env?.a ?? 0)));
    const held = key * sustain * Math.exp(-3 * Math.max(0, age - duration) / release);
    const hit = Math.exp(-age / (kit ? .064 : .095));
    const vel = (e.vel ?? .7) ** (1 - .44 * fx.compression);
    attack = Math.max(attack, vel * hit);
    level = Math.max(level, vel * held);
    const push = vel * spring(age);
    const support = vel * held * smooth(0, .09, age);
    const notePitch = pitchAt(e, patch, age);
    bounce = Math.max(bounce, push);
    body = Math.max(body, support);
    height += (notePitch - (part.center ?? 60)) * (push + support);
    weight += push + support;
    const wet = age - buses.space.pre / 1000;
    room = Math.max(room, e.room * smooth(0, .055, wet) * Math.exp(-4 * Math.max(0, wet - duration) / (buses.space.decay / 10)));
    const repeat = Math.floor(age / delay);
    if (repeat > 0) {
      const tap = e.delay * Math.min(.95, clamp(buses.echo.fb / 100)) ** (repeat - 1) * Math.exp(-(age - repeat * delay) / .07);
      if (tap > echo) {
        echo = tap;
        echoSide = (buses.echo.ping ?? true) ? (repeat % 2 ? -1 : 1) : e.pan;
      }
    }
    if (age < .48 || held > .02) strikes.push({age, vel, hit, held, lane: e.lane, pitch: notePitch, index: j, cloud: e.cloud});
  }
  const power = fx.level * (1 + .25 * fx.lift);
  return {voice, fx, pitch, strikes, patch: patches[sec.index], room, echo, echoSide,
    bounce: clamp(bounce * fx.volume), body: clamp((.65 * body + .68 * bounce) * fx.volume),
    height: Math.tanh(height / (11 * (1 + weight))),
    onset: attack * power, energy: clamp((.66 * level + .54 * attack) * power + .6 * echo + .45 * room)};
}

// describeBuses reports the written values. Apply the mixer's bounds before
// sizing particle bursts or projecting a return into the scene.
function busLevels({space, cloud, echo, master}) {
  const limit = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  return {
    space: {...space, size: limit(space.size, 5, 120), decay: limit(space.decay, 1.5, 300), pre: limit(space.pre, 0, 240)},
    cloud: {
      dens: limit(cloud?.dens ?? 55, 1, 100),
      spread: limit(cloud?.spread ?? 80, 0, 100),
      pitch: limit(cloud?.pitch ?? 0, -48, 48),
    },
    master: {...master, recover: master.recover == null ? null : limit(master.recover, 45, 1600)},
    echo,
  };
}

// Use the player's engine as a port so the timeline can also be exercised
// with the installed package in Node, without a canvas or an audio context.
export function arrange(performance, {effectTables, describeBuses, shapePatch, engines}) {
  const {track, parts, events, sections, seconds} = performance;
  const tables = effectTables(performance), colours = partColours(parts), buses = busLevels(describeBuses(track));
  const beats = sections.map(s => ({t: s.start, section: s}));
  const kick = events.filter(e => e.lane === 'k' && !parts[e.part].hidden);
  const back = [], cymbals = [], effects = [], notes = [];
  const sceneAt = t => beats[Math.max(0, through(beats, t) - 1)]?.section;
  const beatIn = (sec, t) => sec.startBeat + (t - sec.start) / (60 / sec.tempo);
  const beatAt = t => sections.length ? beatIn(sceneAt(t), t) : 0;
  const timeline = sections.map(section => ({t: section.startBeat, section}));
  function timeAt(beat) {
    const sec = timeline[Math.max(0, through(timeline, beat) - 1)]?.section;
    return sec ? sec.start + (beat - sec.startBeat) * (60 / sec.tempo) : 0;
  }
  function timing(t, sec) {
    return {sec, spb: 60 / sec.tempo, beat: beatIn(sec, t),
      sinceKick: t - (kick[through(kick, t) - 1]?.t ?? -Infinity),
      x: clamp((t - sec.start) / (sec.end - sec.start)), total: clamp(t / Math.max(seconds, .001))};
  }
  const cast = parts.map((part, index) => ({
    part, index, colour: colours[index], tables: tables[index], notes: [], until: [],
    ink: pigment(colours[index]),
    patches: sections.map(sec => {
      const patch = shapePatch(part.inst, [...part.params, ...Object.entries(sec.params[part.id] ?? {})]);
      return {...engines[patch?.engine]?.defaults, ...patch};
    }),
  }));
  // A dense drum pattern often has one set of controls for the whole
  // scene. Share it across attacks unless a ramp or the beat changes it.
  const fixed = new Map();
  for (const e of events) {
    const v = cast[e.part];
    if (v.part.hidden || ['rise', 'rev', 'fall', 'imp', 'nz'].includes(e.lane)) effects.push(e);
    if (v.part.hidden) continue;
    if (['s', 'sn', 'c', 'r', 'cl'].includes(e.lane)) back.push(e);
    else if (e.lane && e.lane !== 'k') cymbals.push(e);
    // A send belongs to the sound entering the bus. The next scene can
    // change every knob while an earlier note's returns are still audible.
    // Use the played time here, including any lag across the scene boundary.
    const time = timing(e.t, sceneAt(e.t)), table = v.tables[time.sec.index];
    if (!fixed.has(table)) {
      const moving = ['trem', 'stut', 'apan', 'duck'].some(key => table.has(key))
        || [...table.values()].some(({ramp}) => ramp.some(arg => arg?.length > 1));
      fixed.set(table, moving ? null : controls(table, time));
    }
    const fx = fixed.get(table) ?? controls(table, time);
    const gain = fx.level * (e.vel ?? .7) ** (1 - .44 * fx.compression);
    notes.push({voice: v, index: v.notes.length, t: time.beat, end: beatAt(e.t + e.d), fx});
    const level = clamp((e.vel ?? .7) ** (1 - fx.compression * .44) * fx.volume);
    v.notes.push({...e, level, delay: gain * fx.delay, room: gain * fx.room, pan: fx.pan, cloud: fx.cloud});
    const echoSpan = 4 * Math.min(2.9, buses.echo.beats * time.spb);
    const patch = v.patches[e.section];
    const span = Math.max(.65, Math.min(9, buses.space.decay / 10), echoSpan, patch.aenv?.r ?? patch.env?.r ?? patch.release ?? 0);
    v.until.push(Math.max(v.until.at(-1) ?? 0, e.t + e.d + span));
  }
  const voices = cast.filter(v => !v.part.hidden);
  // A chord opens the figure once. Give each hand until its next attack
  // to put the pieces back, even when it plays faster than the beat.
  for (const {notes} of voices) {
    let previous = -Infinity;
    for (let i = 0, end; i < notes.length; i = end) {
      const t = notes[i].t;
      end = i + 1;
      while (end < notes.length && notes[end].t - t < .006) end++;
      const next = notes[end]?.t ?? Infinity;
      for (let j = i; j < end; j++) {
        notes[j].gap = next - t;
        notes[j].rest = t - previous;
      }
      previous = t;
    }
  }
  function at(now) {
    if (!sections.length) return null;
    const sec = sceneAt(now);
    const head = readHead(sec, now), t = head.t;
    const time = timing(t, sec), {sinceKick, spb} = time;
    const pulse = (notes, decay) => {
      const last = notes[through(notes, t) - 1];
      return last ? last.vel * Math.exp(-(t - last.t) / decay) : 0;
    };
    let rise = 0;
    for (let i = through(effects, t) - 1; i >= 0 && t - effects[i].t < 12; i--) {
      const e = effects[i], u = (t - e.t) / Math.max(.04, e.d);
      if (u <= 1) rise = Math.max(rise, e.lane === 'rise' || e.lane === 'rev' ? u : 1 - u);
    }
    const frame = {
      ...head, ...time, now, buses, rise, tail: Math.max(0, now - seconds),
      chord: sec.chords.find(c => t < c.end) ?? sec.chords.at(-1),
      kick: pulse(kick, .103), thump: spring(sinceKick) * (kick[through(kick, t) - 1]?.vel ?? 0),
      snare: pulse(back, .086), hat: pulse(cymbals, .044),
      pump: clamp((buses.master.pump ?? 0) / 100) * recover(sinceKick, (buses.master.recover ?? spb * 720) / 1000),
    };
    frame.players = voices.map(voice => voiceAt(voice, frame));
    return frame;
  }
  return {at, beatAt, timeAt, sceneAt, window: noteWindow(notes), voices, colours, sections, seconds, buses};
}

// Compensate for desaturation in the bloom pass. Leave the silver
// percussion neutral and retain the hue of the mark on the desk.
function pigment(rgb) {
  const min = Math.min(...rgb), max = Math.max(...rgb);
  const floor = max-min < .08 ? 0 : .75*min;
  return rgb.map(c => ((c-floor)/(max-floor))**2.7);
}
