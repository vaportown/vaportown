// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The island lives here, away from the page. When a device is too slow, its clock
// slows down and the page stays responsive. No tick is ever skipped.
import { dawn, playback, type Journey, type Edit } from "./journal";
import { Metropolis } from "./metropolis";
import { Act, beastInts, brush, day, layout, partBytes, roofBytes, Stat, ticksPerSecond, unit, urbanInts, type Command, type Kernel, type Ray, type Reply, type V3, type View } from "./model";

const post = (data: Reply, transfer: Transferable[] = []) => self.postMessage(data, { transfer });
let core: Kernel | undefined,
  rate = 1,
  last = 0,
  owed = 0,
  waiting = false,
  fresh = false,
  loading = true,
  generation = 0,
  tickNumber = dawn,
  side = 0,
  cost = 0,
  at: V3 = [0, 0, 0],
  eye: V3 = [0, 0, 0],
  ray: Ray | null = null;
let edits: Edit[] = [];
let metro: Metropolis | undefined;
let seek: { launches: number; until: number } | undefined;
const spare: ArrayBuffer[] = [];

const pick = (w: Kernel, ray: Ray) => (w.pick(...ray) ? new Int32Array(w.memory.buffer, w.hit(), 7).slice() : null);
/** Reuse a returned buffer when it is large enough. */
const room = (bytes: number) => {
  const i = spare.findIndex((b) => b.byteLength >= bytes);
  if (i >= 0) return spare.splice(i, 1)[0]!;
  spare.length = 0;
  return new ArrayBuffer(Math.ceil(bytes / 262_144) * 262_144);
};

/** The highest ground close to the camera, so it never presses into a cliff. */
const under = (w: Kernel) => {
  const s = side / 4, tops = new Uint8Array(w.memory.buffer, w.tops(), s * s * 2), x = Math.floor(eye[0] / 4), z = Math.floor(eye[2] / 4);
  let high = 0;
  for (let c = z - 2; c <= z + 2; c++) for (let a = x - 2; a <= x + 2; a++) if (a >= 0 && c >= 0 && a < s && c < s) high = Math.max(high, tops[(a + c * s) * 2 + 1]!);
  return high;
};

function show(w: Kernel) {
  w.look();
  const stat = new Int32Array(w.memory.buffer, w.stat(), 32).slice();
  side = stat[Stat.side]!;
  // The first views carry the whole world in large pieces. Later ones carry changes.
  const blocks = w.pack(loading ? 640 : 128, loading ? 9000 : 900, (at[0] + eye[0]) / 2 | 0, (at[2] + eye[2]) / 2 | 0);
  const tiles = new Int32Array(w.memory.buffer, w.hit(), 8)[7]!;
  const size = { blocks, tiles, parts: stat[Stat.parts]!, beasts: stat[Stat.beasts]!, roof: roofBytes(side), side };
  const l = layout(size), buffer = room(l.size), out = new Uint8Array(buffer);
  const copy = (to: number, from: number, bytes: number) => out.set(new Uint8Array(w.memory.buffer, from, bytes), to);
  copy(0, w.packed(), l.sky);
  copy(l.sky, w.sky(), l.glow - l.sky);
  copy(l.glow, w.glow(), l.parts - l.glow);
  copy(l.parts, w.parts(), size.parts * partBytes);
  copy(l.beasts, w.beasts(), size.beasts * beastInts * 4);
  copy(l.roof, w.roof(), size.roof);
  copy(l.tops, w.tops(), l.size - l.tops);
  const hit = ray && pick(w, ray);
  const sample = w.survey(hit ? hit[0]! >> 8 : at[0] | 0, hit ? hit[2]! >> 8 : at[2] | 0);
  const view: View = {
    survey: new Int32Array(w.memory.buffer, sample, 36).slice(),
    edits: edits.length,
    t: "view",
    generation,
    buffer,
    ...size,
    stat,
    event: new Int32Array(w.memory.buffer, w.event(), 8).slice(),
    aim: hit ? [hit[0]! / 256, hit[1]! / 256, hit[2]! / 256] : null,
    level: w.ground(at[0] | 0, at[2] | 0) / unit,
    under: under(w),
    left: loading && (blocks === 640 || w.pending() > 0),
    cost,
  };
  if (w.urban) view.urban = new Int32Array(w.memory.buffer, w.urban(), urbanInts).slice();
  metro?.view(view);
  loading = view.left;
  fresh = loading || w.pending() > 0;
  waiting = true;
  post(view, [buffer]);
}

function tick(w: Kernel) {
  const t = performance.now();
  if (metro) metro.step();
  else w.step();
  tickNumber++;
  if (seek && metro) {
    const launched = metro.people.report().launches > seek.launches;
    if (launched || metro.clock >= seek.until) {
      rate = 0;
      seek = undefined;
      post({ t: "stopped", launched });
    }
  }
  cost = performance.now() - t;
  fresh = true;
}

