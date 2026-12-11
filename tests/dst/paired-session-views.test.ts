// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import { PairedSessionViews } from "../../apps/web/src/server/paired-session-views.ts";
import { createMockWebSocketPair } from "../support/relay-runtime.ts";
import type { DeviceRecord } from "../../apps/web/src/server/billing-store.ts";

it("eight idle interests share a heartbeat and device lookup, and a slow reader is rechecked before egress", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 1000 });
  const counters = { devices: 0, entitlements: 0, checks: 0, reads: 0, frames: 0 };
  const hostPair = createMockWebSocketPair(),
    phonePair = createMockWebSocketPair();
  let amount = 0,
    revision = 1,
    allowed = true;
  Object.defineProperty(phonePair[1], "bufferedAmount", { get: () => amount });
  const host = {
    hostId: "host",
    deviceId: "hostdev",
    ws: hostPair[1],
    sessionViewFeatures: ["sessions-list-paired-read-v1", "sessions-list-paired-subscriptions-v1"],
  };
  const entry = (id: string, kind: string, hostId: string | null): DeviceRecord => ({
    id,
    kind,
    hostId,
    name: id,
    accountId: "person",
    apnsToken: null,
    apnsEnvironment: null,
    revokedAtMs: null,
    createdAtMs: 1,
    lastSeenAtMs: 1,
    tokenHash: "synthetic",
  });
  const relay = new PairedSessionViews({
    host: (id) => (id === "host" ? host : undefined),
    device: async (_a, id) => {
      counters.devices++;
      return id === "phone" && allowed
        ? entry(id, "ios", null)
        : id === "hostdev"
          ? entry(id, "mac", "host")
          : null;
    },
    entitled: async () => {
      counters.entitlements++;
      return true;
    },
  });
  const current = () => "c-" + String(revision).repeat(32);
  hostPair[0].addEventListener("message", (event) => {
    const m = JSON.parse(String(event.data));
    if (m.type === "sessions_view_check") {
      counters.checks++;
      assert.equal(m.watches.length, 8);
      relay.acceptWire(
        host,
        JSON.stringify({
          type: "sessions_view_changes",
          request_id: m.request_id,
          dirty: m.watches.flatMap((w: { cursor: string }, i: number) => (w.cursor === current() ? [] : [i])),
        }),
      );
    } else {
      counters.reads++;
      relay.acceptWire(
        host,
        JSON.stringify({
          type: "sessions_view_result",
          request_id: m.request_id,
          result: {
            kind: "snapshot",
            cursor: current(),
            previous: null,
            total: 0,
            offset: 0,
            rows: [],
            reset: m.request.cursor != null && m.request.cursor !== current(),
          },
        }),
      );
    }
  });
  phonePair[0].addEventListener("message", () => {
    counters.frames++;
  });
  await relay.upgrade(
    "person",
    "phone",
    "host",
    () => phonePair,
    () => new Response(),
  );
  for (let i = 0; i < 8; i++)
    phonePair[0].send(
      JSON.stringify({
        op: "subscribe",
        subscription: "view-" + i,
        request: { query: "sessions.list", host_id: "host", grant_id: "g-" + String(i).repeat(32) },
      }),
    );
  t.mock.timers.tick(250);
  await settle();
  assert.equal(counters.frames, 8);
  const before = { ...counters };
  t.mock.timers.tick(1000);
  await settle();
  assert.deepEqual(
    Object.fromEntries(Object.entries(counters).map(([k, n]) => [k, n - before[k as keyof typeof before]])),
    { devices: 2, entitlements: 1, checks: 1, reads: 0, frames: 0 },
  );
  // No update frame may queue behind an earlier slow frame. The next read needs fresh authority.
  amount = 4096;
  revision = 2;
  relay.wake(host);
  t.mock.timers.tick(250);
  await settle();
  assert.equal(counters.frames, 8);
  allowed = false;
  amount = 0;
  t.mock.timers.tick(1000);
  await settle();
  assert.equal(counters.frames, 8);
  assert.ok(phonePair[1].closed);
});
