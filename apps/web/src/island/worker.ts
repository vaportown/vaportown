// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The island lives here, away from the page. When a device is too slow, its clock
// slows down and the page stays responsive. No tick is ever skipped.
import { TX, TY, TZ, X, Y, Z, beastInts, brush, partBytes, Stat, ticksPerSecond, tileBytes, type Command, type Kernel, type Ray, type Reply } from "./model";

const post = (data: Reply, transfer: Transferable[] = []) => self.postMessage(data, { transfer });
let core: Kernel | undefined,
  rate = 1,
  last = 0,
  owed = 0,
  waiting = false,
  fresh = false,
  first = true,
  cost = 0,
  aim: Ray | null = null;
let spare: { sheet: ArrayBuffer; skin: ArrayBuffer } | undefined;

const copy = (w: Kernel, at: number, bytes: number, into?: ArrayBuffer) => {
  const out = into?.byteLength === bytes ? into : new ArrayBuffer(bytes);
  new Uint8Array(out).set(new Uint8Array(w.memory.buffer, at, bytes));
  return out;
};
const pick = (w: Kernel, ray: Ray) => (w.pick(...ray) ? new Int32Array(w.memory.buffer, w.hit(), 6).slice() : null);

function show(w: Kernel) {
  w.look();
  const stat = new Int32Array(w.memory.buffer, w.stat(), 32).slice();
  const changed = w.pack();
  const all = first ? copy(w, w.cells(), X * Y * Z * 2) : null;
  const view = {
    t: "view" as const,
    all,
    packed: copy(w, w.packed(), all ? 0 : changed * tileBytes),
    changed: all ? 0 : changed,
    sheet: copy(w, w.sheet(), X * Z * 4, spare?.sheet),
    skin: copy(w, w.skin(), TX * TY * TZ * 4, spare?.skin),
    parts: copy(w, w.parts(), stat[Stat.parts]! * partBytes),
    beasts: copy(w, w.beasts(), stat[Stat.beasts]! * beastInts * 4),
    stat,
    event: new Int32Array(w.memory.buffer, w.event(), 8).slice(),
    aim: null as [number, number, number] | null,
    cost,
  };
  const hit = aim && pick(w, aim);
  if (hit) view.aim = [hit[3]!, hit[4]!, hit[5]!];
  spare = undefined;
  first = fresh = false;
  waiting = true;
  post(view, [view.packed, view.sheet, view.skin, view.parts, view.beasts, ...(all ? [all] : [])]);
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
  owed = rate ? Math.min(owed + ((now - last) / 1000) * ticksPerSecond * rate, rate * 2) : 0;
  last = now;
  const stop = now + 28;
  while (owed >= 1 && performance.now() < stop) {
    tick(w);
    owed--;
  }
  if (fresh && !waiting) show(w);
  setTimeout(loop, rate ? 4 : 30);
}

async function start(seed: number) {
  const res = await fetch(new URL("./island.wasm", import.meta.url));
  if (!res.ok) throw Error("The island did not download. Reload to try again.");
  core = (await WebAssembly.instantiate(await res.arrayBuffer())).instance.exports as unknown as Kernel;
  core.start(seed);
  fresh = true;
  last = performance.now();
  loop();
}

self.onmessage = ({ data }: MessageEvent<Command>) => {
  if (data.t === "start") {
    start(data.seed).catch((e: unknown) => post({ t: "failed", message: e instanceof Error ? e.message : String(e) }));
    return;
  }
  if (data.t === "run") rate = data.rate;
  if (data.t === "drawn") {
    waiting = false;
    spare = data;
  }
  if (data.t === "aim") {
    aim = data.ray;
    fresh = true;
  }
  if (!core) return;
  if (data.t === "act") core.command(data.kind, data.x ?? 0, 0, data.z ?? 0, 0);
  if (data.t === "ticks") for (let i = 0; i < data.n; i++) tick(core);
  if (data.t === "paint") {
    const hit = pick(core, data.ray);
    if (hit) core.command(data.kind, ...brush(data.kind, data.r, hit), data.r);
  }
  if (data.t === "act" || data.t === "paint") fresh = true;
};
