// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { deleteHostedBoard, listHostedBoards } from "@vaportown/adapters";
import { parseFieldDelete, type UserRecord, type ClockPort } from "@vaportown/contracts";
import type { WorkerEnv } from "../worker";
import { createFixedWindowLimiter } from "./request-guards";
import { readLimitedBody } from "./user-pool-do";

const boardRequests = createFixedWindowLimiter(60, 60_000);

interface Owner {
  readonly user: UserRecord;
  readonly sessionId: string;
  readonly clock: ClockPort;
}

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const error = (status: number, code: string, message: string) => reply({ ok: false, error: { code, message } }, status);
const unavailable = () => error(503, "UNAVAILABLE", "Vapor couldn’t open the archive. Refresh before trying again.");
const changed = () => error(409, "CONFLICT", "This copy changed on another device. Refresh to see the latest version.");
const expired = () => error(401, "UNAUTHORIZED", "Sign in again to open your boards.");

// spec[impl field.boards.local]
// Preserve the owner's export and deletion rights without accepting new content.
export async function fieldArchive(request: Request, env: WorkerEnv, owner: Owner): Promise<Response> {
  if (!env.DB) return unavailable();
  const { sessionId, clock } = owner;
  const userId = owner.user.id;
  const scope = () => ({ accountId: userId, sessionId, nowMs: clock.nowMs() });
  if (!boardRequests.allow(userId, clock.nowMs())) {
    return error(429, "RATE_LIMIT", "Too many requests. Wait a minute, then try again.");
  }
  try {
    if (request.method === "GET") {
      const boards = await listHostedBoards(env.DB, scope());
      return boards ? reply({ ok: true, userId, boards }) : expired();
    }
    if (request.method !== "DELETE") return error(405, "METHOD", "Choose download or delete.");
    const bytes = await readLimitedBody(request, 1024);
    if (!bytes) return error(413, "TOO_LARGE", "Choose one board to delete.");
    let body: unknown;
    try {
      body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch {
      return error(400, "INVALID_JSON", "Choose a saved board to delete.");
    }
    const remove = parseFieldDelete(body);
    if (!remove) return error(400, "INVALID_BOARD", "Choose a saved board to delete.");
    const result = await deleteHostedBoard(env.DB, scope(), remove);
    if (result === "unauthorized") return expired();
    return result === "deleted" ? reply({ ok: true, userId }) : changed();
  } catch {
    return unavailable();
  }
}
