// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  SYNC_UNTRACKED_PREFIX as UNTRACKED_PREFIX,
  SYNC_D1_MAX_BYTES,
  SYNC_MAX_MONTHLY_BLOB_PUTS,
  SYNC_MAX_MONTHLY_WRITE_OPS,
  SYNC_NAMESPACE_BURST,
  SYNC_R2_MAX_BYTES,
  isValidHlcStamp,
  isValidSha256Hex,
  isValidSyncNamespace,
  type HlcStamp,
  type PluginTableSpec,
  type SyncBlobChange,
  type SyncBlobReference,
  type SyncNamespace,
  type SyncOp,
  type SyncOpOutcome,
  type UserSyncQuota,
} from "@vaportown/contracts";
import { compareHlc } from "./hlc.js";
import { blankStoredSessionEnvelope, sameStoredSyncState, sessionFacetRowNamespace } from "./session-fields.js";

export const SYNC_NAMESPACE_SUSTAINED_PER_MIN = 60;
export { SYNC_NAMESPACE_BURST };
export const SYNC_OFFLINE_WATERMARK_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SYNC_MAX_PLUGIN_INDEXES = 3;

const DELETED_KEY = "__deleted";
const APPEND_ONLY_TABLES = new Set(["posts", "decisions", "events"]);
function isAppendOnlyOp(op: SyncOp): boolean {
  return APPEND_ONLY_TABLES.has(op.table) ||
    (op.namespace === "plugin:forum" && op.table === "answer_revisions");
}
const SAFE_IDENT_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,62}$/;
const SAFE_PLUGIN_IDENT_RE = /^[a-z][a-z0-9_]{0,62}$/;
const ALLOWED_COL_TYPES = new Set(["TEXT", "INTEGER", "REAL", "BLOB"]);

const FORBIDDEN_SECRET_KEYS = new Set([
  "config_dir",
  "configdir",
  "transcript_path",
  "transcriptpath",
  "claudesessionkey",
  "claude_session_key",
  "access_token",
  "accesstoken",
  "refresh_token",
  "refreshtoken",
  "id_token",
  "idtoken",
  "api_key",
  "apikey",
  "secret_key",
  "secretkey",
  "private_key",
  "privatekey",
  "client_secret",
  "clientsecret",
  "authorization",
  "token_hash",
]);

// Assembled dynamically so public-repo secret scanners never self-match source literals.
const SECRET_VALUE_PATTERNS: readonly RegExp[] = [
  new RegExp("\\b" + "sk" + "-[A-Za-z0-9_-]{6,}\\b"),
  new RegExp("\\b" + "sk" + "_(?:live|test)_[A-Za-z0-9]{6,}\\b"),
  new RegExp("\\b" + "rk" + "_(?:live|test)_[A-Za-z0-9]{6,}\\b"),
  new RegExp("\\b" + "whsec" + "_[A-Za-z0-9]{6,}\\b"),
  new RegExp("\\b" + "vpt" + "_[A-Za-z0-9_-]{6,}\\b"),
  new RegExp(
    "\\b(?:" +
      "gh" +
      "[pousr]_[A-Za-z0-9_]{6,}|" +
      "github_pat" +
      "_[A-Za-z0-9_]{6,})\\b",
  ),
  new RegExp("\\b" + "xox" + "[bpars]-[A-Za-z0-9-]{6,}\\b"),
  new RegExp("\\bBearer\\s+[A-Za-z0-9._~+/=-]{8,}\\b", "i"),
  new RegExp("\\bclaude_?session_?key\\b", "i"),
  new RegExp("-----BEGIN " + "(?:[A-Z0-9 ]+ )?PRIVATE KEY-----"),
  new RegExp("\\b" + "AKIA" + "[0-9A-Z]{16}\\b"),
  new RegExp("\\b" + "cf(?:ut|at|k)" + "_[A-Za-z0-9_-]{16,}\\b"),
];

const JSON_KEY_SECRET_RE =
  /"(?:config_dir|transcript_path|claudeSessionKey|claude_session_key|access_token|refresh_token|private_key)"\s*:/i;

function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  const rec = value as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(rec[k])}`).join(",")}}`;
}

export function containsSyncSecret(value: unknown, depth = 0): boolean {
  if (depth > 32) return true;
  if (value === null || value === undefined) return false;
  if (typeof value === "string") {
    if (/(?:^|\s)(?:\/Users\/[^/]+\/|\/home\/[^/]+\/|[A-Za-z]:\\Users\\)/.test(value)) return true;
    for (const pattern of SECRET_VALUE_PATTERNS) {
      if (pattern.test(value)) return true;
    }
    if (JSON_KEY_SECRET_RE.test(value)) return true;
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsSyncSecret(item, depth + 1));
  }
  if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (["__proto__", "constructor", "prototype"].includes(k) || FORBIDDEN_SECRET_KEYS.has(k.toLowerCase())) return true;
      if (containsSyncSecret(v, depth + 1)) return true;
    }
  }
  return false;
}

