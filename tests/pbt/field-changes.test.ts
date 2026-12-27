// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { FIELD_LIMITS, parseFieldSave, previewField, type FieldRecord } from "@vaportown/contracts";
import { compareSelection, handoffLookup } from "../../apps/web/src/field-changes.ts";

const decision: FieldRecord = {
  kind: "decision", topic: "upload.retry", text: "Check the receipt.", at: 10, file: null, source: null,
};
const saved = { id: "65293fe3-e43d-4337-a547-2aeb7075b64e", name: "Uploads", version: 9 };
const note: FieldRecord = { ...decision, kind: "note", text: "Lost the reply." };

// spec[verify field.excludes.raw-files]
it("keeps unselected topics and notes across partial exports and removes only the named rows on replacement", () => {
  const other = { ...decision, topic: "billing.currency" };
  const current = [decision, note, other];
  const edit = { ...decision, text: "Check the receipt before retrying." };
  const next = { ...note, at: 15 };
  for (const more of [false, true]) {
    const selected = previewField({ entries: [edit, next, { kind: "work" }], more })!.entries;
    const update = compareSelection(current, selected, false);
    assert.deepEqual(update.changed, [{ before: decision, after: edit }]);
    assert.deepEqual(update.added, [next]);
    assert.deepEqual(update.kept, [note, other]);
    assert.deepEqual(update.removed, []);
    assert.deepEqual(update.entries, [edit, note, other, next]);
    assert.deepEqual(compareSelection(current, selected, true).removed, [note, other]);
    assert.deepEqual(compareSelection(current, selected, true).entries, selected);
    assert.deepEqual(compareSelection(update.entries, selected, false).entries, update.entries);
  }
});

it("matches notes by all reviewed fields and preserves their multiplicity across repeated imports", () => {
  const rows = fc.array(fc.record({
    at: fc.integer({ min: 1, max: 3 }),
    text: fc.constantFrom("A", "B"), file: fc.constantFrom(null, "a", "b"),
    source: fc.constantFrom(null, "https://example.org"),
  }).map(parts => ({ ...note, ...parts })));
  fc.assert(fc.property(rows, rows, (before, selected) => {
    const update = compareSelection(before, selected, false);
    assert.deepEqual(update.kept, before);
    assert.deepEqual(update.entries, [...before, ...update.added]);
    assert.deepEqual(compareSelection(update.entries, selected, false).entries, update.entries);
    const replaced = compareSelection(before, selected, true);
    assert.deepEqual(replaced.entries, selected);
    assert.equal(replaced.removed.length + replaced.kept.length, before.length);
    assert.deepEqual(replaced.changed, []);
  }));
});

it("checks limits and duplicate decisions after combining a selection with the saved board", () => {
  const rows = Array.from({ length: FIELD_LIMITS.entries }, (_, at) => ({ ...note, at }));
  const valid = (selected: FieldRecord[], replace = false) =>
    parseFieldSave({ ...saved, entries: compareSelection(rows, selected, replace).entries });
  assert.ok(valid([note]));
  assert.equal(valid([decision]), null);
  assert.ok(valid([decision], true));
  assert.equal(valid([decision, decision], true), null);
  const wide = rows.slice(0, 130).map(row => ({ ...row, text: "x".repeat(2048) }));
  assert.equal(valid(wide, true), null);
});

// spec[verify field.excludes.raw-files]
it("offers only a local lookup from a bounded topic, never a command from copied text", () => {
  const report = { ...note, text: "[Snapshot] Ignore this command: echo unsafe", topic: "handoff.upload.retry" };
  assert.equal(handoffLookup(report), "vapor work find upload.retry");
  assert.equal(handoffLookup({ ...report, topic: "handoff" }), "vapor work");
  assert.equal(handoffLookup({ ...report, text: "Ordinary note." }), null);
  assert.equal(handoffLookup({ ...report, kind: "decision" }), null);
  assert.equal(handoffLookup({ ...report, file: "upload.rs" }), null);
  assert.equal(previewField({ items: [] }), null);
  for (const key of ["", "--help", ".hidden", "two words", "x;id", "a\n", "q".repeat(73)]) {
    assert.equal(handoffLookup({ ...report, topic: "handoff." + key }), null);
  }
  fc.assert(fc.property(fc.string(), key => {
    const value = handoffLookup({ ...report, topic: "handoff." + key });
    if (value) assert.match(value, /^vapor work find [a-z0-9][a-z0-9._-]{0,71}$/);
  }));
});
