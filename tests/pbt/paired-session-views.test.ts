// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { sessionViewRead, sessionViewResult } from "../../packages/contracts/src/session-views.ts";

const nonce = "a".repeat(32);
const request = {
  query: "sessions.list",
  grant_id: "g-" + nonce,
  host_id: "fixture",
  offset: 0,
  cursor: null,
} as const;
const row = {
  id: "r-" + nonce,
  revision: "v-" + nonce,
  name: "Reviewed α",
  project: null,
  status: "idle",
  mode: "saved",
};
const snapshot = {
  kind: "snapshot",
  cursor: "c-" + nonce,
  previous: null,
  reset: false,
  offset: 0,
  total: 1,
  rows: [row],
};

it("changing the offset, source receipt or row schema closes the paired projection", () => {
  assert.ok(sessionViewRead(request));
  assert.ok(sessionViewResult(snapshot, request));
  fc.assert(
    fc.property(fc.integer({ min: 1, max: 65535 }), (offset) => {
      assert.equal(sessionViewRead({ ...request, offset }), false);
      assert.equal(sessionViewResult({ ...snapshot, offset }, request), false);
    }),
  );
  fc.assert(
    fc.property(fc.string(), fc.string(), (field, content) => {
      const extra = "private_" + field;
      assert.equal(sessionViewRead({ ...request, [extra]: content }), false);
      assert.equal(sessionViewResult({ ...snapshot, [extra]: content }, request), false);
      assert.equal(sessionViewResult({ ...snapshot, rows: [{ ...row, [extra]: content }] }, request), false);
    }),
  );
  assert.equal(sessionViewResult({ ...snapshot, rows: [row, row], total: 2 }, request), false);
  assert.equal(sessionViewResult({ ...snapshot, rows: [{ ...row, name: "bad\u202ename" }] }, request), false);
  const target = { id: row.id, revision: row.revision };
  assert.ok(sessionViewResult(snapshot, { ...request, locate: target }));
  assert.equal(
    sessionViewResult(snapshot, { ...request, locate: { ...target, revision: "v-" + "b".repeat(32) } }),
    false,
  );
  assert.equal(sessionViewResult({ kind: "unavailable", rows: [row] }, request), false);
});
