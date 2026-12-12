// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { latest, passagesFor, relatedClaims } from "../../scripts/content-upstream.mjs";
import { checkout, pins, registry } from "../../scripts/verify-content.mjs";
import { sourceRepos } from "../../scripts/content-review.mjs";

function release(tag: string) {
  return {
    tag_name: tag, target_commitish: "main", immutable: true, prerelease: false, draft: false,
    html_url: "https://github.com/vaportown/vapor-trail/releases/tag/" + tag,
  };
}

it("resolves the release tag itself and never accepts a branch instead of the source commit", async () => {
  await fc.assert(fc.asyncProperty(fc.nat(99999), fc.stringMatching(/^[0-9a-f]{40}$/), async (patch, commit) => {
    const tag = "v0.6." + patch;
    const requests: string[] = [];
    const actual = await latest("trail", async (url: string) => {
      requests.push(url);
      return requests.length === 1 ? JSON.stringify(release(tag)) : commit;
    });
    assert.deepEqual(requests, ["releases/latest", "commits/refs/tags/" + tag].map((s) =>
      "https://api.github.com/repos/vaportown/vapor-trail/" + s));
    assert.deepEqual(actual, { tag, commit });
  }));
});

it("refuses cross-repository releases, mutable tags, and malformed refs before fetching sources", async () => {
  const valid = release("v1.2.3");
  for (const bad of [
    { draft: true }, { prerelease: true }, { immutable: false }, { immutable: undefined },
    { html_url: "https://github.com/other/vapor-trail/releases/tag/v1.2.3" },
    ...["main", "v1.0.0-rc1", "--help", "v1.2.3^{}", "v1.2.3\n", "../../path"].map(release),
  ]) {
    let lookups = 0;
    await assert.rejects(latest("trail", async () => {
      lookups++;
      return JSON.stringify({ ...valid, ...bad });
    }));
    assert.equal(lookups, 1);
  }
  await assert.rejects(latest("trail", async (url: string) => url.endsWith("latest") ? JSON.stringify(valid) : "main"));
  for (const alias of ["toString", "__proto__", "../x", "spec"]) {
    await assert.rejects(latest(alias, () => assert.fail("Unexpected request")), /Choose a release/);
  }
  for (const path of ["../root", "*", ".git/config", "a/[0]", "-option", "x//y"]) {
    await assert.rejects(checkout("unused", "trail", pins.trail, { test: { sources: [{ repository: "trail", path }] } }),
      /literal source path/);
  }
});

it("includes downstream claims and their prerequisites while excluding unrelated products", () => {
  assert.deepEqual(Object.keys(pins).sort(), Object.keys(sourceRepos).sort());
  for (const alias of Object.keys(sourceRepos)) assert.ok(Object.keys(relatedClaims(registry, alias)).length);
  const claims = {
    leaf: { dependsOn: ["child", "parent"] }, other: { dependsOn: ["parent"] },
    child: { dependsOn: ["direct"] }, parent: { sources: [{ repository: "mac" }] },
    direct: { sources: [{ repository: "trail" }] },
  };
  assert.deepEqual(Object.keys(relatedClaims({ claims }, "trail")), ["leaf", "child", "parent", "direct"]);
});

it("finds old install commands without mistaking another product for the reviewed release", () => {
  fc.assert(fc.property(fc.nat(99999), (patch) => {
    const tag = "v0.6." + patch;
    const text = [
      "Vapor Trail 0.2.0 shipped last year",
      "gh release download " + tag + " --repo vaportown/vapor",
      "gh release download v0.2.0 --repo vaportown/vapor-trail",
      "Requires " + tag,
    ];
    const rows = text.map((text, i) => ({
      text, document: "index.md", extractedLine: i + 1, signals: ["version"], watches: i === 3 ? ["install"] : [],
    }));
    const result = passagesFor("trail", tag, rows, []);
    assert.deepEqual(result.versionLeads.map((p) => p.extractedLine), [3, 1, 4]);
  }));
});
