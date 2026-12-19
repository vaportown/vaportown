// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { gunzipSync } from "node:zlib";
import fc from "fast-check";
import {
  bones,
  field,
  frameCount,
  joint,
  rate,
  record,
  sample,
  state,
  stride,
  unpack,
} from "../../apps/web/src/world/model.ts";
import { stance } from "../../apps/web/src/npc/stance.ts";
import { readCapture, squat } from "../../apps/web/src/world/capture.ts";
import { applyLoad, bind, indentation, marker, normal, point, response, shift } from "../../apps/web/src/world/load.ts";
import { camera, softwarePose } from "../../apps/web/src/world/render.ts";
import { decode, encode, initial } from "../../apps/web/src/world/score.ts";

const file = (name: string) => readFileSync(new URL("../../apps/web/src/world/" + name, import.meta.url));
const program = new WebAssembly.Module(file("character.wasm"));
const columns = gunzipSync(file("mira.bin"));
const model = unpack(columns);

function instance() {
  const wasm = new WebAssembly.Instance(program);
  const k = wasm.exports as WebAssembly.Exports & {
    memory: WebAssembly.Memory;
    reserve(n: number): number;
    load_model(): number;
    clip(mode: number, wind: number, secondary: number): number;
    stride(): number;
    raster(level: number): number;
    output(): number;
    inputs(n: number): number;
    draw(w: number, h: number): number;
  };
  const load = (b: Uint8Array) => {
    const addr = k.reserve(b.length);
    assert.ok(addr);
    new Uint8Array(k.memory.buffer, addr, b.length).set(b);
    return k.load_model();
  };
  assert.equal(load(model), 1);
  const clip = (mode: number, physics = 1) => {
    const addr = k.clip(mode, 0.77, physics);
    assert.ok(addr);
    return new Float32Array(k.memory.buffer, addr, frameCount * stride).slice();
  };
  return { k, load, clip };
}

