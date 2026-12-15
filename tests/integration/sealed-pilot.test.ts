// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import { SealedGroupError, type SealedGroups } from "@vaportown/adapters";
import { serveSealedPilot, type PilotCharge, type SealedPilot } from "../../apps/web/src/server/sealed-pilot.ts";
import { UserPoolDO } from "../../apps/web/src/server/user-pool-do.ts";
import { digest, tree } from "../support/sealed-files.ts";
import { signedJournal } from "../support/sealed-items.ts";

const prefix = "https://fixture.invalid/api/relay/v2/sealed/";
const page = {since_seq: 0, limit: 40};

test("the default account relay does not serve pilot requests", async () => {
  const relay = new UserPoolDO({}, {__nowMs: () => 100});
  const headers = {"x-vapor-account-id": "fixture", "x-vapor-device-id": "phone",
    "content-type": "application/json"};
  for (const route of ["items/pull", "items/push", "files/reserve", "files/get", "files/put"]) {
    const body = route === "files/put" ? new Uint8Array([0, 255]) : JSON.stringify(page);
    const request = new Request(prefix + route, {method: "POST", headers, body});
    const response = await relay.fetch(request);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, "NOT_FOUND");
    assert.equal(request.bodyUsed, false);
  }
});

function ready() {
  const {h, next, state, grant} = signedJournal();
  const charges: PilotCharge[] = [];
  const {accountId, deviceId, generation, maxStoredBytes, maxStagedBytes} = h.scope;
  const pilot: SealedPilot = {
    storage: h.storage, bucket: h.bucket, actor: {accountId, deviceId, generation},
    // Isolate the HTTP adapter. The paired flight exercises the Wasm verifier.
    groups: {read: () => state.grant} as unknown as SealedGroups,
    maxStoredBytes, maxStagedBytes, nowMs: h.scope.nowMs,
    authorize: () => h.state.live, fits: () => state.fits,
    charge: (request) => { charges.push(request); return h.state.budget; },
  };
  const post = (path: string, data: unknown, headers = {}) => serveSealedPilot(new Request(prefix + path, {
    method: "POST", body: typeof data === "string" ? data : JSON.stringify(data),
    headers: {"content-type": "application/json", "x-vapor-group": grant.groupId, "x-vapor-head": grant.head,
      "x-vapor-author": grant.author, ...headers},
  }), pilot);
  return {pilot, post, h, next, state, grant, charges};
}

// spec[verify sync.sealed.companion-cutover]
test("the pilot needs a signed cutoff for every journal and file request", async () => {
  const {post, h, next, state, grant, charges} = ready();
  const graph = tree();
  const requests = () => [
    post("items/push", {items: [next()]}),
    post("items/pull", page),
    post("files/reserve", {transfer: graph.transfer, objects: graph.uploads}),
  ];
  state.grant = {...grant, legacyOff: false};
  for (const response of await Promise.all(requests())) assert.equal(response.status, 403);
  assert.equal(charges.length, 0);
  assert.equal(h.storage.db.prepare("SELECT count(*) AS n FROM sqlite_schema").get()?.n, 0);
  state.grant = {...grant, legacyOff: true};
  for (const response of await Promise.all(requests())) assert.equal(response.status, 200);
  h.storage.db.close();
});

test("binding, method, content type, payload, and quota checks precede a journal commit", async () => {
  const {post, pilot, h, next, state, grant} = ready();
  state.grant = {...grant, legacyOff: true};
  const first = next(), items = {items: [first]};
  const cases: [Promise<Response>, number][] = [
    [post("items/push", items, {"x-vapor-head": digest("other")}), 403],
    [post("items/push", items, {"x-vapor-author": "other"}), 403],
    [post("items/push", items, {"x-vapor-group": digest("other")}), 403],
    [post("items/push", items, {origin: "https://not-a-client.invalid"}), 403],
    [post("items/push", items, {"content-type": "text/plain"}), 415],
    [post("items/push", {items: []}), 400],
    [post("items/push", {items: Array(41).fill(first)}), 400],
    [post("items/push", "private".repeat(75_000)), 413],
    [post("items/push", {...items, owner: "private"}), 400],
    [post("items/push", `{"items":[],"items":${JSON.stringify(items.items)}}`), 400],
    [post("items/pull", {since_seq: -1, limit: 1}), 400],
    [post("items/pull", {since_seq: 0, limit: 41}), 400],
    [post("items/pull?account=private", page), 404],
    [post("items/delete", page), 404],
    [serveSealedPilot(new Request(prefix + "items/pull"), pilot), 405],
  ];
  for (const [pending, expected] of cases) {
    const response = await pending;
    assert.equal(response.status, expected);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.doesNotMatch(await response.text(), /private|ciphertext|digest/);
  }
  h.state.budget = false;
  assert.equal((await post("items/push", items)).status, 429);
  h.state.budget = true;
  assert.equal((await (await post("items/pull", page)).json()).head_seq, 0);
  const receipt = await (await post("items/push", items)).json();
  assert.equal(receipt.head_seq, 1);
  assert.deepEqual(await (await post("items/push", items)).json(), receipt);
  h.storage.db.close();
});

test("a membership change during journal verification returns a refusal", async () => {
  const {post, h, pilot, next, state, grant} = ready();
  state.grant = {...grant, legacyOff: true};
  let reads = 0;
  pilot.groups.read = () => {
    if (++reads === 3) throw new SealedGroupError("denied");
    return state.grant;
  };
  assert.equal((await post("items/push", {items: [next()]})).status, 403);
  assert.equal((await (await post("items/pull", page)).json()).head_seq, 0);
  h.storage.db.close();
});

test("journal traffic accounts for every received byte, including JSON whitespace", async () => {
  const {h, post, next, charges} = ready();
  const body = " ".repeat(320) + JSON.stringify({items: [next()]}, null, 2);
  assert.equal((await post("items/push", body)).status, 200);
  assert.deepEqual(charges[0], {operation: "items-push", operations: 1, bytes: Buffer.byteLength(body)});
  h.storage.db.close();
});

test("file traffic charges the received JSON before reserving any bytes", async () => {
  const {pilot, h, post, charges} = ready();
  const {transfer, uploads} = tree();
  const body = JSON.stringify({transfer, objects: uploads.slice(0, 1)}, null, 2);
  let available = Buffer.byteLength(body) - 1;
  pilot.charge = (request) => { charges.push(request); return request.bytes <= available; };
  assert.equal((await post("files/reserve", body)).status, 429);
  assert.equal(h.storage.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='sf_transfer'").get(), undefined);
  available++;
  assert.equal((await post("files/reserve", body)).status, 200);
  assert.deepEqual(charges, Array(2).fill({operation: "reserve", operations: 1, bytes: available}));
  h.storage.db.close();
});
