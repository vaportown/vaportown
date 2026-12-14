// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { MAX_APP_BYTES } from "./portable-app.js";

/** A link contains only the space and item IDs. The host supplies the reader's identity. */
export interface SpaceSummary {
  id: string;
  name: string;
  role: "member" | "owner";
  archived: boolean;
}

export interface SpaceInvite {
  id: string;
  spaceId: string;
  name: string;
  expiresAtMs: number;
  /** Only the inviter receives a hint to distinguish pending invitations. */
  code?: string;
}

export interface SpacesIndex {
  code: string;
  spaces: SpaceSummary[];
  invites: SpaceInvite[];
  nowMs: number;
}

export interface SpaceMember {
  id: string;
  label: string;
  role: SpaceSummary["role"];
}

export interface SpaceFields {
  title: string;
  note: string;
  url: string;
  date: string;
  tag: string;
}

export interface SpaceItem extends SpaceFields {
  id: string;
  author: string;
  authorLabel: string;
  revision: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SpaceOffer {
  id: string;
  author: string;
  authorLabel: string;
  package: string;
  createdAtMs: number;
}

export interface SpaceDetail extends SpaceSummary {
  me: string;
  generation: string;
  audience: number;
  nowMs: number;
  members: SpaceMember[];
  invites: SpaceInvite[];
  items: SpaceItem[];
  offers: SpaceOffer[];
  transferTo: string | null;
}

export interface SpaceReview {
  spaceId: string;
  generation: string;
  audience: number;
  reviewedAtMs: number;
}

type MemberChange =
  | { action: "invite"; recipient: string }
  | { action: "revoke"; inviteId: string }
  | { action: "remove" | "transfer"; memberId: string }
  | { action: "acceptTransfer" | "cancelTransfer" | "leave" | "archive" }
  | { action: "add"; fields: SpaceFields }
  | { action: "edit"; itemId: string; revision: number; fields: SpaceFields }
  | { action: "delete"; itemId: string; revision: number }
  | { action: "offer"; package: string };

export type SpaceCommand = { code: string; requestId: string } & (
  | { action: "create"; name: string; label: string }
  | { action: "accept"; spaceId: string; inviteId: string; label: string }
  | { action: "decline"; spaceId: string; inviteId: string }
  | (SpaceReview & MemberChange)
);

export interface SpaceReceipt {
  ok: true;
  spaceId: string;
  id: string;
  replay: boolean;
}

export type SpaceError = "invalid" | "subscription" | "frozen" | "unavailable" | "stale" | "limit" | "retry";

/** Internal authorization facts. The Worker sends only the explicitly selected view to the client. */
export interface SpaceAuthority {
  version: number;
  audience: number;
  archived: boolean;
  me: string | null;
  label: string | null;
  generation: string | null;
  owner: boolean;
  transferTo: string | null;
  hasTarget: boolean;
  hasInvitation: boolean;
  author: string | null;
  revision: number | null;
  members: number;
  invites: number;
  items: number;
  offers: number;
  callerEntitled: boolean;
  hostEntitled: boolean;
  hostId?: string | null;
}

export const SPACE_LIMITS = {
  memberships: 16,
  members: 16,
  invites: 16,
  items: 128,
  offers: 8,
  writesPerHour: 120,
  invitesPerDay: 20,
  invitationMs: 7 * 24 * 60 * 60_000,
  graceMs: 7 * 24 * 60 * 60_000,
  reviewMs: 10 * 60_000,
  packageBytes: MAX_APP_BYTES,
  requestBytes: 32 * 1024,
} as const;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}

function exact(value: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

export function spaceId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
}

export function spaceRecipient(value: unknown): value is string {
  return typeof value === "string" && /^vps_[0-9a-f]{32}$/.test(value);
}

function positive(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 1;
}

function text(value: unknown, maximum: number, optional = false, lines = false): value is string {
  return typeof value === "string" && value.length <= maximum && (optional || value.length > 0)
    && value.trim() === value
    && !/[\p{Cc}\p{Cs}\u061c\u200e\u200f\u2028-\u202e\u2066-\u206f]/u.test(lines ? value.replaceAll("\n", "") : value);
}

function calendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4)), month = Number(value.slice(5, 7)), day = Number(value.slice(8));
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return year > 0 && day > 0 && day <= ([31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0);
}

export function validSpaceFields(value: unknown): value is SpaceFields {
  if (!object(value) || !exact(value, ["title", "note", "url", "date", "tag"])
    || !text(value.title, 120) || !text(value.note, 1500, true, true)
    || !text(value.url, 1024, true) || !text(value.tag, 40, true)
    || !text(value.date, 10, true) || (value.date && !calendarDay(value.date))) return false;
  if (!value.url) return true;
  if (!/^https:\/\/[^/@\\\s]+(?:[/?#][^\s\\]*)?$/i.test(value.url)) return false;
  try {
    const url = new URL(value.url);
    return !url.username && !url.password && !!url.hostname && url.protocol === "https:";
  } catch {
    return false;
  }
}

export function parseSpaceCommand(value: unknown): SpaceCommand | null {
  if (!object(value) || !spaceRecipient(value.code) || !spaceId(value.requestId)) return null;
  const keys = ["code", "requestId", "action"];
  const only = (...extra: string[]) => exact(value, [...keys, ...extra]);
  const valid = (): boolean => {
    if (value.action === "create") return only("name", "label") && text(value.name, 64) && text(value.label, 32);
    if (!spaceId(value.spaceId)) return false;
    keys.push("spaceId");
    if (value.action === "accept") return only("inviteId", "label") && spaceId(value.inviteId) && text(value.label, 32);
    if (value.action === "decline") return only("inviteId") && spaceId(value.inviteId);
    if (!spaceId(value.generation) || !positive(value.audience) || !positive(value.reviewedAtMs)) return false;
    keys.push("generation", "audience", "reviewedAtMs");
    switch (value.action) {
      case "invite": return only("recipient") && spaceRecipient(value.recipient) && value.recipient !== value.code;
      case "revoke": return only("inviteId") && spaceId(value.inviteId);
      case "remove":
      case "transfer": return only("memberId") && spaceId(value.memberId);
      case "acceptTransfer":
      case "cancelTransfer":
      case "archive":
      case "leave": return only();
      case "add": return only("fields") && validSpaceFields(value.fields);
      case "edit": return only("itemId", "revision", "fields")
        && spaceId(value.itemId) && positive(value.revision) && validSpaceFields(value.fields);
      case "delete": return only("itemId", "revision") && spaceId(value.itemId) && positive(value.revision);
      case "offer": return only("package") && typeof value.package === "string" && value.package.length > 0
        && new TextEncoder().encode(value.package).length <= SPACE_LIMITS.packageBytes;
      default: return false;
    }
  };
  return valid() ? value as SpaceCommand : null;
}
