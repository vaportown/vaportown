import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { exactWireIntegers } from "../../apps/web/src/server/user-pool-do.ts";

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
