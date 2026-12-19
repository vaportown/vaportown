// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { Builds } from "../../apps/web/src/world/builds.ts";
import { outfit } from "../../apps/web/src/world/wardrobe.ts";
import { initial } from "../../apps/web/src/world/score.ts";
import type { Clip, Grid } from "../../apps/web/src/world/model.ts";

test("world worker accepts only current settings after edits, delayed replies and restarts", () => {
  const seeds = process.env.DST_SEED ? [Number(process.env.DST_SEED)] : [41, 59, 1729, 0x35100];
  for (const seed of seeds) {
    let state = seed;
    const draw = (n: number) => ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) >>> 8) % n;
    let ui = new Builds(),
      resident = 0,
      wear = outfit,
      uploaded = outfit,
      shape = 0,
      uploadedShape = 0;
    const v = initial(),
      queue: Array<Clip | Grid> = [];
    const tick = () => {
      ui.request(v, (q) => queue.push(q));
      assert.equal(queue.length, new Set(queue.map((m) => m.kind)).size);
      assert.equal(ui.busy, queue.length > 0);
      if (!ui.buildingGrid) {
        assert.equal(ui.grid?.level, v.level);
        assert.equal(resident, v.level);
        assert.equal(wear, v.wear);
        assert.equal(uploaded, v.wear);
        assert.equal(shape, v.shape);
        assert.equal(uploadedShape, v.shape);
      }
      if (!ui.buildingClip) {
        assert.equal(ui.clip?.mode, v.mode);
        assert.equal(ui.clip?.wind, v.breeze);
        assert.equal(ui.clip?.physics, v.physics);
      }
    };
    const deliver = () => {
      const msg = queue.shift()!;
      if (msg.kind === "grid") {
        resident = msg.level;
        const next = msg.wear ?? outfit,
          profile = msg.shape ?? 0;
        const geometry =
          next !== wear || profile !== shape
            ? { vertices: Uint8Array.of(next, profile), indices: Uint16Array.of(0, 0, 0) }
            : undefined;
        wear = next;
        shape = profile;
        const commit = ui.receive(
          { ...msg, ...(geometry ? { geometry } : {}), count: 1, cells: new Uint8Array(24), ms: 1 },
          v,
        );
        if (commit) {
          uploaded = commit.vertices[0]!;
          uploadedShape = commit.vertices[1]!;
        }
      } else ui.receive({ ...msg, frames: new Float32Array(1), ms: 1 }, v);
      tick();
    };
    tick();
    while (queue.length) deliver();
    v.colors = 1;
    tick();
    assert.equal(queue.length, 0);
    v.level = 6;
    tick();
    v.level = 8;
    tick();
    deliver();
    assert.equal(resident, 6);
    assert.ok(ui.buildingGrid);
    deliver();
    for (let i = 0; i < 1200; i++) {
      if (queue.length && draw(3) === 0) {
        deliver();
        continue;
      }
      if (draw(60) === 0) {
        // Context loss terminates the worker and discards its queue.
        ui = new Builds();
        resident = 0;
        wear = uploaded = outfit;
        shape = uploadedShape = 0;
        queue.length = 0;
      } else
        switch (draw(9)) {
          case 0:
            v.mode = draw(3);
            break;
          case 1:
            v.breeze = draw(101) / 100;
            break;
          case 2:
            v.physics = !v.physics;
            break;
          case 3:
            v.wear = draw(4) === 0 ? 0 : 2 * draw(16) + 1;
            break;
          case 4:
            v.shape = draw(64);
            break;
          case 5:
            v.colors = draw(1280);
            break;
          default:
            v.level = 6 + draw(7);
        }
      tick();
    }
    for (let i = 0; i < 4 && queue.length; i++) deliver();
    assert.equal(ui.busy, false, "Seed " + seed + " did not settle");
  }
});

test("the scan samples pace and load locally while a grid changes", () => {
  const ui = new Builds(true),
    v = initial(),
    commands: Array<Clip | Grid> = [];
  const tick = () => ui.request(v, (msg) => commands.push(msg));
  tick();
  for (let i = 0; i < 100; i++) {
    v.breeze = i / 100;
    v.mode = i % 3;
    v.costume = i % 3;
    v.wear = i % 2;
    v.shape = i;
    v.colors = i;
    v.level = i % 2 ? 12 : 7;
    tick();
  }
  assert.deepEqual(commands, [{ kind: "grid", level: 8 }]);
  ui.receive({ kind: "grid", level: 8, count: 1, cells: new Uint8Array(24), ms: 1 }, v);
  tick();
  assert.equal(ui.grid, undefined);
  assert.deepEqual(commands.slice(1), [{ kind: "grid", level: 12 }]);
  ui.receive({ kind: "grid", level: 12, count: 1, cells: new Uint8Array(24), ms: 1 }, v);
  tick();
  assert.equal(ui.busy, false);
  assert.equal(commands.length, 2);
});
