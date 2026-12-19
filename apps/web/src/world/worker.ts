// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { trial } from "./timing";
import { personalize, frameOf } from "./sculpt";
import { shapeOf } from "./look";
import { dress, outfit, type Frame } from "./wardrobe";
import { readCapture } from "./capture";
import { unpack, bones, frameCount, record, stride, drawSize, type Command, type Reply } from "./model";

type Kernel = {
  memory: WebAssembly.Memory;
  reserve(bytes: number): number;
  load_model(): number;
  raster(level: number): number;
  output(): number;
  clip(mode: number, wind: number, physics: number): number;
  stride(): number;
  inputs(n: number): number;
  draw(w: number, h: number): number;
};

const post = (data: Reply, transfer: Transferable[] = []) => self.postMessage(data, { transfer });

async function asset(url: URL, limit: number, compressed = false, signal?: AbortSignal) {
  const res = await fetch(url, signal ? { signal } : undefined);
  if (!res.ok || !res.body) throw Error("Missing asset");
  const stream = compressed ? res.body.pipeThrough(new DecompressionStream("gzip")) : res.body;
  const dst = new Uint8Array(limit),
    reader = stream.getReader();
  let n = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return dst.subarray(0, n);
    if (n + value.byteLength > limit) {
      await reader.cancel();
      throw Error("Asset too large");
    }
    dst.set(value, n);
    n += value.length;
  }
}
let source: Uint8Array | undefined,
  worn = outfit,
  shaped = 0,
  frame: Frame | undefined;
function load(kernel: Kernel, model: Uint8Array) {
  const base = kernel.reserve(model.length);
  if (!base || kernel.stride() !== stride) throw Error("Wrong kernel");
  new Uint8Array(kernel.memory.buffer, base, model.length).set(model);
  if (!kernel.load_model()) throw Error("Invalid model");
  const header = new DataView(model.buffer),
    offset = 16 + bones * 12;
  const count = header.getUint32(8, true);
  const vertices = model.subarray(offset, offset + count * record);
  const indices = new Uint16Array(model.buffer, offset + vertices.length, header.getUint32(12, true));
  return { vertices, indices };
}
async function start(): Promise<Kernel> {
  const captured = self.name === "scan";
  const [program, compressed] = await Promise.all([
    asset(new URL("./character.wasm", import.meta.url), 192_000),
    asset(
      captured ? new URL("./athlete.bin", import.meta.url) : new URL("./mira.bin", import.meta.url),
      1_000_000,
      true,
    ),
  ]);
  const { model, table } = captured ? readCapture(compressed) : { model: unpack(compressed), table: undefined };
  const kernel = (await WebAssembly.instantiate(program)).instance.exports as unknown as Kernel;
  if (!captured) source = model;
  const geometry = load(kernel, captured ? model : dress(model, worn));
  post({ kind: "model", ...geometry, table }, table ? [model.buffer, table.buffer] : [geometry.vertices.buffer]);
  return kernel;
}

const ready = start().catch(() => {
  post({ kind: "error" });
  return null;
});
let software = 0;
self.onmessage = async ({ data }: MessageEvent<Command>) => {
  const k = await ready;
  if (!k) return;
  const start = performance.now();
  try {
    if (data.kind === "blocks") {
      software = k.inputs(drawSize + data.data.length);
      if (!software) throw Error("Terrain size");
      new Float32Array(k.memory.buffer, software + 4 * drawSize, data.data.length).set(data.data);
    } else if (data.kind === "draw" || data.kind === "probe") {
      if (!software || data.values.length !== drawSize) throw Error("Bad frame");
      new Float32Array(k.memory.buffer, software, drawSize).set(data.values);
      if (data.kind === "probe") {
        const times = trial(data.reverse, (split) => {
          // Split follows the camera basis, target and scale.
          new Float32Array(k.memory.buffer, software, drawSize)[stride + 13] = split;
          if (!k.draw(data.w, data.h)) throw Error("Canvas size");
        });
        post({ kind: "timing", run: data.run, ...times });
        return;
      }
      const offset = k.draw(data.w, data.h);
      if (!offset) throw Error("Canvas size");
      const bytes = new Uint8ClampedArray(k.memory.buffer, offset, data.w * data.h * 4).slice();
      post({ kind: "pixels", bytes, w: data.w, h: data.h }, [bytes.buffer]);
    } else if (data.kind === "grid") {
      const wear = data.wear ?? outfit,
        shape = data.shape ?? 0;
      let geometry;
      if (source && (worn !== wear || shaped !== shape)) {
        if (shapeOf(shape).body && !frame) {
          try {
            const bytes = await asset(
              new URL("./theo.bin", import.meta.url),
              400_000,
              true,
              AbortSignal.timeout(12_000),
            );
            frame = frameOf(bytes, source);
          } catch {
            post({ kind: "missing-frame" });
            return;
          }
        }
        geometry = load(k, personalize(source, wear, shape, frame));
        worn = wear;
        shaped = shape;
      }
      const n = k.raster(data.level);
      if (!n) throw Error("Voxel budget");
      const cells = software ? new Uint8Array(0) : new Uint8Array(k.memory.buffer, k.output(), n * record).slice();
      post(
        { ...data, ...(geometry ? { geometry } : {}), cells, count: n, ms: performance.now() - start },
        geometry ? [cells.buffer, geometry.vertices.buffer] : [cells.buffer],
      );
    } else {
      const offset = k.clip(data.mode, data.wind, Number(data.physics));
      if (!offset) throw Error("Motion budget");
      const frames = new Float32Array(k.memory.buffer, offset, frameCount * stride).slice();
      post({ ...data, frames, ms: performance.now() - start }, [frames.buffer]);
    }
  } catch {
    post({ kind: "error" });
  }
};
