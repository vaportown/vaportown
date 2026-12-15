// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { iphoneBeta } from "@vaportown/adapters";
import { isIPhoneBetaStatus, isMagicLinkIntent, parseIPhoneBetaAction } from "@vaportown/contracts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

it("accepts only known return destinations, explicit requests and versioned withdrawals", () => {
  fc.assert(fc.property(fc.oneof(fc.jsonValue(), fc.integer(), fc.constantFrom("enterprise", "account", "iphone_beta")), (value) => {
    assert.equal(isMagicLinkIntent(value), ["enterprise", "account", "iphone_beta"].some((intent) => intent === value));
    const request = { userId: "u", action: "request" };
    const withdraw = { userId: "u", action: "withdraw", requestedAtMs: value };
    const valid = typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && Number.isFinite(new Date(value).getTime());
    assert.deepEqual(parseIPhoneBetaAction(request), request);
    assert.equal(parseIPhoneBetaAction({ ...request, email: value }), null);
    assert.equal(parseIPhoneBetaAction({ ...request, requestedAtMs: value }), null);
    assert.deepEqual(parseIPhoneBetaAction(withdraw), valid ? withdraw : null);
    assert.equal(isIPhoneBetaStatus({ userId: "u", requestedAtMs: value }), valid || value === null);
    assert.equal(isIPhoneBetaStatus({ userId: value, requestedAtMs: null }), typeof value === "string" && !!value.trim());
  }));
});

it("D1 scopes a request and each revision to the active session's user", async () => {
  const { db, d1 } = createSqliteD1Shim();
  const session = { id: "primary", userId: "one" };
  try {
    db.exec(`INSERT INTO users VALUES ('one','first@example.test',1,1), ('two','second@example.test',1,1);
      INSERT INTO sessions VALUES ('primary','one',1,0,2000000000,NULL), ('other','two',1,0,2000000000,NULL)`);
    await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 1_000_000_000 }), fc.integer({ min: 1, max: 10_000 }), async (at, delay) => {
      db.exec("DELETE FROM iphone_beta_requests");
      const action = { action: "request", userId: "one" } as const;
      const later = at + delay;
      assert.equal(await iphoneBeta(d1, { ...session, id: "other" }, at, action), null);
      assert.equal(await iphoneBeta(d1, session, at, { action: "request", userId: "two" }), null);
      assert.deepEqual(await iphoneBeta(d1, session, at), { userId: "one", requestedAtMs: null });
      await iphoneBeta(d1, session, at, action);
      const cancel = (requestedAtMs: number) => iphoneBeta(d1, session, later, { action: "withdraw", userId: "one", requestedAtMs });
      assert.equal((await cancel(later))?.requestedAtMs, at);
      assert.equal((await cancel(at))?.requestedAtMs, null);
      assert.equal(await iphoneBeta(d1, session, 2_000_000_000, action), null);
      assert.equal(db.prepare("SELECT * FROM iphone_beta_requests").get(), undefined);
    }), { numRuns: 40 });
  } finally { db.close(); }
});
