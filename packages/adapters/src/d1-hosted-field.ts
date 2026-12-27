// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  parseFieldDelete, parseHostedBoards,
  type FieldDelete, type HostedBoard,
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

export async function hasFieldArchive(db: D1DatabaseLike, accountId: string): Promise<boolean> {
  return Boolean(await db.prepare("SELECT 1 FROM hosted_field_boards WHERE account_id = ? AND entries IS NOT NULL LIMIT 1")
    .bind(accountId).first());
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
