// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { inspect, latest, latestSource, passagesFor, print, relatedClaims, reviewAliases } from "../../scripts/content-upstream.mjs";
import { checkout, literalSourcePath, musicTag, pins, registry, sourceFiles, sourceRepos } from "../../scripts/content-pins.mjs";

function release(tag: string) {
  return {
    tag_name: tag, target_commitish: "main", immutable: true, prerelease: false, draft: false,
    html_url: "https://github.com/vaportown/vapor-trail/releases/tag/" + tag,
  };
}

it("shows a shared selection once and keeps the other findings for each guide", () => {
  const lines: string[] = [];
  const passages = [{ document: "llms-full.txt", extractedLine: 7 }, { document: "guide.md", extractedLine: 8 }];
  const line = { path: "version.rs", kind: "line", problem: "expected line absent", changed: true };
  const range = { path: "forum.rs", kind: "range", changed: true };
  const link = { id: "forum", passages };
  print({
    alias: "vapor", status: "changed", pin: pins.vapor, release: { tag: "v1.0.0", commit: "a".repeat(40) },
    sources: [
      { ...line, uses: { install: [2], forum: [1] } },
      { ...range, uses: { forum: [3] } }, { ...range, uses: { forum: [6] } },
    ],
    claims: [
      { id: "install", status: "failed", reasons: ["version.rs expected line absent"], passages },
      { id: "forum", status: "failed", reasons: ["version.rs expected line absent", "forum.rs changed", "forum.rs changed"], passages },
      { id: "child", status: "review", reasons: ["review forum"], passages },
    ],
    citations: [
      { ...link, status: "moved", url: "old#L1", suggestedUrl: "new#L3" },
      { ...link, status: "changed", url: "old#L4" },
    ],
    versionLeads: [], pending: ["another.guide"],
  }, (...parts: unknown[]) => lines.push(parts.join(" ")));
  const text = lines.join("\n");
  assert.equal(text.split("version.rs").length, 2);
  assert.match(text, /install\[2\].*forum\[1\]/);
  assert.match(text, /failed  forum .*guide\.md:8\n +forum\.rs.*\[3,6\]/);
  assert.match(text, /child.*review forum.*guide\.md:8/);
  assert.match(text, /another\.guide/);
  assert.match(text, /changed.*old#L4[\s\S]*moved.*new#L3/);
  assert.doesNotMatch(text, /old#L1|llms-full/);
});

it("resolves the release tag itself and never accepts a branch instead of the source commit", async () => {
  await fc.assert(fc.asyncProperty(fc.nat(99999), fc.stringMatching(/^[0-9a-f]{40}$/), async (patch, commit) => {
    const tag = "v0.6." + patch;
    const requests: string[] = [];
    const actual = await latest("trail-standalone", async (url: string) => {
      requests.push(url);
      return requests.length === 1 ? JSON.stringify(release(tag)) : commit;
    });
    assert.deepEqual(requests, ["releases/latest", "commits/refs/tags/" + tag].map((s) =>
      "https://api.github.com/repos/vaportown/vapor-trail/" + s));
    assert.deepEqual(actual, { tag, commit });
  }));
});

it("refuses cross-repository releases, mutable tags, and malformed refs before fetching sources", async () => {
  const valid = release("v1.2.3");
  for (const bad of [
    { draft: true }, { prerelease: true }, { immutable: false }, { immutable: undefined },
    { html_url: "https://github.com/other/vapor-trail/releases/tag/v1.2.3" },
    ...["main", "v1.0.0-rc1", "--help", "v1.2.3^{}", "v1.2.3\n", "../../path"].map(release),
  ]) {
    let lookups = 0;
    await assert.rejects(latest("trail", async () => {
      lookups++;
      return JSON.stringify({ ...valid, ...bad });
    }));
    assert.equal(lookups, 1);
  }
  await assert.rejects(latest("trail", async (url: string) => url.endsWith("latest") ? JSON.stringify(valid) : "main"));
  for (const alias of ["toString", "__proto__", "../x", "spec"]) {
    await assert.rejects(latest(alias, () => assert.fail("Unexpected request")), /Choose a release/);
  }
  for (const path of ["../root", "*", ".git/config", "a/[0]", "-option", "x//y"]) {
    await assert.rejects(checkout("unused", "trail", pins.trail, { test: { sources: [{ repository: "trail", path }] } }),
      /literal source path/);
  }
});

it("fits the registered paths and bounds Git arguments and tree output by bytes", () => {
  for (const alias of Object.keys(pins)) assert.ok(sourceFiles(alias, registry.claims).length);
  const select = (paths: string[]) => sourceFiles("vapor", {
    guide: { sources: paths.map((path) => ({ repository: "vapor", path })) },
    other: { sources: [{ repository: "mac", path: "unrelated.swift" }] },
  });
  assert.equal(select(Array.from({ length: 111 }, (_, i) => `crates/part/src/page-${i}.rs`)).length, 111);
  assert.throws(() => select([]), /registered source/);
  const treeBytes = (paths: string[]) => Buffer.byteLength(
    paths.map((path) => "100755 blob " + "f".repeat(40) + "\t" + path + "\0").join(""),
  );
  const exact = Array.from({ length: 128 }, (_, n) => String(n).padStart(74, "x"));
  assert.equal(treeBytes(exact), 16 * 1024);
  assert.deepEqual(select([...exact, ...exact]), exact);
  assert.throws(() => select([exact[0]! + "x", ...exact.slice(1)]), /path budget/);
  fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 240 }), { minLength: 1, maxLength: 180 }), (widths) => {
    const paths = widths.map((width, i) => `src/${i}/${"a".repeat(width)}`);
    const bytes = treeBytes(paths);
    assert.ok(Buffer.byteLength(paths.map((path) => "/" + path + "\0").join("")) <= bytes);
    if (bytes <= 16 * 1024) assert.deepEqual(select([...paths, ...paths]), paths);
    else assert.throws(() => select(paths), /path budget/);
  }));
});

