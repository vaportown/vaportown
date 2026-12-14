// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { copyTenantPage, verifyTenantCopy, type TenantCopyCheckpoint } from "../../packages/adapters/src/tenant-copy.ts";
import { parseSeeds } from "../support/dst-seeds.ts";
import { tenant, seed, pass } from "../support/tenant-copy.ts";

it("resumes durable pages after interruption, response loss, and operator restart", async () => {
  for (const n of parseSeeds(10)) {
    const a = tenant(), b = tenant();
    try {
      await seed(a);
      const version = a.raw.prepare("SELECT total_changes() n").get()!.n;
      const input = pass(a.db,b.db,"seed-"+n,{pageSize: 1 + n%3});
      let page: TenantCopyCheckpoint | undefined;
      let lost = 0, aborted = 0;
      for (let step=0; step<300 && page?.phase !== "verified"; step++) {
        b.gate.before = () => {
          if ((step + n) % 11 === 1) { aborted++; throw Error("before commit"); }
        };
        b.gate.after = () => {
          if ((step * 3 + n) % 13 === 1) { lost++; throw Error("lost response"); }
        };
        try {
          const next = await copyTenantPage(input, (step+n)%5 ? page : undefined);
          assert.ok(next.revision > (page?.revision ?? 0));
          page = next;
        } catch (e) {
          assert.match(String(e),/before commit|lost response/, "seed " + n);
        }
        assert.equal(a.raw.prepare("SELECT total_changes() n").get()!.n,version);
        if (page?.phase !== "verified") assert.equal(page?.receipt,undefined);
      }
      assert.ok(lost && aborted && page?.receipt, "seed " + n);
      await verifyTenantCopy(input,page.receipt);
      assert.equal(a.raw.prepare("SELECT total_changes() n").get()!.n,version);
    } finally { a.close(); b.close(); }
  }
});
