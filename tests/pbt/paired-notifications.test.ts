// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import {
  admits,
  notificationAudience,
  notificationIssuer,
  reply,
} from "../../apps/web/src/server/paired-notification-wire";

it("keeps a grant bound to the approved host and generation and a response to one opaque receipt", () => {
  const locator = {
    version: 1 as const,
    issuer: notificationIssuer,
    audience: notificationAudience,
    host_id: "mac1",
    device_id: "phone1",
    grant_id: "n-" + "a".repeat(32),
    notification_id: "ntf_fixture",
    seen_updated: "2026-12-17T08:30:00.000Z",
  } as const;
  fc.assert(fc.property(fc.uuid(), fc.jsonValue(), (id, extra) => {
    const request_id = id.replaceAll("-", "");
    const submission = {
      request_id,
      host_id: locator.host_id,
      seen_updated: locator.seen_updated,
      action: "reply",
      text: "synthetic",
    };
    const input = { locator, submission };
    assert.equal(admits("answer", input), true);
    assert.equal(admits("answer", { ...input, locator: { ...locator, extra } }), false);
    assert.equal(admits("answer", { locator, submission: { ...submission, host_id: "other" } }), false);
    assert.equal(admits("answer", { locator, submission: { ...submission, seen_updated: "2026-12-17T08:30:00.001Z" } }), false);
    for (const op of ["answer", "receipt"] as const) {
      const req = op === "answer" ? input : { locator, request_id };
      const result = { request_id, disposition: "applied" };
      assert.equal(reply(op, result, req), true);
      assert.equal(reply(op, { ...result, request_id: "f".repeat(32) }, req), false);
      assert.equal(reply(op, { ...result, text: extra }, req), false);
    }
  }));
});