it("keeps a Swift extension name literal in a Git path and a source URL", () => {
  const file = "Sources/VaporApp/PoolStore+Setup.swift";
  assert.deepEqual(sourceFiles("mac", {
    setup: { sources: [{ repository: "mac", path: file }] },
  }), [file]);
  assert.equal(new URL(file, "https://example.org/").pathname, "/" + file);
  assert.equal(literalSourcePath("Profile+Actions.swift"), true);
  for (const path of ["Sources+App/View.swift", "View+Edit.swift/part", "View+Edit.ts",
    "View%2BEdit.swift", "View Edit.swift", "+Edit.swift", "View+.swift", "View++Edit.swift",
    "../View+Edit.swift", ".git/View+Edit.swift", "View+*.swift", "View+Edit.swift\n"]) {
    assert.equal(literalSourcePath(path), false, path);
  }
});

it("admits literal workflow files without opening up arbitrary hidden paths", () => {
  for (const claim of Object.values(registry.claims) as {sources?: {repository?: string, path: string}[]}[]) {
    for (const source of claim.sources ?? []) if (source.repository) assert.equal(literalSourcePath(source.path), true);
  }
  assert.equal(literalSourcePath(".github/workflows/release-build.yml"), true);
  for (const name of [".spec/index.json", ".spec/lock.json"]) {
    assert.equal(literalSourcePath(name), true);
    for (const extra of ["x/", "../", "./", "//", "*", "?"]) {
      assert.equal(literalSourcePath(extra + name), false);
      assert.equal(literalSourcePath(name + extra), false);
    }
  }
  assert.equal(literalSourcePath(".spec/repo.json"), false);
  assert.equal(literalSourcePath(".spec/index.json\\n"), false);
  for (const path of [".github", ".git/config", ".github/other.yml", ".github/workflows/.git.yml",
    ".github/workflows/x.yml\n", ".github/workflows/a/b.yaml", ".github/workflows/x.txt",
    "x/.github/workflows/job.yml", ".github/workflows/job.yml/../a", null, ["README.md"]]) {
    assert.equal(literalSourcePath(path), false);
  }
  fc.assert(fc.property(fc.stringMatching(/^[a-z][a-z0-9_-]{0,20}$/), fc.constantFrom(".yml", ".yaml"),
    fc.constantFrom(".", "-", "*", "!", "../", "[a]", "/", "\\", ":", "\0"), (name, ext, insert) => {
      const prefix = ".github/workflows/";
      assert.ok(literalSourcePath(prefix + name + ext));
      assert.equal(literalSourcePath(prefix + insert + name + ext), false);
    }));
});

it("keeps the CLI guide on the specification used by its release", async () => {
  const alias = "cli-spec";
  const never = () => assert.fail("The CLI release selects its spec");
  assert.equal((await inspect(alias, never, never)).status, "locked");
  assert.equal(sourceRepos[alias], sourceRepos.spec);
  const sources = registry.claims["tools.spec.title"].sources;
  const rule = sources.find((source: { repository?: string }) => source.repository === alias);
  assert.ok(rule);
  assert.ok(rule.url.startsWith("https://github.com/vaportown/vapor-spec/blob/" + pins[alias].commit + "/" + rule.path + "#L"));
});

