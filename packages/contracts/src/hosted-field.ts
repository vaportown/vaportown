// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export const FIELD_LIMITS = { boards: 10, entries: 200, bytes: 256 * 1024, name: 80 } as const;

export interface FieldRecord {
  readonly kind: "decision" | "note";
  readonly topic: string;
  readonly text: string;
  readonly file: string | null;
  readonly source: string | null;
  /** The local writer's time in Unix seconds. */
  readonly at: number;
}

export interface FieldDelete {
  readonly id: string;
  readonly version: number;
}

export interface FieldSave extends FieldDelete {
  readonly name: string;
  readonly entries: readonly FieldRecord[];
}

export interface HostedBoard extends FieldSave {
  readonly updatedAtMs: number;
}

const utf8 = new TextEncoder();

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function exact(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function line(value: unknown, maxBytes: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxBytes && value.trim() === value
    && !/[\p{Cc}\p{Cs}\u061c\u200e\u200f\u2028-\u202e\u2066-\u206f]/u.test(value)
    && utf8.encode(value).length <= maxBytes;
}

// spec[impl field.excludes.raw-files]
function projectFile(value: unknown): value is string {
  return line(value, 512) && !/^[~-]|[\\:]/.test(value)
    && value.split("/").every(part => part !== "" && part !== "." && part !== ".." && part !== ".git");
}

/** A literal reference. Match the standalone command's restrictions on credentials and queries. */
function reference(value: unknown): value is string {
  if (!line(value, 1024) || !value.startsWith("https://") || /[?@\\\s]/u.test(value)) return false;
  const host = value.slice(8).split(/[\/#]/, 1)[0] ?? "";
  if (!host.includes(".") || !host.split(".").every(part => /^[a-z0-9-]+$/i.test(part)
    && !part.startsWith("-") && !part.endsWith("-"))) return false;
  return URL.canParse(value);
}

function record(row: Record<string, unknown>): FieldRecord | null {
  const { kind, topic, text, file, source, at } = row;
  if ((kind !== "decision" && kind !== "note") || typeof topic !== "string"
    || !/^[a-z0-9][a-z0-9._-]{0,79}$/.test(topic) || !line(text, 2048) || text.startsWith("-")
    || (file !== null && !projectFile(file)) || (source !== null && !reference(source))
    || typeof at !== "number" || !Number.isSafeInteger(at) || at < 0 || at > 8_640_000_000_000) return null;
  return { kind, topic, text, file, source, at };
}

/** Project a local command reply or a downloaded board onto the fields the person can review.
 * Keep the page boundary visible. Never forward a chapter, session, or database identity. */
export function previewField(value: unknown): {
  entries: readonly FieldRecord[]; more: boolean; skipped: number;
} | null {
  if (!object(value) || !Array.isArray(value.entries) || value.entries.length > FIELD_LIMITS.entries
    || typeof value.more !== "boolean" || ("chapters" in value && !Array.isArray(value.chapters))) return null;
  const entries: FieldRecord[] = [];
  for (const row of value.entries) {
    if (!object(row)) return null;
    if (row.kind === "work") continue;
    if (row.kind !== "decision" && row.kind !== "note") return null;
    if (row.ended != null) {
      if (typeof row.ended !== "number" || !Number.isSafeInteger(row.ended) || row.ended < 0) return null;
      continue;
    }
    const source = typeof row.source === "string" && /^ch-[0-9a-f]{32}$/.test(row.source) ? null : row.source;
    const entry = record({ kind: row.kind, topic: row.topic, text: row.text, file: row.file, source, at: row.at });
    if (!entry) return null;
    entries.push(entry);
  }
  return { entries, more: value.more, skipped: value.entries.length - entries.length };
}

function identity(value: Record<string, unknown>): FieldDelete | null {
  const { id, version } = value;
  if (typeof id !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)
    || typeof version !== "number" || !Number.isSafeInteger(version) || version < 0) return null;
  return { id, version };
}

export function parseFieldDelete(value: unknown): FieldDelete | null {
  if (!object(value) || !exact(value, ["id", "version"])) return null;
  const key = identity(value);
  return key && key.version > 0 ? key : null;
}

/** Require the reviewed fields on the wire. Rebuild every object so retries have one representation. */
export function parseFieldSave(value: unknown): FieldSave | null {
  if (!object(value) || !exact(value, ["id", "version", "name", "entries"])) return null;
  const key = identity(value);
  const { name } = value;
  if (!key || key.version === Number.MAX_SAFE_INTEGER || !line(name, FIELD_LIMITS.name * 4)
    || [...name].length > FIELD_LIMITS.name || !Array.isArray(value.entries)
    || !value.entries.length || value.entries.length > FIELD_LIMITS.entries) return null;
  const entries: FieldRecord[] = [];
  const decisions = new Set<string>();
  for (const row of value.entries) {
    if (!object(row) || !exact(row, ["kind", "topic", "text", "file", "source", "at"])) return null;
    const entry = record(row);
    if (!entry) return null;
    if (entry.kind === "decision") {
      if (decisions.has(entry.topic)) return null;
      decisions.add(entry.topic);
    }
    entries.push(entry);
  }
  const save = { ...key, name, entries };
  return utf8.encode(JSON.stringify(save)).length <= FIELD_LIMITS.bytes ? save : null;
}

export function parseHostedBoards(value: unknown): readonly HostedBoard[] | null {
  if (!Array.isArray(value) || value.length > FIELD_LIMITS.boards) return null;
  const boards: HostedBoard[] = [];
  for (const board of value) {
    if (!object(board) || !exact(board, ["id", "version", "name", "entries", "updatedAtMs"])) return null;
    const { id, version, name, entries, updatedAtMs } = board;
    if (typeof updatedAtMs !== "number" || !Number.isSafeInteger(updatedAtMs) || updatedAtMs < 0
      || updatedAtMs > 8_640_000_000_000_000 || typeof version !== "number" || !Number.isSafeInteger(version)
      || version < 1 || boards.some(other => other.id === id)) return null;
    // The byte limit applies to the save that produced this revision.
    const saved = parseFieldSave({ id, name, entries, version: version - 1 });
    if (!saved) return null;
    boards.push({ ...saved, version, updatedAtMs });
  }
  return boards;
}
