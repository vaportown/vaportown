// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {avatar, drumType} from './part-art.mjs';
import {clamp, smooth} from './motion.mjs';

// Look for the same phrase entering in successively lower octaves.
// Compare sounding notes, allowing a few milliseconds of human timing.
// A sustained unison or a repeated percussion hit cannot start a canon.
function canon(active) {
  const lines = active.filter(p => p.stats.head.length >= 8 && p.stats.pitches.size >= 4)
    .sort((a,b) => a.stats.first - b.stats.first);
  for (const p of lines) {
    const base = p.stats.head;
    const answers = lines.filter(q => {
      const delay = q.stats.first - p.stats.first;
      if (delay < .09 || delay > 3) return false;
      const head = q.stats.head;
      const shift = base[0].pitch - head[0].pitch;
      if (![12, 24].includes(shift)) return false;
      const n = Math.min(base.length, head.length);
      let matches = 0;
      for (let i=0; i<n; i++) if (base[i].pitch - head[i].pitch === shift &&
        Math.abs(head[i].t - base[i].t - delay) < .035) matches++;
      return matches >= n * .875;
    });
    if (answers.length) return [p, ...answers.slice(0,2)];
  }
  return [];
}

// A voice and lead playing the same melody belong in the same shot.
// Ignore harmonies and listen for shared attacks, including octave doubles.
function vocalPair(active) {
  const singer = active.find(p => p.v.part.family === 'voice' && p.stats.pitches.size >= 3);
  if (!singer) return [];
  const notes = singer.stats.head;
  const partner = active.find(p => p.v.icon.lead && notes.filter(a =>
    p.stats.head.some(b => Math.abs(a.t-b.t) < .035 && (a.pitch-b.pitch)%12 === 0)
  ).length >= Math.max(3, notes.length*.6));
  return partner ? [singer, partner] : [];
}

// Hocket: two players pass a single line between them. Distinguish
// alternating attacks from parallel runs and one phrase with an echo.
function hocket([left, right]) {
  const a = left.stats.head, b = right.stats.head;
  if (Math.min(a.length, b.length) < 6 || a.some(n => b.some(m => Math.abs(n.t-m.t) < .026))) return false;
  let changes = 0, last;
  for (const e of [...a, ...b].sort((p,q) => p.t-q.t)) {
    if (last !== undefined && e.part !== last) changes++;
    last = e.part;
  }
  return changes >= 3;
}

// Count independent attacks. Four notes in a chord, or a stationary roll,
// do not have the same contour as a four-note run.
function interest(stats, beats) {
  if (stats.pitches.size < 4 || stats.steps < Math.max(6, beats*.86)) return 0;
  const rate = stats.steps/beats;
  return rate * (1 + Math.min(.7, stats.pitches.size/22) + .32*stats.turns/stats.steps);
}

