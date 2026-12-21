// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { before, test } from "node:test";
import { rectangle } from "../../apps/web/src/island/region/architecture.ts";
import { Disaster, physics, step, structure } from "../../apps/web/src/island/region/hazards.ts";
import { ResponseCrews } from "../../apps/web/src/island/region/response.ts";

before(async () => {
  await physics();
});

const flat = () => 5;
function house(id: number, x: number, height = 12, width = 10, y = flat()) {
  return structure({
    home: rectangle(id, x, 0, width, width, height),
    style: height > 30 ? "highrise" : "victorian",
    y, road: undefined,
  });
}

function recover(event: Disaster, work = 1) {
  while (!event.done && event.time < 60) event.tick(work);
  assert.ok(event.done, "the incident reached a terminal state");
  assert.equal(event.rebuilt, event.collapsed);
  assert.equal(event.world.bodies.len(), 0);
  for (const site of event.sites) {
    assert.equal(site.parts.length, 0);
    assert.ok(site.phase === "standing" || (site.phase === "building" && site.progress === 1));
  }
}

test("the quake releases massive sections, clears debris, and finishes each rebuild once", () => {
  const near = house(1, 0), far = house(2, 180);
  const event = new Disaster("quake", 0, 0, flat, [near, far], 23);
  try {
    const phases = new Set<string>([near.phase]);
    let displacement = 0;
    while (!event.done && event.time < 45) {
      event.tick();
      displacement = Math.max(displacement, Math.abs(near.sway));
      if (!phases.has(near.phase)) {
        phases.add(near.phase);
        if (near.phase === "falling") {
          assert.ok(near.parts.length > 1);
          assert.ok(near.parts.every(part => part.body.mass() > 0));
        }
        if (near.phase === "building") assert.equal(near.parts.length, 0);
      }
    }
    assert.deepEqual([...phases], ["standing", "falling", "clearing", "building"]);
    assert.ok(displacement > 0);
    assert.equal(far.damage, 0);
    assert.equal(event.collapsed, 1);
    recover(event);
    for (let i = 0; i < 120; i++) event.tick();
    assert.equal(event.rebuilt, 1);
  } finally {
    event.close();
  }
});

test("fire crosses a narrow gap into a cold house and stops at an isolated lot", () => {
  const target = house(3, 28), isolated = house(4, 130);
  const event = new Disaster("wildfire", 0, 0, flat, [house(1, 0), house(2, 15), target, isolated], 23);
  try {
    assert.equal(target.heat, 0);
    for (let i = 0; i < 90; i++) event.tick();
    assert.ok(target.heat > .5 && target.damage > 0);
    recover(event);
    assert.equal(target.heat, 0);
    assert.equal(event.collapsed, 3);
    assert.equal(isolated.heat, 0);
    assert.equal(isolated.damage, 0);
  } finally {
    event.close();
  }
});

test("a surge spares raised foundations and postpones clearance until water recedes", () => {
  const low = house(1, 0), raised = house(2, 45, 12, 10, flat() + 6);
  const event = new Disaster("flood", 0, 0, flat, [low, raised], 23);
  const visuals = new ResponseCrews();
  try {
    for (let i = 0; i < Math.round(12 / step); i++) event.tick();
    assert.ok(event.water > low.y + 2 && event.water < raised.y);
    assert.equal(low.phase, "falling");
    assert.equal(raised.damage, 0);
    visuals.update(event);
    assert.ok(visuals.children.some(child => child.visible));
    recover(event);
    assert.equal(event.water, -10);
    assert.equal(event.rebuilt, 1);
    visuals.update(event);
    assert.ok(visuals.children.every(child => !child.visible));
  } finally {
    event.close();
  }
});

test("falling tower sections can collapse a neighbour through contact alone", () => {
  const donor = house(1, 0, 60, 16), neighbour = house(2, 15, 9, 8);
  // Keep both structures beyond the shaking radius. Seed 23 releases the
  // already damaged tower eastward across the space between the two lots.
  const event = new Disaster("quake", -180, 0, flat, [donor, neighbour], 23);
  try {
    donor.damage = 1;
    recover(event);
    assert.equal(neighbour.sway, 0);
    assert.ok(event.impacts > 0 && neighbour.impact >= 1);
    assert.equal(event.cascades, 1);
    assert.equal(event.rebuilt, 2);
  } finally {
    event.close();
  }
});

test("pausing construction holds the debris while faster crews shorten recovery", () => {
  function run(work: number) {
    const site = house(1, 0);
    const event = new Disaster("wildfire", 0, 0, flat, [site], 23);
    try {
      for (let i = 0; i < Math.round(20 / step); i++) event.tick(0);
      assert.equal(site.phase, "clearing");
      for (const invalid of [-2, Number.NaN, Infinity]) {
        event.tick(invalid);
        assert.equal(site.progress, 0);
      }
      assert.ok(!event.done && site.parts.length > 0);
      const start = event.time;
      recover(event, work);
      return event.time - start;
    } finally {
      event.close();
    }
  }
  const standard = run(1), accelerated = run(4);
  assert.ok(Math.abs(standard - 4 * accelerated) <= 8 * step);
});
