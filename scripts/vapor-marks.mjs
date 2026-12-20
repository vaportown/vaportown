#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Vendor the shared brand marks from a pinned, immutable Vapor UI source release.
//
//   node scripts/vapor-marks.mjs          download the release, verify it, and rewrite apps/web/public/marks/
//   node scripts/vapor-marks.mjs --check  verify apps/web/public/marks/ offline against the pinned index
//
// To update, raise VERSION, set ARCHIVE_SHA256 from the release's SHA256SUMS, run the script,
// and set INDEX_SHA256 to the hash it prints.

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const VERSION = "0.1.14";
const ARCHIVE_SHA256 = "8619e3fb03facda11a9c48db02ab5899704f2e9f8ca997a7e8a49ee1cfe9bce6";
export const INDEX_SHA256 = "d108d4eec2e0956a2f3af46dd27befaa974610c3766a4eee46fd792eb203a8dd";

const root = fileURLToPath(new URL("..", import.meta.url));
export const marksDir = join(root, "apps/web/public/marks");
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");

export function checkVendored(dir = marksDir, { pinnedIndex = true } = {}) {
  const problems = [];
  const indexBytes = readFileSync(join(dir, "index.json"));
  if (pinnedIndex && sha256(indexBytes) !== INDEX_SHA256) problems.push(`index.json differs from Vapor UI ${VERSION}: run node scripts/vapor-marks.mjs`);
  const index = JSON.parse(indexBytes.toString("utf8"));
  if (sha256(readFileSync(join(dir, "LICENSES.txt"))) !== index.licenses) problems.push("LICENSES.txt differs from the index");
  const expected = new Set(["index.json", "LICENSES.txt"]);
  for (const [id, mark] of Object.entries(index.marks)) {
    const name = mark.file.replace(/^files\//, "");
    expected.add(name);
    const path = join(dir, name);
    if (!existsSync(path)) problems.push(`${id}: missing ${name}`);
    else if (sha256(readFileSync(path)) !== mark.sha256) problems.push(`${id}: ${name} differs from the index`);
  }
  for (const file of readdirSync(dir)) if (!expected.has(file)) problems.push(`${file}: not in Vapor UI ${VERSION}`);
  return problems;
}

async function vendor() {
  const name = `vapor-ui-v${VERSION}.tar.gz`;
  const url = `https://github.com/vaportown/vapor-ui/releases/download/v${VERSION}/${name}`;
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  const digest = sha256(archive);
  if (digest !== ARCHIVE_SHA256) throw new Error(`${name}: sha256 ${digest} differs from the pin`);
  const scratch = mkdtempSync(join(tmpdir(), "vapor-marks-"));
  try {
    writeFileSync(join(scratch, name), archive);
    execFileSync("tar", ["-xzf", join(scratch, name), "-C", scratch, `vapor-ui-v${VERSION}/marks`]);
    const source = join(scratch, `vapor-ui-v${VERSION}`, "marks");
    // Assemble and verify the new folder first, so a failure leaves the vendored marks untouched.
    const staged = join(scratch, "staged");
    mkdirSync(staged);
    for (const file of ["index.json", "LICENSES.txt"]) copyFileSync(join(source, file), join(staged, file));
    for (const file of readdirSync(join(source, "files"))) copyFileSync(join(source, "files", file), join(staged, file));
    const problems = checkVendored(staged, { pinnedIndex: false });
    if (problems.length) throw new Error(problems.join("\n"));
    rmSync(marksDir, { recursive: true, force: true });
    cpSync(staged, marksDir, { recursive: true });
    console.log(`archive ${digest}\nindex   ${sha256(readFileSync(join(marksDir, "index.json")))}`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  try {
    if (args.length === 0) await vendor();
    else if (args.length === 1 && args[0] === "--check") {
      const problems = checkVendored();
      if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
      console.log(`marks match Vapor UI ${VERSION}`);
    } else { console.error("usage: node scripts/vapor-marks.mjs [--check]"); process.exit(2); }
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
