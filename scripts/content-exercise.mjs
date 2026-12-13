// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Perturb a copy of the published text. The checkout, evidence, and search
// index are read-only throughout. This longer check runs on demand.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { registry, withPinnedSources } from "./content-pins.mjs";
import { previewRows, reviewPath, stagePublished } from "./content-review.mjs";

const root = resolve(import.meta.dirname, "..");

// Prefer a passage that isolates its claim. For shared passages, expect
// every matching claim and its dependents, including indirect ones.
export function passageCases(rows, claims) {
  const chosen = new Map();
  const control = rows.find((row) => !row.watches.length);
  assert.ok(control, "Add a passage outside all watches for the negative control");
  for (const row of rows) {
    for (const id of row.watches) {
      if (!chosen.has(id) || chosen.get(id).watches.length > row.watches.length) chosen.set(id, row);
    }
  }
  assert.ok(chosen.size, "No published watches to exercise");
  return [...new Set([control, ...chosen.values()])].map((row) => {
    const ids = new Set(row.watches);
    for (const parent of ids) {
      for (const [id, claim] of Object.entries(claims)) {
        if (claim.dependsOn?.includes(parent)) ids.add(id);
      }
    }
    return { row, expected: [...ids].sort() };
  });
}

function exercise(binary, repos) {
  const cwd = mkdtempSync(join(tmpdir(), "exercise-passages-"));
  const bindings = Object.entries({ ...repos, site: root }).flatMap(([name, path]) => ["--repo", name + "=" + path]);
  const opts = { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 };
  function check(expected, where) {
    const result = spawnSync(binary, ["check", "--require-reviews", "--summary", "--json", ...bindings], opts);
    if (result.error) throw result.error;
    assert.equal(result.status, expected.length ? 1 : 0, where + " " + (result.stderr || result.stdout).slice(0, 500));
    const issues = JSON.parse(result.stdout);
    assert.deepEqual(issues.map((issue) => issue.id).sort(), expected, where);
    for (const issue of issues) assert.equal(issue.status, "review", where + " " + issue.id);
  }
  try {
    const required = JSON.parse(readFileSync(join(root, "config/public-claims.json"), "utf8"));
    const stage = stagePublished(join(root, "apps/web/dist/client"), cwd, registry, required);
    check([], "Before editing");
    const scan = JSON.parse(execFileSync(binary, ["scan", "--json", ...bindings], opts));
    const { rows } = previewRows(stage, scan, required);
    const cases = passageCases(rows, stage.registry.claims);
    for (const { row, expected } of cases) {
      const name = reviewPath(row.document);
      assert.ok(stage.files.has(name));
      const file = join(cwd, name);
      const original = readFileSync(file, "utf8");
      const lines = original.split("\n");
      assert.equal(lines[row.line - 1], "> " + row.text);
      lines[row.line - 1] += " (limited to the preview)";
      writeFileSync(file, lines.join("\n"));
      check(expected, row.document + ":" + row.line);
      writeFileSync(file, original);
    }
    check([], "After restoring the passages");
    console.log("Cumulus passage edits", { claims: Object.keys(required).length, watched: cases.length - 1, controls: 3 });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const binary = process.env.CUMULUS_BIN ? resolve(process.env.CUMULUS_BIN) : "cumulus";
  await withPinnedSources(binary, (repos) => exercise(binary, repos));
}
