// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { exactWireIntegers, supportsCompletePoolWeights } from "../../apps/web/src/server/user-pool-do.ts";

const safe = BigInt(Number.MAX_SAFE_INTEGER);
const wireInteger = fc.oneof(
  fc.bigInt({ min: -(1n << 63n), max: (1n << 63n) - 1n }),
  fc.bigInt({ min: -safe, max: safe }),
  fc.constantFrom(-safe - 1n, -safe, 0n, safe, safe + 1n),
);

describe("Mission relay integer precision", () => {
  it("checks every nested numeric token against an exact integer oracle", () => {
    fc.assert(fc.property(
      fc.array(wireInteger, { minLength: 1, maxLength: 12 }),
      fc.string(),
      (amounts, note) => {
        // A number-shaped string can appear anywhere in a user-authored brief.
        const text = JSON.stringify(note + ' "9007199254740993" \\1e999');
        const rows = amounts.map(n => `{"actual_microfuel":${n},"note":${text}}`);
        const raw = `{"passes":[${rows.join(",")}],"label":${text}}`;
        const expected = amounts.every(n => n >= -safe && n <= safe);
        assert.equal(exactWireIntegers(raw), expected);
      },
    ), { numRuns: 300 });
  });

  it("treats decimal and exponent spellings as text only when quoted", () => {
    fc.assert(fc.property(
      fc.oneof(
        fc.tuple(wireInteger, fc.nat(999)).map(([n, fraction]) => `${n}.${fraction}`),
        fc.tuple(wireInteger, fc.integer({ min: -309, max: 309 })).map(([n, exp]) => `${n}e${exp}`),
      ),
      token => {
        assert.equal(exactWireIntegers(`{"value":${token}}`), false);
        assert.equal(exactWireIntegers(JSON.stringify({ [token]: token })), true);
      },
    ), { numRuns: 150 });
  });
});

describe("Fuel pool host compatibility", () => {
  it("admits only stable releases that preserve complete weights", () => {
    fc.assert(fc.property(fc.nat(3), fc.nat(15), fc.nat(20), (major, minor, patch) => {
      const version = [major, minor, patch].join(".");
      const supported = major > 0 || minor > 7 || (minor === 7 && patch >= 2);
      assert.equal(supportsCompletePoolWeights(version), supported);
      assert.equal(supportsCompletePoolWeights(version + "+release.1"), supported);
      assert.equal(supportsCompletePoolWeights(version + "-beta.1"), false);
    }));
    for (const invalid of ["", "unknown", "0.7", "v0.7.2", "0.7.02", " 0.7.2", "0.7.2 ", "0.7.2+", "0.7.2+..", "0.7.2\n", "1".repeat(130)]) {
      assert.equal(supportsCompletePoolWeights(invalid), false, invalid);
    }
  });
});