// Score the cast once per passage. Prefer fast moving lines, but keep a
// canon, vocal double or stereo crossing together for the whole gesture.
export function direct(song) {
  const cast = song.voices.map(v => ({...v, icon: avatar(v.part), passages: song.sections.map(() => ({
    count: 0, high: 0, slides: 0, kicks: 0, snares: 0, finale: 0, duration: 0, head: [], pitches: new Set(), first: Infinity, last: 0,
    steps: 0, turns: 0, sign: 0, previous: null,
  }))}));
  for (const v of cast) if (v.icon.drum) v.icon.drumType = drumType(v.notes);
  for (const v of cast) for (const e of v.notes) {
    const p = v.passages[e.section];
    const sec = song.sections[e.section];
    if (e.t >= sec.end - sec.beatsPerBar * 60 / sec.tempo) p.finale++;
    p.count++;
    if (!v.icon.drum && (!p.previous || e.t-p.previous.t > .018)) {
      if (p.previous && p.previous.pitch !== e.pitch) {
        const sign = Math.sign(e.pitch-p.previous.pitch);
        if (p.sign === -sign) p.turns++;
        p.sign = sign;
        p.steps++;
      }
      p.previous = e;
    }
    if (!v.icon.drum && p.head.length < 16) p.head.push(e);
    if (e.pitch >= 72) p.high++;
    p.slides += Number(e.glideFrom != null);
    p.kicks += Number(e.lane === 'k');
    p.snares += Number(e.lane === 's');
    p.duration += e.d;
    p.pitches.add(e.pitch);
    p.first = Math.min(p.first, e.t);
    p.last = Math.max(p.last, e.t + e.d);
  }
  let rush = 0, breath = 0, recitals = 0, crossings = 0;
  const featured = new Map();
  const count = p => featured.get(p.v.index) ?? 0;
  return song.sections.map((sec, i) => {
    const beats = sec.bars * sec.beatsPerBar, length = sec.end - sec.start;
    const players = cast.map(v => {
      const stats = v.passages[i], table = v.tables[i];
      const [from = 0, to = from] = table.get('pan')?.ramp[0] ?? [];
      const [level = 0, finish = level] = table.get('vol')?.ramp[0] ?? [];
      const role = {melody: 5, arp: 3, bass: 2, chords: 1.5, drums: 1}[v.part.role] ?? 2;
      const rank = stats.count ? role + Math.min(3, stats.slides * 6 / beats) + Math.min(1.5, stats.pitches.size / 5)
        + Math.min(1, stats.duration / length) + (level + finish) / 10 : -100;
      const ring = table.get('ring')?.ramp[0]?.[0] ?? 0;
      return {v, stats, rank, from, detail: interest(stats, beats), sweep: Math.abs(to - from) > 60,
        split: ring >= 75 && v.part.inst === 'sine',
        ornament: !v.icon.drum && stats.high >= beats && (v.part.family === 'mallets' || v.icon.strings || v.part.inst === 'harpsi')};
    });
    const active = players.filter(p => p.stats.count).sort((a, b) => b.rank - a.rank);
    const kicks = active.reduce((n, p) => n + p.stats.kicks, 0);
    const snares = active.reduce((n, p) => n + p.stats.snares, 0);
    const density = active.reduce((n, p) => n + p.stats.count, 0) / beats;
    const intensity = clamp(density * .027 + kicks / beats * .32);
    const stereo = active.filter(p => p.sweep).sort((a, b) => a.from - b.from);
    const leads = active.filter(p => p.v.icon.lead && p.stats.slides > 0);
    const plucks = active.filter(p => p.v.part.role === 'arp');
    const runs = active.filter(p => p.detail > 0).sort((a,b) => b.detail-a.detail);
    const quiet = kicks === 0 && intensity < .42;
    const build = !!sec.into?.includes('rise');
    const halfTime = kicks && snares && snares <= sec.bars;
    const fast = !halfTime && kicks >= beats;
    const crossing = stereo.length >= 2;
    const take = quiet ? breath++ : rush++;
    const pair = active.filter(p => p.ornament).sort((a,b) => b.detail-a.detail)
      .slice(0, 2).sort((a,b) => a.from-b.from);
    const partials = active.filter(p => p.split).sort((a,b) => count(a)-count(b) || a.stats.first-b.stats.first);
    // Shoot the slower phrases on two physical sets. Give the camera
    // to the players splitting the pitch, or to the pair trading a run.
    const macro = quiet && partials.length > 0;
    const entries = crossing || build ? [] : canon(active);
    const singers = crossing || build ? [] : vocalPair(active);
    const recital = !singers.length && entries.length >= 2 && (intensity < .66 || take%4 === 0);
    const intimate = recital && intensity < .66;
    const visit = intimate ? recitals++ : take;
    const trade = !crossing && !build && !recital && !singers.length && !macro && pair.length === 2 && hocket(pair);
    const duet = trade || !quiet && !crossing && !build && !recital && pair.length === 2 &&
      (!fast && take%3 === 2 || !pair.some(count));
    const pass = crossing ? crossings++ : 0;
    const location = trade && quiet || singers.length && !fast && intensity < .68
      ? (i === song.sections.length-1 ? 'desk' : 'pool')
      : intimate || quiet && (macro || take%3 !== 1)
      ? (visit%3 !== 0 && i < song.sections.length-1 ? 'pool' : 'desk')
      : crossing ? (pass%4 === 2 ? 'paper' : 'hall')
      : !build && !recital && (duet && !fast || !quiet && !pair.length && take%5 === 3) ? 'paper' : 'hall';
    const world = quiet ? (take % 2 ? 'tide' : 'eclipse') :
      crossing ? ['iris','tunnel','city','eclipse'][pass%4] : build ? 'tunnel' : !fast ? (take % 2 ? 'tide' : 'city')
      : ['tunnel', 'tunnel', 'iris', 'city', 'tunnel', 'tide', 'iris', 'tide', 'city', 'eclipse'][take % 10];
    const bass = active.filter(p => p.v.icon.bass).sort((a, b) => count(a) - count(b));
    const rhythm = active.filter(p => p.v.icon.drum && (p.stats.snares || p.stats.kicks));
    const intricate = runs[0]?.detail >= 2.35 && !crossing && !singers.length && !macro && !recital && !trade;
    const fastHands = intricate ? runs.filter(p => p.detail >= runs[0].detail*.49)
      .slice(0, 1 + (take + Number(build)) % 3).sort((a,b) => a.from-b.from) : [];
    const foreground = crossing ? stereo.slice(0, 2)
      : singers.length ? [...singers, ...entries.slice(0,1).filter(p => !singers.includes(p))]
      : recital ? entries
      : macro ? partials.slice(0, 1)
      : intricate ? fastHands
      : duet ? pair
      : !quiet && !build && !fast && bass.length ? (world === 'city' ? bass.slice(0, 2) : [bass[0]])
      : !quiet && !build && snares > beats && rhythm.length && take % 4 === 0 ? rhythm.slice(0, 2)
      : leads.length >= 2 && take % 2 ? leads.slice(0, 2)
      : !quiet && plucks.length >= 3 && take % 4 === 2 ? plucks.slice(0, 3)
      : active.slice(0, 1);
    const support = active.filter(p => !foreground.includes(p));
    if (foreground.length === 3 && !recital) foreground.sort((a, b) => a.from - b.from);
    // An absent voice may have a delay return or a release in this scene.
    const order = [...foreground, ...support, ...players.filter(p => !p.stats.count)];
    // Cut to the answer on a bar line. A sustained voice can take over
    // a tune when the beat drops out. In a build, show the rhythm first.
    const reply = build ? active.filter(p => p.v.icon.drum) : foreground.length === 2 && foreground[0].v.icon.drum ? leads
      : take % 3 === 0 ? active.filter(p => p.v.icon.pad) : bass;
    const change = !trade && !quiet && !crossing && (fast || build) && sec.bars >= 4 && foreground.length < 3 && (!singers.length || fast);
    const run = intricate && sec.bars >= 3 && !build && foreground.length < 3 &&
      runs.find(p => !foreground.includes(p) && p.stats.last > sec.start + length*.78 && p.stats.first < sec.start + length*.57);
    const sustained = quiet && !crossing && !recital && !singers.length && !macro && sec.bars >= 4 &&
      support.find(p => p.v.icon.pad && p.stats.steps >= beats*.5 && p.stats.duration > length*.65 &&
        p.stats.last > sec.end-length*.12);
    const pickup = build && intricate && foreground.length === 1 && sec.bars >= 4 && rhythm.find(p =>
      p.stats.first < sec.start + length/sec.bars*.6 && p.stats.kicks > 0);
    const answer = sustained || pickup || run || (change && !intricate ? reply.sort((a, b) => count(a) - count(b)).find(p => !foreground.includes(p) &&
      (build ? p.stats.first < sec.start + length * .45 : p.stats.last > sec.start + length * .55)) : null);
    // Let a fill earn a one-bar close-up, even when two other parts have
    // the main hook. Only do this once per instrument across the song.
    const fill = !answer && !intricate && !recital && !trade && !quiet && !crossing && !build && sec.bars >= 4 && support
      .filter(p => !count(p) && p.stats.finale >= 2 && (p.v.icon.drumType === 3 || p.v.part.role === 'arp'))
      .sort((a, b) => b.stats.finale - a.stats.finale)[0];
    const cut = fill || answer;
    const cutAt = (fill ? sec.bars - 1 : pickup ? 1 : Math.floor(sec.bars / 2)) / sec.bars;
    // Keep the other moving lines in the wings during a close-up. In a
    // stereo crossing, pan the front pair between those two fixed hands.
    const flanks = runs.length ? [...runs, ...bass.filter(p => p.stats.steps >= beats*.5 && !runs.includes(p))] : [];
    for (const player of foreground) featured.set(player.v.index, count(player) + 1);
    if (cut) featured.set(cut.v.index, count(cut) + 1);
    return {sec, order, flanks, featured: Math.max(1, foreground.length), crossing, pass, cut, cutAt, recital, visit,
      build, world, location, take, quiet, trade, intensity, direction: i % 2 ? -1 : 1};
  });
}