function loop() {
  const w = core;
  if (!w) return;
  const now = performance.now();
  // The whole world arrives before its clock starts.
  owed = rate && !loading ? Math.min(owed + ((now - last) / 1000) * ticksPerSecond * rate, rate * 2) : 0;
  last = now;
  const stop = now + 28;
  while (rate && !loading && (seek || owed >= 1) && performance.now() < stop) {
    tick(w);
    owed = Math.max(0, owed - 1);
  }
  if ((fresh || loading) && !waiting) show(w);
  setTimeout(loop, rate ? 4 : 16);
}

async function start(seed: number, shift: number, journey?: Journey, city = 0) {
  const url = city ? new URL("./cities.wasm", import.meta.url) : new URL("./island.wasm", import.meta.url);
  const file = await fetch(url).then((res) => (res.ok ? res.arrayBuffer() : null)).catch(() => null);
  if (!file) throw Error(`The ${city ? "city" : "island"} did not download. Reload to try again.`);
  const w = (await WebAssembly.instantiate(file)).instance.exports as unknown as Kernel;
  const modern = city === 3 && (!journey || !!journey.history);
  w.start(seed, shift, city, +modern);
  if (modern) metro = new Metropolis(w, seed);
  if (journey) {
    const advance = playback(w, journey, metro);
    let count = 0;
    for (;;) {
      const stop = performance.now() + 80;
      let done = false;
      do {
        done = advance();
        if (!done) count++;
      } while (!done && performance.now() < stop);
      if (done) break;
      post({ t: "progress", percent: Math.floor(count * 100 / Math.max(1, journey.tick - dawn)) });
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    edits = journey.edits;
    tickNumber = journey.tick;
  }
  core = w;
  last = performance.now();
  loop();
}

self.onmessage = ({ data }: MessageEvent<Command>) => {
  if (data.t === "start") {
    start(data.seed, data.shift, data.journey, data.city).catch((e: unknown) => {
      // A device short of memory stops the program with a bare code, which helps no one.
      const place = data.city ? "city" : "island";
      const known = e instanceof Error && e.message.startsWith("The " + place);
      post({ t: "failed", message: known ? e.message : `The ${place} could not start. Close other tabs and reload${data.shift > 10 ? ", or set size=1024 in the address for a smaller map" : ""}.` });
    });
    return;
  }
  if (data.t === "run") {
    rate = data.rate;
    if (!rate) seek = undefined;
  }
  if (data.t === "drawn") {
    waiting = false;
    if (spare.length < 2) spare.push(data.buffer);
  }
  if (data.t === "gaze") {
    ({ at, eye, ray } = data);
    fresh = true;
  }
  // A restart during initial generation or save replay has no core yet.
  // Tag the first complete stream even in that case.
  if (data.t === "refresh") generation = data.generation;
  if (!core) return;
  // Run the same physical steps as Rush, yielding between batches. A
  // manual pause cancels the search, even when the city cannot launch.
  if (data.t === "seek" && metro && rate) {
    seek = { launches: metro.people.report().launches, until: metro.clock + 3 * day };
  }
  if (data.t === "check") post({ t: "checked", drift: core.drift(), digest: (core.digest() ^ (metro?.digest() ?? 0)) >>> 0 });
  if (data.t === "refresh") {
    core.refresh();
    loading = true;
    fresh = true;
  }
  if (data.t === "save") post({ t: "journal", tick: tickNumber, edits, ...(metro ? { history: metro.history } : {}) });
  if (metro && (data.t === "policy" || data.t === "year")) {
    if (!metro.apply({ tick: tickNumber, edits: edits.length, change: data.t === "policy" ? data.policy : "year" })) post({ t: "limit" });
    fresh = true;
  }
  const commit = (kind: number, x: number, y: number, z: number, r: number, stroke?: number) => {
    if (!core || (kind !== Act.wind && (x < 0 || z < 0 || x >= side || z >= side)) || y < 0 || y > 255) return;
    core.command(kind, x, y, z, r);
    edits.push([tickNumber, kind, x, y, z, r, stroke ?? edits.length + 1]);
  };
  if (data.t === "act") commit(data.kind, data.x ?? 0, 0, data.z ?? 0, 0, data.stroke);
  if (data.t === "ticks") for (let i = 0; i < data.n; i++) tick(core);
  if (data.t === "paint") {
    const hit = pick(core, data.ray);
    if (hit) commit(data.kind, ...brush(hit, data.kind), data.r, data.stroke);
  }
  if (data.t === "act" || data.t === "paint") fresh = true;
};
