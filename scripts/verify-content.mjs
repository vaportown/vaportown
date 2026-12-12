// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Only this verification step needs the network. Building the site and
// reviewing a set of local checkouts both work offline.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { CUMULUS_VERSION, VLINT_VERSION } from "../apps/web/src/data/product.ts";
import { archiveRelease } from "./content-browser.mjs";
import { review, sourceRepos } from "./content-review.mjs";

const run = promisify(execFile);
const read = (path) => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
const sources = Object.values(read("cumulus.json").claims).flatMap((claim) => claim.sources ?? []);
const release = "v" + CUMULUS_VERSION;

export function verifyRelease({ commit, tag, version }) {
  assert.match(commit, /^[0-9a-f]{40}$/);
  assert.equal(tag, release);
  assert.equal(version, CUMULUS_VERSION);
  return commit;
}

export async function checkout(dir, alias, ref, expected) {
  const repo = sourceRepos[alias];
  assert.ok(repo, "Unknown source alias " + alias);
  const path = join(dir, alias);
  const git = (...args) => run("git", ["-C", path, ...args]);
  assert.match(expected, /^[0-9a-f]{40}$/);
  assert.match(ref, /^(?:refs\/tags\/v\d+\.\d+\.\d+|[0-9a-f]{40})$/);
  const files = sources.filter((s) => s.repository === alias).map((s) => "/" + s.path);
  assert.ok(files.length, "No sources registered for " + alias);
  await run("git", ["init", "--quiet", path]);
  await git("remote", "add", "origin", "https://github.com/vaportown/" + repo + ".git");
  await git("sparse-checkout", "set", "--no-cone", "--", ...new Set(files));
  await git("fetch", "--quiet", "--no-tags", "--depth=1", "--filter=blob:none", "origin", ref);
  const commit = (await git("rev-parse", "FETCH_HEAD^{commit}")).stdout.trim();
  assert.equal(commit, expected, alias + ": unexpected source for " + ref);
  await git("checkout", "--quiet", "--detach", commit);
  console.log("Cumulus source", repo, commit);
  return [alias, path];
}

if (import.meta.main) {
  const dir = mkdtempSync(join(tmpdir(), "vapor-content-"));
  try {
    const commit = verifyRelease({
      commit: process.env.CUMULUS_COMMIT,
      tag: process.env.CUMULUS_TAG,
      version: (await run("cumulus", ["--version"])).stdout.trim(),
    });
    const spec = read(".spec/lock.json").commit;
    const browser = archiveRelease(read("cumulus.json"), read("apps/web/src/data/browser-archive.json"));
    const jobs = await Promise.allSettled([
      checkout(dir, "cumulus", "refs/tags/" + release, commit),
      checkout(dir, "spec", spec, spec),
      checkout(dir, "browser", "refs/tags/" + browser.tag, "5f44b2a2bb5d91317e5407e933c0b6dfb1f69067"),
      checkout(dir, "mac", "refs/tags/v0.14.27", "cec22339307e8e813d9998b41db75731bd2a181c"),
      checkout(dir, "trail", "refs/tags/v0.6.6", "fc4ddb0f4bf7f9703383621896dad55494f7a9b8"),
      checkout(dir, "vlint", "refs/tags/v" + VLINT_VERSION, "0f3e1d187129e704e69fe6ac7cc86bc7c1b534d5"),
      checkout(dir, "vapor", "refs/tags/v0.7.24", "e2aba4d416eb5489d80436eb987b9c0382b6d16e"),
    ]);
    const repos = Object.fromEntries(jobs.map((job) => {
      if (job.status === "rejected") throw job.reason;
      return job.value;
    }));
    review("cumulus", repos);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
