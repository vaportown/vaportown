// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Perturb a copy of the published text. The checkout, evidence, and search
// index are read-only throughout. Use --on-disk for full scans of a sample.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { registry, withPinnedSources } from "./content-pins.mjs";
import { previewRows, reviewPath, serialize, stagePublished } from "./content-review.mjs";

const root = resolve(import.meta.dirname, "..");
const qualifier = " (limited to the preview)";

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

// Each edit includes its first newline. An embedded "> " can start a
// duplicate. Skip suffixes whose lengths match no first line before
// hashing them, since one line can contain many quotes.
function indexPassageStarts(text, offsets) {
  const firstLine = (at) => text.slice(at, text.indexOf("\n", at));
  const lengths = new Set(offsets.map((at) => firstLine(at).length));
  const starts = new Map();
  let end = -1;
  for (let at = text.indexOf("> "); at >= 0; at = text.indexOf("> ", at + 2)) {
    if (at > end) end = text.indexOf("\n", at);
    if (!lengths.has(end - at)) continue;
    const key = text.slice(at, end);
    if (!starts.has(key)) starts.set(key, []);
    starts.get(key).push(at);
  }
  return (from, before) => starts.get(firstLine(from)).some(
    (at) => at !== from && text.startsWith(before, at));
}

// Edit each published passage independently, including every unwatched
// passage as a control. Expand by whole lines when adjacent labels repeat.
// The surrounding text makes the edit unambiguous and stays byte-identical.
export function* passageSuites(files, claims, byteLimit = 6 * 1024 * 1024) {
  const parents = new Map();
  for (const [id, claim] of Object.entries(claims)) {
    for (const dependency of claim.dependsOn ?? []) {
      if (!parents.has(dependency)) parents.set(dependency, []);
      parents.get(dependency).push(id);
    }
  }
  // Compute the expected literals separately from the native matcher.
  // Adding a space after a command can complete a second watch.
  const mentions = Object.entries(claims).flatMap(([id, claim]) =>
    (claim.mentions ?? []).map((literal) => ({ literal, id })));
  const width = mentions.reduce((n, { literal }) => Math.min(n, literal.length), 3);
  const byPrefix = Map.groupBy(mentions, ({ literal }) => literal.slice(0, width));
  const impacts = (row) => {
    const original = "> " + row.text;
    const edited = original + qualifier;
    const ids = new Set(), prior = new Set();
    // Appending the qualifier preserves every original match. Its end
    // offset tells us whether the match needed the added text.
    for (let at = 0; at <= edited.length - width; at++) {
      const candidates = byPrefix.get(edited.slice(at, at + width));
      if (!candidates) continue;
      for (const { literal, id } of candidates) {
        if (!edited.startsWith(literal, at)) continue;
        if (at + literal.length <= original.length) prior.add(id);
        ids.add(id);
      }
    }
    assert.deepEqual([...prior].sort(), [...row.watches].sort(), row.document + ":" + row.line);
    for (const id of ids) for (const parent of parents.get(id) ?? []) ids.add(parent);
    return [...ids].sort();
  };
  let cases = {}, bytes = 32, work = 0, page = 0;
  for (const [path, rows] of files) {
    page++;
    const text = serialize(rows);
    const size = Buffer.byteLength(text);
    const offsets = [0];
    for (const row of rows) offsets.push(offsets.at(-1) + row.text.length + 4);
    const repeated = indexPassageStarts(text, offsets.slice(0, -1));
    for (const [i, row] of rows.entries()) {
      assert.equal(row.line, 2 * i + 1);
      const end = offsets[i] + row.text.length + 2;
      let span = 0, from, before;
      do {
        from = offsets[Math.max(0, i - span)];
        before = text.slice(from, offsets[Math.min(i + span + 1, rows.length)] - 1);
        span = span ? span * 2 : 1;
      } while (repeated(from, before));
      const offset = end - from;
      const after = before.slice(0, offset) + qualifier + before.slice(offset);
      const key = "page." + page + ".line." + row.line;
      const item = { kind: "document", path, before, after, expect: impacts(row) };
      const cost = Buffer.byteLength(JSON.stringify(item)) + key.length + 4;
      assert.ok(32 + cost <= byteLimit, path + ":" + row.line + ": edit exceeds the suite budget");
      // Cumulus caps a suite at 8 MiB and cumulative work at 2 GiB.
      if (bytes + cost > byteLimit || work + size > 512 * 1024 * 1024) {
        yield { version: 1, cases };
        cases = {};
        bytes = 32;
        work = 0;
      }
      cases[key] = item;
      bytes += cost;
      work += size;
    }
  }
  if (Object.keys(cases).length) yield { version: 1, cases };
}

export function exercise(binary, repos, onDisk = false) {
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
    if (!onDisk) {
      let batches = 0, edits = 0;
      for (const suite of passageSuites(stage.files, stage.registry.claims)) {
        writeFileSync(join(cwd, "cumulus.tests.json"), JSON.stringify(suite));
        execFileSync(binary, ["test", ...bindings], { ...opts, stdio: "inherit" });
        edits += Object.keys(suite.cases).length;
        batches++;
      }
      assert.equal(edits, rows.length);
      assert.ok(edits && rows.some((row) => row.watches.length === 0));
      check([], "After replaying the edits");
      console.log("Cumulus passage edits", { batches, edits, watched: rows.filter((row) => row.watches.length).length });
      return;
    }
    const cases = passageCases(rows, stage.registry.claims);
    for (const { row, expected } of cases) {
      const name = reviewPath(row.document);
      assert.ok(stage.files.has(name));
      const file = join(cwd, name);
      const original = readFileSync(file, "utf8");
      const lines = original.split("\n");
      assert.equal(lines[row.line - 1], "> " + row.text);
      lines[row.line - 1] += qualifier;
      writeFileSync(file, lines.join("\n"));
      check(expected, row.document + ":" + row.line);
      writeFileSync(file, original);
    }
    check([], "After restoring the passages");
    const controlEdits = cases.filter(({ expected }) => !expected.length).length;
    console.log("Cumulus passage edits", {
      claims: Object.keys(required).length, watched: cases.length - controlEdits, controlEdits, cleanScans: 2,
    });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const binary = process.env.CUMULUS_BIN ? resolve(process.env.CUMULUS_BIN) : "cumulus";
  const args = process.argv.slice(2);
  assert.ok(!args.length || (args.length === 1 && args[0] === "--on-disk"), "Expected --on-disk or no options");
  await withPinnedSources(binary, (repos) => exercise(binary, repos, args.length === 1));
}
