// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import type { SpaceDetail, SpaceReceipt, SpacesIndex } from "@vaportown/contracts";
import { sha256Text } from "../../apps/web/src/lib/portable-app.ts";
import { startRelayFixture } from "../fixtures/relay-runtime.ts";
import { migration, release, sample, value } from "../support/spaces.ts";

// spec[verify shared-space.separate+2]
// spec[verify vapor-pro.hosted.required+2]
// Exercise D1's batch metadata, JSON projection, and foreign key triggers
// in workerd as well as the injected SQLite failures in the other tests.
it("preserves another person's work in D1 until the final member leaves", async t => {
  const { mf, db } = await startRelayFixture();
  t.after(() => mf.dispose());
  for (const source of [migration, migration]) {
    // Preserve the complete trigger body as one prepared statement.
    const sql = source.replace(/^\s*--.*$/gm, "").split(/;(?=\s*(?:CREATE|$))/).map(s => s.trim()).filter(Boolean);
    await db.batch(sql.map(statement => db.prepare(statement)));
  }
  await db.prepare("INSERT INTO users VALUES ('a','a@example.test',1,1),('b','b@example.test',1,1)").run();
  await db.prepare("INSERT INTO subscriptions (account_id, plan, status, updated_at_ms) VALUES ('a', 'pro', 'active', 1)").run();
  const tokens: Record<string, string> = { a: crypto.randomUUID(), b: crypto.randomUUID() };
  for (const [person, token] of Object.entries(tokens)) {
    await db.prepare(`INSERT INTO devices(id, account_id, name, kind, token_hash, last_seen_at_ms, created_at_ms)
      VALUES (?, ?, 'Phone', 'ios', ?, ?, 1)`).bind(person, person, await sha256Text(token), Date.now()).run();
  }
  const call = (actor: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", "Bearer " + tokens[actor]);
    return mf.dispatchFetch("https://vapor.town/api/native/spaces", { ...init, headers });
  };
  const a = await value<SpacesIndex>(call("a")), b = await value<SpacesIndex>(call("b"));
  const post = (actor: string, fields: object, requestId = crypto.randomUUID()) => call(actor, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: actor === "a" ? a.code : b.code, requestId, ...fields }),
  });
  const write = (actor: string, fields: object, requestId = crypto.randomUUID()) =>
    value<SpaceReceipt>(post(actor, fields, requestId));
  await value(post("b", { action: "create", label: "Sam", name: "Free" }), 402);
  const { spaceId } = await write("a", { action: "create", label: "Maya", name: "Family" });
  const detail = (actor: string) => value<SpaceDetail>(call(actor, {
    headers: { "X-Vapor-Space": spaceId, "X-Vapor-Space-Reader": actor === "a" ? a.code : b.code },
  }));
  const review = ({ generation, audience, nowMs }: SpaceDetail) =>
    ({ spaceId, generation, audience, reviewedAtMs: nowMs });
  const invite = await write("a", { ...review(await detail("a")), action: "invite", recipient: b.code });
  await write("b", { action: "accept", spaceId, inviteId: invite.id, label: "Sam" });
  const member = await detail("b");
  const add = { ...review(member), action: "add", fields: sample };
  const key = crypto.randomUUID();
  const results = await Promise.all([write("b", add, key), write("b", add, key)]);
  assert.equal(results[0].id, results[1].id);
  assert.equal(results.filter(r => r.replay).length, 1);
  await write("b", { ...review(member), action: "offer", package: release });
  await db.prepare("DELETE FROM users WHERE id = 'a'").run();
  const archived = await detail("b");
  assert.equal(archived.archived, true);
  assert.equal(archived.audience, member.audience + 1);
  assert.equal(archived.items.length, 1);
  assert.equal(archived.items[0]?.note, sample.note);
  assert.equal(archived.offers[0]?.package, release);
  await write("b", { ...review(archived), action: "leave" });
  assert.equal(await db.prepare("SELECT count(*) AS n FROM shared_spaces").first("n"), 0);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM space_offers").first("n"), 0);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM space_items").first("n"), 0);
});
