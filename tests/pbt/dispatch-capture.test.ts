// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { isModelDispatch } from "../../packages/contracts/src/model-dispatch.js";

const accepts = (capture: unknown) => isModelDispatch({
  host_id: "one", prompt: "Read", route: { choice: "auto", ultra: false }, capture,
}, "one");

it("accepts only bounded, canonical file bytes without paths", () => {
  fc.assert(fc.property(fc.uint8Array({ minLength: 1 }), fc.constantFrom("text", "pdf", "jpeg"), (bytes, kind) => {
    const data = Buffer.from(bytes).toString("base64");
    assert.ok(accepts({ kind, data }));
    assert.ok(!accepts({ kind, data, path: "/tmp/file" }));
    assert.ok(!accepts({ kind, data: data + " " }));
  }));
  for (const data of ["", "AB==", "AQ", "?", Buffer.alloc(262145).toString("base64")]) {
    assert.ok(!accepts({ kind: "text", data }));
  }
  for (const value of [null, [], {}, { kind: "png", data: "AQ==" }]) assert.ok(!accepts(value));
  assert.ok(accepts({ kind: "pdf", data: Buffer.alloc(262144).toString("base64") }));
});
