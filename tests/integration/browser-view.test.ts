// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { startRelayFixture } from "../fixtures/relay-runtime.ts";

const fixture = JSON.parse(readFileSync("tests/fixtures/browser-view-v1.json", "utf8"));

function next(host: WebSocket, type: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      host.removeEventListener("message", receive);
      reject(new Error("Missing " + type));
    }, 5000);
    function receive(event: MessageEvent) {
      const value = JSON.parse(String(event.data));
      if (value.type !== type) return;
      host.removeEventListener("message", receive);
      clearTimeout(timer);
      resolve(value);
    }
    host.addEventListener("message", receive);
  });
}

// spec[verify view.remote.stills-sealed] Only opaque envelopes reach the selected live host.
it("ties tab traffic to the phone, host socket, and current subscription", async () => {
  const { mf, db } = await startRelayFixture();
  const api = "https://vapor.town/api/relay";
  const send = (request: unknown = fixture.input, token = "phone-token", extra: Record<string, string> = {}) =>
    mf.dispatchFetch(api + "/v2/browser-view", {
      method: "POST",
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
        "x-vapor-device-id": "second-token",
        "x-vapor-account-id": "different",
        ...extra,
      },
      body: JSON.stringify(request),
    });
  let host: WebSocket | undefined;
  try {
    assert.equal((await send(undefined, "unknown")).status, 401);
    assert.equal((await send(undefined, "host-token")).status, 403);
    assert.equal((await send(undefined, "phone-token", { origin: "https://vapor.town" })).status, 403);
    assert.equal((await send({ ...fixture.input, device_id: "other" })).status, 400);
    assert.equal((await send({ ...fixture.input, envelope: "x".repeat(17 * 1024) })).status, 413);
    assert.equal((await send()).status, 404);
    const link = await mf.dispatchFetch(api + "/agent/ws?hostId=mac1", {
      headers: { authorization: "Bearer host-token", upgrade: "websocket" },
    });
    host = link.webSocket as unknown as WebSocket;
    (host as WebSocket & { accept(): void }).accept();
    const hello = async (features: string[]) => {
      const ack = next(host!, "pong");
      host!.send(JSON.stringify({
        type: "host_hello", hostId: "mac1", hostName: "Mac", version: "fixture", accounts: [],
        leases: [], tasks: [], projects: [], sessionViewFeatures: features,
      }));
      host!.send(JSON.stringify({ type: "ping" }));
      await ack;
    };
    await hello(["sessions-list-paired-read-v1"]);
    assert.equal((await send()).status, 404);
    await hello([fixture.feature]);
    assert.equal((await send({ ...fixture.input, host_id: "unavailable" })).status, 404);
    const begin = () => {
      const wire = next(host!, "browser_view_request");
      return { wire, response: send() };
    };
    const first = begin();
    const request = await first.wire;
    assert.equal(typeof request.request_id, "string");
    assert.deepEqual(request, { ...fixture.request, request_id: request.request_id });
    assert.equal((await send()).status, 429);
    host.send(JSON.stringify({ ...fixture.reply, request_id: request.request_id }));
    const response = await first.response;
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { envelope: fixture.reply.envelope });

    const second = begin();
    const again = await second.wire;
    assert.notEqual(again.request_id, request.request_id);
    host.send(JSON.stringify({ ...fixture.reply, request_id: request.request_id }));
    host.send(JSON.stringify({ ...fixture.reply, request_id: again.request_id, envelope: null }));
    assert.equal((await second.response).status, 409);

    const last = begin();
    const pending = await last.wire;
    await db.prepare("UPDATE devices SET revoked_at_ms=1 WHERE id='phone-token'").run();
    host.send(JSON.stringify({ ...fixture.reply, request_id: pending.request_id }));
    const revoked = await last.response;
    assert.equal(revoked.status, 403);
    assert.ok(!(await revoked.text()).includes(fixture.reply.envelope));
  } finally {
    host?.close();
    await mf.dispose();
  }
});