// Look across the hall from different seats. Keep the keys fixed at the
// front while the vanishing point, reflected image and actors move together.
export function perspective(shot, frame, aspect, focus, reduced) {
  if (reduced || focus != null) return {x: 0, y: 0, macro: false, bank: 0};
  const {take, crossing, quiet, direction} = shot;
  const cut = shot.cutAt, answer = shot.cut && frame.x >= cut;
  const part = shot.cut ? answer ? (frame.x-cut)/(1-cut) : frame.x/cut : frame.x;
  const sign = direction * (answer ? -1 : 1);
  const macro = !!answer || quiet && take%2 === 1 || shot.world === 'tide' && shot.featured === 1;
  const orbit = Math.sin((part-.5) * Math.PI);
  if (shot.location === 'desk' || shot.location === 'pool') {
    const bank = sign * (.27*orbit + .14*Math.sin(frame.t*1.75));
    return {x: aspect*bank*.175, y: -.086+.043*orbit, macro: false, bank};
  }
  const bank = sign*(crossing ? -.98*orbit : macro ? .69+.3*orbit : quiet ? .47*orbit : .86*orbit);
  const x = aspect * bank * (macro ? .26 : .19);
  const height = crossing ? -.036 : macro ? -.179 : quiet ? -.117 : ['city','iris'].includes(shot.world) ? .057 : -.051;
  return {x, y: height + .052*orbit + .009*frame.thump, macro, bank};
}

