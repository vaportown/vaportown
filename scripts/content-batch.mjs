// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The site reviews source passages and rendered passages under the same claim
// IDs. Share the verdict only. Cumulus checks each ledger and fingerprint.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const limit = 8 * 1024 * 1024;
const encode = (value) => JSON.stringify(value, null, 2) + "\n";

function load(dir, name, max) {
  const path = join(dir, name);
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size <= max, "Expected a bounded review file " + name);
  return readFileSync(path);
}

function save(files) {
  const dir = mkdtempSync(join(tmpdir(), "vapor-review-"));
  try {
    for (const [name, data] of Object.entries(files)) {
      writeFileSync(join(dir, name), data, { flag: "wx", mode: 0o600 });
    }
    return dir;
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

export function jointReview(binary, root, candidate, repos, [command, ...args]) {
  const run = (cwd, input) => {
    const paths = cwd === root ? repos : { ...repos, site: root };
    const bindings = Object.entries(paths).flatMap(([alias, path]) => ["--repo", alias + "=" + path]);
    const ids = command === "prepare" ? args : [];
    return execFileSync(binary, [command, ...ids, ...bindings], {
      cwd, input, maxBuffer: limit, stdio: ["pipe", "pipe", "pipe"],
    });
  };

  if (command === "prepare") {
    const source = JSON.parse(run(root));
    const pages = JSON.parse(run(candidate));
    for (const [plan, other, label] of [[source, pages, "source"], [pages, source, "published"]]) {
      const separate = Object.keys(plan.decisions).filter((id) => !Object.hasOwn(other.decisions, id));
      if (separate.length) console.error("Review separately (" + label + ") " + separate.join(", "));
      for (const id of separate) delete plan.decisions[id];
    }
    return save({ "decisions.json": encode(source), "inputs.json": encode({ source, pages }) });
  }

  const raw = load(args[0], "decisions.json", limit);
  // Keep every byte for the native decoder, including duplicate keys. No
  // result leaves this process until both record-batch calls have succeeded.
  const sourceNext = run(root, raw);
  const submitted = JSON.parse(raw);
  const inputs = load(args[0], "inputs.json", 3 * limit);
  const saved = JSON.parse(inputs);
  assert.ok(inputs.equals(Buffer.from(encode(saved))), "Use the untouched inputs.json");
  assert.equal(saved.source.base, submitted.base, "The worksheet belongs to another source review");
  const decisions = {};
  for (const [id, { fingerprint, assessment, evidence }] of Object.entries(submitted.decisions)) {
    assert.equal(saved.source.decisions[id]?.fingerprint, fingerprint, "Different source input for " + id);
    const page = saved.pages.decisions[id];
    assert.ok(page && page.assessment === null && page.evidence === "", "Expected a pending page for " + id);
    decisions[id] = { ...page, assessment, evidence };
  }
  const pagesNext = run(candidate, encode({ ...saved.pages, decisions }));
  return save({ "source.next.json": sourceNext, "public.next.json": pagesNext });
}
