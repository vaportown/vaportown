// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { startRelayFixture } from "../fixtures/relay-runtime.ts";

it("sends a device-specific Sessions read only to its exact paired host", async () => {
  const { mf, db } = await startRelayFixture();
  const call = (path: string, token: string, init?: RequestInit) =>
    mf.dispatchFetch("https://vapor.town/api/relay" + path, {
      ...init,
      headers: { authorization: "Bearer " + token, ...init?.headers },
    });
  let host: WebSocket | undefined;
  try {
    const route = "/v2/queries/read";
    const target = "/v2/session-views/recipient?device_id=phone-token";
    const read = {
      query: "sessions.list",
      host_id: "mac1",
      grant_id: "g-" + "a".repeat(32),
      offset: 0,
      cursor: null,
    };
    const send = (token = "phone-token", request: unknown = read) =>
      call(route, token, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vapor-device-id": "second-token" },
        body: JSON.stringify(request),
      });
    assert.equal((await call(target, "phone-token")).status, 403);
    assert.equal((await call(target, "host-token")).status, 200);
    assert.equal((await send("unknown")).status, 401);
    assert.equal((await send("host-token")).status, 403);
    assert.equal((await send("phone-token", { ...read, device_id: "other" })).status, 400);
    const link = await call("/agent/ws?hostId=mac1", "host-token", { headers: { upgrade: "websocket" } });
    host = link.webSocket as unknown as WebSocket;
    (host as WebSocket & { accept(): void }).accept();
    const awaiting = (type = "sessions_view_read") =>
      new Promise<Record<string, unknown>>((resolve, reject) => {
        const timer = setTimeout(() => {
          host?.removeEventListener("message", receive);
          reject(new Error("No paired read"));
        }, 5000);
        const receive = (event: MessageEvent) => {
          const value = JSON.parse(String(event.data));
          if (value.type === type) {
            clearTimeout(timer);
            host!.removeEventListener("message", receive);
            resolve(value);
          }
        };
        host!.addEventListener("message", receive);
      });
    assert.equal((await send()).status, 404);
    host.send(
      JSON.stringify({
        type: "host_hello",
        hostId: "mac1",
        hostName: "fixture",
        version: "0.7.20",
        accounts: [],
        leases: [],
        tasks: [],
        projects: [],
        sessionViewFeatures: ["sessions-list-paired-read-v1"],
      }),
    );
    const helloProcessed = new Promise<void>((resolve) => {
      const pong = (e: MessageEvent) => {
        if (JSON.parse(String(e.data)).type === "pong") {
          host!.removeEventListener("message", pong);
          resolve();
        }
      };
      host!.addEventListener("message", pong);
    });
    host.send(JSON.stringify({ type: "ping" }));
    await helloProcessed;
    const running = awaiting(),
      reply = send();
    const wire = await running;
    const authority = {
      issuer: "https://vapor.town",
      audience: "vapor.sessions.paired.v1",
      account_id: "user",
      host_device_id: "host-token",
      device_id: "phone-token",
      host_id: "mac1",
    };
    assert.deepEqual(wire.authority, authority);
    assert.deepEqual(wire.request, read);
    const snapshot = {
      kind: "snapshot",
      previous: null,
      cursor: "c-" + "f".repeat(32),
      total: 1,
      offset: 0,
      reset: false,
      rows: [
        {
          id: "r-" + "b".repeat(32),
          revision: "v-" + "e".repeat(32),
          name: "Reviewed",
          project: null,
          status: "idle",
          mode: "saved",
        },
      ],
    };
    host.send(
      JSON.stringify({ type: "sessions_view_result", request_id: wire.request_id, result: snapshot }),
    );
    const response = await reply;
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), snapshot);
    const secondToken = "synthetic-second-phone";
    const hash = Buffer.from(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secondToken)),
    ).toString("hex");
    await db
      .prepare(
        "INSERT INTO devices(id,account_id,name,kind,token_hash,last_seen_at_ms,created_at_ms) VALUES('device-b','user','second','ios',?,?,1)",
      )
      .bind(hash, Date.now())
      .run();
    const peer = awaiting(),
      other = send(secondToken);
    const requestB = await peer;
    assert.equal((requestB.authority as { device_id: string }).device_id, "device-b");
    host.send(
      JSON.stringify({
        type: "sessions_view_result",
        request_id: requestB.request_id,
        result: { kind: "unavailable" },
      }),
    );
    assert.deepEqual(await (await other).json(), { kind: "unavailable" });
    const fuel = { query: "fuel.window", host_id: "mac1", grant_id: "f-" + "d".repeat(32) };
    const fuelTarget = "/v2/fuel-views/recipient?device_id=phone-token";
    assert.equal((await call(fuelTarget, "phone-token")).status, 403);
    const fuelAuthority = { ...authority, audience: "vapor.fuel.paired.v1" };
    assert.deepEqual(await (await call(fuelTarget, "host-token")).json(), fuelAuthority);
    // The host only advertised Sessions. A signed-in phone still cannot request Fuel.
    assert.equal((await send("phone-token", fuel)).status, 404);
    assert.equal((await send("phone-token", { ...fuel, grant_id: read.grant_id })).status, 400);
    const hello = new Promise<void>((resolve) => {
      const pong = (e: MessageEvent) => {
        if (JSON.parse(String(e.data)).type === "pong") {
          host!.removeEventListener("message", pong);
          resolve();
        }
      };
      host!.addEventListener("message", pong);
    });
    host.send(
      JSON.stringify({
        type: "host_hello",
        hostId: "mac1",
        sessionViewFeatures: ["sessions-list-paired-read-v1", "fuel-window-paired-read-v1"],
      }),
    );
    host.send(JSON.stringify({ type: "ping" }));
    await hello;
    const series = {
      window: { start_secs: 100, bucket_secs: 60, buckets: 1 },
      marks: [
        {
          id: "m-" + "7".repeat(32),
          revision: "v-" + "a".repeat(32),
          start_secs: 100,
          measured_microfuel: "9007199254740993",
          measured_passes: 2,
          unpriced_passes: 1,
        },
      ],
    };
    const fuelResponse = async (token: string, result: unknown, expectedDevice: string) => {
      const pending = awaiting("fuel_view_read"),
        reply = send(token, fuel);
      const wire = await pending;
      assert.deepEqual(wire.authority, { ...fuelAuthority, device_id: expectedDevice });
      assert.deepEqual(wire.request, fuel);
      host!.send(JSON.stringify({ type: "fuel_view_result", request_id: wire.request_id, series: result }));
      return reply;
    };
    const accepted = await fuelResponse("phone-token", series, "phone-token");
    assert.equal(accepted.status, 200);
    assert.deepEqual(await accepted.json(), series);
    assert.equal(accepted.headers.get("cache-control"), "no-store");
    assert.equal((await fuelResponse(secondToken, null, "device-b")).status, 403);
    assert.equal(
      (await fuelResponse("phone-token", { ...series, source: "withheld" }, "phone-token")).status,
      403,
    );
    const lateFuel = awaiting("fuel_view_read"),
      delayedFuel = send("phone-token", fuel);
    const pendingFuel = await lateFuel;
    const next = awaiting(),
      delayed = send();
    const pending = await next;
    await db.prepare("UPDATE devices SET revoked_at_ms=1 WHERE id='phone-token'").run();
    host.send(
      JSON.stringify({ type: "sessions_view_result", request_id: pending.request_id, result: snapshot }),
    );
    host.send(JSON.stringify({ type: "fuel_view_result", request_id: pendingFuel.request_id, series }));
    const closedFuel = await delayedFuel;
    assert.equal(closedFuel.status, 403);
    assert.deepEqual(await closedFuel.json(), { kind: "unavailable" });
    const revoked = await delayed;
    assert.equal(revoked.status, 403);
    assert.doesNotMatch(await revoked.text(), /Reviewed/);
  } finally {
    host?.close();
    await mf.dispose();
  }
});

