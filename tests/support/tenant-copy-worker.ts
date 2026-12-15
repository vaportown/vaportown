// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Private Miniflare fixture. Every SQL command is fixed within this module.
import type { UserD1DatabasePort as DB } from "@vaportown/contracts";
import type { TenantCopyInput, TenantCopyCheckpoint } from "../../packages/adapters/src/tenant-copy.ts";
import { tenantMove } from "../../packages/adapters/src/tenant-move.ts";
import { guardedTenant, nativeSql, trialWriter, type NativeStorage } from "../../packages/adapters/src/tenant-sql.ts";
import { TenantStateUnavailable } from "../../packages/adapters/src/user-d1-store.ts";
import { R2UserBlobAdapter, type R2BucketLike } from "../../packages/adapters/src/r2-blob-store.ts";
import { storedBlobReferences, validatePluginTableSpec } from "../../packages/domain/src/sync-engine.ts";

interface Env {
  accountId: string;
  databaseId: string;
  TENANT: DB;
  OBJECTS: R2BucketLike;
  TRIAL: { idFromName(name: string): unknown; get(id: unknown): {fetch(req: Request): Promise<Response>} };
}

async function complete(move: ReturnType<typeof tenantMove>) {
  let page: TenantCopyCheckpoint | undefined;
  for (let step = 0; step < 200; step++) {
    page = await move.page(page);
    if (page.receipt) {
      await move.finish(page.receipt,"activate");
      return page.receipt;
    }
  }
  throw Error("Transfer did not complete.");
}

export class Trial {
  private readonly db: DB;
  private readonly env: Env;

  constructor(state: { storage: NativeStorage }, env: Env) {
    this.db = nativeSql(state.storage);
    this.env = env;
  }

  async fetch() {
    const native = this.db;
    const d1 = this.env.TENANT;
    const blobs = new R2UserBlobAdapter(this.env.OBJECTS);
    let proofs = 0;
    const owner = { accountId: this.env.accountId, databaseId: this.env.databaseId };
    let location = owner.databaseId;
    const common = { ...owner, storedBlobReferences, validatePluginTableSpec, native, d1,
      directory: {
        async lookup() { return location; },
        async swap(account: string, prior: string, next: string) {
          if (account !== owner.accountId || location !== prior) throw Error("Stale directory.");
          location = next;
        },
      },
      async verifyBlob(ref: Parameters<TenantCopyInput["verifyBlob"]>[0]) {
        proofs++;
        const obj = await blobs.head(ref.accountId,ref.sha256+"/"+ref.generation);
        return obj?.size === ref.bytes && obj.contentType === ref.mime && obj.sha256 === ref.sha256;
      },
    };
    const generation = "00000000-0000-4000-8000-000000000004";
    const prior = await trialWriter(d1,owner.accountId,owner.databaseId);
    const delayedD1 = prior.prepare("UPDATE _vapor_device_cursors SET acked_seq=acked_seq");
    await delayedD1.run();
    const forward = tenantMove({ ...common, migrationId:generation, fromKey:location });
    const delayed = guardedTenant(native,{...owner,generation,phase:"staging"})
      .prepare("UPDATE _vapor_device_cursors SET acked_seq=0");
    const first = await complete(forward);
    let blocked = false, d1Blocked = false;
    try { await delayed.run(); } catch (error) { blocked = error instanceof TenantStateUnavailable; }
    try { await delayedD1.run(); } catch (error) { d1Blocked = error instanceof TenantStateUnavailable; }
    const active = guardedTenant(native,{...owner,generation,phase:"active"});
    await active.prepare("UPDATE _vapor_device_cursors SET acked_seq=5").run();
    await active.prepare("UPDATE _vapor_blob_state SET hold_until_ms=888 WHERE generation='g1'").run();
    const last = await complete(tenantMove({ ...common, base:first, fromKey:location,
      migrationId:"00000000-0000-4000-8000-000000000005" }));
    return Response.json({ first:first.digest, last:last.digest, blocked, d1Blocked, proofs });
  }
}

export default {
  fetch(request: Request, env: Env) {
    return env.TRIAL.get(env.TRIAL.idFromName("fixture")).fetch(request);
  },
};
