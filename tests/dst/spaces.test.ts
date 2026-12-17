// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import type { D1DatabaseLike } from "@vaportown/db";
import { parseSeeds } from "../support/dst-seeds.ts";
import { release, sample, spaceFixture } from "../support/spaces.ts";

function duringCommit(db: D1DatabaseLike, interrupt: () => Promise<unknown>): D1DatabaseLike {
  let once = true;
  return {
    ...db,
    async batch(statements) {
      if (once) {
        once = false;
        await interrupt();
      }
      return db.batch(statements);
    },
  };
}

// spec[verify shared-space.access]
// spec[verify shared-space.post.preview]
// Interrupt the request after its permission check but before its atomic write.
// All operations use the same simulated instant, including retries.
async function replay(seed: number) {
  const f = await spaceFixture();
  try {
    const id = await f.create();
    const b = await f.join(id, "b");
    const memberReview = await f.detail("b", id);
    const post = f.command("b", { action: "add", fields: { ...sample, title: "Entry " + seed } }, memberReview);
    const remove = () => f.write("a", id, { action: "remove", memberId: b.id });
    const action = (seed >>> 0) % 9;
    let status: number;
    let expected = 0;
    if (action === 0) {
      status = (await f.send("b", post, duringCommit(f.d1, remove))).status;
      assert.equal(status, 404);
    } else if (action === 1) {
      status = (await f.send("b", post, duringCommit(f.d1, async () => {
        await f.join(id, "c");
        await f.write("c", id, { action: "leave" });
      }))).status;
      assert.equal(status, 409);
    } else if (action === 2) {
      status = (await f.send("b", post, duringCommit(f.d1, async () => {
        await remove();
        await f.join(id, "b");
      }))).status;
      assert.equal(status, 404);
    } else if (action === 3) {
      const accept = await f.invite(id, "c");
      const cancel = () => f.write("a", id, { action: "revoke", inviteId: accept.inviteId });
      assert.equal((await f.send("c", accept, duringCommit(f.d1, cancel))).status, 404);
      assert.equal((await f.read("c", id)).status, 404);
    } else if (action === 4) {
      const first = await f.send("b", post, duringCommit(f.d1, () => f.send("b", post)));
      assert.equal(first.status, 200);
      assert.equal((await first.json()).replay, true);
      expected = 1;
    } else if (action === 5) {
      await f.write("a", id, { action: "transfer", memberId: b.id });
      const take = await f.change("b", id, { action: "acceptTransfer" });
      const lost = duringCommit(f.d1, async () => f.erase("a"));
      assert.equal((await f.send("b", take, lost)).status, 404);
      const stillHere = await f.detail("b", id);
      assert.equal(stillHere.archived, true);
      assert.equal(stillHere.role, "member");
    } else if (action === 6) {
      const separate = () => f.write("a", id, { action: "add", fields: sample });
      assert.equal((await f.send("b", post, duringCommit(f.d1, separate))).status, 200);
      expected = 2;
    } else if (action === 8) {
      const revoke = duringCommit(f.d1, async () => {
        f.db.prepare("UPDATE devices SET revoked_at_ms = ? WHERE id = 'b'").run(f.clock.now);
      });
      assert.equal((await f.send("b", post, revoke)).status, 404);
      assert.equal((await f.read("b", id)).status, 404);
      assert.deepEqual(f.db.prepare("SELECT * FROM space_requests WHERE request_id = ?").all(post.requestId), []);
    } else {
      const row = await f.write("b", id, { action: "add", fields: sample });
      const edit = { action: "edit", itemId: row.id, fields: { ...sample, tag: "First" }, revision: 1 };
      const second = await f.change("b", id, { ...edit, fields: { ...sample, tag: "Second" } });
      assert.equal((await f.send("b", second, duringCommit(f.d1, () => f.write("b", id, edit)))).status, 409);
      const view = await f.detail("a", id);
      assert.equal(view.items[0]?.tag, "First");
      assert.equal(view.items[0]?.revision, 2);
      expected = 1;
    }
    const visible = await f.detail(action === 5 ? "b" : "a", id);
    assert.equal(visible.items.length, expected);
    assert.ok(visible.members.length > 0);
    assert.equal(visible.members.filter(member => member.role === "owner").length, Number(!visible.archived));
    assert.equal((await f.read("c", id)).status, 404);
    assert.deepEqual(f.db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally {
    f.db.close();
  }
}

it("rechecks membership, issuer, audience, and item version at commit", async () => {
  for (const seed of parseSeeds(16)) {
    try { await replay(seed); }
    catch (cause) { throw new Error("Space schedule failed at DST_SEED=" + seed, { cause }); }
  }
});

it("rolls back a failed post with its receipt, then recovers a lost reply once", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  const c = await f.change("a", id, { action: "add", fields: sample });
  f.db.exec("CREATE TRIGGER stop_post AFTER INSERT ON space_items BEGIN SELECT RAISE(ABORT, 'interrupted write'); END");
  assert.equal((await f.send("a", c)).status, 503);
  assert.deepEqual(f.db.prepare("SELECT id FROM space_items").all(), []);
  assert.deepEqual(f.db.prepare("SELECT request_id FROM space_requests WHERE request_id = ?").all(c.requestId), []);
  f.db.exec("DROP TRIGGER stop_post");
  const lost = await f.send("a", c, { ...f.d1, batch: async statements => {
    await f.d1.batch(statements);
    throw new Error("Lost reply");
  } });
  assert.equal(lost.status, 503);
  assert.equal((await (await f.send("a", c)).json()).replay, true);
  assert.equal((await f.detail("a", id)).items.length, 1);
});

it("withholds private offers if the reader loses membership during signature verification", async t => {
  const f = await spaceFixture();
  t.after(() => f.db.close());
  const id = await f.create();
  await f.join(id, "b");
  await f.write("a", id, { action: "offer", package: release });
  let revoked = false;
  const response = await f.call("b", { headers: { "X-Vapor-Space": id, "X-Vapor-Space-Reader": f.codes.b! } }, {
    ...f.d1,
    prepare(sql) {
      if (sql.includes("SELECT 1 FROM space_members m JOIN shared_spaces")) {
        f.erase("b");
        revoked = true;
      }
      return f.d1.prepare(sql);
    },
  });
  assert.equal(revoked, true);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { ok: false, error: "unavailable" });
});
