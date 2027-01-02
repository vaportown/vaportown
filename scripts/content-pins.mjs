// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { CUMULUS_VERSION, verifyPinnedBinary } from "./content-binary.mjs";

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

// CI checks the installed Cumulus against the signed release that provided it.
export const cumulusRelease = { tag: "v" + CUMULUS_VERSION, commit: "6d510c4e41b3dfa9f37393bf2de758e06527fdf2" };

// Local queries and CI read the same commits.
export const pins = {
  // The README of Vapor Music can change without a release.
  "music-guide": { branch: "main", commit: "957ff9e9be34434205fb8baaf1c52b8fc4cee52a" },
  music: {
    tag: musicTag(read("apps/web/package.json").dependencies["vapor-music"]),
    commit: "957ff9e9be34434205fb8baaf1c52b8fc4cee52a",
  },
  vapor: { tag: "v0.8.7", commit: "3e5470ebfbf1f95fc924dc9938f6ca7a1ab722d3" },
  "vapor-work": { tag: "v0.8.14", commit: "08607094d705695a49a13facc33bd18f46323270" },
  "vapor-missions": { tag: "v0.8.18", commit: "2fe1c4b203102634f43db940d06eac1f5bd93b0a" },
  "vapor-connections": { branch: "main", commit: "4851f313cc46edea4f0c14266a42ac6b0f750b9a" },
  "vapor-grok": { tag: "v0.8.28", commit: "ee41947802b3c807c9046e9c21ba7502503afeef" },
  "vapor-grok-source": { branch: "main", commit: "ed074e12db5b6ea95c210bf461f0701976b6d633" },
  "trail-grok": { tag: "v0.6.27", commit: "57b29238c83eddfe0f9c3017ec4117eb7db336eb" },
  "vapor-release": { tag: "v0.8.13", commit: "351c96ef368014f6bbbffcb7725b67642bd9d234" },
};
export const sourceRepos = {
  "music-guide": "vapor-music", music: "vapor-music", vapor: "vapor", "vapor-release": "vapor",
  "vapor-grok": "vapor", "vapor-grok-source": "vapor", "trail-grok": "vapor-trail",
  "vapor-work": "vapor", "vapor-missions": "vapor", "vapor-connections": "vapor",
};
const releaseTag = /^v\d{1,9}\.\d{1,9}\.\d{1,9}$/;

export function verifyRelease({ commit, tag, version }) {
  assert.match(commit, /^[0-9a-f]{40}$/);
  assert.equal(tag, cumulusRelease.tag);
  assert.equal(version, CUMULUS_VERSION);
  assert.equal(commit, cumulusRelease.commit, "Update the signed Cumulus action and commit together");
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

// No option, glob, hidden file, or parent folder.
const literalSourcePath = (file) => /^\w[\w.-]*(?:\/\w[\w.-]*)*$/.test(file);

const sourcePathBudget = 16 * 1024;
// A regular blob in ls-tree -z has a six-digit mode, type, full SHA-1,
// tab, literal path, and NUL. The executable mode takes the same space.
// The slash and NUL in each sparse pattern fit inside this allowance.
const treeEntryOverhead = Buffer.byteLength("100644 blob " + "0".repeat(40) + "\t\0");

export function sourceFiles(alias, claims) {
  const sources = Object.values(claims).flatMap((claim) => claim.sources ?? []);
  assert.ok(Object.hasOwn(sourceRepos, alias), "Unknown source repository");
  const files = [...new Set(sources.filter((s) => s.repository === alias).map((s) => s.path))];
  assert.ok(files.length, "Expected registered source files");
  let bytes = 0;
  for (const file of files) {
    assert.ok(literalSourcePath(file), "Expected a literal source path");
    bytes += Buffer.byteLength(file) + treeEntryOverhead;
    assert.ok(bytes <= sourcePathBudget, alias + " exceeds the Git source path budget of 16 KiB");
  }
  return files;
}

export function verifyReviewNames(claims = registry.claims, cases = read("cumulus.tests.json").cases) {
  for (const [id, claim] of Object.entries(claims)) {
    const { sources, mentions, terms, targets, ...prose } = claim;
    assert.doesNotMatch(JSON.stringify(prose), /\b(?:accounts?|tasks?)\b/i, id);
  }
  // An edit case of Vapor's source quotes that source, so only the rest of the entry is ours.
  for (const [id, entry] of Object.entries(cases)) {
    const { path, before, after, ...fields } = entry;
    const content = entry.repository === "vapor" ? fields : entry;
    assert.doesNotMatch(JSON.stringify([id, content]), /\b(?:accounts?|tasks?)\b/i, id);
  }
}

export async function checkout(dir, alias, { tag, commit }, claims = registry.claims) {
  const files = sourceFiles(alias, claims);
  assert.match(commit, /^[0-9a-f]{40}$/);
  if (tag !== undefined) assert.match(tag, releaseTag);
  const path = join(dir, alias);
  const ref = tag === undefined ? commit : "refs/tags/" + tag;
  await git(dir, "init", "--quiet", "--template=", path);
  await git(path, "remote", "add", "origin", "https://github.com/vaportown/" + sourceRepos[alias] + ".git");
  await git(path, "sparse-checkout", "set", "--no-cone", "--", ...files.map((name) => "/" + name));
  await git(path, "fetch", "--quiet", "--no-tags", "--depth=1", "--filter=blob:none", "origin", ref);
  const actual = (await git(path, "rev-parse", "FETCH_HEAD^{commit}")).stdout.trim();
  assert.equal(actual, commit, alias + ": unexpected source for " + ref);
  const entries = (await git(path, "ls-tree", "-z", commit, "--", ...files)).stdout;
  assert.ok(Buffer.byteLength(entries) <= sourcePathBudget, alias + " exceeds the Git tree output budget of 16 KiB");
  for (const entry of entries.split("\0").filter(Boolean)) {
    assert.match(entry, /^100(?:644|755) blob [0-9a-f]{40}\t/);
    assert.ok(files.includes(entry.split("\t")[1]));
  }
  await git(path, "checkout", "--quiet", "--detach", commit);
  return path;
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
    const jobs = await Promise.allSettled(sources.map(async ([alias, pin]) => [alias, await checkout(dir, alias, pin)]));
    const repos = Object.fromEntries(jobs.map((job) => {
      if (job.status === "rejected") throw job.reason;
      return job.value;
    }));
    return await handle(repos, version);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
