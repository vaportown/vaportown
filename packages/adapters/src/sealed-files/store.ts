// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Catalog, type Stored } from "./catalog";
import { withFieldPins, type FieldPins } from "./field-pins";
export type { FieldPins } from "./field-pins";
import * as retention from "./retention";
import * as transfer from "./transfer";
import {
  requireFile, storageFailure, type Commit, type HistoricalFile, type Readback, type Retirement, type SealedBucket,
  type SealedScope, type SealedStorage, type Upload,
} from "./types";
import * as wire from "./wire";

/** An account-local catalog. All remote bytes are opaque. No transport, trust
 * anchor, owner approval, or enrollment policy is supplied by this adapter. */
export class SealedFileStore {
  private readonly db: Catalog;
  constructor(private readonly storage: SealedStorage, private readonly bucket: SealedBucket, scope: SealedScope) {
    this.db = new Catalog(storage, scope);
  }

  /** A journal must write to the same SQL transaction as its file pins. */
  assertCatalog(storage: SealedStorage, grant?: { groupId: string; epoch: string; generation: string }): void {
    requireFile(this.storage === storage, "storage");
    const {groupId, epoch, generation} = this.db.actor;
    if (grant) requireFile(grant.groupId === groupId && grant.epoch === epoch
      && grant.generation === generation, "denied");
  }

  missing(id: string, hashes: readonly string[], received = 0): string[] {
    const list = wire.hashes(hashes);
    this.db.charge("missing", list.length, received);
    return transfer.missing(this.db, wire.hash(id), list);
  }

  reserve(id: string, objects: readonly Upload[], received?: number): transfer.Reservation {
    const batch = wire.uploads(objects);
    this.db.charge("reserve", batch.length, received ?? JSON.stringify(batch).length);
    return transfer.reserve(this.db, wire.hash(id), batch);
  }

  /** Read at most the reserved length. Recheck authority after each awaited
   * boundary, including reads made to reconcile an uncertain conditional put. */
  private async read(key: string, hash: string, size: number): Promise<Uint8Array<ArrayBuffer>> {
    this.db.charge("r2-read", 1);
    const object = await this.bucket.get(key);
    this.db.transaction(() => requireFile(object?.size === size, "corrupt"));
    requireFile(object, "corrupt");
    const bytes = new Uint8Array(await object.arrayBuffer());
    this.db.transaction(() => requireFile(bytes.byteLength === size, "corrupt"));
    const digest = await wire.digest(bytes);
    this.db.transaction(() => requireFile(digest === hash, "corrupt"));
    return bytes;
  }

  // spec[impl files.sync.encrypted-blocks+2]
  async put(id: string, address: string, input: Uint8Array): Promise<void> {
    const hash = wire.hash(address);
    wire.hash(id);
    requireFile(input instanceof Uint8Array);
    const size = wire.count(input.byteLength, wire.MAX_BYTES, wire.OVERHEAD);
    this.db.charge("put", 1, size);
    // Freeze the bytes before the first await. A caller may reuse its buffer.
    const bytes = Uint8Array.from(input);
    requireFile(await wire.digest(bytes) === hash, "corrupt");
    const attempt = transfer.begin(this.db, id, hash, size);
    if (!attempt) return;
    const key = this.db.physical(attempt.id, hash);
    let uncertain = false;
    try {
      this.db.charge("r2-write");
      uncertain = true;
      const result = await this.bucket.put(key, bytes, {
        onlyIf: new Headers({ "If-None-Match": "*" }), sha256: hash,
      });
      uncertain = false;
      if (result === null) await this.read(key, hash, size);
      else requireFile(result.size === size, "corrupt");
    } catch (error) {
      transfer.finish(this.db, attempt, false, uncertain);
      return storageFailure(error);
    }
    transfer.finish(this.db, attempt, true);
  }

  commit(receipt: Commit, received = 0): Commit {
    this.db.charge("commit", 1, received);
    return transfer.commit(this.db, wire.commit(receipt));
  }

  private graph(root: string) {
    const { groupId, epoch } = this.db.actor;
    const item = this.db.one<HistoricalFile & { id: string }>(
      `SELECT t.id,t.transfer,t.groupId,t.epoch,t.root FROM sf_transfer t
        WHERE t.root=? AND t.groupId=? AND t.state='committed'
        AND (t.epoch=? OR EXISTS(SELECT 1 FROM sf_field_pin WHERE id=t.id))`, root, groupId, epoch);
    requireFile(item, "missing");
    if (item.epoch !== epoch) {
      const target = Object.freeze({ groupId, epoch: item.epoch, transfer: item.transfer, root });
      requireFile(this.db.scope.historyAllowed?.(this.db.actor, target) === true, "denied");
    }
    return item;
  }