type BlobRow = Pick<SyncOp, "namespace" | "table" | "pk">;

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

// Match JsonBlob::from_value on direct columns and both wire layouts of session art.
// A digest in text, an identifier or an arbitrary plugin object is not an upload.
export function storedBlobReferences(row: BlobRow, envelope: Record<string, unknown>) {
  const refs = new Map<string, SyncBlobReference>();
  for (const value of Object.values(envelope)) {
    const obj = record(value);
    if (!obj || Object.keys(obj).length !== 1 || !Object.hasOwn(obj, "_vapor_blob")) continue;
    const ref = record(obj["_vapor_blob"]);
    if (!ref || Object.keys(ref).length !== 3 || ref["mime"] !== "application/json") return null;
    const hash = ref["sha256"];
    const bytes = ref["bytes"];
    if (!isValidSha256Hex(hash) || typeof bytes !== "number" || !Number.isSafeInteger(bytes) ||
        bytes < 0 || bytes > 8 * 1024 * 1024 || (refs.has(hash) && refs.get(hash)!.bytes !== bytes)) return null;
    refs.set(hash, { bytes, mime: "application/json" });
  }
  const bag = record(record(envelope["facets"])?.["session-art"]);
  const facet = sessionFacetRowNamespace(row) === "session-art" ? record(envelope["value"]) : undefined;
  for (const icon of [envelope["icon_sha256"], bag?.["icon_sha256"], facet?.["icon_sha256"]]) {
    if (icon == null) continue;
    if (!isValidSha256Hex(icon) || refs.get(icon)?.mime === "application/json") return null;
    refs.set(icon, { mime: "image/png" });
  }
  return refs;
}

// spec[impl sync.facets.relay-same]
// Count each digest once per live row *after* privacy filtering. Even a link
// superseded in this batch can be replayed, so keep it with a zero net delta.
export function planBlobChanges(
  changes: readonly { readonly op: BlobRow; readonly state: Pick<EntitySyncState, "deleted" | "envelope"> }[],
  previous: (op: BlobRow) => Record<string, unknown> | undefined,
): Record<string, SyncBlobChange> | null {
  const working = new Map<string, Map<string, SyncBlobReference>>();
  const plan: Record<string, SyncBlobChange> = {};
  for (const { op, state } of changes) {
    const key = JSON.stringify([op.namespace, op.table, op.pk]);
    // A malformed historical row cannot establish permission to release bytes.
    const before = working.get(key) ?? storedBlobReferences(op, previous(op) ?? {}) ?? new Map();
    const after = storedBlobReferences(op, state.deleted ? {} : state.envelope);
    if (!after) return null;
    for (const hash of before.keys()) {
      if (!after.has(hash)) plan[hash] = { ...plan[hash], delta: (plan[hash]?.delta ?? 0) - 1 };
    }
    for (const [hash, link] of after) {
      const prior = plan[hash];
      if (prior?.link && (prior.link.bytes !== link.bytes || prior.link.mime !== link.mime)) return null;
      plan[hash] = { link, delta: (prior?.delta ?? 0) + (before.has(hash) ? 0 : 1) };
    }
    working.set(key, after);
  }
  return plan;
}

export function containsBlobSecret(text: string): boolean {
  if (containsSyncSecret(text)) return true;
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      if (containsSyncSecret(JSON.parse(trimmed))) return true;
    } catch {
      // Non-JSON text; string patterns already checked above.
    }
  }
  return false;
}

export type SyncSafetyValidation =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: string; readonly message: string };

