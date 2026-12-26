// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { deleteHostedBoard, listHostedBoards, saveHostedBoard } from "@vaportown/adapters";
import type { FieldSave, HostedBoard } from "@vaportown/contracts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

async function replay(seed: number) {
  let state = seed >>> 0;
  function random(limit: number) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state * limit / 0x1_0000_0000);
  }
  const { db, d1 } = createSqliteD1Shim();
  const trace: string[] = [];
  const reader = { accountId: "u", sessionId: "reader", nowMs: 1 };
  const retired = new Set<string>();
  let board: HostedBoard | undefined;
  const pending: FieldSave[] = [];
  try {
    db.exec(`INSERT INTO users VALUES ('u','writer@example.test',1,1);
      INSERT INTO sessions VALUES ('a','u',1,0,100,NULL), ('b','u',1,0,100,NULL), ('reader','u',1,0,100,NULL)`);

    for (let tick = 1; tick <= 80; tick++) {
      const sessionId = random(2) ? "a" : "b";
      const scope = { ...reader, sessionId, nowMs: tick };
      const revoked = random(5) === 0;
      db.prepare("UPDATE sessions SET revoked_at_ms = ? WHERE id = ?").run(revoked ? tick : null, sessionId);
      const remove = !!board && random(6) === 0;
      const interrupted = random(6) === 0;
      const lostReply = random(4) === 0;
      if (remove && board) {
        const version = random(3) ? board.version : board.version + 1;
        if (!interrupted) {
          const result = await deleteHostedBoard(d1, scope, { id: board.id, version });
          if (revoked) assert.equal(result, "unauthorized");
          else if (version !== board.version) assert.equal(result, "conflict");
          else {
            assert.equal(result, "deleted");
            retired.add(board.id);
            board = undefined;
          }
        }
      } else {
        // Either tab may resend an arbitrarily old revision, including the first save of a deleted board.
        const retry = pending.length && random(3) === 0 ? pending.splice(random(pending.length), 1)[0] : undefined;
        const request: FieldSave = retry ?? {
          id: board?.id ?? "7880353a-7671-4ee3-aeb2-" + retired.size.toString().padStart(12, "0"),
          version: board?.version ?? 0, name: "Edit " + tick,
          entries: [{ kind: "note", topic: "retry", text: "Test edit.", file: null, source: null, at: tick }],
        };
        if (interrupted || lostReply || random(3) === 0) pending.push(request);
        if (!interrupted) {
          const reply = await saveHostedBoard(d1, scope, request);
          if (!revoked && !retired.has(request.id) && request.version === (board?.version ?? 0)) {
            board = { ...request, version: request.version + 1, updatedAtMs: tick };
          }
          if (!lostReply) assert.deepEqual(reply, revoked ? "unauthorized" : board?.name === request.name ? board : "conflict");
        }
      }
      const recovered = await listHostedBoards(d1, { ...reader, nowMs: tick });
      assert.deepEqual(recovered, board ? [board] : [], `seed=${seed}, tick=${tick}`);
      trace.push(board?.name ?? "empty");
    }
    return trace;
  } finally { db.close(); }
}

it("recovers the last committed board through sign-outs, delayed retries, and dropped responses", async () => {
  for (const seed of process.env.DST_SEED ? [Number(process.env.DST_SEED)] : [1701, 7382, 4711]) {
    assert.deepEqual(await replay(seed), await replay(seed));
  }
});
