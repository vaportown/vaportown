// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { d1Spaces } from "@vaportown/adapters";
import type { AuthStorePort, ClockPort } from "@vaportown/contracts";
import { parseSpaceCommand, SPACE_LIMITS, spaceId, type AppRelease, type SpaceError, type SpaceReceipt } from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";
import { spaceRefusal } from "@vaportown/domain";
import { sha256Text, verifyAppRelease } from "../lib/portable-app";
import type { WorkerEnv } from "../worker";
import { normalizeReviewEmail } from "./app-review";
import { DEVICE_TOKEN_IDLE_TTL_MS, PAST_DUE_GRACE_MS, type DeviceRecord } from "./billing-store";
import { clientRateKey, createFixedWindowLimiter } from "./request-guards";

const status = {
  invalid: 400, subscription: 402, frozen: 402, unavailable: 404, stale: 409, limit: 429, retry: 503,
} as const;
function response(data: object, code = 200) {
  return Response.json(data, {
    status: code,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}

function result(outcome: SpaceReceipt | SpaceError, origin?: string) {
  if (typeof outcome !== "string") return response(outcome);
  return response(outcome === "subscription" && origin
    ? { ok: false, error: outcome, upgradeUrl: `${origin}/pricing`, storefrontSafe: true }
    : { ok: false, error: outcome }, status[outcome]);
}

export const spacesUnavailable = () => result("unavailable");
const expired = () => response({ ok: false, error: "unavailable" }, 401);
const traffic = createFixedWindowLimiter(180, 60_000);

interface DeviceContext {
  getBearerDevice(): Promise<DeviceRecord | null>;
  authStore: AuthStorePort;
  clock: ClockPort;
}

// spec[impl shared-space.access]
// spec[impl shared-space.separate+2]
// spec[impl vapor-pro.hosted.required+2]
export async function handleNativeSpaces(
  request: Request, env: WorkerEnv, context: () => Promise<DeviceContext>,
): Promise<Response> {
  // Native fetch implementations can send Sec-Fetch-Mode by itself.
  if ((request.method !== "GET" && request.method !== "POST")
    || ["cookie", "origin", "sec-fetch-site", "sec-fetch-dest", "sec-fetch-user"]
      .some(key => request.headers.has(key))) return spacesUnavailable();
  if (!env.DB) return result("retry");
  try {
    const { getBearerDevice, clock, authStore } = await context();
    const allowed = async (key: string) => {
      if (env.SPACES_RATE_LIMITER) {
        try {
          return (await env.SPACES_RATE_LIMITER.limit({ key })).success;
        } catch {
          // Fall back to a bounded local counter. D1 also caps writes and invitations.
        }
      }
      return traffic.allow(key, clock.nowMs());
    };
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    if (!await allowed("spaces:ip:" + clientRateKey(ip))) return result("limit");
    const device = await getBearerDevice();
    if (!device) return expired();
    if (!await allowed("spaces:member:" + device.accountId)) return result("limit");
    const user = await authStore.getUserById(device.accountId);
    if (!user || normalizeReviewEmail(user.email) === normalizeReviewEmail(env.APP_REVIEW_EMAIL ?? "")) return expired();

    return await handleSpaces(request, env.DB, device, async () => {
      // Repeat after upload, signature verification, and a version conflict.
      const active = request.method === "GET" ? device : await getBearerDevice();
      return active?.id === device.id && active.accountId === user.id ? clock.nowMs() : null;
    }, hostId => allowed("spaces:host:" + hostId));
  } catch {
    return result("retry");
  }
}

async function readCommand(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
    || Number(request.headers.get("content-length")) > SPACE_LIMITS.requestBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(SPACE_LIMITS.requestBytes);
  let length = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (length + chunk.value.length > bytes.length) {
        await reader.cancel();
        return null;
      }
      bytes.set(chunk.value, length);
      length += chunk.value.length;
    }
    const raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, length));
    const command = parseSpaceCommand(JSON.parse(raw));
    // Compact JSON rejects repeated keys and rounded timestamps before the write.
    return command && JSON.stringify(command) === raw ? { command, digest: await sha256Text(raw) } : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

