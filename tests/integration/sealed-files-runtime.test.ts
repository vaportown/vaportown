// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { tree } from "../support/sealed-files.ts";

const require = createRequire(import.meta.url);
const wrangler = createRequire(require.resolve("wrangler/package.json"));
const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");

test("workerd uses native Durable Object SQLite and conditional R2 writes", async () => {
  const graph = tree();
  const fixture = { ...graph, objects: graph.objects.map(({upload,bytes}) => ({ upload, bytes: Array.from(bytes) })) };
  const { outputFiles } = await wrangler("esbuild").build({
    stdin: { resolveDir: process.cwd(), contents: `
      import { SealedFileStore } from './packages/adapters/src/sealed-files/store.ts';
      export class Account {
        constructor(state, env) { this.storage = state.storage; this.bucket = env.BUCKET; }
        async fetch() {
          const graph = ${JSON.stringify(fixture)};
          let now = 100, lose = true;
          const scope = { accountId: "account", groupId: "a".repeat(64), epoch: "b".repeat(64),
            deviceId: "origin", generation: "member", maxStoredBytes: 1000, maxStagedBytes: 1000,
            nowMs: () => now, charge: () => true,
            authorize: (identity) => identity.accountId === "account" &&
              this.storage.sql.exec("SELECT 1 AS ok").toArray()[0].ok === 1 };
          const bucket = this.bucket;
          const port = {
            async put(key, bytes, options) {
              const result = await bucket.put(key, bytes, options);
              if (lose) { lose = false; throw new Error("lost reply"); }
              return result;
            },
            get: (key) => bucket.get(key),
            head: (key) => bucket.head(key),
            delete: (key) => bucket.delete(key),
          };
          const store = new SealedFileStore(this.storage, port, scope);
          const {transfer,root,objects,uploads,leaf} = graph;
          store.reserve(transfer, uploads);
          const first = objects[0];
          let uncertain;
          try { await store.put(transfer, leaf, Uint8Array.from(first.bytes)); }
          catch (error) { uncertain = error.code; }
          for (const obj of objects) await store.put(transfer,obj.upload.hash,Uint8Array.from(obj.bytes));
          store.commit({transfer,root});
          this.storage.sql.exec("CREATE TABLE fixture_fields (root TEXT PRIMARY KEY)");
          const holder = "d".repeat(64);
          store.withFieldPins((pins) => {
            this.storage.sql.exec("INSERT INTO fixture_fields VALUES(?)", root);
            pins.replace(holder, [], [root]);
          });
          const newer = new SealedFileStore(this.storage, port, {
            ...scope, epoch: "e".repeat(64), historyAllowed: (_, target) => target.root === root,
          });
          const generation = newer.generation({transfer,root});
          const history = await newer.get(leaf, 32, root, {root,generation});
          let rollback;
          try {
            newer.withFieldPins((pins) => {
              pins.replace(holder, [root], []);
              this.storage.sql.exec("DELETE FROM fixture_fields");
              throw new Error("abort");
            });
          } catch (error) { rollback = error.code; }
          const pinned = this.storage.sql.exec("SELECT count(*) AS n FROM sf_field_pin").one().n;
          const fields = this.storage.sql.exec("SELECT count(*) AS n FROM fixture_fields").one().n;
          const received = await store.get(leaf, 32, undefined, {root,generation});
          const other = "c".repeat(64);
          store.reserve(other,[first.upload]);
          await store.put(other,leaf,Uint8Array.from(first.bytes));
          now += 86400000;
          const collected = await store.sweep(10);
          return Response.json({uncertain,rollback,pinned,fields,history:Array.from(history.bytes),
            received:Array.from(received.bytes),
            collected,remaining:(await bucket.list({prefix:"users/account/sealed/"})).objects.length});
        }
      }
      export default { fetch(req,env) {
        return env.ACCOUNT.get(env.ACCOUNT.idFromName("synthetic")).fetch(req);
      }};
    ` },
    bundle: true, write: false, format: "esm", platform: "browser",
  });
  const mf = new Miniflare(convertV4MiniflareOptions({
    host: "127.0.0.1", port: 0,
    modules: true, script: outputFiles[0].text, compatibilityDate: "2026-04-01",
    durableObjects: { ACCOUNT: { className: "Account", useSQLite: true } },
    r2Buckets: ["BUCKET"],
  }));
  try {
    const response = await mf.dispatchFetch("http://fixture/");
    const body = await response.text();
    assert.equal(response.status, 200, body.slice(0, 300));
    assert.deepEqual(JSON.parse(body), {
      rollback: "storage", pinned: 1, fields: 1, history: fixture.objects[0]!.bytes,
      uncertain: "storage", received: fixture.objects[0]!.bytes, collected: 1, remaining: 4,
    });
  } finally {
    await mf.dispose();
  }
});