export function validateSyncOpSafety(op: SyncOp): SyncSafetyValidation {
  if (!Number.isSafeInteger(op.localSeq) || op.localSeq < 0) {
    return { ok: false, code: "INVALID_LOCAL_SEQ", message: "localSeq must be a non-negative integer." };
  }
  if (!isValidSyncNamespace(op.namespace)) {
    return { ok: false, code: "INVALID_NAMESPACE", message: "namespace must be 'core' or 'plugin:<id>'." };
  }
  if (
    typeof op.table !== "string" ||
    !SAFE_IDENT_RE.test(op.table) ||
    op.table.toLowerCase().startsWith("_vapor_") ||
    op.table.toLowerCase().startsWith("sqlite_")
  ) {
    return { ok: false, code: "INVALID_TABLE", message: "Invalid sync table identifier." };
  }
  if (typeof op.pk !== "string" || op.pk.length === 0 || op.pk.length > 512) {
    return { ok: false, code: "INVALID_PK", message: "pk must be 1..512 characters." };
  }
  if (op.op !== "upsert" && op.op !== "delete") {
    return { ok: false, code: "INVALID_OP", message: "op must be 'upsert' or 'delete'." };
  }
  if (!isValidHlcStamp(op.hlc)) {
    return { ok: false, code: "INVALID_HLC", message: "hlc must be a canonical lexicographic HLC stamp." };
  }
  if (op.fence !== undefined && (!Number.isSafeInteger(op.fence) || op.fence < 0)) {
    return { ok: false, code: "INVALID_FENCE", message: "fence must be a non-negative safe integer." };
  }
  if (
    typeof op.changedCols !== "object" ||
    op.changedCols === null ||
    Array.isArray(op.changedCols) ||
    typeof op.envelope !== "object" ||
    op.envelope === null ||
    Array.isArray(op.envelope)
  ) {
    return { ok: false, code: "INVALID_PAYLOAD", message: "changedCols and envelope must be plain objects." };
  }
  const clocks = op.envelope["_col_hlcs"];
  if (clocks !== undefined && (clocks === null || typeof clocks !== "object" || Array.isArray(clocks) ||
      Object.values(clocks).some(stamp => !isValidHlcStamp(stamp) || stamp > op.hlc))) {
    return { ok: false, code: "INVALID_FIELD_CLOCK", message: "Field clocks must be canonical and bounded by the row HLC." };
  }
  if (op.namespace === "plugin:forum" && op.table === "questions" && !checkSelection(op)) {
    return { ok: false, code: "INVALID_SELECTION", message: "Review the answers and choose a listed revision." };
  }
  if (isAppendOnlyOp(op) && op.op === "delete") {
    return { ok: false, code: "APPEND_ONLY_VIOLATION", message: `${op.table} records are append-only and cannot be deleted.` };
  }
  if (
    containsSyncSecret(op.pk) ||
    containsSyncSecret(op.changedCols) ||
    containsSyncSecret(op.envelope)
  ) {
    return { ok: false, code: "SECRET_DETECTED", message: "Credentials and local auth paths cannot enter cloud sync." };
  }
  return { ok: true };
}

export function validatePluginTableSpec(
  spec: PluginTableSpec,
  existing?: PluginTableSpec | null,
): SyncSafetyValidation {
  if (!spec || typeof spec.namespace !== "string" || !spec.namespace.startsWith("plugin:") || !isValidSyncNamespace(spec.namespace)) {
    return { ok: false, code: "INVALID_PLUGIN_NAMESPACE", message: "Plugin schema must target 'plugin:<id>'." };
  }
  if (
    typeof spec.table !== "string" ||
    !SAFE_PLUGIN_IDENT_RE.test(spec.table) ||
    spec.table.startsWith("_vapor_") ||
    spec.table.startsWith("sqlite_") ||
    /fts[345]/i.test(spec.table)
  ) {
    return { ok: false, code: "INVALID_PLUGIN_TABLE", message: "Invalid or forbidden plugin table name." };
  }
  if (spec.ddl !== undefined) {
    return { ok: false, code: "FORBIDDEN_PLUGIN_DDL", message: "Plugin DDL blocks DROP and FTS5 shadow-table features." };
  }
  if (!Array.isArray(spec.columns) || spec.columns.length === 0 || spec.columns.length > 64) {
    return { ok: false, code: "INVALID_PLUGIN_COLUMNS", message: "Plugin table requires 1..64 columns." };
  }
  const colNames = new Set<string>();
  const colTypes = new Map<string, string>();
  for (const col of spec.columns) {
    if (
      !col ||
      typeof col.name !== "string" ||
      !SAFE_PLUGIN_IDENT_RE.test(col.name) ||
      colNames.has(col.name) ||
      !ALLOWED_COL_TYPES.has(col.type) ||
      /fts[345]/i.test(col.name)
    ) {
      return { ok: false, code: "INVALID_PLUGIN_COLUMN", message: `Invalid plugin column '${String(col?.name)}'.` };
    }
    colNames.add(col.name);
    colTypes.set(col.name, col.type);
  }
  const indexes = spec.indexes ?? [];
  if (!Array.isArray(indexes) || indexes.length > SYNC_MAX_PLUGIN_INDEXES) {
    return { ok: false, code: "TOO_MANY_PLUGIN_INDEXES", message: "Plugin tables allow at most 3 secondary indexes." };
  }
  const idxNames = new Set<string>();
  for (const idx of indexes) {
    if (
      !idx ||
      typeof idx.name !== "string" ||
      !SAFE_PLUGIN_IDENT_RE.test(idx.name) ||
      idxNames.has(idx.name) ||
      /fts[345]/i.test(idx.name) ||
      !Array.isArray(idx.columns) ||
      idx.columns.length === 0 ||
      idx.columns.length > 8 ||
      idx.columns.some((c: string) => !colNames.has(c))
    ) {
      return { ok: false, code: "INVALID_PLUGIN_INDEX", message: `Invalid plugin index '${String(idx?.name)}'.` };
    }
    idxNames.add(idx.name);
  }

  if (existing) {
    for (const prevCol of existing.columns) {
      if (colTypes.get(prevCol.name) !== prevCol.type || (spec.columns.find((col) => col.name === prevCol.name)?.nullable === false) !== (prevCol.nullable === false)) {
        return {
          ok: false,
          code: "NON_ADDITIVE_MIGRATION",
          message: `Cannot drop or alter existing column '${prevCol.name}'.`,
        };
      }
    }
    for (const col of spec.columns) {
      const existed = existing.columns.some((c) => c.name === col.name);
      if (!existed && col.nullable === false) {
        return {
          ok: false,
          code: "NON_NULLABLE_ADDED_COLUMN",
          message: `Added column '${col.name}' must be nullable for additive compatibility.`,
        };
      }
    }
    for (const prevIdx of existing.indexes ?? []) {
      const next = indexes.find((idx) => idx.name === prevIdx.name);
      if (!next || Boolean(next.unique) !== Boolean(prevIdx.unique) || stableJson(next.columns) !== stableJson(prevIdx.columns)) {
        return {
          ok: false,
          code: "NON_ADDITIVE_MIGRATION",
          message: `Cannot drop existing index '${prevIdx.name}'.`,
        };
      }
    }
  }

  return { ok: true };
}

