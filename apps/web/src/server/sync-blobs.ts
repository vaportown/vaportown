// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { TenantRateLimit, type createUserD1Store, type StoredBlobMetaRow, type UserSyncQuotaRow } from "@vaportown/adapters";
import { SYNC_D1_MAX_BYTES, type StoredBlobObject, type StoredBlobProof, type UserBlobStorePort } from "@vaportown/contracts";
import { evaluateBlobPutQuota } from "@vaportown/domain";

export async function blobHash(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

export function validJsonBlob(bytes: Uint8Array): boolean {
  try {
    JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    return true;
  } catch {
    return false;
  }
}

type Target = Pick<StoredBlobMetaRow, "generation" | "bytes" | "mime" | "sha256">;

export async function readVerifiedBlob(store: UserBlobStorePort, account: string, target: Target) {
  const blob = await store.get(account, `${target.sha256}/${target.generation}`);
  return blob && await matchesBlob(blob, target) ? blob : null;
}

async function matchesBlob(blob: StoredBlobObject, target: Target) {
  return blob.contentType === target.mime && blob.size === target.bytes &&
    blob.bytes.byteLength === target.bytes && await blobHash(blob.bytes) === target.sha256 &&
    (target.mime !== "application/json" || validJsonBlob(blob.bytes));
}

// A verified R2 PUT/HEAD supplies the checksum computed by storage. Older
// objects and stores without checksum metadata need a byte-for-byte read.
export async function verifyBlob(
  store: UserBlobStorePort, account: string, target: Target, proof: StoredBlobProof | void,
  permitRead: () => boolean,
): Promise<"ready" | "corrupt" | "unavailable" | "limited"> {
  if (proof) {
    if (proof.size !== target.bytes || proof.contentType !== target.mime) return "corrupt";
    if (proof.sha256 !== undefined) return proof.sha256 === target.sha256 ? "ready" : "corrupt";
  }
  if (!permitRead()) return "limited";
  const hit = await store.get(account, `${target.sha256}/${target.generation}`).catch(() => null);
  if (!hit) return "unavailable";
  return await matchesBlob(hit, target) ? "ready" : "corrupt";
}

// A valid PUT can repair one confirmed, same-size corruption. An uncertain
// request may resume only the durable reservation for this exact generation.
export async function repairBlob(opts: {
  source: StoredBlobMetaRow;
  store: ReturnType<typeof createUserD1Store>;
  blobs: UserBlobStorePort;
  ledger: UserSyncQuotaRow;
  bytes: Uint8Array;
  nowMs: number;
  take(resource: "readRows" | "writeRows" | "blobRequests" | "blobChecks", units: number): boolean;
}) {
  const { source, store, blobs, ledger, bytes, nowMs, take } = opts;
  const { sha256, generation, mime } = source;
  const account = ledger.accountId;
  const unavailable = { status: 503, body: { ok: false, error: { code: "BLOB_UNAVAILABLE", message: "Retry the upload." } } };
  const required = { status: 409, body: { ok: false, error: { code: "BLOB_REPAIR_REQUIRED",
    message: "Keep your local copy and contact support to repair the stored object." } } };
  const limited = { status: 429, body: { ok: false, rejectedQuota: true, error: { code: "QUOTA_EXCEEDED" } } };
  const pending = source.repairFrom === generation ? source.repairTo : null;
  if (pending) {
    if (source.managed || source.ready !== false || ledger.r2Bytes < 2 * source.bytes ||
        !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(pending)) return required;
  } else {
    if (!source.managed || source.repairFrom !== null) return required;
    // A failed GET, an inconsistent read or an unexpected size gives no
    // authority to allocate or overwrite an object.
    let badDigest: string | undefined;
    for (let i = 0; i < 2; i++) {
      if (!take("blobChecks", 1)) return limited;
      const hit = await blobs.get(account, `${sha256}/${generation}`).catch(() => null);
      if (!hit) return unavailable;
      if (hit.size !== source.bytes || hit.bytes.byteLength !== source.bytes || hit.contentType !== mime) return required;
      const hash = await blobHash(hit.bytes);
      if (hash === sha256 || (badDigest !== undefined && badDigest !== hash)) return unavailable;
      badDigest = hash;
    }
  }
  const quota = evaluateBlobPutQuota({ counters: ledger, blobBytes: source.bytes, deduplicated: !!pending, nowMs });
  // Cover HEAD, PUT and verification before committing a new debit. A resumed
  // request uses the initial object allowance for HEAD and may need no PUT.
  if (!quota.allowed || !take("readRows", 48) || !take("writeRows", 20) || !take("blobChecks", pending ? 1 : 2) ||
      (!pending && (await store.physicalSize() + 16_384 > SYNC_D1_MAX_BYTES || !take("blobRequests", 1)))) return limited;
  const replacement = pending ?? crypto.randomUUID();
  if (!pending) {
    try {
      await store.reserveBlobRepair(ledger, { ...ledger, ...quota.nextCounters, updatedAtMs: nowMs }, source, replacement);
    } catch (error) {
      if (error instanceof TenantRateLimit) throw error;
      if (!await store.hasBlobRepair(ledger, source, replacement)) return unavailable;
    }
  } else if (!await store.hasBlobRepair(ledger, source, replacement)) {
    return required;
  }
  const key = `${sha256}/${replacement}`;
  if (!await blobs.head(account, key)) {
    if (pending && !take("blobRequests", 1)) return limited;
    try {
      await blobs.put(account, key, bytes, mime);
    } catch {
      // A lost reply may follow a successful conditional PUT. Read it back.
    }
  }
  const copy = await blobs.get(account, key).catch(() => null);
  if (!copy) return unavailable;
  if (!await matchesBlob(copy, source)) return required;
  try {
    await store.swapBlobRepair(ledger, source, replacement, nowMs);
  } catch (error) {
    if (error instanceof TenantRateLimit) throw error;
    // Only the durable generation below can establish that the swap committed.
  }
  const active = await store.getBlobMeta(sha256);
  if (active?.generation !== replacement || !active.ready || !active.managed || active.refs === null || active.repairFrom !== generation ||
      active.repairTo !== replacement || active.bytes !== source.bytes || active.mime !== mime) return unavailable;
  return { status: 200, body: { ok: true, sha256, bytes: source.bytes, deduplicated: false, quota: quota.quota } };
}