// spec[impl shared-space.access]
// The contact code is a mailbox address. A person must share it to receive an
// invitation. The API never looks up an address in the sign-in directory.
export async function handleSpaces(
  request: Request, db: D1DatabaseLike, device: Pick<DeviceRecord, "accountId" | "id" | "tokenHash">,
  authorizedTime: () => Promise<number | null>,
  allowHost?: (hostId: string) => Promise<boolean>,
): Promise<Response> {
  try {
    const { accountId } = device;
    const url = new URL(request.url);
    if (url.search || !accountId) return result("invalid");
    const code = "vps_" + (await sha256Text("vapor-space-recipient-v1\n" + accountId)).slice(0, 32);
    const storeAt = (nowMs: number) => d1Spaces(db, {
      id: accountId, code, graceAfterMs: nowMs - PAST_DUE_GRACE_MS,
      device: { id: device.id, tokenHash: device.tokenHash, seenAfterMs: nowMs - DEVICE_TOKEN_IDLE_TTL_MS },
    }, nowMs);
    const target = request.headers.get("x-vapor-space");
    const reader = request.headers.get("x-vapor-space-reader");
    if (request.method === "GET") {
      const nowMs = await authorizedTime();
      if (nowMs === null || !Number.isSafeInteger(nowMs) || nowMs <= 0) return expired();
      const store = storeAt(nowMs);
      if (target === null && reader === null) {
        const index = await store.index();
        return index ? response(index) : result("unavailable");
      }
      if (!spaceId(target) || code !== reader) return result("unavailable");
      let hostId: string | null = null;
      const detail = await store.detail(target, id => { hostId = id; });
      if (!detail) return result("unavailable");
      if (hostId && allowHost && !await allowHost(hostId)) return result("limit");
      if (detail.offers.length > 0) {
        // Never trust a package's name or permissions until its exact bytes verify.
        const verified = await Promise.all(detail.offers.map(async offer =>
          verifyAppRelease(offer.package).then(release => release.reusable).catch(() => false)));
        detail.offers = detail.offers.filter((_, i) => verified[i]);
        if (!await store.canReturn(detail)) return result("unavailable");
      }
      return response(detail);
    }
    if (request.method !== "POST" || target !== null || reader !== null) return result("invalid");
    const parsed = await readCommand(request);
    if (!parsed) return result("invalid");
    const { command, digest } = parsed;
    if (command.code !== code) return result("unavailable");
    let release: AppRelease | null = null;
    if (command.action === "offer") {
      release = await verifyAppRelease(command.package).catch(() => null);
      if (!release?.reusable) return result("invalid");
    }
    // A concurrent unrelated item edit can change the store version while
    // preserving the reviewed audience and contribution. Recheck every rule.
    for (let i = 0; i < 3; i++) {
      // Check authorization at the time of the write.
      const nowMs = await authorizedTime();
      if (nowMs === null || !Number.isSafeInteger(nowMs) || nowMs <= 0) return expired();
      const store = storeAt(nowMs);
      const prior = await store.receipt(command, digest);
      if (prior) return result(prior, url.origin);
      const authority = await store.authority(command, release);
      const refusal = spaceRefusal(command, authority, nowMs);
      if (refusal) return result(await store.receipt(command, digest) ?? refusal, url.origin);
      if (i === 0 && authority?.hostId && command.action !== "leave" && command.action !== "decline"
        && allowHost && !await allowHost(authority.hostId)) {
        return result("limit");
      }
      const outcome = await store.commit({ command, digest, release, authority });
      if (outcome) return result(outcome, url.origin);
    }
    return result("retry");
  } catch {
    // A failed acknowledgement can follow a successful commit. Retry the same request ID.
    return result("retry");
  }
}
