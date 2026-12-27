// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { deleteHostedBoard, hasFieldArchive, listHostedBoards } from "@vaportown/adapters";
import type { FieldDelete, HostedBoard } from "@vaportown/contracts";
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
  const remaining = new Map<string, HostedBoard>();
  const pending: FieldDelete[] = [];
  try {
    db.exec(`INSERT INTO users VALUES ('u','writer@example.test',1,1);
      INSERT INTO sessions VALUES ('a','u',1,0,100,NULL), ('b','u',1,0,100,NULL), ('reader','u',1,0,100,NULL)`);

    // Both tabs start with the same archive. New boards cannot be added.
    for (let index = 1; index <= 8; index++) {
      const id = "7880353a-7671-4ee3-aeb2-" + index.toString().padStart(12, "0");
      const version = 1 + random(20);
      const board: HostedBoard = { id, version, name: "Copy " + index, updatedAtMs: index,
        entries: [{ kind: "note", topic: "retry", text: "Test.", file: null, source: null, at: index }] };
      db.prepare("INSERT INTO hosted_field_boards VALUES (?,?,?,?,?,?)")
        .run("u", id, board.name, version, index, JSON.stringify(board.entries));
      remaining.set(id, board);
    }
    const original = [...remaining.values()];
    for (let tick = 1; tick <= 80; tick++) {
      const sessionId = random(2) ? "a" : "b";
      const scope = { ...reader, sessionId, nowMs: tick };
      const revoked = random(5) === 0;
      db.prepare("UPDATE sessions SET revoked_at_ms = ? WHERE id = ?").run(revoked ? tick : null, sessionId);
      const board = original[random(original.length)]!;
      const retry = pending.length && random(2) ? pending.shift() : undefined;
      const request = retry ?? { id: board.id, version: board.version + Number(random(3) === 0) };
      const interrupted = random(6) === 0;
      const lostReply = random(4) === 0;
      if (interrupted || lostReply) pending.push(request);
      if (!interrupted) {
        const canDelete = remaining.get(request.id)?.version === request.version;
        const response = await deleteHostedBoard(d1, scope, request);
        if (!lostReply) assert.equal(response, revoked ? "unauthorized" : canDelete ? "deleted" : "conflict");
        if (!revoked && canDelete) remaining.delete(request.id);
      }
      const recovered = await listHostedBoards(d1, { ...reader, nowMs: tick });
      assert.deepEqual(recovered, [...remaining.values()].reverse(), "seed=" + seed + ", tick=" + tick);
      assert.equal(await hasFieldArchive(d1, "u"), !!remaining.size);
      trace.push([...remaining.keys()].join(","));
    }
    return trace;
  } finally { db.close(); }
}

it("recovers the remaining archive through sign-outs, delayed retries, and dropped responses", async () => {
  for (const seed of process.env.DST_SEED ? [Number(process.env.DST_SEED)] : [1701, 7382, 4711]) {
    assert.deepEqual(await replay(seed), await replay(seed));
  }
});
