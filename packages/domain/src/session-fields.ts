// Session records (`core`/`core_tasks`) are stored with their readable fields blank.
//
// The relay applies `blankSessionEnvelope` to the merged envelope of every session record
// upsert, after the merge and the 8 KiB check and before the row is staged. It never touches
// stamps, fences, sequence numbers or the deleted flag, so it is a step after the merge, not a
// merge rule. Every key stays, because released record decoders require them.
import { isValidSha256Hex } from "@vaportown/contracts";

export const SESSION_RECORD_NAMESPACE = "core";
export const SESSION_RECORD_TABLE = "core_tasks";
export const SESSION_TITLE_PREFIX = "Session on ";
export const SESSION_TITLE_FALLBACK = "Session on another computer";

/** Fields stored as `""` (or the blank of the JSON type the client sent). */
export const SESSION_BLANK_TEXT_FIELDS = ["prompt", "cwd", "project", "headline", "rex_session"] as const;
/** Optional terminal names, stored as `null`. */
export const SESSION_NULL_FIELDS = ["rex_window", "rex_block"] as const;
/** Every field the rule can change. */
export const SESSION_BLANKED_FIELDS = [...SESSION_BLANK_TEXT_FIELDS, ...SESSION_NULL_FIELDS, "attention", "title"] as const;

const MAX_HOST_NAME_LENGTH = 128;

export function isSessionRecordUpsert(op: { readonly namespace: string; readonly table: string; readonly op: string }): boolean {
  return op.namespace === SESSION_RECORD_NAMESPACE && op.table === SESSION_RECORD_TABLE && op.op !== "delete";
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A field carried as an uploaded JSON blob: `{"_vapor_blob":{"sha256":…,"bytes":…,"mime":…}}`. */
export function syncBlobReferenceHash(value: unknown): string | null {
  if (!isPlainObject(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== "_vapor_blob") return null;
  const reference = value["_vapor_blob"];
  if (!isPlainObject(reference)) return null;
  const sha256 = reference["sha256"];
  return isValidSha256Hex(sha256) ? sha256 : null;
}

// The blank of a value keeps its JSON type. A blob reference stands for a string, so its blank
// is the empty string.
function blankOf(value: unknown): unknown {
  if (typeof value === "string" || syncBlobReferenceHash(value) !== null) return "";
  if (value === null) return null;
  if (Array.isArray(value)) return [];
  if (typeof value === "number") return 0;
  if (typeof value === "boolean") return false;
  if (typeof value === "object") return {};
  return value;
}

function neutralTitle(hostName: string | null | undefined): string {
  const name = typeof hostName === "string" ? hostName.trim() : "";
  if (!name || name.length > MAX_HOST_NAME_LENGTH || /\p{Cc}/u.test(name)) return SESSION_TITLE_FALLBACK;
  return SESSION_TITLE_PREFIX + name;
}

function blankTitle(value: unknown, pinned: boolean, hostName: string | null | undefined): unknown {
  if (pinned) return value;
  if (typeof value === "string") return value.startsWith(SESSION_TITLE_PREFIX) ? value : neutralTitle(hostName);
  if (syncBlobReferenceHash(value) !== null) return neutralTitle(hostName);
  return blankOf(value);
}

function blankAttention(value: unknown): unknown {
  // A blob reference hides kind and message alike; absent attention is `null` to released decoders.
  if (syncBlobReferenceHash(value) !== null) return null;
  if (!isPlainObject(value)) return blankOf(value);
  if (!("message" in value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(value)) out[key] = key === "message" ? blankOf(inner) : inner;
  return out;
}

/**
 * Returns the envelope the relay stores for a session record. Keys and their order are kept,
 * a key absent stays absent, and only the named fields change: prompt, cwd, project, headline
 * and rex_session become blank, rex_window and rex_block become null, attention keeps its kind
 * and since_secs with a blank message, and a title the person did not pin becomes
 * "Session on <host name>" unless it already starts with "Session on ". Every other field is
 * the same value. Never adds or changes a stamp: `_col_hlcs` and every other key pass through.
 */
export function blankSessionEnvelope(
  envelope: Readonly<Record<string, unknown>>,
  hostName: string | null | undefined,
): Record<string, unknown> {
  const pinned = envelope["title_pinned"] === true;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(envelope)) {
    switch (key) {
      case "prompt":
      case "cwd":
      case "project":
      case "headline":
      case "rex_session":
        out[key] = blankOf(value);
        break;
      case "rex_window":
      case "rex_block":
        out[key] = null;
        break;
      case "attention":
        out[key] = blankAttention(value);
        break;
      case "title":
        out[key] = blankTitle(value, pinned, hostName);
        break;
      default:
        out[key] = value;
    }
  }
  return out;
}

/**
 * The digests of uploaded blobs that hold a named field of a session record upsert, in its
 * envelope or its changed columns. The relay never stores a reference to them.
 */
export function sessionFieldBlobHashes(op: {
  readonly namespace: string;
  readonly table: string;
  readonly op: string;
  readonly envelope?: unknown;
  readonly changedCols?: unknown;
}): string[] {
  if (!isSessionRecordUpsert(op)) return [];
  const hashes = new Set<string>();
  for (const source of [op.envelope, op.changedCols]) {
    if (!isPlainObject(source)) continue;
    const pinned = source["title_pinned"] === true ||
      (isPlainObject(op.envelope) && op.envelope["title_pinned"] === true);
    for (const field of SESSION_BLANKED_FIELDS) {
      if (field === "title" && pinned) continue;
      const hash = syncBlobReferenceHash(source[field]);
      if (hash) hashes.add(hash);
    }
  }
  return [...hashes].sort();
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
