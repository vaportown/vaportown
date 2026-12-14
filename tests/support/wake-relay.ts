// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createInMemoryBillingStore } from "../../apps/web/src/server/billing-store.ts";
import { UserPoolDO, type UserPoolEnv, type WebSocketLike } from "../../apps/web/src/server/user-pool-do.ts";
import { createMockWebSocketPair, createSqliteD1Shim, type MockWebSocket } from "./relay-runtime.ts";

export const hello = (hostId = "mac", id = "from-host") => ({
  type: "host_hello", hostId, hostName: "Private machine label", version: "0.7.33",
  accounts: [{ id, config_dir: "/private" }], leases: [], tasks: [{ id: "one" }], projects: [],
});

export type TestConnection = {
  tags: string[]; server: MockWebSocket & WebSocketLike; client: MockWebSocket; ordinary: boolean;
  frames(): Record<string, unknown>[];
  attachment?: unknown;
};

export async function wakeRelay(extra: Partial<UserPoolEnv> = {}) {
  const billing = createInMemoryBillingStore();
  const sql = new DatabaseSync(":memory:");
  const control = createSqliteD1Shim();
  const sockets: TestConnection[] = [];
  const state = { now: 1000 };
  const pending: Promise<unknown>[] = [];
  await billing.upsertSubscription({ accountId: "user", plan: "pro", status: "active", updatedAtMs: 100 });
  async function enroll(id: string, host: string | null, account = "user") {
    await billing.insertDevice({
      id, accountId: account, name: id, kind: host ? "mac" : "ios", hostId: host,
      tokenHash: "test-" + id, lastSeenAtMs: 100, createdAtMs: 100, revokedAtMs: null,
      apnsToken: host ? null : "0".repeat(64), apnsEnvironment: null,
    });
  }
  await enroll("agent", "mac");
  await enroll("second", "linux");
  await enroll("phone", null);
  const ctx = {
    waitUntil(p: Promise<unknown>) { pending.push(p); },
    storage: { sql: { exec(q: string, ...args: (number | string)[]) {
      const results = sql.prepare(q).all(...args);
      return { toArray: () => results };
    } } },
    getWebSockets(tag?: string) { return sockets.filter(s => !s.server.closed && s.tags.length && (!tag || s.tags.includes(tag))).map(s => s.server); },
    acceptWebSocket(socket: WebSocketLike, tags: string[] = []) {
      const connection = sockets.find(s => s.server === socket)!;
      assert.ok(connection && !connection.ordinary);
      connection.tags = tags;
    },
  };
  const make = () => new UserPoolDO(ctx, {
    DB: control.d1, __billingStore: billing, __nowMs: () => state.now, __snapshotTimeoutMs: 2000,
    __d1Provisioner: { async provision() { throw new Error("unexpected provisioning"); } },
    __createWebSocketPair() {
      const pair = createMockWebSocketPair();
      const server = pair[1] as MockWebSocket & WebSocketLike;
      const conn: TestConnection = {
        server, client: pair[0], ordinary: false, tags: [],
        frames: () => server.sent.map(s => JSON.parse(s)),
      };
      server.serializeAttachment = value => { conn.attachment = structuredClone(value); };
      server.deserializeAttachment = () => structuredClone(conn.attachment);
      server.accept = () => { assert.equal(conn.tags.length, 0); conn.ordinary = true; };
      sockets.push(conn);
      return pair;
    },
    __createUpgradeResponse: () => new Response(null, { status: 200 }),
    ...extra,
  });
  let actor = make();
  const request = (path: string, id = "phone", init: RequestInit = {}) =>
    actor.fetch(new Request("https://fixture.invalid/api/relay/" + path, {
      ...init, headers: { "x-vapor-account-id": "user", "x-vapor-device-id": id, ...init.headers },
    }));
  const open = async (path: string, id: string, host = "") => {
    const res = await request(path, id, { headers: { upgrade: "websocket", "x-vapor-host-id": host } });
    assert.equal(res.status, 200, await res.text());
    return sockets.at(-1)!;
  };
  return {
    sql, state, billing, sockets, enroll, request,
    agent: (host = "mac", refresh = true) => open("agent/ws?hostId=" + host + (refresh ? "&snapshotRefresh=1" : ""), host === "mac" ? "agent" : "second", host),
    events: () => open("v1/events", "phone"),
    sync: () => open("v1/sync/events", "phone"),
    evict() { actor = make(); },
    async send(c: TestConnection, value: unknown) { await actor.webSocketMessage(c.server, JSON.stringify(value)); },
    async disconnect(c: TestConnection) { await actor.webSocketClose(c.server, 1000, "", true); },
    async flush() { while (pending.length) await Promise.all(pending.splice(0)); },
    close() { sql.close(); control.db.close(); },
  };
}

export function nextFrame(conn: TestConnection, type: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Missing " + type)), 2000);
    conn.client.addEventListener("message", e => {
      const msg = JSON.parse(String(e.data));
      if (msg.type === type) { clearTimeout(timer); resolve(msg); }
    });
  });
}
