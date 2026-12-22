// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { CLI_SPEC_COMMIT, CLI_VERSION, CUMULUS_VERSION, MAC_VERSION, OPENCODE_CLI_VERSION, VLINT_VERSION } from "../apps/web/src/data/product.ts";
import { verifyPinnedBinary } from "./content-binary.mjs";
import { archiveRelease } from "./content-browser.mjs";

const products = {
  cumulus: "cumulus", vapor: "vapor", "vapor-opencode": "vapor", spec: "vapor-spec", "cli-spec": "vapor-spec", vlint: "vlint",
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
  // Editorial changes can ship independently of a binary or a product's spec pin.
  "cumulus-guide": { branch: "main", commit: "1d799a6b1016e030ccddb7d98b7cb3d3eb006ab3" },
  "vlint-guide": { branch: "main", commit: "f748211c2f2711d786c3de771ab8c2e469028198" },
  "spec-guide": { branch: "main", commit: "c843d8bf559e13d4ad5714f2a373e717fd7346fc" },
  "vapor-guide": { branch: "main", commit: "dca77253e3c4318d1f61caa1333471a367416939" },
  "mac-guide": { branch: "main", commit: "cebb0cb24f4b8086063873e981d0217c0b3979cd" },
  "browser-guide": { branch: "main", commit: "39cc87fbed71333da18579f74be7a0227968fabc" },
  "trail-guide": { branch: "main", commit: "55339d6f57c5027e90c118d2ff12ad7e67a909df" },
  "music-guide": { branch: "main", commit: "957ff9e9be34434205fb8baaf1c52b8fc4cee52a" },
  cumulus: { tag: "v" + CUMULUS_VERSION, commit: "a2c2a25498ecee0b355a11164f9812b3170c0760" },
  reset: { branch: "main", commit: "e91a082b0a1891272ce86778aa97a7869879012a" },
  spec: { commit: read(".spec/lock.json").commit },
  "cli-spec": { commit: CLI_SPEC_COMMIT },
  browser: {
    tag: archiveRelease(registry, read("apps/web/src/data/browser-archive.json")).tag,
    commit: "bf6d355e02e51aeb2666e2710432d303a6020204",
  },
  mac: { tag: "v" + MAC_VERSION, commit: "e26875e85cdad2c555b50e695da959051ab0255b" },
  music: {
    tag: musicTag(read("apps/web/package.json").dependencies["vapor-music"]),
    commit: "957ff9e9be34434205fb8baaf1c52b8fc4cee52a",
  },
  // The host ships one companion. Its rate table can predate the standalone release.
  trail: { tag: "v0.6.10", commit: "4ecd36112f5e2aa63b45008e9ea2d11c537275c9" },
  "trail-standalone": { tag: "v0.6.9", commit: "0813de007788b6540150ceb4c16b9353c499861e" },
  vlint: { tag: "v" + VLINT_VERSION, commit: "f748211c2f2711d786c3de771ab8c2e469028198" },
  vapor: { tag: "v" + CLI_VERSION, commit: "05fb627e9205c6ab5ae740d18a87c9f583998531" },
  "vapor-opencode": { tag: "v" + OPENCODE_CLI_VERSION, commit: "b94a93998de9b965dfc927a7901cfe29303ba262" },
};

// A guide always lives in the same repository as its product.
export const guideProducts = Object.keys(pins)
  .filter(key => key.endsWith("-guide"))
  .map(key => key.slice(0, -"-guide".length));
export const sourceRepos = {
  ...products,
  ...Object.fromEntries(guideProducts.map(name => [name + "-guide", products[name]])),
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
  // The OpenCode pin names real CLI files. Keep checking both sides of each edit.
  const openCodeSources = new Set(sourceFiles("vapor-opencode", claims));
  for (const [id, entry] of Object.entries(cases)) {
    const { path, ...edit } = entry;
    const { before, after, repository, ...fields } = edit;
    const upstream = ["vapor", "mac", "trail"].includes(String(repository));
    const pinned = repository === "vapor-opencode" && typeof path === "string" && openCodeSources.has(path);
    const content = upstream ? fields : pinned ? edit : entry;
    assert.doesNotMatch(JSON.stringify([id, content]), /\b(?:accounts?|tasks?)\b/i, id);
  }
}

export async function checkout(dir, alias, pin, claims = registry.claims) {
  const files = sourceFiles(alias, claims);
  const path = join(dir, alias);
  await git(dir, "init", "--quiet", "--template=", path);
  await git(path, "remote", "add", "origin", "https://github.com/vaportown/" + sourceRepos[alias] + ".git");
  await git(path, "sparse-checkout", "set", "--no-cone", "--", ...files.map((name) => "/" + name));

  // A changed guide compares both revisions twice, first as text and then
  // with Cumulus. Reuse verified commits from this sparse checkout only.
  const verified = new Set();
  async function select({ tag, commit }) {
    assert.match(commit, /^[0-9a-f]{40}$/);
    if (tag === undefined && verified.has(commit)) {
      await git(path, "checkout", "--quiet", "--detach", commit);
      return;
    }
    if (tag !== undefined) assert.match(tag, releaseTag);
    const ref = tag === undefined ? commit : "refs/tags/" + tag;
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
    verified.add(commit);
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
