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

function formalPaths(workflow: string): string[] {
  const lines = workflow.split("\n").map(line => line.trim());
  const skip = 'echo "formal=false" >> "$GITHUB_OUTPUT"';
  const end = lines.indexOf(skip);
  assert.ok(end > 0 && end === lines.lastIndexOf(skip), "expected one formal selector");
  assert.deepEqual(lines.slice(end, end + 4), [skip, "else", 'echo "formal=true" >> "$GITHUB_OUTPUT"', "fi"]);
  const start = lines.lastIndexOf('if git diff --quiet --no-renames "$BASE" "$HEAD" -- \\', end - 1);
  assert.ok(start >= 0 && start + 1 < end, "expected a path list before formal=false");
  return lines.slice(start + 1, end).flatMap((line, index, block) => {
    const suffix = index === block.length - 1 ? "; then" : " \\";
    assert.ok(line.endsWith(suffix), "expected a continued path list ending in ; then");
    return line.slice(0, -suffix.length).replaceAll("'", "").split(/\s+/);
  });
}

it("rejects an incomplete formal selector even when the sealed selector is intact", () => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  assert.throws(() => formalPaths(workflow.replace("formal=false", "other=false")));
  assert.throws(() => formalPaths(workflow.replace('echo "formal=false"', 'broken\n echo "formal=false"')));
});

it("selects every sign-in model and comparison input, including removed files", () => {
  const paths = formalPaths(readFileSync(".github/workflows/ci.yml", "utf8"));
  const match = spawnSync("git", ["ls-files", "-z", "--", ...paths], { encoding: "utf8", timeout: 5000 });
  assert.equal(match.status, 0, match.stderr);
  const files = new Set(match.stdout.split("\0"));
  for (const input of [
    ".github/workflows/ci.yml", ".node-version", "package.json", "package-lock.json",
    "specs/lean/Main.lean", "specs/lean/VaporTown/Auth.lean", "specs/lean/lean-toolchain",
    "specs/tla/AuthProtocol.tla", "specs/tla/AuthProtocol.cfg", "specs/tla/AuthProtocol.rate.cfg",
    "scripts/run-tla.mjs", "packages/contracts/src/auth.ts", "packages/domain/src/auth-machine.ts",
    "packages/domain/src/auth-service.ts", "packages/adapters/src/d1-auth-store.ts",
    "tests/pbt/auth-pbt.test.ts", "tests/pbt/auth-oracle.test.ts", "tests/pbt/d1-control-storage-pbt.test.ts",
    "tests/support/auth-commands.ts",
    "tests/support/auth-window.ts", "tests/integration/d1-auth.test.ts", "tests/integration/ci-gate.test.ts",
    "tests/dst/music-dj-session.test.ts",
  ]) assert.ok(files.has(input), `${input} must select the formal checks`);
  assert.ok(!files.has("README.md"));
});

it("requires TLC and the built Lean comparison unless the selector explicitly says false", () => {
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const lean = workflow.match(/^  lean:\n((?:    .*\n)+)/m)?.[1];
  const tla = workflow.match(/^  tla:\n((?:    .*\n)+)/m)?.[1];
  assert.ok(lean && tla);
  for (const job of [lean, tla]) {
    assert.match(job, /^    needs: \[changes\]$/m);
    assert.doesNotMatch(job, /^    if:|continue-on-error/m);
  }
  assert.match(tla, /^        if: needs\.changes\.outputs\.formal != 'false'\n        run: npm run spec:tla$/m);
  const runs = [...lean.matchAll(/^        if: needs\.changes\.outputs\.formal != 'false'\n        run: (npm .*)$/gm)];
  assert.deepEqual(runs.map(match => match[1]), [
    "npm ci --ignore-scripts", "npm run spec:lean", "npm run test:auth-oracle",
  ]);
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  assert.equal(pkg.scripts["test:auth-oracle"],
    "VAPOR_REQUIRE_AUTH_ORACLE=1 node --import tsx --test tests/pbt/auth-oracle.test.ts");
});
