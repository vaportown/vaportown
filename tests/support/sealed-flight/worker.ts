// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  SealedGroupError, SealedGroups, type Advertisement, type GroupDevice,
  type SealedBucket, type SealedStorage,
} from "@vaportown/adapters";
import { serveSealedPilot } from "../../../apps/web/src/server/sealed-pilot.ts";

type Control =
  | {cmd: "pair"; devices: GroupDevice[]; genesis: string; join: string; joined: string;
      ads: [Advertisement, Advertisement]; cutoff: string}
  | {cmd: "rotate" | "remove"; record: string}
  | {cmd: "history"; group: string; epoch: string; root: string}
  | {cmd: "stats"};
interface Bucket extends SealedBucket {
  list(opts: {prefix: string}): Promise<{objects: {key: string; size: number}[]}>;
}
interface Route {
  id: string; path: string; sent: number; received: number; status: number; shouldDrop: boolean;
}
type Usage = {
  statements: number; rowsRead: number; rowsWritten: number;
  "r2-read": number; "r2-write": number; "r2-delete": number;
};

// Workerd exposes row counts after consuming the cursor. Count the application's
// calls and exclude the fixture's final queries against the bucket and catalog.
function measured(storage: SealedStorage, usage: Usage): SealedStorage {
  return {
    transactionSync: (apply) => storage.transactionSync(apply),
    sql: {exec(sql, ...bindings) {
      const cursor = storage.sql.exec(sql, ...bindings);
      const data = cursor.toArray();
      const {rowsRead, rowsWritten} = cursor as typeof cursor & {rowsRead: number; rowsWritten: number};
      check(Number.isSafeInteger(rowsRead) && Number.isSafeInteger(rowsWritten), "SQL counters");
      usage.statements++;
      usage.rowsRead += rowsRead;
      usage.rowsWritten += rowsWritten;
      return {toArray: () => data};
    }},
  };
}

function check(ok: unknown, detail: string): asserts ok {
  if (!ok) throw new Error(detail);
}

const accountId = "fixture";
const actor = (deviceId: string) => ({accountId, deviceId, generation: "paired"});

// Only the test process sets pairings, clock, and fault schedule.
// Both synthetic devices use the same pilot routes as the signed journal.
export class Flight {
  private live: GroupDevice[] = [];
  private readonly policy = {accountId, activeDevices: () => this.live};
  private groups: SealedGroups;
  private history?: {group: string; epoch: string; root: string};
  private traces: Route[] = [];
  private counts = {puts: 0, gets: 0, reservations: [] as number[], journalPulls: 0, journalPushes: 0, lostPush: false};
  private usage: Usage = {
    statements: 0, rowsRead: 0, rowsWritten: 0, "r2-read": 0, "r2-write": 0, "r2-delete": 0,
  };
  private storage: SealedStorage;

  constructor(private raw: SealedStorage, private bucket: Bucket,
    private verifier: WebAssembly.Module, private controlId: string) {
    this.storage = measured(raw, this.usage);
    this.groups = new SealedGroups(this.storage, verifier, this.policy);
  }

  private control(input: Control) {
    const owner = actor("desktop"), phone = actor("phone");
    switch (input.cmd) {
      case "pair": {
        check(this.live.length === 0, "expected empty roster");
        this.live = input.devices;
        this.groups.advance(owner, {record: input.genesis});
        const joined = this.groups.advance(owner, {record: input.join});
        check(joined.head === input.joined && joined.authors.length === 2, "join");
        const prior = this.groups.read(phone).head;
        let refused = 0;
        for (const advertisements of [
          input.ads.slice(0, 1),
          [input.ads[0], {...input.ads[1], capability: "older-version"}] as Advertisement[],
        ]) {
          try { this.groups.advance(owner, {record: input.cutoff, advertisements}); }
          catch (error) {
            if (!(error instanceof SealedGroupError && ["invalid", "denied"].includes(error.code))) throw error;
            refused++;
          }
        }
        check(refused === 2 && this.groups.read(phone).head === prior, "incomplete cutoff");
        const grant = this.groups.advance(owner, {record: input.cutoff, advertisements: input.ads});
        return {refused, legacyOff: grant.legacyOff, head: grant.head};
      }
      case "rotate": {
        const grant = this.groups.advance(owner, {record: input.record});
        check(grant.authors.length === 2 && this.groups.read(phone).head === grant.head, "rotation");
        return {head: grant.head, epoch: grant.epoch};
      }
      case "history":
        this.history = {group: input.group, epoch: input.epoch, root: input.root};
        return {allowed: true};
      case "remove": {
        // Keep both registrations. The signed removal must revoke access on its own.
        const grant = this.groups.advance(owner, {record: input.record});
        let denied = false;
        try { this.groups.read(phone); }
        catch (error) { denied = error instanceof SealedGroupError && error.code === "denied"; }
        const cold = new SealedGroups(this.storage, this.verifier, this.policy).read(owner);
        check(denied && cold.head === grant.head && grant.authors.length === 1, "removal");
        return {head: cold.head, denied, freezes: cold.freezes};
      }
      case "stats":
        return this.stats();
      default:
        throw new Error("Unexpected control operation");
    }
  }

