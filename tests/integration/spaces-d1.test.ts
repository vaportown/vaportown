// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { it } from "node:test";
import type { SpaceDetail, SpaceReceipt, SpacesIndex } from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";
import { handleSpaces } from "../../apps/web/src/server/spaces.ts";
import { migration, release, sample, value } from "../support/spaces.ts";

const require = createRequire(import.meta.url);
const wrangler = createRequire(require.resolve("wrangler/package.json"));
const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");

// spec[verify shared-space.separate]
// Exercise D1's batch metadata, JSON projection, and foreign key triggers
// in workerd as well as the injected SQLite failures in the other tests.
it("preserves another person's work in D1 until the final member leaves", async t => {
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: "export default { fetch() { return new Response(null, { status: 404 }) } }",
    host: "127.0.0.1", port: 0, d1Databases: ["DB"], compatibilityDate: "2026-04-01",
  }));
  t.after(() => mf.dispose());
  const db: D1DatabaseLike = await mf.getD1Database("DB");
  for (const source of [readFileSync("packages/db/migrations/0001_init_auth.sql", "utf8"), migration, migration]) {
    // Preserve the complete trigger body as one prepared statement.
    const sql = source.replace(/^\s*--.*$/gm, "").split(/;(?=\s*(?:CREATE|$))/).map(s => s.trim()).filter(Boolean);
    await db.batch(sql.map(statement => db.prepare(statement)));
  }
  await db.prepare("INSERT INTO users VALUES ('a','a@example.test',1,1),('b','b@example.test',1,1)").run();
  const call = (actor: string, init: RequestInit = {}) =>
    handleSpaces(new Request("https://vapor.town/api/spaces", init), db, actor, async () => 1_765_000_000_000);
  const a = await value<SpacesIndex>(call("a")), b = await value<SpacesIndex>(call("b"));
  const write = (actor: string, fields: object, requestId = crypto.randomUUID()) => value<SpaceReceipt>(call(actor, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: actor === "a" ? a.code : b.code, requestId, ...fields }),
  }));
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
