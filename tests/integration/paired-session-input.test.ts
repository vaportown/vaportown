// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { inputAudience, inputFeature } from "../../apps/web/src/server/paired-input-wire";
import { notificationFeature, notificationIssuer } from "../../apps/web/src/server/paired-notification-wire";
import { startRelayFixture } from "../fixtures/relay-runtime.ts";
import { hello, nextFrame, wakeRelay } from "../support/wake-relay.ts";

const path = "v2/paired-session-input/";
const locator = {
  version: 1, issuer: notificationIssuer, audience: inputAudience,
  host_id: "mac1", device_id: "phone-token", grant_id: "i-" + "2".repeat(32),
  view_id: "g-" + "3".repeat(32), row_id: "r-" + "4".repeat(32),
};
const request_id = "5".repeat(32);
const submission = { request_id, timing: "queue", prompt_revision: 3, text: "Synthetic follow-up" };
const form = {
  locator, actions: ["queue", "steer"], prompt_revision: 3, idle: false,
  steer_turn: "6".repeat(32), expires_at: Math.floor(Date.now() / 1000) + 300,
};

it("granting notification answers cannot enable a session input route", async t => {
  const relay = await wakeRelay({ PAIRED_NOTIFICATION_ANSWERS_ENABLED: "true" });
  t.after(relay.close);
  for (const op of ["recipient", "read", "send", "cancel", "claim", "status"]) {
    const res = await relay.request(path + op, "phone");
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { kind: "unavailable" });
  }
});

it("refreshes the host after wake and never passes a held message to a replacement socket", async t => {
  const relay = await wakeRelay({ PAIRED_SESSION_INPUT_ENABLED: "true" });
  t.after(relay.close);
  const host = await relay.agent();
  const request = () => relay.request(path + "send", "phone", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ locator: { ...locator, host_id: "mac", device_id: "phone" }, submission }),
  });
  await relay.send(host, { ...hello(), sessionViewFeatures: [notificationFeature] });
  assert.equal((await request()).status, 404);
  const ready = { ...hello(), sessionViewFeatures: [inputFeature] };
  await relay.send(host, ready);
  relay.evict();
  const refresh = nextFrame(host, "request_host_hello");
  const exchange = nextFrame(host, "paired_session_input");
  const sent = request();
  await refresh;
  await relay.send(host, ready);
  const held = await exchange;
  const replacement = await relay.agent();
  await relay.send(replacement, ready);
  assert.equal((await sent).status, 404);
  assert.ok(!replacement.frames().some(f => f.type === "paired_session_input"));
  const late = await relay.request(path + "claim", "agent", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ exchange_id: held.exchange_id, grant_id: locator.grant_id, request_id, operation: "send" }),
  });
  assert.equal(late.status, 403);
});

it("keeps send, status and cancellation on their reviewed pair with independent one-use claims", async () => {
  const { mf, db } = await startRelayFixture("apps/web/src/worker.ts", true, true);
  const root = "https://vapor.town/api/relay/";
  const post = (op: string, data: unknown, device = "phone-token", extra: Record<string, string> = {}) =>
    mf.dispatchFetch(root + path + op, {
      method: "POST",
      headers: { authorization: "Bearer " + device, "content-type": "application/json", ...extra },
      body: JSON.stringify(data),
    });
  let host: WebSocket | undefined;
  const next = (type: string) => new Promise<Record<string, unknown>>((res, rej) => {
    const timer = setTimeout(() => {
      host?.removeEventListener("message", receive);
      rej(new Error("Expected synthetic host frame " + type));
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
  const authority = {
    issuer: notificationIssuer, audience: inputAudience, host_id: "mac1", host_device_id: "host-token",
    account_id: "user", device_id: "phone-token",
  };
  try {
    const connected = await mf.dispatchFetch(root + "agent/ws?hostId=mac1", {
      headers: { authorization: "Bearer host-token", upgrade: "websocket" },
    });
    assert.equal(connected.status, 101);
    host = connected.webSocket;
    host!.accept();
    const online = next("pong");
    host!.send(JSON.stringify({ ...hello("mac1"), sessionViewFeatures: [inputFeature, notificationFeature] }));
    host!.send(JSON.stringify({ type: "ping" }));
    await online;
    const recipient = await mf.dispatchFetch(root + path + "recipient?host_id=mac1&device_id=phone-token", {
      headers: { authorization: "Bearer host-token" },
    });
    assert.deepEqual(await recipient.json(), authority);
    assert.equal((await post("read", { locator }, "second-token", { "x-vapor-device-id": "phone-token" })).status, 403);
    assert.equal((await post("read", { locator }, "phone-token", { origin: "https://vapor.town" })).status, 403);
    assert.equal((await post("answer", { locator, submission })).status, 404);
    assert.equal((await post("send", { locator, submission: { ...submission, timing: "approve" } })).status, 400);
    for (const operation of ["read", "send", "status", "cancel"]) {
      const input = operation === "read" ? { locator } : operation === "send" ? { locator, submission } : { locator, request_id };
      const incoming = next("paired_session_input");
      const pending = post(operation, input);
      const message = await incoming;
      const { exchange_id } = message;
      assert.deepEqual(message, { type: "paired_session_input", exchange_id, operation, authority, ...input });
      const claim = { exchange_id, request_id, grant_id: locator.grant_id, operation };
      const result = operation === "read" ? form : { request_id, phase: operation === "cancel" ? "cancelled" : "queued" };
      const respond = (value: unknown) => host!.send(JSON.stringify({ type: "paired_session_input_result", exchange_id, result: value }));
      if (operation === "send" || operation === "cancel") {
        respond({ request_id, phase: "submitted" });
        assert.equal((await post("claim", claim)).status, 403);
        const other = operation === "send" ? "cancel" : "send";
        assert.equal((await post("claim", { ...claim, operation: other }, "host-token")).status, 403);
        const wrong = await mf.dispatchFetch(root + "v2/paired-notifications/claim", {
          method: "POST", headers: { authorization: "Bearer host-token", "content-type": "application/json" },
          body: JSON.stringify({ exchange_id, grant_id: locator.grant_id, request_id }),
        });
        assert.equal(wrong.status, 403);
        const claims = await Promise.all([post("claim", claim, "host-token"), post("claim", claim, "host-token")]);
        assert.deepEqual(claims.map(c => c.status).sort(), [200, 403]);
        assert.deepEqual(await claims.find(c => c.ok)!.json(), { ...claim, authority });
      } else {
        assert.equal((await post("claim", { ...claim, operation: "send" }, "host-token")).status, 403);
      }
      if (operation === "cancel") {
        await db.prepare("UPDATE devices SET revoked_at_ms=? WHERE id=?").bind(Date.now(), "phone-token").run();
        respond(result);
        assert.equal((await pending).status, 403);
        break;
      }
      respond(result);
      const res = await pending;
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("cache-control"), "no-store");
      assert.deepEqual(await res.json(), result);
    }
  } finally {
    host?.close();
    await mf.dispose();
  }
});
