// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { bayCapacity, bayView, flightTechnology, taxiLoad } from "../../apps/web/src/island/bay.ts";
import { Civic } from "../../apps/web/src/island/civic.ts";
import { firstPolicy } from "../../apps/web/src/island/civic-types.ts";
import { bayOffset, day, urbanInts } from "../../apps/web/src/island/model.ts";

const env = { housing: 500, jobs: 450, open: 14, routes: 14, stock: 54, power: 432, built: 0, storm: 0, bay: 1 };

test("the fleet learns from dispatches, earns nothing in a storm and never draws free power", () => {
  const city = new Civic(1);
  city.advance(0, firstPolicy, env);
  city.advance(day, firstPolicy, { ...env, storm: 1 });
  assert.equal(city.report().taxiShifts, 0);
  assert.equal(city.report().taxis, 0);
  city.advance(day * 2, firstPolicy, env);
  const flown = city.report().taxiShifts!;
  assert.ok(flown > 0 && flown <= 4 * 96);
  assert.ok(flightTechnology(flown) > 0);
  city.advance(day * 3, firstPolicy, { ...env, open: 0 });
  assert.equal(city.report().taxiShifts, flown);
  let previous = 24;
  for (let n = 0; n <= 1e9; n = n * 2 + 1) {
    const next = taxiLoad(n);
    assert.ok(next >= 6 && next <= previous);
    assert.ok(flightTechnology(n) <= 100);
    previous = next;
  }
  assert.equal(previous, 6);
});

test("passenger priority accelerates learning, new docks employ residents, and the spire holds no homes", () => {
  const warm = (priority: "transit" | "freight") => {
    const c = new Civic(7);
    c.advance(day, { ...firstPolicy, priority }, env);
    return c.report().taxiShifts!;
  };
  assert.ok(warm("transit") > warm("freight"));
  const city = new Civic(7);
  city.advance(0, firstPolicy, env);
  const start = city.report();
  assert.deepEqual(bayCapacity(2), { homes: 0, jobs: 0 });
  for (let bay = 2; bay <= 8; bay++) {
    city.advance(0, firstPolicy, { ...env, bay });
    const stats = city.report();
    assert.equal(stats.jobs, start.jobs + bayCapacity(bay).jobs);
    assert.equal(stats.homes, start.homes! + bayCapacity(bay).homes);
    assert.ok(stats.served <= stats.grid && stats.served <= stats.homes!);
  }
});

test("the bay camera keeps the entire spire in frame through each lift", () => {
  for (const scale of [1, 2]) for (const aspect of [320 / 568, 390 / 844, 1280 / 800]) {
    const urban = new Int32Array(urbanInts);
    for (const [i, top] of [106, 166, 166, 166, 166, 180, 214, 242].entries()) {
      urban.set([i + 1, 680 * scale, 70, 640 * scale, top], bayOffset);
      const {y, far, pitch} = bayView(urban, scale * 1024, aspect, 0);
      for (const h of [70, top]) {
        const offset = (h-y) * Math.cos(pitch) / (far - (h-y) * Math.sin(pitch));
        assert.ok(Math.abs(offset) < Math.tan((aspect < 1 ? 30 : 23) * Math.PI / 180) * .75);
      }
    }
  }
});
