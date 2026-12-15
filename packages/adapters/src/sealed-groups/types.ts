// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/** Identity established by the account session, never taken from group JSON. */
export interface GroupActor {
  readonly accountId: string;
  readonly deviceId: string;
  readonly generation: string;
}

/** Trusted pairing record. The signing key is lowercase hex. */
export interface GroupDevice extends Omit<GroupActor, "accountId"> {
  readonly author: string;
  readonly signKey: string;
}

export interface GroupPolicy {
  readonly accountId: string;
  /** Re-read the complete set of live, operator-approved account bindings. */
  activeDevices(): readonly GroupDevice[];
}

export interface Advertisement {
  readonly group_id: string;
  readonly head: string;
  readonly author: string;
  readonly capability: "sealed-sync-v1";
  readonly sig: string;
}

export interface GroupUpdate {
  /** Canonical UTF-8 vapor-group-v1 JSON including the signature. */
  readonly record: string;
  readonly advertisements?: readonly Advertisement[];
}

export interface GroupAuthor {
  readonly author: string;
  readonly signKey: Uint8Array<ArrayBuffer>;
  readonly fullReplica: boolean;
  readonly approves: boolean;
  readonly stampSuffix: string;
}

export interface GroupFreeze {
  readonly author: string;
  readonly ictr: number;
  readonly ihash: string;
}

export interface GroupGrant {
  readonly groupId: string;
  readonly head: string;
  readonly epoch: string;
  readonly version: number;
  readonly generation: string;
  readonly author: string;
  readonly signKey: Uint8Array<ArrayBuffer>;
  readonly legacyOff: boolean;
  readonly authors: readonly GroupAuthor[];
  readonly freezes: readonly GroupFreeze[];
}

export interface Verified extends Omit<GroupGrant, "author" | "generation" | "signKey" | "authors"> {
  readonly signer: string;
  readonly authors: readonly (Omit<GroupAuthor, "signKey"> & { readonly signKey: string })[];
}

type Failure = "denied" | "invalid" | "conflict" | "storage" | "unavailable";

export class SealedGroupError extends Error {
  constructor(readonly code: Failure) { super(code); }
}

export function insist(ok: unknown, code: Failure = "denied"): asserts ok {
  if (!ok) throw new SealedGroupError(code);
}

export function protectedCall<T>(code: Failure, op: () => T): T {
  try { return op(); }
  catch (err) {
    if (err instanceof SealedGroupError) throw err;
    throw new SealedGroupError(code);
  }
}
