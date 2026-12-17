// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  assertStorageAggregate,
  assertStorageReportPage,
  STORAGE_CLASS_NAMES,
  type StorageAggregate,
  type StorageClassName,
  type StorageSharedTotal,
} from "../../packages/contracts/src/index.ts";
import {
  accountsAtOrAbove,
  roundDownShared,
  shareableFigure,
  aggregateStorage,
  buildAccountReport,
  capCounts,
  distribution,
  largestClasses,
  mergeClassFigures,
  nearestRank,
  summarizeStorage,
} from "../../packages/domain/src/index.ts";
import { createRunLabeller } from "../../packages/adapters/src/index.ts";
import { createLocalStorageFixture, mergeStorageReportPages, runStorageReport } from "../../scripts/storage-report.mjs";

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
        format: "vapor-storage-report/2", accounts, failedAccounts: 0, failure: null, nextCursor: null, skipCursor: null, stoppedBy: "end",
        cost: { calls: 0, tenantStatements: 0, tenantRowsRead: 0, controlRowsRead: 0 }, summary: summarizeStorage(accounts),
      };
      assertStorageReportPage(page);
      fc.pre(!(STORAGE_CLASS_NAMES as readonly string[]).includes(text));
      assert.throws(() => assertStorageReportPage({ ...page, summary: { ...page.summary, largestClasses: [text] } }));
      assert.throws(() => assertStorageReportPage({ ...page, cost: { ...page.cost, note: text } }));
    }), { numRuns: 60 });
  });

  it("rejects a cursor gap or overlap in any position of a saved run", async () => {
    const fixture = createLocalStorageFixture(Array.from({ length: 8 }, (_, i) => ({accountId:"p"+i})));
    const pages = [];
    let cursor: number | null = 0;
    do {
      const p = await runStorageReport({ ...fixture, limit:1, cursor, nowMs: () => 0 });
      assert.equal(p.startCursor, cursor);
      pages.push(p);
      cursor = p.nextCursor;
    } while (cursor !== null);
    assert.equal(mergeStorageReportPages(pages).summary.accounts, pages.length);
    fc.assert(fc.property(fc.integer({min:0,max:pages.length-1}), fc.integer({min:1,max:10_000}), fc.boolean(),
      (at, delta, before) => {
        const changed = pages.map((p,i) => at === i ? {...p, startCursor:p.startCursor + (before ? -delta : delta)} : p);
        assert.throws(() => mergeStorageReportPages(changed));
      }));
  });

  it("shares nothing from fewer than five accounts and rounds the rest to two digits", () => {
    fc.assert(fc.property(fc.array(measure, { maxLength: 12 }), measures => {
      const accounts = measures.map(m => buildAccountReport(m, caps));
      const agg = aggregateStorage(accounts);
      assertStorageAggregate(agg);
      const figures: number[] = [];
      const collect = (node: unknown): void => {
        if (typeof node === "number") figures.push(node);
        else if (node && typeof node === "object") Object.values(node).forEach(collect);
      };
      collect({ ...agg, minGroup: undefined });
      for (const f of figures) assert.equal(Number(f.toPrecision(2)), f);
      if (accounts.length < 5) {
        assert.deepEqual(agg.classes, []);
        assert.equal(agg.totals.d1Bytes, null);
        assert.equal(agg.d1Bytes.median, null);
      }
      for (const c of agg.classes) assert.ok(c.accounts! >= 5);
      for (const d of [agg.d1Bytes, agg.d1GapBytes, agg.r2Bytes]) {
        assert.ok(!("max" in d));
        for (const [p, v] of [[50, d.median], [90, d.p90], [99, d.p99]] as const) {
          assert.equal(v !== null, accounts.length >= 5 && accountsAtOrAbove(accounts.length, p) >= 5);
        }
      }
      for (const v of [...Object.values(agg.d1Cap), ...Object.values(agg.r2Cap)]) assert.ok(v === null || v === 0 || v >= 5);
    }), { numRuns: 80 });
  });

  it("prints a percentile only when five accounts lie at or above it, and never a maximum", () => {
    const shown = (n: number) => {
      const accounts = Array.from({ length: n }, (_, i) => buildAccountReport({
        label: "acct-0123456789abcdef", d1Bytes: (i + 1) * 1_000_000, ledgerD1Bytes: 0, ledgerR2Bytes: 0,
        writesThisMonth: 0, blobPutsThisMonth: 0, tombstones: 0, classes: [],
      }, caps));
      const d = aggregateStorage(accounts).d1Bytes;
      assert.ok(!("max" in d));
      return [d.median !== null, d.p90 !== null, d.p99 !== null];
    };
    // The coordinator's thresholds.
    assert.deepEqual(shown(4), [false, false, false]);
    assert.deepEqual(shown(5), [false, false, false]);
    assert.deepEqual(shown(49), [true, true, false]);
    assert.deepEqual(shown(50), [true, true, false]);
    // Where each percentile first appears under the rule.
    assert.deepEqual(shown(7), [false, false, false]);
    assert.deepEqual(shown(8), [true, false, false]);
    assert.deepEqual(shown(39), [true, false, false]);
    assert.deepEqual(shown(40), [true, true, false]);
    assert.deepEqual(shown(399), [true, true, false]);
    assert.deepEqual(shown(400), [true, true, true]);
    assert.equal(aggregateStorage([]).d1Bytes.median, null);
  });

  it("no suppressed figure can be derived from the printed ones by addition or subtraction", () => {
    // Accounts that often share classes, with an occasional dominant one.
    const skewed = fc.record({
      label: fc.constant("acct-0123456789abcdef"),
      d1Bytes: size, ledgerD1Bytes: fc.constant(0), ledgerR2Bytes: fc.constant(0),
      writesThisMonth: fc.nat({ max: 1000 }), blobPutsThisMonth: fc.constant(0), tombstones: fc.constant(0),
      classes: fc.uniqueArray(fc.record({
        class: fc.constantFrom<StorageClassName>("entities:core.tasks", "entities:forum.posts", "changelog:core.tasks", "relay.devices",
          "projected:forum.posts", "blobs.referenced", "blobs.unreferenced"),
        count: fc.integer({ min: 1, max: 1000 }),
        bytes: fc.oneof(fc.integer({ min: 1, max: 10_000 }), fc.integer({ min: 1, max: 2 ** 36 })),
      }), { selector: c => c.class, maxLength: 7 }),
    });
    const groups: Record<string, { total: (a: StorageAggregate) => StorageSharedTotal; member: (c: StorageClassName) => boolean; pick: "bytes" | "count" }> = {
      payload: { total: a => a.totals.d1PayloadBytes, member: c => /^(entities|changelog):|^relay\./.test(c), pick: "bytes" },
      projected: { total: a => a.totals.projectedBytes, member: c => c.startsWith("projected:"), pick: "bytes" },
      blobBytes: { total: a => a.totals.r2Bytes, member: c => c.startsWith("blobs."), pick: "bytes" },
      blobObjects: { total: a => a.totals.r2Objects, member: c => c.startsWith("blobs."), pick: "count" },
    };
    fc.assert(fc.property(fc.array(skewed, { minLength: 0, maxLength: 14 }), measures => {
      const accounts = measures.map(m => buildAccountReport(m, caps));
      const agg = aggregateStorage(accounts);
      for (const g of Object.values(groups)) {
        const held = new Set(accounts.flatMap(a => a.classes.filter(c => g.member(c.class) && c[g.pick] > 0).map(c => c.class)));
        const printed = agg.classes.filter(c => g.member(c.class) && c[g.pick] !== null);
        const hidden = [...held].filter(c => !printed.some(p => p.class === c));
        const total = g.total(agg);
        // An exact total next to a hidden part would give the part away; a lower bound gives nothing.
        if (typeof total === "number") {
          for (const c of hidden) {
            const truth = accounts.reduce((s, a) => s + (a.classes.find(x => x.class === c)?.[g.pick] ?? 0), 0);
            const derived = total - printed.reduce((s, p) => s + (p[g.pick] as number), 0);
            assert.ok(Math.abs(derived - truth) > 0.1 * truth, `${c} derivable from the total`);
          }
          assert.deepEqual(hidden, [], "an exact total only when every part is printed");
        }
        if (total !== null && typeof total === "object") {
          assert.ok(total.atLeast <= printed.reduce((s, p) => s + (p[g.pick] as number), 0) * 1.06 + 1);
        }
      }
      // File size = rows + the rest: exact only when both parts are.
      if (typeof agg.totals.d1Bytes === "number") {
        assert.equal(typeof agg.totals.d1PayloadBytes, "number");
        assert.equal(typeof agg.totals.d1GapBytes, "number");
      }
      // Every printed class figure has five contributors and none over half.
      for (const c of agg.classes) {
        for (const pick of ["bytes", "count"] as const) {
          if (c[pick] === null || c[pick] === 0) continue;
          const parts = accounts.map(a => a.classes.find(x => x.class === c.class)?.[pick] ?? 0).filter(v => v > 0);
          assert.ok(shareableFigure(parts), `${c.class} ${pick}`);
        }
      }
    }), { numRuns: 300 });
  });

  it("applies the dominance rules at their edges", () => {
    assert.equal(shareableFigure([1, 1, 1, 1, 4]), true, "exactly half is allowed");
    assert.equal(shareableFigure([1, 1, 1, 1, 5]), false, "more than half is not");
    assert.equal(shareableFigure([6, 6, 2, 1, 1]), true, "the top two at exactly three quarters is allowed");
    assert.equal(shareableFigure([6, 6, 1, 1, 1]), false, "the top two over three quarters is not");
    assert.equal(shareableFigure([5.0, 4.9, 0.1, 0.1, 0.1]), false, "the second holder cannot subtract their own figure");
    assert.equal(shareableFigure([10, 10, 10, 10]), false, "four contributors are too few");
    assert.equal(shareableFigure([0, 0, 0, 0, 0, 1, 1, 1, 1, 1]), true, "only contributors count");
    assert.equal(roundDownShared(5_368_709_120), 5_300_000_000);
    assert.equal(roundDownShared(0), 0);
  });

  it("hides every figure linked by a schema identity, measured from fixture databases", async () => {
    const blob = (i: number, refs?: number, bytes = 1000) =>
      ({ sha256: i.toString(16).padStart(64, "0"), bytes, mime: "image/png", generation: "g", ...(refs === undefined ? {} : { refs }) });
    const entity = (ns: string, table: string, i: number, deleted: boolean) =>
      ({ namespace: ns, table, pk: `pk-${i}`, hlc: `h${i}`, colHlcs: "{}", envelope: JSON.stringify({ body: "x".repeat(i % 50) }), deleted });
    const account = fc.record({
      tasks: fc.nat({ max: 4 }),
      posts: fc.array(fc.boolean(), { maxLength: 4 }),
      projected: fc.boolean(),
      referenced: fc.nat({ max: 4 }),
      unreferenced: fc.nat({ max: 2 }),
      cleanup: fc.nat({ max: 1 }),
      bigBlob: fc.boolean(),
      devices: fc.nat({ max: 2 }),
    });
    const linked = (agg: StorageAggregate, accounts: number) => {
      const line = (name: StorageClassName) => agg.classes.find(c => c.class === name);
      void accounts;
      const index = line("relay.blob_index");
      if (index && (index.count !== null || index.bytes !== null)) {
        // The index count is meta rows + refs rows + cleanup rows, so every blob count must be printed too.
        for (const c of ["blobs.referenced", "blobs.unreferenced", "blobs.cleanup_queued"] as const) {
          const held = agg.classes.find(x => x.class === c);
          assert.ok(held ? held.count !== null : !heldBy.has(c), `${c} hidden while the index count is printed`);
        }
      }
      for (const name of ["forum.posts", "core.tasks"] as const) {
        const e = line(`entities:${name}`), p = line(`projected:${name}`);
        if (heldBy.has(`projected:${name}`) && heldBy.has(`entities:${name}`)) {
          const shown = (l?: { count: unknown; bytes: unknown }) => !!l && l.count !== null && l.bytes !== null;
          const anyShown = (l?: { count: unknown; bytes: unknown }) => !!l && (l.count !== null || l.bytes !== null);
          if (anyShown(e) || anyShown(p)) assert.ok(shown(e) && shown(p), `${name}: entities and projections printed together or not at all`);
        }
      }
    };
    let heldBy = new Set<string>();
    await fc.assert(fc.asyncProperty(fc.array(account, { minLength: 5, maxLength: 10 }), async specs => {
      let n = 0;
      const fixture = createLocalStorageFixture(specs.map((a, i) => ({
        accountId: `pbt-${i}`,
        entities: [
          ...Array.from({ length: a.tasks }, () => entity("core", "core_tasks", n++, false)),
          ...a.posts.map(deleted => entity("plugin:forum", "posts", n++, deleted)),
        ],
        projections: a.projected && a.posts.length ? [{ namespace: "plugin:forum", table: "posts" }] : [],
        blobs: [
          ...Array.from({ length: a.referenced }, (_, j) => blob(n++, 1, a.bigBlob && j === 0 ? 2 ** 33 : 1000)),
          ...Array.from({ length: a.unreferenced }, () => blob(n++)),
        ],
        cleanup: Array.from({ length: a.cleanup }, () => ({ objectKey: `k${n++}`, bytes: 10 })),
        devices: Array.from({ length: a.devices }, () => `d${n++}`),
      })));
      const page = await runStorageReport({ ...fixture, nowMs: () => 0, periodYm: "2026-12", label: await createRunLabeller(new Uint8Array(32)) });
      heldBy = new Set(page.accounts.flatMap(a => a.classes.filter(c => c.count > 0).map(c => c.class)));
      const agg = aggregateStorage(page.accounts);
      linked(agg, page.accounts.length);
      // Exact group totals only when every part is printed.
      if (typeof agg.totals.r2Objects === "number") {
        for (const c of ["blobs.referenced", "blobs.unreferenced", "blobs.cleanup_queued"]) {
          if (heldBy.has(c)) assert.notEqual(agg.classes.find(x => x.class === c)?.count ?? null, null);
        }
      }
    }), { numRuns: 60 });
  });

  it("hides the index count that gave away one unreferenced blob (review fixture)", async () => {
    const specs = Array.from({ length: 6 }, (_, i) => ({
      accountId: `r-${i}`,
      blobs: [
        ...Array.from({ length: 5 }, (_, j) => ({ sha256: `${i}${j}`.padStart(64, "a"), bytes: 1000, mime: "image/png", generation: "g", refs: 1 })),
        ...(i === 0 ? [{ sha256: "f".repeat(64), bytes: 1000, mime: "image/png", generation: "g" }] : []),
      ],
    }));
    const fixture = createLocalStorageFixture(specs);
    const page = await runStorageReport({ ...fixture, nowMs: () => 0, periodYm: "2026-12", label: await createRunLabeller(new Uint8Array(32)) });
    const agg = aggregateStorage(page.accounts);
    const index = agg.classes.find(c => c.class === "relay.blob_index")!;
    assert.equal(index.count, null);
    assert.equal(index.bytes, null);
    assert.equal(agg.classes.find(c => c.class === "blobs.referenced")!.count, null);
    assert.ok(!agg.classes.some(c => c.class === "blobs.unreferenced"));
    assert.equal(typeof agg.totals.r2Objects, "object");
  });
});
