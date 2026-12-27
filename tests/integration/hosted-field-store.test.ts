// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it, type TestContext } from "node:test";
import { deleteHostedBoard, hasFieldArchive, listHostedBoards } from "@vaportown/adapters";
import { type FieldSave } from "@vaportown/contracts";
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
  function seed(scope: typeof primary, name = save.name) {
    db.prepare("INSERT INTO hosted_field_boards VALUES (?,?,?,1,?,?)")
      .run(scope.accountId, id, name, scope.nowMs, JSON.stringify(save.entries));
    return { ...save, name, version: 1, updatedAtMs: scope.nowMs };
  }
  return { db, d1, seed };
}

// spec[verify field.excludes.others+2]
// spec[verify identity.delete.effects]
it("keeps two accounts separate even with the same board UUID, through migration replay and account deletion", async t => {
  const { db, d1, seed } = setup(t);
  assert.deepEqual(await listHostedBoards(d1, primary), []);
  const first = seed(primary);
  assert.deepEqual(first, { ...save, version: 1, updatedAtMs: primary.nowMs });
  db.exec(migration);
  assert.deepEqual(await listHostedBoards(d1, second), [first]);
  assert.deepEqual(await listHostedBoards(d1, other), []);
  assert.equal(await deleteHostedBoard(d1, other, { id, version: 1 }), "conflict");
  const theirs = seed(other, "Other project");
  assert.deepEqual(await listHostedBoards(d1, primary), [first]);
  assert.deepEqual(await listHostedBoards(d1, other), [theirs]);
  db.exec("DELETE FROM users WHERE id='one'");
  assert.equal(db.prepare("SELECT id FROM hosted_field_boards WHERE account_id='one'").get(), undefined);
  assert.equal(await listHostedBoards(d1, second), null);
  assert.deepEqual(await listHostedBoards(d1, other), [theirs]);
});

it("checks expiry, account binding, and revocation for reads and deletions", async t => {
  const { db, d1, seed } = setup(t);
  const saved = seed(primary);
  db.exec("UPDATE sessions SET revoked_at_ms=13 WHERE id='laptop'");
  for (const scope of [primary, { ...second, nowMs: 100 }, { ...second, accountId: "two" }, { ...other, accountId: "one" }]) {
    assert.equal(await listHostedBoards(d1, scope), null);
    assert.equal(await deleteHostedBoard(d1, scope, { id, version: 1 }), "unauthorized");
  }
  assert.deepEqual(await listHostedBoards(d1, second), [saved]);
  assert.deepEqual(await listHostedBoards(d1, other), []);
});

// spec[verify field.boards.local]
it("preserves the archive on interruption and rejects stale and repeated deletions", async t => {
  const { db, d1, seed } = setup(t);
  const saved = seed(primary);
  const revision = { id, version: 1 };
  assert.ok(await hasFieldArchive(d1, primary.accountId));
  assert.equal(await hasFieldArchive(d1, other.accountId), false);
  db.exec(`CREATE TRIGGER fail_write AFTER UPDATE ON hosted_field_boards
    BEGIN SELECT RAISE(ABORT, 'simulated interruption'); END;`);
  await assert.rejects(deleteHostedBoard(d1, second, revision), /simulated interruption/);
  db.exec("DROP TRIGGER fail_write");
  assert.equal(await deleteHostedBoard(d1, primary, { id, version: 2 }), "conflict");
  assert.deepEqual(await listHostedBoards(d1, second), [saved]);
  assert.equal(await deleteHostedBoard(d1, primary, revision), "deleted");
  assert.equal(await deleteHostedBoard(d1, second, revision), "conflict");
  assert.equal(await hasFieldArchive(d1, primary.accountId), false);
  assert.deepEqual(await listHostedBoards(d1, primary), []);
  const row = db.prepare("SELECT name, entries, version, updated_at_ms FROM hosted_field_boards").get();
  assert.deepEqual(Object.values(row!), [null, null, null, null]);
  db.exec("DELETE FROM users WHERE id='one'");
  assert.equal(db.prepare("SELECT id FROM hosted_field_boards").get(), undefined);
});

it("refuses to export unexpected fields from a malformed archive", async t => {
  const { db, d1, seed } = setup(t);
  seed(primary);
  db.prepare("UPDATE hosted_field_boards SET entries = ?")
    .run(JSON.stringify([{ ...save.entries[0], session: "local:fixture" }]));
  await assert.rejects(listHostedBoards(d1, primary), /Invalid stored Field board/);
});
