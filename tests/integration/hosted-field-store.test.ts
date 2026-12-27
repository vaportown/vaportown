// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it, type TestContext } from "node:test";
import { deleteHostedBoard, listHostedBoards, saveHostedBoard } from "@vaportown/adapters";
import { FIELD_LIMITS, type FieldSave } from "@vaportown/contracts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

const migration = readFileSync(new URL("../../packages/db/migrations/0010_hosted_field.sql", import.meta.url), "utf8");
const primary = { accountId: "one", sessionId: "laptop", nowMs: 12 };
const other = { accountId: "two", sessionId: "office", nowMs: 12 };
const second = { ...primary, sessionId: "desktop", nowMs: 19 };
const id = "a48abb19-2eb2-4cd4-8b4f-fd0278516501";
const save: FieldSave = {
  id, name: "Uploads", version: 0,
  entries: [{ kind: "decision", at: 10, topic: "retry", text: "Wait.", file: "src/upload.rs", source: null }],
};

function setup(context: TestContext) {
  const { db, d1 } = createSqliteD1Shim();
  context.after(() => db.close());
  db.exec(`INSERT INTO users VALUES ('one','one@example.test',1,1), ('two','two@example.test',1,1);
    INSERT INTO sessions VALUES ('laptop','one',1,0,100,NULL), ('desktop','one',1,0,100,NULL),
      ('office','two',1,0,100,NULL)`);
  return { db, d1 };
}

// spec[verify field.excludes.others+2]
// spec[verify identity.delete.effects]
it("keeps two accounts separate even with the same board UUID, through migration replay and account deletion", async t => {
  const { db, d1 } = setup(t);
  assert.deepEqual(await listHostedBoards(d1, primary), []);
  const first = await saveHostedBoard(d1, primary, save);
  assert.deepEqual(first, { ...save, version: 1, updatedAtMs: primary.nowMs });
  db.exec(migration);
  assert.deepEqual(await listHostedBoards(d1, second), [first]);
  assert.deepEqual(await listHostedBoards(d1, other), []);
  assert.equal(await deleteHostedBoard(d1, other, { id, version: 1 }), "conflict");
  assert.equal(await saveHostedBoard(d1, other, { ...save, version: 1 }), "conflict");
  const theirs = await saveHostedBoard(d1, other, { ...save, name: "Other project" });
  assert.deepEqual(await listHostedBoards(d1, primary), [first]);
  assert.deepEqual(await listHostedBoards(d1, other), [theirs]);
  db.exec("DELETE FROM users WHERE id='one'");
  assert.equal(db.prepare("SELECT id FROM hosted_field_boards WHERE account_id='one'").get(), undefined);
  assert.equal(await listHostedBoards(d1, second), null);
  assert.deepEqual(await listHostedBoards(d1, other), [theirs]);
});

it("checks expiry, account binding, and revocation for reads, creates, edits, and deletions", async t => {
  const { db, d1 } = setup(t);
  const saved = await saveHostedBoard(d1, primary, save);
  db.exec("UPDATE sessions SET revoked_at_ms=13 WHERE id='laptop'");
  for (const scope of [primary, { ...second, nowMs: 100 }, { ...second, accountId: "two" }, { ...other, accountId: "one" }]) {
    assert.equal(await listHostedBoards(d1, scope), null);
    assert.equal(await saveHostedBoard(d1, scope, save), "unauthorized");
    assert.equal(await saveHostedBoard(d1, scope, { ...save, name: "Changed", version: 1 }), "unauthorized");
    assert.equal(await deleteHostedBoard(d1, scope, { id, version: 1 }), "unauthorized");
  }
  assert.deepEqual(await listHostedBoards(d1, second), [saved]);
  assert.deepEqual(await listHostedBoards(d1, other), []);
});

