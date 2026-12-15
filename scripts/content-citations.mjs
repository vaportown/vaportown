// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Cumulus checks the code identified by a source. A numbered link also
// depends on where it occurs. Match the released lines before changing pins.
import assert from "node:assert/strict";
import { lstatSync, readFileSync } from "node:fs";
import { marked } from "marked";
import { join } from "node:path";
import { markdownText } from "./content-inline.mjs";
import { scopeOf } from "./content-leads.mjs";
import { literalSourcePath, releaseTag, sourceRepos } from "./content-pins.mjs";

function split(text) {
  // Do not turn the newline at EOF into a line that can be cited.
  return text === "" ? [] : text.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
}

function readLines(root) {
  const files = new Map();
  return (path) => {
    assert.ok(literalSourcePath(path), "Expected a literal citation path");
    if (!files.has(path)) {
      try {
        let file = root;
        for (const segment of path.split("/")) {
          file = join(file, segment);
          assert.ok(!lstatSync(file).isSymbolicLink(), "Unexpected symlink in " + path);
        }
        const stat = lstatSync(file);
        assert.ok(stat.isFile() && stat.size <= 8 * 1024 ** 2, "Invalid citation file " + path);
        const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
        files.set(path, split(utf8.decode(readFileSync(file))));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        files.set(path, null);
      }
    }
    return files.get(path);
  };
}

// File and section links need the same passage coverage as numbered links.
// The pinned guides use headings made of ASCII words. Reject a missing or
// ambiguous heading, including a heading that survives only in a code block.
function checkFileLink(source, prefix, read) {
  const { url, path } = source;
  const base = prefix + path;
  assert.ok(url === base || url.startsWith(base + "#"), "Invalid pinned source link " + url);
  const file = read(path);
  assert.ok(file, "Missing cited file " + url);
  if (url === base) return;
  const tokens = marked.lexer(file.join("\n"));
  const headings = [];
  // Count possible collisions in quotes and lists too. Only a simple
  // top-level heading selected by this claim can support the link.
  marked.walkTokens(tokens, token => {
    if (token.type !== "heading") return;
    const slug = markdownText(token.text).toLowerCase().replace(/[^a-z0-9 -]/g, "").replaceAll(" ", "-");
    if (url === base + "#" + slug) headings.push(token);
  });
  const [heading] = headings;
  const watched = source.line ?? source.range?.start;
  assert.ok(path.endsWith(".md") && headings.length === 1 && tokens.includes(heading) &&
    /^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/.test(heading.text) && heading.raw.trim() === watched,
    "Expected one matching watched heading for " + url);
}

// Only registered, pinned files can be read. Never use a path from a page.
// Return the old lines before the temporary checkout switches revisions.
export function citedLines(alias, tag, root, claims, rows) {
  const repo = "https://github.com/vaportown/" + sourceRepos[alias] + "/blob/";
  const prefix = repo + tag + "/";
  const read = readLines(root);
  const citations = new Map(), links = new Map();
  for (const [id, claim] of Object.entries(claims)) {
    for (const source of claim.sources ?? []) {
      const { url, path, line } = source;
      if (source.repository !== alias || !url) continue;
      if (!url.includes("#L")) {
        if (!url.startsWith(repo)) continue;
        checkFileLink(source, prefix, read);
        if (!links.has(url)) links.set(url, new Set());
        links.get(url).add(id);
        continue;
      }
      const match = /#L([1-9]\d{0,7})(?:-L([1-9]\d{0,7}))?$/.exec(url);
      assert.ok(match && url === prefix + path + match[0] && line, "Invalid pinned line citation " + url);
      const start = Number(match[1]), end = Number(match[2] ?? match[1]);
      const file = read(path);
      assert.ok(file && start <= end && end <= file.length, "Missing cited lines " + url);
      const lines = file.slice(start - 1, end);
      assert.ok(lines.some((s) => s.trim() === line), id + " cited line moved outside " + url);
      assert.ok(!citations.has(url), "Duplicate line citation " + url);
      citations.set(url, { id, repo, path, start, lines, passages: [] });
    }
  }
  const seen = new Set();
  for (const row of rows) {
    if (!row.document.endsWith(".md") || scopeOf(row.document) !== "current") continue;
    if (!row.text.includes(prefix)) continue;
    marked.walkTokens(marked.lexer(row.text), (token) => {
      if (token.type !== "link" && token.type !== "def") return;
      const url = token.href;
      if (!url.startsWith(prefix)) return;
      const entry = citations.get(url);
      const watched = entry ? row.watches.includes(entry.id) : row.watches.some(id => links.get(url)?.has(id));
      assert.ok(watched, "Register and watch " + url + " in " + row.document);
      seen.add(url);
      entry?.passages.push({ document: row.document, extractedLine: row.extractedLine });
    });
  }
  for (const url of [...links.keys(), ...citations.keys()]) assert.ok(seen.has(url), "No current guide links to " + url);
  return citations;
}

export function compareCitations(citations, root, candidateTag) {
  if (citations.size) assert.match(candidateTag, releaseTag, "Expected a stable release tag");
  const read = readLines(root);
  const findings = [];
  for (const [url, { id, repo, path, start, lines, passages }] of citations) {
    const current = read(path);
    const item = { id, url, passages };
    if (!current) {
      findings.push({ ...item, status: "missing" });
      continue;
    }
    if (lines.every((line, i) => line === current[start - 1 + i])) continue;
    // Match complete lines, including blank ones. Search one character after
    // the first match so repeated, overlapping excerpts stay ambiguous.
    const text = "\n" + current.join("\n") + "\n";
    const excerpt = "\n" + lines.join("\n") + "\n";
    const offset = text.indexOf(excerpt);
    if (offset === -1) findings.push({ ...item, status: "changed" });
    else if (text.indexOf(excerpt, offset + 1) !== -1) findings.push({ ...item, status: "ambiguous" });
    else {
      const first = text.slice(0, offset).split("\n").length;
      const last = first + lines.length - 1;
      const fragment = "#L" + first + (last === first ? "" : "-L" + last);
      findings.push({ ...item, status: "moved", fragment, suggestedUrl: repo + candidateTag + "/" + path + fragment });
    }
  }
  return findings;
}
