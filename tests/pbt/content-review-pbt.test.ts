// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { it } from "node:test";
import fc from "fast-check";
import { attachWatches, extractHtml, inventory, parseQuery, previewPassages, previewRows, passages, serialize, sitemapFiles, verifyPublishedRegistry } from "../../scripts/content-review.mjs";
import { CUMULUS_VERSION } from "../../scripts/content-binary.mjs";
import {
  checkout, cumulusRelease, musicTag, pins, registry, sourceFiles, sourceRepos, verifyRelease, verifyReviewNames,
} from "../../scripts/content-pins.mjs";
import { ACCOUNT_DELETION_STEPS, accountDeletionFailureMessage } from "../../apps/web/src/server/account-deletion.ts";
import { musicReferences } from "../../scripts/content-music.mjs";

it("runs both coverage checks against a full pull request base and preserves failure codes", () => {
  // Run only these fixed lines. The property job has Bash but no Cumulus install.
  const guard = '[[ "$BASE" =~ ^[0-9a-f]{40}$ ]] || exit 2';
  const compare = 'cumulus coverage --since "$BASE" --fail-on-loss --fail-on-exclusion --candidates';
  const workflow = readFileSync(".github/workflows/ci.yml", "utf8");
  const step = [
    "        if: github.event_name == 'pull_request'",
    "        env:",
    "          BASE: ${{ github.event.pull_request.base.sha }}",
    "        run: |",
    "          " + guard,
    "          " + compare,
  ].join("\n");
  const start = workflow.indexOf(step + "\n");
  const install = workflow.lastIndexOf("uses: vaportown/cumulus@", start);
  assert.ok(start >= 0 && install >= 0 && !/^  [^ ]/m.test(workflow.slice(install, start)),
    "Install Cumulus in the same job before comparing the pull request base");
  const script = ['cumulus() { printf "%s\\n" "$@"; return "$RESULT"; }', guard, compare].join("\n");
  function run(base: string, result: number) {
    return spawnSync("bash", ["-e", "-c", script], { encoding: "utf8", env: { BASE: base, RESULT: String(result) } });
  }
  const sha = fc.uint8Array({ minLength: 20, maxLength: 20 }).map(bytes => Buffer.from(bytes).toString("hex"));
  fc.assert(fc.property(sha, (base) => {
    for (const result of [0, 1, 2]) {
      const accepted = run(base, result);
      assert.equal(accepted.status, result, accepted.stderr);
      assert.equal(accepted.stdout, `coverage\n--since\n${base}\n--fail-on-loss\n--fail-on-exclusion\n--candidates\n`);
    }
    const short = run(base.slice(1), 0);
    assert.equal(short.status, 2);
    assert.equal(short.stdout, "");
  }), { numRuns: 6 });
  for (const base of ["", "HEAD", "-".repeat(40), "b".repeat(41), "a".repeat(40) + "\n"]) {
    const invalid = run(base, 0);
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, "");
  }
});

it("checks both Music fallback links against one versioned directory", () => {
  const example = (base: string, next = base) =>
    '<!doctype html><body><noscript><p><a href="' + base + '/docs/language.md">Read the score language in Markdown</a> or ' +
    '<a href="' + next + '/docs/reference.md">look up an instrument or effect</a>.</p></noscript></body>';
  fc.assert(fc.property(fc.uint8Array({ minLength: 8, maxLength: 8 }), (bytes) => {
    const folder = "2.9.1-" + Buffer.from(bytes).toString("hex");
    const base = "/music-assets/" + folder;
    const html = example(base);
    assert.equal(musicReferences(html, "2.9.1"), folder);
    for (const bad of [example(base.replace("2.9.1", "2.9.0")), example(base + "/.."),
      example(base, base + "0"), html.replace("language.md", "reference.md"), html + html,
      html.replaceAll("noscript", "div"), html.replace("Markdown", "HTML")]) {
      assert.throws(() => musicReferences(bad, "2.9.1"));
    }
  }), { seed: 291, numRuns: 60 });
});

