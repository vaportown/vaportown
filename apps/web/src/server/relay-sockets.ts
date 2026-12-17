// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { DeviceRecord } from "./billing-store";
import type { SyncBudgetSql } from "./sync-admission";
import type { DurableObjectStateLike, WebSocketLike } from "./user-pool-do";

// Only routing information may survive eviction. No host names, feature
// declarations, subscription claims, event payloads or snapshots.
export type RelayRoute =
  | { tag: "events"; accountId: string; deviceId: string }
  | { tag: "agent"; accountId: string; deviceId: string; hostId: string; generation: number; connectedAtSecs: number };

function identifier(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.trim() === value &&
    !/\p{Cc}/u.test(value) && new TextEncoder().encode(value).length <= 256;
}

export function relayRoute(value: unknown): RelayRoute | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { tag, accountId, deviceId, hostId, generation, connectedAtSecs } = value as Record<string, unknown>;
  if (!identifier(accountId) || !identifier(deviceId)) return null;
  const fields = Object.keys(value).length;
  if (tag === "events" && fields === 3) return { tag, accountId, deviceId };
  if (tag !== "agent" || fields !== 6 || !identifier(hostId) ||
      typeof generation !== "number" || !Number.isSafeInteger(generation) || generation < 1 ||
      typeof connectedAtSecs !== "number" || !Number.isSafeInteger(connectedAtSecs) || connectedAtSecs < 0) return null;
  return { tag, accountId, deviceId, hostId, generation, connectedAtSecs };
}

export function routeVerdict(
  route: RelayRoute, account: string, device: Pick<DeviceRecord, "accountId" | "id" | "kind" | "hostId"> | null,
  entitled: boolean, currentGeneration?: number,
): "deliver" | "deny" | "stale" {
  if (!entitled || !device || account !== route.accountId || account !== device.accountId ||
      device.id !== route.deviceId) return "deny";
  if (route.tag === "events") return "deliver";
  if (device.hostId !== route.hostId || !["mac", "host", "linux", "cli"].includes(device.kind)) return "deny";
  return currentGeneration === route.generation ? "deliver" : "stale";
}

type Refresh = { promise: Promise<boolean>; finish(ready: boolean): void };

export class RelaySockets {
  private readonly routes = new WeakMap<WebSocketLike, RelayRoute>();
  private readonly cold = new WeakSet<WebSocketLike>();
  private readonly waiting = new WeakMap<WebSocketLike, Refresh>();
  private readonly allowed = new WeakSet<WebSocketLike>();
  private readonly retired = new WeakSet<WebSocketLike>();
  private generation = 0;

  constructor(private readonly ctx: DurableObjectStateLike, private readonly timeoutMs = 3000) {}

  supports(ws: WebSocketLike) {
    return !!(this.ctx.acceptWebSocket && this.ctx.getWebSockets && ws.serializeAttachment && ws.deserializeAttachment);
  }

  nextGeneration() { return ++this.generation; }
  route(ws: WebSocketLike) { return this.routes.get(ws); }
  needsHello(ws: WebSocketLike) { return this.cold.has(ws); }
  authorize(ws: WebSocketLike) { this.allowed.add(ws); }
  maySend(ws: WebSocketLike) {
    return !this.retired.has(ws) && (!this.routes.has(ws) || this.allowed.has(ws));
  }

  // Recover identity only. Authorization always starts empty after a wake.
  restore(attach: (ws: WebSocketLike, route: RelayRoute) => boolean) {
    if (!this.ctx.getWebSockets) return;
    for (const tag of ["agent", "events"] as const) {
      for (const ws of this.ctx.getWebSockets(tag)) {
        const route = relayRoute(ws.deserializeAttachment?.());
        if (!route || route.tag !== tag || (ws.readyState !== undefined && ws.readyState !== 1)) {
          this.retire(ws);
          try { ws.close(1008, "Invalid relay route"); } catch { /* already closed */ }
          continue;
        }
        if (route.tag === "agent") {
          this.generation = Math.max(this.generation, route.generation);
          this.cold.add(ws);
        }
        this.routes.set(ws, route);
        if (!attach(ws, route)) {
          this.retire(ws);
          ws.close(1008, "Stale relay route");
        }
      }
    }
  }

  accept(ws: WebSocketLike, route: RelayRoute) {
    this.ctx.acceptWebSocket!(ws, [route.tag]);
    ws.serializeAttachment!(route);
    this.routes.set(ws, route);
    this.authorize(ws);
    if (route.tag === "agent") this.cold.add(ws);
  }

  retire(ws: WebSocketLike) {
    if (this.routes.has(ws)) {
      // Some runtimes include CLOSING peers in getWebSockets until the
      // close handshake completes. Do not resurrect a superseded route.
      try { ws.serializeAttachment?.(null); } catch { /* already closed */ }
    }
    this.allowed.delete(ws);
    this.retired.add(ws);
    this.waiting.get(ws)?.finish(false);
  }

