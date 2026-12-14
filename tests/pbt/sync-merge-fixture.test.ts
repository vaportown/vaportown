// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The shared merge fixture: today's mergeEntityEnvelope and tests/fixtures/sync-merge-v1.json
// must agree, regenerating must not change the file, its cases must enter every block of the
// function and tell apart a list of one-line changes to it, and its marks must match what the
// relay's validation and the function do. The vapor repository pins the same bytes by SHA-256.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { pathToFileURL } from "node:url";
import {
  ENGINE_PATH,
  FIXTURE_PATH,
  MUTANTS,
  defectOf,
  generateWithCoverage,
} from "../../scripts/sync-merge-fixture.mjs";

// Pinned in both repositories; change it only together with a regenerated fixture.
const SYNC_MERGE_V1_SHA256 = "1e334cd36d72eaccce62f906468c91522c2611a9b9629fb29ed4e84a8908f5b4";

// Coverage needs the engine module to load after the profiler starts, so nothing in this
// file imports it statically.
const generated = await generateWithCoverage();
const committed = readFileSync(FIXTURE_PATH, "utf8");

type Case = {
  name: string;
  stored: unknown;
  change: Record<string, unknown>;
  expect: { throws?: string; applied?: boolean; reason?: string; state?: unknown };
  relayRefuses?: string;
  knownDefect?: string;
};
const fixture = JSON.parse(committed) as { cases: Case[]; knownDefects: Record<string, string> };

type Merge = (stored: unknown, change: unknown) => { applied: boolean; reason?: string; state: unknown };

function run(merge: Merge, c: Case): unknown {
  try {
    const result = merge(c.stored, { localSeq: 1, pk: "row-1", ...c.change });
    const actual: Record<string, unknown> = { applied: result.applied };
    if (result.reason !== undefined) actual.reason = result.reason;
    actual.state = JSON.parse(JSON.stringify(result.state));
    return actual;
  } catch (error) {
    return { throws: (error as Error).name };
  }
}

it("regenerating the merge fixture leaves the committed file unchanged", () => {
  assert.equal(generated.text, committed, "run: node --import tsx scripts/sync-merge-fixture.mjs --write");
});

it("mergeEntityEnvelope returns the committed result for every fixture case", async () => {
  const { mergeEntityEnvelope } = await import("../../packages/domain/src/sync-engine.ts");
  assert.ok(fixture.cases.length > 800);
  for (const c of fixture.cases) {
    assert.deepEqual(run(mergeEntityEnvelope as Merge, c), c.expect, c.name);
  }
});

it("the fixture's cases enter every block of mergeEntityEnvelope and winsLww", () => {
  for (const [name, report] of Object.entries(generated.coverage as Record<string, { blocks: number; unexecuted: unknown[] }>)) {
    assert.ok(report.blocks > 1, name);
    assert.deepEqual(report.unexecuted, [], `${name} has blocks no case reaches`);
  }
});

it("relayRefuses and knownDefect match the relay's validation and the function", async () => {
  const { validateSyncOpSafety } = await import("../../packages/domain/src/sync-engine.ts");
  const counts = new Map<string, number>();
  for (const c of fixture.cases) {
    const verdict = validateSyncOpSafety({ localSeq: 1, pk: "row-1", ...c.change } as never);
    assert.equal(c.relayRefuses, verdict.ok ? undefined : verdict.code, c.name);
    assert.equal(c.knownDefect, defectOf(c.stored, c.change, c.expect) ?? undefined, c.name);
    for (const mark of [c.relayRefuses && `relayRefuses:${c.relayRefuses}`, c.knownDefect && `knownDefect:${c.knownDefect}`]) {
      if (mark) counts.set(mark, (counts.get(mark) ?? 0) + 1);
    }
  }
  for (const code of ["INVALID_FIELD_CLOCK", "APPEND_ONLY_VIOLATION", "SECRET_DETECTED"]) {
    assert.ok(counts.get(`relayRefuses:${code}`), code);
  }
  for (const id of Object.keys(fixture.knownDefects)) {
    assert.ok(counts.get(`knownDefect:${id}`), id);
  }
  assert.deepEqual(Object.keys(fixture.knownDefects).sort(), ["delete-clock-clears-later-field", "prototype-field-name", "untracked-clock-ignored"]);
});

it("every listed mutant of the function fails some fixture case", async () => {
  const source = readFileSync(ENGINE_PATH, "utf8")
    .replace('from "./session-fields.js"', `from ${JSON.stringify(pathToFileURL(join(ENGINE_PATH, "../session-fields.ts")).href)}`)
    .replace('from "@vaportown/contracts"', `from ${JSON.stringify(pathToFileURL(join(ENGINE_PATH, "../../../contracts/src/index.ts")).href)}`)
    .replace('from "./hlc.js"', `from ${JSON.stringify(pathToFileURL(join(ENGINE_PATH, "../hlc.ts")).href)}`);
  const dir = mkdtempSync(join(tmpdir(), "sync-merge-mutants-"));
  try {
    for (const [index, [label, from, to]] of (MUTANTS as Array<[string, string, string]>).entries()) {
      assert.equal(source.split(from).length, 2, `mutant ${label} must match once`);
      const file = join(dir, `mutant-${index}.ts`);
      writeFileSync(file, source.replace(from, to));
      const { mergeEntityEnvelope } = (await import(pathToFileURL(file).href)) as { mergeEntityEnvelope: Merge };
      const killed = fixture.cases.some((c) => !isDeepStrictEqual(run(mergeEntityEnvelope, c), c.expect));
      assert.ok(killed, `mutant survives: ${label}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("the relay sends the fixture's untracked clocks on the wire under the bare field name", async () => {
  const { wireFieldClocks } = await import("../../packages/contracts/src/sync.ts");
  let untracked = 0;
  for (const c of fixture.cases) {
    const clocks = ((c.expect.state ?? {}) as { colHlcs?: Record<string, string> }).colHlcs ?? {};
    const wire = wireFieldClocks(clocks);
    for (const [key, stamp] of Object.entries(clocks)) {
      if (!key.startsWith("~u:")) continue;
      untracked += 1;
      assert.ok(!(key in wire), c.name);
      if (!(key.slice(3) in clocks)) assert.equal(wire[key.slice(3)], stamp, c.name);
    }
  }
  assert.ok(untracked > 0);
});

it("the fixture's SHA-256 is the one the vapor repository pins", () => {
  // Update together with crates/vapor-proto/fixtures/sync-merge-v1.json in vaportown/vapor.
  assert.equal(createHash("sha256").update(readFileSync(FIXTURE_PATH)).digest("hex"), SYNC_MERGE_V1_SHA256);
});

function isDeepStrictEqual(a: unknown, b: unknown): boolean {
  try {
    assert.deepStrictEqual(a, b);
    return true;
  } catch {
    return false;
  }
}
