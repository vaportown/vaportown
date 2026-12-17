// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { author, grant, LIMIT, packet, registry } from "../../packages/adapters/src/sealed-groups/policy.ts";
import { SealedGroupError, type Advertisement } from "../../packages/adapters/src/sealed-groups/types.ts";
import { roster } from "../support/sealed-group.ts";

const run = {seed: 8151, numRuns: 150};

test("canonical author ids retain two zero padding bits", () => {
  const chars = "0123456789abcdefghjkmnpqrstvwxyz";
  const text = fc.array(fc.integer({min:0,max:31}),{minLength:26,maxLength:26});
  fc.assert(fc.property(text, (values) => {
    const id = "dev_" + values.map((digit) => chars[digit]).join("");
    assert.equal(author(id), values[25]! % 4 === 0);
    assert.equal(author(id + "\n"), false);
    assert.equal(author(id.toUpperCase()), false);
  }), run);
});

test("packet bounds include escaping, reject extra fields and preserve signed version bytes", () => {
  const {bindings} = roster();
  const ad: Advertisement = {
    author:bindings[0]!.author, group_id:"0".repeat(64), head:"1".repeat(64),
    capability:"sealed-sync-v1", sig:"a".repeat(86),
  };
  fc.assert(fc.property(fc.integer({min:1,max:LIMIT+1}), fc.constantFrom("a", '"', "\\"), (n, ch) => {
    const record = ch.repeat(n);
    const value = {record, advertisements:[ad]};
    if (JSON.stringify(value).length <= LIMIT) {
      const wire = packet(value);
      assert.equal(Buffer.byteLength(wire), wire.length);
      assert.equal(JSON.parse(wire).record, record);
    } else assert.throws(() => packet(value), SealedGroupError);
  }), {...run,numRuns:32});
  const more = {record:"{}", authenticated:true};
  assert.throws(() => packet(more), SealedGroupError);
  assert.throws(() => packet({record:"{}", advertisements:[ad,ad]}), SealedGroupError);
});

// spec[verify sync.sealed.companion-cutover]
test("the authenticated registration must match device, author, public key and generation", () => {
  const {bindings, actor, view} = roster();
  const first = bindings[0]!;
  const changes = [
    {}, {generation:"different"}, {author:"dev_"+"4".repeat(25)+"0"},
    {signKey:"f".repeat(64)}, {deviceId:"other"}, {deviceId:bindings[1]!.deviceId},
  ];
  fc.assert(fc.property(fc.constantFrom(...changes), fc.boolean(), fc.boolean(), (change, reverse, pinChange) => {
    const candidate = {...first,...change};
    const current = [candidate,...bindings.slice(1)];
    const grants = pinChange ? bindings : current;
    const lookup = () => grant(view, pinChange ? current : bindings, registry(actor.accountId,
      {accountId:actor.accountId, activeDevices:() => reverse ? grants.toReversed() : grants}, actor));
    if (Object.keys(change).length === 0) assert.equal(lookup().author, first.author);
    else assert.throws(lookup, SealedGroupError);
  }),run);
});