/** Camera-space blocking in units of the visible picture height. */
export function positions(shot, frame, aspect, focus, reduced) {
  const {beat, t, x, thump, pump, tail} = frame;
  let {order, featured, direction} = shot;
  if (reduced) { featured = 1; order = order.slice().sort((a, b) => a.v.index - b.v.index); }
  const solo = focus != null && order.find(p => p.v.index === focus);
  const cutAt = shot.cutAt;
  const edit = shot.cut && !solo && !reduced;
  const reverse = edit && x >= cutAt;
  const phaseOfShot = edit ? reverse ? (x - cutAt) / (1 - cutAt) : x / cutAt : x;
  if (solo) { featured = 1; order = [solo, ...order.filter(p => p !== solo)]; }
  if (reverse) {
    const hero = shot.build ? order[0] : shot.cut;
    order = [hero, ...order.filter(p => p !== hero)];
    direction *= -1;
    featured = 1;
  } else if (edit && shot.build) {
    order = [shot.cut, ...order.filter(p => p !== shot.cut)];
  }

  // Leave the lower third to the score. Columns in the gallery hold the
  // ensemble, in part order, so you can keep watching the same player.
  const flow = Number(!reduced), turn = flow * direction * (phaseOfShot - .5);
  const camera = perspective(shot, frame, aspect, focus, reduced);
  const sweep = shot.crossing && !solo && !reduced;
  const people = new Map(frame.players.map(p => [p.voice.index, p]));
  const players = order.filter(p => reduced || p.stats.count || p === solo || people.get(p.v.index).strikes.length || people.get(p.v.index).energy > .01);
  const behind = players.slice(featured);
  const flanks = !reduced && !solo && (sweep || featured === 1 && (reverse || !shot.quiet))
    ? shot.flanks.filter(p => behind.includes(p)).slice(0, 2).sort((a,b) => a.from-b.from) : [];
  // Releases live at the ends of the gallery. Letting them vanish from
  // its middle would move every other part in the middle of a phrase.
  const support = behind.filter(p => (reduced || p.stats.count) && !flanks.includes(p))
    .sort((a, b) => a.v.index - b.v.index);
  const releases = order.filter(p => !p.stats.count);
  const scale = Math.min(1, aspect / (featured === 1 ? 1.02 : featured === 2 ? 1.14 : 1.35));
  const lift = flow * .018 * Math.cos(phaseOfShot * Math.PI * 2);
  const places = [];
  for (const [rank, p] of players.entries()) {
    const {v} = p, player = people.get(v.index), {icon} = v;
    const {energy, height, fx, bounce, body} = player;
    const primary = rank < featured, trailing = !reduced && !p.stats.count && p !== solo;
    const counter = flanks.includes(p);
    const phase = icon.phase;
    const floating = Math.sin(.31 * beat + phase), dance = Math.sin(.5 * Math.PI * beat + phase);
    let u, y, size, depth;
    if (primary) {
      const shift = (phaseOfShot - .5) * direction * flow;
      const stagger = (rank ? -1 : 1) * Math.sin(turn * Math.PI);
      const space = rank - (featured - 1) / 2;
      const centre = camera.x * .39;
      const close = solo || shot.quiet || reverse;
      size = (featured === 1 ? reduced ? .284 : (close ? .293 : .266) + shift * .055 :
        featured === 2 ? .218 + .016 * stagger : .171 + .01 * stagger) * scale;
      u = centre + space * (featured === 2 ? .465 : .338) * scale;
      y = .087 + camera.y * .28 + lift + (featured === 2 ? space * .086 * direction : rank === 1 ? .046 : 0);
      if (camera.macro) {
        size *= featured === 1 ? 1.08 : 1.03;
        y += .013;
      }
      if (!reduced && !solo && (shot.location === 'desk' || shot.location === 'pool')) {
        size *= .76;
        y -= .022;
      }
      if (shot.recital && !reduced && !solo && !reverse) {
        const entrance = n => n >= featured ? 0 : smooth(-.144, .185, t - order[n].stats.first);
        const second = entrance(1), third = entrance(2);
        // Make room for the answer before its downbeat. Once all three
        // hands are in, follow each in turn through the same triangle.
        const w = Math.min(1,aspect/1.32), all = rank === 0 ? 1 : entrance(rank);
        const drift = Math.sin(phaseOfShot*5.3 + shot.visit*1.28 + rank*2.094);
        const side = (rank === 1 ? 1 : -1) * (shot.visit%2 ? -1 : 1);
        const family = rank === 2 ? 0 : side*(.235*second+.1*third);
        const feature = smooth(.54,1,drift)*smooth(.09,.23,phaseOfShot);
        const zoom = 1 + .125 * Math.sin(phaseOfShot*Math.PI*2);
        size = w*all*(.241 - .057*second - .014*third + .03*feature)*zoom;
        size = Math.max(size,.0002);
        u = centre*.75 + (family + .036*third*drift + side*.24*(1-all))*w;
        y = .073 + .032*drift + third*(rank === 2 ? -.065 : .025) + (1-all)*.123;
        if (rank === 2) y += feature*.079;
      }
      if (sweep) {
        const crossing = Math.sin(x * Math.PI);
        size *= 1 - .29 * crossing;
        u = .27 * centre + fx.pan * (flanks.length ? .263 : .355) * scale;
        y = .056 + (rank ? 1 : -1) * (.047 + .102 * crossing) * scale;
      }
      if (shot.location === 'paper' && !solo && !reduced) y = Math.min(.14, y - .025);
      depth = 2.19 - .22 * stagger;
    } else if (counter) {
      const hand = flanks.length === 1 ? -direction : flanks.indexOf(p) ? 1 : -1;
      u = hand * Math.min(aspect * .351, .537);
      size = .129 * Math.min(1, aspect / 1.159);
      y = sweep ? -.042 + hand*.039*direction
        : .084 + hand * (.041 * direction + .029 * Math.sin(Math.PI*phaseOfShot));
      depth = 1.84;
    } else if (trailing) {
      const index = releases.indexOf(p);
      u = (index%2 ? 1 : -1)*.444*aspect;
      size = Math.min(.046, aspect*.061, .81/releases.length);
      y = .361 - Math.floor(index/2)*size*1.42;
      depth = 1.57;
    } else {
      const i = support.indexOf(p), n = support.length;
      const slot = 2*(i+.5)/n-1;
      const span = Math.min(aspect*.81, n*.179);
      u = slot*span*.5;
      y = .378 - .047*slot*slot;
      size = Math.min(.074, .58*span/n);
      depth = 1.57;
    }
    const bob = icon.drum ? -bounce * .065 : height * .153 + floating * .044 + body * .032;
    u += flow * size * (sweep && primary ? 0 : .111 * fx.pan + .042 * dance);
    y += flow * size * bob;
    size *= 1 + flow * (.068 * body - .058 * fx.dip + thump * .044 - pump * .032);
    const yaw = Math.atan(u / 1.45) + flow * (turn * (primary ? .77 : .36) + camera.bank*.18 + .147 * dance + .09 * fx.rotary * Math.sin(t * 9));
    const roll = flow * ((icon.bass ? .09 : .14) * dance + .074 * fx.pan + .09 * turn + .144 * fx.wow * Math.sin(beat * 2));
    const tilt = Math.atan(y / 1.45) + flow * (.2 * floating - bounce * .16 - height * .119 - .04);
    const entering = primary && shot.recital && !reduced && !solo && !reverse && rank > 0;
    const fade = entering ? smooth(-.144,.016,t-p.stats.first)
      : trailing ? smooth(.001, .21, Math.max(energy, player.room, player.echo)) : 1;
    if (trailing) size *= .01 + .99 * fade;
    const emphasis = primary ? (shot.trade && !solo && !reduced ? .62+.38*energy : 1)
      : counter ? .78+.22*energy
      : solo ? .11 : .47 + .53 * energy;
    places.push({player, icon, primary, counter, rank, trailing, u, y, depth, size, yaw, tilt, roll,
      visibility: fade * emphasis * (1 - smooth(.45, 3.15, tail))});
  }
  return places;
}
