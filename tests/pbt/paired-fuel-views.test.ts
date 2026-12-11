// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { fuelViewRead, fuelViewSeries } from "../../packages/contracts/src/fuel-views.ts";

const hex = "a".repeat(32);
const request = { query: "fuel.window", host_id: "mac1", grant_id: "f-" + hex };
const window = { start_secs: 0, bucket_secs: 10, buckets: 1 };
const mark = {
  id: "m-" + hex,
  revision: "v-" + hex,
  start_secs: 0,
  measured_microfuel: "0",
  measured_passes: 1,
  unpriced_passes: 0,
};

it("publishes only fixed-width aggregate bins and exact decimal amounts", () => {
  assert.ok(fuelViewRead(request));
  assert.equal(fuelViewRead({ ...request, grant_id: "g-" + hex }), false);
  fc.assert(
    fc.property(fc.bigInt({ min: 0n, max: (1n << 63n) - 1n }), (amount) => {
      const row = { ...mark, measured_microfuel: amount.toString() };
      assert.ok(fuelViewSeries({ window, marks: [row] }));
      for (const changed of [
        { ...row, amount },
        { ...row, measured_microfuel: "0" + amount },
        { ...row, measured_microfuel: "-" + amount },
        { ...row, start_secs: 1 },
      ])
        assert.equal(fuelViewSeries({ window, marks: [changed] }), false);
    }),
  );
  fc.assert(
    fc.property(fc.string(), (key) => {
      assert.equal(fuelViewRead({ ...request, ["private_" + key]: "source" }), false);
      assert.equal(fuelViewSeries({ window, marks: [{ ...mark, ["private_" + key]: "source" }] }), false);
    }),
  );
  for (const changed of [
    { ...mark, measured_passes: 0, measured_microfuel: "1" },
    { ...mark, measured_passes: 256, unpriced_passes: 1 },
  ])
    assert.equal(fuelViewSeries({ window, marks: [changed] }), false);
  assert.equal(
    fuelViewSeries({ window: { ...window, start_secs: Number.MAX_SAFE_INTEGER }, marks: [mark] }),
    false,
  );
  assert.equal(
    fuelViewSeries({ window: { ...window, buckets: 2 }, marks: [mark, { ...mark, start_secs: 10 }] }),
    false,
  );
});