it("checks the archived helper at an exact source commit without treating it as a release", async () => {
  for (const alias of ["spec", "reset"]) {
    await assert.rejects(latest(alias, () => assert.fail("Unexpected request")), /Choose a release/);
  }
  const never = () => assert.fail("Unexpected lookup");
  assert.equal((await inspect("spec", never, never)).status, "locked");
  const pin = pins.reset;
  const source = async () => ({ commit: pin.commit });
  assert.equal((await inspect("reset", source, never)).status, "unchanged");
  for (const commit of ["main", "", "-v", "../", "a".repeat(39), pin.commit + "x", "x".repeat(40)]) {
    const failed = await inspect("reset", async () => ({ commit }), never);
    assert.equal(failed.status, "unavailable");
    assert.match(failed.error ?? "", /source commit/);
  }
  await fc.assert(fc.asyncProperty(fc.stringMatching(/^[0-9a-f]{40}$/), async (commit) => {
    fc.pre(commit !== pin.commit);
    const calls: string[] = [];
    const candidate = await latestSource("reset", async (url: string) => {
      calls.push(url);
      return commit;
    });
    assert.deepEqual(calls, ["https://api.github.com/repos/vaportown/vapor-plugin-claude-reset/commits/refs/heads/main"]);
    const result = await inspect("reset", async () => candidate, async (alias: string, before: { tag?: string }, after: { commit: string }) => {
      assert.equal(alias, "reset");
      assert.deepEqual(before, pin);
      assert.deepEqual(after, { commit });
      return passagesFor(alias, before.tag, [{
        watches: ["cli.claude-reset"], document: "docs/reset.md", extractedLine: 1, signals: ["version"],
        text: "Vapor Trail 0.6.6",
      }], [{ id: "cli.claude-reset" }]);
    });
    assert.equal(result.status, "changed");
    assert.equal(result.claims?.[0].passages.length, 1);
    assert.deepEqual(result.versionLeads, []);
  }));
  await assert.rejects(latestSource("trail", never), /source branch/);
  await assert.rejects(latestSource("__proto__", never), /source branch/);
});

it("includes downstream claims and their prerequisites while excluding unrelated products", () => {
  assert.deepEqual(Object.keys(pins).sort(), Object.keys(sourceRepos).sort());
  const plan = [{ id: "direct" }, { id: "child" }, { id: "leaf" }];
  const claims = {
    leaf: { dependsOn: ["child", "parent"] }, other: { dependsOn: ["parent"] },
    child: { dependsOn: ["direct"] }, parent: { sources: [{ repository: "mac" }] },
    direct: { sources: [{ repository: "trail" }] },
  };
  assert.deepEqual(Object.keys(relatedClaims({ claims }, plan)), ["leaf", "child", "parent", "direct"]);
});

it("finds old install commands without mistaking another product for the reviewed release", () => {
  fc.assert(fc.property(fc.nat(99999), (patch) => {
    const tag = "v0.6." + patch;
    const text = [
      "Vapor Trail 0.2.0 shipped last year",
      "gh release download " + tag + " --repo vaportown/vapor",
      "gh release download v0.2.0 --repo vaportown/vapor-trail",
      "Requires " + tag,
    ];
    const rows = text.map((text, i) => ({
      text, document: "index.md", extractedLine: i + 1, signals: ["version"], watches: i === 3 ? ["install"] : [],
    }));
    for (const alias of ["trail", "trail-standalone"]) {
      const result = passagesFor(alias, tag, rows, []);
      assert.deepEqual(result.versionLeads.map((p) => p.extractedLine), [3, 1, 4]);
    }
  }));
});

