// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import {test} from "node:test";
import fc from "fast-check";
import {guideLabel} from "../../apps/web/src/components/InlineCode.tsx";
import {classifyProseColumns} from "../../apps/web/src/lib/table-columns.ts";

const cell = fc.string({maxLength: 60});
const rows = fc.array(fc.array(cell, {maxLength: 6}), {maxLength: 8});

test("one verdict per column, covering the widest row", () => {
  fc.assert(fc.property(rows, (table) => {
    const width = table.reduce((max, row) => Math.max(max, row.length), 0);
    assert.equal(classifyProseColumns(table).length, width);
  }));
});

test("a column is prose exactly when some cell is long and breakable", () => {
  fc.assert(fc.property(rows, fc.integer({min: 4, max: 48}), (table, longCell) => {
    const verdict = classifyProseColumns(table, {longCell});
    verdict.forEach((isProse, col) => {
      const expected = table.some((row) => {
        const text = (row[col] ?? "").replace(/\s+/g, " ").trim();
        return text.length > longCell && text.includes(" ");
      });
      assert.equal(isProse, expected);
    });
  }));
});

test("identifiers and figures without spaces never wrap, however long", () => {
  const token = fc.stringMatching(/^[a-z0-9$,.\-/]{1,80}$/);
  fc.assert(fc.property(fc.array(fc.array(token, {minLength: 1, maxLength: 5}), {minLength: 1, maxLength: 6}), (table) => {
    assert.ok(classifyProseColumns(table).every((isProse) => !isProse));
  }));
});

test("a short note keeps the reading face beside a model and a price", () => {
  const headers = ["Plan or model", "Output", "Notes"];
  const rows = [["Peak", "$1.20", "Use the UTC time of the request."]];
  assert.deepEqual(classifyProseColumns(rows, {headers}), [false, false, true]);
});

test("named models and short explanations retain their column roles", () => {
  const headers = ["Model", "Meaning"];
  const rows = [["Example Model with an extended name", "A second copy of a record"]];
  assert.deepEqual(classifyProseColumns(rows, {headers}), [false, true]);
});

test("properties and commands retain literal values beside a description", () => {
  const headers = ["Event properties", "Install command", "Description"];
  const rows = [["worker_id, process_id, started_at, reply_id", "npm install --save-dev example-tool", "Install locally."]];
  assert.deepEqual(classifyProseColumns(rows, {headers}), [false, false, true]);
});

test("the SemiAnalysis table wraps only its note column", () => {
  const table = [
    ["Claude Ultra", "claude-opus-5-5", "$11,726", "1,172,600 fuel", "58.63x", "Full 5h and weekly utilization ceiling"],
    ["ChatGPT Pro 200", "gpt-6.2-sol", "$4,484", "448,400 fuel", "22.42x", "Cut ~25% from $5,980 on Nov 26"],
  ];
  assert.deepEqual(classifyProseColumns(table), [false, false, false, false, false, true]);
});

// spec[verify ui.design.site-and-app]
test("link markup cannot push a short command label into the reading column", () => {
  const label = "Check with vapor daemon status";
  const link = "[Check with `vapor daemon status`](https://vapor.town/docs/getting-started)";
  assert.equal(guideLabel(link), label);
  assert.equal(guideLabel("**" + link + "**"), label);
  assert.equal(guideLabel("[Missing `marker](/docs)"), "Missing `marker");
  assert.equal(guideLabel("`[example](/docs)`"), "[example](/docs)");
  assert.deepEqual(classifyProseColumns([[guideLabel(link)]], {longCell: label.length}), [false]);
});
