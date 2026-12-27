// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { deleteHostedBoard, listHostedBoards } from "@vaportown/adapters";
import {
  FIELD_LIMITS, parseFieldDelete, parseFieldSave, parseHostedBoards, previewField,
  type FieldRecord,
} from "@vaportown/contracts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

const entry: FieldRecord = {
  kind: "decision", topic: "upload.retry", text: "Wait for the lock.",
  file: "src/upload.rs", source: "https://example.org/locks#retry", at: 1_798_277_400,
};
const save = { id: "65293fe3-e43d-4337-a547-2aeb7075b64e", name: "Locks", version: 0, entries: [entry] };
const board = { ...save, version: 1, updatedAtMs: 1_798_277_401_000 };

// spec[verify field.excludes.raw-files]
it("projects only the reviewed fields, preserving the page boundary while dropping work and history", () => {
  fc.assert(fc.property(fc.jsonValue(), fc.boolean(), fc.boolean(), (metadata, more, chapter) => {
    const row = {
      ...entry, source: chapter ? "ch-" + "a".repeat(32) : entry.source, session: "local:ada", id: 6, replaces: 2,
      expires: null, ended: null, metadata,
    };
    const preview = previewField({
      entries: [row, { ...row, ended: 10 }, { ...row, kind: "work", expires: 20 }],
      chapters: [metadata], more,
    });
    const reviewed = [{ ...entry, source: chapter ? null : entry.source }];
    assert.deepEqual(preview, { entries: reviewed, more, skipped: 2 });
    assert.deepEqual(previewField({ entries: reviewed, more: false }), { entries: reviewed, more: false, skipped: 0 });
    assert.equal(parseFieldSave({ ...save, entries: [row] }), null);
    assert.equal(parseFieldSave({ ...save, entries: [{ ...entry, metadata }] }), null);
    assert.equal(parseFieldSave({ ...save, metadata }), null);
    assert.equal(parseHostedBoards([{ ...board, metadata }]), null);
  }));
});

it("rejects malformed pages, unsafe paths or sources, unsupported text, and ambiguous decisions", () => {
  for (const malformed of [
    ...["/home/me/file", "~/file", "dir/../file", ".git/config", "C:\\folder", "./path", "a//b", "-f"].map(file => ({ file })),
    ...["http://example.org", "https://user@example.org/", "https://example.org/?a=1", "file:///path",
      "https://a..b", "https://a.b\\path", "https://.a", "https://a.b:123"].map(source => ({ source })),
    ...["", "bad\u0000end", "a\nb", "--json", "bad\u202etext", "\ud800", "é".repeat(1025)].map(text => ({ text })),
    { topic: "Not-a-topic" }, { kind: "log" }, { at: -1 }, { at: 1.1 }, { at: Infinity },
  ]) {
    const entries = [entry, { ...entry, kind: "note", ...malformed }];
    assert.equal(previewField({ entries, more: false }), null);
    assert.equal(parseFieldSave({ ...save, entries }), null);
  }
  assert.equal(previewField({ entries: [entry], more: 1 }), null);
  assert.equal(previewField({ entries: [entry], more: false, chapters: {} }), null);
  assert.equal(parseFieldSave({ ...save, entries: [{ ...entry, source: "ch-" + "a".repeat(32) }] }), null);
  assert.equal(parseFieldSave({ ...save, entries: [entry, entry] }), null);
  assert.equal(parseFieldSave({ ...save, entries: [] }), null);
  assert.equal(parseFieldSave({ ...save, entries: [{ ...entry, kind: "work" }] }), null);
  assert.equal(parseHostedBoards([board, board]), null);
  assert.equal(parseHostedBoards([{ ...board, version: 0 }]), null);
  assert.equal(parseHostedBoards([{ ...board, updatedAtMs: NaN }]), null);
  assert.equal(parseFieldSave({ ...save, name: "a".repeat(81) }), null);
  assert.equal(parseFieldSave({ ...save, name: "a\u0000b" }), null);
});

it("enforces the UTF-8 limit at the final byte and the row limit without truncation", () => {
  const note = { ...entry, kind: "note", text: "A" };
  const entries = Array.from({ length: FIELD_LIMITS.entries }, () => note);
  assert.deepEqual(parseFieldSave({ ...save, entries })?.entries, entries);
  assert.equal(parseFieldSave({ ...save, entries: entries.concat(note) }), null);
  assert.equal(previewField({ entries: entries.concat(note), more: false }), null);
  const exact = { ...save, version: 9, entries: entries.map(row => ({ ...row })) };
  let missing = FIELD_LIMITS.bytes - Buffer.byteLength(JSON.stringify(exact));
  for (const row of exact.entries) {
    const extra = Math.min(2047, missing);
    row.text += "é".repeat(Math.floor(extra / 2)) + "a".repeat(extra % 2);
    missing -= extra;
  }
  assert.equal(Buffer.byteLength(JSON.stringify(exact)), FIELD_LIMITS.bytes);
  assert.ok(parseFieldSave(exact));
  assert.ok(parseHostedBoards([{ ...exact, version: 10, updatedAtMs: 1 }]));
  exact.entries.at(-1)!.text += "a";
  assert.equal(parseFieldSave(exact), null);
});

it("checks board identity and revision in saves, responses, and delete requests", () => {
  fc.assert(fc.property(fc.oneof(fc.jsonValue(), fc.integer(), fc.constant(save.id)), value => {
    previewField(value);
    parseFieldSave(value);
    parseHostedBoards(value);
    parseFieldDelete(value);
    const version = typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
    const key = { id: save.id, version: value };
    assert.equal(Boolean(parseFieldSave({ ...save, ...key })), version && value < Number.MAX_SAFE_INTEGER);
    assert.equal(Boolean(parseFieldDelete(key)), version && value > 0);
    assert.equal(parseFieldDelete({ ...key, name: "unreviewed" }), null);
    assert.equal(Boolean(parseHostedBoards([{ ...board, ...key }])), version && value > 0);
    const validId = typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
    assert.equal(Boolean(parseFieldSave({ ...save, id: value })), validId);
    assert.equal(Boolean(parseFieldDelete({ id: value, version: 1 })), validId);
  }));
});

it("retrieves archived notes after clock corrections and rejects stale deletion", async t => {
  const { db, d1 } = createSqliteD1Shim();
  t.after(() => db.close());
  db.exec(`INSERT INTO users VALUES ('u','writer@example.test',1,1);
    INSERT INTO sessions VALUES ('s','u',1,0,10000,NULL)`);
  await fc.assert(fc.asyncProperty(fc.uuid({ version: 4 }), fc.integer({ min: 2, max: 9999 }),
    fc.string({ maxLength: 30 }), async (id, nowMs, text) => {
      const scope = { accountId: "u", sessionId: "s", nowMs };
      const request = { ...save, id, entries: [{ ...entry, kind: "note" as const, text: "Trial " + text + "." }] };
      db.prepare("INSERT INTO hosted_field_boards VALUES (?,?,?,1,?,?)")
        .run(scope.accountId, id, request.name, nowMs, JSON.stringify(request.entries));
      const saved = { ...request, version: 1, updatedAtMs: nowMs };
      assert.deepEqual(await listHostedBoards(d1, { ...scope, nowMs: 1 }), [saved]);
      assert.equal(await deleteHostedBoard(d1, scope, { id, version: 2 }), "conflict");
      assert.deepEqual(await listHostedBoards(d1, scope), [saved]);
      assert.equal(await deleteHostedBoard(d1, scope, { id, version: 1 }), "deleted");
      db.exec("DELETE FROM hosted_field_boards");
    }), { numRuns: 35 });
});
