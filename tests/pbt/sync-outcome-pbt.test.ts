// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import type { SyncOp } from "../../packages/contracts/src/index.ts";
import { formatHlc, mergeSyncOp, syncOutcome, validateSyncOpSafety } from "../../packages/domain/src/index.ts";
import { checkOutcomes, winningAnswer } from "../../specs/protocols/forum-outcomes.mjs";

function stamp(counter: number) {
  return formatHlc({ ms: 500, counter, device: "0000000000000001" });
}

function offer(counter: number, fields: Record<string, unknown>, table = "questions"): SyncOp {
  return {
    namespace: "plugin:forum", table, pk: "q", op: "upsert", localSeq: counter + 1,
    hlc: stamp(counter), changedCols: fields, envelope: { id: "q", ...fields },
  };
}

const keys = ["answer_revision_id", "answer", "answered_by", "promoted_decision_id", "updated_at_secs", "answer_selection"];

it("conditions a choice on both the previous selection and its stamp, including an exact retry", () => {
  const a = "a".repeat(64), b = "b".repeat(64);
  const blue = offer(1, { answer: "blue", answered_by: "author", answer_revision_id: a,
    promoted_decision_id: "decision", updated_at_secs: 1 });
  const green = offer(2, { answer: "green", answered_by: "editor", answer_revision_id: b,
    promoted_decision_id: null, updated_at_secs: 2 });
  const chosen = { from: b, from_hlc: green.hlc, seen: [a, b], answer_hlc: blue.hlc };
  const choose = offer(3, { ...blue.changedCols, answer_selection: chosen });
  assert.equal(validateSyncOpSafety(choose).ok, true);
  const newer = mergeSyncOp(null, green).state;
  const win = mergeSyncOp(newer, choose);
  assert.equal(syncOutcome(choose, win, 3).status, "applied");
  assert.equal(syncOutcome(choose, mergeSyncOp(win.state, choose), 3).status, "identical");
  for (const change of [{ from_hlc: stamp(1) }, { from: a }]) {
    const stale = offer(4, { ...blue.changedCols, answer_selection: { ...chosen, ...change } });
    const outcome = mergeSyncOp(newer, stale);
    assert.deepEqual(outcome, { state: newer, applied: false });
    assert.equal(syncOutcome(stale, outcome, 2).status, "superseded");
  }
  for (const seen of [[a, a], [b, a], [b], ["wrong"], Array(65).fill(a)]) {
    const bad = offer(4, { ...blue.changedCols, answer_selection: { ...chosen, seen } });
    assert.equal(validateSyncOpSafety(bad).ok, false);
  }
});

// spec[verify forum.migrate.older-devices]
it("selects the entire answer in either delivery order, on clock ties and lost acknowledgements", () => {
  assert.ok(checkOutcomes() > 10);
  assert.throws(() => checkOutcomes(true), /belongs to its answer/);
  fc.assert(fc.property(fc.integer({ min: 1, max: 3 }), fc.integer({ min: 1, max: 3 }), fc.boolean(),
    fc.string(), fc.string(), (a, b, legacy, left, right) => {
      const blue = offer(a, { answer: left, answered_by: "A", promoted_decision_id: "d", updated_at_secs: 105,
        ...(legacy ? {} : { answer_revision_id: "blue" }) });
      const green = offer(b, { answer: right, answered_by: "B", updated_at_secs: 103,
        ...(legacy ? {} : { answer_revision_id: "green", promoted_decision_id: null }) });
      const expected = winningAnswer([blue, green].map(op => ({
        stamp: op.hlc, values: keys.map(k => op.envelope[k] ?? null),
      })));
      for (const [first, second] of [[blue, green], [green, blue]] as const) {
        const current = mergeSyncOp(null, first).state;
        const row = mergeSyncOp(current, second).state;
        assert.deepEqual(keys.map(k => row.envelope[k] ?? null), expected.values);
        for (const key of keys) assert.equal(row.colHlcs[key], expected.stamp);
        assert.equal(mergeSyncOp(row, second).applied, false);
        assert.equal(mergeSyncOp(row, first).applied, false);
        assert.deepEqual(keys.map(k => mergeSyncOp(row, offer(5, { question: "new title" })).state.envelope[k] ?? null), expected.values);
      }
    }), { numRuns: 200 });
});

it("restricts immutable answer revisions to Forum and never permits a rewritten decision link", () => {
  const op = offer(1, { answer: "A" }, "answer_revisions");
  const original = mergeSyncOp(null, op).state;
  assert.equal(validateSyncOpSafety({ ...op, op: "delete" }).ok, false);
  assert.equal(mergeSyncOp(original, op).applied, false);
  const altered = offer(2, { answer: "B" }, op.table);
  assert.equal(mergeSyncOp(original, altered).reason, "append_only");
  assert.equal(mergeSyncOp(original, { ...altered, namespace: "plugin:notes" }).applied, true);
});

// spec[verify forum.hold.stale-fence]
it("merges an independent title by clock across a higher Forum fence and clears an omitted released holder", () => {
  const claimed = { ...offer(4, { assignee: "holder", status: "claimed", fence: 1, title: "edited" }, "tasks"), fence: 1 };
  const release = { ...offer(3, { status: "ready", fence: 2, title: "old" }, "tasks"), fence: 2 };
  const row = mergeSyncOp(mergeSyncOp(null, claimed).state, release).state;
  assert.equal(row.envelope["title"], "edited");
  assert.equal(row.envelope["assignee"], null);
  assert.equal(row.envelope["status"], "ready");
  assert.equal(row.fence, 2);
  assert.equal(mergeSyncOp(row, claimed).reason, "stale_fence");
});
