// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { D1ProvisionerPort } from "@vaportown/contracts";
import { createUserD1Store, TenantStateUnavailable } from "./user-d1-store.js";
import { guardedTenant, nativeSql, trialWriter, type NativeStorage } from "./tenant-sql.js";
import { STORAGE_TENANT_ID_RE } from "./storage-report.js";
import { inventory } from "./tenant-copy/schema.js";
import { TenantRateLimit } from "./cf-d1-provisioner.js";

export type { NativeStorage } from "./tenant-sql.js";
export { trialWriter };

export type Target = {
  readonly backend: "native" | "d1" | "paused" | "paused-native" | "aborting" | "aborting-native";
  readonly generation: string;
  readonly databaseId: string;
};

// Keep the original UUID for recovery, quota identity and account deletion.
// A Worker from before the trial refuses the tagged registration as an invalid
// tenant UUID. A paused or damaged registration is never a reason to provision.
export function parseTarget(key: string): Target | null {
  if (!key.startsWith("sql1:")) return null;
  const [, backend, databaseId, generation, ...rest] = key.split(":");
  if (rest.length || !(backend === "native" || backend === "d1" || backend === "paused" ||
      backend === "paused-native" || backend === "aborting" || backend === "aborting-native") ||
      !databaseId || !STORAGE_TENANT_ID_RE.test(databaseId) ||
      !generation || generation === databaseId || !STORAGE_TENANT_ID_RE.test(generation)) throw new TenantStateUnavailable();
  return { backend, databaseId, generation };
}

export function targetKey(route: Target) {
  const key = ["sql1", route.backend, route.databaseId, route.generation].join(":");
  if (!parseTarget(key)) throw new TenantStateUnavailable();
  return key;
}

export function localRoute(storage?: NativeStorage) {
  if (!storage) return null;
  const [table] = storage.sql.exec(`SELECT name FROM sqlite_master WHERE type='table'
    AND (name GLOB '_vapor_*' OR name GLOB 'p:*') ORDER BY name='_vapor_route' DESC LIMIT 1`).toArray();
  if (!table) return null;
  // A partial restore can lose the route while retaining the tenant data.
  // Never reattach the D1 copy or provision another writer in that case.
  if (table.name !== "_vapor_route") throw new TenantStateUnavailable();
  return requiredRoute(storage);
}

function requiredRoute(storage?: NativeStorage) {
  if (!storage) throw new TenantStateUnavailable();
  let row;
  try {
    const rows = storage.sql.exec("SELECT slot,account_id,database_id,generation,phase FROM _vapor_route LIMIT 2").toArray();
    if (rows.length === 1 && rows[0]?.slot === 1) row = rows[0];
  } catch {
    throw new TenantStateUnavailable();
  }
  if (!row || typeof row.account_id !== "string" || !row.account_id || typeof row.database_id !== "string" ||
      typeof row.generation !== "string" || !STORAGE_TENANT_ID_RE.test(row.database_id) ||
      !STORAGE_TENANT_ID_RE.test(row.generation) || row.database_id === row.generation ||
      !(row.phase === "active" || row.phase === "frozen" || row.phase === "staging")) throw new TenantStateUnavailable();
  return { accountId:row.account_id, databaseId:row.database_id, generation:row.generation, phase:row.phase };
}

export function matchesLocalRoute(accountId: string, route: Target | null, storage?: NativeStorage) {
  if (!route) return !localRoute(storage);
  const local = requiredRoute(storage);
  return (route.backend === "native" || route.backend === "d1") &&
    local.accountId === accountId && local.databaseId === route.databaseId &&
    local.generation === route.generation && local.phase === (route.backend === "native" ? "active" : "frozen");
}

// A tagged registration is a completed copy. Running bootstrap DDL here
// would silently replace lost tables with empty ones after a partial restore.
async function copiedStore(db: Parameters<typeof createUserD1Store>[0]) {
  try {
    if (await inventory(db)) return createUserD1Store(db, "verified");
  } catch (error) {
    if (error instanceof TenantRateLimit) throw error;
  }
  throw new TenantStateUnavailable();
}

export async function connectTenant(
  accountId: string,
  key: string | null,
  provisioner: D1ProvisionerPort,
  storage: NativeStorage | undefined,
  trial: boolean,
  charge?: (write:boolean) => boolean,
) {
  const route = key === null ? null : parseTarget(key);
  if (key === "" || (route && !trial) || !matchesLocalRoute(accountId, route, storage)) {
    throw new TenantStateUnavailable();
  }
  if (key === null) return null;
  const databaseId = route ? route.databaseId : key;
  if (route && route.backend === "native") {
    const db = nativeSql(storage!,{accountId,databaseId,generation:route.generation,phase:"active"},charge);
    return {id:databaseId,key,store:await copiedStore(db)};
  }
  const raw = await provisioner.provision(accountId, databaseId).then(result => {
      if (result.databaseId !== databaseId) throw new TenantStateUnavailable();
      return result.db;
    });
  const db = route ? guardedTenant(raw, {
    accountId, databaseId, generation: route.generation, phase: "active",
  }) : trial ? await trialWriter(raw,accountId,databaseId) : raw;
  return { id: databaseId, key, store: route ? await copiedStore(db) : createUserD1Store(db) };
}
