// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { Contact, FabricPatch, tissue } from "../../apps/web/src/npc/contact.ts";

it("couples directional fabric tension to the underlying layer and recovers", () => {
  function trial(tension:number) {
    const patch=new FabricPatch(), state=new Contact(), m=tissue(.12,.7,0,"squat",42);
    for(let i=0;i<480;i++) patch.step(state,m,.6,tension);
    const depth=state.depth;
    assert.ok(depth>0 && depth<patch.depth);
    assert.equal(patch.sample(1,0),0);
    if(tension) assert.ok(patch.sample(0,.5)>patch.sample(.5,0));
    for(let i=0;i<1440;i++) patch.step(state,m,0,tension);
    assert.ok(Math.abs(state.depth)+Math.abs(patch.depth)<.00001);
    return depth;
  }
  assert.ok(trial(1)<trial(.2));
});

it("keeps the two layers bounded through a changing pose and settles after release", () => {
  fc.assert(fc.property(
    fc.integer({ min: 0, max: 500 }), fc.integer({ min: 0, max: 1750 }),
    fc.integer({ min: -100, max: 200 }), fc.constantFrom("squat", "raise", "curl"),
    (x, y, z, move) => {
      const state = new Contact();
      for (let i = 0; i < 960; i++) {
        const material = tissue(x / 1000, y / 1000, z / 1000, move, 65 * (1 - Math.cos(i / 80)));
        state.step(material, i < 320 ? 1 : 0);
        assert.ok(Math.abs(state.depth) < .022 && Math.abs(state.inner) < .022);
      }
      assert.ok(Math.abs(state.depth) < 1e-6 && Math.abs(state.inner) < 1e-6);
    },
  ));
});

it("distinguishes load, bony landmarks, and modeled muscle tension", () => {
  function hold(y: number, bend: number, load: number) {
    const state = new Contact();
    for (let i = 0; i < 480; i++) state.step(tissue(.15, y, 0, "squat", bend), load);
    return state.depth;
  }
  assert.ok(hold(.51, 0, 1) < hold(.7, 0, 1));
  assert.ok(hold(.7, 80, 1) < hold(.7, 0, 1));
  assert.equal(hold(.7, 0, NaN), 0);
  assert.equal(hold(.7, 0, 20), hold(.7, 0, 1));
});
