// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { serveSealedFiles } from "../../apps/web/src/server/sealed-files.ts";
import { host, tree, digest } from "../support/sealed-files.ts";

const path = "https://fixture.invalid/api/relay/v2/sealed/files/";

function json(action: string, body: unknown) {
  return new Request(path + action, { method: "POST", body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" } });
}

function put(transfer: string, hash: string, bytes: Uint8Array) {
  return new Request(path + "put", { method: "POST", body: Uint8Array.from(bytes),
    headers: { "Content-Type": "application/octet-stream", "X-Vapor-Transfer": transfer,
      "X-Vapor-Digest": hash } });
}

test("authenticated file requests keep ciphertext out of JSON and bind readback generations", async () => {
  const { store, storage, state, charges } = host();
  const { transfer, root, leaf, uploads, objects } = tree();
  const post = async (action: string, body: unknown) => {
    const start = charges.length;
    const response = await serveSealedFiles(json(action, body), store);
    if (state.live) {
      assert.equal(charges[start]?.operation, action);
      assert.equal(charges[start]?.bytes, Buffer.byteLength(JSON.stringify(body)) + (action === "get" ? 32 : 0));
    }
    return response;
  };
  const hashes = uploads.map(({ hash }) => hash);
  assert.deepEqual(await (await post("missing", { transfer, hashes })).json(), { missing: hashes });
  const reservation = await (await post("reserve", { transfer, objects: uploads })).json();
  assert.deepEqual(reservation.missing, hashes);
  for (const { upload, bytes } of objects) {
    const response = await serveSealedFiles(put(transfer, upload.hash, bytes), store);
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  assert.equal((await post("get", { hash: leaf, maxBytes: 32 })).status, 404);
  assert.deepEqual(await (await post("commit", { transfer, root })).json(), { transfer, root });
  const { generation } = await (await post("generation", { transfer, root })).json();
  assert.equal(generation, reservation.generation);
  const response = await post("get", { hash: root, maxBytes: 32, readback: { generation, root } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-vapor-generation"), generation);
  assert.equal(response.headers.get("x-vapor-refs"), uploads[3]!.refs.join(","));
  assert.equal(response.headers.get("content-type"), "application/octet-stream");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), objects[3]!.bytes);
  const holder = digest("holder");
  const { token } = await (await post("pin", { root, holder })).json();
  assert.deepEqual(await (await post("unpin", { root, holder, token })).json(), { released: true });
  assert.equal((await post("retire", { root, transfer, witness: digest("deletion") })).status, 403);
  state.live = false;
  assert.equal((await post("get", { hash: root, maxBytes: 32 })).status, 403);
  storage.db.close();
});

test("bad routes, oversized bodies, ambiguous JSON, and noncanonical uploads have no effect", async () => {
  const { store, bucket, storage } = host();
  const { transfer, root, uploads } = tree();
  const text = JSON.stringify({ transfer, objects: uploads });
  const raw = (body: string, headers = {}) => new Request(path + "reserve", {
    method: "POST", body, headers: { "content-type": "application/json", ...headers },
  });
  const cases: [Request, number][] = [
    [new Request(path + "get"), 405],
    [json("sweep", { limit: 64 }), 404],
    [json("commit?token=private", { transfer, root }), 404],
    [json("commit", { transfer, root, secret: "synthetic" }), 400],
    [json("get", { hash: root, maxBytes: 1.5 }), 400],
    [raw(`{"transfer":"bad","transfer":"${transfer}","objects":${JSON.stringify(uploads)}}`), 400],
    [raw(text.replace('"bytes":32', '"bytes":32.0000000000000001')), 400],
    [raw(text, { "Content-Length": "9" }), 400],
    [raw(text, { "Content-Encoding": "gzip" }), 415],
    [raw(text, { "Content-Type": "text/plain" }), 415],
    [raw("x".repeat(320 * 1024 + 1)), 413],
    [put(transfer, root, new Uint8Array(1_048_576 + 29)), 413],
    [put(transfer, root, new Uint8Array(32)), 422],
  ];
  for (const [request, expected] of cases) {
    const reply = await serveSealedFiles(request, store);
    assert.equal(reply.status, expected);
    assert.equal(reply.headers.get("cache-control"), "no-store");
    assert.doesNotMatch(await reply.text(), /private|secret|synthetic/);
  }
  assert.equal(bucket.puts, 0);
  assert.equal(storage.db.prepare("SELECT id FROM sf_transfer").get(), undefined);
  storage.db.close();
});
