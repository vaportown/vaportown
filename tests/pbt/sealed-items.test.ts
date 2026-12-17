// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import fc from "fast-check";
import { SealedFileError } from "../../packages/adapters/src/sealed-files/types.ts";
import { verifyBatch } from "../../packages/adapters/src/sealed-items/wire.ts";
import { digest, publish, tree } from "../support/sealed-files.ts";
import { restoreWrongKey, signedJournal } from "../support/sealed-items.ts";

const protocol = "specs/protocols/sealed-items.mjs";
const action = fc.constantFrom("publish", "full", "room", "stale", "lose-2", "repeat-position", "1", "2", "3", "12", "23", "123");

// spec[verify crypto.sync.opaque-keys-and-blobs]
test("the journal model agrees with each receipt, committed prefix, and retained attachment", async () => {
  const check = execFileSync(process.execPath, [protocol], {encoding: "utf8"});
  assert.match(check, /16 states, 7 mutants rejected/);
  const cases = [
    ["publish", "123", "lose-2", "2", "23", "full", "1", "stale", "3"],
    ["publish", "12", "23", "repeat-position", "2", "123", "full", "1", "stale", "3"],
    ["3", "12", "1", "stale", "publish", "full", "1", "23", "room", "12", "23", "full", "123"],
    ...fc.sample(fc.array(action, {minLength: 4, maxLength: 12}), {seed: 98212, numRuns: 24}),
  ];
  const answers: unknown[][] = JSON.parse(execFileSync(process.execPath, [protocol, "--oracle"], {
    encoding: "utf8", input: JSON.stringify(cases),
  }));
  assert.equal(answers.length, cases.length);
  for (const [index, trace] of cases.entries()) {
    const {h, build, next, hash, grant, state} = signedJournal();
    const graph = tree();
    const first = next(), second = next(first, [graph.root]);
    const log = [first, second, next(second)];
    try {
      h.store.missing(graph.transfer, [graph.root]);
      let damaged: false | "lose-2" | "repeat-position" = false;
      for (const [tick, op] of trace.entries()) {
        let reply: string | number[] | null = null;
        if (op === "publish") await publish(h.store, graph);
        else if (op === "room" || op === "full") state.fits = op === "room";
        else if (op === "lose-2" || op === "repeat-position") {
          if (!damaged && build().pull({since_seq: 0, limit: 3}).head_seq === 3) {
            if (op === "lose-2") h.storage.db.exec("DELETE FROM sj_item WHERE seq=2");
            else restoreWrongKey(h.storage.db, "composite");
            damaged = op;
          }
        } else {
          const items = Array.from(op === "stale" ? "1" : op, (n) => log[Number(n) - 1]!);
          const pending = build().push({items});
          if (op === "stale") state.grant = {...grant, head: digest("changed")};
          try {
            const {receipts} = await pending;
            assert.deepEqual(receipts.map((r) => r.hash), items.map(hash));
            reply = receipts.map((r) => r.server_seq);
          } catch (cause) {
            if (!(cause instanceof SealedFileError)) throw cause;
            reply = cause.code;
          } finally {
            state.grant = grant;
          }
        }
        let head: number;
        if (damaged === "repeat-position") {
          assert.throws(() => build().pull({since_seq: 0, limit: 1}), {code: "storage"});
          head = Number(h.storage.db.prepare("SELECT seq FROM sj_head").get()?.seq);
        } else {
          const {head_seq, changes} = build().pull({since_seq: 0, limit: damaged ? 1 : 3});
          head = head_seq;
          assert.deepEqual(changes.map((row) => row.item), log.slice(0, damaged ? 1 : head));
          if (damaged) assert.throws(() => build().pull({since_seq: 1, limit: 1}), {code: "storage"});
        }
        const pins = h.storage.sql.exec("SELECT holder FROM sf_field_pin").toArray();
        const pinned = pins.length > 0;
        if (pinned) assert.deepEqual(pins.map((row) => row.holder), [hash(second)]);
        assert.deepEqual({reply, head, pinned, damaged}, answers[index]![tick], JSON.stringify(trace.slice(0, tick + 1)));
      }
    } finally {
      h.storage.db.close();
    }
  }
});

// spec[verify crypto.sync.column-sealed]
test("the signed parser rejects altered ciphertext, private route data, and transient columns", async () => {
  const {h, grant, next, resign, hash} = signedJournal();
  const item = next();
  const parse = (packet: unknown) => verifyBatch({items: [packet]}, grant);
  try {
    const packet = structuredClone(item);
    const pending = parse(packet);
    packet.field.blob_refs.push(digest("later"));
    packet.ciphertext = "different";
    assert.equal((await pending)[0]!.hash, hash(item));
    for (const col_name of ["digest", "prompt", "generated_text", "path"]) {
      const field = {...item.field, table_name: "session", col_name};
      await assert.rejects(parse(resign({...item, field})), {code: "invalid"});
    }
    await fc.assert(fc.asyncProperty(fc.integer({min: 0, max: 4123}), fc.string({maxLength: 100}),
      async (index, name) => {
        const bytes = Buffer.from(item.ciphertext, "base64url");
        bytes[index] = bytes[index]! ^ 1;
        await assert.rejects(parse({...item, ciphertext: bytes.toString("base64url")}), {code: "denied"});
        await assert.rejects(parse({...item, field: {...item.field, name}}), {code: "invalid"});
        if (!/^[a-f0-9]{64}$/.test(name)) {
          await assert.rejects(parse({...item, field: {...item.field, pk: name}}), {code: "invalid"});
        }
      }), {seed: 12382, numRuns: 50});
  } finally {
    h.storage.db.close();
  }
});