it("keeps a plan with its price and terms through markup, row moves, and label swaps", () => {
  const values = fc.uniqueArray(fc.integer({ min: 1, max: 999 }), { minLength: 2, maxLength: 2 });
  fc.assert(fc.property(values, fc.constantFrom("span", "div", "em", "p", "b"), ([a, b], tag) => {
    const row = (name: string, price: number) => `<tr><th><strong>Team ${name}</strong></th>` +
      `<td><${tag} title="details">$${price}</${tag}></td><td>per<br>seat</td></tr>`;
    const standard = row("Standard", a);
    const premium = row("Premium", b);
    const rows = (body: string) => extractHtml(`<table>${body}</table>`);
    const select = (body: string) => rows(body).filter((s: string) => s.includes("Team Standard"));
    const expected = [`| Team Standard | $${a} | per seat |`];
    assert.deepEqual(select(standard + premium), expected);
    assert.deepEqual(select(premium + standard), expected);
    assert.deepEqual(select(row("Premium", a) + row("Standard", b)), [`| Team Standard | $${b} | per seat |`]);
    assert.ok(rows(standard).includes("details"));
    assert.ok(!rows(standard).includes("$" + a));
  }));
  assert.deepEqual(extractHtml("<p>Before</p><table><tr><td>X<td><td>after</table><p>After</p>"),
    ["Before", "| X |  | after |", "After"]);
});

it("keeps the glossary's retired names out of review prose, and lets a case quote Vapor's source", () => {
  verifyReviewNames();
  const { claims } = JSON.parse(readFileSync("cumulus.json", "utf8"));
  const edit = { repository: "vapor", path: "crates/vapor/src/main.rs", before: "print_models(account)", after: "print_models(all)" };
  verifyReviewNames(claims, { example: edit });
  for (const change of [{ repository: undefined }, { note: "Try another account" }]) {
    assert.throws(() => verifyReviewNames(claims, { example: { ...edit, ...change } }), /example/);
  }
  assert.throws(() => verifyReviewNames({ example: { statement: "A task runs.", sources: [] } }, {}), /example/);
});

it("exercises a matching source change for every published claim", () => {
  const { claims } = JSON.parse(readFileSync("cumulus.json", "utf8"));
  const { cases } = JSON.parse(readFileSync("cumulus.tests.json", "utf8"));
  type FileRef = { path: string; repository?: string };
  type Edit = FileRef & { kind?: string; expect: string[] };
  const edits: Edit[] = Object.values(cases);
  const missing = Object.keys(claims).filter((id) => !edits.some((edit) =>
    edit.kind !== "document" && edit.expect.includes(id) &&
    claims[id].sources.some((source: FileRef) =>
      source.path === edit.path && source.repository === edit.repository)));
  assert.deepEqual(missing, [], "Add a source edit per claim to cumulus.tests.json");
});

