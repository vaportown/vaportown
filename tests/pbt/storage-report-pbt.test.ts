import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { assertStorageReportPage, STORAGE_CLASS_NAMES } from "../../packages/contracts/src/index.ts";
import {
  buildAccountReport,
  capCounts,
  distribution,
  largestClasses,
  mergeClassFigures,
  nearestRank,
  summarizeStorage,
} from "../../packages/domain/src/index.ts";

const size = fc.nat({ max: 2 ** 40 });
const figure = fc.record({ class: fc.constantFrom(...STORAGE_CLASS_NAMES), count: fc.nat({ max: 1e6 }), bytes: size });
const measure = fc.record({
  label: fc.constant("acct-0123456789abcdef"),
  d1Bytes: size, ledgerD1Bytes: size, ledgerR2Bytes: size,
  writesThisMonth: fc.nat(), blobPutsThisMonth: fc.nat(), tombstones: fc.nat(),
  classes: fc.array(figure, { maxLength: 20 }),
});
const caps = { d1CapBytes: 500 * 1024 * 1024, r2CapBytes: 10 * 1024 ** 3 };

describe("storage report summary", () => {
  it("orders the distribution and draws each figure from the data", () => {
    fc.assert(fc.property(fc.array(size, { maxLength: 300 }), values => {
      const d = distribution(values);
      assert.ok(d.median <= d.p90 && d.p90 <= d.p99 && d.p99 <= d.max);
      if (values.length) for (const v of [d.median, d.p90, d.p99, d.max]) assert.ok(values.includes(v));
      else assert.deepEqual(d, { accounts: 0, median: 0, p90: 0, p99: 0, max: 0 });
    }));
    assert.equal(nearestRank([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90), 9);
    assert.equal(nearestRank([5], 99), 5);
  });

  it("nests the cap counts", () => {
    fc.assert(fc.property(fc.array(fc.double({ min: 0, max: 3, noNaN: true })), shares => {
      const c = capCounts(shares);
      assert.ok(c.over100 <= c.over80 && c.over80 <= c.over50 && c.over50 <= shares.length);
    }));
    assert.deepEqual(capCounts([0.5, 0.51, 0.8, 0.81, 1, 1.2]), { over50: 5, over80: 3, over100: 2 });
  });

  it("keeps every byte and row when classes are merged", () => {
    fc.assert(fc.property(fc.array(fc.array(figure, { maxLength: 10 }), { maxLength: 5 }), lists => {
      const merged = mergeClassFigures(lists);
      const all = lists.flat();
      assert.equal(merged.reduce((s, c) => s + c.bytes, 0), all.reduce((s, c) => s + c.bytes, 0));
      assert.equal(merged.reduce((s, c) => s + c.count, 0), all.reduce((s, c) => s + c.count, 0));
      assert.equal(new Set(merged.map(c => c.class)).size, merged.length);
      const top = largestClasses(merged);
      assert.ok(top.length <= 3);
      for (let i = 1; i < top.length; i++) {
        assert.ok(merged.find(c => c.class === top[i - 1])!.bytes >= merged.find(c => c.class === top[i])!.bytes);
      }
    }));
  });

  it("builds pages that pass the shape check, and the check refuses any other string", () => {
    fc.assert(fc.property(fc.array(measure, { maxLength: 6 }), fc.string({ minLength: 1 }), (measures, text) => {
      const accounts = measures.map(m => buildAccountReport(m, caps));
      for (const a of accounts) {
        assert.equal(a.r2Bytes, a.classes.filter(c => c.class.startsWith("blobs.")).reduce((s, c) => s + c.bytes, 0));
      }
      const page = {
        format: "vapor-storage-report/1", accounts, failedAccounts: 0, nextCursor: null, stoppedBy: "end",
        cost: { tenantStatements: 0, tenantRowsRead: 0, controlRowsRead: 0 }, summary: summarizeStorage(accounts),
      };
      assertStorageReportPage(page);
      fc.pre(!(STORAGE_CLASS_NAMES as readonly string[]).includes(text));
      assert.throws(() => assertStorageReportPage({ ...page, summary: { ...page.summary, largestClasses: [text] } }));
      assert.throws(() => assertStorageReportPage({ ...page, cost: { ...page.cost, note: text } }));
    }), { numRuns: 60 });
  });
});
