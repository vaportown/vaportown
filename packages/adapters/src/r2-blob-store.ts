// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { StoredBlobObject, StoredBlobProof, UserBlobStorePort } from "@vaportown/contracts";

export interface R2ObjectLike {
  readonly size: number;
  readonly checksums?: { readonly sha256?: ArrayBuffer | undefined } | undefined;
  readonly httpMetadata?: { readonly contentType?: string | undefined } | undefined;
}

export interface R2ObjectBodyLike extends R2ObjectLike {
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2BucketLike {
  head(key: string): Promise<R2ObjectLike | null>;
  get(key: string): Promise<R2ObjectBodyLike | null>;
  put(
    key: string,
    value: Uint8Array | ArrayBuffer,
    options?: { readonly httpMetadata?: { readonly contentType?: string }; readonly sha256?: string; readonly onlyIf?: Headers },
  ): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
  list?(options: { readonly prefix: string; readonly cursor?: string; readonly limit?: number }): Promise<{
    readonly objects: readonly { readonly key: string }[];
    readonly truncated: boolean;
    readonly cursor?: string;
  }>;
}

function accountPrefix(accountId: string): string {
  if (!accountId || accountId.includes("/")) throw new Error("Invalid account id for blob storage.");
  return `users/${accountId}/`;
}

function blobKey(accountId: string, sha256: string): string {
  return `users/${accountId}/blobs/${sha256}`;
}

function proof(object: R2ObjectLike): StoredBlobProof {
  const checksum = object.checksums?.sha256;
  return {
    size: object.size,
    contentType: object.httpMetadata?.contentType || "application/octet-stream",
    ...(checksum && { sha256: Array.from(new Uint8Array(checksum), b => b.toString(16).padStart(2, "0")).join("") }),
  };
}

export class R2UserBlobAdapter implements UserBlobStorePort {
  private readonly bucket: R2BucketLike;

  constructor(bucket: R2BucketLike) {
    this.bucket = bucket;
  }

  async head(
    accountId: string,
    sha256: string,
  ): Promise<StoredBlobProof | null> {
    const obj = await this.bucket.head(blobKey(accountId, sha256));
    return obj && proof(obj);
  }

  async get(accountId: string, sha256: string): Promise<StoredBlobObject | null> {
    const obj = await this.bucket.get(blobKey(accountId, sha256));
    if (!obj) return null;
    const buf = await obj.arrayBuffer();
    const bytes = new Uint8Array(buf);
    return {
      bytes,
      size: bytes.byteLength,
      contentType: obj.httpMetadata?.contentType || "application/octet-stream",
    };
  }

  async put(
    accountId: string,
    sha256: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<void | StoredBlobProof> {
    const stored = await this.bucket.put(blobKey(accountId, sha256), bytes, {
      onlyIf: new Headers({ "If-None-Match": "*" }),
      sha256: sha256.split("/")[0]!,
      httpMetadata: { contentType: contentType || "application/octet-stream" },
    });
    if (stored && typeof stored === "object" && "size" in stored && typeof stored.size === "number") {
      return proof(stored as R2ObjectLike);
    }
  }

  async delete(accountId: string, sha256: string): Promise<void> {
    await this.bucket.delete(blobKey(accountId, sha256));
  }

  async deleteAllForAccount(accountId: string): Promise<number> {
    if (!this.bucket.list) throw new Error("Blob bucket cannot list objects.");
    const prefix = accountPrefix(accountId);
    let deleted = 0;
    // Each pass deletes what it listed, so restarting after a failure only repeats work.
    for (let guard = 0; guard < 10_000; guard++) {
      const page = await this.bucket.list({ prefix, limit: 1000 });
      const keys = page.objects.map((o) => o.key).filter((key) => key.startsWith(prefix));
      if (keys.length === 0) return deleted;
      await this.bucket.delete(keys);
      deleted += keys.length;
    }
    throw new Error("Blob deletion did not converge.");
  }
}

export function createR2UserBlobAdapter(bucket: R2BucketLike): UserBlobStorePort {
  return new R2UserBlobAdapter(bucket);
}

export function createInMemoryUserBlobStore(): UserBlobStorePort {
  const store = new Map<string, StoredBlobObject>();
  return {
    async head(accountId, sha256) {
      const hit = store.get(blobKey(accountId, sha256));
      return hit ? { size: hit.size, contentType: hit.contentType } : null;
    },
    async get(accountId, sha256) {
      const hit = store.get(blobKey(accountId, sha256));
      return hit ? { ...hit, bytes: new Uint8Array(hit.bytes) } : null;
    },
    async put(accountId, sha256, bytes, contentType) {
      store.set(blobKey(accountId, sha256), {
        bytes: new Uint8Array(bytes),
        size: bytes.byteLength,
        contentType: contentType || "application/octet-stream",
      });
    },
    async delete(accountId, sha256) {
      store.delete(blobKey(accountId, sha256));
    },
    async deleteAllForAccount(accountId) {
      const prefix = accountPrefix(accountId);
      let deleted = 0;
      for (const key of [...store.keys()]) if (key.startsWith(prefix)) { store.delete(key); deleted++; }
      return deleted;
    },
  };
}