export interface EntitySyncState {
  readonly deleted: boolean;
  readonly colHlcs: Record<string, HlcStamp>;
  readonly envelope: Record<string, unknown>;
  readonly fence: number;
  readonly hlc: HlcStamp;
}

export interface MergeEntityResult {
  readonly state: EntitySyncState;
  readonly applied: boolean;
  readonly reason?: "stale_fence" | "append_only";
}

function winsLww(
  incomingHlc: HlcStamp,
  incomingVal: unknown,
  existingHlc: HlcStamp | undefined,
  existingVal: unknown,
): boolean {
  if (!existingHlc) return true;
  const cmp = compareHlc(incomingHlc, existingHlc);
  if (cmp > 0) return true;
  if (cmp < 0) return false;
  return stableJson(incomingVal) >= stableJson(existingVal);
}

export function mergeEntityEnvelope(
  current: EntitySyncState | null,
  op: SyncOp,
): MergeEntityResult {
  const incomingFence = op.fence ?? 0;
  const currentFence = current?.fence ?? 0;

  if (current && incomingFence < currentFence) {
    return { state: current, applied: false, reason: "stale_fence" };
  }

  const isAppendOnly = isAppendOnlyOp(op);
  if (isAppendOnly) {
    if (op.op === "delete") {
      if (current) return { state: current, applied: false, reason: "append_only" };
      return {
        state: { hlc: op.hlc, fence: incomingFence, deleted: true, colHlcs: { [DELETED_KEY]: op.hlc }, envelope: {} },
        applied: false,
        reason: "append_only",
      };
    }
    if (current && !current.deleted) {
      const candidate: Record<string, unknown> = { ...op.envelope, ...op.changedCols };
      delete candidate["_col_hlcs"];
      return stableJson(candidate) === stableJson(current.envelope)
        ? { state: current, applied: false }
        : { state: current, applied: false, reason: "append_only" };
    }
  }

  const fenceAdvanced = current !== null && incomingFence > currentFence;
  const colHlcs: Record<string, HlcStamp> = current ? { ...current.colHlcs } : {};
  const envelope: Record<string, unknown> = current ? { ...current.envelope } : {};
  let deleteHlc: HlcStamp | null = colHlcs[DELETED_KEY] ?? null;

  if (op.op === "delete") {
    if (fenceAdvanced || !deleteHlc || compareHlc(op.hlc, deleteHlc) >= 0) {
      deleteHlc = op.hlc;
      colHlcs[DELETED_KEY] = op.hlc;
    }
    for (const key of Object.keys(colHlcs)) {
      if (key === DELETED_KEY) continue;
      const stamp = colHlcs[key]!;
      if (fenceAdvanced || compareHlc(stamp, deleteHlc) <= 0) {
        delete colHlcs[key];
        const envKey = key.startsWith(UNTRACKED_PREFIX)
          ? key.slice(UNTRACKED_PREFIX.length)
          : key;
        delete envelope[envKey];
      }
    }
  } else {
    if (fenceAdvanced && deleteHlc && compareHlc(op.hlc, deleteHlc) <= 0) {
      delete colHlcs[DELETED_KEY];
      deleteHlc = null;
    }

    const embeddedColHlcs =
      typeof op.envelope["_col_hlcs"] === "object" &&
      op.envelope["_col_hlcs"] !== null &&
      !Array.isArray(op.envelope["_col_hlcs"])
        ? (op.envelope["_col_hlcs"] as Record<string, unknown>)
        : null;

    const changedEntries = Object.entries(op.changedCols).filter(
      ([k]) => k !== "_col_hlcs" && k !== DELETED_KEY && !k.startsWith(UNTRACKED_PREFIX),
    );
    const envelopeEntries = Object.entries(op.envelope).filter(
      ([k]) => k !== "_col_hlcs" && k !== DELETED_KEY && !k.startsWith(UNTRACKED_PREFIX),
    );

    const effectiveChanged = changedEntries;
    const changedSet = new Set(effectiveChanged.map(([k]) => k));

    for (const [col, val] of effectiveChanged) {
      const recorded = embeddedColHlcs?.[col];
      const stamp = isValidHlcStamp(recorded) ? recorded : op.hlc;
      if (!fenceAdvanced && deleteHlc && compareHlc(stamp, deleteHlc) <= 0) {
        continue;
      }
      const prevHlc = colHlcs[col];
      if (fenceAdvanced || winsLww(stamp, val, prevHlc, envelope[col])) {
        colHlcs[col] = stamp;
        delete colHlcs[UNTRACKED_PREFIX + col];
        envelope[col] = val;
      }
    }

    for (const [col, val] of envelopeEntries) {
      if (changedSet.has(col)) continue;
      const embeddedStamp = embeddedColHlcs?.[col];
      if (isValidHlcStamp(embeddedStamp)) {
        if (!fenceAdvanced && deleteHlc && compareHlc(embeddedStamp, deleteHlc) <= 0) {
          continue;
        }
        if (winsLww(embeddedStamp, val, colHlcs[col], envelope[col])) {
          colHlcs[col] = embeddedStamp;
          delete colHlcs[UNTRACKED_PREFIX + col];
          envelope[col] = val;
        }
        continue;
      }
      if (col in colHlcs) continue;
      if (!fenceAdvanced && deleteHlc && compareHlc(op.hlc, deleteHlc) <= 0) {
        continue;
      }
      const uKey = UNTRACKED_PREFIX + col;
      if (winsLww(op.hlc, val, colHlcs[uKey], envelope[col])) {
        colHlcs[uKey] = op.hlc;
        envelope[col] = val;
      }
    }
  }

  let maxHlc = current ? (compareHlc(op.hlc, current.hlc) > 0 ? op.hlc : current.hlc) : op.hlc;
  let maxLiveColHlc: HlcStamp | null = null;
  for (const [key, stamp] of Object.entries(colHlcs)) {
    if (compareHlc(stamp, maxHlc) > 0) maxHlc = stamp;
    if (key !== DELETED_KEY) {
      if (!maxLiveColHlc || compareHlc(stamp, maxLiveColHlc) > 0) {
        maxLiveColHlc = stamp;
      }
    }
  }

  const finalDeleteHlc = colHlcs[DELETED_KEY] ?? null;
  const deleted =
    finalDeleteHlc !== null &&
    (maxLiveColHlc === null || compareHlc(finalDeleteHlc, maxLiveColHlc) >= 0);

  if (deleted) {
    for (const k of Object.keys(envelope)) delete envelope[k];
  }

  const nextState: EntitySyncState = {
    hlc: maxHlc,
    fence: Math.max(currentFence, incomingFence),
    deleted,
    colHlcs,
    envelope,
  };

  return { state: nextState, applied: !current || current.hlc !== nextState.hlc || current.fence !== nextState.fence || current.deleted !== nextState.deleted || stableJson(current.colHlcs) !== stableJson(colHlcs) || stableJson(current.envelope) !== stableJson(envelope) };
}

