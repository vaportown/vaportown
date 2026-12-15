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
  private readonly next = new Map<string, number>();

  constructor(private readonly sources: PairedSources, private readonly now: () => number) {}

  async exchange(account: string, phone: string, request: BrowserViewRequest, signal?: AbortSignal): Promise<Response> {
    const host = this.sources.host(request.host_id);
    if (!host || !capable(host)) return unavailable(404);
    if (signal?.aborted) return unavailable(409);
    // Bound both active I/O and bursts, including the first authorization read.
    const start = this.now();
    // One request every 200 ms with a three-request burst per device. Keep
    // both budgets across socket replacements and discard expired entries.
    for (const [id, due] of this.next) if (due <= start) this.next.delete(id);
    const devices = [host.deviceId, phone];
    if (this.pending.size >= 4 || (host.ws.bufferedAmount ?? 0) > 64 * 1024 ||
        this.next.size + devices.filter(id => !this.next.has(id)).length > 64 ||
        devices.some(id => (this.next.get(id) ?? start) > start + 400) ||
        [...this.pending.values()].some(entry => entry.host.deviceId === host.deviceId || entry.phone === phone)) {
      return unavailable(429);
    }
    for (const id of devices) this.next.set(id, (this.next.get(id) ?? start) + 200);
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
      const allowed = await authorized();
      if (!live()) return unavailable(503);
      if (!allowed) return unavailable(403);
      const authority = {
        issuer: pairedSessionIssuer, audience: browserViewAudience, account_id: account,
        host_id: host.hostId, host_device_id: host.deviceId, device_id: phone,
      };
      sent = true;
      host.ws.send(JSON.stringify({ type: "browser_view_request", request_id: id, authority, envelope: request.envelope }));
      const envelope = await result.promise;
      if (!live()) return unavailable(503);
      if (!envelope) return unavailable(409);
      const current = await authorized();
      if (!live()) return unavailable(503);
      return current ? pairedResponse({ envelope }) : unavailable(403);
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
  }
}
