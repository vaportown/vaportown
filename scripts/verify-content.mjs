// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { CUMULUS_VERSION, VLINT_VERSION } from "../apps/web/src/data/product.ts";
import { archiveRelease } from "./content-browser.mjs";
import { review, sourceRepos } from "./content-review.mjs";

const run = promisify(execFile);
const read = (path) => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
export const registry = read("cumulus.json");

// Both commands start from the same reviewed commits. CI also checks the
// Cumulus pin against the signed release that provided its executable.
export const pins = {
  cumulus: { tag: "v" + CUMULUS_VERSION, commit: "4e003a0d70e941aa3c2b12f0a31c7175826cdde5" },
  spec: { commit: read(".spec/lock.json").commit },
  browser: {
    tag: archiveRelease(registry, read("apps/web/src/data/browser-archive.json")).tag,
    commit: "ae34a5edcde0bb987760093d2ea5f7178225b3a3",
  },
  mac: { tag: "v0.14.27", commit: "cec22339307e8e813d9998b41db75731bd2a181c" },
  trail: { tag: "v0.6.6", commit: "fc4ddb0f4bf7f9703383621896dad55494f7a9b8" },
  vlint: { tag: "v" + VLINT_VERSION, commit: "1bf2c6c977fd0bef3361d3b562a1041c59898740" },
  vapor: { tag: "v0.7.25", commit: "d63828efe319155aba84067c7980eb61b1ca7a77" },
};
export const releaseTag = /^v\d{1,9}\.\d{1,9}\.\d{1,9}$/;

export function verifyRelease({ commit, tag, version }) {
  assert.match(commit, /^[0-9a-f]{40}$/);
  assert.equal(tag, pins.cumulus.tag);
  assert.equal(version, CUMULUS_VERSION);
  return commit;
}

// A temporary, template-free repository only receives literal files. Keep
// credentials, hooks, global checkout filters, and URL rewrites out of it.
const git = (cwd, ...args) => run("git", ["-c", "http.followRedirects=false", ...args], {
  cwd, timeout: 30_000,
  env: {
    PATH: process.env.PATH, LC_ALL: "C", GIT_TERMINAL_PROMPT: "0", GIT_ALLOW_PROTOCOL: "https",
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: devNull,
  },
});

export async function checkout(dir, alias, pin, claims = registry.claims) {
  const sources = Object.values(claims).flatMap((claim) => claim.sources ?? []);
  assert.ok(Object.hasOwn(sourceRepos, alias), "Unknown source repository");
  const files = [...new Set(sources.filter((s) => s.repository === alias).map((s) => s.path))];
  assert.ok(files.length && files.length <= 100, "Expected registered source files");
  for (const file of files) assert.match(file, /^\w[\w.-]*(?:\/\w[\w.-]*)*$/, "Expected a literal source path");
  const path = join(dir, alias);
  await git(dir, "init", "--quiet", "--template=", path);
  await git(path, "remote", "add", "origin", "https://github.com/vaportown/" + sourceRepos[alias] + ".git");
  await git(path, "sparse-checkout", "set", "--no-cone", "--", ...files.map((name) => "/" + name));

  async function select({ tag, commit }) {
    assert.match(commit, /^[0-9a-f]{40}$/);
    if (tag !== undefined) assert.match(tag, releaseTag);
    const ref = tag === undefined ? commit : "refs/tags/" + tag;
    await git(path, "fetch", "--quiet", "--no-tags", "--depth=1", "--filter=blob:none", "origin", ref);
    const actual = (await git(path, "rev-parse", "FETCH_HEAD^{commit}")).stdout.trim();
    assert.equal(actual, commit, alias + ": unexpected source for " + ref);
    const entries = (await git(path, "ls-tree", "-z", commit, "--", ...files)).stdout;
    for (const entry of entries.split("\0").filter(Boolean)) {
      assert.match(entry, /^100(?:644|755) blob [0-9a-f]{40}\t/);
      assert.ok(files.includes(entry.split("\t")[1]));
    }
    await git(path, "checkout", "--quiet", "--detach", commit);
  }
  await select(pin);
  return { path, select };
}

if (import.meta.main) {
  const dir = mkdtempSync(join(tmpdir(), "vapor-content-"));
  try {
    const commit = verifyRelease({
      commit: process.env.CUMULUS_COMMIT,
      tag: process.env.CUMULUS_TAG,
      version: (await run("cumulus", ["--version"])).stdout.trim(),
    });
    assert.equal(commit, pins.cumulus.commit, "Update the signed Cumulus action and commit together");
    const jobs = await Promise.allSettled(Object.entries(pins).map(async ([alias, pin]) => {
      const { path } = await checkout(dir, alias, pin);
      console.log("Cumulus source", sourceRepos[alias], pin.commit);
      return [alias, path];
    }));
    const repos = Object.fromEntries(jobs.map((job) => {
      if (job.status === "rejected") throw job.reason;
      return job.value;
    }));
    review("cumulus", repos);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
