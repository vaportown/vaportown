// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import fc from "fast-check";
import { citedLines, compareCitations } from "../../scripts/content-citations.mjs";

const id = "cli.test", tag = "v1.2.3", path = "src/cli.rs", line = "return 42;";
const candidateTag = "v1.3.0";
const prefix = "https://github.com/vaportown/vapor/blob/" + tag + "/";
const url = prefix + path + "#L2";
const source = { repository: "vapor", url, path, line };
const guide = { document: "docs/cli.md", extractedLine: 7 };
const row = { ...guide, text: "[code](" + url + ")", watches: [id] };
const registry = { [id]: { sources: [source] } };

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "vapor-citations-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, "release");
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, path), "fn answer() {\r\n    " + line + "\r\n}\r\n");
  return root;
}

function capture(root: string, link: string, version = tag) {
  return citedLines("vapor", version, root, { [id]: { sources: [{ ...source, url: link }] } },
    [{ ...row, text: "[code](" + link + ")" }]);
}

it("accepts a suggested fragment only when one complete excerpt matches at a new position", (t) => {
  const root = fixture(t);
  const lines = fc.array(fc.constantFrom("", " ", "}", "  Δ", "  Δ  ", "// ١", "\treturn 42;"), { maxLength: 5 });
  fc.assert(fc.property(lines, lines, lines, lines, lines, lines, fc.constantFrom("in place" as const, 0, 1, 2),
    fc.boolean(), fc.boolean(), (head, before, after, tail, prefixLines, suffix, copies, crlf, newline) => {
      const excerpt = [...before, "\t" + line, ...after];
      const start = head.length + 1;
      const link = prefix + path + "#L" + start + (excerpt.length > 1 ? "-L" + (head.length + excerpt.length) : "");
      const write = (content: string[], eol: string) => writeFileSync(join(root, path),
        content.join(eol) + (content.length && (newline || content.at(-1) === "") ? eol : ""));
      write([...head, ...excerpt, ...tail], crlf ? "\r\n" : "\n");
      const old = capture(root, link);
      assert.deepEqual(old.get(link)?.lines, excerpt);
      const current = copies === "in place" ? [...head, ...excerpt, ...suffix] :
        [...prefixLines, ...Array.from({ length: copies }, () => excerpt).flat(), ...suffix];
      write(current, crlf ? "\n" : "\r\n");

      // Count offsets by line, independently of string search and newline encoding.
      const hits = current.flatMap((_, i) => excerpt.every((s, j) => s === current[i + j]) ? [i + 1] : []);
      const item = { id, url: link, passages: [guide] };
      const result = compareCitations(old, root, candidateTag);
      if (hits.includes(start)) assert.deepEqual(result, []);
      else if (hits.length === 1) {
        const first = hits[0]!, last = first + excerpt.length - 1;
        const fragment = "#L" + first + (last === first ? "" : "-L" + last);
        const suggestedUrl = prefix.replace(tag, candidateTag) + path + fragment;
        assert.deepEqual(result, [{ ...item, status: "moved", fragment, suggestedUrl }]);
        assert.deepEqual(capture(root, suggestedUrl, candidateTag).get(suggestedUrl)?.lines, excerpt);
      } else assert.deepEqual(result, [{ ...item, status: hits.length ? "ambiguous" : "changed" }]);
    }), { seed: 20261213, numRuns: 200 });
});

it("only suggests a link for a unique excerpt at a stable release tag", (t) => {
  const root = fixture(t);
  const old = capture(root, url);
  writeFileSync(join(root, path), "\n\n    " + line + "\n");
  for (const invalid of ["", "main", "v1.2.3/../../x", "v1.4.0#L9", "v1.4.0\n"]) {
    assert.throws(() => compareCitations(old, root, invalid), /release tag/);
  }
  assert.deepEqual(compareCitations(old, root, candidateTag), [{
    id, url, passages: [guide], status: "moved", fragment: "#L3", suggestedUrl: prefix.replace(tag, candidateTag) + path + "#L3",
  }]);
});

