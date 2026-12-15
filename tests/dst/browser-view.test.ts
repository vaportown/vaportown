// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import type { DeviceRecord } from "../../apps/web/src/server/billing-store.ts";
import { BrowserViews } from "../../apps/web/src/server/browser-view.ts";
import type { PairedHost } from "../../apps/web/src/server/paired-session-views.ts";
import { createMockWebSocketPair } from "../support/relay-runtime.ts";

function scenario() {
  const socket = createMockWebSocketPair();
  const requests: string[] = [];
  socket[0].addEventListener("message", ({ data }) => requests.push(JSON.parse(String(data)).request_id));
  const original: PairedHost = {
    hostId: "mac", deviceId: "desktop", ws: socket[1], sessionViewFeatures: ["browser-view-stills-v1"],
  };
  const other: PairedHost = { ...original, hostId: "second", deviceId: "desktop2" };
  const state = {
    host: original, active: true, signedIn: true, slow: false,
    gate: Promise.withResolvers<void>(),
  };
  const views = new BrowserViews({
    host: id => id === "mac" ? state.host : id === "second" ? other : undefined,
    device: async (account, id) => {
      if (!state.signedIn || account !== "account" || !["desktop", "desktop2", "phone"].includes(id)) return null;
      return {
        id, kind: id === "phone" ? "ios" : "mac", accountId: account,
        hostId: id === "phone" ? null : id === "desktop" ? "mac" : "second",
      } as DeviceRecord;
    },
    entitled: async () => {
      if (state.slow) await state.gate.promise;
      return state.active;
    },
  }, Date.now);
  const exchange = (signal?: AbortSignal) =>
    views.exchange("account", "phone", { host_id: "mac", envelope: "AA==" }, signal);
  const deliver = (index: number, host = original, envelope = "AQ==") => {
    assert.ok(requests[index]);
    return views.acceptWire(host, JSON.stringify({
      type: "browser_view_reply", request_id: requests[index], envelope,
    }));
  };
  return { original, other, state, views, exchange, deliver, requests };
}

// spec[verify view.remote.stills-sealed]
it("suppresses an expired or retired reply at every asynchronous boundary", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  for (const stage of ["before", "waiting", "after"]) {
    for (const fault of ["permission", "disconnect", "abort", "replace", "timeout", "revoked"]) {
      const { views, original, state, exchange, deliver, requests } = scenario();
      state.slow = stage === "before";
      const lifetime = new AbortController();
      const response = exchange(lifetime.signal);
      await settle();
      assert.equal(requests.length, stage === "before" ? 0 : 1);
      if (stage === "after") {
        state.slow = true;
        deliver(0);
        await settle();
      }
      switch (fault) {
        case "permission": state.active = false; break;
        case "disconnect": views.disconnected(original); break;
        case "abort": lifetime.abort(); break;
        case "replace": state.host = { ...original }; break;
        case "timeout": t.mock.timers.tick(5000); break;
        case "revoked": views.revalidate(new Set(["desktop"]), true); break;
      }
      if (stage === "waiting") deliver(0);
      state.gate.resolve();
      const result = await response;
      assert.equal(result.status, fault === "permission" ? 403 : 503, stage + " " + fault);
      assert.ok(!(await result.text()).includes("AQ=="));
      if (stage === "before") assert.equal(requests.length, 0);
      const ids = new Set<string>();
      views.addDevices(ids);
      assert.equal(ids.size, 0);
    }
  }
});

it("shares one phone budget across Macs and socket replacements", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const { views, other, state, deliver, requests } = scenario();
  let admitted = 0;
  for (let i = 0; i < 20; i++) {
    const host = i % 2 ? other : state.host;
    const answer = views.exchange("account", "phone", { host_id: host.hostId, envelope: "AA==" });
    await settle();
    if (requests.length > admitted) {
      deliver(admitted++, host);
      assert.equal((await answer).status, 200);
    } else {
      assert.equal((await answer).status, 429);
    }
    views.disconnected(state.host);
    state.host = { ...state.host };
    t.mock.timers.tick(100);
  }
  // The three-request burst refills one request per 200 ms.
  assert.equal(admitted, 12);
});

it("never substitutes a different socket, overlapping request, or late reply", async t => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const { original, exchange, requests, deliver, views } = scenario();
  const first = exchange();
  await settle();
  assert.equal((await exchange()).status, 429);
  deliver(0, { ...original }, "eA==");
  views.revalidate(new Set(["desktop"]), true, new Set(["desktop"]));
  views.revalidate(new Set(["desktop", "phone"]), true);
  deliver(0);
  deliver(0, original, "eA==");
  assert.deepEqual(await (await first).json(), { envelope: "AQ==" });

  const next = exchange();
  await settle();
  deliver(0);
  deliver(1, original, "bad");
  assert.equal((await next).status, 409);
  const third = exchange();
  await settle();
  t.mock.timers.tick(5000);
  assert.equal((await third).status, 503);
  assert.equal(requests.length, 3);
  for (let i = 3; i < 6; i++) {
    const ticket = exchange();
    await settle();
    deliver(i);
    assert.ok((await ticket).ok);
  }
  assert.equal((await exchange()).status, 429);
  t.mock.timers.tick(200);
  const again = exchange();
  await settle();
  deliver(6);
  assert.ok((await again).ok);
});