const answerFields = ["answer_revision_id", "answer", "answered_by", "promoted_decision_id", "updated_at_secs", "answer_selection"];
const holdFields = ["status", "assignee", "fence", "expires_at_secs", "claim_protocol"];

function fieldStamp(state: EntitySyncState, key: string): HlcStamp | undefined {
  return state.colHlcs[key] ?? state.colHlcs[UNTRACKED_PREFIX + key];
}

// A resolution can observe only the revisions already known to its author.
// Unseen immutable rows leave the question unresolved again on a receiving host.
function checkSelection(op: SyncOp): boolean {
  const input = { ...op.envelope, ...op.changedCols };
  if (input["answer_selection"] == null) return true;
  const selection = record(input["answer_selection"]);
  if (!selection || Object.keys(selection).length !== 4) return false;
  const { from, from_hlc, seen, answer_hlc } = selection;
  return (from === null || isValidSha256Hex(from)) && isValidHlcStamp(from_hlc) &&
    isValidHlcStamp(answer_hlc) && isValidSha256Hex(input["answer_revision_id"]) &&
    Array.isArray(seen) && seen.length > 0 && seen.length <= 64 &&
    seen.every((id, i) => isValidSha256Hex(id) && (i === 0 || id > seen[i - 1])) &&
    seen.includes(input["answer_revision_id"]) && (from === null || seen.includes(from)) &&
    Object.hasOwn(input, "answer") && Object.hasOwn(input, "answered_by");
}

