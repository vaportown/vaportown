// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The Rust flight test writes one JSON control record per line. The two
// replicas send application traffic over HTTP to a fresh account on loopback.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";

const require = createRequire(import.meta.url);
const wrangler = createRequire(require.resolve("wrangler/package.json"));
const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");
assert.ok(process.env.VAPOR_GROUP_WASM, "Set VAPOR_GROUP_WASM to the compiled verifier.");
const wasm = readFileSync(process.env.VAPOR_GROUP_WASM);
const module = new WebAssembly.Module(wasm);
assert.deepEqual(WebAssembly.Module.imports(module), []);
assert.equal(new WebAssembly.Instance(module).exports.vapor_group_abi(), 1);
const control = randomUUID();
const { outputFiles } = await wrangler("esbuild").build({
  stdin: {
    resolveDir: import.meta.dirname,
    contents: `
      import verifier from "./group.wasm";
      import { Flight, default as worker } from "./worker.ts";
      export class Account extends Flight {
        constructor(state, env) { super(state.storage, env.BUCKET, verifier, ${JSON.stringify(control)}); }
      }
      export default worker;
    `,
  },
  bundle: true, write: false, format: "esm", platform: "browser", external: ["./group.wasm"],
});
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: [
    {type: "ESModule", path: "worker.mjs", contents: outputFiles[0].text},
    {type: "CompiledWasm", path: "group.wasm", contents: wasm},
  ],
  compatibilityDate: "2026-04-01", host: "127.0.0.1", port: 0,
  durableObjects: { ACCOUNT: {className: "Account", useSQLite: true} },
  r2Buckets: ["BUCKET"],
}));
const print = (value) => process.stdout.write(JSON.stringify(value) + "\n");
try {
  const url = await mf.ready;
  assert.equal(url.hostname, "127.0.0.1");
  print({port: Number(url.port), wasm: createHash("sha256").update(wasm).digest("hex")});
  for await (const action of createInterface({input: process.stdin, crlfDelay: Infinity})) {
    const reply = await mf.dispatchFetch("http://fixture.invalid/control", {
      method: "POST", headers: {"x-fixture": control}, body: action,
    });
    assert.ok(reply.ok, "Fixture setup failed with status " + reply.status);
    print(await reply.json());
  }
} finally {
  await mf.dispose();
}
