// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  SealedFileError, SealedFileStore, SealedGroupError, SealedJournal,
  type GroupActor, type SealedBucket, type SealedCharge, type SealedGroups, type SealedStorage,
} from "@vaportown/adapters";
import { readSealedMetadata, RequestError, sealedFailure, serveSealedFiles } from "./sealed-files";

export type PilotCharge = SealedCharge | {
  operation: "items-push" | "items-pull"; operations: number; bytes: number;
};

export interface SealedPilot {
  readonly storage: SealedStorage;
  readonly bucket: SealedBucket;
  readonly groups: SealedGroups;
  readonly actor: GroupActor;
  readonly maxStoredBytes: number;
  readonly maxStagedBytes: number;
  nowMs(): number;
  authorize(): boolean;
  charge(request: PilotCharge): boolean;
  fits(totalJournalBytes: number): boolean;
  historyAllowed?(group: string, epoch: string, root: string): boolean;
}

const prefix = "/api/relay/v2/sealed/";
const headers = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"};

/** For the separately compiled, authenticated actor only. Never accept a
 * device registration, group verifier, or policy callback via this API. */
export async function serveSealedPilot(request: Request, pilot: SealedPilot): Promise<Response> {
  try {
    const url = new URL(request.url);
    if (!url.pathname.startsWith(prefix) || url.search || url.hash) throw new RequestError(404);
    if (request.method !== "POST") throw new RequestError(405);
    if (request.headers.has("origin") || request.headers.has("content-encoding")) throw new RequestError(403);
    const membership = () => {
      try { return pilot.groups.read(pilot.actor); }
      catch (cause) {
        if (cause instanceof SealedGroupError && cause.code === "denied") throw new SealedFileError("denied");
        throw cause;
      }
    };
    // spec[impl sync.sealed.companion-cutover]
    const current = () => {
      if (pilot.authorize() !== true) throw new SealedFileError("denied");
      const grant = membership();
      if (grant.legacyOff !== true || grant.groupId !== request.headers.get("x-vapor-group")
        || grant.head !== request.headers.get("x-vapor-head")
        || grant.author !== request.headers.get("x-vapor-author")
        || grant.generation !== pilot.actor.generation) throw new SealedFileError("denied");
      return grant;
    };
    const member = current();
    const files = new SealedFileStore(pilot.storage, pilot.bucket, {
      ...pilot.actor, groupId: member.groupId, epoch: member.epoch,
      maxStoredBytes: pilot.maxStoredBytes, maxStagedBytes: pilot.maxStagedBytes,
      nowMs: () => pilot.nowMs(), charge: (request) => pilot.charge(request),
      authorize: (actor) => {
        const fresh = current();
        return actor.groupId === fresh.groupId && actor.epoch === fresh.epoch
          && actor.generation === fresh.generation && actor.deviceId === pilot.actor.deviceId
          && actor.accountId === pilot.actor.accountId;
      },
      historyAllowed: (_, old) => pilot.historyAllowed?.(old.groupId, old.epoch, old.root) === true,
    });
    const path = url.pathname.slice(prefix.length);
    if (path.startsWith("files/")) return await serveSealedFiles(request, files);
    if (path !== "items/pull" && path !== "items/push") throw new RequestError(404);
    if (!/^application\/json(?:; *charset=utf-8)?$/i.test(request.headers.get("content-type") ?? "")) {
      throw new RequestError(415);
    }
    const push = path === "items/push";
    const {payload: body, bytes} = await readSealedMetadata(request, push ? 512 * 1024 : 256);
    const operations = push ? (Array.isArray(body.items) ? body.items.length : 0) : body.limit;
    if (typeof operations !== "number" || !Number.isInteger(operations) || operations < 1 || operations > 40) {
      throw new RequestError();
    }
    if (pilot.charge({operation: push ? "items-push" : "items-pull", operations, bytes}) !== true) {
      throw new SealedFileError("quota");
    }
    const journal = new SealedJournal(pilot.storage, files, {
      current, nowMs: () => pilot.nowMs(), fits: (bytes) => pilot.fits(bytes),
    });
    const reply = push ? await journal.push(body) : journal.pull(body);
    return Response.json(reply, {headers});
  } catch (cause) {
    return sealedFailure(cause);
  }
}
