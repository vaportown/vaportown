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
  assert.deepEqual(needs, ["changes", "static-core", "mission-hosts-24", "navigation", "sealed-flight"]);
  assert.match(gate, /^          WEB: \$\{\{ needs\.changes\.outputs\.web \}\}$/m);
  const bindings = [...gate.matchAll(/^          (\w+): \$\{\{ needs\.([\w-]+)\.result \}\}$/gm)];
  assert.deepEqual(bindings.map(match => match[2]), needs);
  const script = gate.match(/^        run: \|\n((?:          .*\n)+)/m)?.[1];
  assert.ok(script);

  const green = {
    WEB: "true",
    ...Object.fromEntries(bindings.map(match => [match[1]!, "success"])),
  };
  const run = (env: Record<string, string>) =>
    spawnSync("bash", ["--noprofile", "--norc", "-ec", script], { env }).status;
  assert.equal(run(green), 0);
  assert.equal(run({ ...green, WEB: "false", NAVIGATION: "skipped" }), 0);
  for (const web of ["", "invalid"]) {
    assert.equal(run({ ...green, WEB: web }), 1, `WEB=${web} must block the build`);
    assert.equal(run({ ...green, WEB: web, NAVIGATION: "skipped" }), 1, `WEB=${web} must block skipped navigation`);
  }
  for (const result of ["success", "failure", "cancelled", ""]) {
    assert.equal(
      run({ ...green, WEB: "false", NAVIGATION: result }),
      1,
      `WEB=false NAVIGATION=${result} must block the build`,
    );
  }
  for (const [, key] of bindings) {
    for (const result of ["failure", "cancelled", "skipped", ""]) {
      assert.equal(run({ ...green, [key!]: result }), 1, `${key}=${result} must block the build`);
      if (key !== "NAVIGATION") {
        assert.equal(
          run({ ...green, WEB: "false", NAVIGATION: "skipped", [key!]: result }),
          1,
          `WEB=false ${key}=${result} must block the build`,
        );
      }
    }
  }
});
