// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { inputAudience, inputReply, inputRequest } from "../../apps/web/src/server/paired-input-wire";

const locator = {
  version: 1, issuer: "https://vapor.town", audience: inputAudience, host_id: "host", device_id: "phone",
  grant_id: "i-" + "7".repeat(32), view_id: "g-" + "8".repeat(32), row_id: "r-" + "9".repeat(32),
};
const expires_at = Math.floor(Date.now() / 1000) + 300;

it("pairs each read with the same grant and returns only a receipt on mutation", () => {
  fc.assert(fc.property(fc.uuid(), fc.jsonValue(), fc.nat(), (uuid, other, prompt_revision) => {
    const request_id = uuid.replaceAll("-", "");
    const form = { locator, actions: ["reply", "queue"], expires_at, idle: true, prompt_revision };
    assert.ok(inputReply("read", form, { locator }));
    for (const key of ["grant_id", "row_id", "view_id"] as const) {
      const changed = { ...locator, [key]: locator[key].slice(0, 2) + request_id };
      assert.equal(inputReply("read", { ...form, locator: changed }, { locator }), false);
    }
    for (const patch of [
      { extra: other }, { actions: ["reply", "reply"] }, { actions: ["approve"] },
      { expires_at: 1 }, { steer_turn: request_id }, { prompt_revision: -1 },
    ]) assert.equal(inputReply("read", { ...form, ...patch }, { locator }), false);
    for (const op of ["status", "send", "cancel"]) {
      const req = op === "send" ? { locator, submission: { request_id } } : { locator, request_id };
      const receipt = { request_id, phase: "outcome_unknown" };
      assert.ok(inputReply(op, receipt, req));
      assert.equal(inputReply(op, { ...receipt, text: other }, req), false);
      assert.equal(inputReply(op, { ...receipt, request_id: "0".repeat(32) }, req), false);
    }
  }));
});

it("keeps drafts in the typed input grammar with an explicit turn for steering", () => {
  const id = "3".repeat(32);
  const submit = (text: string, extra: Record<string, unknown> = {}) => inputRequest("send", {
    locator, submission: { text, prompt_revision: 0, request_id: id, timing: "reply", ...extra },
  });
  assert.ok(submit("🎶".repeat(125)));
  assert.ok(submit("Use the smaller one", { timing: "steer", steer_turn: id }));
  assert.ok(submit("Next", { timing: "queue" }));
  for (const text of ["🎶".repeat(126), "", " text", "/exit", "!tool", "#run", "Vapor: event", "a@b",
    "a\nb", "a\u202eb", "a\u2028b", "a\u0000b", "\ud800"]) assert.equal(submit(text), false);
  for (const extra of [{ timing: "steer" }, { timing: "steer", steer_turn: null }, { timing: "allow" },
    { steer_turn: id }, { prompt_revision: 0.1 }, { prompt_revision: 2 ** 53 }, { extra: null }])
    assert.equal(submit("Text", extra), false);
});
