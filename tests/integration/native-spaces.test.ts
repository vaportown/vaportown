// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import type { SpaceDetail, SpaceReceipt, SpacesIndex } from "@vaportown/contracts";
import { DEVICE_TOKEN_IDLE_TTL_MS } from "../../apps/web/src/server/billing-store.ts";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";
import { personId, release, sample, spaceFixture, value } from "../support/spaces.ts";

const site = "https://spaces.test";
const path = "/api/native/spaces";
const hidden = { ok: false, error: "unavailable" };

async function nativeFixture() {
  const f = await spaceFixture();
  const env: WorkerEnv = { DB: f.d1, AUTH_MODE: "live", APP_ORIGIN: site, __clock: { nowMs: () => f.clock.now } };
  function send(person: string, init: RequestInit = {}, overrides: WorkerEnv = {}, url = site + path) {
    const headers = new Headers(init.headers);
    if (person) headers.set("Authorization", "Bearer " + (f.devices[person]?.token ?? "unknown"));
    return worker.fetch(new Request(url, { ...init, headers }), { ...env, ...overrides });
  }
  function post(person: string, command: object | string, overrides?: WorkerEnv) {
    return send(person, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
      body: typeof command === "string" ? command : JSON.stringify(command) }, overrides);
  }
  function read(person: string, id: string, reader = f.codes[person]!) {
    return send(person, { headers: { "X-Vapor-Space": id, "X-Vapor-Space-Reader": reader } });
  }
  const view = (person: string, id: string) => value<SpaceDetail>(read(person, id));
  return { ...f, send, post, read, view };
}

// spec[verify shared-space.membership]
// spec[verify shared-space.separate+2]
// spec[verify shared-space.access]
it("lets two friends join, share a signed app and an item, and end access across devices", async t => {
  const f = await nativeFixture();
  t.after(() => f.db.close());
  const friend = await value<SpacesIndex>(f.send("b"));
  assert.deepEqual(friend, { code: f.codes.b, spaces: [], invites: [], nowMs: f.clock.now });
  // A native encoder can sort keys and preserve UTF-8 and slashes.
  const create = { action: "create", code: f.codes.a, label: "A", name: "Café / Books", requestId: crypto.randomUUID() };
  const { spaceId } = await value<SpaceReceipt>(f.post("a", create));
  const owner = await f.view("a", spaceId);
  const invite = f.command("a", { action: "invite", recipient: friend.code }, owner);
  const { id: inviteId } = await value<SpaceReceipt>(f.post("a", invite));
  assert.equal((await value<SpacesIndex>(f.send("b"))).invites[0]!.id, inviteId);
  const accept = f.command("b", { action: "accept", inviteId, spaceId, label: "B" });
  for (const call of [f.read("b", spaceId), f.read("c", spaceId), f.read("a", spaceId, friend.code),
    f.post("c", { ...accept, code: f.codes.c })]) assert.deepEqual(await value(call, 404), hidden);
  const { id: memberId } = await value<SpaceReceipt>(f.post("b", accept));
  await value(f.post("a", f.command("a", { action: "add", fields: sample }, owner)), 409);
  const member = await f.view("b", spaceId);
  const add = f.command("b", { action: "add", fields: sample }, member);
  const item = await value<SpaceReceipt>(f.post("b", add));
  assert.deepEqual(await value(f.post("b", add)), { ...item, replay: true });
  await value(f.post("b", f.command("b", { action: "offer", package: release }, member)));
  const current = await f.view("a", spaceId);
  assert.equal(current.items[0]!.author, memberId);
  assert.equal(current.offers[0]!.package, release);
  assert.doesNotMatch(JSON.stringify(current), /opaque-personal|example\.test|vps_|token|harness|fuel/);
  await value(f.post("a", f.command("a", { action: "remove", memberId }, current)));
  for (const call of [f.read("b", spaceId), f.post("b", add)]) assert.deepEqual(await value(call, 404), hidden);
  f.erase("a");
  assert.deepEqual(await value(f.send("a"), 401), hidden);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM shared_spaces").get()!.n, 0);
});

// spec[verify shared-space.access]
it("requires a live personal device and refuses browser requests before processing a body", async t => {
  const f = await nativeFixture();
  t.after(() => f.db.close());
  for (const call of [
    f.send(""), f.send("unknown"), f.send("a", {}, { APP_REVIEW_EMAIL: " A@Example.test " }),
  ]) assert.deepEqual(await value(call, 401), hidden);
  await value(f.send("a", { headers: { "Sec-Fetch-Mode": "cors" } }));
  for (const headers of [{ Origin: site }, { Cookie: "vt_session=sample" }, { "Sec-Fetch-Site": "same-origin" },
    { "Sec-Fetch-User": "?1" }, { "Sec-Fetch-Dest": "empty" }]) {
    for (const method of ["GET", "POST", "OPTIONS"]) {
      const response = await f.send("a", { method, headers });
      assert.equal(response.headers.get("access-control-allow-origin"), null);
      assert.equal(response.headers.get("set-cookie"), null);
      assert.deepEqual(await value(Promise.resolve(response), 404), hidden);
    }
  }
  for (const origin of ["https://vaportown.co", "http://vapor.town", "https://www.vapor.town", "https://other.test"]) {
    assert.deepEqual(await value(f.send("a", {}, {}, origin + path), 404), hidden);
  }
  await value(f.send("a", {}, {}, site + path + "?id=1"), 400);
  assert.equal((await f.send("a", {}, {}, site + "/api/spaces")).status, 404);
  await value(f.post("a", '{"action":"create","action":"add"}'), 400);
  await value(f.send("a", {}, { DB: undefined }), 503);
  f.clock.now += DEVICE_TOKEN_IDLE_TTL_MS;
  assert.deepEqual(await value(f.send("a"), 401), hidden);
});

