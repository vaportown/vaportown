// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/** The wire shared with vapor-proto::session_views. Device identity never comes from a query. */
export const pairedSessionIssuer = "https://vapor.town";
export const pairedSessionAudience = "vapor.sessions.paired.v1";
export const pairedSessionRead = "sessions-list-paired-read-v1";
export const pairedSessionSubscriptions = "sessions-list-paired-subscriptions-v1";

export interface SessionViewRead {
  query: "sessions.list";
  host_id: string;
  grant_id: string;
  offset?: number;
  cursor?: string | null;
  locate?: { id: string; revision: string } | null;
}
export interface PairedViewAuthority {
  issuer: typeof pairedSessionIssuer;
  audience: typeof pairedSessionAudience;
  host_id: string;
  account_id: string;
  host_device_id: string;
  device_id: string;
}
interface Row {
  id: string;
  revision: string;
  name: string;
  project: string | null;
  status: "launching" | "working" | "waiting" | "idle" | "exited" | "failed";
  mode: "live" | "saved";
}
export type SessionViewResult =
  | { kind: "unavailable" }
  | {
      kind: "snapshot";
      cursor: string;
      previous: string | null;
      offset: number;
      total: number;
      rows: Row[];
      reset: boolean;
    };
const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const keys = (v: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(v).every((k) => allowed.includes(k));
const number = (v: unknown, maximum: number): v is number =>
  Number.isInteger(v) && Number(v) >= 0 && Number(v) <= maximum;
const hex = /^[a-f0-9]{32}$/;
function id(v: unknown, prefix: string): v is string {
  return typeof v === "string" && v.length === 34 && v.startsWith(prefix) && hex.test(v.slice(2));
}
export function sessionViewRead(v: unknown): v is SessionViewRead {
  if (
    !object(v) ||
    !keys(v, ["query", "host_id", "grant_id", "offset", "cursor", "locate"]) ||
    v.query !== "sessions.list" ||
    typeof v.host_id !== "string" ||
    !v.host_id ||
    /\p{Cc}/u.test(v.host_id) ||
    new TextEncoder().encode(v.host_id).byteLength > 256 ||
    !id(v.grant_id, "g-")
  )
    return false;
  const offset = v.offset === undefined ? 0 : v.offset;
  if (!number(offset, 255) || (v.cursor != null && !id(v.cursor, "c-")) || (offset > 0 && v.cursor == null))
    return false;
  const target = v.locate;
  return (
    target == null ||
    (offset === 0 &&
      v.cursor == null &&
      object(target) &&
      keys(target, ["id", "revision"]) &&
      id(target.id, "r-") &&
      id(target.revision, "v-"))
  );
}
function label(v: unknown): v is string {
  return (
    typeof v === "string" &&
    v.length <= 96 &&
    !!v.trim() &&
    !/[\p{Cc}\u061c\u200e\u200f\u2028-\u202e\u2066-\u206f]/u.test(v)
  );
}
function row(v: unknown): v is Row {
  return (
    object(v) &&
    keys(v, ["id", "revision", "name", "project", "status", "mode"]) &&
    id(v.id, "r-") &&
    id(v.revision, "v-") &&
    label(v.name) &&
    (v.project === null || label(v.project)) &&
    (v.mode === "live" || v.mode === "saved") &&
    typeof v.status === "string" &&
    ["launching", "working", "waiting", "idle", "exited", "failed"].includes(v.status)
  );
}
/** Reject the complete reply when any field or locator is outside the public view. */
export function sessionViewResult(v: unknown, request: SessionViewRead): v is SessionViewResult {
  if (!object(v)) return false;
  if (v.kind === "unavailable") return keys(v, ["kind"]);
  if (
    v.kind !== "snapshot" ||
    !keys(v, ["kind", "cursor", "previous", "offset", "total", "rows", "reset"]) ||
    !id(v.cursor, "c-") ||
    v.previous !== null ||
    !number(v.total, 256) ||
    !number(v.offset, 255) ||
    v.offset > v.total ||
    typeof v.reset !== "boolean" ||
    !Array.isArray(v.rows) ||
    v.rows.length !== Math.min(50, v.total - v.offset) ||
    !v.rows.every(row)
  )
    return false;
  const offset = request.offset ?? 0;
  const reset = (request.cursor != null && request.cursor !== v.cursor) || (offset > 0 && offset >= v.total);
  if (v.reset !== reset || new Set(v.rows.map((item) => item.id)).size !== v.rows.length) return false;
  if (request.locate)
    return (
      v.offset % 50 === 0 &&
      v.rows.some((r) => r.id === request.locate!.id && r.revision === request.locate!.revision)
    );
  return v.offset === (v.reset ? 0 : (request.offset ?? 0));
}