it("keeps exact source citations visible without assigning unrelated releases to the CLI", () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 999999 }), (patch) => {
    const tag = "v0.7." + patch;
    const base = "https://github.com/vaportown/vapor/";
    const rows = [
      ["docs/guide.md", base + "blob/" + tag + "/file.rs#L10"],
      ["docs/guide/index.html", "Vapor " + tag],
      ["docs/guide.md", base + "tree/" + tag + "/docs"],
      ["docs/guide.md", "https://raw.githubusercontent.com/vaportown/vapor/" + tag + "/README.md"],
      ["docs/guide.md", "git clone " + base + "tree/" + tag + "0/lib"],
      ["blog/story.md", base + "releases/download/" + tag + "/vapor.tgz"],
      ["llms-full.txt", "Vapor " + tag],
      ["docs/guide.md", "https://github.com/vaportown/vapor-browser/blob/" + tag + "/file.rs"],
      ["download.md", "gh release download " + tag + " --repo vaportown/vapor"],
      ["docs/guide.md", "Vapor Browser " + tag],
      ["docs/guide.md", "https://github.com/other/vaportown/vapor/blob/" + tag + "/test"],
      ["docs/guide.md", "Vapor 0.7.0 works with Vapor Browser " + tag],
      ["docs/guide.md", "https://github.com/vaportown/vapor/tree/" + tag + "-preview/file"],
    ].map(([document, text], i) => ({ document, text, extractedLine: i + 1, signals: ["version"], watches: [] }));
    const { versionLeads } = passagesFor("vapor", tag, rows, []);
    assert.equal(versionLeads[0].extractedLine, 9);
    const lines = (filtered: typeof versionLeads) => filtered.map(({ extractedLine }) => extractedLine).sort((a, b) => a - b);
    assert.deepEqual(lines(versionLeads.filter((r) => r.pinned)), [1, 2, 3, 4, 6, 7, 9]);
    assert.deepEqual(lines(versionLeads.filter((r) => !r.pinned)), [5, 12]);
    assert.deepEqual(lines(versionLeads.filter((r) => r.kind === "citation")), [1, 3, 4, 5]);
    assert.deepEqual(lines(versionLeads.filter((r) => r.scope === "history")), [6]);
    assert.deepEqual(lines(versionLeads.filter((r) => r.scope === "feed")), [7]);
  }));
});

it("binds the Music release tag to the installed tarball", () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 99999 }), n => {
    const version = "2.9." + n;
    const url = "https://github.com/vaportown/vapor-music/releases/download/v" + version + "/vapor-music-" + version + ".tgz";
    assert.equal(musicTag(url), "v" + version);
    for (const bad of [url.replace("vapor-music/", "other/"), url.replace("/v2.", "/v3."), url + "?query", url + "\n"]) {
      assert.throws(() => musicTag(bad), /Vapor Music release/);
    }
  }));
});

it("tracks supervised OpenCode against its released CLI independently of older examples", async () => {
  const alias = "vapor-opencode";
  assert.deepEqual(reviewAliases("vapor"), ["vapor", alias, "vapor-guide"]);
  assert.deepEqual(reviewAliases(alias), [alias]);
  assert.equal(sourceRepos[alias], sourceRepos.vapor);
  const release = pins[alias];
  const result = await inspect(alias, () => release, () => assert.fail("Unchanged release"));
  assert.equal(result.status, "unchanged");
  assert.ok(registry.claims["cli.opencode"].sources.some(source =>
    "repository" in source && source.repository === alias && source.path.endsWith("/opencode.rs")));
});

it("checks standalone Trail releases without changing the host's rate table", async () => {
  const companion = pins.trail;
  const standalone = "trail-standalone";
  assert.deepEqual(reviewAliases("trail"), ["trail", standalone, "trail-guide"]);
  assert.deepEqual(reviewAliases(standalone), [standalone]);
  assert.deepEqual(reviewAliases(), Object.keys(pins));
  assert.equal(sourceRepos[standalone], sourceRepos.trail);
  assert.equal((await inspect("trail", () => assert.fail("The host selects its companion"))).status, "bundled");
  const sources = registry.claims["trail.install"].sources;
  const version = companion.tag.slice(1);
  for (const [repository, path, line] of [
    ["vapor", "scripts/stage-trail.sh", "version=" + version],
    ["trail", "Cargo.toml", 'version = "' + version + '"'],
    ["vapor", "crates/vapor-providers/src/trail.rs", 'pub const EXECUTABLE: &str = "vapor-trail-' + version + '";'],
  ]) {
    assert.ok(sources.some((s: { repository?: string; path: string; line?: string }) =>
      s.repository === repository && s.path === path && s.line === line));
  }
  assert.ok(sourceFiles("trail", registry.claims).includes("data/rates.json"));
  assert.ok(!sourceFiles(standalone, registry.claims).includes("data/rates.json"));
  assert.ok(sourceFiles(standalone, registry.claims).includes("src/index.rs"));
  const changed = { tag: "v99.0.0", commit: "f".repeat(40) };
  const result = await inspect(standalone, async () => changed, async (alias: string, base: unknown, candidate: unknown) => {
    assert.equal(alias, standalone);
    assert.deepEqual(base, pins[standalone]);
    assert.deepEqual(candidate, changed);
    return { claims: [], versionLeads: [] };
  });
  assert.equal(result.status, "changed");
});
