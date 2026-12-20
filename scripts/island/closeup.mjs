// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// GPU=metal VAPOR_URL=http://127.0.0.1:4173 node scripts/island/closeup.mjs
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";

const base = new URL(process.env.VAPOR_URL ?? "http://127.0.0.1:4173");
assert.ok(base.protocol === "http:" && ["127.0.0.1", "localhost"].includes(base.hostname));
const out = process.env.OUT_DIR;
if (out) await mkdir(out, { recursive: true });
const pageURL = new URL("/world/?seed=1&size=1024&hold=1", base);
const args = ["--enable-unsafe-swiftshader", ...(process.env.GPU ? [`--use-angle=${process.env.GPU}`, "--enable-gpu"] : [])];
const browser = await chromium.launch({ executablePath: process.env.CHROME, args });
try {
  const context = await browser.newContext({ viewport: { width: 640, height: 400 }, serviceWorkers: "block" });
  await context.route("**/*", (route) => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Fix the time step seen by the camera, including on a busy GPU. Keep the
  // browser's frame scheduling and the renderer's own temporal sequence.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    let clock = performance.now(), prior = -1;
    window.requestAnimationFrame = (callback) => raf((time) => {
      if (prior !== time) {
        prior = time;
        clock += 1000 / 30;
      }
      callback(clock);
    });
  });
  const results = [];
  for (const detail of [1, 0.5]) {
    pageURL.searchParams.set("detail", String(detail));
    await page.goto(pageURL.href);
    await page.waitForSelector("body.ready", { timeout: 90_000 });
    for (const [name, x, z, pitch] of [
      ["crown", 436.5, 778.5, 0.3],
      ["branches", 204.5, 786.5, 0.72],
      ["ridge", 372.5, 447.5, 0.5],
      ["trunk", 156.5, 354.5, 0.72],
    ]) {
      const result = await page.evaluate(async ({ x, z, pitch, capture }) => {
        const { pic, want, state, fleet } = globalThis.island;
        const terrain = fleet.terrain;
        const gl = pic.gl, canvas = gl.canvas;
        const floor = terrain.surface(x, z);
        const pose = { x, z, pitch, yaw: 0, far: 24, y: floor.ground + floor.water + 2 + 24 / 18 };
        Object.assign(want, pose);
        Object.assign(pic.cam, pose);
        // Hold cloud drift and wind time fixed. Leave jitter, frame indices,
        // accumulation, camera collision, and the actual screen pass untouched.
        const draw = pic.draw.bind(pic);
        pic.draw = () => draw(1000, 0);
        const frame = () => new Promise(requestAnimationFrame);
        const start = state.view.stat[0];
        canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: -1200, cancelable: true }));
        const frames = 25, width = 240, height = 160, n = width * height;
        const read = new Uint8Array(n * 4);
        const captures = [];
        let previous, eye, first, foliage = 0;
        let step = 0, drift = 0, angle = 0, diff = 0, visible = 0, peak = 0, mean = 0, sq = 0;
        try {
          for (let i = 0; i < 100; i++) await frame();
          for (let i = 0; i < frames; i++) {
            await frame();
            // Read inside the animation callback, before the default framebuffer
            // can be discarded. Large changes count once per pixel.
            gl.readPixels((gl.drawingBufferWidth - width) / 2, (gl.drawingBufferHeight - height) / 2,
              width, height, gl.RGBA, gl.UNSIGNED_BYTE, read);
            if (i === 0) {
              first = { eye: [...pic.O], pitch: pic.cam.pitch };
              // Check the actual scene beneath the readback. A camera that
              // misses its crown entirely cannot demonstrate stable leaves.
              for (let u = 5; u < width; u += 10) for (let v = 5; v < height; v += 10) {
                const [ox, oy, oz, dx, dy, dz] = pic.ray((innerWidth - width) / 2 + u, (innerHeight - height) / 2 + v);
                for (let d = 0; d <= 18; d += 0.25) {
                  const m = terrain.voxel(ox + dx * d, oy + dy * d, oz + dz * d);
                  if (m <= 1 || m >= 32) continue;
                  if (m >= 8 && m < 16) foliage++;
                  break;
                }
              }
              for (let j = 0; j < read.length; j += 4) {
                const v = read[j + 1];
                mean += v / n;
                sq += v * v / n;
              }
            } else {
              const distance = (p) => Math.hypot(...pic.O.map((v, i) => v - p[i]));
              step = Math.max(step, distance(eye));
              drift = Math.max(drift, distance(first.eye));
              angle = Math.max(angle, Math.abs(pic.cam.pitch - first.pitch));
              let changed = 0;
              for (let j = 0; j < read.length; j += 4) {
                const d = Math.max(Math.abs(read[j] - previous[j]), Math.abs(read[j + 1] - previous[j + 1]), Math.abs(read[j + 2] - previous[j + 2]));
                diff += d;
                if (d >= 12) changed++;
              }
              visible += changed;
              peak = Math.max(peak, changed / n);
            }
            if (capture && i < 2) captures.push(canvas.toDataURL());
            previous = read.slice();
            eye = [...pic.O];
          }
          const comparisons = n * (frames - 1);
          return { x, z, pitch, detail: pic.detail, far: pic.cam.far, start, end: state.view.stat[0], eye: first.eye, step, drift, angle,
            foliage: foliage / (n / 100), contrast: Math.sqrt(Math.max(0, sq - mean * mean)),
            meanDelta: diff / comparisons, changed: visible / comparisons, peak, captures };
        } finally {
          delete pic.draw;
        }
      }, { x, z, pitch, capture: !!out });
      const { captures, ...stats } = result;
      for (const [i, image] of captures.entries()) {
        await writeFile(join(out, `${name}-${detail}-${i}.png`), Buffer.from(image.split(",")[1], "base64"));
      }
      assert.equal(stats.detail, detail);
      results.push({ name, ...stats });
      console.log(JSON.stringify({ name, ...stats }));
    }
  }
  if (out) await writeFile(join(out, "closeup.json"), JSON.stringify(results, null, 2));
  assert.deepEqual(errors, []);
  for (const r of results) {
    assert.equal(r.start, 1500, r.name + " starts at the same hour");
    assert.equal(r.start, r.end, r.name + " is paused");
    if (["crown", "branches"].includes(r.name)) assert.ok(r.foliage > 0.5, r.name + " frames leaves");
    assert.ok(Math.abs(r.far - 14) < 0.01, r.name + " is at full zoom");
    assert.ok(r.contrast > 5, r.name + " contains visible geometry");
    assert.ok(r.drift < 0.005 && r.step < 0.005 && r.angle < 0.0002, r.name + " camera must settle");
    assert.ok(r.changed < 0.01 && r.peak < 0.025, r.name + " paused pixels must settle");
  }

  // Keep the final trunk view at minimum distance. A shallow pulse crosses
  // the focus without changing the ground beneath it. The camera used to
  // rise with that film of water and drop again as the patch drained.
  const trunk = results.at(-1);
  assert.equal(trunk.name, "trunk");
  const samples = [];
  for (const [tick, wet] of [[1500, false], [1661, true], [1721, false]]) {
    if (samples.length) {
      const n = tick - samples.at(-1).tick;
      await page.evaluate(n => globalThis.island.send({ t: "ticks", n }), n);
      // Worker updates may arrive in several batches at the same tick.
      await page.waitForFunction(({ tick, wet, x, z }) => {
        const { state, fleet } = globalThis.island;
        const depth = fleet.terrain.surface(x, z).water;
        return state.view.stat[0] === tick && (wet ? depth > 0 : depth === 0);
      }, { tick, wet, x: trunk.x, z: trunk.z }, { timeout: 120_000 });
    }
    const sample = await page.evaluate(async () => {
      const { pic, fleet, state } = globalThis.island;
      for (let i = 0; i < 100; i++) await new Promise(requestAnimationFrame);
      const { x, z, y, far } = pic.cam;
      const { ground, water } = fleet.terrain.surface(x, z);
      return { tick: state.view.stat[0], x, z, y, far, ground, water, eye: [...pic.O] };
    });
    assert.equal(sample.tick, tick);
    assert.equal(sample.x, trunk.x);
    assert.equal(sample.z, trunk.z);
    assert.ok(Math.abs(sample.far - 14) < 0.01);
    samples.push(sample);
  }
  const [dry, wet, drained] = samples;
  console.log(JSON.stringify({ name: "shallow water", samples }));
  if (out) await writeFile(join(out, "shallow-water.json"), JSON.stringify(samples, null, 2));
  assert.deepEqual(errors, []);
  assert.equal(dry.water, 0);
  assert.ok(wet.water > 0.2 && wet.water < 0.5, "shallow water reaches the trunk");
  assert.equal(drained.water, 0);
  for (const s of [wet, drained]) {
    assert.equal(s.ground, dry.ground);
    assert.ok(Math.abs(s.y - dry.y) < 0.005, "shallow water must not lift the camera target");
    assert.ok(Math.abs(s.eye[1] - dry.eye[1]) < 0.005, "eye height must stay steady as the water passes");
  }
} finally {
  await browser.close();
}
