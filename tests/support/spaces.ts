// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { SpaceDetail, SpaceReceipt, SpacesIndex } from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";
import { handleSpaces } from "../../apps/web/src/server/spaces.ts";
import { sha256Text } from "../../apps/web/src/lib/portable-app.ts";
import { createSqliteD1Shim } from "./relay-runtime.ts";

export const migration = readFileSync("packages/db/migrations/0008_shared_spaces.sql", "utf8");
export const release = JSON.stringify(JSON.parse(readFileSync("tests/fixtures/portable-app-v1.json", "utf8")).release);
export const sample = { title: "Night Ferry", note: "Listen together", url: "https://example.org/song", date: "2027-01-08", tag: "Album" };
export const personId = (person: string) => "opaque-personal-signin-" + person;

export async function value<T>(request: Promise<Response>, status = 200): Promise<T> {
  const response = await request;
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const data = await response.json();
  assert.equal(response.status, status, JSON.stringify(data));
  return data as T;
}

export async function spaceFixture() {
  const { db, d1 } = createSqliteD1Shim();
  db.exec(migration);
  const clock = { now: 1_765_000_000_000 };
  const codes: Record<string, string> = {};
  const devices: Record<string, { id: string; accountId: string; tokenHash: string; token: string }> = {};
  function call(person: string, init: RequestInit, store: D1DatabaseLike = d1) {
    return handleSpaces(new Request("https://vapor.town/api/native/spaces", init), store, devices[person]!, async () => clock.now);
  }
  const index = (p: string) => value<SpacesIndex>(call(p, {}));
  function setPlan(p: string, status: string | null, pastDueSinceMs: number | null = null, plan = "pro") {
    if (status === null) {
      db.prepare("DELETE FROM subscriptions WHERE account_id = ?").run(personId(p));
      return;
    }
    db.prepare(`INSERT INTO subscriptions(account_id, plan, status, past_due_since_ms, updated_at_ms)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(account_id) DO UPDATE SET plan = excluded.plan, status = excluded.status,
        past_due_since_ms = excluded.past_due_since_ms, updated_at_ms = excluded.updated_at_ms`)
      .run(personId(p), plan, status, pastDueSinceMs, clock.now);
  }
  async function signIn(p: string, pro = p !== "c") {
    db.prepare("INSERT INTO users VALUES (?,?,1,1)").run(personId(p), p + "@example.test");
    if (pro) setPlan(p, "active");
    const kind = p === "b" ? "android" : p === "c" ? "ios" : "desktop";
    const token = crypto.randomUUID(), tokenHash = await sha256Text(token);
    devices[p] = { id: p, accountId: personId(p), tokenHash, token };
    db.prepare(`INSERT INTO devices(id, account_id, name, kind, token_hash, last_seen_at_ms, created_at_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(p, personId(p), kind, kind, tokenHash, clock.now, clock.now);
    codes[p] = (await index(p)).code;
  }
  for (const p of ["a", "b", "c"]) await signIn(p);

  function read(person: string, id: string, code = codes[person]!) {
    return call(person, { headers: { "X-Vapor-Space": id, "X-Vapor-Space-Reader": code } });
  }
  const detail = (person: string, id: string) => value<SpaceDetail>(read(person, id));
  function command<T extends object>(person: string, fields: T, view?: SpaceDetail) {
    return {
      code: codes[person]!, requestId: crypto.randomUUID(),
      ...(view && { spaceId: view.id, audience: view.audience, generation: view.generation, reviewedAtMs: view.nowMs }),
      ...fields,
    };
  }
  function send(person: string, c: object, store: D1DatabaseLike = d1) {
    return call(person, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) }, store);
  }
  async function change<T extends object>(person: string, id: string, fields: T) {
    return command(person, fields, await detail(person, id));
  }
  async function write(person: string, id: string, fields: object) {
    return value<SpaceReceipt>(send(person, await change(person, id, fields)));
  }
  async function create(person = "a", name = "Friday Club") {
    const c = command(person, { action: "create", name, label: person.toUpperCase() });
    return (await value<SpaceReceipt>(send(person, c))).spaceId;
  }
  async function invite(id: string, person: string, owner = "a") {
    const receipt = await write(owner, id, { action: "invite", recipient: codes[person] });
    return command(person, { action: "accept", spaceId: id, inviteId: receipt.id, label: person.toUpperCase() });
  }
  async function join(id: string, person: string, owner = "a") {
    return value<SpaceReceipt>(send(person, await invite(id, person, owner)));
  }
  function erase(person: string) {
    db.prepare("DELETE FROM users WHERE id = ?").run(personId(person));
  }
  return {
    db, d1, clock, codes, devices, call, read, detail, index,
    command, send, change, write, create, invite, join, signIn, setPlan, erase,
  };
}
