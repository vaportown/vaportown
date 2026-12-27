// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  FIELD_LIMITS, parseFieldDelete, parseFieldSave, parseHostedBoards,
  type FieldDelete, type FieldSave, type HostedBoard,
} from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";

interface Scope {
  readonly sessionId: string;
  readonly accountId: string;
  readonly nowMs: number;
}

// spec[impl field.excludes.others+2]
// Derive ownership from the live session in each statement, including the write itself.
const active = "s.id = ? AND s.account_id = ? AND s.revoked_at_ms IS NULL AND s.expires_at_ms > ?";
const owner = `SELECT s.account_id FROM sessions s WHERE ${active}`;
const bind = (scope: Scope) => [scope.sessionId, scope.accountId, scope.nowMs];

export async function listHostedBoards(db: D1DatabaseLike, scope: Scope): Promise<readonly HostedBoard[] | null> {
  // An empty account has one row with no board. An expired session has no rows.
  const { results } = await db.prepare(`SELECT b.id, b.name, b.version, b.updated_at_ms AS updatedAtMs, b.entries
    FROM sessions s LEFT JOIN hosted_field_boards b ON b.account_id = s.account_id AND b.entries IS NOT NULL
    WHERE ${active} ORDER BY b.updated_at_ms DESC, b.id`).bind(...bind(scope))
    .all<Omit<HostedBoard, "entries"> & { entries: string | null }>();
  if (!results.length) return null;
  const boards = parseHostedBoards(results.flatMap(row =>
    row.entries === null ? [] : [{ ...row, entries: JSON.parse(row.entries) }]));
  if (!boards) throw new Error("Invalid stored Field board.");
  return boards;
}

export async function saveHostedBoard(
  db: D1DatabaseLike, scope: Scope, input: FieldSave,
): Promise<HostedBoard | "conflict" | "limit" | "unauthorized"> {
  const save = parseFieldSave(input);
  if (!save) return "conflict";
  const { id, name, version } = save;
  const entries = JSON.stringify(save.entries);
  const write = version === 0
    ? db.prepare(`INSERT INTO hosted_field_boards (account_id, id, name, version, updated_at_ms, entries)
        SELECT s.account_id, ?, ?, 1, ?, ? FROM sessions s WHERE ${active}
        AND (SELECT count(*) FROM hosted_field_boards WHERE account_id = s.account_id AND entries IS NOT NULL) < ?
        ON CONFLICT(account_id, id) DO NOTHING RETURNING id`)
        .bind(id, name, scope.nowMs, entries, ...bind(scope), FIELD_LIMITS.boards)
    : db.prepare(`UPDATE hosted_field_boards SET name = ?, version = version + 1, updated_at_ms = ?, entries = ?
        WHERE account_id = (${owner}) AND id = ? AND version = ? RETURNING id`)
        .bind(name, scope.nowMs, entries, ...bind(scope), id, version);
  if (await write.first()) return { ...save, version: version + 1, updatedAtMs: scope.nowMs };

  // A lost response can leave the requested revision in place. Only that exact revision
  // and content can acknowledge a retry. A deleted UUID cannot reenter the board list.
  const current = await db.prepare(`SELECT b.id, b.name, b.version, b.updated_at_ms AS updatedAtMs, b.entries
    FROM sessions s LEFT JOIN hosted_field_boards b ON b.account_id = s.account_id AND b.id = ?
    WHERE ${active}`).bind(id, ...bind(scope)).first<{
      id: string | null; name: string | null; version: number | null; updatedAtMs: number | null; entries: string | null;
    }>();
  if (!current) return "unauthorized";
  if (current.id === null && version === 0) return "limit";
  if (current.version !== version + 1 || current.name !== name || current.entries !== entries
    || current.updatedAtMs === null) return "conflict";
  return { ...save, version: current.version, updatedAtMs: current.updatedAtMs };
}

export async function deleteHostedBoard(
  db: D1DatabaseLike, scope: Scope, input: FieldDelete,
): Promise<"deleted" | "conflict" | "unauthorized"> {
  const remove = parseFieldDelete(input);
  if (!remove) return "conflict";
  const deleted = await db.prepare(`UPDATE hosted_field_boards
    SET name = NULL, version = NULL, updated_at_ms = NULL, entries = NULL
    WHERE account_id = (${owner}) AND id = ? AND version = ? RETURNING id`)
    .bind(...bind(scope), remove.id, remove.version).first();
  if (deleted) return "deleted";
  return await db.prepare(owner).bind(...bind(scope)).first() ? "conflict" : "unauthorized";
}
