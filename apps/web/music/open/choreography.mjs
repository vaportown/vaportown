// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {avatar} from './part-art.mjs';
import {clamp, mix, smooth, tau} from './motion.mjs';

// Score the cast once per passage. A run moving across the stereo field gets
// a wide shot. A sustained melody takes the close-up even over a busy kit.
export function direct(song) {
  const cast = song.voices.map(v => ({...v, icon: avatar(v.part), passages: song.sections.map(() => ({
    count: 0, slides: 0, kicks: 0, snares: 0, duration: 0, pitches: new Set(), first: Infinity, last: 0,
  }))}));
  for (const v of cast) for (const e of v.notes) {
    const p = v.passages[e.section];
    p.count++;
    p.slides += Number(e.glideFrom != null);
    p.kicks += Number(e.lane === 'k');
    p.snares += Number(e.lane === 's');
    p.duration += e.d;
    p.pitches.add(e.pitch);
    p.first = Math.min(p.first, e.t);
    p.last = Math.max(p.last, e.t + e.d);
  }
  let rush = 0, breath = 0;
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
      return {v, stats, rank, from, sweep: Math.abs(to - from) > 60};
    });
    const active = players.filter(p => p.stats.count).sort((a, b) => b.rank - a.rank);
    const kicks = active.reduce((n, p) => n + p.stats.kicks, 0);
    const snares = active.reduce((n, p) => n + p.stats.snares, 0);
    const density = active.reduce((n, p) => n + p.stats.count, 0) / beats;
    const intensity = clamp(density * .027 + kicks / beats * .32);
    const stereo = active.filter(p => p.sweep).sort((a, b) => a.from - b.from);
    const leads = active.filter(p => p.v.icon.lead && p.stats.slides > 0);
    const plucks = active.filter(p => p.v.part.role === 'arp');
    const quiet = kicks === 0 && intensity < .42;
    const build = sec.into?.includes('rise');
    const halfTime = kicks && snares && snares <= sec.bars;
    const fast = !halfTime && kicks >= beats;
    const crossing = stereo.length >= 2;
    const take = quiet ? breath++ : rush++;
    const world = quiet ? (take % 2 ? 'tide' : 'eclipse') :
      crossing ? 'iris' : build ? 'tunnel' : !fast ? (take % 2 ? 'tide' : 'city')
      : ['tunnel', 'tunnel', 'iris', 'city', 'tunnel', 'tide', 'iris', 'tide', 'city', 'eclipse'][take % 10];
    const bass = active.filter(p => p.v.icon.bass).sort((a, b) => count(a) - count(b));
    const rhythm = active.filter(p => p.v.icon.drum && (p.stats.snares || p.stats.kicks));
    const foreground = crossing ? stereo.slice(0, 2)
      : !quiet && !build && !fast && bass.length ? (world === 'city' ? bass.slice(0, 2) : [bass[0]])
      : !quiet && !build && snares > beats && rhythm.length && take % 4 === 0 ? rhythm.slice(0, 2)
      : leads.length >= 2 && take % 2 ? leads.slice(0, 2)
      : !quiet && plucks.length >= 3 && take % 4 === 2 ? plucks.slice(0, 3)
      : active.slice(0, 1);
    const support = active.filter(p => !foreground.includes(p));
    if (foreground.length === 3) foreground.sort((a, b) => a.from - b.from);
    // An absent voice may have a delay return or a release in this scene.
    const order = [...foreground, ...support, ...players.filter(p => !p.stats.count)];
    // Cut to the answer on a bar line. Leave the quieter passages, pan
    // crossings, and three-way handoffs in a single continuous take.
    const reply = build ? active.filter(p => p.v.icon.drum) : foreground.length === 2 && foreground[0].v.icon.drum ? leads
      : take % 3 === 0 ? active.filter(p => p.v.icon.pad) : bass;
    const change = !quiet && !crossing && (fast || build) && sec.bars >= 4 && foreground.length < 3;
    const cut = change ? reply.sort((a, b) => count(a) - count(b)).find(p => !foreground.includes(p) &&
      (build ? p.stats.first < sec.start + length * .45 : p.stats.last > sec.start + length * .55)) : null;
    for (const player of foreground) featured.set(player.v.index, count(player) + 1);
    if (cut) featured.set(cut.v.index, count(cut) + 1);
    return {sec, order, featured: Math.max(1, foreground.length), crossing, cut,
      build, world, take, quiet, intensity, direction: i % 2 ? -1 : 1};
  });
}

