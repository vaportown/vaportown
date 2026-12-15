// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/** Structural subset of SQLite-backed DurableObjectStorage. */
export interface SealedStorage {
  /** One object per open SQLite connection. Replace it on restore or reopen. */
  readonly sql: {
    exec(query: string, ...bindings: (string | number)[]): {
      toArray(): Record<string, unknown>[];
    };
  };
  transactionSync<T>(work: () => T): T;
}

/** Conditional writes, including checksum verification, are mandatory. */
export interface SealedBucket {
  head(key: string): Promise<{ readonly size: number } | null>;
  put(key: string, bytes: Uint8Array, options: { onlyIf: Headers; sha256: string }):
    Promise<{ readonly size: number } | null>;
  get(key: string): Promise<{
    readonly size: number;
    arrayBuffer(): Promise<ArrayBuffer>;
  } | null>;
  delete(key: string): Promise<void>;
}

export interface Identity {
  readonly accountId: string;
  readonly groupId: string;
  readonly epoch: string;
  readonly deviceId: string;
  /** Registration generation, independent from physical object generations. */
  readonly generation: string;
}

export interface Upload {
  readonly hash: string;
  readonly bytes: number;
  readonly refs: readonly string[];
}

export interface Commit {
  readonly transfer: string;
  readonly root: string;
}

export interface HistoricalFile extends Commit {
  readonly groupId: string;
  readonly epoch: string;
}

export interface Readback {
  readonly root: string;
  readonly generation: string;
}

export interface Retirement extends Commit {
  /** Digest of the approved, authenticated deletion record. */
  readonly witness: string;
}

export type Operation = "missing" | "reserve" | "put" | "get" | "generation" | "commit" | "pin"
  | "unpin" | "retire" | "sweep" | "r2-read" | "r2-write" | "r2-delete";

export interface Charge {
  readonly operation: Operation;
  readonly operations: number;
  readonly bytes: number;
}

export interface SealedScope extends Identity {
  readonly maxStoredBytes: number;
  readonly maxStagedBytes: number;
  nowMs(): number;
  /** In the same SQL transaction, re-read the live account, epoch, membership,
   * device generation, and required capabilities. Refuse unqualified peers. */
  authorize(actor: Identity): boolean;
  /** Debit the host's traffic budget synchronously before data-plane work. */
  charge(request: Charge): boolean;
  /** A verified member may read an exact retained version if its key was
   * explicitly granted. A grant never authorizes writing with an old key. */
  historyAllowed?(actor: Identity, target: HistoricalFile): boolean;
  /** Deny by default. Check the exact owner-approved tombstone and retention
   * policy. Collection additionally requires every active device's ACK. */
  retirementAllowed?(actor: Identity, receipt: Retirement, step: "retire" | "collect"): boolean;
}

export type Failure = "denied" | "invalid" | "quota" | "missing" | "conflict"
  | "incomplete" | "corrupt" | "storage" | "busy" | "expired";

export class SealedFileError extends Error {
  constructor(readonly code: Failure) {
    super(code);
  }
}

export function requireFile(condition: unknown, code: Failure = "invalid"): asserts condition {
  if (!condition) throw new SealedFileError(code);
}

export function storageFailure(error: unknown): never {
  if (error instanceof SealedFileError) throw error;
  throw new SealedFileError("storage");
}
