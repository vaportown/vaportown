// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The island lives here, away from the page. When a device is too slow, its clock
// slows down and the page stays responsive. No tick is ever skipped.
import { beastInts, brush, layout, partBytes, roofBytes, Stat, ticksPerSecond, unit, type Command, type Kernel, type Ray, type Reply, type V3, type View } from "./model";

const post = (data: Reply, transfer: Transferable[] = []) => self.postMessage(data, { transfer });
let core: Kernel | undefined,
  rate = 1,
  last = 0,
  owed = 0,
  waiting = false,
  fresh = false,
  views = 0,
  side = 0,
  cost = 0,
  at: V3 = [0, 0, 0],
  eye: V3 = [0, 0, 0],
  ray: Ray | null = null;
const spare: ArrayBuffer[] = [];

const pick = (w: Kernel, ray: Ray) => (w.pick(...ray) ? new Int32Array(w.memory.buffer, w.hit(), 4).slice() : null);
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
  const blocks = w.pack(views < 8 ? 640 : 128, views < 16 ? 9000 : 900, (at[0] + eye[0]) / 2 | 0, (at[2] + eye[2]) / 2 | 0);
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
  const view: View = {
    t: "view",
    buffer,
    ...size,
    stat,
    event: new Int32Array(w.memory.buffer, w.event(), 8).slice(),
    aim: hit ? [hit[0]! / 256, hit[1]! / 256, hit[2]! / 256] : null,
    level: w.ground(at[0] | 0, at[2] | 0) / unit,
    under: under(w),
    left: views < 8 && blocks === 640,
    cost,
  };
  views++;
  fresh = view.left;
  waiting = true;
  post(view, [buffer]);
}

function tick(w: Kernel) {
  const t = performance.now();
  w.step();
  cost = performance.now() - t;
  fresh = true;
}

function loop() {
  const w = core;
  if (!w) return;
  const now = performance.now();
  // The whole world arrives before its clock starts.
  owed = rate && views > 8 ? Math.min(owed + ((now - last) / 1000) * ticksPerSecond * rate, rate * 2) : 0;
  last = now;
  const stop = now + 28;
  while (owed >= 1 && performance.now() < stop) {
    tick(w);
    owed--;
  }
  if ((fresh || views <= 8) && !waiting) show(w);
  setTimeout(loop, rate ? 4 : 16);
}

async function start(seed: number, shift: number) {
  const file = await fetch(new URL("./island.wasm", import.meta.url)).then((res) => (res.ok ? res.arrayBuffer() : null)).catch(() => null);
  if (!file) throw Error("The island did not download. Reload to try again.");
  const w = (await WebAssembly.instantiate(file)).instance.exports as unknown as Kernel;
  w.start(seed, shift);
  core = w;
  last = performance.now();
  loop();
}

self.onmessage = ({ data }: MessageEvent<Command>) => {
  if (data.t === "start") {
    start(data.seed, data.shift).catch((e: unknown) => {
      // A device short of memory stops the program with a bare code, which helps no one.
      const known = e instanceof Error && e.message.startsWith("The island");
      post({ t: "failed", message: known ? e.message : `The island could not start. Close other tabs and reload${data.shift > 10 ? ", or add ?size=1024 to the address for a smaller one" : ""}.` });
    });
    return;
  }
  if (data.t === "run") rate = data.rate;
  if (data.t === "drawn") {
    waiting = false;
    if (spare.length < 2) spare.push(data.buffer);
  }
  if (data.t === "gaze") {
    ({ at, eye, ray } = data);
    fresh = true;
  }
  if (!core) return;
  if (data.t === "check") post({ t: "checked", drift: core.drift(), digest: core.digest() >>> 0 });
  if (data.t === "act") core.command(data.kind, data.x ?? 0, 0, data.z ?? 0, 0);
  if (data.t === "ticks") for (let i = 0; i < data.n; i++) tick(core);
  if (data.t === "paint") {
    const hit = pick(core, data.ray);
    if (hit) core.command(data.kind, ...brush(hit), data.r);
  }
  if (data.t === "act" || data.t === "paint") fresh = true;
};
