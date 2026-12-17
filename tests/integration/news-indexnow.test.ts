// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";

const workflow = readFileSync(".github/workflows/indexnow.yml", "utf8");
function script(id: string) {
  const step = workflow.split(/^      - /m).find(s => s.includes("id: " + id + "\n"));
  const shell = step?.match(/^        run: \|\n((?:          .*\n)+)/m)?.[1];
  assert.ok(shell);
  return shell;
}

it("skips a confirmed no-deploy and requires the exact run and attempt receipt on success", t => {
  const dir = mkdtempSync(join(tmpdir(), "indexnow-job-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const output = join(dir, "output");
  const fake = `gh() {
    if [[ "$1" == api ]]; then
      [[ "$2" == repos/team/site/actions/runs/443/attempts/2/jobs ]] || return 1
      printf '%s' "$RESULT"
      return 0
    fi
    [[ "$*" == "run download 443 --repo team/site --name vaportown-deploy-443-2 --dir $RUNNER_TEMP/deployment" ]] || return 1
    [[ "$RESULT" == success && "$MISSING" == false ]] || return 1
    mkdir "$RUNNER_TEMP/deployment"
    printf '{}' > "$RUNNER_TEMP/deployment/deploy.json"
  }\n`;
  function check(result: string, missing = false) {
    writeFileSync(output, "");
    const test = spawnSync("bash", ["--noprofile", "--norc", "-ec", fake + script("deployment")], {
      env: { RESULT: result, MISSING: String(missing), GITHUB_REPOSITORY: "team/site", DEPLOY_ID: "443",
        ATTEMPT: "2", RUNNER_TEMP: dir, GITHUB_OUTPUT: output },
    });
    return { status: test.status, skip: readFileSync(output, "utf8").trim() };
  }
  assert.deepEqual(check("skipped"), { status: 0, skip: "skip=true" });
  for (const result of ["", "failure", "cancelled", "success\nskipped"]) assert.notEqual(check(result).status, 0);
  assert.notEqual(check("success", true).status, 0);
  assert.deepEqual(check("success"), { status: 0, skip: "" });
  assert.equal(workflow.match(/if: steps\.deployment\.outputs\.skip != 'true'/g)?.length, 2);
  const deploy = readFileSync(".github/workflows/deploy.yml", "utf8");
  assert.ok(deploy.includes("name: Deploy to vapor.town"));
  assert.ok(deploy.includes("name: vaportown-deploy-${{ github.run_id }}-${{ github.run_attempt }}"));
});

it("only the manual dispatch uses the live site without a build receipt", t => {
  const dir = mkdtempSync(join(tmpdir(), "indexnow-submit-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const state = join(dir, "state.json");
  writeFileSync(state, "{}");
  writeFileSync(join(dir, "before.json"), "{}");
  const run = (event: string, all = "") => {
    const result = spawnSync("bash", ["--noprofile", "--norc", "-ec", 'node() { printf "%s\\n" "$@"; }\n' + script("submit")], {
      env: { RUNNER_TEMP: dir, GITHUB_EVENT_NAME: event, STATE: state, ALL: all, GITHUB_OUTPUT: join(dir, "output") },
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim().split("\n");
  };
  const args = ["scripts/indexnow.mjs", "--state", state];
  assert.deepEqual(run("workflow_run"), [...args, "--deploy-receipt", join(dir, "deployment/deploy.json")]);
  assert.deepEqual(run("workflow_dispatch"), args);
  assert.deepEqual(run("workflow_dispatch", "--all"), [...args, "--all"]);
});
