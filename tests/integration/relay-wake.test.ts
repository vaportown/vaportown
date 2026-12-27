// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { generateTestApnsKeyPair } from "../support/relay-runtime.ts";
import { hello, nextFrame, wakeRelay } from "../support/wake-relay.ts";

it("accepts separate hibernating event and refresh-capable agent sockets with only bounded routes and leaves legacy agents alone", async t => {
  const r = await wakeRelay();
  t.after(r.close);
  const host = await r.agent();
  assert.deepEqual(host.tags, ["agent"]);
  assert.equal(host.ordinary, false);
  await r.send(host, hello());
  const events = await r.events();
  assert.deepEqual(events.tags, ["events"]);
  const sync = await r.sync();
  assert.deepEqual(sync.tags, ["sync"]);
  const legacy = await r.agent("linux", false);
  assert.equal(legacy.ordinary, true);
  assert.deepEqual(legacy.tags, []);
  assert.equal(legacy.attachment, undefined);
  for (const s of [host, events]) {
    const attachment = JSON.stringify(s.attachment);
    assert.ok(attachment.length < 512);
    assert.doesNotMatch(attachment, /Private machine|from-host|version|leases|tasks|accounts|projects|token|config_dir/);
  }
  assert.notDeepEqual(events.frames(), []);
  assert.deepEqual(sync.frames(), []);
});

it("coalesces cold live reads, serves independent heartbeat and sync requests, and never broadcasts a partial snapshot", async t => {
  const r = await wakeRelay();
  t.after(r.close);
  const host = await r.agent();
  assert.deepEqual(host.tags, ["agent"]);
  await r.send(host, hello());
  const events = await r.events();
  const sync = await r.sync();
  r.evict();
  const refresh = nextFrame(host, "request_host_hello");
  const tasks = r.request("v1/tasks"), snapshot = r.request("v1/snapshot");
  await refresh;
  await r.send(host, { type: "ping" });
  await r.send(events, { type: "ping" });
  await r.send(sync, { type: "ping" });
  assert.equal((await r.request("v1/sync/pull?sinceSeq=0")).status, 200);
  assert.equal(host.frames().filter(m => m.type === "request_host_hello").length, 1);
  for (const socket of [host, events, sync]) assert.equal(socket.frames().at(-1)!.type, "pong");
  await r.send(host, { type: "pool_event", event: { type: "task_updated", task: { id: "one" } } });
  assert.equal(events.frames().at(-1)!.type, "task_updated");
  await r.send(host, hello("mac", "after-wake"));
  assert.equal((await (await tasks).json())[0].id, "one");
  const merged = await (await snapshot).json();
  assert.equal(merged.accounts[0].id, "after-wake");
  assert.equal(merged.accounts[0].config_dir, undefined);
  assert.deepEqual(events.frames().map(m => m.type), ["snapshot", "pong", "task_updated", "snapshot"]);
  assert.deepEqual(sync.frames().map(m => m.type), ["pong"]);
});

it("returns a retryable error on refresh timeout or incomplete hello and accepts a later complete refresh", async t => {
  const r = await wakeRelay({ __snapshotTimeoutMs: 20 });
  t.after(r.close);
  const host = await r.agent();
  assert.deepEqual(host.tags, ["agent"]);
  r.evict();
  const response = r.request("v1/snapshot");
  await r.send(host, { type: "host_hello", accounts: [] });
  assert.equal((await response).status, 503);
  await r.send(host, hello());
  assert.equal((await r.request("v1/snapshot")).status, 200);
});

