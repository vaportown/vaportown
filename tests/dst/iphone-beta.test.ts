// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { iphoneBeta } from "@vaportown/adapters";
import type { IPhoneBetaAction } from "@vaportown/contracts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

async function replay(seed: number) {
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state; };
  const { db, d1 } = createSqliteD1Shim();
  const session = { id: "tab", userId: "u" };
  const trace = [];
  let expected: number | null = null;
  let previous = 0;
  try {
    db.exec(`INSERT INTO users VALUES ('u','fixture@example.test',1,1);
      INSERT INTO sessions VALUES ('tab','u',1,0,999,NULL), ('reader','u',1,0,999,NULL)`);
    for (let tick = 1; tick <= 30; tick++) {
      const revoked = random() % 7 === 0;
      const interrupted = random() % 5 === 0;
      const lostReply = random() % 3 === 0;
      const request = random() % 3 === 0;
      const revision = random() % 3 === 0 ? previous : expected ?? 0;
      const action: IPhoneBetaAction = request
        ? { userId: "u", action: "request" }
        : { userId: "u", action: "withdraw", requestedAtMs: revision };
      db.prepare("UPDATE sessions SET revoked_at_ms = ? WHERE id = 'tab'").run(revoked ? tick : null);
      if (!interrupted) {
        if (!revoked) {
          if (request) expected ??= tick;
          else if (expected === revision) { previous = revision; expected = null; }
        }
        const replies = await Promise.all([1, 2].map(() => iphoneBeta(d1, session, tick, action)));
        if (!lostReply) {
          for (const reply of replies) assert.deepEqual(reply, revoked ? null : { userId: "u", requestedAtMs: expected });
        }
      }
      // After an uncertain response, read from a second valid session. Never replay a write.
      const recovered = await iphoneBeta(d1, { ...session, id: "reader" }, tick);
      assert.equal(recovered?.requestedAtMs, expected, `seed=${seed}, tick=${tick}`);
      trace.push(expected);
    }
    return trace;
  } finally { db.close(); }
}

it("recovers after duplicate requests, lost replies, stale withdrawals and revoked sessions", async () => {
  for (const seed of process.env.DST_SEED ? [Number(process.env.DST_SEED)] : [1701, 7144, 5807]) {
    assert.deepEqual(await replay(seed), await replay(seed));
  }
});