it("rejects unreadable source bytes instead of suggesting a match for replacement characters", (t) => {
  const root = fixture(t);
  const link = url + "-L3";
  writeFileSync(join(root, path), "\n" + line + "\n// \uFFFD");
  const old = capture(root, link);
  writeFileSync(join(root, path), Buffer.concat([Buffer.from("\n\n" + line + "\n// "), Buffer.from([255])]));
  assert.throws(() => compareCitations(old, root, candidateTag), /utf-8/i);
  assert.throws(() => capture(root, link), /utf-8/i);
});

it("distinguishes overlapping copies, partial matches, and removed files", (t) => {
  const root = fixture(t);
  const link = url + "-L3";
  writeFileSync(join(root, path), ["head", line, line].join("\n"));
  const old = capture(root, link);
  const item = { id, url: link, passages: [guide] };
  writeFileSync(join(root, path), ["", "", line, line, line].join("\n"));
  assert.deepEqual(compareCitations(old, root, candidateTag), [{ ...item, status: "ambiguous" }]);
  writeFileSync(join(root, path), ["", "", "a" + line, line, line + "b"].join("\n"));
  assert.deepEqual(compareCitations(old, root, candidateTag), [{ ...item, status: "changed" }]);
  rmSync(join(root, path));
  assert.deepEqual(compareCitations(old, root, candidateTag), [{ ...item, status: "missing" }]);
});

it("checks every current Markdown citation and keeps each source location", (t) => {
  const root = fixture(t);
  const forms = ["[source](" + url + ' "Title")', "[source](<" + url + ">)", "<" + url + ">", "[source]: " + url];
  const rows = forms.map((text, extractedLine) => ({ ...row, text, extractedLine: extractedLine + 1 }));
  const ignored = [
    ...["blog/cli.md", "buildlog/index.md", "prompts.md", "vocab/cli.md", "ra/cli.md", "docs/cli.html"]
      .map((document) => ({ ...row, document, watches: [] })),
    ...["`" + row.text + "`", row.text.replace(tag, "v1.0.0"), row.text.replace("/vapor/", "/vapor-mac/")]
      .map((text) => ({ ...row, text, watches: [] })),
  ];
  const old = citedLines("vapor", tag, root, registry, [...rows, ...ignored]);
  assert.deepEqual(old.get(url)?.passages, rows.map(({ document, extractedLine }) => ({ document, extractedLine })));
  assert.throws(() => citedLines("vapor", tag, root, registry, ignored));
  for (const entry of rows) {
    assert.throws(() => citedLines("vapor", tag, root, registry, [row, { ...entry, watches: ["other"] }]));
  }
  const extra = { ...row, text: row.text + " [other](" + prefix + "other.rs#L1)" };
  assert.throws(() => citedLines("vapor", tag, root, registry, [extra]), /other\.rs/);
});

it("rejects wrong pins, malformed paths, and citations outside the selected lines", (t) => {
  const root = fixture(t);
  const read = (...sources: typeof source[]) => citedLines("vapor", tag, root, { [id]: { sources } }, [row]);
  assert.throws(() => read(source, source), /Duplicate/);
  for (const invalid of [
    url.replace(tag, "main"), url.replace("github.com", "elsewhere.test"), url.replace(path, "other.rs"),
    ...["#L0", "#L02", "#L2-L1", "#L2-", "#L2-L4", "#L1", "#L999999999", "#L2x"].map((s) => prefix + path + s),
  ]) assert.throws(() => read({ ...source, url: invalid }), /Invalid|Missing|outside/);
  for (const bad of ["../other.rs", "/file.rs", ".git/config", "src/../file.rs", "src//a.rs", "src/*.rs", "src\\a.rs"]) {
    assert.throws(() => read({ ...source, path: bad, url: prefix + bad + "#L2" }), /literal/);
  }
});

