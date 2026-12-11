// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { startRelayFixture } from "../fixtures/relay-runtime.ts";
import {
  notificationAudience,
  notificationFeature,
  notificationIssuer,
} from "../../apps/web/src/server/paired-notification-wire";

it("binds a mailbox claim to the signed-in phone and exact host, then withdraws the held response", async () => {
  const { mf, db } = await startRelayFixture("apps/web/src/worker.ts", true);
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
      action: "reply",
      text: "synthetic",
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
        sessionViewFeatures: [notificationFeature],
      }),
    );
    host!.send(JSON.stringify({ type: "ping" }));
    await hello;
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
