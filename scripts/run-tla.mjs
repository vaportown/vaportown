#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const specPath = resolve(repoRoot, "specs/tla/AuthProtocol.tla");
const model = readFileSync(specPath, "utf8");

function findTlaJar() {
  const candidates = [
    process.env.TLA2TOOLS_JAR,
    "/tmp/tla2tools.jar",
    resolve(repoRoot, "specs/tla/tla2tools.jar"),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

const jarPath = findTlaJar();
if (!jarPath) {
  console.error("[tla] tla2tools.jar not found.");
  console.error("[tla] Checked: $TLA2TOOLS_JAR, /tmp/tla2tools.jar, specs/tla/tla2tools.jar");
  console.error("[tla] Install hint:");
  console.error(
    "  curl -fsSL https://github.com/tlaplus/tlaplus/releases/latest/download/tla2tools.jar -o /tmp/tla2tools.jar",
  );
  console.error("  # or set TLA2TOOLS_JAR=/path/to/tla2tools.jar");
  process.exit(2);
}

const javaCheck = spawnSync("java", ["-version"], { encoding: "utf8" });
if (javaCheck.error || javaCheck.status !== 0) {
  console.error("[tla] Java runtime not found on PATH.");
  console.error("[tla] Install a JDK (e.g. `brew install openjdk`) and ensure `java` is on PATH.");
  process.exit(2);
}

function check(config, source, label, violation) {
  // Keep state files, error traces and deliberately faulty models out of the checkout.
  const work = mkdtempSync(resolve(tmpdir(), "auth-tlc-"));
  try {
    writeFileSync(resolve(work, "AuthProtocol.tla"), source);
    const args = [
      "-XX:+UseParallelGC", "-cp", resolve(jarPath), "tlc2.TLC",
      "-workers", config === "AuthProtocol.cfg" ? "auto" : "1",
      "-config", resolve(repoRoot, "specs/tla", config), "AuthProtocol.tla",
    ];
    const result = spawnSync("java", args, { cwd: work, encoding: "utf8", timeout: 90_000 });
    if (result.error) throw result.error;
    const log = result.stdout + result.stderr;
    if (violation) {
      assert.equal(result.status, 12, log);
      assert.ok(log.includes(`Invariant ${violation} is violated`), log);
      console.log(`[tla] ${label} rejected by ${violation}`);
    } else {
      assert.equal(result.status, 0, log);
      assert.match(log, /Model checking completed\. No error has been found\./);
      const counts = log.match(/(\d+) states generated, (\d+) distinct states found, 0 states left/);
      assert.ok(counts && Number(counts[2]) > 1, log);
      console.log(`[tla] ${label} passed (${counts[1]} generated, ${counts[2]} distinct)`);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const focused = "AuthProtocol.rate.cfg";
check("AuthProtocol.cfg", model, "full protocol");
check(focused, model, "two tokens, one request per window");

// Each control must fail for its intended reason. A smaller token set or a
// clock that never reaches equality would let at least one mistake survive.
function mutate(before, after) {
  assert.equal(model.split(before).length, 2, `Expected one occurrence of ${before}`);
  return model.replace(before, after);
}
check(focused, mutate("Len(recent) < MaxRequestsPerWindow", "TRUE"),
  "missing rate guard", "RateLimitBounded");
check(focused, mutate("h + RateLimitWindowMs >= tNow", "h + RateLimitWindowMs > tNow"),
  "exclusive cutoff", "RateLimitByIssuance");
