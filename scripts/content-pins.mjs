// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { CLI_VERSION, CUMULUS_VERSION, MAC_VERSION, VLINT_VERSION } from "../apps/web/src/data/product.ts";
import { verifyPinnedBinary } from "./content-binary.mjs";
import { archiveRelease } from "./content-browser.mjs";

export const sourceRepos = {
  cumulus: "cumulus", vapor: "vapor", spec: "vapor-spec", vlint: "vlint",
  reset: "vapor-plugin-claude-reset", browser: "vapor-browser", mac: "vapor-mac",
  trail: "vapor-trail", "trail-standalone": "vapor-trail", music: "vapor-music",
};

const run = promisify(execFile);
const read = (path) => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
export const registry = read("cumulus.json");

// The Music guide and skill use the package installed by the web build.
// Match the version in both the tag and filename before resolving the release.
export function musicTag(url) {
  const match = /^https:\/\/github\.com\/vaportown\/vapor-music\/releases\/download\/v(\d{1,9}\.\d{1,9}\.\d{1,9})\/vapor-music-\1\.tgz$/.exec(url);
  assert.ok(match && match[0] === url, "Expected a versioned Vapor Music release");
  return "v" + match[1];
}

// Local queries and CI use the same release commits. CI also checks the
// Cumulus pin against the signed release that provided its executable.
export const pins = {
  cumulus: { tag: "v" + CUMULUS_VERSION, commit: "695a7616e96f3b8a59818feea76d75e8ae1b95ad" },
  reset: { branch: "main", commit: "e91a082b0a1891272ce86778aa97a7869879012a" },
  spec: { commit: read(".spec/lock.json").commit },
  browser: {
    tag: archiveRelease(registry, read("apps/web/src/data/browser-archive.json")).tag,
    commit: "c044c1fa0e38f311899bc5ad45948445d51298e5",
  },
  mac: { tag: "v" + MAC_VERSION, commit: "3b67911968faa3237d0b0abd7342feac6995d21d" },
  music: {
    tag: musicTag(read("apps/web/package.json").dependencies["vapor-music"]),
    commit: "ddb92c7505e6c2408e81496e08d36c9dde7eb449",
  },
  // The host ships one companion. Its rate table can predate the standalone release.
  trail: { tag: "v0.6.7", commit: "a21248ae8ef1c03716dd1fef3d26bd2ade6f46de" },
  "trail-standalone": { tag: "v0.6.9", commit: "0813de007788b6540150ceb4c16b9353c499861e" },
  vlint: { tag: "v" + VLINT_VERSION, commit: "fe7540e00e3a2bec288d6ad61c785813c08812c6" },
  vapor: { tag: "v" + CLI_VERSION, commit: "90295b968a874e595e99f0cf4664ae82708d5c19" },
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

export function literalSourcePath(file) {
  return typeof file === "string" && (/^\w[\w.-]*(?:\/\w[\w.-]*)*$/.test(file)
    || /^(?:\w[\w.-]*\/)*\w+(?:\+\w+)+\.swift$/.test(file)
    || file === ".spec/index.json" || file === ".spec/lock.json"
    || /^\.github\/workflows\/\w[\w.-]*\.ya?ml$/.test(file));
}

export function sourceFiles(alias, claims) {
  const sources = Object.values(claims).flatMap((claim) => claim.sources ?? []);
  assert.ok(Object.hasOwn(sourceRepos, alias), "Unknown source repository");
  const files = [...new Set(sources.filter((s) => s.repository === alias).map((s) => s.path))];
  assert.ok(files.length, "Expected registered source files");
  // Reserve 64 bytes per path for the mode, type, object ID, and delimiters
  // in ls-tree -z. This also covers the slash and NUL in each sparse pattern.
  let bytes = 0;
  for (const file of files) {
    assert.ok(literalSourcePath(file), "Expected a literal source path");
    bytes += Buffer.byteLength(file) + 64;
    assert.ok(bytes <= 16 * 1024, alias + " exceeds the Git source path budget of 16 KiB");
  }
  return files;
}

export async function checkout(dir, alias, pin, claims = registry.claims) {
  const files = sourceFiles(alias, claims);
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

// Wait for every checkout to settle before removing the shared directory.
// Queries can emit JSON on stdout, so keep source diagnostics in the caller.
export async function withPinnedSources(binary, handle, selectedAlias) {
  // A probe reads only the edited file. Full checks need every source.
  if (selectedAlias !== undefined) assert.ok(Object.hasOwn(pins, selectedAlias), "Unknown source repository");
  const sources = selectedAlias === undefined ? Object.entries(pins) : [[selectedAlias, pins[selectedAlias]]];
  const version = await verifyPinnedBinary(binary);
  const dir = mkdtempSync(join(tmpdir(), "vapor-content-"));
  try {
    const jobs = await Promise.allSettled(sources.map(async ([alias, pin]) => {
      const { path } = await checkout(dir, alias, pin);
      return [alias, path];
    }));
    const repos = Object.fromEntries(jobs.map((job) => {
      if (job.status === "rejected") throw job.reason;
      return job.value;
    }));
    return await handle(repos, version);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
