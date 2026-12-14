// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { parseSeeds } from "../support/dst-seeds.ts";
import { hello, nextFrame, wakeRelay } from "../support/wake-relay.ts";

it("fences stale replies, refreshes and closes while a replacement host is serving a live request", async () => {
  for (const seed of parseSeeds(8)) {
    const r = await wakeRelay();
    const label = `DST_SEED=${seed}`;
    try {
      const first = await r.agent();
      await r.send(first, hello("mac", "before"));
      if (seed % 2) r.evict();
      const oldFrame = nextFrame(first, "rpc_request");
      const oldRequest = r.request("v1/forum/snapshot?host_id=mac");
      const rpc = await oldFrame;
      const current = await r.agent();
      assert.equal((await oldRequest).status, 504, label);
      assert.ok(first.server.closed, label);
      assert.equal(first.attachment, null, label);
      await r.send(first, { type: "rpc_response", request_id: rpc.request_id, body: { leaked: true } });
      if (seed & 2) r.evict();
      const cold = nextFrame(current, "request_host_hello");
      const read = r.request("v1/snapshot");
      await cold;
      const delayed = [() => r.send(first, hello("mac", "stale")), () => r.disconnect(first)];
      if (seed & 4) delayed.reverse();
      for (const action of delayed) {
        await action();
        assert.equal(current.server.closed, false, label);
      }
      await r.send(current, hello("mac", "current"));
      assert.equal((await (await read).json()).accounts[0].id, "current", label);
      const next = nextFrame(current, "rpc_request");
      const request = r.request("v1/forum/snapshot?host_id=mac");
      const { request_id } = await next;
      await r.send(first, { type: "rpc_response", request_id, body: { stale: true } });
      await r.send(current, { type: "rpc_response", request_id, body: { current: true } });
      assert.deepEqual(await (await request).json(), { current: true }, label);
    } finally { r.close(); }
  }
});

it("delivers queued host events in arrival order, including an intervening complete snapshot", async t => {
  const r = await wakeRelay();
  t.after(r.close);
  const host = await r.agent();
  await r.send(host, hello());
  const events = await r.events();
  r.evict();
  const actions = [
    { type: "pool_event", event: { type: "notice", n: 1 } },
    { type: "pool_event", event: { type: "notice", n: 2 } },
    hello(),
    { type: "pool_event", event: { type: "notice", n: 3 } },
  ];
  await Promise.all(actions.map(event => r.send(host, event)));
  assert.deepEqual(events.frames().map(frame => frame.n ?? frame.type), ["snapshot", 1, 2, "snapshot", 3]);
});

it("fails a pending read if its host is replaced and waits for every host when merging", async t => {
  const r = await wakeRelay();
  t.after(r.close);
  const old = await r.agent();
  const other = await r.agent("linux");
  r.evict();
  const first = nextFrame(old, "request_host_hello");
  const second = nextFrame(other, "request_host_hello");
  const request = r.request("v1/hosts");
  await Promise.all([first, second]);
  const replacement = await r.agent();
  await r.send(other, hello("linux", "second"));
  assert.equal((await request).status, 503);
  await r.send(replacement, hello());
  assert.equal((await (await r.request("v1/hosts")).json()).length, 2);
});