function expectedSelection(current: EntitySyncState, op: SyncOp): boolean {
  const input = { ...op.envelope, ...op.changedCols };
  const selection = record(input["answer_selection"]);
  if (!selection) return true;
  const previous = fieldStamp(current, "answer") ?? current.hlc;
  const version = record(op.envelope["_col_hlcs"])?.["answer"] ?? op.hlc;
  if (previous === version) {
    return answerFields.every(key => stableJson(current.envelope[key]) === stableJson(input[key]));
  }
  return !current.deleted && selection["from_hlc"] === previous &&
    (current.envelope["answer_revision_id"] ?? null) === selection["from"];
}

// spec[impl forum.migrate.older-devices]
// The answer, author and optional decision form a single register. A legacy
// writer omits the link on an answer that it did not keep as a decision.
function selectAnswer(current: EntitySyncState | null, op: SyncOp, next: EntitySyncState): void {
  const input = { ...op.envelope, ...op.changedCols };
  const clocks = op.envelope["_col_hlcs"] as Record<string, string> | undefined;
  const previous = current && !current.deleted && Object.hasOwn(current.envelope, "answer") ? current : null;
  const priorStamp = previous && (fieldStamp(previous, "answer") ?? previous.hlc);
  const stamp = clocks?.["answer"] ?? op.hlc;
  const tombstone = next.colHlcs[DELETED_KEY];
  const offered = Object.hasOwn(input, "answer") && (!tombstone || stamp > tombstone);
  if (!offered && !previous) return;
  const values = (env: Record<string, unknown>) => answerFields.map(key => env[key] ?? null);
  const take = offered && (!previous || !priorStamp || stamp > priorStamp ||
    (stamp === priorStamp && stableJson(values(input)) > stableJson(values(previous.envelope))));
  const source = take ? input : previous!.envelope;
  const version = take ? stamp : priorStamp!;
  if (tombstone && version <= tombstone) return;
  for (const field of answerFields) {
    delete next.colHlcs[UNTRACKED_PREFIX + field];
    next.colHlcs[field] = version;
    const sourceStamp = take ? clocks?.[field] : fieldStamp(previous!, field);
    // A legacy merged row can link a winning answer to an older decision.
    const unrelated = (field === "answer_revision_id" || field === "promoted_decision_id" || field === "answer_selection") &&
      sourceStamp !== undefined && sourceStamp !== version;
    next.envelope[field] = unrelated ? null : source[field] ?? null;
  }
}

// Keep the generic v1 merge available for its byte fixture. The Forum schema
// additionally defines which fields a claim or an answer can change together.
// spec[impl forum.hold.stale-fence]
export function mergeSyncOp(current: EntitySyncState | null, op: SyncOp): MergeEntityResult {
  if (op.namespace !== "plugin:forum" || op.op !== "upsert" ||
      (op.table !== "questions" && op.table !== "tasks") ||
      (current && (op.fence ?? 0) < current.fence)) {
    return mergeEntityEnvelope(current, op);
  }
  let merged: MergeEntityResult;
  if (op.table === "questions") {
    if (current && !expectedSelection(current, op)) return { state: current, applied: false };
    merged = mergeEntityEnvelope(current, op);
    if (!merged.state.deleted) selectAnswer(current, op, merged.state);
  } else {
    const input = { ...op.envelope, ...op.changedCols };
    const fence = op.fence ?? 0;
    const released = input["status"] === "ready" || input["status"] === "done";
    if (released) input["assignee"] = null;
    if (current && !current.deleted && current.fence === fence &&
        current.envelope["fence"] === fence &&
        holdFields.some(field => Object.hasOwn(input, field) &&
          stableJson(input[field]) !== stableJson(current.envelope[field]))) {
      // Two offline holders advanced from the same base. The first commit owns
      // this fence. A sparse independent metadata edit can be retried.
      return { state: current, applied: false };
    }
    const adjusted = released ? { ...op, changedCols: { ...op.changedCols, assignee: null } } : op;
    merged = mergeEntityEnvelope(current, adjusted);
    if (current && !current.deleted && fence > current.fence && !merged.state.deleted) {
      const ordinary = mergeEntityEnvelope(current, { ...op, fence: current.fence }).state;
      const next = merged.state;
      for (const key of Object.keys(next.envelope)) {
        if (holdFields.includes(key)) continue;
        for (const clock of [key, UNTRACKED_PREFIX + key]) {
          if (ordinary.colHlcs[clock]) next.colHlcs[clock] = ordinary.colHlcs[clock];
          else delete next.colHlcs[clock];
        }
        if (Object.hasOwn(ordinary.envelope, key)) next.envelope[key] = ordinary.envelope[key];
        else delete next.envelope[key];
      }
      for (const key of holdFields) {
        if (!Object.hasOwn(input, key)) continue;
        next.envelope[key] = input[key];
        next.colHlcs[key] = op.hlc;
        delete next.colHlcs[UNTRACKED_PREFIX + key];
      }
    }
  }
  return { state: merged.state, applied: !current || !sameStoredSyncState(current, merged.state) };
}

