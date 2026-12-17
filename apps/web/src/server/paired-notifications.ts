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
  requiredFeature,
  type Operation,
  type RequestData,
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
export interface Connections {
  host(id: string): MailboxHost | undefined;
  refresh(hostId: string): Promise<boolean>;
  pair(account: string, host: MailboxHost, phone: string): Promise<VerifiedPair | null>;
}
interface Envelope {
  locator: { host_id: string; device_id: string; grant_id: string };
  submission?: { request_id: string };
  request_id?: string;
}
interface Channel<T extends Envelope> {
  feature: string;
  audience: string;
  type: string;
  operations: readonly string[];
  claims: readonly string[];
  explicitClaim?: boolean;
  requiredFeature?(input: T, result?: unknown): string | undefined;
  admits(op: string, input: unknown): input is T;
  reply(op: string, value: unknown, input: T): boolean;
}
interface Pending {
  readonly account: string;
  readonly phone: string;
  readonly host: MailboxHost;
  readonly operation: string;
  readonly extraFeature: string | undefined;
  readonly grant: string;
  readonly receipt: string | undefined;
  claimed: boolean;
  finish(value: unknown): void;
}
const respond = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "cache-control": "no-store" } });
const unavailable = (status: number) => respond({ kind: "unavailable" }, status);
const scope = (p: VerifiedPair, audience: string) => ({
  issuer: notificationIssuer,
  audience,
  host_id: p.host_id,
  host_device_id: p.host_device_id,
  account_id: p.account_id,
  device_id: p.device_id,
});

/** A phone's request, the current WebSocket owner and its one-time admission are never persisted in the relay. */
export class PairedMailbox<T extends Envelope> {
  private readonly pending = new Map<string, Pending>();
  constructor(private readonly connections: Connections, private readonly channel: Channel<T>) {}

  handles(op: string) {
    return this.channel.operations.includes(op);
  }

  // A restored socket has identity but no capabilities until a fresh hello.
  // Never carry a request across a newer socket for the same host.
  private async ready(host: MailboxHost): Promise<boolean> {
    return await this.connections.refresh(host.hostId) && this.connections.host(host.hostId) === host;
  }

  async recipient(account: string, caller: string, hostId: string, phone: string, extraFeature?: string): Promise<Response> {
    const host = this.connections.host(hostId);
    if (!deviceId(hostId) || !deviceId(phone) || !host || caller !== host.deviceId) return unavailable(403);
    if (!await this.ready(host)) return unavailable(503);
    if (!host.sessionViewFeatures?.includes(this.channel.feature)) return unavailable(404);
    const pair = await this.connections.pair(account, host, phone);
    if (!host.sessionViewFeatures?.includes(this.channel.feature) ||
        (extraFeature && !host.sessionViewFeatures.includes(extraFeature))) return unavailable(404);
    return pair && this.connections.host(hostId) === host ? respond(scope(pair, this.channel.audience)) : unavailable(403);
  }

  async request(
    account: string,
    caller: string,
    op: string,
    input: unknown,
    signal: AbortSignal,
  ): Promise<Response> {
    if (!this.handles(op) || !this.channel.admits(op, input)) return unavailable(400);
    const loc = input.locator;
    const host = this.connections.host(loc.host_id);
    if (caller !== loc.device_id) return unavailable(403);
    if (!host) return unavailable(404);
    if (!await this.ready(host)) return unavailable(503);
    if (!host.sessionViewFeatures?.includes(this.channel.feature)) return unavailable(404);
    const pair = await this.connections.pair(account, host, caller);
    if (!pair || this.connections.host(host.hostId) !== host) return unavailable(403);
    const extraFeature = this.channel.requiredFeature?.(input);
    if (!host.sessionViewFeatures?.includes(this.channel.feature) ||
        (extraFeature && !host.sessionViewFeatures.includes(extraFeature))) return unavailable(404);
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
        extraFeature,
        grant: loc.grant_id,
        receipt: input.submission?.request_id ?? input.request_id,
        claimed: false,
        finish,
      });
      signal.addEventListener("abort", clear, { once: true });
      try {
        host.ws.send(
          JSON.stringify({
            type: this.channel.type,
            exchange_id: request,
            operation: op,
            authority: scope(pair, this.channel.audience),
            ...input,
          }),
        );
      } catch {
        clear();
      }
    });
    if (!this.channel.reply(op, result, input)) return unavailable(404);
    const responseFeature = this.channel.requiredFeature?.(input, result);
    // Nothing from the result is returned across a replaced, revoked or now-unentitled pair.
    if (
      !(await this.connections.pair(account, host, caller)) ||
      this.connections.host(host.hostId) !== host ||
      !host.sessionViewFeatures?.includes(this.channel.feature) ||
      (responseFeature && !host.sessionViewFeatures.includes(responseFeature)) ||
      signal.aborted
    )
      return unavailable(403);
    return respond(result);
  }

  /** The authenticated host obtains one admission for exactly this waiting phone request.
   * A held/expired frame, reconnection, two simultaneous claims or subsequent revocation cannot issue another. */
  async claim(account: string, caller: string, body: unknown): Promise<Response> {
    // Only the older notification protocol has a single implicit claim operation.
    const explicit = this.channel.explicitClaim === true;
    if (
      !object(body) ||
      Object.keys(body).length !== (explicit ? 4 : 3) ||
      typeof body.exchange_id !== "string" ||
      typeof body.grant_id !== "string" ||
      typeof body.request_id !== "string"
    )
      return unavailable(400);
    const id = body.exchange_id;
    const pending = this.pending.get(id);
    if (
      !pending ||
      !this.channel.claims.includes(pending.operation) ||
      (explicit && body.operation !== pending.operation) ||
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
      !pending.host.sessionViewFeatures?.includes(this.channel.feature) ||
      (pending.extraFeature && !pending.host.sessionViewFeatures.includes(pending.extraFeature)) ||
      this.pending.get(id) !== pending ||
      pending.claimed
    )
      return unavailable(403);
    pending.claimed = true;
    return respond({
      authority: scope(pair, this.channel.audience),
      ...(explicit ? { operation: pending.operation } : {}),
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
    if (!object(data) || data.type !== this.channel.type + "_result") return false;
    if (new TextEncoder().encode(wire).length > 100 * 1024) return true;
    if (
      Object.keys(data).length !== 3 ||
      typeof data.exchange_id !== "string" ||
      !Object.hasOwn(data, "result")
    )
      return true;
    const pending = this.pending.get(data.exchange_id);
    if (pending?.host !== host || this.connections.host(host.hostId) !== host) return true;
    if (this.channel.claims.includes(pending.operation) && !pending.claimed) return true;
    pending.finish(data.result);
    return true;
  }

  disconnect(host: MailboxHost): void {
    for (const pending of this.pending.values()) if (pending.host === host) pending.finish(null);
  }
}

export class PairedNotifications extends PairedMailbox<RequestData> {
  constructor(connections: Connections, decisions = () => false) {
    super(connections, {
      feature: notificationFeature, audience: notificationAudience, type: "paired_notification",
      operations: ["show", "answer", "receipt"], claims: ["answer"], requiredFeature,
      admits: (op: Operation, input: unknown): input is RequestData => admits(op, input, decisions()),
      reply: (op: Operation, value: unknown, input: RequestData) => reply(op, value, input, decisions()),
    });
  }
}
