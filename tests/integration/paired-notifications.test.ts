// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { startRelayFixture } from "../fixtures/relay-runtime.ts";
import { hello, nextFrame, wakeRelay } from "../support/wake-relay.ts";
import {
  decisionFeature,
  notificationAudience,
  notificationFeature,
  notificationIssuer,
} from "../../apps/web/src/server/paired-notification-wire";

it("refreshes only the selected sleeping host and never moves a request onto its replacement", async t => {
  const relay = await wakeRelay({ PAIRED_NOTIFICATION_ANSWERS_ENABLED: "true" });
  t.after(relay.close);
  const host = await relay.agent();
  const other = await relay.agent("linux");
  const path = "v2/paired-notifications/";
  const recipient = () => relay.request(path + "recipient?host_id=mac&device_id=phone", "agent");
  const capabilities = { ...hello(), sessionViewFeatures: [notificationFeature] };
  const request_id = "9".repeat(32);
  const locator = {
    version: 1,
    issuer: notificationIssuer,
    audience: notificationAudience,
    host_id: "mac",
    device_id: "phone",
    grant_id: "n-" + "4".repeat(32),
    notification_id: "ntf_fixture",
    seen_updated: "2026-12-01T10:00:00.000Z",
  };
  const receipt = () => relay.request(path + "receipt", "phone", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ locator, request_id }),
  });
  await relay.send(host, hello());
  assert.equal((await recipient()).status, 404);
  await relay.send(host, capabilities);
  relay.evict();
  const refresh = nextFrame(host, "request_host_hello");
  const review = recipient();
  const exchange = nextFrame(host, "paired_notification");
  const pending = receipt();
  await refresh;
  await relay.send(host, capabilities);
  assert.equal((await review).status, 200);
  const message = await exchange;
  await relay.send(host, { type: "paired_notification_result", exchange_id: message.exchange_id,
    result: { request_id, disposition: "applied" } });
  assert.equal((await pending).status, 200);
  assert.equal(other.frames().some(frame => frame.type === "request_host_hello"), false);

  relay.evict();
  const again = nextFrame(host, "request_host_hello");
  const replaced = receipt();
  await again;
  const next = await relay.agent();
  await relay.send(next, capabilities);
  assert.equal((await replaced).status, 503);
  assert.equal(next.frames().some(frame => frame.type === "paired_notification"), false);
});

it("keeps every mailbox operation unavailable on a default relay", async () => {
  const { mf } = await startRelayFixture();
  const base = "https://vapor.town/api/relay/v2/paired-notifications/";
  try {
    for (const op of ["recipient", "claim", "show", "answer", "receipt"]) {
      const host = op === "recipient" || op === "claim";
      const response = await mf.dispatchFetch(base + op, {
        method: op === "recipient" ? "GET" : "POST",
        headers: { authorization: host ? "Bearer host-token" : "Bearer phone-token" },
      });
      assert.equal(response.status, 404, op);
      assert.deepEqual(await response.json(), { kind: "unavailable" });
    }
  } finally {
    await mf.dispose();
  }
});

for (const decision of [false, true]) {
it("binds the " + (decision ? "decision" : "answer") + " to one phone and host, then withdraws the held response", async () => {
  const { mf, db } = await startRelayFixture("apps/web/src/worker.ts", true, false, decision);
  const root = "https://vapor.town/api/relay";
  const api = (verb: string, device: string, data: unknown, headers?: Record<string, string>) =>
    mf.dispatchFetch(root + "/v2/paired-notifications/" + verb, {
      method: "POST",
      headers: { authorization: "Bearer " + device, "content-type": "application/json", ...headers },
      body: JSON.stringify(data),
    });
  const locator = {
    version: 1,
    issuer: notificationIssuer,
    audience: notificationAudience,
    host_id: "mac1",
    device_id: "phone-token",
    grant_id: "n-" + "4".repeat(32),
    notification_id: "ntf_synthetic",
    seen_updated: "2026-05-14T14:00:00.000Z",
  };
  const request_id = "9".repeat(32);
  const body = {
    locator,
    submission: {
      request_id,
      host_id: "mac1",
      seen_updated: locator.seen_updated,
      ...(decision ? { action: "reject_once" } : { action: "reply", text: "synthetic" }),
    },
  };
  let host: WebSocket | undefined;
  const next = (type: string) =>
    new Promise<Record<string, unknown>>((res, rej) => {
      const timer = setTimeout(() => {
        host?.removeEventListener("message", receive);
        rej(new Error("Missing expected fake host exchange"));
      }, 6000);
      function receive(e: MessageEvent) {
        const m = JSON.parse(String(e.data));
        if (m.type !== type) return;
        clearTimeout(timer);
        host?.removeEventListener("message", receive);
        res(m);
      }
      host!.addEventListener("message", receive);
    });
  try {
    assert.equal(
      (await api("show", "second-token", { locator }, { "x-vapor-device-id": "phone-token" })).status,
      403,
    );
    const connected = await mf.dispatchFetch(root + "/agent/ws?hostId=mac1", {
      headers: { authorization: "Bearer host-token", upgrade: "websocket" },
    });
    assert.equal(connected.status, 101);
    host = connected.webSocket;
    host!.accept();
    const hello = next("pong");
    host!.send(
      JSON.stringify({
        type: "host_hello",
        hostId: "mac1",
        version: "fixture",
        hostName: "fixture",
        tasks: [],
        accounts: [],
        leases: [],
        projects: [],
        sessionViewFeatures: decision ? [notificationFeature, decisionFeature] : [notificationFeature],
      }),
    );
    host!.send(JSON.stringify({ type: "ping" }));
    await hello;
    const probe = await mf.dispatchFetch(
      root + "/v2/paired-notifications/recipient?host_id=mac1&device_id=phone-token&decisions=once",
      { headers: { authorization: "Bearer host-token" } },
    );
    assert.equal(probe.status, decision ? 200 : 404);
    const denied = { ...body, submission: { request_id, host_id: "mac1", seen_updated: locator.seen_updated,
      action: decision ? "allow_always" : "allow_once" } };
    assert.equal((await api("answer", "phone-token", denied)).status, 400);
    const incoming = next("paired_notification");
    const result = api("answer", "phone-token", body);
    const m = await incoming;
    assert.deepEqual(m.authority, {
      issuer: notificationIssuer,
      audience: notificationAudience,
      host_id: "mac1",
      host_device_id: "host-token",
      account_id: "user",
      device_id: "phone-token",
    });
    const claim = { exchange_id: m.exchange_id, request_id, grant_id: locator.grant_id };
    assert.equal((await api("claim", "phone-token", claim)).status, 403);
    assert.equal((await api("claim", "host-token", claim)).status, 200);
    assert.equal((await api("claim", "host-token", claim)).status, 403);
    await db.prepare("UPDATE devices SET revoked_at_ms=? WHERE id=?").bind(Date.now(), "phone-token").run();
    host!.send(
      JSON.stringify({
        type: "paired_notification_result",
        exchange_id: m.exchange_id,
        result: { request_id, disposition: "applied" },
      }),
    );
    const withheld = await result;
    assert.equal(withheld.status, 403);
    assert.deepEqual(await withheld.json(), { kind: "unavailable" });
  } finally {
    host?.close();
    await mf.dispose();
  }
});
}