/** Compare explicitly authored values after applying exactly the storage privacy policy. */
export function syncOutcome(op: SyncOp, merged: MergeEntityResult, serverSeq: number): SyncOpOutcome {
  const { state } = merged;
  const fields = blankStoredSessionEnvelope(op, op.changedCols) ?? op.changedCols;
  const delivered = op.op === "delete" ? state.deleted : !state.deleted &&
    (op.namespace !== "plugin:forum" || op.table !== "questions" || expectedSelection(state, op)) &&
    Object.entries(fields).every(([key, value]) => key === "_col_hlcs" ||
      (Object.hasOwn(state.envelope, key) && stableJson(state.envelope[key]) === stableJson(value)));
  const status = merged.reason === "stale_fence" ? "stale_fence" : !delivered ? "superseded" :
    merged.applied ? "applied" : "identical";
  return { localSeq: op.localSeq, status, serverSeq, fence: state.fence };
}

export interface NamespaceTokenBucket {
  readonly tokens: number;
  readonly lastRefillMs: number;
}

export function stepNamespaceTokenBucket(
  bucket: NamespaceTokenBucket | undefined,
  cost: number,
  nowMs: number,
): { readonly allowed: boolean; readonly bucket: NamespaceTokenBucket } {
  const safeCost = Math.max(0, cost);
  const initialTokens = bucket ? bucket.tokens : SYNC_NAMESPACE_BURST;
  const lastMs = bucket ? bucket.lastRefillMs : nowMs;
  const elapsedMs = Math.max(0, nowMs - lastMs);
  const refilled = Math.min(
    SYNC_NAMESPACE_BURST,
    initialTokens + (elapsedMs * SYNC_NAMESPACE_SUSTAINED_PER_MIN) / 60_000,
  );
  if (safeCost > refilled) {
    return {
      allowed: false,
      bucket: { tokens: refilled, lastRefillMs: nowMs },
    };
  }
  return {
    allowed: true,
    bucket: { tokens: refilled - safeCost, lastRefillMs: nowMs },
  };
}

export interface SyncQuotaCounters {
  readonly monthlyBlobPuts: number;
  readonly d1Bytes: number;
  readonly monthlyWriteOps: number;
  readonly quotaPeriodYm: string;
  readonly r2Bytes: number;
}

