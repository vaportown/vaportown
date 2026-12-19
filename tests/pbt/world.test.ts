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
  canvasSize,
  field,
  frameCount,
  joint,
  positions,
  rate,
  record,
  sample,
  state,
  stride,
  drawSize,
  unpack,
} from "../../apps/web/src/world/model.ts";
import { headland } from "../../apps/web/src/world/headland.ts";
import { dress, outfit, validWear } from "../../apps/web/src/world/wardrobe.ts";
import { frameOf, personalize } from "../../apps/web/src/world/sculpt.ts";
import {
  shapeOf,
  shapeKey,
  colorsOf,
  colorKey,
  limitFor,
  shapeLimit,
  colorLimit,
  preset,
  styles,
  scales,
} from "../../apps/web/src/world/look.ts";
import { stance } from "../../apps/web/src/npc/stance.ts";
import { readCapture, squat } from "../../apps/web/src/world/capture.ts";
import { applyLoad, bind, indentation, marker, normal, point, response, shift } from "../../apps/web/src/world/load.ts";
import { camera, softwarePose } from "../../apps/web/src/world/render.ts";
import { decode, encode, initial } from "../../apps/web/src/world/score.ts";

const file = (name: string) => readFileSync(new URL("../../apps/web/src/world/" + name, import.meta.url));
const program = new WebAssembly.Module(file("character.wasm"));
const columns = gunzipSync(file("mira.bin"));
const source = unpack(columns);
const model = dress(source, outfit);
const offsets = Uint8Array.from(gunzipSync(file("theo.bin")));
const frame = frameOf(offsets, source);
function build(body: number, style: number, sign: number) {
  const v = { ...shapeOf(0), body, style };
  for (const k of scales) v[k] = sign * limitFor(k);
  return shapeKey(v);
}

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
          shape: fc.oneof(fc.constant(0), int(0, shapeLimit - 1)),
          colors: fc.oneof(fc.constant(0), int(0, colorLimit - 1)),
          rig: fc.boolean(),
          level: int(6, 12),
          focus: int(0, 3),
          wear: fc.oneof(
            fc.constant(0),
            int(0, 15).map((n) => 1 + 2 * n),
          ),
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
          assert.deepEqual(
            decode(url, true),
            view.wear === outfit && view.focus !== 3 && !view.shape && !view.colors ? view : null,
          );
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
  it("packs every field reversibly, preserving unedited links and rejecting noncanonical profiles", () => {
    assert.ok(shapeLimit * colorLimit < 2 ** 48);
    assert.deepEqual(preset(0), { shape: 0, colors: 0 });
    const original = encode(initial());
    assert.ok(original.startsWith("#m1."));
    assert.ok(encode({ ...initial(), wear: 1 }).startsWith("#m2."));
    const prefix = original.replace("m1", "m3") + ".31.";
    for (const invalid of [
      "",
      "0",
      "+1",
      "01",
      "-1",
      "1.1",
      "ABC",
      " 1",
      "1 ",
      "!",
      (shapeLimit * colorLimit).toString(36),
      "zzzzzzzzzzzzzz",
    ]) {
      assert.equal(decode(prefix + invalid), null);
    }
    for (let i = 0; i < colorLimit; i++) assert.equal(colorKey(colorsOf(i)), i);
    fc.assert(fc.property(fc.integer({ min: 0, max: shapeLimit - 1 }), (k) => assert.equal(shapeKey(shapeOf(k)), k)));
    const end = { ...initial(), shape: shapeLimit - 1, colors: colorLimit - 1 };
    assert.deepEqual(decode(encode(end)), end);
    for (const k of scales) {
      const a = shapeOf(0);
      for (let i = -limitFor(k); i <= limitFor(k); i++) {
        a[k] = i;
        assert.deepEqual(shapeOf(shapeKey(a)), a);
      }
      a[k] = limitFor(k) + 1;
      assert.throws(() => shapeKey(a));
    }
    for (const i of [-1, 1.01, NaN, Infinity]) {
      assert.throws(() => shapeOf(i));
      assert.throws(() => colorsOf(i));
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
    const fitted = link.replace("m1", "m2");
    for (const suffix of [".-1", ".2", ".32", ".31", ".01", ".13.1", ".1."]) {
      assert.equal(decode(fitted + suffix), null);
    }
  });
  it("restores the pinned vertex bytes, bounds inputs and rejects a broken triangle", () => {
    assert.deepEqual(WebAssembly.Module.imports(program), []);
    assert.ok(file("mira.bin").length < 260_000);
    assert.ok(file("character.wasm").length < 120_000);
    assert.equal(
      createHash("sha256").update(model).digest("hex"),
      "0d89018ab9e4c8f1427c2a7b844341367aff0d0df4a00eed6776dfeac6d70ab1",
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

  it("checks the optional frame before binding and never changes the shared kit", () => {
    assert.ok(file("theo.bin").length < 6000);
    assert.throws(() => frameOf(offsets.subarray(0, -1), source));
    assert.throws(() => frameOf(offsets.slice().fill(0, 0, 4), source));
    assert.throws(() => frameOf(offsets.slice().fill(0, 4, 8), source));
    const bad = Uint8Array.from(offsets);
    new DataView(bad.buffer).setInt16(8, 32767, true);
    assert.throws(() => frameOf(bad, source));
    assert.throws(() => personalize(source, outfit, preset(1).shape));
    const saved = source.slice();
    const form = personalize(source, 0, build(1, 1, 0), frame);
    assert.notDeepEqual(form, dress(source, 0));
    for (let style = 0; style < styles.length; style++)
      assert.deepEqual(personalize(source, 0, build(1, style, 0), frame), form);
    assert.deepEqual(source, saved);
    assert.deepEqual(personalize(source, outfit, 0, frame), model);
  });

  it("keeps the rounded canvas within the renderer's pixel budget", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 16384 }),
        fc.integer({ min: 1, max: 16384 }),
        fc.integer({ min: 25, max: 500 }),
        fc.boolean(),
        (cw, ch, pct, cpu) => {
          const [w, h] = canvasSize(cw, ch, pct / 100, cpu);
          assert.ok(w >= 1 && h >= 1 && w <= 4096 && h <= 4096);
          assert.ok(w * h <= (cpu ? 420000 : 1800000));
        },
      ),
    );
    // The common desktop viewport used to round both dimensions up.
    const [w, h] = canvasSize(947, 800, 1, true);
    assert.deepEqual([w, h], [705, 595]);
    const { k, load, clip } = instance();
    const blocks = headland();
    const addr = k.inputs(drawSize + blocks.length);
    assert.ok(addr);
    new Float32Array(k.memory.buffer, addr + drawSize * 4, blocks.length).set(blocks);
    const pose = clip(1).subarray(0, stride);
    const v = initial();
    const values = softwarePose(camera(w, h, v, pose), v, pose);
    new Float32Array(k.memory.buffer, addr, drawSize).set(values);
    for (const level of [8, 9, 10, 11, 12, 8]) {
      if (level === 9) assert.equal(load(personalize(source, outfit, build(1, 8, 1), frame)), 1);
      assert.ok(k.raster(level) > 0);
      const bytes = k.memory.buffer.byteLength;
      assert.ok(k.draw(w, h));
      assert.equal(k.memory.buffer.byteLength, bytes);
      assert.ok(bytes <= 32 * 1024 * 1024);
    }
  });

  it("fits both bodies and every cut into the worker without reallocating an oversized grid", () => {
    const { k, load } = instance();
    const seen = new Set<number>();
    for (let body = 0; body <= 1; body++)
      for (let style = 0; style < styles.length; style++) {
        const b = personalize(source, outfit, build(body, style, body ? 1 : -1), frame);
        const view = new DataView(b.buffer);
        const n = view.getUint32(8, true);
        assert.ok(n < 25000 && view.getUint32(12, true) < 130000);
        let hair = 0;
        for (let i = 0; i < n; i++) {
          const o = 16 + 12 * bones + record * i;
          if (b[o + 6] === 5) hair++;
          assert.equal(b[o + 7], 0);
          assert.ok(view.getInt16(o + 2, true) > -1024);
        }
        assert.equal(hair === 0, style === 6);
        assert.equal(load(b), 1);
        const count = k.raster(8);
        assert.ok(count > 44000 && count < 68500);
        seen.add(count);
      }
    assert.ok(seen.size >= styles.length);
    // High-volume twists used to trigger an allocator doubling on the
    // very last tier. Exercise all sizes in one persistent instance.
    for (const level of [6, 7, 8, 9, 10, 11, 12, 8]) {
      assert.ok(k.raster(level) > 0);
      assert.ok(k.memory.buffer.byteLength <= 32 * 1024 * 1024);
    }
  });

  it("bounds every layer combination and never feeds part ids to the kernel", () => {
    const { k, load } = instance();
    assert.equal(load(source), 0);
    const original = source.slice();
    const bad = source.slice();
    bad[16 + 12 * bones + 7] = 99;
    assert.throws(() => dress(bad, outfit));
    assert.throws(() => unpack(columns, "scan"));
    for (const n of [-1, 2, 4, 16, 32, 33, 1.25, NaN, Infinity]) assert.throws(() => dress(source, n));
    let total = 0;
    for (let wear = 0; wear <= outfit; wear++) {
      if (!validWear(wear)) continue;
      const b = dress(source, wear);
      const h = new DataView(b.buffer);
      const n = h.getUint32(8, true),
        offset = 16 + bones * 12;
      assert.equal(load(b), 1);
      assert.ok(k.raster(8) > 40_000);
      const colors = new Set<number>();
      for (let i = offset; i < offset + n * record; i += record) {
        assert.equal(b[i + 7], 0);
        colors.add(b[i + 6]!);
      }
      if (!wear) assert.deepEqual(colors, new Set([16, 17, 18, 23]));
      assert.equal(colors.has(4), !!(wear & 2));
      total++;
    }
    assert.equal(total, 17);
    assert.deepEqual(source, original);
    assert.ok(k.memory.buffer.byteLength <= 32 * 1024 * 1024);
  });

  it("closes the form and paints the same moving surface", () => {
    const form = dress(source, 0),
      clothes = dress(source, 1);
    const start = 16 + 12 * bones;
    // Match bind positions and motion channels. The imported eye backs
    // are open inside the head, outside the five reconstructed seams.
    const point = (b: Uint8Array, i: number) =>
      [...b.subarray(i, i + 6), b[i + 11], ...b.subarray(i + 15, i + 23)].join();
    const key = (data: Uint8Array) => {
      const h = new DataView(data.buffer);
      const count = h.getUint32(8, true),
        ids = new Map<string, number>();
      const id = Array.from({ length: count }, (_, j) => {
        const p = point(data, start + j * record);
        if (!ids.has(p)) ids.set(p, ids.size);
        return ids.get(p)!;
      });
      const open = new Set<number>();
      const f = new Uint16Array(data.buffer, start + count * record, h.getUint32(12, true));
      for (let i = 0; i < f.length; i += 3)
        for (let j = 0; j < 3; j++) {
          const a = f[i + j]!,
            b = f[i + ((j + 1) % 3)]!;
          if (h.getInt16(start + record * a + 2, true) > 27_000 || h.getInt16(start + record * b + 2, true) > 27_000)
            continue;
          const x = id[a]!,
            y = id[b]!;
          if (x === y) continue;
          const k = Math.min(x, y) * 65536 + Math.max(x, y);
          if (!open.delete(k)) open.add(k);
        }
      return { ids, open };
    };
    const a = key(form);
    assert.equal(a.open.size, 0);
    const b = key(clothes);
    for (const p of a.ids.keys()) assert.ok(b.ids.has(p));
  });

  it("keeps the two sides of the rear seam apart in the packed surface", () => {
    // The back of the pelvis has a row of shared vertices at x = 0.
    // Adjacent triangles may meet there. A triangle straddling that
    // row means a shape target has pulled its edge through the other side.
    for (const wear of [0, 1, outfit]) {
      const b = dress(source, wear);
      const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
      const start = 16 + 12 * bones;
      const first = start + record * view.getUint32(8, true);
      const faces = new Uint16Array(b.buffer, b.byteOffset + first, view.getUint32(12, true));
      let checked = 0;
      const seam = new Set<number>();
      triangle: for (let i = 0; i < faces.length; i += 3) {
        let left = false,
          right = false;
        for (let j = 0; j < 3; j++) {
          const at = start + record * faces[i + j]!;
          const y = (view.getInt16(at + 2, true) * 1800) / 32768;
          const z = (view.getInt16(at + 4, true) * 1800) / 32768;
          if (y < 830 || y > 960 || z > -20) continue triangle;
          const x = view.getInt16(at, true);
          if (x === 0) seam.add(y);
          if (x < 0) left = true;
          if (x > 0) right = true;
        }
        assert.ok(!(left && right), "Rear seam crossed by triangle " + i / 3);
        checked++;
      }
      assert.ok(checked > 100 && seam.size >= 7);
    }
  });

  it("changes pigment without changing geometry and leaves the fitting form unpainted", () => {
    const { k, load, clip } = instance();
    const frames = clip(1),
      pose = new Float32Array(stride);
    const addr = k.inputs(drawSize);
    const view = { ...initial(), ...preset(1), focus: 1, tilt: 0.028, yaw: 0.22 };
    const image = (colors: number, at = 24) => {
      const v = { ...view, colors };
      sample(pose, frames, at / rate);
      const values = softwarePose(camera(320, 320, v, pose), v, pose);
      new Float32Array(k.memory.buffer, addr, values.length).set(values);
      const out = k.draw(320, 320);
      assert.ok(out);
      return createHash("sha256")
        .update(new Uint8Array(k.memory.buffer, out, 320 * 320 * 4))
        .digest("hex");
    };
    const base = colorsOf(view.colors);
    for (const wear of [outfit, 0]) {
      assert.equal(load(personalize(source, wear, view.shape, frame)), 1);
      assert.ok(k.raster(9) > 0);
      for (const split of [0, 1]) {
        view.split = split;
        const original = image(view.colors);
        for (const field of ["tone", "hair", "eyes", "beard"] as const) {
          const changed = colorKey({ ...base, [field]: field === "tone" ? 7 : field === "hair" ? 4 : 2 });
          assert.equal(image(changed) === original, wear === 0, field);
          if (field === "eyes") assert.equal(image(changed, 63), image(view.colors, 63));
        }
      }
    }
  });

  it("hides just the eye color during a blink in mesh and voxel views of the form", () => {
    const { k, load, clip } = instance();
    const form = dress(source, 0);
    const tinted = form.slice();
    const n = new DataView(form.buffer).getUint32(8, true);
    const start = 16 + 12 * bones;
    let eyes = 0;
    for (let o = start; o < start + record * n; o += record) {
      const role = tinted[o + 6]!;
      assert.ok(role & 16);
      if ((role & 15) === 2) {
        tinted.set([247, 52, 90], o + 8);
        eyes++;
      }
    }
    assert.ok(eyes > 0);
    const frames = clip(1);
    const p = new Float32Array(stride);
    const render = (bytes: Uint8Array) => {
      assert.equal(load(bytes), 1);
      assert.ok(k.raster(8));
      const addr = k.inputs(drawSize);
      const image = (frame: number, split: number) => {
        const settings = { ...initial(), focus: 1, wear: 0, split, yaw: -0.4, tilt: 0.027 };
        sample(p, frames, frame / rate);
        const u = softwarePose(camera(256, 256, settings, p, 256), settings, p);
        new Float32Array(k.memory.buffer, addr, u.length).set(u);
        const offset = k.draw(256, 256);
        assert.ok(offset);
        return createHash("sha256")
          .update(new Uint8Array(k.memory.buffer, offset, 256 * 256 * 4))
          .digest("hex");
      };
      return [0, 1].map((split) => ({ open: image(24, split), closed: image(63, split) }));
    };
    const a = render(form),
      b = render(tinted);
    for (const i of [0, 1]) {
      assert.notEqual(a[i]!.open, b[i]!.open);
      assert.equal(a[i]!.closed, b[i]!.closed);
    }
  });

  it("keeps the raised belt and brass visible across proportions and body resolutions", () => {
    const { k, load } = instance();
    for (const [body, waist, hips] of [
      [0, 0, 0],
      [0, -4, 0],
      [1, 0, 4],
      [1, 4, -4],
    ] as const) {
      const key = shapeKey({ ...shapeOf(0), body, waist, hips });
      assert.equal(load(personalize(source, outfit, key, frame)), 1);
      for (let band = 6; band <= 9; band++) {
        let brass = false;
        const n = k.raster(band);
        const cells = new DataView(k.memory.buffer, k.output(), record * n);
        // Center slice in millimetres, excluding the hands. Project the
        // actual 1.1-cell box footprints from outside the waist.
        const boxes = [];
        for (let i = 0; i < cells.byteLength; i += record) {
          const mm = (j: number) => (cells.getInt16(i + j, true) * 1800) / 32768;
          const x = mm(0),
            z = mm(4) - 22,
            r = (0.55 * 1800) / 2 ** cells.getUint8(i + 7);
          if (Math.hypot(x, z) > 268 || Math.abs(mm(2) - 991) > r + 12) continue;
          boxes.push({ x, y: mm(2), z, r, mat: cells.getUint8(i + 6) });
        }
        for (const h of [979, 991, 1003]) {
          const row = boxes.filter((b) => Math.abs(b.y - h) <= b.r);
          for (let i = 0; i < 360; i++) {
            const a = ((i + 0.5) * Math.PI) / 180,
              u = 1 / Math.cos(a),
              v = 1 / Math.sin(a);
            let mat = 0,
              hit = 0;
            for (const b of row) {
              const near = Math.min(b.x * u + b.r * Math.abs(u), b.z * v + b.r * Math.abs(v));
              if (near <= hit || near < Math.max(b.x * u - b.r * Math.abs(u), b.z * v - b.r * Math.abs(v))) continue;
              hit = near;
              mat = b.mat;
            }
            if (mat === 8) brass = true;
            assert.ok(mat === 6 || mat === 8, "Belt interrupted at " + [2 ** band, h, i].join("/"));
          }
        }
        assert.ok(brass, "Buckle disappeared at " + [body, waist, hips, band].join("/"));
      }
    }
  });

  it("only emits occupied grid centers, with a bounded working set across changes", () => {
    const { k } = instance();
    const counts = [3373, 15668, 59189, 194604, 291050, 391309, 534719];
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
        for (const hip of [6, 9]) {
          const a = joint(p, hip),
            b = joint(p, hip + 1),
            c = joint(p, hip + 2);
          const dot = b.reduce((s, x, i) => s + (x - a[i]!) * (c[i]! - x), 0);
          const bend = Math.acos(Math.min(1, Math.max(-1, dot / (delta(a, b) * delta(b, c)))));
          const f = Math.max(0, Math.min(1, (bend - 0.04) / (1.65 - 0.04)));
          assert.ok(Math.abs(p[positions + hip * 4 + 3]! * 127 - 0.006 * f * f * (3 - 2 * f)) < 1e-6);
        }
        for (const arm of [12, 15]) {
          const a = joint(p, arm),
            b = joint(p, arm + 1),
            c = joint(p, arm + 2);
          const rest = delta(a, b) + 0.17 * delta(b, c);
          const span = delta(
            a,
            b.map((v, k) => v + 0.17 * (c[k]! - v)),
          );
          const displacement = 0.032 * (Math.sqrt(rest / Math.max(span, 0.68 * rest)) - 1);
          assert.ok(Math.abs(p[positions + arm * 4 + 3]! * 127 - displacement) < 1e-6);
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
    const addr = k.inputs(drawSize);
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
    // Isolate the first morph channel so an arm deformation cannot
    // accidentally consume the scan's contact samples.
    const { k, load } = instance();
    assert.equal(load(scan), 1);
    assert.ok(k.raster(8));
    const addr = k.inputs(drawSize);
    const calfView = { ...initial(), focus: 2, yaw: -1.19, tilt: 0.08, zoom: 1.52 };
    const render = (on: boolean) => {
      squat(p, table, 250 / rate, 0, 1);
      if (on) applyLoad(p, data, 250 / rate, 1);
      p[state + 1] = 0;
      const u = softwarePose(camera(256, 256, calfView, p, 256, true), calfView, p);
      new Float32Array(k.memory.buffer, addr, u.length).set(u);
      const offset = k.draw(256, 256);
      assert.ok(offset);
      return new Uint32Array(k.memory.buffer, offset, 256 * 256).slice();
    };
    const off = render(false);
    assert.notDeepEqual(render(true), off);
    assert.deepEqual(render(false), off);
  });
});
