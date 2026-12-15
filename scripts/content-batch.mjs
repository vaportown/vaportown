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

function readWorksheet(dir) {
  const path = join(dir, "decisions.json");
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.size <= limit, "Expected decisions.json up to 8 MiB");
  return readFileSync(path);
}

function save(files) {
  const dir = mkdtempSync(join(tmpdir(), "vapor-review-"));
  try {
    for (const [name, data] of Object.entries(files)) {
      assert.ok(Buffer.byteLength(data) <= limit, name + " exceeds 8 MiB");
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
    // Keep the two values on the same row. A worksheet copied into a
    // fresh directory must carry its original page fingerprints with it.
    source.base += ":" + pages.base;
    for (const [id, row] of Object.entries(source.decisions)) {
      row.fingerprint += ":" + pages.decisions[id].fingerprint;
    }
    return save({ "decisions.json": JSON.stringify(source, null, 2) + "\n" });
  }

  const raw = readWorksheet(args[0]);
  const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(raw);
  const { base, decisions } = JSON.parse(text);
  const pair = /^[a-f0-9]{64}:[a-f0-9]{64}$/;
  assert.match(base, pair, "Use the base from --both prepare");
  for (const [id, row] of Object.entries(decisions)) {
    assert.match(row.fingerprint, pair, "Keep both fingerprints for " + id);
  }
  // Project only unescaped digest fields. Re-encoding a parsed object
  // would hide duplicate keys from the native decoder. Each side checks
  // its own original base and fingerprints before we issue either result.
  const field = /("(?:base|fingerprint)"\s*:\s*")([a-f0-9]{64}):([a-f0-9]{64})"/g;
  const sourceNext = run(root, text.replace(field, '$1$2"'));
  const pagesNext = run(candidate, text.replace(field, '$1$3"'));
  return save({ "source.next.json": sourceNext, "public.next.json": pagesNext });
}