it("a revoked device cannot receive an initial broadcast or outbound refresh after hibernation", async t => {
  const r = await wakeRelay();
  t.after(r.close);
  const host = await r.agent();
  assert.deepEqual(host.tags, ["agent"]);
  await r.send(host, hello());
  const phone = await r.events();
  r.evict();
  await r.billing.revokeDevice("phone", "user", r.state.now);
  await r.send(host, hello("mac", "after-revocation"));
  assert.ok(phone.server.closed);
  assert.doesNotMatch(JSON.stringify(phone.frames()), /after-revocation/);
  r.evict();
  await r.billing.revokeDevice("agent", "user", r.state.now);
  await r.request("v1/snapshot", "second");
  assert.ok(host.server.closed);
  assert.equal(host.frames().some(m => m.type === "request_host_hello"), false);
});

it("persists APNs cooldown hashes across sleep without retaining notification content", async t => {
  const key = await generateTestApnsKeyPair();
  let sends = 0;
  const r = await wakeRelay({
    APNS_KEY_P8: key.pem, APNS_KEY_ID: "fixture", APNS_TEAM_ID: "team", APNS_BUNDLE_ID: "example",
    __fetchImpl: async () => { sends++; return new Response(null, { status: 200 }); },
  });
  t.after(r.close);
  const host = await r.agent();
  assert.deepEqual(host.tags, ["agent"]);
  const alert = { type: "pool_event", event: { type: "limit_hit", account_id: "private-account" } };
  for (const delay of [0, 10_000, 60_000]) {
    r.state.now += delay;
    r.evict();
    await r.send(host, alert);
    await r.flush();
    assert.equal(sends, delay === 60_000 ? 2 : 1);
  }
  const rows = r.sql.prepare("SELECT * FROM relay_push_cooldowns").all();
  assert.equal(rows.length, 1);
  assert.doesNotMatch(JSON.stringify(rows), /limit_hit|private-account|mac/);
});

it("limits reauthorization by device across reconnects and wakes without spending the sync allowance", async t => {
  const r = await wakeRelay();
  t.after(r.close);
  const host = await r.agent();
  await r.send(host, hello());
  const phone = await r.events();
  let reads = 0;
  const device = r.billing.getDeviceById;
  const sub = r.billing.getSubscriptionByAccountId;
  r.billing.getDeviceById = async id => { reads++; return device(id); };
  r.billing.getSubscriptionByAccountId = async id => { reads++; return sub(id); };
  for (let i = 0; i < 1700 && !phone.server.closed; i++) await r.send(phone, { type: "ping" });
  assert.ok(phone.server.closed);
  assert.ok(reads > 300 && reads <= 4800, "allow normal bursts and bound fanout work");
  const before = reads;
  r.evict();
  assert.equal((await r.request("v1/events", "phone", { headers: { upgrade: "websocket" } })).status, 429);
  assert.equal(reads, before, "reconnecting cannot reset or bypass the read budget");
  await r.send(host, { type: "ping" });
  assert.equal(host.frames().at(-1)!.type, "pong");
  assert.equal((await r.request("v1/sync/pull?sinceSeq=0")).status, 200);
  r.state.now += 60_000;
  await r.send(host, hello());
  assert.ok((await r.events()).tags.includes("events"));
});

it("keeps a cold host connected after cancellation and rejects host or owner changes", async t => {
  for (const change of ["host", "account", "plan"]) {
    const r = await wakeRelay();
    t.after(r.close);
    const host = await r.agent();
    await r.send(host, hello());
    const client = await r.events();
    r.evict();
    if (change === "plan") {
      await r.billing.upsertSubscription({ accountId: "user", plan: "free", status: "canceled", updatedAtMs: r.state.now });
      await r.send(host, hello("mac", "available-after-cancellation"));
      assert.match(JSON.stringify(client.frames()), /available-after-cancellation/);
      continue;
    }
    await r.enroll("agent", change === "host" ? "linux" : "mac", change === "account" ? "other" : "user");
    await r.send(host, hello("mac", "must-not-deliver"));
    assert.equal(host.server.closed, true);
    assert.doesNotMatch(JSON.stringify(client.frames()), /must-not-deliver/);
    assert.equal(host.frames().length, 0);
  }
});