it("keeps one route list per claim so a second key cannot discard coverage", () => {
  const file = readFileSync("config/public-claims.json", "utf8");
  const routes: Record<string, string[]> = JSON.parse(file);
  const declared = [...file.matchAll(/"([a-z0-9_.-]+)"\s*:\s*\[/gi)].map((m) => m[1]);
  assert.deepEqual(declared, Object.keys(routes));
});

it("shows review help without opening an index or running Cumulus", () => {
  for (const name of ["review", "leads"]) {
    const help = execFileSync(process.execPath, ["--import", "tsx", "scripts/content-" + name + ".mjs", "--help"], {
      env: { ...process.env, CUMULUS_BIN: "no-cumulus-needed" },
      encoding: "utf8",
    });
    assert.ok(help.includes("npm run content:" + name));
    assert.match(help, /--candidate/);
    assert.match(help, /--pinned/);
    if (name === "review") {
      assert.match(help, /--fail-on-exclusion/);
      assert.match(help, /--candidates/);
      assert.match(help, /\bdecisions\.json\b/);
      assert.doesNotMatch(help, /\binputs\.json\b/);
    }
  }
});

it("keeps joint decisions separate from individual queries", () => {
  fc.assert(fc.property(fc.constantFrom("prepare", "record-batch"), fc.boolean(), fc.boolean(),
    (command, pinned, first) => {
      const flags = ["--both", ...(pinned ? ["--pinned"] : [])];
      if (first) flags.reverse();
      const args = [command, command === "prepare" ? "cli.commands" : "/tmp/review"];
      const parsed = parseQuery([...flags, ...args]);
      assert.equal(parsed.both, true);
      assert.equal(parsed.pinned, pinned);
      assert.ok(parsed.candidate && parsed.published);
      assert.deepEqual(parsed.args, args);
      for (const other of ["--both", "--candidate", "--published"]) {
        assert.throws(() => parseQuery([other, ...flags, ...args]));
      }
    }));
  assert.equal(parseQuery(["--both", "prepare"]).both, true);
  for (const args of [[], ["check"], ["record"], ["record-batch"], ["record-batch", "a", "b"],
    ["prepare", "--repo", "site=elsewhere"], ["prepare", "--help"]]) {
    assert.throws(() => parseQuery(["--both", ...args]));
  }
});

it("uses the candidate for published decisions, even before the first successful inventory", () => {
  for (const command of ["coverage", "probe", "references"]) {
    const parsed = parseQuery(["--candidate", command]);
    assert.ok(parsed.candidate && parsed.published);
  }
  const read = ["scan", "check", "affected", "find", "chunks", "explain", "candidates", "references", "probe", "coverage"];
  const edit = ["record", "prepare", "record-batch"];
  fc.assert(fc.property(fc.constantFrom(...read, ...edit), fc.boolean(), fc.boolean(), fc.boolean(),
    (command, published, pinned, candidate) => {
      const flags = [...(published ? ["--published"] : []), ...(candidate ? ["--candidate"] : []), ...(pinned ? ["--pinned"] : [])];
      for (const order of [flags, [...flags].reverse()]) {
        const args = [command, ...(command === "check" ? ["--summary"] : [])];
        const parsed = parseQuery([...order, ...args]);
        assert.equal(parsed.pinned, pinned);
        assert.equal(parsed.published, published || candidate);
        assert.equal(parsed.candidate, candidate || (published && edit.includes(command)));
        assert.equal(parsed.references, command === "references");
        assert.deepEqual(parsed.args, command === "check" ? [...args, "--require-reviews"] : args);
      }
    }));
  fc.assert(fc.property(fc.constantFrom("mac", "vapor", "cumulus", "trail"), fc.boolean(),
    (alias, split) => {
      const flag = split ? ["--in", alias] : ["--in=" + alias];
      assert.equal(parseQuery(["probe", "a", ...flag, "--stdin"]).probeAlias, alias);
      assert.throws(() => parseQuery(["probe", "a", ...flag, ...flag]));
    }));
  for (const flags of [["--in"], ["--in="], ["--in", "--stdin"], ["--in=site"]]) {
    assert.throws(() => parseQuery(["probe", "a", ...flags]));
  }
  assert.equal(parseQuery(["--candidate", "probe", "a", "--in=site"]).probeAlias, "site");
  assert.deepEqual(parseQuery(["--pinned"]).args, []);
  assert.deepEqual(parseQuery(["--pinned", "test", "--json"]).args, ["test", "--json"]);
  assert.throws(() => parseQuery(["--published", "test"]));
  assert.throws(() => parseQuery(["--candidate", "test"]));
  assert.deepEqual(parseQuery(["check", "--require-reviews"]).args, ["check", "--require-reviews"]);
  assert.throws(() => parseQuery(["references", "--repo", "app=."]));
  for (const override of [["--repo", "app=."], ["--repo=app=."]]) {
    assert.throws(() => parseQuery(["probe", "guide.md", "--stdin", ...override]));
  }
  for (const word of ["--registry-only", "--repo=app=."]) {
    const args = ["references", "--", word];
    assert.deepEqual(parseQuery(["--candidate", ...args]).args, args);
  }
  assert.throws(() => parseQuery(["--pinned", "references", "--graph", "--repo=app=."]));
  for (const bad of [["--unknown"], ["--published"], ["--candidate"], ["--pinned", "--pinned"], ["other"]]) {
    assert.throws(() => parseQuery(bad));
  }
});

it("resolves build snapshots from the project even inside a temporary candidate", () => {
  fc.assert(fc.property(fc.constantFrom("--candidate", "--published"), fc.boolean(),
    fc.constantFrom("snapshots/site", "../prior site", "archive=v1", "/tmp/site", "./--before"),
    fc.subarray(["--json", "--fail-on-loss"]), (stage, joined, dir, options) => {
      const compare = joined ? ["--against=" + dir] : ["--against", dir];
      const args = [stage, "coverage", ...options, ...compare];
      const before = [...args];
      const expected = joined ? ["--against=" + resolve(dir)] : ["--against", resolve(dir)];
      assert.deepEqual(parseQuery(args).args, ["coverage", ...options, ...expected]);
      assert.deepEqual(args, before);
    }));
  for (const stage of ["--candidate", "--published"]) {
    for (const options of [["--since", "HEAD"], ["--since=main"], ["--against="], ["--against", ""],
      ["--against"], ["--against", "--json"], ["--repo=x=."]]) {
      assert.throws(() => parseQuery([stage, "coverage", ...options]));
    }
  }
  assert.throws(() => parseQuery(["coverage", "--repo", "x=.", "--since", "HEAD"]));
});

it("forwards reference, probe, and coverage arguments and exit codes without checkout bindings", () => {
  const temp = mkdtempSync(join(tmpdir(), "content-references-"));
  try {
    const binary = join(temp, "cumulus");
    writeFileSync(binary, [
      "#!/bin/sh",
      'if [ "$1" = --version ]; then echo "$VERSION"; exit 0; fi',
      'printf "%s\\n" "$@"',
      'exit "$RESULT"',
    ].join("\n"), { mode: 0o755 });
    const run = (args: string[], status: number, version: string = CUMULUS_VERSION) =>
      spawnSync(process.execPath, ["--import", "tsx", "scripts/content-review.mjs", ...args], {
        env: { ...process.env, PATH: temp, CUMULUS_BIN: binary, VERSION: version, RESULT: String(status) },
        encoding: "utf8",
      });
    for (const [status, flags, args] of [
      [0, [], ["coverage", "--since", "HEAD", "--json", "--candidates"]],
      [1, ["--pinned"], ["coverage", "--since=main", "--fail-on-loss", "--fail-on-exclusion", "--candidates"]],
      [2, ["--pinned"], ["coverage", "--against", "../incomplete build", "--candidates"]],
      [0, [], ["references", "--json"]],
      [0, [], ["references", "--in", "vapor", "--registry-only", "--json"]],
      [0, ["--pinned"], ["references", "--registry-only", "--in=music"]],
      [1, ["--pinned"], ["references", "--in", "missing", "--registry-only"]],
      [0, ["--pinned"], ["references", "--graph", "--json"]],
      [1, ["--pinned"], ["references", "https://example.org/a?b=1&c=2#d", "--exact", "--summary", "--json"]],
      [2, [], ["references", "--exact"]],
      [0, [], ["probe", "guide.md", "--before=--in", "--after=--repo", "--json"]],
      [1, ["--pinned"], ["probe", "guide.md", "--stdin", "--json"]],
      [2, ["--pinned"], ["probe", "unregistered.md", "--stdin"]],
    ] as const) {
      const result = run([...flags, ...args], status);
      assert.equal(result.status, status, result.stderr);
      assert.equal(result.stdout, args.join("\n") + "\n");
    }
    for (const stage of ["--candidate", "--published"]) {
      const mixed = run([stage, "references", "--in", "vapor", "--registry-only"], 0);
      assert.equal(mixed.status, 2);
      assert.match(mixed.stderr, /--registry-only/);
      assert.equal(mixed.stdout, "");
    }
    const mismatch = run(["--pinned", "references"], 0, "0.0.0");
    assert.equal(mismatch.status, 2);
    assert.equal(mismatch.stdout, "");
    assert.match(mismatch.stderr, /Install the Cumulus release/);
    assert.equal(run(["references", "--repo=app=."], 0).status, 2);
    for (const option of [["--in", "music"], ["--in=music"]]) {
      const bound = run(["probe", "source.mjs", "--stdin", ...option], 0);
      assert.equal(bound.status, 0);
      assert.match(bound.stdout, /--repo\nmusic=/);
      assert.equal(bound.stdout.split("--repo\n").length, 2, "bind only the selected project");
    }
    for (const alias of ["missing", "toString", "__proto__"]) {
      const rejected = run(["--pinned", "probe", "file", "--in", alias, "--stdin"], 0);
      assert.equal(rejected.status, 2);
      assert.match(rejected.stderr, /Unknown source repository/);
    }
    assert.equal(run(["probe", "guide.md", "--repo=x=."], 0).status, 2);
    assert.equal(run(["--pinned", "probe", "guide.md", "--stdin"], 0, "0.0.0").status, 2);
    assert.equal(run(["--pinned", "coverage", "--since", "HEAD"], 0, "0.0.0").status, 2);
    assert.equal(run(["--published", "coverage", "--since", "HEAD"], 0).status, 2);
    const check = run(["check"], 1);
    assert.equal(check.status, 1);
    assert.match(check.stdout, /^check\n--require-reviews\n--repo\n/);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

it("keeps visible text, accessible labels, and search metadata together across inline markup", () => {
  const word = fc.stringMatching(/^[a-zA-Z0-9]{1,16}$/);
  fc.assert(fc.property(word, word, fc.constantFrom("b", "i", "span", "code"), (a, b, tag) => {
    const body = "<meta name=description content='" + a + "'><meta property='og:title' content='" + b +
      "'><p>" + a + " &amp; <" + tag + ">" + b + "</" + tag + ">.</p><img alt='alt'>" +
      "<button aria-label='button' title='title'>Use</button>" +
      "<script>hidden()</script><style>hidden</style><template>hidden</template><svg><text>hidden</text></svg>";
    assert.deepEqual(extractHtml(body), [a, b, a + " & " + b + ".", "alt", "button", "title", "Use"]);
  }));
});

it("preserves inert examples, line addresses, and single-passage contexts through serialization", () => {
  const fragment = fc.oneof(fc.string(), fc.constantFrom("\n", "\r", "\u001c", "\u001d", "\u001e", "\u0085",
    "\u2028", "\u2029", "# watch[bad]", "<!-- claim[example] -->", "// claim[example]"));
  fc.assert(fc.property(fc.array(fragment, { minLength: 1 }), (parts) => {
    const rows = passages("article.md", parts.join("\n"));
    const lines = serialize(rows).split(/[\n\r\v\f\u001c-\u001e\u0085\u2028\u2029]/);
    for (const row of rows) {
      assert.equal(lines[row.line - 1], "> " + row.text);
      assert.equal(lines[row.line], "");
      assert.ok(row.text.trim());
    }
  }));
});

it("fetches only literal paths of a fixed commit, within the path budget", async () => {
  assert.deepEqual(Object.keys(pins).sort(), Object.keys(sourceRepos).sort());
  for (const alias of Object.keys(pins)) assert.ok(sourceFiles(alias, registry.claims).length);
  const claims = (paths: string[]) => ({
    guide: { sources: paths.map((path) => ({ repository: "music", path })) },
    other: { sources: [{ repository: "vapor", path: "unrelated.rs" }] },
  });
  for (const path of ["../root", "a/../b", "*", "a/[0]", ".git/config", "a/.git", "-option", "x//y", "/a", "a/", "a b", "a\n", ""]) {
    await assert.rejects(checkout("unused", "music", pins.music, claims([path])), /literal source path/, path);
  }
  for (const pin of [{ commit: "main" }, { commit: "--help" }, { commit: "a".repeat(39) }, ...["main", "v1.2.3-rc1", "v1.2.3^{}", "v1.2.3\n"].map((tag) => ({ ...pins.music, tag }))]) {
    await assert.rejects(checkout("unused", "music", pin, claims(["README.md"])), { code: "ERR_ASSERTION" }, JSON.stringify(pin));
  }
  assert.throws(() => sourceFiles("toString", registry.claims), /Unknown source repository/);
  fc.assert(fc.property(fc.array(fc.integer({ min: 1, max: 240 }), { minLength: 1, maxLength: 180 }), (widths) => {
    const paths = widths.map((width, i) => `src/${i}/${"a".repeat(width)}`);
    const tree = paths.map((path) => `100755 blob ${"f".repeat(40)}\t${path}\0`).join("");
    if (tree.length <= 16 * 1024) assert.deepEqual(sourceFiles("music", claims([...paths, ...paths])), paths);
    else assert.throws(() => sourceFiles("music", claims(paths)), /path budget/);
  }));
});

it("takes the Music release from the address of the installed package", () => {
  const url = "https://github.com/vaportown/vapor-music/releases/download/v2.9.1/vapor-music-2.9.1.tgz";
  assert.equal(musicTag(url), "v2.9.1");
  for (const bad of [url.replace("vapor-music/", "other/"), url.replace("/v2.", "/v3."), url + "?query", url + "\n"]) {
    assert.throws(() => musicTag(bad), /Vapor Music release/);
  }
});

it("accepts only the signed release and commit of the Cumulus that CI installs", () => {
  const { tag, commit } = cumulusRelease;
  const version = CUMULUS_VERSION;
  verifyRelease({ commit, tag, version });
  assert.throws(() => verifyRelease({ commit, version, tag: tag + "0" }));
  assert.throws(() => verifyRelease({ commit, tag, version: version + "-dev" }));
  assert.throws(() => verifyRelease({ tag, version, commit: commit.slice(1) }));
  assert.throws(() => verifyRelease({ tag, version, commit: "0".repeat(40) }), /together/);
});

it("keeps music document identity through a player rebuild and reports the actual URL", () => {
  const temp = mkdtempSync(join(tmpdir(), "content-music-"));
  try {
    const config = { claims: { cli: { mentions: ["Submit"] } } };
    const path = "music-assets/2.9.0/docs/dj.md.txt";
    const occurrence = { path, line: 1, kind: "watch", text: "> Submit score" };
    const scan = () => [{ id: "cli", status: "ok", reasons: [], mentions: ["Submit"], occurrences: [occurrence] }];
    const build = join(temp, "client");
    mkdirSync(build);
    writeFileSync(join(build, "index.html"), "<p>Music</p>");
    writeFileSync(join(build, "index.md"), "Music");
    writeFileSync(join(build, "sitemap.xml"), "<urlset><loc>https://vapor.town/</loc></urlset>");
    for (const hash of ["a".repeat(16), "b".repeat(16)]) {
      const directory = "music-assets/2.9.0-" + hash;
      const doc = directory + "/docs/dj.md";
      mkdirSync(join(build, directory, "docs"), { recursive: true });
      writeFileSync(join(build, doc), "Submit score");
      if (hash.startsWith("b")) {
        assert.throws(() => inventory(build, temp, config, scan), /duplicate review path/);
        rmSync(join(build, "music-assets/2.9.0-" + "a".repeat(16)), { recursive: true });
      }
      inventory(build, temp, config, scan);
      const json = (file: string) => JSON.parse(readFileSync(join(temp, file), "utf8"));
      assert.ok(json("cumulus.json").documents.includes(path));
      assert.deepEqual(json("coverage.json").documents.cli, [doc]);
      const line = readFileSync(join(temp, "passages.jsonl"), "utf8").split("\n").find((s) => s.includes("Submit score"));
      assert.equal(JSON.parse(line!).document, doc);
      writeFileSync(join(build, doc), "Submit another score");
      assert.throws(() => inventory(build, temp, config, scan), /passage mismatch/);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

it("indexes every configured watch and fails on a missing final occurrence", () => {
  const temp = mkdtempSync(join(tmpdir(), "content-review-"));
  try {
    const build = join(temp, "client");
    mkdirSync(build);
    writeFileSync(join(build, "sitemap.xml"), "<urlset><loc>https://vapor.town/</loc><loc>https://vapor.town/index.md</loc></urlset>");
    writeFileSync(join(build, "index.html"), "<p>Use Linux.</p><script>Linux</script>");
    writeFileSync(join(build, "index.md"), "<!-- claim[example] -->\n\nCosts $50");
    const config = { claims: {
      cli: { sources: [{ path: "release" }, { repository: "vapor", path: "install" }], mentions: ["Linux"], targets: [{ quote: "Use" }] },
    } };
    const occurrences = [{ path: "index.html.txt", line: 1, kind: "watch", text: "> Use Linux." }];
    const row = { id: "cli", status: "ok", reasons: [], mentions: ["Linux"], occurrences };
    const stats = inventory(build, temp, config, () => [row]);
    assert.deepEqual(stats, { files: 2, sitemap: 2, alternates: 0, claims: 1, passages: 3, watched: 1, unmapped_signals: 1 });
    const published = JSON.parse(readFileSync(join(temp, "cumulus.json"), "utf8"));
    verifyPublishedRegistry(published, config);
    const claim = published.claims.cli;
    assert.deepEqual(claim.targets, []);
    assert.deepEqual(claim.sources, [{ repository: "site", path: "release" }, { repository: "vapor", path: "install" }]);
    claim.sources[0].line = "an obsolete value";
    assert.throws(() => verifyPublishedRegistry(published, config), /published watches have changed/);
    const rows = readFileSync(join(temp, "passages.jsonl"), "utf8").trim().split("\n").map((s) => JSON.parse(s));
    assert.deepEqual(rows[0].watches, ["cli"]);
    assert.equal(rows[2].line, 3);
    assert.deepEqual(rows[2].signals, ["amount"]);
    assert.throws(() => inventory(build, temp, config, () => [{ ...row, occurrences: [] }]), /missing published watch/);
    assert.throws(() => inventory(build, temp, config, () => [row], { cli: ["index.md"] }), /missing watch on index.md/);
    assert.throws(() => inventory(build, temp, config, () => [row], { cli: [] }), /no required routes/);
    assert.throws(() => inventory(build, temp, config, () => [row], { missing: ["index.md"] }), /Assign each/);
    assert.throws(() => inventory(build, temp, config, () => [row], {}), /Assign each/);
    const linked = { claims: {
      cli: { ...config.claims.cli, dependsOn: ["source"] },
      source: { sources: [{ path: "release" }] },
    } };
    const dependency = { id: "source", status: "ok", reasons: [], occurrences: [] };
    assert.equal(inventory(build, temp, linked, () => [row, dependency], { cli: ["index.html"] }).claims, 2);
    const html = '<link rel="alternate" type="text/markdown" href="/alternate.md"><p>Use Linux.</p>';
    writeFileSync(join(build, "index.html"), html);
    assert.throws(() => inventory(build, temp, config, () => [row]), /missing Markdown twin alternate.md/);
    writeFileSync(join(build, "alternate.md"), "Related instructions");
    assert.equal(inventory(build, temp, config, () => [row]).alternates, 1);
    writeFileSync(join(build, "sitemap.xml"), "<urlset><loc>https://vapor.town/docs/example.md</loc></urlset>");
    assert.throws(() => inventory(build, temp, config, () => [row]), /missing sitemap document/);
    assert.throws(() => attachWatches(new Map(), [row]), /passage mismatch/);
    assert.throws(() => attachWatches(new Map(), [{ ...row, status: "failed", reasons: ["source missing"] }]), /source missing/);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

it("shows pending watches in a temporary preview without weakening publication", () => {
  const temp = mkdtempSync(join(tmpdir(), "content-preview-"));
  try {
    const build = join(temp, "client");
    mkdirSync(build);
    writeFileSync(join(build, "sitemap.xml"), "<urlset><loc>https://vapor.town/</loc></urlset>");
    writeFileSync(join(build, "index.html"), "<p>Install at $10</p>");
    writeFileSync(join(build, "index.md"), "Install at $20");
    const file = join(temp, "passages.jsonl");
    writeFileSync(file, "last successful inventory");
    const config = { claims: { price: { mentions: ["$10"], maxAgeDays: 30 } } };
    const required = { price: ["index.html"] };
    const row = { id: "price", status: "review", reasons: ["expired"], mentions: ["$10"],
      occurrences: [{ path: "index.html.txt", kind: "watch", line: 1, text: "> Install at $10" }] };
    const run = (entries: unknown[]) => previewPassages(build, config, () => entries, required);
    const { rows, pending } = run([row]);
    assert.deepEqual(pending, ["price"]);
    assert.deepEqual(rows.map((r: { watches: string[] }) => r.watches), [["price"], []]);
    assert.deepEqual(run([{ ...row, status: "ok" }]).pending, []);
    assert.throws(() => run([{ ...row, status: "failed", reasons: ["price missing"] }]), /price missing/);
    assert.throws(() => run([{ ...row, occurrences: [] }]), /missing published watch/);
    assert.throws(() => run([]));
    assert.throws(() => run([row, row]));
    assert.throws(() => previewPassages(build, config, () => [row], { price: ["index.md"] }), /missing watch/);
    assert.throws(() => inventory(build, temp, config, () => [row], required), /expired/);
    assert.equal(readFileSync(file, "utf8"), "last successful inventory");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

it("checks the same claim IDs on shared prose even when a link splits a watch", () => {
  fc.assert(fc.property(
    fc.stringMatching(/^[a-z]{1,12}$/),
    fc.constantFrom("[CLI](/install)", "**CLI**", "`CLI`", "[**CLI**](/install)"),
    fc.boolean(),
    (verb, label, reverse) => {
      const visible = verb + " the CLI on Linux.";
      const text = verb + " the " + label + " on Linux.";
      const html = "docs/index.html";
      const md = "setup.md";
      const check = (gap: boolean, linked = true) => {
        const files = new Map([
          [html + ".txt", passages(html, "<p>" + visible + "</p>")],
          [md + ".txt", passages(md, text + "\n" + text)],
        ]);
        const alternates = new Map(linked ? [[html, md]] : []);
        const occurrences = [
          { path: html + ".txt", line: 1, kind: "watch", text: "> " + visible },
          { path: md + ".txt", line: 1, kind: "watch", text: "> " + text },
          { path: md + ".txt", line: 3, kind: "watch", text: "> " + text },
        ];
        const registry = { claims: { cli: {}, host: {} } };
        const claim = { id: "cli", status: "ok", reasons: [], occurrences };
        const partial = occurrences.filter((_, i) => i !== (reverse ? 0 : 2));
        previewRows({ files, registry, alternates }, [
          claim, { ...claim, id: "host", occurrences: gap ? partial : occurrences },
        ], { cli: [html, md] });
      };
      check(false);
      check(true, false);
      assert.throws(() => check(true), /watch mismatch.*docs\/index\.html.*setup\.md/);
    },
  ), { seed: 66971 });
});

it("indexes page twins and feeds without interpreting script text or unrelated XML", () => {
  const build = mkdtempSync(join(tmpdir(), "content-build-"));
  writeFileSync(join(build, "docs.html"), "");
  assert.deepEqual([...sitemapFiles("<urlset><loc>https://vapor.town/docs</loc><loc>https://vapor.town/</loc></urlset>", build)],
    ["docs.html", "index.html"]);
  fc.assert(fc.property(fc.stringMatching(/^[a-z]{1,12}$/), (slug) => {
    const url = "https://vapor.town/" + slug;
    const sitemap = "<urlset><loc>" + url + "/</loc><loc>" + url + ".md</loc></urlset>";
    assert.deepEqual([...sitemapFiles(sitemap, build)], [slug + "/index.html", slug + ".md"]);
    const feed = "<feed><title>" + slug + "</title><content><![CDATA[<p>Use <em>" + slug +
      "</em>.</p><script>hidden()</script>]]></content></feed>";
    assert.deepEqual(passages("atom.xml", feed).map((row: { text: string }) => row.text), [slug, "Use " + slug + "."]);
  }));
  assert.throws(() => sitemapFiles("<urlset><loc>https://elsewhere.example/</loc></urlset>", build));
  assert.throws(() => sitemapFiles("<!DOCTYPE urlset><urlset/>", build), /document type/);
  assert.deepEqual(passages("vocab.md", "A vlint visual lint reference")[0].signals, []);
  assert.deepEqual(passages("vocab.md", "Run vlint check")[0].signals, ["procedure"]);
  rmSync(build, { recursive: true });
});

it("limits deletion recovery messages to completed steps and never promises a refund", () => {
  for (const step of ACCOUNT_DELETION_STEPS) {
    const message = accountDeletionFailureMessage(step);
    const completed = ACCOUNT_DELETION_STEPS.slice(0, ACCOUNT_DELETION_STEPS.indexOf(step));
    assert.match(message, /try again/i);
    assert.doesNotMatch(message, /refund|subscription (?:is|was|has been) cancel|billing has stopped/i);
    assert.equal(message.includes("processed billing"), step === "devices");
    assert.equal(message.includes("devices are signed out"), completed.includes("devices"));
    assert.equal(message.includes("synced data is deleted"), completed.includes("sync"));
  }
});

