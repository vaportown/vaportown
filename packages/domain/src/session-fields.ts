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
 * "Session on another computer" unless the envelope's own `title_pinned` is `true`, and the facets
 * bag goes through `blankSessionFacets`. Every other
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
      case "facets":
        return [key, blankSessionFacets(value)];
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

// Session facets: an allow-list. Only built-in namespaces whose values are ids, counters, states,
// times, a class, a version, a colour, a glyph or a digest are stored as sent. The landing
// namespace keeps everything but its repository, URL and free-text detail. Every other
// namespace (every plugin namespace, and any built-in one added later) is stored as `{}` with its
// key kept, so released apps still decode it.
export const SESSION_FACET_PASS_NAMESPACES: ReadonlySet<string> = new Set([
  "vapor.native_session", "vapor.resume", "vapor.lost", "vapor.trigger", "vapor.mission",
  "vapor.routing", "vapor.settings", "session-art",
]);
export const SESSION_LANDING_NAMESPACE = "vapor.landing";
export const SESSION_LANDING_BLANK_KEYS: ReadonlySet<string> = new Set(["repo", "url", "detail"]);
export const SESSION_FACET_TABLE = "core_record_facets";
export const SESSION_FACET_KIND = "session";

// An object whose only key is `_vapor_blob`. Clients read any such object as an upload reference
// and refuse one that is not valid, so a blank must never keep that key with a blanked inside.
function isBlobReferenceShape(value: unknown): boolean {
  return isPlainObject(value) && Object.keys(value).length === 1 && Object.keys(value)[0] === "_vapor_blob";
}

/**
 * The value stored for one session facet namespace. An allow-listed namespace passes as sent,
 * an upload reference included, since its value would pass. A landing value that is an upload
 * reference, or not an object, is stored as `{}`.
 */
export function blankSessionFacet(namespace: string, value: unknown): unknown {
  if (SESSION_FACET_PASS_NAMESPACES.has(namespace)) return value;
  if (namespace === SESSION_LANDING_NAMESPACE && isPlainObject(value) && !isBlobReferenceShape(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, SESSION_LANDING_BLANK_KEYS.has(key) ? "" : inner]));
  }
  return {};
}

/**
 * The facets bag of a session record: every namespace key kept, each value by its namespace.
 * A bag carried as an upload reference is stored as `{}`.
 */
export function blankSessionFacets(facets: unknown): unknown {
  // A bag over 8 KiB travels as an upload reference; it is stored as an empty bag. The upload
  // stays where it is: nothing is deleted or collected.
  if (isBlobReferenceShape(facets)) return {};
  if (!isPlainObject(facets)) return facets;
  return Object.fromEntries(Object.entries(facets).map(([namespace, value]) => [namespace, blankSessionFacet(namespace, value)]));
}

/**
 * The namespace of a session facet row (`core` / `core_record_facets` with the key
 * `["session",<session id>,<namespace>]`), or null for any other row.
 */
export function sessionFacetRowNamespace(op: { readonly namespace: string; readonly table: string; readonly pk: string }): string | null {
  if (op.namespace !== SESSION_RECORD_NAMESPACE || op.table !== SESSION_FACET_TABLE) return null;
  let key: unknown;
  try {
    key = JSON.parse(op.pk);
  } catch {
    return null;
  }
  if (!Array.isArray(key) || key.length !== 3 || !key.every((part) => typeof part === "string")) return null;
  return key[0] === SESSION_FACET_KIND ? key[2] as string : null;
}

/**
 * The envelope the relay stores for a live row, or null when the row is neither a session record
 * nor a session facet row. A pure function of the row: no host name, no clock, no stamp.
 */
export function blankStoredSessionEnvelope(
  op: { readonly namespace: string; readonly table: string; readonly pk: string },
  envelope: Readonly<Record<string, unknown>>,
): Record<string, unknown> | null {
  if (isSessionRecord(op)) return blankSessionEnvelope(envelope);
  const namespace = sessionFacetRowNamespace(op);
  if (namespace === null) return null;
  return Object.fromEntries(Object.entries(envelope).map(([key, value]) => [key, key === "value" ? blankSessionFacet(namespace, value) : value]));
}