  generation(receipt: Commit, received = 0): string {
    const { transfer, root } = wire.commit(receipt);
    this.db.charge("generation", 1, received);
    return this.db.transaction(() => {
      const row = this.graph(root);
      requireFile(row.transfer === transfer, "missing");
      this.db.requireCommitted(row.id);
      return row.id;
    });
  }

  async get(address: string, maxBytes: number, historicalRoot?: string, readback?: Readback, received = 0):
    Promise<{ bytes: Uint8Array; refs: string[] }> {
    const hash = wire.hash(address);
    wire.count(maxBytes, wire.MAX_BYTES);
    if (historicalRoot !== undefined) wire.hash(historicalRoot);
    const proof = readback === undefined ? undefined : wire.readback(readback);
    requireFile(proof === undefined || historicalRoot === undefined || proof.root === historicalRoot);
    const root = historicalRoot ?? proof?.root;
    this.db.charge("get", 1, maxBytes + wire.count(received, Number.MAX_SAFE_INTEGER, 0));
    const { groupId, epoch } = this.db.actor;
    const resolve = () => this.db.transaction(() => {
      if (root !== undefined) {
        const graph = this.graph(root);
        requireFile((graph.epoch !== epoch) === (historicalRoot !== undefined), "missing");
        if (proof) requireFile(proof.generation === graph.id, "conflict");
        const item = this.db.one<Stored>(
          "SELECT * FROM sf_object WHERE id=? AND hash=? AND ready=1", graph.id, hash);
        requireFile(item, "missing");
        requireFile(item.bytes <= maxBytes, "quota");
        return item;
      }
      const item = this.db.one<Stored>(`SELECT o.* FROM sf_object o JOIN sf_transfer t ON o.id=t.id
        WHERE o.hash=? AND o.ready=1 AND t.groupId=? AND t.epoch=? AND t.state='committed' LIMIT 1`,
        hash, groupId, epoch);
      requireFile(item, "missing");
      requireFile(item.bytes <= maxBytes, "quota");
      return item;
    });
    const row = resolve();
    try {
      const refs = wire.hashes(JSON.parse(row.refs) as string[], true);
      requireFile(row.links === refs.length, "storage");
      const bytes = await this.read(this.db.physical(row.id, hash), hash, row.bytes);
      const current = resolve();
      requireFile(current.id === row.id, "missing");
      requireFile(current.refs === row.refs && current.links === row.links && current.bytes === row.bytes, "storage");
      return { bytes, refs };
    } catch (error) {
      return storageFailure(error);
    }
  }

  pin(root: string, holder: string, received = 0): string {
    this.db.charge("pin", 1, received);
    return retention.pin(this.db, wire.hash(root), wire.hash(holder));
  }

  /** Owns the outer transaction. Perform the authenticated row and log
   * writes on this same SQL storage inside the synchronous callback. */
  withFieldPins<T>(write: (pins: FieldPins) => T): T {
    return withFieldPins(this.db, write);
  }

  unpin(root: string, holder: string, token: string, received = 0): boolean {
    this.db.charge("unpin", 1, received);
    requireFile(typeof token === "string" && token.length === 32 && /^[a-f0-9]+$/.test(token));
    return retention.unpin(this.db, wire.hash(root), wire.hash(holder), token);
  }

  retire(receipt: Retirement, received = 0): void {
    this.db.charge("retire", 1, received);
    retention.retire(this.db, wire.retirement(receipt));
  }

  /** Return the number removed. Failed or ambiguous deletes leave a durable
   * retry obligation. Each call performs at most limit delete attempts. */
  async sweep(limit: number): Promise<number> {
    wire.count(limit, wire.FANOUT);
    this.db.charge("sweep", limit);
    let removed = 0;
    try {
      const jobs = retention.claim(this.db, limit);
      for (const job of jobs) {
        this.db.charge("r2-delete");
        await this.bucket.delete(this.db.physical(job.id, job.hash));
        removed += retention.removed(this.db, job);
      }
      for (const job of retention.late(this.db, limit - jobs.length)) {
        this.db.charge("r2-read");
        const key = this.db.physical(job.id, job.hash);
        const present = await this.bucket.head(key);
        if (present) {
          this.db.charge("r2-delete");
          await this.bucket.delete(key);
          removed++;
        }
        retention.retried(this.db, job);
      }
      return removed;
    } catch (error) {
      return storageFailure(error);
    }
  }
}