  private async stats() {
    const {objects} = await this.bucket.list({prefix: "users/fixture/sealed/"});
    const rows = (sql: string) => this.raw.sql.exec(sql).toArray();
    const packets = rows("SELECT packet FROM sj_item ORDER BY seq").map((row) => String(row.packet));
    const owner = rows("SELECT bytes,staged FROM sf_owner WHERE slot=1")[0]!;
    const fields = rows("SELECT count(*) AS n FROM sf_field_pin")[0]!.n;
    const history = rows("SELECT seq,bytes FROM sj_head WHERE slot=1")[0]!;
    check(history.seq === packets.length && history.bytes === packets.join("").length, "journal accounting");
    const objectBytes = objects.reduce((n, obj) => n + obj.size, 0);
    check(owner.staged === 0 && owner.bytes === objectBytes, "bucket accounting");
    const physical = new Map(objects.map((object) => [object.key, object.size]));
    const committed = rows("SELECT id,hash,bytes,ready FROM sf_object");
    check(committed.length === objects.length && committed.every((obj) =>
      obj.ready === 1 && physical.get(`users/fixture/sealed/${obj.id}/${obj.hash}`) === obj.bytes), "R2 catalog");
    const links = rows(`SELECT p.id FROM sf_field_pin p JOIN sf_transfer t ON t.id=p.id
      JOIN sj_item i ON i.digest=p.holder WHERE t.state='committed' AND t.root IN
      (SELECT value FROM json_each(i.packet,'$.field.blob_refs'))`);
    check(links.length === fields, "pinned attachment");
    return {
      inspected: JSON.stringify([packets, [...physical.keys()]]),
      objects: objects.length, objectBytes, fields, history, versions: rows("SELECT version FROM sg_tip")[0]!.version,
      opaqueRoutes: packets.map((s) => {
        const {field} = JSON.parse(s);
        return field.table_name + "." + field.col_name;
      }),
      ...this.counts, traces: this.traces, usage: this.usage,
    };
  }

  async fetch(request: Request) {
    if (new URL(request.url).pathname === "/control" && request.headers.get("x-fixture") === this.controlId) {
      return Response.json(await this.control(await request.json()));
    }
    const bearer = request.headers.get("authorization");
    const token = (digit: string) => "Bearer vpt_" + digit.repeat(64);
    const id = bearer === token("0") ? "desktop" : bearer === token("1") ? "phone" : null;
    if (!id) return Response.json({error: "denied"}, {status: 403});
    const path = new URL(request.url).pathname.replace("/api/relay/v2/sealed/", "");
    const counts = this.counts;
    const response = await serveSealedPilot(request, {
      storage: this.storage, bucket: this.bucket, groups: this.groups, actor: actor(id), nowMs: () => 100,
      maxStoredBytes: 100_000_000, maxStagedBytes: 100_000_000,
      authorize: () => this.live.some((m) => m.deviceId === id && m.generation === "paired"),
      fits: (bytes) => bytes <= 4_000_000,
      historyAllowed: (group, epoch, root) => group === this.history?.group
        && epoch === this.history.epoch && root === this.history.root,
      charge: (req) => {
        if (req.operation === "r2-read" || req.operation === "r2-write" || req.operation === "r2-delete") {
          this.usage[req.operation] += req.operations;
        }
        if (req.operation === "reserve") counts.reservations.push(req.operations);
        if (req.operation === "items-pull") counts.journalPulls++;
        if (req.operation === "items-push") counts.journalPushes++;
        if (req.operation === "put" && ++counts.puts === 8) return false;
        if (req.operation === "get" && ++counts.gets === 10) return false;
        return true;
      },
    });
    const shouldDrop = !counts.lostPush && id === "desktop" && path === "items/push" && response.status === 200;
    if (response.status >= 500) console.error("Unexpected relay reply", path, response.status);
    const sent = Number(request.headers.get("content-length") ?? 0);
    const received = (await response.clone().arrayBuffer()).byteLength;
    this.traces.push({id, path, status: response.status, sent, received, shouldDrop});
    if (shouldDrop || response.status === 429) {
      // The next request must reload group authority from persisted records.
      this.groups = new SealedGroups(this.storage, this.verifier, this.policy);
    }
    if (shouldDrop) {
      counts.lostPush = true;
      return Response.json({error: "simulated lost receipt"}, {status: 503});
    }
    return response;
  }
}

interface AccountBinding {
  idFromName(name: string): unknown;
  get(id: unknown): {fetch(request: Request): Promise<Response>};
}

export default {
  fetch(request: Request, env: {ACCOUNT: AccountBinding}) {
    return env.ACCOUNT.get(env.ACCOUNT.idFromName(accountId)).fetch(request);
  },
};