describe("World character and pose links", () => {
  it("round trips the settings, including the camera seam and last frame", () => {
    const int = (min: number, max: number) => fc.integer({ min, max });
    fc.assert(
      fc.property(
        fc.record({
          physics: fc.boolean(),
          rig: fc.boolean(),
          level: int(6, 12),
          focus: int(0, 2),
          mode: int(0, 2),
          costume: int(0, 2),
          light: int(0, 1),
          yaw: int(-3141, 3141).map((x) => x / 1000),
          tilt: int(-350, 1000).map((x) => x / 1000),
          time: int(0, 479).map((x) => x / rate),
          breeze: int(0, 100).map((x) => x / 100),
          split: fc.oneof(
            fc.constant(0),
            fc.constant(1),
            int(5, 95).map((x) => x / 100),
          ),
          zoom: int(60, 270).map((x) => x / 100),
        }),
        (input) => {
          const view = { ...initial(), ...input };
          const url = encode(view);
          assert.ok(url.length <= 64);
          assert.deepEqual(decode(url), view);
          assert.equal(decode(url + "."), null);
          assert.equal(decode(url.slice(0, 4) + "0" + url.slice(4)), null);
        },
      ),
    );
    for (const yaw of [-Math.PI, Math.PI, Math.PI - 0.000002]) {
      const saved = encode({ ...initial(), yaw, time: 3.9999 });
      const view = decode(saved)!;
      assert.equal(encode(view), saved);
      assert.equal(view.time, 479 / 120);
    }
  });
  it("rejects malformed data as a whole", () => {
    const link = encode(initial());
    const limits = [
      [6, 12],
      [0, 2],
      [0, 2],
      [0, 2],
      [0, 1],
      [0, 1],
      [0, 1],
      [0, 100],
      [0, 100],
      [60, 270],
      [-3141, 3141],
      [-350, 1000],
      [0, 479],
    ];
    for (const [i, [min, max]] of limits.entries()) {
      for (const n of [min - 1, max + 1, "1e1", " 1", "-0", "", ...(i === 8 ? [1, 4, 96, 99] : [])]) {
        const fields = link.split(".");
        fields[i + 1] = String(n);
        assert.equal(decode(fields.join(".")), null);
      }
    }
    assert.equal(decode(link + "x".repeat(5000)), null);
    assert.equal(decode(link.replace("m1", "m2")), null);
  });
  it("restores the pinned vertex bytes, bounds inputs and rejects a broken triangle", () => {
    assert.deepEqual(WebAssembly.Module.imports(program), []);
    assert.ok(file("mira.bin").length < 260_000);
    assert.ok(file("character.wasm").length < 120_000);
    assert.equal(
      createHash("sha256").update(model).digest("hex"),
      "40534720e483be24b56ff66263401878bfe9bb6677478b6b62faeb39da3c6ed7",
    );
    fc.assert(
      fc.property(fc.integer({ min: 0, max: columns.length - 1 }), (n) => {
        assert.throws(() => unpack(columns.subarray(0, n)));
      }),
    );
    const { k, load } = instance();
    assert.equal(k.reserve(2_000_001), 0);
    assert.equal(k.raster(5), 0);
    assert.equal(k.raster(13), 0);
    assert.equal(k.clip(3, 0.05, 1), 0);
    assert.equal(k.clip(1, NaN, 1), 0);
    assert.equal(k.inputs(1), 0);
    assert.equal(k.draw(800, 720), 0);
    const damaged = model.slice();
    damaged[16 + 12 * bones + 15] = bones;
    assert.equal(load(damaged), 0);
    assert.equal(k.raster(8), 0);
    assert.equal(load(model.slice().fill(255, -2)), 0);
    assert.equal(load(model.slice().fill(255, 16, 20)), 0);
    assert.equal(load(model), 1);
  });

  it("only emits occupied grid centers, with a bounded working set across changes", () => {
    const { k } = instance();
    const counts = [3437, 16295, 62681, 209433, 305653, 427771, 574755];
    const finest = [6, 9, 10, 10, 10, 11, 12];
    for (const level of [8, 6, 7, 9, 10, 11, 12, 8]) {
      const n = k.raster(level);
      assert.equal(n, counts[level - 6]);
      const grid = new DataView(k.memory.buffer, k.output(), n * record);
      const unique = level === 8 ? new Set<number>() : null;
      let min = 12,
        max = 0;
      for (let j = 0; j < grid.byteLength; j += record) {
        const band = grid.getUint8(j + 7);
        min = Math.min(min, band);
        max = Math.max(max, band);
        const step = 1 << (15 - band);
        let key = 0;
        for (const i of [0, 2, 4]) {
          const v = grid.getUint16(j + i, true);
          if (v % step !== step / 2) assert.fail("Off-center cube");
          key = key * 65536 + v;
        }
        unique?.add(key);
      }
      if (unique) assert.equal(unique.size, n);
      assert.equal(min, Math.min(level, 9));
      assert.equal(max, finest[level - 6]);
      assert.ok(k.memory.buffer.byteLength <= 32 * 1024 * 1024);
    }
  });

  it("keeps limb and ribbon lengths, signed volumes and ground contacts stable over three loops", () => {
    const { k, clip } = instance();
    assert.equal(k.stride(), stride);
    const delta = (a: number[], b: number[]) => Math.hypot(...a.map((x, i) => x - b[i]));
    for (const mode of [0, 1, 2]) {
      const data = clip(mode);
      assert.ok(data.every(Number.isFinite));
      const p = new Float32Array(stride);
      let peak = 0;
      for (let i = 0; i < frameCount; i++) {
        sample(p, data, i / rate);
        for (const n of [6, 7, 9, 10, 18, 19, 20, 24, 25, 26, 27, 28, 29, 30, 31]) {
          const length = (v: Float32Array) => delta(joint(v, n), joint(v, n + 1));
          assert.ok(Math.abs(length(p) - length(data)) < 0.00001);
        }
        for (const t of [state + 8, state + 12]) {
          assert.ok(p[t] > 0 && p[t] < 0.015);
          assert.ok(Math.abs(p[t + 1]) < 0.002);
          assert.ok(p[t + 2] > 0.96);
          assert.ok(p[t + 3] < 0.04);
        }
        if (mode !== 1) continue;
        const t = i / rate;
        const flight = t >= 1.38 && t < 1.88;
        const rise = flight ? 4.905 * (t - 1.38) * (1.88 - t) : 0;
        assert.ok(Math.abs(p[state + 6] - rise) < 0.00001);
        peak = Math.max(peak, rise);
        if (!flight) for (const j of [8, 11]) assert.ok(delta(joint(data, j), joint(p, j)) < 0.00001);
      }
      if (mode === 1) assert.ok(peak > 0.306 && peak < 0.307);
      assert.ok(delta(joint(data, 32), joint(p, 32)) < 0.02, "Scarf continuity at loop boundary");
    }
    const rigid = clip(1, 0);
    for (let i = 0; i < frameCount; i++) {
      assert.ok(rigid.subarray(i * stride + field, (i + 1) * stride).every((x) => x === 0));
    }
  });

  it("replays a CPU frame exactly after changing density and seeking", () => {
    const { k, clip } = instance();
    const frames = clip(1),
      pose = new Float32Array(stride);
    const view = initial();
    const addr = k.inputs(stride + 24);
    const frame = (time: number) => {
      view.time = time;
      sample(pose, frames, time);
      const values = softwarePose(camera(128, 192, view, pose), view, pose);
      new Float32Array(k.memory.buffer, addr, values.length).set(values);
      const pixels = k.draw(128, 192);
      assert.ok(pixels);
      return new Uint32Array(k.memory.buffer, pixels, 128 * 192).slice();
    };
    assert.equal(k.draw(4096, 4096), 0);
    assert.ok(k.raster(7));
    const start = frame(1.625);
    assert.ok(start.filter(Boolean).length > 1000);
    assert.ok(k.raster(8));
    assert.notDeepEqual(frame(1.625), start);
    assert.notDeepEqual(frame(1.125), start);
    assert.ok(k.raster(7));
    assert.deepEqual(frame(1.625), start);
  });
});