// spec[verify shared-space.access]
// spec[verify shared-space.post.preview]
it("rejects a device revoked during upload and in the transaction that admits a write", async t => {
  const f = await nativeFixture();
  t.after(() => f.db.close());
  const revoke = (id: string) => f.db.prepare("UPDATE devices SET revoked_at_ms = ? WHERE id = ?").run(f.clock.now, id);
  const create = (id: string) => f.command(id, { action: "create", name: "Books", label: "A" });
  const body = new ReadableStream({
    pull(controller) {
      revoke("a");
      controller.enqueue(new TextEncoder().encode(JSON.stringify(create("a"))));
      controller.close();
    },
  }, { highWaterMark: 0 });
  const init = { method: "POST", headers: { "Content-Type": "application/json" }, body, duplex: "half" };
  await value(f.send("a", init), 401);
  const db = { ...f.d1, batch: (statements: Parameters<typeof f.d1.batch>[0]) => {
    revoke("b");
    return f.d1.batch(statements);
  } };
  await value(f.post("b", create("b"), { DB: db }), 401);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM space_requests").get()!.n, 0);
});

// spec[verify shared-space.access]
it("bounds lookup traffic before authentication and limits a member across addresses", async t => {
  const f = await nativeFixture();
  t.after(() => f.db.close());
  const seen: string[] = [];
  const headers = { "cf-connecting-ip": "2001:db8::abcd" };
  const SPACES_RATE_LIMITER = { async limit({ key }: { key: string }) {
    seen.push(key);
    return { success: seen.length === 1 };
  } };
  await value(f.send("a", { headers }, { SPACES_RATE_LIMITER }), 429);
  await value(f.send("", { headers }, { SPACES_RATE_LIMITER }), 429);
  assert.deepEqual(seen, ["spaces:ip:2001:db8:0:0::/64", "spaces:member:" + personId("a"), "spaces:ip:2001:db8:0:0::/64"]);
});

// spec[verify vapor-pro.hosted.required+2]
it("meters invited free-member traffic against the host plan and freezes writes atomically on lapse", async t => {
  const f = await nativeFixture();
  t.after(() => f.db.close());
  const freeCreate = f.command("c", { action: "create", name: "Blocked", label: "C" });
  assert.deepEqual(await value(f.post("c", freeCreate), 402), {
    ok: false, error: "subscription", upgradeUrl: site + "/pricing", storefrontSafe: true,
  });

  const { spaceId } = await value<SpaceReceipt>(f.post("a", f.command("a", { action: "create", name: "Hosted", label: "A" })));
  const owner = await f.view("a", spaceId);
  const { id: inviteId } = await value<SpaceReceipt>(f.post("a", f.command("a", { action: "invite", recipient: f.codes.c }, owner)));
  await value<SpaceReceipt>(f.post("c", f.command("c", { action: "accept", inviteId, spaceId, label: "C" })));

  const seen: string[] = [];
  const SPACES_RATE_LIMITER = { async limit({ key }: { key: string }) {
    seen.push(key);
    return { success: true };
  } };
  await f.signIn("d", false);
  assert.deepEqual(await value(f.send("d", {
    headers: { "X-Vapor-Space": spaceId, "X-Vapor-Space-Reader": f.codes.d! },
  }, { SPACES_RATE_LIMITER }), 404), hidden);
  assert.equal(seen.some(k => k.startsWith("spaces:host:")), false);

  seen.length = 0;
  const memberView = await value<SpaceDetail>(f.send("c", {
    headers: { "X-Vapor-Space": spaceId, "X-Vapor-Space-Reader": f.codes.c! },
  }, { SPACES_RATE_LIMITER }));
  await value<SpaceReceipt>(f.post("c", f.command("c", { action: "add", fields: sample }, memberView), { SPACES_RATE_LIMITER }));
  assert.equal(seen.filter(k => k === "spaces:host:" + personId("a")).length, 2);

  // If the hosting subscriber's plan lapses right before D1 commits the batch, no item or receipt commits.
  const latest = await f.view("c", spaceId);
  const latePost = f.command("c", { action: "add", fields: { ...sample, title: "After lapse" } }, latest);
  const db = { ...f.d1, batch: (statements: Parameters<typeof f.d1.batch>[0]) => {
    f.setPlan("a", "canceled");
    return f.d1.batch(statements);
  } };
  assert.deepEqual(await value(f.post("c", latePost, { DB: db }), 402), { ok: false, error: "frozen" });
  assert.equal((await f.view("c", spaceId)).items.length, 1);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM space_requests WHERE request_id = ?").get(latePost.requestId)!.n, 0);
});
