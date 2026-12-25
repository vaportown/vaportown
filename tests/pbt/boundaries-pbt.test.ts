// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { chunkRowsForD1, D1_MAX_BOUND_PARAMS } from "@vaportown/db";

describe("boundary helpers PBT", () => {
  it("chunkRowsForD1 preserves exact order/elements and never exceeds 100 bound params", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer(), { minLength: 0, maxLength: 400 }),
        fc.integer({ min: 1, max: D1_MAX_BOUND_PARAMS }),
        (rows, columnsPerRow) => {
          const chunks = chunkRowsForD1(rows, columnsPerRow);
          assert.deepEqual(chunks.flat(), rows);
          for (const chunk of chunks) {
            assert.ok(chunk.length > 0, "chunks must never be empty");
            assert.ok(
              chunk.length * columnsPerRow <= D1_MAX_BOUND_PARAMS,
              `chunk exceeded D1 bound param cap: ${chunk.length} * ${columnsPerRow}`,
            );
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
