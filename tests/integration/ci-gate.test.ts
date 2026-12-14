// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { it } from "node:test";

it("the required build check reports every failed, cancelled, or skipped prerequisite", () => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const gate = workflow.match(/^  static:\n((?:    .*\n)+)/m)?.[1];
  assert.ok(gate);
  assert.match(gate, /^    name: Static, unit & build$/m);
  assert.match(gate, /^    if: always\(\)$/m);
  const needs = gate.match(/^    needs: \[([^\]]+)\]$/m)?.[1]?.split(", ");
  assert.deepEqual(needs, ["static-core", "mission-hosts-24", "navigation"]);
  const bindings = [...gate.matchAll(/^          (\w+): \$\{\{ needs\.([\w-]+)\.result \}\}$/gm)];
  assert.deepEqual(bindings.map(match => match[2]), needs);
  const script = gate.match(/^        run: \|\n((?:          .*\n)+)/m)?.[1];
  assert.ok(script);

  const green = Object.fromEntries(bindings.map(match => [match[1]!, "success"]));
  const run = (env: Record<string, string>) =>
    spawnSync("bash", ["--noprofile", "--norc", "-ec", script], { env }).status;
  assert.equal(run(green), 0);
  for (const key of Object.keys(green)) {
    for (const result of ["failure", "cancelled", "skipped", ""]) {
      assert.equal(run({ ...green, [key]: result }), 1, `${key}=${result} must block the build`);
    }
  }
});
