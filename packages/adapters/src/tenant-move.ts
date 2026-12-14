// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Maintenance only. Invoke through the same per-account writer as push,
// upload and cleanup. No HTTP route exposes enrollment or cutover.
import type { UserD1DatabasePort as DB } from "@vaportown/contracts";
import { copyTenantPage, verifyTenantCopy, type TenantCopyInput, type TenantCopyReceipt,
  type TenantCopyCheckpoint } from "./tenant-copy.js";
import { parseTarget, targetKey, type Target } from "./tenant-target.js";
import { guardedTenant, routeArgs, routeMatch, ROUTE_SCHEMA, type Grant } from "./tenant-sql.js";
import { readTenantLedger, TenantStateUnavailable } from "./user-d1-store.js";

export { ROUTE_SCHEMA };

type Phase = Grant["phase"];
type Backend = "native" | "d1";

type Move = Omit<TenantCopyInput, "assertFrozen" | "source" | "target"> & {
  readonly d1: DB;
  readonly native: DB;
  readonly fromKey: string;
  readonly directory: {
    lookup(accountId: string): Promise<string | null>;
    swap(accountId: string, prior: string, next: string): Promise<void>;
  };
};

function requireState(condition: unknown): asserts condition {
  if (!condition) throw new TenantStateUnavailable();
}

// A stale prepared writer carries its original generation. Keep retired
// identifiers on both routes across copies, including a return to D1.
const fresh = "NOT EXISTS (SELECT 1 FROM json_each(_vapor_route.retired) WHERE value=?)";
async function at(db: DB, grant: Grant, proposed?: string) {
  const where = proposed === undefined ? routeMatch : routeMatch + " AND " + fresh;
  const args = routeArgs(grant);
  if (proposed !== undefined) args.push(proposed);
  return !!await db.prepare("SELECT 1 FROM _vapor_route WHERE " + where).bind(...args).first();
}

async function switchPhase(db: DB, prior: Grant | null, next: Grant) {
  await db.prepare(ROUTE_SCHEMA).run();
  if (prior && prior.generation !== next.generation) {
    await db.prepare(`UPDATE _vapor_route SET retired=json_insert(retired,'$[#]',generation),
      generation=?,phase=? WHERE ${routeMatch} AND ${fresh}`)
      .bind(next.generation, next.phase, ...routeArgs(prior), next.generation).run();
  } else if (prior) {
    await db.prepare("UPDATE _vapor_route SET generation=?,phase=? WHERE " + routeMatch)
      .bind(next.generation, next.phase, ...routeArgs(prior)).run();
  } else {
    await db.prepare(`INSERT INTO _vapor_route(slot,account_id,database_id,generation,phase)
      VALUES (1,?,?,?,?) ON CONFLICT(slot) DO NOTHING`).bind(...routeArgs(next)).run();
  }
  // Lost acknowledgements can only resume an identical transition.
  requireState(await at(db, next));
}

/** Use a fresh migration UUID for each pass. Retain the certificate for a
 * later reverse pass. The prior generation cannot adopt either new role. */
