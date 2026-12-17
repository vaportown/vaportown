// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  admits,
  deviceId,
  notificationAudience,
  notificationFeature,
  notificationIssuer,
  object,
  reply,
  type Operation,
} from "./paired-notification-wire";
import type { WebSocketLike } from "./user-pool-do";

export interface MailboxHost {
  readonly deviceId: string;
  readonly hostId: string;
  readonly ws: WebSocketLike;
  sessionViewFeatures?: readonly string[];
}
export interface VerifiedPair {
  account_id: string;
  host_id: string;
  host_device_id: string;
  device_id: string;
}
interface Connections {
  host(id: string): MailboxHost | undefined;
  refresh(hostId: string): Promise<boolean>;
  pair(account: string, host: MailboxHost, phone: string): Promise<VerifiedPair | null>;
}
interface Pending {
  readonly account: string;
  readonly phone: string;
  readonly host: MailboxHost;
  readonly operation: Operation;
  readonly grant: string;
  readonly receipt: string | undefined;
  claimed: boolean;
  finish(value: unknown): void;
}
const respond = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "cache-control": "no-store" } });
const unavailable = (status: number) => respond({ kind: "unavailable" }, status);
const scope = (p: VerifiedPair) => ({
  issuer: notificationIssuer,
  audience: notificationAudience,
  host_id: p.host_id,
  host_device_id: p.host_device_id,
  account_id: p.account_id,
  device_id: p.device_id,
});

/** A phone's request, the current WebSocket owner and its one-time admission are never persisted in the relay. */
export class PairedNotifications {
  private readonly pending = new Map<string, Pending>();
  constructor(private readonly connections: Connections) {}

  // A restored socket has identity but no capabilities until a fresh hello.
  // Never carry a request across a newer socket for the same host.
  private async ready(host: MailboxHost): Promise<boolean> {
    return await this.connections.refresh(host.hostId) && this.connections.host(host.hostId) === host;
  }

  async recipient(account: string, caller: string, hostId: string, phone: string): Promise<Response> {
    const host = this.connections.host(hostId);
    if (!deviceId(hostId) || !deviceId(phone) || !host || caller !== host.deviceId) return unavailable(403);
    if (!await this.ready(host)) return unavailable(503);
    if (!host.sessionViewFeatures?.includes(notificationFeature)) return unavailable(404);
    const pair = await this.connections.pair(account, host, phone);
    return pair && this.connections.host(hostId) === host ? respond(scope(pair)) : unavailable(403);
  }

  async request(
    account: string,
    caller: string,
    op: Operation,
    input: unknown,
    signal: AbortSignal,
  ): Promise<Response> {
    if (!admits(op, input)) return unavailable(400);
    const loc = input.locator;
    const host = this.connections.host(loc.host_id);
    if (caller !== loc.device_id) return unavailable(403);
    if (!host) return unavailable(404);
    if (!await this.ready(host)) return unavailable(503);
    if (!host.sessionViewFeatures?.includes(notificationFeature)) return unavailable(404);
    const pair = await this.connections.pair(account, host, caller);
    if (!pair || this.connections.host(host.hostId) !== host) return unavailable(403);
    if (this.pending.size >= 32 || signal.aborted) return unavailable(503);
    const request = crypto.randomUUID();
    const result = await new Promise<unknown>((resolve) => {
      const clear = () => finish(null);
      const timeout = setTimeout(clear, 8000);
      const finish = (value: unknown) => {
        if (!this.pending.delete(request)) return;
        clearTimeout(timeout);
        signal.removeEventListener("abort", clear);
        resolve(value);
      };
      this.pending.set(request, {
        account,
        phone: caller,
        host,
        operation: op,
        grant: loc.grant_id,
        receipt: input.submission?.request_id,
        claimed: false,
        finish,
      });
      signal.addEventListener("abort", clear, { once: true });
      try {
        host.ws.send(
          JSON.stringify({
            type: "paired_notification",
            exchange_id: request,
            operation: op,
            authority: scope(pair),
            ...input,
          }),
        );
      } catch {
        clear();
      }
    });
    if (!reply(op, result, input)) return unavailable(404);
    // Nothing from the result is returned across a replaced, revoked or now-unentitled pair.
    if (
      !(await this.connections.pair(account, host, caller)) ||
      this.connections.host(host.hostId) !== host ||
      signal.aborted
    )
      return unavailable(403);
    return respond(result);
  }

  /** The authenticated host obtains one admission for exactly this waiting phone request.
   * A held/expired frame, reconnection, two simultaneous claims or subsequent revocation cannot issue another. */
  async claim(account: string, caller: string, body: unknown): Promise<Response> {
    if (
      !object(body) ||
      Object.keys(body).length !== 3 ||
      typeof body.exchange_id !== "string" ||
      typeof body.grant_id !== "string" ||
      typeof body.request_id !== "string"
    )
      return unavailable(400);
    const id = body.exchange_id;
    const pending = this.pending.get(id);
    if (
      !pending ||
      pending.operation !== "answer" ||
      pending.account !== account ||
      pending.host.deviceId !== caller ||
      pending.grant !== body.grant_id ||
      pending.receipt !== body.request_id ||
      pending.claimed
    )
      return unavailable(403);
    const pair = await this.connections.pair(account, pending.host, pending.phone);
    if (
      !pair ||
      this.connections.host(pending.host.hostId) !== pending.host ||
      this.pending.get(id) !== pending ||
      pending.claimed
    )
      return unavailable(403);
    pending.claimed = true;
    return respond({
      authority: scope(pair),
      exchange_id: id,
      grant_id: pending.grant,
      request_id: pending.receipt,
    });
  }

  accept(host: MailboxHost, wire: unknown): boolean {
    if (typeof wire !== "string" || wire.length > 100 * 1024) return false;
    let data: unknown;
    try {
      data = JSON.parse(wire);
    } catch {
      return false;
    }
    if (!object(data) || data.type !== "paired_notification_result") return false;
    if (new TextEncoder().encode(wire).length > 100 * 1024) return true;
    if (
      Object.keys(data).length !== 3 ||
      typeof data.exchange_id !== "string" ||
      !Object.hasOwn(data, "result")
    )
      return true;
    const pending = this.pending.get(data.exchange_id);
    if (pending?.host !== host || this.connections.host(host.hostId) !== host) return true;
    if (pending.operation === "answer" && !pending.claimed) return true;
    pending.finish(data.result);
    return true;
  }

  disconnect(host: MailboxHost): void {
    for (const pending of this.pending.values()) if (pending.host === host) pending.finish(null);
  }
}
