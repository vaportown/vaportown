// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import { inspect } from "../../scripts/content-upstream.mjs";
import { pins } from "../../scripts/content-pins.mjs";
import { parseSeeds } from "../support/dst-seeds.ts";

it("isolates unavailable sources and compares only changed release tags", async () => {
  for (const seed of parseSeeds(15)) {
    const fault = Math.abs(seed % 5);
    const calls: string[] = [];
    const lookup = async () => {
      calls.push("lookup");
      if (fault === 0) throw new Error("Offline");
      if (fault === 1) return pins["trail-standalone"];
      if (fault === 2) return { ...pins["trail-standalone"], commit: "0".repeat(40) };
      return { tag: "v99.0." + seed, commit: "1".repeat(40) };
    };
    const compare = async () => {
      calls.push("compare");
      if (fault === 3) throw new Error("Missing release file");
      return { claims: [], versionLeads: [] };
    };
    const result = await inspect("trail-standalone", lookup, compare);
    assert.equal(result.status, ["unavailable", "unchanged", "unavailable", "unavailable", "changed"][fault], "seed " + seed);
    assert.equal((await inspect("spec", lookup, compare)).status, "locked");
    assert.deepEqual(calls, fault >= 3 ? ["lookup", "compare"] : ["lookup"]);
  }
});