describe("World standing scan", () => {
  const bytes = file("athlete.bin");
  const raw = gunzipSync(bytes);
  const { model: scan, table } = readCapture(raw);
  const delta = (a: number[], b: number[]) => Math.hypot(...a.map((x, i) => x - b[i]!));

  it("pins the source credit, transfer budget and all seven occupied grids", () => {
    assert.ok(bytes.length < 250_000);
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      "0ae0b3d5910905b3ef45d4e19c613e9b6c4821315b9ec2f15f737d86004cec72",
    );
    assert.match(raw.toString("utf8", 0, 512), /Digital Reality Lab.*HSR0081-Body-074.*CC BY 4.0/);
    assert.equal(table.byteLength, 10560);
    const { k, load } = instance();
    assert.equal(load(scan), 1);
    const counts = [3010, 12690, 45656, 151426, 196595, 243563, 308692];
    for (let level = 6; level <= 12; level++) {
      assert.equal(k.raster(level), counts[level - 6]);
      assert.ok(k.memory.buffer.byteLength <= 32 * 1024 * 1024);
    }
  });
  it("rejects truncated, mixed and non-rigid captures", () => {
    assert.throws(() => readCapture(columns));
    assert.throws(() => readCapture(new Uint8Array(1_000_001)));
    assert.throws(() => readCapture(raw.subarray(0, 50)));
    assert.throws(() => readCapture(raw.subarray(0, -1)));
    const broken = Buffer.from(raw);
    broken.writeFloatLE(NaN, 512);
    assert.throws(() => readCapture(broken), /samples/);
    broken.writeFloatLE(0.6, 512);
    assert.throws(() => readCapture(broken), /transform/);
    const corrupt = Buffer.from(raw);
    const n = new DataView(scan.buffer).getUint32(8, true);
    corrupt[512 + table.byteLength + 16 + 12 * bones + 15 * n] = 8;
    assert.throws(() => readCapture(corrupt), /joint/);
    for (const [t, mode, depth] of [
      [Infinity, 1, 1],
      [0, 3, 1],
      [1, 1, -0.1],
      [1, 1, NaN],
    ]) {
      assert.throws(() => squat(new Float32Array(stride), table, t!, mode!, depth!));
    }
  });
  it("keeps both shoes fixed and the knees within 0.15 mm of the NPC solver", () => {
    const p = new Float32Array(stride);
    const atRest = new Float32Array(stride);
    squat(atRest, table, 0, 0, 1);
    const view = new DataView(scan.buffer);
    const feet = [0, 0];
    for (let i = 16 + 12 * bones, j = 0; j < view.getUint32(8, true); j++, i += record) {
      const y = (view.getInt16(i + 2, true) * 1.8) / 32768 - shift[1];
      if (y > 0.1249) continue;
      feet[Number(view.getInt16(i, true) > 0)]++;
      assert.equal(scan[i + 19], 6);
      assert.equal(scan[i + 11], 0);
      assert.deepEqual([...scan.subarray(i + 16, i + 19), ...scan.subarray(i + 20, i + 23)], [0, 0, 0, 0, 0, 0]);
    }
    assert.ok(feet.every((n) => n > 100));
    for (const pace of [0, 1, 2])
      for (const depth of [0, 0.02, 0.5, 1]) {
        for (let j = 0; j <= frameCount; j++) {
          squat(p, table, j / rate, pace, depth);
          const t = depth * (0.5 - 0.5 * Math.cos((2 * Math.PI * j * (1 + pace)) / frameCount));
          const { targets } = stance(t);
          assert.ok(Math.abs(t - p[state + 8]!) < 1e-6);
          assert.deepEqual(p.subarray(48, 56), atRest.subarray(48, 56));
          for (const [i, { hip, knee, ankle }] of targets.entries()) {
            const id = 6 + 3 * i;
            assert.ok(delta(joint(p, id), hip.toArray()) < 1e-6);
            assert.ok(delta(joint(p, id + 1), knee.toArray()) < 0.00015);
            assert.ok(delta(joint(p, id + 2), ankle.toArray()) < 1e-6);
          }
        }
      }
  });
  it("tracks the same surface under load, after release and across a seek", () => {
    const p = new Float32Array(stride);
    const v = new DataView(scan.buffer);
    let hits = 0;
    for (let i = 16 + 12 * bones, j = 0; j < v.getUint32(8, true); i += record, j++) {
      if (!point.every((coord, k) => v.getInt16(i + k * 2, true) === coord)) continue;
      assert.equal(scan[i + 19], 4);
      assert.equal(scan[i + 11], 0);
      assert.ok(normal.every((n, k) => v.getInt8(i + 16 + k) === -n && v.getInt8(i + 20 + k) === 0));
      hits++;
    }
    assert.equal(hits, 1);
    squat(p, table, 0, 0, 1);
    assert.ok(delta(marker(p, false), bind) < 1e-6);
    const data = response(0, 1);
    assert.equal(data.byteLength, 7680);
    const value = (frame: number, strength = 1) => {
      squat(p, table, frame / rate, 0, 1);
      applyLoad(p, data, frame / rate, strength);
      const d = indentation(p);
      assert.ok(Math.abs(delta(marker(p, false), marker(p, true)) - Math.abs(d)) < 0.00002);
      return d;
    };
    const low = value(250);
    assert.ok(low > 0.0072 && low < 0.0074);
    assert.equal(value(250, 0.5), low / 2);
    assert.ok(value(10) > 0.0127);
    assert.ok(value(262) < 0);
    assert.equal(value(250, 0), 0);
    assert.equal(value(250), low);
    assert.equal(value(250 + frameCount), low);
  });
});