export function formatQuotaPeriodYm(nowMs: number): string {
  const d = new Date(Math.max(0, nowMs));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function rollQuotaPeriod(
  counters: SyncQuotaCounters,
  nowMs: number,
): SyncQuotaCounters {
  const ym = formatQuotaPeriodYm(nowMs);
  if (counters.quotaPeriodYm === ym) return counters;
  return {
    ...counters,
    monthlyWriteOps: 0,
    monthlyBlobPuts: 0,
    quotaPeriodYm: ym,
  };
}

export function toUserSyncQuota(
  counters: SyncQuotaCounters,
  rateLimited: boolean,
): UserSyncQuota {
  return {
    d1Bytes: Math.max(0, counters.d1Bytes),
    d1MaxBytes: SYNC_D1_MAX_BYTES,
    r2Bytes: Math.max(0, counters.r2Bytes),
    r2MaxBytes: SYNC_R2_MAX_BYTES,
    monthlyWriteOps: Math.max(0, counters.monthlyWriteOps),
    maxMonthlyWriteOps: SYNC_MAX_MONTHLY_WRITE_OPS,
    monthlyBlobPuts: Math.max(0, counters.monthlyBlobPuts),
    maxMonthlyBlobPuts: SYNC_MAX_MONTHLY_BLOB_PUTS,
    rateLimited,
  };
}

export function evaluateSyncPushQuota(opts: {
  readonly counters: SyncQuotaCounters;
  readonly buckets: Readonly<Record<string, NamespaceTokenBucket>>;
  readonly opsByNamespace: Readonly<Record<SyncNamespace, number>>;
  readonly totalWriteOps: number;
  readonly deltaD1Bytes: number;
  readonly nowMs: number;
}): {
  readonly allowed: boolean;
  readonly rateLimited: boolean;
  readonly nextCounters: SyncQuotaCounters;
  readonly nextBuckets: Record<string, NamespaceTokenBucket>;
  readonly quota: UserSyncQuota;
} {
  const rolled = rollQuotaPeriod(opts.counters, opts.nowMs);
  const candidateBuckets: Record<string, NamespaceTokenBucket> = {
    ...opts.buckets,
  };

  for (const [ns, count] of Object.entries(opts.opsByNamespace)) {
    if (count <= 0) continue;
    const stepped = stepNamespaceTokenBucket(
      candidateBuckets[ns],
      count,
      opts.nowMs,
    );
    candidateBuckets[ns] = stepped.bucket;
    if (!stepped.allowed) {
      return {
        allowed: false,
        rateLimited: true,
        nextCounters: rolled,
        nextBuckets: {
          ...opts.buckets,
          [ns]: stepped.bucket,
        },
        quota: toUserSyncQuota(rolled, true),
      };
    }
  }

  const nextWriteOps = rolled.monthlyWriteOps + Math.max(0, opts.totalWriteOps);
  const nextD1Bytes = Math.max(0, rolled.d1Bytes + opts.deltaD1Bytes);

  if (
    nextWriteOps > SYNC_MAX_MONTHLY_WRITE_OPS ||
    (opts.deltaD1Bytes > 0 && nextD1Bytes > SYNC_D1_MAX_BYTES)
  ) {
    return {
      allowed: false,
      rateLimited: false,
      nextCounters: rolled,
      nextBuckets: { ...opts.buckets },
      quota: toUserSyncQuota(rolled, false),
    };
  }

  const nextCounters: SyncQuotaCounters = {
    ...rolled,
    d1Bytes: nextD1Bytes,
    monthlyWriteOps: nextWriteOps,
  };
  return {
    allowed: true,
    rateLimited: false,
    nextCounters,
    nextBuckets: candidateBuckets,
    quota: toUserSyncQuota(nextCounters, false),
  };
}

export function evaluateBlobPutQuota(opts: {
  readonly counters: SyncQuotaCounters;
  readonly blobBytes: number;
  readonly deduplicated: boolean;
  readonly nowMs: number;
}): {
  readonly allowed: boolean;
  readonly nextCounters: SyncQuotaCounters;
  readonly quota: UserSyncQuota;
} {
  const rolled = rollQuotaPeriod(opts.counters, opts.nowMs);
  if (opts.deduplicated) {
    return {
      allowed: true,
      nextCounters: rolled,
      quota: toUserSyncQuota(rolled, false),
    };
  }
  const nextPuts = rolled.monthlyBlobPuts + 1;
  const nextR2Bytes = rolled.r2Bytes + Math.max(0, opts.blobBytes);
  if (nextPuts > SYNC_MAX_MONTHLY_BLOB_PUTS || nextR2Bytes > SYNC_R2_MAX_BYTES) {
    return {
      allowed: false,
      nextCounters: rolled,
      quota: toUserSyncQuota(rolled, false),
    };
  }
  const nextCounters: SyncQuotaCounters = {
    ...rolled,
    r2Bytes: nextR2Bytes,
    monthlyBlobPuts: nextPuts,
  };
  return {
    allowed: true,
    nextCounters,
    quota: toUserSyncQuota(nextCounters, false),
  };
}

export interface DeviceCursorState {
  readonly deviceId: string;
  readonly ackedSeq: number;
  readonly updatedAtMs: number;
}

export function computeWatermarkSeq(
  cursors: readonly DeviceCursorState[],
  headSeq: number,
  nowMs: number,
  ttlMs: number = SYNC_OFFLINE_WATERMARK_TTL_MS,
): number {
  const safeHead = Math.max(0, Math.trunc(headSeq));
  let minAcked = Infinity;
  let activeCount = 0;
  for (const c of cursors) {
    if (nowMs - c.updatedAtMs <= ttlMs) {
      activeCount++;
      const ack = Math.max(0, Math.min(safeHead, Math.trunc(c.ackedSeq)));
      if (ack < minAcked) minAcked = ack;
    }
  }
  return activeCount === 0 ? safeHead : minAcked;
}
