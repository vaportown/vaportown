// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { SealedGroups } from "../../packages/adapters/src/sealed-groups/index.ts";
import { Storage } from "../support/sealed-files.ts";

test("no account catalog or fallback author appears without the reviewed module", () => {
  const db = new Storage();
  const module = new WebAssembly.Module(Uint8Array.of(0,97,115,109,1,0,0,0));
  assert.throws(() => new SealedGroups(db, module, {accountId:"test", activeDevices:() => []}),
    {code:"unavailable"});
  assert.equal(db.db.prepare("SELECT count(*) AS n FROM sqlite_schema").get()?.n, 0);
  db.db.close();
});