  receivedHello(ws: WebSocketLike) {
    this.cold.delete(ws);
    this.waiting.get(ws)?.finish(true);
  }

  // Waiters belong to a physical socket, never a host name. Only the reader
  // awaits this promise. The inbound queue must remain free to deliver hello.
  refresh(ws: WebSocketLike): Promise<boolean> {
    if (!this.maySend(ws)) return Promise.resolve(false);
    if (!this.cold.has(ws)) return Promise.resolve(true);
    const pending = this.waiting.get(ws);
    if (pending) return pending.promise;
    let resolve!: (ok: boolean) => void;
    const promise = new Promise<boolean>(done => { resolve = done; });
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      this.waiting.delete(ws);
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), this.timeoutMs);
    this.waiting.set(ws, { promise, finish });
    try { ws.send(JSON.stringify({ type: "request_host_hello" })); }
    catch { finish(false); }
    return promise;
  }
}

// One small digest and expiry per alert type and target. A synchronous test
// and write after hashing prevents concurrent alerts from claiming one slot.
export class PushCooldowns {
  private readonly memory = new Map<string, number>();
  private initialized = false;
  constructor(private readonly sql?: SyncBudgetSql) {}

  async take(key: string, nowMs: number, duration: number) {
    if (!this.sql) {
      if ((this.memory.get(key) ?? -1) > nowMs) return false;
      this.memory.set(key, nowMs + duration);
      return true;
    }
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    const digest = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
    if (!this.initialized) {
      this.sql.exec("CREATE TABLE IF NOT EXISTS relay_push_cooldowns (digest TEXT PRIMARY KEY, until_ms INTEGER NOT NULL)");
      this.sql.exec("CREATE INDEX IF NOT EXISTS relay_push_expiry ON relay_push_cooldowns(until_ms)");
      this.initialized = true;
    }
    const last = this.sql.exec("SELECT until_ms FROM relay_push_cooldowns WHERE digest=?", digest).toArray()[0];
    if (last && Number(last.until_ms) > nowMs) return false;
    this.sql.exec(`DELETE FROM relay_push_cooldowns WHERE digest IN (
      SELECT digest FROM relay_push_cooldowns WHERE until_ms<=? LIMIT 16)`, nowMs);
    this.sql.exec(`INSERT INTO relay_push_cooldowns VALUES(?,?)
      ON CONFLICT(digest) DO UPDATE SET until_ms=excluded.until_ms`, digest, nowMs + duration);
    return true;
  }
}

// Bound live reauthorization independently of sync. A quiet socket pays for
// one small reservation on wake. Hot sockets share their device's permits,
// including across reconnects. SQL holds the debt, never an authorization.
export class FrameAdmission {
  private static readonly msPerRead = 50;
  private static readonly burst = 4800;
  private readonly leases = new Map<string, { remaining: number; until: number }>();
  private initialized = false;
  constructor(private readonly sql?: SyncBudgetSql) {}

  take(device: string, reads: number, nowMs: number): boolean {
    if (!device || !Number.isSafeInteger(reads) || reads <= 0 || reads > FrameAdmission.burst) return false;
    const lease = this.leases.get(device);
    const local = lease && lease.until > nowMs ? lease.remaining : 0;
    if (lease && local >= reads) {
      lease.remaining -= reads;
      return true;
    }
    let debt = lease?.until ?? 0;
    if (this.sql) {
      if (!this.initialized) {
        this.sql.exec("CREATE TABLE IF NOT EXISTS relay_frame_budget (device_id TEXT PRIMARY KEY, until_ms INTEGER NOT NULL)");
        this.sql.exec("CREATE INDEX IF NOT EXISTS relay_frame_expiry ON relay_frame_budget(until_ms)");
        this.initialized = true;
      }
      const row = this.sql.exec("SELECT until_ms FROM relay_frame_budget WHERE device_id=?", device).toArray()[0];
      debt = Number(row?.until_ms ?? 0);
      if (!Number.isSafeInteger(debt)) return false;
      if (!row) this.sql.exec(`DELETE FROM relay_frame_budget WHERE device_id IN (
        SELECT device_id FROM relay_frame_budget WHERE until_ms<=? LIMIT 8)`, nowMs);
    }
    const start = Math.max(nowMs, debt);
    const available = FrameAdmission.burst - Math.ceil((start - nowMs) / FrameAdmission.msPerRead);
    if (available + local < reads) return false;
    const reservation = Math.min(available, Math.max(64, reads - local));
    const until = start + reservation * FrameAdmission.msPerRead;
    this.sql?.exec(`INSERT INTO relay_frame_budget VALUES(?,?)
      ON CONFLICT(device_id) DO UPDATE SET until_ms=excluded.until_ms`, device, until);
    this.leases.set(device, { until, remaining: local + reservation - reads });
    return true;
  }
}
