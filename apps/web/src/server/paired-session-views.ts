// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  pairedSessionAudience,
  pairedSessionIssuer,
  pairedFuelAudience,
  pairedFuelRead,
  fuelViewSeries,
  type PairedFuelAuthority,
  type FuelViewRead,
  pairedSessionRead,
  pairedSessionSubscriptions,
  sessionViewRead,
  sessionViewResult,
  type PairedViewAuthority,
  type SessionViewRead,
  type SessionViewResult,
} from "@vaportown/contracts";
import type { DeviceRecord } from "./billing-store";
import type { WebSocketLike, WebSocketPairLike } from "./user-pool-do";

type Pair = Omit<PairedViewAuthority, "audience">;

interface Host {
  readonly hostId: string;
  readonly deviceId: string;
  readonly ws: WebSocketLike;
  sessionViewFeatures?: readonly string[];
}
interface Sources {
  host(id: string): Host | undefined;
  device(account: string, id: string): Promise<DeviceRecord | null>;
  entitled(account: string): Promise<boolean>;
}
interface Pending {
  host: Host;
  deliver(message: Record<string, unknown> | null): void;
}
interface Watch {
  request: SessionViewRead;
  cursor: string | null;
}
interface Client {
  host: Host;
  device: string;
  wake(): void;
  close(): void;
}
const hostKinds = new Set(["mac", "linux", "host", "cli"]);
export function pairedResponse(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { "cache-control": "no-store" } });
}
function unavailable(status: number): Response {
  return pairedResponse({ kind: "unavailable" }, status);
}
const keys = (v: object, names: readonly string[]) => Object.keys(v).every((k) => names.includes(k));
const unknownResult: SessionViewResult = { kind: "unavailable" };

/** Transient requests to an exact signed-in host. No row or label is saved in the relay. */
export class PairedSessionViews {
  private readonly pending = new Map<string, Pending>();
  private readonly clients = new Set<Client>();
  constructor(private readonly sources: Sources) {}

  private async binding(
    account: string,
    hostId: string,
    hostDevice: string,
    phoneId: string,
  ): Promise<Pair | null> {
    const [host, phone, entitled] = await Promise.all([
      this.sources.device(account, hostDevice),
      this.sources.device(account, phoneId),
      this.sources.entitled(account),
    ]);
    if (
      !entitled ||
      !host ||
      !hostKinds.has(host.kind) ||
      host.hostId !== hostId ||
      !phone ||
      phone.kind !== "ios" ||
      phone.hostId !== null ||
      phone.id === host.id
    )
      return null;
    return {
      issuer: pairedSessionIssuer,
      host_id: hostId,
      host_device_id: host.id,
      account_id: account,
      device_id: phone.id,
    };
  }

  async recipient(
    account: string,
    caller: string,
    target: string,
    audience: typeof pairedSessionAudience | typeof pairedFuelAudience,
  ): Promise<Response> {
    const host = await this.sources.device(account, caller);
    if (!host?.hostId || !hostKinds.has(host.kind)) return unavailable(403);
    const authority = await this.binding(account, host.hostId, host.id, target);
    return authority ? pairedResponse({ ...authority, audience }) : unavailable(403);
  }

  private async authorize(account: string, device: string, host: Host): Promise<Pair | null> {
    const auth = await this.binding(account, host.hostId, host.deviceId, device);
    return this.sources.host(host.hostId) === host ? auth : null;
  }

