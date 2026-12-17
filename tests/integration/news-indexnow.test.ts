// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

it("only restores state.json from a successful run of the same workflow on main", t => {
  const dir = mkdtempSync(join(tmpdir(), "indexnow-state-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const run = { path: ".github/workflows/indexnow.yml", event: "workflow_run", head_branch: "main",
    head_repository: { full_name: "team/site" }, status: "completed", conclusion: "success" };
  const attempts = [run, { ...run, head_branch: "topic" }, { ...run, conclusion: "failure" },
    { ...run, path: ".github/workflows/ci.yml" }, { ...run, head_repository: { full_name: "fork/site" } }];
  const artifacts = attempts.map((entry, i) => {
    writeFileSync(join(dir, "run-" + (i + 1)), JSON.stringify(entry));
    return { id: 11 + i, name: "indexnow-fingerprints", expired: false, created_at: "2026-04-0" + (i + 1),
      workflow_run: { id: i + 1 } };
  });
  const fake = `gh() {
    case "$2" in
      */artifacts\\?*) cat "$RUNNER_TEMP/artifacts" ;;
      */runs/*) cat "$RUNNER_TEMP/run-$(basename "$2")" ;;
      */artifacts/11/zip) echo accepted ;;
      *) echo "unexpected artifact" >&2; return 1 ;;
    esac
  }
  unzip() {
    [[ "$1" == -p && "$3" == state.json && "$(cat "$2")" == accepted ]] || return 1
    echo '{"https://vapor.town/":"known"}'
  }\n`;
  const state = join(dir, "state");
  const execute = (entries: typeof artifacts) => {
    writeFileSync(join(dir, "artifacts"), JSON.stringify({ artifacts: entries }));
    return spawnSync("bash", ["--noprofile", "--norc", "-ec", fake + script("previous")], {
      env: { GITHUB_REPOSITORY: "team/site", RUNNER_TEMP: dir, STATE: state, PATH: "/usr/bin:/bin" },
      encoding: "utf8",
    });
  };
  assert.equal(execute([]).status, 0);
  assert.notEqual(execute(artifacts.slice(1)).status, 0);
  assert.equal(existsSync(join(state, "state.json")), false);
  const valid = execute(artifacts);
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(readFileSync(join(dir, "before.json"), "utf8"), '{"https://vapor.town/":"known"}\n');
  assert.equal(readFileSync(join(state, "state.json"), "utf8"), readFileSync(join(dir, "before.json"), "utf8"));
});
