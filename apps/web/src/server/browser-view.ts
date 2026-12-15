// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  browserViewAudience, browserViewFeature, browserViewReply, maxBrowserReply,
  pairedSessionIssuer, type BrowserViewRequest,
} from "@vaportown/contracts";
import { pairedDevices, pairedResponse, type PairedHost, type PairedSources } from "./paired-session-views";

const unavailable = (status: number) => pairedResponse({ kind: "unavailable" }, status);
const capable = (host: PairedHost) => host.sessionViewFeatures?.includes(browserViewFeature);
const deadlineMs = 5000;
interface Pending {
  host: PairedHost;
  phone: string;
  cancel(): void;
  accept(envelope: string | null): void;
}

// spec[impl view.remote.stills-sealed] The phone pulls one authenticated reply
// per request. No queue, broadcast, retry, cache, sync, or default host.
export class BrowserViews {
  private readonly pending = new Map<string, Pending>();
  private readonly next = new WeakMap<PairedHost, number>();

  constructor(private readonly sources: PairedSources, private readonly now: () => number) {}

  async exchange(account: string, phone: string, request: BrowserViewRequest, signal?: AbortSignal): Promise<Response> {
    const host = this.sources.host(request.host_id);
    if (!host || !capable(host)) return unavailable(404);
    if (signal?.aborted) return unavailable(409);
    // Bound both active I/O and bursts, including the first authorization read.
    const start = this.now();
    const due = Math.max(start, this.next.get(host) ?? start);
    if (this.pending.size >= 4 || (host.ws.bufferedAmount ?? 0) > 64 * 1024 || due > start + 400 ||
        [...this.pending.values()].some(entry => entry.host === host || entry.phone === phone)) {
      return unavailable(429);
    }
    this.next.set(host, due + 200);
    const id = crypto.randomUUID();
    const result = Promise.withResolvers<string | null>();
    const retired = Promise.withResolvers<false>();
    let cancelled = false;
    let sent = false;
    const cancel = () => {
      cancelled = true;
      result.resolve(null);
      retired.resolve(false);
    };
    const pending = { host, phone, cancel, accept: (envelope: string | null) => { if (sent) result.resolve(envelope); } };
    this.pending.set(id, pending);
    const timer = setTimeout(cancel, deadlineMs);
    signal?.addEventListener("abort", cancel, { once: true });
    const live = () => !cancelled && this.now() - start < deadlineMs &&
      this.sources.host(host.hostId) === host && capable(host);
    const authorized = () => Promise.race([
      pairedDevices(this.sources, account, host.hostId, host.deviceId, phone),
      retired.promise,
    ]);
    try {
      if (!await authorized()) return unavailable(403);
      if (!live()) return unavailable(503);
      const authority = {
        issuer: pairedSessionIssuer, audience: browserViewAudience, account_id: account,
        host_id: host.hostId, host_device_id: host.deviceId, device_id: phone,
      };
      sent = true;
      host.ws.send(JSON.stringify({ type: "browser_view_request", request_id: id, authority, envelope: request.envelope }));
      const envelope = await result.promise;
      if (!live()) return unavailable(503);
      if (!envelope) return unavailable(409);
      if (!await authorized()) return unavailable(403);
      return live() ? pairedResponse({ envelope }) : unavailable(503);
    } catch {
      return unavailable(503);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
      this.pending.delete(id);
    }
  }

  acceptWire(host: PairedHost, data: unknown): boolean {
    if (typeof data !== "string" || data.length > Math.ceil(maxBrowserReply / 3) * 4 + 512 ||
        !data.includes("browser_view_reply")) return false;
    let message;
    try { message = JSON.parse(data); } catch { return false; }
    if (message?.type !== "browser_view_reply") return false;
    const pending = this.pending.get(message.request_id);
    if (pending?.host === host) {
      if (this.sources.host(host.hostId) !== host) pending.cancel();
      else pending.accept(browserViewReply(message) ? message.envelope : null);
    }
    return true;
  }

  addDevices(ids: Set<string>): void {
    for (const ticket of this.pending.values()) ids.add(ticket.phone);
  }

  revalidate(devices: ReadonlySet<string>, active: boolean, checked?: ReadonlySet<string>): void {
    // A ticket can arrive after the caller took the device snapshot.
    const lost = (id: string) => (!checked || checked.has(id)) && !devices.has(id);
    for (const { host, phone, cancel } of this.pending.values()) {
      if (!active || lost(host.deviceId) || lost(phone)) cancel();
    }
  }

  disconnected(host: PairedHost): void {
    for (const ticket of this.pending.values()) if (ticket.host === host) ticket.cancel();
    this.next.delete(host);
  }
}
