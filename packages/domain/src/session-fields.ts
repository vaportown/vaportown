// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Session records (`core`/`core_tasks`) are stored with their readable fields blank.
//
// The relay applies `blankSessionEnvelope` to the merged envelope of every live session record,
// after the merge and the 8 KiB check and before the row is staged. The result depends on the
// envelope alone. It never touches stamps, fences, sequence numbers or the deleted flag, so it
// is a step after the merge, not a merge rule. Every key stays, because released record
// decoders require them.
import { isValidSha256Hex } from "@vaportown/contracts";

export const SESSION_RECORD_NAMESPACE = "core";
export const SESSION_RECORD_TABLE = "core_tasks";
/** The title stored for every session whose title the person did not pin. */
export const SESSION_NEUTRAL_TITLE = "Session on another computer";

/** Fields stored as `""` (or the blank of the JSON type the client sent). */
export const SESSION_BLANK_TEXT_FIELDS = ["prompt", "cwd", "project", "headline", "rex_session"] as const;
/** Optional terminal names, stored as `null`. */
export const SESSION_NULL_FIELDS = ["rex_window", "rex_block"] as const;

export function isSessionRecord(op: { readonly namespace: string; readonly table: string }): boolean {
  return op.namespace === SESSION_RECORD_NAMESPACE && op.table === SESSION_RECORD_TABLE;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A field carried as an uploaded JSON blob: `{"_vapor_blob":{"sha256":…,"bytes":…,"mime":…}}`. */
export function isSyncBlobReference(value: unknown): boolean {
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== "_vapor_blob") return false;
  const reference = value["_vapor_blob"];
  return isPlainObject(reference) && isValidSha256Hex(reference["sha256"]);
}

// The blank of a value keeps its JSON type. A blob reference stands for a string, so its blank
// is the empty string.
function blankOf(value: unknown): unknown {
  if (typeof value === "string" || isSyncBlobReference(value)) return "";
  if (value === null) return null;
  if (Array.isArray(value)) return [];
  if (typeof value === "number") return 0;
  if (typeof value === "boolean") return false;
  if (typeof value === "object") return {};
  return value;
}

function blankTitle(value: unknown, pinned: boolean): unknown {
  if (pinned) return value;
  if (typeof value === "string" || isSyncBlobReference(value)) return SESSION_NEUTRAL_TITLE;
  return blankOf(value);
}

function blankAttention(value: unknown): unknown {
  // A blob reference hides kind and message alike; absent attention is `null` to released decoders.
  if (isSyncBlobReference(value)) return null;
  if (!isPlainObject(value)) return blankOf(value);
  if (!Object.prototype.hasOwnProperty.call(value, "message")) return value;
  // Object.fromEntries defines own properties, so a key named "__proto__" stays a key.
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, key === "message" ? blankOf(inner) : inner]));
}

/**
 * Returns the envelope the relay stores for a live session record. Keys and their order are
 * kept, a key absent stays absent, and only the named fields change: prompt, cwd, project,
 * headline and rex_session become blank, rex_window and rex_block become null, attention keeps
 * its kind and since_secs with a blank message, and a title is stored as
 * "Session on another computer" unless the envelope's own `title_pinned` is `true`. Every other
 * field is the same value. Never adds or changes a stamp: `_col_hlcs` and every other key pass
 * through. A pure function of the envelope.
 */
export function blankSessionEnvelope(envelope: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const pinned = Object.prototype.hasOwnProperty.call(envelope, "title_pinned") && envelope["title_pinned"] === true;
  return Object.fromEntries(Object.entries(envelope).map(([key, value]): [string, unknown] => {
    switch (key) {
      case "prompt":
      case "cwd":
      case "project":
      case "headline":
      case "rex_session":
        return [key, blankOf(value)];
      case "rex_window":
      case "rex_block":
        return [key, null];
      case "attention":
        return [key, blankAttention(value)];
      case "title":
        return [key, blankTitle(value, pinned)];
      default:
        return [key, value];
    }
  }));
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}

/**
 * True when a blanked state is the stored state: then there is nothing to write, and the push
 * reports the row as not applied, as the relay does for a resent identical record.
 */
export function sameStoredSyncState(
  stored: { readonly hlc: string; readonly fence: number; readonly deleted: boolean; readonly colHlcs: unknown; readonly envelope: unknown },
  next: { readonly hlc: string; readonly fence: number; readonly deleted: boolean; readonly colHlcs: unknown; readonly envelope: unknown },
): boolean {
  return stored.hlc === next.hlc && stored.fence === next.fence && stored.deleted === next.deleted &&
    canonicalJson(stored.colHlcs) === canonicalJson(next.colHlcs) && canonicalJson(stored.envelope) === canonicalJson(next.envelope);
}