  private async exchange(
    host: Host,
    type: string,
    authority: PairedViewAuthority | PairedFuelAuthority,
    fields: object,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown> | null> {
    if (this.pending.size >= 32 || signal?.aborted) return null;
    const id = crypto.randomUUID();
    return new Promise((resolve) => {
      const abort = () => deliver(null);
      const timer = setTimeout(abort, 8000);
      const deliver = (msg: Record<string, unknown> | null) => {
        if (!this.pending.delete(id)) return;
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        resolve(msg);
      };
      this.pending.set(id, { host, deliver });
      signal?.addEventListener("abort", abort, { once: true });
      try {
        host.ws.send(JSON.stringify({ type, request_id: id, authority, ...fields }));
      } catch {
        abort();
      }
    });
  }

  private async readReady(
    account: string,
    device: string,
    host: Host,
    auth: Pair,
    request: SessionViewRead,
    signal?: AbortSignal,
  ): Promise<SessionViewResult | null> {
    const m = await this.exchange(
      host,
      "sessions_view_read",
      { ...auth, audience: pairedSessionAudience },
      { request },
      signal,
    );
    if (
      !m ||
      m.type !== "sessions_view_result" ||
      !keys(m, ["type", "request_id", "result"]) ||
      !sessionViewResult(m.result, request)
    )
      return null;
    if (!(await this.authorize(account, device, host)) || signal?.aborted) return null;
    return m.result;
  }

  async read(
    account: string,
    device: string,
    request: SessionViewRead | FuelViewRead,
    signal?: AbortSignal,
  ): Promise<Response> {
    const phone = await this.sources.device(account, device);
    if (!phone || phone.kind !== "ios" || phone.hostId !== null) return unavailable(403);
    const host = this.sources.host(request.host_id);
    if (!host) return unavailable(503);
    const isFuel = request.query === "fuel.window";
    if (!host.sessionViewFeatures?.includes(isFuel ? pairedFuelRead : pairedSessionRead))
      return unavailable(404);
    const auth = await this.authorize(account, device, host);
    if (!auth) return unavailable(403);
    if (this.pending.size >= 32) return unavailable(429);
    if (isFuel) {
      const reply = await this.exchange(
        host,
        "fuel_view_read",
        { ...auth, audience: pairedFuelAudience },
        { request },
        signal,
      );
      if (
        !reply ||
        reply.type !== "fuel_view_result" ||
        !keys(reply, ["type", "request_id", "series"]) ||
        !fuelViewSeries(reply.series) ||
        !(await this.authorize(account, device, host)) ||
        signal?.aborted
      )
        return unavailable(403);
      return pairedResponse(reply.series);
    }
    const result = await this.readReady(account, device, host, auth, request, signal);
    return result ? pairedResponse(result) : unavailable(403);
  }

  async upgrade(
    account: string,
    device: string,
    hostId: string,
    pair: () => WebSocketPairLike,
    upgrade: (ws: WebSocketLike) => Response,
  ): Promise<Response> {
    const phone = await this.sources.device(account, device);
    if (!phone || phone.kind !== "ios" || phone.hostId !== null) return unavailable(403);
    const host = this.sources.host(hostId);
    if (!host) return unavailable(503);
    if (
      !host.sessionViewFeatures?.includes(pairedSessionSubscriptions) ||
      !host.sessionViewFeatures.includes(pairedSessionRead)
    )
      return unavailable(404);
    if (!(await this.authorize(account, device, host))) return unavailable(403);
    if (this.clients.size >= 32) return unavailable(429);
    const sockets = pair(),
      ws = sockets[1];
    ws.accept?.();
    this.attach(ws, account, device, host);
    return upgrade(sockets[0]);
  }

  /** Eight interests share a single body-free host cursor check per heartbeat.
   * Ordinary host wakes bring the check forward. A lost wake heals on the next tick. */
  private attach(ws: WebSocketLike, account: string, device: string, host: Host): void {
    const watches = new Map<string, Watch>();
    const lifetime = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined,
      running = false,
      urgent = false,
      window = Date.now(),
      commands = 0;
    let lastTick = 0,
      lastInterest = Date.now(),
      blockedSince: number | null = null;
    const client: Client = { host, device, wake: () => schedule(true), close: () => close() };
    const detach = () => {
      if (!this.clients.delete(client)) return;
      clearTimeout(timer);
      watches.clear();
      lifetime.abort();
    };
    const close = () => {
      detach();
      try {
        ws.close(1008, "Sessions view unavailable");
      } catch {}
    };
    const schedule = (wake: boolean) => {
      if (lifetime.signal.aborted) return;
      if (running) {
        urgent ||= wake;
        return;
      }
      clearTimeout(timer);
      const wait = wake ? Math.max(0, 200 - (Date.now() - lastTick)) : 1000;
      timer = setTimeout(() => {
        void tick().catch(close);
      }, wait);
    };
    const tick = async () => {
      if (running || lifetime.signal.aborted) return;
      running = true;
      urgent = false;
      lastTick = Date.now();
      try {
        if (!watches.size) {
          if (Date.now() - lastInterest >= 10000) close();
          return;
        }
        lastInterest = Date.now();
        const queued = ws.bufferedAmount;
        if (typeof queued !== "number" || !Number.isFinite(queued) || queued < 0) {
          close();
          return;
        }
        if (queued > 0) {
          blockedSince ??= Date.now();
          if (Date.now() - blockedSince >= 5000) close();
          return;
        }
        blockedSince = null;
        const auth = await this.authorize(account, device, host);
        if (!auth) {
          close();
          return;
        }
        const entries = [...watches.entries()],
          settled = entries.filter(([, w]) => w.cursor);
        const dirty = new Set(entries.filter(([, w]) => !w.cursor).map(([, w]) => w));
        if (settled.length) {
          const check = await this.exchange(
            host,
            "sessions_view_check",
            { ...auth, audience: pairedSessionAudience },
            { watches: settled.map(([, w]) => ({ request: w.request, cursor: w.cursor })) },
            lifetime.signal,
          );
          if (
            !check ||
            check.type !== "sessions_view_changes" ||
            !keys(check, ["type", "request_id", "dirty"]) ||
            !Array.isArray(check.dirty) ||
            check.dirty.length > settled.length ||
            new Set(check.dirty).size !== check.dirty.length ||
            !check.dirty.every((i) => Number.isInteger(i) && i >= 0 && i < settled.length)
          ) {
            close();
            return;
          }
          for (const i of check.dirty) dirty.add(settled[i]![1]);
        }
        for (const [name, w] of entries) {
          if (!dirty.has(w) || watches.get(name) !== w || lifetime.signal.aborted) continue;
          // A replaced/unsubscribed interest cannot publish a late response.
          const result = await this.readReady(account, device, host, auth, w.request, lifetime.signal);
          if (watches.get(name) !== w || lifetime.signal.aborted || ws.bufferedAmount !== 0) continue;
          if (!result) {
            close();
            return;
          }
          if (result.kind === "snapshot") {
            if (result.cursor === w.cursor) continue;
            ws.send(JSON.stringify({ subscription: name, result: { ...result, previous: w.cursor } }));
            w.cursor = result.cursor;
            if (!w.request.locate) w.request = { ...w.request, cursor: result.cursor, offset: result.offset };
          } else {
            ws.send(JSON.stringify({ subscription: name, result: unknownResult }));
            watches.delete(name);
          }
        }
      } finally {
        running = false;
        schedule(urgent);
      }
    };
    this.clients.add(client);
    ws.addEventListener("message", (event) => {
      if (lifetime.signal.aborted) return;
      if (Date.now() - window >= 1000) {
        window = Date.now();
        commands = 0;
      }
      if (++commands > 16 || typeof event.data !== "string" || event.data.length > 4096) {
        close();
        return;
      }
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        close();
        return;
      }
      if (!msg || typeof msg.subscription !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(msg.subscription)) {
        close();
        return;
      }
      if (
        msg.op === "subscribe" &&
        keys(msg, ["op", "subscription", "request"]) &&
        sessionViewRead(msg.request) &&
        msg.request.host_id === host.hostId &&
        !watches.has(msg.subscription) &&
        watches.size < 8
      ) {
        watches.set(msg.subscription, { request: msg.request, cursor: null });
        schedule(true);
      } else if (msg.op === "unsubscribe" && keys(msg, ["op", "subscription"])) {
        watches.delete(msg.subscription);
      } else {
        close();
      }
    });
    ws.addEventListener("close", detach);
    ws.addEventListener("error", close);
    schedule(false);
  }

  acceptWire(host: Host, data: unknown): boolean {
    if (typeof data !== "string" || data.length > 128 * 1024) return false;
    let m;
    try {
      m = JSON.parse(data);
    } catch {
      return false;
    }
    if (
      m?.type !== "sessions_view_result" &&
      m?.type !== "sessions_view_changes" &&
      m?.type !== "fuel_view_result"
    )
      return false;
    if (this.sources.host(host.hostId) === host) this.accept(host, m);
    return true;
  }
  private accept(host: Host, m: Record<string, unknown>): void {
    if (typeof m.request_id !== "string") return;
    const pending = this.pending.get(m.request_id);
    if (pending?.host === host) pending.deliver(m);
  }
  wake(host: Host): void {
    for (const client of this.clients) if (client.host === host) client.wake();
  }
  addDevices(ids: Set<string>): void {
    for (const client of this.clients) ids.add(client.device);
  }
  revalidate(devices: ReadonlySet<string>, active: boolean): void {
    for (const client of this.clients) if (!active || !devices.has(client.device)) client.close();
  }
  disconnected(host: Host): void {
    for (const entry of this.pending.values()) if (entry.host === host) entry.deliver(null);
    for (const client of this.clients) if (client.host === host) client.close();
  }
}
