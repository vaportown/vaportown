// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { requireFile, type Commit, type Identity, type Readback, type Retirement, type Upload } from "./types";

export const FANOUT = 64;
export const PAGE_BYTES = 8_192;
export const OVERHEAD = 12 + 16;
export const MAX_BYTES = 1_048_576 + OVERHEAD;
export const MAX_FILE = 1_073_741_824;
export const BLOCKS = FANOUT * FANOUT;
export const OBJECTS = BLOCKS + FANOUT + 1;

export function hash(value: unknown): string {
  requireFile(typeof value === "string" && value.length === 64 && /^[a-f0-9]+$/.test(value));
  return value;
}

function opaque(value: unknown): string {
  requireFile(typeof value === "string" && value.length > 0 && value.length <= 128 &&
    !/[^a-zA-Z0-9_-]/.test(value));
  return value;
}

export function identity(value: Identity): Identity {
  return Object.freeze({
    accountId: opaque(value.accountId), deviceId: opaque(value.deviceId),
    generation: opaque(value.generation), groupId: hash(value.groupId), epoch: hash(value.epoch),
  });
}

export function count(value: number, max: number, min = 1): number {
  requireFile(Number.isSafeInteger(value) && value >= min && value <= max);
  return value;
}

export function hashes(values: readonly string[], sorted = false): string[] {
  requireFile(Array.isArray(values) && values.length <= FANOUT && (sorted || values.length > 0));
  const result = Array.from(values, hash);
  if (sorted) {
    requireFile(result.every((item, i) => i === 0 || result[i - 1]! < item));
  } else {
    requireFile(new Set(result).size === result.length);
  }
  return result;
}

function fields(value: object, keys: readonly string[]): void {
  requireFile(value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key)));
}

// spec[impl crypto.sync.opaque-keys-and-blobs]
export function uploads(values: readonly Upload[]): Upload[] {
  requireFile(Array.isArray(values));
  count(values.length, FANOUT);
  const result = Array.from(values, (value: Upload): Upload => {
    fields(value, ["bytes", "hash", "refs"]);
    const refs = hashes(value.refs, true);
    const address = hash(value.hash);
    requireFile(!refs.includes(address));
    return { hash: address, bytes: count(value.bytes, refs.length ? PAGE_BYTES : MAX_BYTES, OVERHEAD), refs };
  });
  requireFile(new Set(result.map((v) => v.hash)).size === result.length);
  return result;
}

export function commit(value: Commit): Commit {
  fields(value, ["transfer", "root"]);
  return { transfer: hash(value.transfer), root: hash(value.root) };
}

export function retirement(value: Retirement): Retirement {
  fields(value, ["transfer", "root", "witness"]);
  return Object.freeze({ transfer: hash(value.transfer), root: hash(value.root), witness: hash(value.witness) });
}

export function readback(value: Readback): Readback {
  fields(value, ["root", "generation"]);
  requireFile(typeof value.generation === "string" && value.generation.length === 36
    && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value.generation));
  return { root: hash(value.root), generation: value.generation };
}

export interface Node extends Upload { readonly ready: number }

// spec[impl files.sync.encrypted-blocks+2]
export function complete(nodes: readonly Node[], root: string): void {
  requireFile(nodes.length >= 3 && nodes.length <= OBJECTS, "incomplete");
  const objects = new Map(nodes.map((node) => [node.hash, node]));
  requireFile(objects.size === nodes.length, "incomplete");
  const seen = new Set<string>();
  function take(address: string, parent: boolean): Node {
    const node = objects.get(address);
    requireFile(node && node.ready === 1 && !seen.has(address)
      && node.refs.length <= FANOUT && (node.refs.length > 0) === parent, "incomplete");
    seen.add(address);
    return node;
  }
  let total = 0;
  for (const page of take(root, true).refs) {
    for (const block of take(page, true).refs) {
      total += take(block, false).bytes - OVERHEAD;
    }
  }
  requireFile(seen.size === nodes.length, "incomplete");
  requireFile(total <= MAX_FILE, "quota");
}

export async function digest(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const result = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(result, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