/** Camera-space blocking in units of the visible picture height, before
 * perspective. Reserve the middle for the solo, duet, or three-way relay. */
export function positions(shot, frame, aspect, focus, reduced) {
  const {beat, t, x, thump, pump, tail} = frame;
  let {order, featured, direction} = shot;
  if (reduced) { featured = 1; order = order.slice().sort((a, b) => a.v.index - b.v.index); }
  const solo = focus != null && order.find(p => p.v.index === focus);
  const cutAt = Math.floor(shot.sec.bars / 2) / shot.sec.bars;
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
  const flow = reduced ? 0 : 1, turn = flow * direction * (phaseOfShot - .5);
  const landscape = aspect >= 1.15;
  const scale = Math.min(1, aspect), travel = flow * direction * Math.sin(x * Math.PI);
  const impact = flow * (thump * .045 - pump * .022);
  const time = flow * t;
  const sweep = shot.crossing && !solo && !reduced;
  const close = shot.quiet || solo || reverse || shot.take % 3 === 0;
  const alive = reduced ? order.length : order.filter(p => p.stats.count || p === solo).length;
  const centre = flow * (shot.quiet ? .116 : .087) * direction * Math.sin(Math.PI * (phaseOfShot - .18));
  const city = shot.world === 'city' && landscape && !reduced;
  const warp = shot.world === 'tunnel' && !reduced;
  const wheel = shot.world === 'iris' && !reduced;
  const places = [];
  const byPart = new Map(frame.players.map(player => [player.voice.index, player]));
  for (let rank = 0; rank < order.length; rank++) {
    const p = order[rank], player = byPart.get(p.v.index), {v} = p;
    const {energy, height, fx, bounce, body} = player, {icon} = v;
    const phase = icon.phase;
    const floating = Math.sin(.34 * beat + phase), dance = Math.sin(.5 * Math.PI * beat + phase);
    const primary = rank < featured;
    if (rank >= alive && energy < .008 && !player.strikes.length) continue;
    let u = 0, y = 0, size = 0, depth = 1;
    const trailing = rank >= alive;
    if (trailing) {
      // Let tails from the previous shot recede inside the chorus. They
      // must not compete with an active part for the same orbit.
      const angle = phase + flow * .47 * x;
      u = .325 * Math.cos(angle);
      y = .279 * Math.sin(angle);
      size = .07;
      depth = 3;
    } else if (featured === 1 && primary) {
      u = centre;
      y = (icon.lead ? -.04 : .021) + flow * .04 * Math.cos(phase + 4 * x);
      size = reduced ? .34 : solo ? .48 : close ? mix(reverse ? .51 : .46, .32, smooth(0, 1, phaseOfShot)) : mix(.26, .45, smooth(0, 1, phaseOfShot));
    } else if (primary) {
      const side = rank - (featured - 1) * .5;
      const stagger = Math.sin(turn * Math.PI) * (rank === 0 ? 1 : -1);
      const separation = (featured === 3 ? .238 : .352);
      u = landscape ? side * separation + centre * .52 : side * .19;
      y = landscape ? side * .16 * direction * flow + (featured === 3 && rank === 1 ? .105 : 0) : side * .36;
      size = (featured === 3 ? .262 : .343) + stagger * .053;
      if (sweep) {
        u = fx.pan * .415;
        y = (rank ? 1 : -1) * (.045 + .155 * Math.sin(x * Math.PI));
      }
      depth = 1 - stagger * .12;
    } else if (featured === 1 && rank <= 2) {
      const side = rank === 1 ? -1 : 1;
      u = side * (.252 + .025 * travel) + centre * .62;
      y = landscape ? -.06 + side * (.16 * turn + .095 * travel) : side * .26;
      size = .163 + side * turn * .072;
      depth = 1.35 + .26 * side * turn;
    } else {
      const start = featured === 1 ? 3 : featured;
      const n = Math.max(2, alive - start), slot = rank - start;
      if (city) {
        // Two banks recede along the carriageway. The inside row dips
        // towards the horizon as the outside row climbs above the lens.
        const side = slot % 2 ? -1 : 1, row = Math.floor(slot / 2);
        const column = (row + .5) / Math.ceil(n / 2);
        const bank = Math.sin(time * 1.3 + column * 4 + side);
        u = side * (.083 + column * .39);
        y = (row % 2 ? -1 : 1) * (.326 + .065 * bank) - side * turn * .1;
        depth = 2.78 - column * 1.54;
        size = Math.min(.17, 1.95 / n) / depth;
      } else {
        const arc = wheel ? 2.6 : warp ? 1.93 : 1.1;
        const angle = tau * (slot + .45) / n + flow * (direction * (x - .5) * arc + shot.take * .8);
        const wave = Math.cos(angle * 3 - time * .64);
        const flight = warp ? Math.sin(tau * phaseOfShot - Math.floor(slot / 2) * 1.6) : wave * .18;
        u = (.399 + .044 * flight) * Math.cos(angle);
        y = (.378 + .028 * flight) * Math.sin(angle);
        size = Math.min(.104, 1.18 / n) * (1 + wave * .15 + flight * .37);
        depth = 2.2 - flight * .87;
      }
    }
    const bob = icon.drum ? -bounce * .075 : height * .15 + floating * .068 + body * .042;
    u += flow * size * scale / aspect * (sweep && primary ? 0 : .146 * fx.pan + .046 * dance);
    y += flow * size * bob;
    const emphasis = solo && !primary ? .42 : 1;
    const fade = !p.stats.count && !reduced && p !== solo ? smooth(.01, .21, Math.max(body, player.room, player.echo)) : 1;
    size *= scale * (1 + impact + flow * (.079 * body - .07 * fx.dip)) * (solo && !primary ? .8 : 1);
    const yaw = flow * (turn * (primary ? 1.24 : .84) + .155 * dance + .07 * fx.rotary * Math.sin(t * 9));
    const roll = flow * ((icon.bass ? .09 : .17) * dance + .08 * fx.pan + .12 * turn + .12 * fx.wow * Math.sin(beat * 2));
    const tilt = flow * (.22 * floating - bounce * .19 - height * .13 - .07);
    const entry = reduced || solo || primary || !p.stats.count ? 1 :
      .38 + .62 * smooth(-.38, .05, frame.t - p.stats.first);
    places.push({player, icon, primary, rank, trailing, u: u * aspect, y, depth, size: size * (.45 + .55 * entry) * (.04 + .96 * fade), yaw, tilt, roll,
      visibility: fade * entry * emphasis * (primary ? 1 : rank < 3 ? .69 : .33) * (1 - smooth(.45, 3.15, tail))});
  }
  separate(places, aspect);
  return places;
}

// Project the chorus out of the featured players' silhouettes. Start each
// solve from the musical pose, so pausing or seeking never changes the result.
function separate(places, aspect) {
  for (const [index, p] of places.entries()) {
    const radius = p.size * .645;
    const x = Math.max(0, aspect * .484 - radius), y = Math.max(0, .482 - radius);
    for (let pass = 0; pass < 4; pass++) {
      for (let j = 0; j < index; j++) {
        const other = places[j];
        const dx = p.u - other.u, dy = p.y - other.y;
        const dist = Math.max(.0001, Math.hypot(dx, dy)), need = radius + other.size * .62 + .012;
        if (dist >= need || p.trailing) continue;
        p.u += dx * (need / dist - 1);
        p.y += dy * (need / dist - 1);
      }
      p.u = Math.min(x, Math.max(-x, p.u));
      p.y = Math.min(y, Math.max(-y, p.y));
    }
    // Aim at the lens even at the edge of a wide frame.
    p.yaw += Math.atan(p.u / 1.45);
    p.tilt += Math.atan(p.y / 1.45);
  }
}
