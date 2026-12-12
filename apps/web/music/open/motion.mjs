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
  const autopan = amount('apan') * Math.sin(tau * beat / ((value('apan', 1) || 2) * sec.beatsPerBar));
  const trem = amount('trem') * (.5 - .5 * Math.cos(tau * beat * (value('trem', 1) || 8) / 4));
  const step = value('stut') * beat / 4;
  const stutter = step % 1 >= .5 ? clamp(value('stut', 1, 100) / 100) : 0;
  const division = value('duck', 1), grid = division ? 4 / division : 0;
  const length = Math.max(.1, spb * .8);
  const since = grid ? (beat % grid) * spb : sinceKick;
  const duck = amount('duck') * .88 * recover(since, grid ? Math.min(length, grid * spb * .95) : length);
  const volume = Math.min(2, 10 ** (value('vol') / 20));
  return {
    level: volume * (1 - trem) * (1 - stutter) * (1 - duck), volume, duck, trem, stutter,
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

function pitchAt(e, patch, age) {
  let pitch = e.pitch ?? 60;
  if (e.glideFrom != null && patch.glide) {
    const start = 2 ** ((e.glideFrom - pitch) / 12);
    pitch += 12 * Math.log2(mix(1, start, Math.exp(-3 * age / patch.glide)));
  }
  if (patch.bend) pitch += patch.bend * smooth(.5, 1, age / Math.max(.001, e.d));
  if (patch.vib) pitch += .01 * patch.vib * Math.sin(age * tau * (patch.vibRate ?? 5)) * clamp((age - (patch.vibDelay ?? 0)) / .3);
  return pitch;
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
  const back = [], cymbals = [], effects = [];
  const sceneAt = t => beats[Math.max(0, through(beats, t) - 1)].section;
  function timing(t, sec) {
    const spb = 60 / sec.tempo;
    return {sec, spb, beat: sec.startBeat + (t - sec.start) / spb,
      sinceKick: t - (kick[through(kick, t) - 1]?.t ?? -Infinity),
      x: clamp((t - sec.start) / (sec.end - sec.start)), total: clamp(t / Math.max(seconds, .001))};
  }
  const cast = parts.map((part, index) => ({
    part, index, colour: colours[index], tables: tables[index], notes: [], until: [],
    patches: sections.map(sec => {
      const patch = shapePatch(part.inst, [...part.params, ...Object.entries(sec.params[part.id] ?? {})]);
      return {...engines[patch?.engine]?.defaults, ...patch};
    }),
  }));
  for (const e of events) {
    const v = cast[e.part];
    if (v.part.hidden || ['rise', 'rev', 'fall', 'imp', 'nz'].includes(e.lane)) effects.push(e);
    if (v.part.hidden) continue;
    if (['s', 'sn', 'c', 'r', 'cl'].includes(e.lane)) back.push(e);
    else if (e.lane && e.lane !== 'k') cymbals.push(e);
    // A send belongs to the sound entering the bus. The next scene can
    // change every knob while an earlier note's returns are still audible.
    // Use the played time here, including any lag across the scene boundary.
    const time = timing(e.t, sceneAt(e.t));
    const fx = controls(v.tables[time.sec.index], time);
    const gain = fx.level * (e.vel ?? .7) ** (1 - .44 * fx.compression);
    v.notes.push({...e, delay: gain * fx.delay, room: gain * fx.room, pan: fx.pan, cloud: fx.cloud});
    const echoSpan = 4 * Math.min(2.9, buses.echo.beats * time.spb);
    const patch = v.patches[e.section];
    const span = Math.max(.65, Math.min(9, buses.space.decay / 10), echoSpan, patch.aenv?.r ?? patch.env?.r ?? patch.release ?? 0);
    v.until.push(Math.max(v.until.at(-1) ?? 0, e.t + e.d + span));
  }
  const voices = cast.filter(v => !v.part.hidden);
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
  return {at, voices, colours, sections, seconds, buses};
}
