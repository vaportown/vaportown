// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { it } from "node:test";
import fc from "fast-check";
import { plan } from "../../scripts/run-dst-shard.ts";

const files = readdirSync("tests/dst").filter(file => file.endsWith(".test.ts"));
const shards = ["1/4", "2/4", "3/4", "4/4"];
const fixed = [
  "account-deletion-dst", "browser-view", "enterprise-booking-dst", "iphone-beta",
  "music-dj-session", "music-hook", "music-library", "news-posts",
  "paired-notifications", "paired-session-views", "relay-dst", "relay-model",
].map(name => name + ".test.ts");

it("runs each reviewed schedule once and keeps every other file on all four shards", () => {
  fc.assert(fc.property(fc.uniqueArray(fc.nat(), { maxLength: 16 }), ids => {
    const input = [...files, ...ids.map(id => "future-" + id + ".test.ts")];
    const groups = shards.map(shard => plan(input, shard));
    assert.deepEqual(groups.flatMap(group => group.once).sort(), fixed);
    for (const { every } of groups) assert.deepEqual(every, input.filter(file => !fixed.includes(file)));
  }));
});

it("rejects malformed shards, duplicate or missing owners and stale fixed schedules", () => {
  for (const shard of [undefined, "", "0/4", "5/4", "1/3", "1/4x", "1/4\n"]) {
    assert.throws(() => plan(files, shard), /DST_SHARD/);
  }
  const groups = shards.map(shard => plan(files, shard).once);
  assert.throws(() => plan(files, "1/4", groups.slice(1)));
  assert.throws(() => plan(files, "1/4", [...groups.slice(1), []]), /Missing/);
  assert.throws(() => plan(files, "1/4", [...groups.slice(1), groups[1]!]), /duplicate/);
  assert.throws(() => plan([...files, files[0]!], "2/4"), /Duplicate/);
  for (const removed of fixed) {
    assert.throws(() => plan(files.filter(file => file !== removed), "4/4"), /Missing/);
  }
});
