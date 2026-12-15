// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  insist, type GroupActor, type GroupDevice, type GroupGrant, type GroupPolicy,
  type GroupUpdate, type Verified,
} from "./types";

export const LIMIT = 96 * 1024;

export function opaque(value: string): string {
  insist(typeof value === "string" && value.length > 0 && value.length <= 128 &&
    !/[^A-Za-z0-9_-]/.test(value));
  return value;
}

export function author(value: unknown): value is string {
  return typeof value === "string" && value.length === 30 &&
    /^dev_[0-9abcdefghjkmnpqrstvwxyz]{25}[048cgmrw]$/.test(value);
}

export function digest(value: unknown): value is string {
  return typeof value === "string" && value.length === 64 && /^[a-f0-9]+$/.test(value);
}

function bytes(value: string): Uint8Array<ArrayBuffer> {
  insist(digest(value), "invalid");
  const result = new Uint8Array(32);
  for (let i = 0; i < 32; ++i) result[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return result;
}

function exact(obj: object, keys: readonly string[]): void {
  insist(obj !== null && typeof obj === "object" && !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length && keys.every((key) => Object.hasOwn(obj, key)), "invalid");
}

export function packet(update: GroupUpdate): string {
  exact(update, Object.hasOwn(update, "advertisements") ? ["record", "advertisements"] : ["record"]);
  const {record} = update;
  insist(typeof record === "string" && record.length > 0 && record.length <= LIMIT &&
    !/[^\x21-\x7e]/.test(record), "invalid");
  const ads = Object.hasOwn(update, "advertisements") ? update.advertisements : [];
  insist(Array.isArray(ads) && ads.length <= 8, "invalid");
  const advertisements = Array.from(ads, (ad) => {
    exact(ad, ["group_id", "head", "author", "capability", "sig"]);
    insist(digest(ad.group_id) && digest(ad.head) && author(ad.author) && ad.capability === "sealed-sync-v1"
      && typeof ad.sig === "string" && ad.sig.length === 86 && /^[a-zA-Z0-9_-]+$/.test(ad.sig), "invalid");
    return {group_id: ad.group_id, head: ad.head, author: ad.author, capability: ad.capability, sig: ad.sig};
  }).sort((a, b) => a.author < b.author ? -1 : a.author === b.author ? 0 : 1);
  insist(new Set(advertisements.map((ad) => ad.author)).size === ads.length, "invalid");
  const text = JSON.stringify({record, advertisements});
  insist(text.length <= LIMIT, "invalid");
  return text;
}

export function registry(account: string, policy: GroupPolicy, actor: GroupActor) {
  insist(opaque(actor.accountId) === account && policy.accountId === account);
  const id = opaque(actor.deviceId), generation = opaque(actor.generation);
  const live = policy.activeDevices();
  insist(Array.isArray(live) && live.length >= 1 && live.length <= 16);
  const roster = new Map<string, GroupDevice>();
  const keys = new Set<string>(), ids = new Set<string>();
  for (const value of live) {
    const entry: GroupDevice = {
      deviceId: opaque(value.deviceId), generation: opaque(value.generation),
      author: value.author, signKey: value.signKey,
    };
    insist(author(entry.author) && digest(entry.signKey) && !keys.has(entry.signKey)
      && !ids.has(entry.deviceId) && !roster.has(entry.author));
    roster.set(entry.author, entry);
    keys.add(entry.signKey);
    ids.add(entry.deviceId);
  }
  const caller = Array.from(roster.values()).find((v) => v.deviceId === id);
  insist(caller && caller.generation === generation);
  return {caller, roster};
}

export function same(a: GroupDevice | undefined, b: GroupDevice): boolean {
  return a?.author === b.author && a.signKey === b.signKey &&
    a.deviceId === b.deviceId && a.generation === b.generation;
}

/** A registration cannot change its owner or be recycled after a removal.
 * Every returned key has both a current grant and a verified group record. */
export function grant(view: Verified, bindings: readonly GroupDevice[],
  {caller, roster}: ReturnType<typeof registry>): GroupGrant {
  const pinned = new Map(bindings.map((b) => [b.author, b]));
  insist(pinned.size === bindings.length && pinned.size === view.authors.length + view.freezes.length);
  for (const entry of view.freezes) insist(pinned.has(entry.author));
  const authors = view.authors.map((member) => {
    const device = roster.get(member.author);
    insist(device && device.signKey === member.signKey && same(pinned.get(member.author), device));
    return {...member, signKey: bytes(member.signKey)};
  });
  const self = authors.find((member) => member.author === caller.author);
  insist(self && same(pinned.get(caller.author), caller));
  if (view.legacyOff) {
    for (const device of roster.values()) insist(same(pinned.get(device.author), device));
  }
  return {
    groupId: view.groupId, head: view.head, version: view.version, epoch: view.epoch,
    legacyOff: view.legacyOff, generation: caller.generation, author: caller.author,
    signKey: self.signKey.slice(), authors, freezes: view.freezes.map((f) => ({...f})),
  };
}