it("returns the committed revision after a lost reply and refuses stale changes and replay after deletion", async t => {
  const { db, d1 } = setup(t);
  const first = await saveHostedBoard(d1, primary, save);
  assert.deepEqual(await saveHostedBoard(d1, second, save), first);
  assert.equal(await saveHostedBoard(d1, second, { ...save, name: "Different" }), "conflict");
  const edits = ["Retry", "Lock"].map(name => ({ ...save, name, version: 1 }));
  const replies = await Promise.all(edits.map(edit => saveHostedBoard(d1, second, edit)));
  assert.equal(replies.filter(reply => reply === "conflict").length, 1);
  const winner = replies.findIndex(reply => typeof reply === "object");
  assert.ok(winner >= 0);
  assert.deepEqual(await saveHostedBoard(d1, primary, edits[winner]!), replies[winner]);
  assert.equal(await saveHostedBoard(d1, primary, save), "conflict");
  assert.equal(await deleteHostedBoard(d1, primary, { id, version: 1 }), "conflict");
  assert.deepEqual(await listHostedBoards(d1, primary), [replies[winner]]);
  assert.equal(await deleteHostedBoard(d1, primary, { id, version: 2 }), "deleted");
  assert.equal(await saveHostedBoard(d1, primary, save), "conflict");
  assert.equal(await saveHostedBoard(d1, primary, edits[winner]!), "conflict");
  assert.deepEqual(await listHostedBoards(d1, primary), []);
  const row = db.prepare("SELECT name, entries, version, updated_at_ms FROM hosted_field_boards").get();
  assert.deepEqual(Object.values(row!), [null, null, null, null]);
  db.exec("DELETE FROM users WHERE id='one'");
  assert.equal(db.prepare("SELECT id FROM hosted_field_boards").get(), undefined);
});

it("reserves the final slot once, allows edits and retries when full, and releases space after deletion", async t => {
  const { d1 } = setup(t);
  const requests = Array.from({ length: FIELD_LIMITS.boards + 1 }, (_, n) =>
    ({ ...save, id: id.slice(0, -2) + n.toString(16).padStart(2, "0") }));
  const replies = await Promise.all(requests.map(input => saveHostedBoard(d1, primary, input)));
  assert.equal(replies.filter(result => result === "limit").length, 1);
  const boards = await listHostedBoards(d1, primary);
  assert.equal(boards?.length, FIELD_LIMITS.boards);
  const first = boards![0]!;
  const request = { ...save, id: first.id };
  assert.deepEqual(await saveHostedBoard(d1, second, request), first);
  const edited = await saveHostedBoard(d1, second, { ...request, version: 1, name: "Revised" });
  assert.deepEqual(edited, { ...request, name: "Revised", version: 2, updatedAtMs: second.nowMs });
  assert.equal(await deleteHostedBoard(d1, second, { id: first.id, version: 2 }), "deleted");
  const lost = requests[replies.indexOf("limit")]!;
  assert.equal(typeof await saveHostedBoard(d1, second, lost), "object");
  assert.equal((await listHostedBoards(d1, second))?.length, FIELD_LIMITS.boards);
  assert.equal(typeof await saveHostedBoard(d1, other, lost), "object");
});

it("rejects extra data before storage and rolls back an interrupted replacement", async t => {
  const { db, d1 } = setup(t);
  const extra = { ...save, entries: [{ ...save.entries[0]!, session: "local:fixture" }] };
  assert.equal(await saveHostedBoard(d1, primary, extra), "conflict");
  assert.deepEqual(await listHostedBoards(d1, primary), []);
  const saved = await saveHostedBoard(d1, primary, save);
  db.exec(`CREATE TRIGGER fail_write AFTER UPDATE ON hosted_field_boards
    BEGIN SELECT RAISE(ABORT, 'simulated interruption'); END;`);
  await assert.rejects(saveHostedBoard(d1, second, { ...save, version: 1, name: "Interrupted" }), /simulated interruption/);
  assert.deepEqual(await listHostedBoards(d1, second), [saved]);
});