it(
  "multiplexes typed snapshots, heals a lost change hint, and discards an obsolete host",
  { timeout: 16000 },
  async () => {
    const { mf, db } = await startRelayFixture();
    const call = (path: string, token: string, init?: RequestInit) =>
      mf.dispatchFetch("https://vapor.town/api/relay" + path, {
        ...init,
        headers: { authorization: "Bearer " + token, ...init?.headers },
      });
    const sockets: WebSocket[] = [];
    async function open(path: string, token: string) {
      const answer = await call(path, token, { headers: { upgrade: "websocket" } });
      assert.equal(answer.status, 101);
      const ws = answer.webSocket as unknown as WebSocket & { accept(): void };
      ws.accept();
      sockets.push(ws);
      return ws;
    }
    function until(
      ws: WebSocket,
      kind: string,
      accepts: (value: Record<string, unknown>) => boolean = () => true,
    ) {
      return new Promise<Record<string, unknown>>((resolve, reject) => {
        const timer = setTimeout(() => {
          ws.removeEventListener("message", receive);
          reject(new Error("Missing " + kind));
        }, 4500);
        const receive = (event: MessageEvent) => {
          const value = JSON.parse(String(event.data));
          if ((value.type === kind || value.subscription === kind) && accepts(value)) {
            clearTimeout(timer);
            ws.removeEventListener("message", receive);
            resolve(value);
          }
        };
        ws.addEventListener("message", receive);
      });
    }
    try {
      const wsPath = "/v2/subscriptions?host_id=mac1";
      const host = await open("/agent/ws?hostId=mac1", "host-token");
      assert.equal((await call(wsPath, "phone-token", { headers: { upgrade: "websocket" } })).status, 404);
      const known = until(host, "pong");
      host.send(
        JSON.stringify({
          type: "host_hello",
          hostId: "mac1",
          version: "0.7.20",
          sessionViewFeatures: ["sessions-list-paired-read-v1", "sessions-list-paired-subscriptions-v1"],
        }),
      );
      host.send(JSON.stringify({ type: "ping" }));
      await known;
      let revision = 0,
        checks = 0,
        reads = 0;
      const cursor = () => "c-" + (revision ? "2" : "1").repeat(32);
      host.addEventListener("message", (event) => {
        const m = JSON.parse(String(event.data));
        if (m.type === "sessions_view_read") {
          reads++;
          host.send(
            JSON.stringify({
              type: "sessions_view_result",
              request_id: m.request_id,
              result: {
                kind: "snapshot",
                previous: null,
                offset: 0,
                cursor: cursor(),
                reset: m.request.cursor != null && m.request.cursor !== cursor(),
                total: 0,
                rows: [],
              },
            }),
          );
        } else if (m.type === "sessions_view_check") {
          checks++;
          assert.ok(m.watches.length >= 1 && m.watches.length <= 2);
          host.send(
            JSON.stringify({
              type: "sessions_view_changes",
              request_id: m.request_id,
              dirty: m.watches.flatMap((w: { cursor: string }, i: number) =>
                w.cursor === cursor() ? [] : [i],
              ),
            }),
          );
        }
      });
      const phone = await open(wsPath, "phone-token");
      const q = {
        query: "sessions.list",
        grant_id: "g-" + "1".repeat(32),
        host_id: "mac1",
        offset: 0,
        cursor: null,
      };
      const firstPoll = until(host, "sessions_view_check");
      const first = until(phone, "one");
      phone.send(JSON.stringify({ op: "subscribe", subscription: "one", request: q }));
      const one = await first;
      assert.equal(((await firstPoll).watches as unknown[]).length, 1);
      const second = until(phone, "two");
      phone.send(JSON.stringify({ op: "subscribe", subscription: "two", request: q }));
      const received = [one, await second];
      await until(host, "sessions_view_check", (message) => Array.isArray(message.watches) && message.watches.length === 2);
      assert.equal(reads, 2, "both idle interests share a cursor check without reading either view again");
      assert.ok(received.every((v) => (v.result as { previous: unknown }).previous === null));
      // No generic event accompanies this update. The next batched cursor check must recover it.
      const old = cursor();
      revision = 1;
      const changed = await Promise.all([until(phone, "one"), until(phone, "two")]);
      assert.ok(changed.every((v) => (v.result as { previous: string }).previous === old));
      assert.ok(checks >= 1);
      assert.equal(reads, 4);
      const closed = new Promise<void>((resolve) =>
        phone.addEventListener("close", () => resolve(), { once: true }),
      );
      await open("/agent/ws?hostId=mac1", "host-token");
      await closed;
      await db.prepare("UPDATE devices SET revoked_at_ms=1 WHERE id='phone-token'").run();
      assert.equal((await call(wsPath, "phone-token", { headers: { upgrade: "websocket" } })).status, 401);
    } finally {
      for (const ws of sockets)
        try {
          ws.close();
        } catch {}
      await mf.dispose();
    }
  },
);
