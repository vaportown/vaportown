// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { withExampleRepository } from "../../scripts/content-examples.mjs";

it("keeps the Cumulus sample commit out of a Git hook's caller", (t) => {
  const outer = mkdtempSync(join(tmpdir(), "example-caller-"));
  t.after(() => rmSync(outer, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: devNull };
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8", stdio: "pipe" }).trim();
  git(outer, "init", "--quiet", "--template=");
  git(outer, "-c", "user.name=Test", "-c", "user.email=test@example.org", "commit", "--allow-empty", "-qm", "Original");
  git(outer, "update-ref", "refs/remotes/origin/main", "HEAD");
  writeFileSync(join(outer, "draft.txt"), "staged");
  git(outer, "add", "draft.txt");
  writeFileSync(join(outer, "draft.txt"), "unfinished");
  const exclude = join(outer, "exclude");
  writeFileSync(exclude, "cumulus.json\n");
  const index = join(outer, ".git/index");
  const refs = git(outer, "show-ref", "--head");
  const before = readFileSync(index);
  const caller = process.env;
  try {
    process.env = {
      ...env, TMPDIR: outer, GIT_DIR: join(outer, ".git"), GIT_INDEX_FILE: index, GIT_WORK_TREE: outer,
      GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.excludesFile", GIT_CONFIG_VALUE_0: exclude,
    };
    const sample = { registry: "{}", readme: "Example", guide: "Install", platforms: "{}" };
    withExampleRepository(sample, (dir: string) => {
      assert.equal(git(dir, "rev-parse", "HEAD"), git(dir, "rev-parse", "refs/remotes/origin/main"));
      assert.deepEqual(git(dir, "ls-tree", "--name-only", "HEAD").split("\n"),
        ["README.md", "cumulus.json", "install.md", "platforms.json"]);
    });
  } finally {
    process.env = caller;
  }
  assert.equal(git(outer, "show-ref", "--head"), refs);
  assert.deepEqual(readFileSync(index), before);
  assert.equal(git(outer, "show", ":draft.txt"), "staged");
  assert.equal(readFileSync(join(outer, "draft.txt"), "utf8"), "unfinished");
});
