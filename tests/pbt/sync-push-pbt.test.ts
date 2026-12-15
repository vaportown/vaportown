// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { blobRelay, note } from "../support/blob-relay.ts";

it("returns the same winners and plugin projections across SQL parameter boundaries", async () => {
  await fc.assert(fc.asyncProperty(
    fc.integer({ min: 1, max: 100 }), fc.integer({ min: 1, max: 100 }), fc.boolean(),
    async (n, tables, restart) => {
      const r = await blobRelay();
      try {
        const namespace = "plugin:notes" as const;
        const target = "items_" + ((n - 1) % tables);
        const spec = { namespace, table: target, columns: [{ name: "body", type: "TEXT" }] };
        assert.equal((await r.migrate(spec)).status, 200);
        if (restart) r.restart();
        const ops = Array.from({ length: n }, (_, i) => {
          const fields = { body: "text-" + i };
          return { ...note(i + 1), namespace, table: "items_" + (i % tables),
            pk: String(Math.floor(i / tables)), changedCols: fields, envelope: fields };
        });
        const before = r.state.calls;
        const initial = await r.push(ops);
        assert.equal((await initial.json() as { accepted: number }).accepted, n);
        const committed = r.state.calls;
        if (!restart) r.restart();
        const duplicate = await r.push(ops);
        assert.equal((await duplicate.json() as { accepted: number }).accepted, 0);
        assert.equal(r.ledger().headSeq, n);
        assert.equal(r.count("entities"), n);
        assert.equal(r.count("changelog"), n);
        const projection = r.db.prepare(`SELECT _pk,body FROM "p:plugin:notes:${target}"`).all();
        assert.deepEqual(new Map(projection.map(row => [row._pk, row.body])),
          new Map(ops.filter(op => op.table === target).map(op => [op.pk, op.envelope.body])));
        assert.deepEqual([committed - before, r.state.calls - committed], [2, 1]);
      } finally { r.close(); }
    },
  ), { numRuns: 24, examples: [[33, 1, false], [34, 34, true], [40, 3, true],
    [50, 50, false], [51, 51, true], [100, 100, false]] });
});
