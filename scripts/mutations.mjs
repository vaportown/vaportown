// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Run npm run test:mutations after npm ci.
// One worker has five minutes. Review survivors in .mutations/run-*/results.json.
// Add a test for any change that breaks the contract. An incomplete run fails.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";

function line(file, needle) {
  const lines = readFileSync(file, "utf8").split("\n");
  const matches = lines.flatMap((text, i) => text.includes(needle) ? [i + 1] : []);
  if (matches.length !== 1) throw Error(`Expected one match for ${needle} in ${file}`);
  return `${file}:${matches[0]}-${matches[0]}`;
}

// Resolve each decision by its source text so edits above it cannot move the check.
const mutate = [
  line("packages/domain/src/hlc.ts", "Math.max(loc.counter, rem.counter)"),
  line("packages/domain/src/hlc.ts", "if (nextCounter > HLC_MAX_COUNTER)"),
  line("packages/domain/src/sync-engine.ts", "nextWriteOps > SYNC_MAX_MONTHLY_WRITE_OPS"),
  line("packages/domain/src/sync-engine.ts", "nextD1Bytes > SYNC_D1_MAX_BYTES"),
];
const command = "node --import tsx --test packages/domain/test/sync-boundaries.test.ts";
const inputs = ["packages/domain/src/**", "packages/domain/test/sync-boundaries.test.ts", "packages/domain/package.json"];

mkdirSync(".mutations", { recursive: true });
const dir = mkdtempSync(".mutations/run-");
const report = `${dir}/results.json`;
const config = `${dir}/stryker.json`;
writeFileSync(config, JSON.stringify({
  mutate, concurrency: 1, testRunner: "command", commandRunner: { command },
  coverageAnalysis: "off", plugins: [], timeoutMS: 10000,
  ignorePatterns: ["**", "!package.json", ...inputs.map(path => "!" + path)],
  tempDirName: `${dir}/tmp`, reporters: ["clear-text", "json"], jsonReporter: { fileName: report },
}));

// A separate process group keeps interruption local to this run on macOS and Linux.
const child = spawn(process.execPath, [
  process.env.npm_execpath, "exec", "--yes", "--ignore-scripts", "--prefer-offline",
  "--package=@stryker-mutator/core@10.2.0", "--", "stryker", "run", config,
], { detached: true, stdio: "inherit" });
function stop() {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"]);
  else process.kill(-child.pid, "SIGKILL");
}
const timer = setTimeout(stop, 300_000);
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
try {
  const [code] = await once(child, "exit");
  if (code !== 0) throw Error("Mutation run failed, timed out, or was interrupted.");
  const { files } = JSON.parse(readFileSync(report, "utf8"));
  for (const range of mutate) {
    const [path, span] = range.split(":");
    const number = Number(span.split("-")[0]);
    const results = files[path]?.mutants.filter(m => m.location.start.line === number);
    if (!results?.length || results.some(m => !["Killed", "Survived"].includes(m.status))) {
      throw Error(`Incomplete mutation results for ${range}. See ${report}`);
    }
  }
} finally {
  clearTimeout(timer);
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
  rmSync(`${dir}/tmp`, { recursive: true, force: true });
}