export function tenantMove(options: Move) {
  const {accountId,databaseId,migrationId,fromKey,directory} = options;
  const old = parseTarget(fromKey);
  requireState(old ? old.databaseId === databaseId && old.generation !== migrationId &&
    (old.backend === "d1" || old.backend === "native") : fromKey === databaseId);
  requireState(options.d1 !== options.native && migrationId !== databaseId);
  const from: Backend = old?.backend === "native" ? "native" : "d1";
  const to: Backend = from === "native" ? "d1" : "native";
  const original = options[from], copy = options[to];
  const key = (backend: Target["backend"]) => targetKey({backend,generation:migrationId,databaseId});
  // Bind both maintenance states to the original writer. Resuming a move
  // with the source and destination reversed must not unlock the wrong copy.
  const paused = key(from === "d1" ? "paused" : "paused-native");
  const aborting = key(from === "d1" ? "aborting" : "aborting-native");
  const grant = (phase: Phase, generation = migrationId): Grant => ({accountId,databaseId,generation,phase});
  const frozen = grant("frozen"), staging = grant("staging"), active = grant("active");
  const location = () => directory.lookup(accountId);
  const checkPaused = async () => { requireState(await location() === paused); };
  function ports(source: Grant, target: Grant): TenantCopyInput {
    return {
      ...options,
      source: guardedTenant(original, source),
      target: guardedTenant(copy, target),
      async assertFrozen() {
        await checkPaused();
        requireState(await at(original, source) && await at(copy, target));
      },
    };
  }
  async function freezeSource() {
    const prior = grant("active",old?.generation ?? databaseId);
    await switchPhase(original,prior,frozen);
  }
  async function prepare() {
    const current = await location();
    if (current === fromKey) {
      if (old) requireState(options.base && options.base.accountId === accountId &&
        options.base.databaseId === databaseId && options.base.migrationId === old.generation);
      const row = await readTenantLedger(original);
      requireState(row && row.accountId === accountId && row.d1DatabaseId === databaseId);
      // The actor must drain the unguarded D1 writer and install trialWriter
      // before pausing. Creating the grant here cannot fence an older port.
      requireState(await at(original, grant("active", old?.generation ?? databaseId), migrationId));
      if (old) requireState(await at(copy, grant("frozen", old.generation), migrationId));
      else requireState(!await copy.prepare(`SELECT 1 FROM sqlite_master WHERE type='table'
        AND (name GLOB '_vapor_*' OR name GLOB 'p:*') LIMIT 1`).first());
      await directory.swap(accountId, fromKey, paused);
    }
    await checkPaused();
    await freezeSource();
    await switchPhase(copy,old ? grant("frozen", old.generation) : null,staging);
    return ports(frozen, staging);
  }
  return {
    from, to, paused, aborting, destination: key(to),
    async page(previous?: TenantCopyCheckpoint) {
      const input = previous ? ports(frozen,staging) : await prepare();
      return copyTenantPage(input, previous);
    },
    // A bad or incomplete staging copy must not hold a healthy account
    // offline. Fence that copy permanently. No certificate is issued, so
    // another pass cannot trust it as a baseline or flip to it by mistake.
    async abandon() {
      const next = key(from);
      const current = await location();
      if (current === next && await at(original,active)) return next;
      // A late publication and an abort race on this one compare-and-swap.
      // A published destination always requires a verified reverse copy.
      if (current === paused) await directory.swap(accountId,paused,aborting);
      requireState(await location() === aborting);
      await original.prepare(ROUTE_SCHEMA).run();
      if (!await at(original,active)) await freezeSource();
      await copy.prepare(ROUTE_SCHEMA).run();
      if (!await at(copy,frozen)) {
        const prior = await at(copy,active) ? active : await at(copy,staging) ? staging :
          old ? grant("frozen",old.generation) : null;
        await switchPhase(copy,prior,frozen);
      }
      const ledger = await readTenantLedger(original);
      requireState(ledger && ledger.accountId === accountId && ledger.d1DatabaseId === databaseId);
      await switchPhase(original, frozen, active);
      await directory.swap(accountId, aborting, next);
      requireState(await location() === next);
      return next;
    },
    // "resume" brings the original writer back after a verified rehearsal at
    // H. A final pass must use a new generation and reconcile every table.
    async finish(receipt: TenantCopyReceipt, action: "resume" | "activate") {
      requireState(action === "resume" || action === "activate");
      requireState(receipt.accountId === accountId && receipt.databaseId === databaseId &&
        receipt.migrationId === migrationId);
      const selected = action === "resume" ? from : to;
      const next = key(selected);
      if (await location() === next) {
        requireState(await at(options[selected],active));
        return next;
      }
      await checkPaused();
      // Resume an interrupted commit without reopening a write handle on an
      // already sealed copy. Only the directory flip admits the new writer.
      const src = action === "resume" && await at(original,active) ? active : frozen;
      const dst = await at(copy,staging) ? staging : action === "resume" ? frozen : active;
      await verifyTenantCopy(ports(src,dst),receipt);
      if (action === "resume") {
        await switchPhase(copy, staging, frozen);
        await switchPhase(original, frozen, active);
      } else {
        await switchPhase(copy, staging, active);
      }
      await directory.swap(accountId, paused, next);
      requireState(await location() === next);
      return next;
    },
  };
}
