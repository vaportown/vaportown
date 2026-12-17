// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { SealedFileStore } from "../../packages/adapters/src/sealed-files/store.ts";
import type {
  Charge, Identity, SealedBucket, SealedScope, SealedStorage, Upload,
} from "../../packages/adapters/src/sealed-files/types.ts";

export function digest(value: Uint8Array | string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function fixture(seed: string, refs: string[] = []) {
  const bytes = Uint8Array.from(createHash("sha256").update(seed).digest());
  const upload: Upload = { hash: digest(bytes), bytes: bytes.byteLength, refs: refs.toSorted() };
  return { upload, bytes };
}

export function tree(seed = "fixture") {
  const a = fixture(seed + "a"), b = fixture(seed + "b");
  const page = fixture(seed + "page", [a.upload.hash, b.upload.hash]);
  const root = fixture(seed + "root", [page.upload.hash]);
  const objects = [a, b, page, root];
  const transfer = digest(seed + "transfer");
  return { objects, uploads: objects.map((obj) => obj.upload),
    transfer, root: root.upload.hash, leaf: a.upload.hash };
}

export class Storage implements SealedStorage {
  constructor(readonly db = new DatabaseSync(":memory:")) {}
  readonly sql = {
    exec: (sql: string, ...params: (number | string)[]) => {
      assert.ok(params.length <= 100, "Durable Object binding limit");
      const rows = this.db.prepare(sql).all(...params);
      return { toArray: () => rows };
    },
  };
  transactionSync<T>(operation: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      assert.ok(!(result instanceof Promise));
      this.db.exec("COMMIT");
      return result;
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }
}

export class Bucket implements SealedBucket {
  readonly data = new Map<string, Uint8Array>();
  puts = 0;
  reads = 0;
  deletes = 0;
  beforePut?: () => Promise<void>;
  afterPut?: () => Promise<void>;
  afterGet?: () => Promise<void>;
  beforeDelete?: () => Promise<void>;
  afterDelete?: () => Promise<void>;
  async put(key: string, bytes: Uint8Array, options: {onlyIf: Headers, sha256: string}) {
    assert.equal(options.onlyIf.get("if-none-match"), "*");
    assert.equal(options.sha256, digest(bytes));
    assert.ok(key.startsWith("users/account/sealed/") && key.endsWith("/" + digest(bytes)));
    this.puts++;
    await this.beforePut?.();
    if (this.data.has(key)) return null;
    this.data.set(key, Uint8Array.from(bytes));
    await this.afterPut?.();
    return { size: bytes.byteLength };
  }
  async head(key: string) { const data = this.data.get(key); return data ? { size: data.length } : null; }
  async get(key: string) {
    this.reads++;
    const data = this.data.get(key);
    await this.afterGet?.();
    return data ? { size: data.byteLength, arrayBuffer: async () => Uint8Array.from(data).buffer } : null;
  }
  async delete(key: string) {
    this.deletes++;
    await this.beforeDelete?.();
    this.data.delete(key);
    await this.afterDelete?.();
  }
}

export function host(storage = new Storage()) {
  const bucket = new Bucket();
  const charges: Charge[] = [];
  const state = { live: true, now: 100, approved: false, ack: false, budget: true };
  const identity: Identity = { accountId: "account", deviceId: "origin",
    groupId: digest("group"), epoch: digest("epoch"), generation: "registration-1" };
  const scope: SealedScope = {
    ...identity,
    maxStoredBytes: 50_000_000,
    maxStagedBytes: 10_000_000,
    nowMs: () => state.now,
    authorize: (actor) => {
      assert.equal(storage.db.isTransaction, true, "authorization must be synchronous and transactional");
      return state.live && Object.keys(identity).every((key) =>
        identity[key as keyof Identity] === actor[key as keyof Identity]);
    },
    charge: (charge) => { charges.push(charge); return state.budget; },
    retirementAllowed: (_actor, _receipt, step) => state.approved && (step === "retire" || state.ack),
  };
  const create = (options: Partial<SealedScope> = {}) =>
    new SealedFileStore(storage, bucket, { ...scope, ...options });
  return { state, storage, bucket, charges, create, scope, store: create() };
}

export async function publish(store: SealedFileStore, graph = tree()) {
  store.reserve(graph.transfer, graph.uploads);
  for (const {upload, bytes} of graph.objects) await store.put(graph.transfer, upload.hash, bytes);
  return store.commit({ transfer: graph.transfer, root: graph.root });
}
