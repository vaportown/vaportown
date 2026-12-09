// The shared merge fixture: today's mergeEntityEnvelope and tests/fixtures/sync-merge-v1.json
// must agree, regenerating must not change the file, and its cases must enter every block of
// the function. The vapor repository pins the same bytes by SHA-256.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import { FIXTURE_PATH, generateWithCoverage } from "../../scripts/sync-merge-fixture.mjs";

// Pinned in both repositories; change it only together with a regenerated fixture.
const SYNC_MERGE_V1_SHA256 = "9a0c63064da650569fb34fedcf5fc5c657c7b0332109af506ff9fa9bd175494d";

// Coverage needs the engine module to load after the profiler starts, so nothing in this
// file imports it statically.
const generated = await generateWithCoverage();
const committed = readFileSync(FIXTURE_PATH, "utf8");

it("regenerating the merge fixture leaves the committed file unchanged", () => {
  assert.equal(generated.text, committed, "run: node --import tsx scripts/sync-merge-fixture.mjs --write");
});

it("mergeEntityEnvelope returns the committed result for every fixture case", async () => {
  const { mergeEntityEnvelope } = await import("../../packages/domain/src/sync-engine.ts");
  const fixture = JSON.parse(committed) as {
    cases: Array<{ name: string; stored: unknown; change: Record<string, unknown>; expect: unknown }>;
  };
  assert.ok(fixture.cases.length > 700);
  for (const c of fixture.cases) {
    const result = mergeEntityEnvelope(c.stored as never, {
      localSeq: 1,
      namespace: "core",
      pk: "row-1",
      ...c.change,
    } as never);
    const actual: Record<string, unknown> = { applied: result.applied };
    if (result.reason !== undefined) actual.reason = result.reason;
    actual.state = JSON.parse(JSON.stringify(result.state));
    assert.deepEqual(actual, c.expect, c.name);
  }
});

it("the fixture's cases enter every block of mergeEntityEnvelope and winsLww", () => {
  for (const [name, report] of Object.entries(generated.coverage as Record<string, { blocks: number; unexecuted: unknown[] }>)) {
    assert.ok(report.blocks > 1, name);
    assert.deepEqual(report.unexecuted, [], `${name} has blocks no case reaches`);
  }
});

it("the fixture's SHA-256 is the one the vapor repository pins", () => {
  // Update together with crates/vapor-proto/fixtures/sync-merge-v1.json in vaportown/vapor.
  assert.equal(
    createHash("sha256").update(readFileSync(FIXTURE_PATH)).digest("hex"),
    SYNC_MERGE_V1_SHA256,
  );
});
