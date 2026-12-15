// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { author, digest } from "../sealed-groups/policy";
import type { GroupGrant } from "../sealed-groups/types";
import { requireFile } from "../sealed-files/types";

const text = new TextEncoder();
export const ZERO = "0".repeat(64);
export const PAGE = 40;
export const LIMIT = 512 * 1024;

interface Field {
  namespace: string;
  table_name: string;
  pk: string;
  col_name: string;
  col_hlc: string;
  blob_refs: string[];
}

export interface Item {
  group_id: string;
  key_epoch: string;
  head: string;
  author: string;
  ictr: number;
  prev: string;
  field: Field;
  ciphertext: string;
  sig: string;
}

export interface Verified {
  readonly item: Item;
  readonly packet: string;
  readonly hash: string;
}

// A durable journal cannot promise timed retirement of prompts or derived text.
// Keep the native client's list in sync. Transient documents use another channel.
const fields = new Set([
  "mission.note", "mission.title", "mission.attachment", "session.alias", "session.facet",
  "forum_thread.title", "forum_thread.attachment", "forum_answer.revision",
  "forum_answer.selection", "forum_post.body", "forum_post.attachment", "file.manifest",
]);

export function exact(value: unknown, keys: string[]): asserts value is Record<string, unknown> {
  requireFile(value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key)));
}

function decode(value: unknown, min: number, max: number): Uint8Array<ArrayBuffer> {
  requireFile(typeof value === "string" && value.length <= Math.ceil(max * 4 / 3)
    && /^[A-Za-z0-9_-]+$/.test(value) && value.length % 4 !== 1);
  const enc = value.replaceAll("-", "+").replaceAll("_", "/");
  const bytes = atob(enc);
  requireFile(bytes.length >= min && bytes.length <= max && btoa(bytes).replace(/=+$/, "") === enc);
  return Uint8Array.from(bytes, (s) => s.charCodeAt(0));
}

// Copy into a fixed order before the first await. A valid duplicate can use
// any JSON property order, including after a client upgrade or a lost reply.
function itemOf(value: unknown): Item {
  exact(value, ["group_id", "key_epoch", "head", "author", "ictr", "prev", "field", "ciphertext", "sig"]);
  const {group_id, key_epoch, head, author: id, ictr, prev, field, ciphertext, sig} = value;
  requireFile(digest(group_id) && digest(key_epoch) && digest(head) && author(id)
    && typeof ictr === "number" && Number.isSafeInteger(ictr) && ictr > 0 && digest(prev)
    && (ictr === 1) === (prev === ZERO) && typeof ciphertext === "string" && typeof sig === "string");
  exact(field, ["namespace", "table_name", "pk", "col_name", "col_hlc", "blob_refs"]);
  const {namespace, table_name, pk, col_name, col_hlc, blob_refs} = field;
  requireFile(namespace === "personal" && typeof table_name === "string" && typeof col_name === "string"
    && fields.has(table_name + "." + col_name) && digest(pk)
    && typeof col_hlc === "string" && col_hlc.length === 34 && /^[0-9]{17}-[a-f0-9]{16}$/.test(col_hlc)
    && Array.isArray(blob_refs) && blob_refs.length <= 64 && (!blob_refs.length
      || col_name === "manifest" || col_name === "attachment"));
  const refs: string[] = [];
  for (const ref of blob_refs) {
    requireFile(digest(ref) && (!refs.length || ref > refs[refs.length - 1]!));
    refs.push(ref);
  }
  decode(ciphertext, 28, 4096 + 28);
  return {group_id, key_epoch, head, author: id, ictr, prev,
    field: {namespace, table_name, pk, col_name, col_hlc, blob_refs: refs}, ciphertext, sig};
}

export function signingBytes(item: Item): Uint8Array<ArrayBuffer> {
  const f = item.field;
  return text.encode(JSON.stringify(["vapor.item.v1", item.group_id, item.key_epoch, item.head,
    item.author, item.ictr, item.prev, f.namespace, f.table_name, f.pk, f.col_name, f.col_hlc,
    f.blob_refs, item.ciphertext]));
}

// spec[impl crypto.sync.column-sealed]
export async function verifyBatch(value: unknown, grant: GroupGrant): Promise<Verified[]> {
  exact(value, ["items"]);
  requireFile(Array.isArray(value.items) && value.items.length > 0 && value.items.length <= PAGE);
  const items = Array.from(value.items, itemOf);
  const self = grant.authors.find((m) => m.author === grant.author);
  requireFile(self, "denied");
  const key = await crypto.subtle.importKey("raw", grant.signKey, "Ed25519", false, ["verify"]);
  const out: Verified[] = [];
  for (const item of items) {
    requireFile(item.author === grant.author && item.head === grant.head
      && item.key_epoch === grant.epoch && item.group_id === grant.groupId
      && item.field.col_hlc.endsWith("-" + self.stampSuffix), "denied");
    const bytes = signingBytes(item);
    const sig = decode(item.sig, 64, 64);
    requireFile(await crypto.subtle.verify("Ed25519", key, sig, bytes), "denied");
    const both = new Uint8Array(bytes.length + item.sig.length);
    both.set(bytes);
    both.set(text.encode(item.sig), bytes.length);
    const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", both));
    const hash = Array.from(sum, (n) => n.toString(16).padStart(2, "0")).join("");
    const previous = out.at(-1);
    requireFile(!previous || (item.ictr === previous.item.ictr + 1 && item.prev === previous.hash), "conflict");
    out.push({item, hash, packet: JSON.stringify(item)});
  }
  return out;
}
