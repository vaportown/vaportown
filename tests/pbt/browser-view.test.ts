// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { browserViewRequest, browserViewReply, maxBrowserReply } from "../../packages/contracts/src/browser-view.ts";

const request = (envelope: unknown, host_id = "mac") => ({ envelope, host_id });
const reply = (envelope: unknown) => ({ type: "browser_view_reply", request_id: "id", envelope });
const canonical = (text: string) => {
  const bytes = Buffer.from(text, "base64");
  return bytes.length > 0 && bytes.toString("base64") === text;
};

// spec[verify view.remote.stills-sealed] The carrier preserves opaque bytes and enforces the two size limits.
it("agrees with canonical Base64 and rejects additional authority or fields", () => {
  fc.assert(fc.property(
    fc.oneof(fc.uint8Array({ maxLength: 128 }).map(bytes => Buffer.from(bytes).toString("base64")),
      fc.string(), fc.base64String(), fc.base64String().map(text => text + "A/==")),
    text => {
      assert.equal(browserViewRequest(request(text)), canonical(text));
      assert.equal(browserViewReply(reply(text)), canonical(text));
      assert.equal(browserViewRequest({ ...request(text), authority: {} }), false);
      assert.equal(browserViewReply({ ...reply(text), href: "https://example.test" }), false);
    },
  ), { numRuns: 500 });
  for (const limit of [8192, maxBrowserReply]) {
    for (let size = limit - 3; size <= limit + 3; size++) {
      const encoded = Buffer.alloc(size, 0xff).toString("base64");
      assert.equal(browserViewRequest(request(encoded)), size <= 8192);
      assert.equal(browserViewReply(reply(encoded)), size <= maxBrowserReply);
    }
  }
  assert.ok(browserViewReply(reply(null)));
  assert.ok(!browserViewRequest(request(null)));
  for (const host of ["", "\n", " mac", "mac\u0000", "mac\ud800", "ñ".repeat(129)]) {
    assert.ok(!browserViewRequest(request("AA==", host)));
  }
  assert.ok(browserViewRequest(request("AA==", "ñ".repeat(128))));
  fc.assert(fc.property(fc.jsonValue(), value => {
    if (browserViewRequest(value)) assert.deepEqual(value, request(value.envelope, value.host_id));
    if (browserViewReply(value)) assert.deepEqual(Object.keys(value).sort(), ["envelope", "request_id", "type"]);
  }));
});
