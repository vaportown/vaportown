// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { startRelayFixture } from "../fixtures/relay-runtime.ts";
import { hello } from "../support/wake-relay.ts";

function frame(ws: WebSocket, type: string) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => { ws.removeEventListener("message", receive); reject(new Error("Missing " + type)); }, 5000);
    const receive = (e: MessageEvent) => {
      const value = JSON.parse(String(e.data));
      if (value.type !== type) return;
      ws.removeEventListener("message", receive);
      clearTimeout(timer);
      resolve(value);
    };
    ws.addEventListener("message", receive);
  });
}

it("reconstructs the relay around workerd's open agent, events and sync sockets and waits for fresh host data", async () => {
  const { mf, db } = await startRelayFixture("tests/fixtures/relay-wake-worker.ts");
  const sockets: WebSocket[] = [];
  const request = (path: string, token = "phone-token", upgrade = false) =>
    mf.dispatchFetch("https://vapor.town/api/relay/" + path, {
      headers: { authorization: "Bearer " + token, ...(upgrade ? { upgrade: "websocket" } : {}) },
    });
  const open = async (path: string, token: string) => {
    const response = await request(path, token, true);
    assert.equal(response.status, 101);
    const socket = response.webSocket!;
    sockets.push(socket);
    socket.accept();
    return socket;
  };
  try {
    const host = await open("agent/ws?hostId=mac1&snapshotRefresh=1", "host-token");
    const ready = frame(host, "pong");
    host.send(JSON.stringify(hello("mac1")));
    host.send('{"type":"ping"}');
    await ready;
    const events = await open("v1/events", "phone-token");
    const sync = await open("v1/sync/events", "phone-token");
    assert.deepEqual(await (await request("rebuild-test-object")).json(), [1, 1, 1]);
    const refresh = frame(host, "request_host_hello");
    const snapshot = request("v1/snapshot");
    await refresh;
    const pong = frame(sync, "pong");
    sync.send('{"type":"ping"}');
    await pong;
    const notification = frame(events, "snapshot");
    host.send(JSON.stringify(hello("mac1", "after-wake")));
    const result = await snapshot;
    assert.equal(result.status, 200);
    assert.deepEqual((await notification).accounts, (await result.json()).accounts);
    assert.deepEqual(await (await request("rebuild-test-object")).json(), [1, 1, 1]);
    await db.prepare("UPDATE devices SET revoked_at_ms=1 WHERE id='host-token'").run();
    const live = await request("v1/hosts");
    assert.deepEqual(await live.json(), []);
  } finally {
    for (const socket of sockets) try { socket.close(); } catch { /* peer closed */ }
    await mf.dispose();
  }
});