it("requires a matching source on every current file link, including the section", (t) => {
  const root = fixture(t);
  const file = "src/guide.md", title = "Choose a host", section = "## " + title;
  writeFileSync(join(root, file), section + "\n\nAsk the project owner.\n");
  const base = prefix + file, anchor = base + "#choose-a-host";
  const link = (target: string, watches = [id]) => ({ ...guide, text: "[read](" + target + ")", watches });
  const docs = (target: string) => ({ [id]: { sources: [
    { repository: "vapor", path: file, line: section, url: target },
  ] } });
  const read = (target: string, ...references: ReturnType<typeof link>[]) =>
    citedLines("vapor", tag, root, docs(target), references);
  assert.equal(read(base, link(base)).size, 0);
  assert.equal(read(anchor, link(anchor)).size, 0);
  assert.throws(() => read(anchor, link(anchor), link(anchor, ["other"])), /Register and watch/);
  assert.throws(() => read(anchor, link(anchor), link(base)), /Register and watch/);
  assert.throws(() => read(base, link(base), link(anchor)), /Register and watch/);
  assert.throws(() => read(base, link(base), link(prefix + "unregistered.rs")), /Register and watch/);
  assert.throws(() => read(anchor, { ...link(anchor), document: "blog/review.md" }), /No current guide/);
  assert.throws(() => read(base.replace(tag, "main"), link(base)), /Invalid/);
  assert.throws(() => read(prefix + "src/elsewhere.md", link(base)), /Invalid/);
  assert.throws(() => read(base + "#missing", link(base + "#missing")), /heading/);
  const other = base + "#another-section";
  writeFileSync(join(root, file), section + "\n\n## Another section\n");
  assert.throws(() => read(other, link(other)), /heading/);
  const start = { repository: "vapor", path: file, url: anchor, range: { start: section, end: "## Another section" } };
  const ranged = (target: string) => citedLines("vapor", tag, root, {
    [id]: { sources: [{ ...start, url: target }] },
  }, [link(target)]);
  assert.equal(ranged(anchor).size, 0);
  assert.throws(() => ranged(other), /heading/);
  for (const body of [
    "### Different section", "```sh\n" + section + "\n```", section + "\n" + section,
    "> " + section, "> " + section + "\n\n" + section, "- " + section + "\n\n" + section,
    "## Choose a [host](docs.md)\n\n" + section, "## Choose a <b>host</b>\n\n" + section,
    section + "?\n\n" + section, "## Choose a **host**\n\n" + section,
  ]) {
    writeFileSync(join(root, file), body + "\n");
    assert.throws(() => read(anchor, link(anchor)), /heading/);
  }
});

it("keeps exact file links attached to their claim across several guides", (t) => {
  const root = fixture(t);
  const file = prefix + path;
  const entries = { [id]: { sources: [{ ...source, url: file }] } };
  fc.assert(fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 12 }), (matches) => {
    const pages = matches.map((ok, i) => ({
      document: "docs/cli-" + i + ".md", extractedLine: 1, text: "[code](" + file + ")",
      watches: ok ? [id] : ["other"],
    }));
    const run = () => citedLines("vapor", tag, root, entries, pages);
    if (matches.every(Boolean)) assert.equal(run().size, 0);
    else assert.throws(run, /Register and watch/);
  }));
});

it("refuses oversized files and symlinks out of either checkout", (t) => {
  const root = fixture(t);
  const old = citedLines("vapor", tag, root, registry, [row]);
  for (const name of [path, "src"]) {
    const next = fixture(t);
    rmSync(join(next, name), { recursive: true });
    symlinkSync(join(root, name), join(next, name));
    assert.throws(() => citedLines("vapor", tag, next, registry, [row]), /symlink/);
    assert.throws(() => compareCitations(old, next, candidateTag), /symlink/);
  }
  truncateSync(join(root, path), 8 * 1024 ** 2 + 1);
  assert.throws(() => citedLines("vapor", tag, root, registry, [row]), /Invalid citation file/);
  assert.throws(() => compareCitations(old, root, candidateTag), /Invalid citation file/);
});
