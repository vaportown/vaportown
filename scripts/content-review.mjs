// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Extract published text here. Cumulus resolves sources, selectors, and watches.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { parse } from "parse5";
import { jointReview } from "./content-batch.mjs";
import { markdownText } from "./content-inline.mjs";
import { SaxesParser } from "saxes";
import { readReferenceConfig, verifyPinnedBinary } from "./content-binary.mjs";
import { verifyMusicExamples } from "./content-music.mjs";
import { studyPages, verifyStudyRows, verifyCrawlerExample, verifyMacBundlePin, verifyMonthlyOffer, verifyCommandPassage, verifyExamples, verifySetupPrompts, verifyMissionInstall, verifyHandoffPassage, verifyTrailExamples, verifyVlintExamples, verifyExampleText, workstationScript } from "./content-examples.mjs";

// Load pins and evidence only for commands that use them. An offline
// lookup can run even when a release is unavailable or a pin is invalid.
const argv = process.argv.slice(2);
const lookup = import.meta.main && ["references", "probe", "coverage"].includes(argv.find((word) => !word.startsWith("--")));

const root = resolve(import.meta.dirname, "..");
const blocks = new Set("title main nav div section article aside footer header p li dt dd h1 h2 h3 h4 h5 h6 pre td th br button blockquote figcaption".split(" "));
const skip = new Set(["script", "style", "svg", "template"]);
const meta = new Set(["description", "og:title", "og:description", "og:image:alt", "twitter:title", "twitter:description", "twitter:image:alt"]);
const signals = {
  amount: /\$\d|\b\d+(?:\.\d+)?\s*(?:ms|MB|GB|seconds?|minutes?|hours?|days?)\b|\d%/i,
  license: /open[ -]source|source[ -]available|FSL-1.1|MIT license/i,
  compatibility: /\b(?:macOS|Linux|Windows|iOS|Apple silicon|ARM64|x86_64)\b/i,
  version: /\bv?\d+\.\d+\.\d+\b/,
  procedure: /\b(?:(?:vapor(?:-browser)?|bunx|npx|brew|curl|cargo) [a-z-]|vlint (?:look|snap|walk|map|diff|check|states|doctor)\b|cumulus (?:test|check|demo|scan|record-batch|record|prepare|chunks|find|explain|affected|candidates|references|probe|coverage)\b|trail (?:sync|fuel|status|runway)\b)/,
  contract: /^(?:Exit [0-3]\b|"journeys"\s*:)|\bvlint\.journeys\.json\b/i,
  time: /\b(?:latest|currently|today|yesterday|newest|recently)\b/i,
  absolute: /\b(?:never|always|guarantees?|every|only)\b/i,
};

export function extractHtml(html, onMarkdown, workstation) {
  let matchedScripts = 0;
  const lines = [];
  let parts = [];
  function flush(target = lines) {
    const line = parts.join("").replace(/\s+/gu, " ").trim();
    if (line) target.push(line);
    parts = [];
  }
  function visit(node, target = lines) {
    if (skip.has(node.tagName)) return;
    if (node.nodeName === "#text") parts.push(node.value);
    if (blocks.has(node.tagName) || node.tagName === "tr") flush(target);
    if (node.attrs?.length) {
      const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
      if (node.tagName === "link" && attrs.rel === "alternate" && attrs.type === "text/markdown") {
        onMarkdown?.(attrs.href);
      }
      if (node.tagName === "meta" && meta.has(attrs.name ?? attrs.property) && attrs.content) lines.push(attrs.content);
      for (const key of ["alt", "aria-label", "title"]) if (attrs[key]) lines.push(attrs[key]);
    }
    // Watch an entire row. If a price moves to a different plan, a
    // match on the plan name must carry the new amount and billing unit.
    // Keep accessible labels separate so they cannot shift columns.
    if (node.tagName === "tr") {
      const cells = [];
      for (const child of node.childNodes ?? []) {
        if (child.tagName !== "td" && child.tagName !== "th") {
          visit(child, target);
          flush(target);
          continue;
        }
        const cell = [];
        visit(child, cell);
        cells.push(cell.join(" "));
      }
      if (cells.some(Boolean)) lines.push("| " + cells.join(" | ") + " |");
      return;
    }
    for (const child of node.childNodes ?? []) visit(child, target);
    if (node.tagName === "pre" && workstation) {
      verifyExampleText(node, workstation, "tools.workstation");
      matchedScripts++;
      target.push(...workstation.split("\n"));
      parts = [];
    }
    if (blocks.has(node.tagName)) flush(target);
  }
  visit(parse(html));
  flush();
  if (workstation) assert.equal(matchedScripts, 1, "tools.workstation needs one generated install script in order in HTML");
  return lines;
}

// The site exports HTML fragments as CDATA in RSS and Atom. Parse the XML
// first so escaped markup and split CDATA sections resolve to the same text.
function fields(xml, tags, emit) {
  const parser = new SaxesParser();
  let current;
  let text = "";
  const append = (part) => { if (current) text += part; };
  parser.on("doctype", () => { throw new Error("Unexpected document type in public XML"); });
  parser.on("opentag", ({ name }) => {
    if (tags.includes(name)) { current = name; text = ""; }
  });
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", ({ name }) => {
    if (current === name) { emit(name, text); current = undefined; }
  });
  parser.write(xml).close();
}

function feed(xml) {
  const lines = [];
  fields(xml, ["title", "subtitle", "description", "summary", "content:encoded", "content"], (name, text) => {
    if (name === "content:encoded" || name === "content") lines.push(...extractHtml(text));
    else lines.push(text);
  });
  return lines;
}

export function sitemapFiles(xml) {
  const names = new Set();
  fields(xml, ["loc"], (_, text) => {
    const url = new URL(text.trim());
    assert.equal(url.origin, "https://vapor.town");
    assert.ok(!url.search && !url.hash && !url.username && !url.password, "Unexpected sitemap URL");
    const path = url.pathname.slice(1);
    names.add(/\.(?:html|md|xml|txt)$/.test(path) ? path : join(path, "index.html"));
  });
  assert.ok(names.size, "No public routes in sitemap");
  return names;
}

// Keep the list in platforms.json together. HTML and the feeds collapse a
// <pre> to one line. Markdown and llms-full print one target per line.
// Retain every token and the original line number for each field.
function* releaseFields(lines) {
  for (let i = 0; i < lines.length; i++) {
    const first = lines[i].trim();
    let end = i;
    if (first === "{" && lines[i + 1]?.trim() === '"os": [') {
      end += 2;
      while (/^"[^"]+",?$/.test(lines[end]?.trim() ?? "")) end++;
      if (lines[end]?.trim() !== "]," || lines[end + 2]?.trim() !== "}") {
        yield [i, lines[i]];
        continue;
      }
      end += 2;
    } else if (!first.startsWith('{ "os": [')) {
      yield [i, lines[i]];
      continue;
    }
    const sample = lines.slice(i, end + 1).map((s) => s.trim()).join(" ");
    const fields = /^(\{ "os": \[ [^\]]*\],) ("color": "[^"]*" \})$/.exec(sample);
    if (!fields) {
      yield [i, lines[i]];
      continue;
    }
    yield [i, fields[1]];
    yield [end === i ? i : end - 1, fields[2]];
    i = end;
  }
}

// newsFiles writes one field or list member per line. Keep the list name
// beside each value so a platform in an entity list doesn't look like the
// standalone line in the Cumulus example. Preserve the feed's line numbers.
function* newsFields(lines) {
  let list = "";
  for (const [index, line] of lines.entries()) {
    const field = line.trim();
    if (field.endsWith('": [')) list = field.slice(0, -3);
    else if (field === "{" || field.startsWith("]")) list = "";
    else if (field.startsWith('"')) yield [index, list ? list + "[] " + field : field];
  }
}

export function passages(document, source, onMarkdown) {
  const workstation = workstationScript(document, source);
  const lines = document.endsWith(".html") ? extractHtml(source, onMarkdown, workstation)
    : document.endsWith(".xml") ? feed(source) : source.split(/\r?\n/);
  const result = [];
  const fields = document === "news.json" ? newsFields(lines) : releaseFields(lines);
  for (const [index, raw] of fields) {
    // Cumulus also recognizes the Unicode next-line and record separators.
    const text = raw.replace(/[\s\u001c-\u001e\u0085]+/gu, " ").trim();
    if (!text) continue;
    verifyCommandPassage(document, index + 1, text);
    verifyHandoffPassage(document, index + 1, text);
    if ((document === "index.html" || document === "index.md") &&
        /\bopen[ -]source\b/i.test(text) && /\b(swarms?|Vapor card|Vapor is|Vapor CLI)\b/i.test(text)) {
      throw new Error(document + ":" + (index + 1) + ": check the Vapor license against the product claim");
    }
    result.push({
      document,
      line: result.length * 2 + 1,
      extractedLine: index + 1,
      text,
      watches: [],
      signals: Object.keys(signals).filter((key) => signals[key].test(text)),
    });
  }
  return result;
}

// A prefix keeps published examples inert. A blank line limits each watch's
// evidence fingerprint to its own passage, even on long generated pages.
export function serialize(rows) {
  return rows.map(({ text }) => "> " + text).join("\n\n") + "\n";
}

function renderRegistry(config, documents) {
  const claims = {};
  function include(id) {
    if (Object.hasOwn(claims, id)) return;
    const claim = config.claims[id];
    claims[id] = {
      ...claim,
      targets: [],
      sources: (claim.sources ?? []).map((source) => ({ repository: "site", ...source })),
    };
    for (const dependency of claim.dependsOn ?? []) include(dependency);
  }
  for (const [id, claim] of Object.entries(config.claims)) {
    if (claim.mentions?.length) include(id);
  }
  assert.ok(Object.keys(claims).length, "Add a public watch to cumulus.json.");
  return { version: 1, documents, claims };
}

export function attachWatches(files, claims) {
  for (const claim of claims) assert.equal(claim.status, "ok", claim.id + " " + claim.reasons.join(", "));
  assignLocations(files, claims);
}

function assignLocations(files, claims) {
  for (const claim of claims) {
    for (const { path, line, kind, text } of claim.occurrences) {
      const passage = files.get(path)?.[(line - 1) / 2];
      assert.equal(kind, "watch", path + ": published examples must stay inert");
      assert.ok(passage && "> " + passage.text === text, path + ":" + line + ": passage mismatch");
      passage.watches.push(claim.id);
    }
    if (claim.mentions?.length) assert.ok(claim.occurrences.length, claim.id + ": missing published watch");
  }
}

// A published query must use the same selectors that the author just edited.
// Comparing the projected registry catches stale rules without consulting Git.
export function verifyPublishedRegistry(generated, source) {
  assert.ok(
    JSON.stringify(generated) === JSON.stringify(renderRegistry(source, generated.documents)),
    "The published watches have changed. Run npm run content:review before querying them.",
  );
}

function reviewFile() {
  return readFileSync(join(root, "config/public-reviews.json"), "utf8");
}

function publicReviews(claims) {
  const evidence = JSON.parse(reviewFile());
  // Upstream comparisons project only the claims for one repository.
  return Object.fromEntries(Object.entries(evidence).filter(([id]) => Object.hasOwn(claims, id)));
}

// These guides and calculators publish pipe tables with no nested pipes.
// Compare the text in each cell, including headings, units, paths, and notes.
// A directory name can share a cell with prose or a linked label.
export function verifyCatalogRows(files) {
  const pages = new Set();
  for (const page of studyPages.keys()) {
    if (files.has(page + ".md.txt") || files.has(page + "/index.html.txt")) pages.add(page);
  }
  for (const file of files.keys()) {
    const match = /^(models\/[^/]+|docs\/cli-skills-and-mcp-setup|tools\/(?:subscription-pool-planner|mcp-vs-cli-token-estimator))(?:\/index\.html|\.md)\.txt$/.exec(file);
    if (match) pages.add(match[1]);
  }
  function table(file, markdown) {
    const rows = [];
    for (const { text } of files.get(file + ".txt") ?? []) {
      if (!text.startsWith("|") || !text.endsWith("|")) continue;
      const cells = text.slice(1, -1).split("|").map((cell) => cell.trim());
      if (markdown && cells.every((cell) => /^:?-{3,}:?$/.test(cell))) continue;
      rows.push(markdown ? cells.map(markdownText) : cells);
    }
    assert.ok(rows.length > 1, file + ": missing catalog table");
    return rows;
  }
  for (const page of pages) {
    const rows = table(page + "/index.html", false);
    assert.deepEqual(rows, table(page + ".md", true), page + ": catalog tables differ");
    verifyStudyRows(page, rows);
  }
}

// A player CSS or worker edit changes the bundle digest, including for an
// unchanged copy of the Music skill. Keep package versions and relative
// filenames in the review identity. The passage retains its deployed URL.
export function reviewPath(document) {
  return document.replace(/^(music-assets\/\d+\.\d+\.\d+)-[a-f0-9]{16}\//, "$1/") + ".txt";
}

export function stagePublicText(build, out, config, required, visitSource) {
  const files = new Map();
  const alternates = new Map();
  const expected = sitemapFiles(readFileSync(join(build, "sitemap.xml"), "utf8"));
  const names = readdirSync(build, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile())
    .map((item) => relative(build, join(item.parentPath, item.name)))
    .filter((name) => /\.(html|md)$/.test(name) || expected.has(name) || name === "news.json" || name === "news/feed.xml" || name === "news/rss.xml")
    .sort();
  assert.ok(names.includes("index.html") && names.includes("index.md"), "Run npm run build before reviewing the site.");
  for (const name of names) {
    const source = readFileSync(join(build, name), "utf8");
    const rows = passages(name, source, (href) => {
      const url = new URL(href, "https://vapor.town/" + name);
      assert.ok(url.origin === "https://vapor.town" && url.pathname.endsWith(".md"), name + ": invalid Markdown twin");
      assert.ok(!alternates.has(name), name + ": duplicate Markdown twin");
      alternates.set(name, url.pathname.slice(1));
    });
    const file = reviewPath(name);
    visitSource?.(name, source, file);
    assert.ok(!files.has(file), "duplicate review path " + file);
    files.set(file, rows);
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), serialize(rows));
  }
  for (const name of expected) {
    assert.ok(files.get(reviewPath(name))?.[0]?.document === name, name + ": missing sitemap document or empty extraction");
  }
  for (const [name, twin] of alternates) {
    assert.ok(files.get(reviewPath(twin))?.[0]?.document === twin, name + ": missing Markdown twin " + twin);
  }
  verifyCatalogRows(files);
  const registry = renderRegistry(config, [...files.keys()]);
  if (required !== undefined) {
    const watched = Object.entries(registry.claims).filter(([, claim]) => claim.mentions?.length).map(([id]) => id);
    assert.deepEqual(watched.sort(), Object.keys(required).sort(), "Assign each published claim to a route in config/public-claims.json");
    for (const [id, paths] of Object.entries(required)) assert.ok(paths.length, id + ": no required routes");
  }
  writeFileSync(join(out, "cumulus.json"), JSON.stringify(registry, null, 2) + "\n");
  return { files, expected, alternates, registry };
}

export function stagePublished(build, out, config, required, { subset = false } = {}) {
  const stage = stagePublicText(build, out, config, required);
  // Give the full file to the native decoder. Parsing it in JS first would
  // hide duplicate keys and filtering it could hide orphaned decisions.
  writeFileSync(join(out, "cumulus.reviews.json"), subset
    ? JSON.stringify(publicReviews(stage.registry.claims), null, 2) + "\n"
    : reviewFile());
  return stage;
}

// Similar product names, prerequisites, and rule IDs can reopen unrelated
// reviews. Check the rendered matches as well as the required locations.
export function verifyWatchScope(rows) {
  for (const { text, document, watches } of rows) {
    const exclude = (id) => assert.ok(!watches.includes(id), id + ": unrelated match on " + document);
    if (document.startsWith("docs/faq") && text.includes("The CLI and local service run on") &&
        !text.includes("Cumulus")) exclude("tools.cumulus.install");
    if (document.startsWith("blog/agent-browsers-and-vapor-browser") &&
        text.includes("playwright-core install") && !text.includes("vlint")) exclude("tools.vlint.install");
    if (document.startsWith("vocab/") && !text.includes("report.html")) exclude("tools.vlint.geometry");
    if (document.startsWith("vocab/") && !text.includes("receipt")) exclude("tools.vlint.receipt");
    if ((document === "buildlog.md" || document === "buildlog/index.html") &&
        text.startsWith("Trail matched ")) exclude("trail.fuel");
    if (text.includes("Antigravity launch receipts")) exclude("cli.receipt");
    if (text.includes("/browser request") && !text.includes("vlint")) exclude("tools.vlint.requests");
  }
}

// Use each page's declared alternate. Several entry points can share a guide.
// Keep the original Markdown (including URLs) in the review fingerprint. Only
// use the visible text to pair passages, never to transfer a watch.
function verifyTwinWatches(files, alternates) {
  for (const [page, guide] of alternates) {
    const html = new Map(files.get(reviewPath(page)).map((row) => [row.text, row]));
    for (const row of files.get(reviewPath(guide))) {
      const match = html.get(markdownText(row.text));
      if (!match) continue;
      assert.deepEqual(match.watches.toSorted(), row.watches.toSorted(),
        "watch mismatch on " + page + ":" + match.extractedLine + " and " + guide + ":" + row.extractedLine);
    }
  }
}

function requireLocations(files, alternates, required) {
  verifyTwinWatches(files, alternates);
  for (const rows of files.values()) verifyWatchScope(rows);
  for (const [id, paths] of Object.entries(required ?? {})) {
    for (const path of paths) {
      assert.ok(files.get(path + ".txt")?.some((row) => row.watches.includes(id)), id + ": missing watch on " + path);
    }
  }
}

export function previewRows({ files, registry, alternates }, claims, required) {
  assert.deepEqual(claims.map(({ id }) => id).sort(), Object.keys(registry.claims).sort());
  const pending = [];
  for (const claim of claims) {
    if (claim.status === "review") pending.push(claim.id);
    else assert.equal(claim.status, "ok", claim.id + " " + claim.reasons.join(", "));
  }
  assignLocations(files, claims);
  requireLocations(files, alternates, required);
  return { rows: [...files.values()].flat(), pending };
}

// Preview can display cases due for review. It has no path to the saved
// inventory. A failed selector, missing watch, or broken route still fails.
export function previewPassages(build, config, scan, required) {
  const temp = mkdtempSync(join(tmpdir(), "content-leads-"));
  try {
    const stage = stagePublished(build, temp, config, required);
    return previewRows(stage, scan(temp), required);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export async function localSources() {
  const { sourceRepos } = await import("./content-pins.mjs");
  return Object.fromEntries(Object.entries(sourceRepos).map(([alias, name]) => [alias, resolve(root, "..", name)]));
}

export function candidatePassages(binary, repos) {
  const load = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
  const bindings = Object.entries({ ...repos, site: root }).flatMap(([alias, path]) => ["--repo", alias + "=" + path]);
  return previewPassages(join(root, "apps/web/dist/client"), load("cumulus.json"), (cwd) => {
    const output = execFileSync(binary, ["scan", "--json", ...bindings], {
      cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
    });
    return JSON.parse(output);
  }, load("config/public-claims.json"));
}

export function inventory(build, out, config, scan, required, options = {}) {
  const { files, expected, alternates, registry } = stagePublished(build, out, config, required, options);
  const claims = scan(out);
  assert.deepEqual(claims.map(({ id }) => id).sort(), Object.keys(registry.claims).sort());
  attachWatches(files, claims);
  requireLocations(files, alternates, required);
  const rows = [...files.values()].flat();
  writeFileSync(join(out, "passages.jsonl"), rows.map((row) => JSON.stringify(row)).join("\n") + "\n");
  const report = {
    files: files.size,
    sitemap: expected.size,
    alternates: alternates.size,
    claims: claims.length,
    passages: rows.length,
    watched: rows.filter((row) => row.watches.length).length,
    unmapped_signals: rows.filter((row) => row.signals.length && !row.watches.length).length,
  };
  writeFileSync(join(out, "coverage.json"), JSON.stringify({
    ...report,
    signals: Object.fromEntries(Object.keys(signals).map((signal) => [
      signal, rows.filter((r) => !r.watches.length && r.signals.includes(signal)).length,
    ])),
    documents: Object.fromEntries(claims.map(({ id, occurrences }) => [
      id, [...new Set(occurrences.map(({ path }) => files.get(path)[0].document))].sort(),
    ])),
  }, null, 2) + "\n");
  return report;
}

export async function review(binary, repos) {
  const { pins } = await import("./content-pins.mjs");
  const { citedLines } = await import("./content-citations.mjs");
  const dist = join(root, "apps/web/dist");
  const build = join(dist, "client");
  function run(cwd, ...args) {
    return execFileSync(binary, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  }
  const bindings = Object.entries(repos).flatMap(([name, dir]) => ["--repo", name + "=" + dir]);
  process.stdout.write(run(root, "test", ...bindings));
  run(root, "check", "--require-reviews", "--summary", ...bindings);
  const { monthly } = JSON.parse(readFileSync(join(root, "config/public-plans.json"), "utf8"));
  verifyMonthlyOffer(readFileSync(join(build, "index.html"), "utf8"), monthly);
  const crawler = join(build, "tools/llms-txt-and-ai-crawler-validator");
  verifyCrawlerExample(readFileSync(join(crawler, "index.html"), "utf8"), readFileSync(crawler + ".md", "utf8"));
  const { verifyNews } = await import("./content-news.mjs");
  verifyNews(root, build);
  verifyMacBundlePin(root, repos.mac);
  for (const doc of ["docs/missions.md", "docs/missions/index.html", "llms-full.txt"]) {
    verifyMissionInstall(doc, readFileSync(join(build, doc), "utf8"));
  }
  verifySetupPrompts(build);
  verifyExamples(build, repos.cumulus, binary, repos.vapor);
  verifyMusicExamples(build, repos.music);
  verifyTrailExamples(build, repos.trail);
  verifyVlintExamples(build, repos.vlint);
  const temp = mkdtempSync(join(dist, "cumulus-"));
  try {
    const config = JSON.parse(readFileSync(join(root, "cumulus.json"), "utf8"));
    const required = JSON.parse(readFileSync(join(root, "config/public-claims.json"), "utf8"));
    const result = inventory(build, temp, config, (cwd) => {
      const sources = ["--repo", "site=" + root, ...bindings];
      run(cwd, "check", "--require-reviews", "--summary", ...sources);
      return JSON.parse(run(cwd, "scan", "--json", ...sources));
    }, required);
    const rows = readFileSync(join(temp, "passages.jsonl"), "utf8").trimEnd().split("\n").map((s) => JSON.parse(s));
    const citations = citedLines("vapor", pins.vapor.tag, repos.vapor, config.claims, rows);
    console.log("Verified CLI source links", citations.size);
    const out = join(dist, "cumulus");
    rmSync(out, { recursive: true, force: true });
    renameSync(temp, out);
    console.log("Cumulus published passages", result);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function parseQuery(argv) {
  const args = [...argv];
  const flags = new Set();
  while (args[0]?.startsWith("--")) {
    const flag = args.shift();
    assert.ok(["--pinned", "--published", "--candidate", "--both"].includes(flag) && !flags.has(flag),
      "Unexpected or repeated review option " + flag);
    flags.add(flag);
  }
  const pinned = flags.has("--pinned");
  const published = flags.has("--published") || flags.has("--candidate");
  const command = args[0];
  if (flags.has("--both")) {
    assert.ok(!published, "Choose --both on its own or with --pinned.");
    assert.ok((command === "prepare" && args.slice(1).every((id) => !id.startsWith("-"))) ||
      (command === "record-batch" && args.length === 2 && args[1] && !args[1].startsWith("-")),
      "Use --both prepare [ID ...] or --both record-batch DIRECTORY.");
    return { args, pinned, published: true, candidate: true, both: true };
  }
  if (published || command !== undefined) {
    assert.ok((!published && command === "test") ||
      ["affected", "candidates", "check", "scan", "chunks", "explain", "find", "references", "probe", "coverage", "record", "prepare", "record-batch"].includes(command),
      "Choose a Cumulus query.");
  }
  const references = command === "references";
  const probe = command === "probe";
  let probeAlias;
  if (references || probe || command === "coverage") {
    const end = args.indexOf("--");
    const options = end < 0 ? args : args.slice(0, end);
    assert.ok(!options.some((arg) => /^--repo(?:=|$)/.test(arg)), "Omit --repo. The review command supplies repository paths.");
    if (published && command === "coverage") {
      // The generated index has no Git history. Resolve the baseline
      // before changing the working directory to the candidate.
      assert.ok(!options.some((arg) => /^--since(?:=|$)/.test(arg)), "Use --against DIR to compare built pages.");
      for (const [i, arg] of options.entries()) {
        if (!/^--against(?:=|$)/.test(arg)) continue;
        const separate = arg === "--against";
        const dir = separate ? options[i + 1] : arg.slice("--against=".length);
        assert.ok(dir && !(separate && dir.startsWith("-")), "Expected a directory after --against.");
        if (separate) args[i + 1] = resolve(root, dir);
        else args[i] = "--against=" + resolve(root, dir);
      }
    }
    if (probe) {
      for (const [i, option] of options.entries()) {
        if (!/^--in(?:=|$)/.test(option)) continue;
        assert.equal(probeAlias, undefined, "Choose one probe repository.");
        probeAlias = option === "--in" ? options[i + 1] : option.slice("--in=".length);
        assert.ok(probeAlias && !probeAlias.startsWith("-"), "Expected a repository after --in.");
        assert.ok(published || probeAlias !== "site", "Use --in site with --candidate or --published.");
      }
    }
    assert.ok(!published || !options.includes("--registry-only"),
      "Use --registry-only with the source registry. Omit --candidate and --published.");
  }
  const candidate = flags.has("--candidate") || (published && ["record", "prepare", "record-batch"].includes(command));
  if (command === "check" && !args.includes("--require-reviews")) args.push("--require-reviews");
  return { args, pinned, published, candidate, references, probeAlias };
}

function query(binary, repos, { args, published, candidate, references, probeAlias, both }) {
  if (!args.length) return review(binary, repos);
  const inspectOnly = references || args[0] === "probe" || args[0] === "coverage";
  const dist = join(root, "apps/web/dist");
  // An overdue review cannot rebuild the index. Use the latest site build
  // without replacing the last successful inventory or its evidence.
  const temp = candidate ? mkdtempSync(join(dist, "review-")) : undefined;
  try {
    const cwd = temp ?? (published ? join(dist, "cumulus") : root);
    if (published) {
      const registryPath = join(root, "cumulus.json");
      const config = inspectOnly ? readReferenceConfig(binary, registryPath) : JSON.parse(readFileSync(registryPath, "utf8"));
      if (temp) {
        const stage = inspectOnly ? stagePublicText : stagePublished;
        stage(join(dist, "client"), temp, config, JSON.parse(readFileSync(join(root, "config/public-claims.json"), "utf8")));
      } else {
        const generated = JSON.parse(readFileSync(join(cwd, "cumulus.json"), "utf8"));
        verifyPublishedRegistry(generated, config);
        if (!inspectOnly) {
          assert.equal(readFileSync(join(cwd, "cumulus.reviews.json"), "utf8"), reviewFile(),
            "Published reviews changed. Rebuild the index or use --candidate.");
        }
      }
    }
    if (both) {
      console.log(jointReview(binary, root, cwd, repos, args));
      return;
    }
    const needsSite = !inspectOnly || probeAlias === "site";
    const sources = published && needsSite ? { ...repos, site: root } : repos;
    const bindings = Object.entries(sources).flatMap(([alias, path]) => ["--repo", alias + "=" + path]);
    const result = spawnSync(binary, [...args, ...bindings], { cwd, stdio: "inherit" });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? (inspectOnly ? 2 : 1);
  } finally {
    if (temp) rmSync(temp, { recursive: true, force: true });
  }
}

const usage = `npm run content:review -- [--pinned] [--published | --candidate | --both] [command]

Run without a command to check source and built pages and save the passage index.
Use --pinned to fetch the exact source revisions. Otherwise use sibling checkouts.
The references command reads citations offline and ignores review decisions.
For references and coverage, --pinned checks only the installed Cumulus version.
Use --in NAME for a repository. Add --registry-only to plan before a build.
Use probe to preview one edit. Add --in NAME for another repository.
With --stdin, send before and after strings or a JSON pointer and value.
Compare source text with coverage --since REF. For built pages use --against DIR,
relative to the site checkout. Add --fail-on-loss to exit 1 on a possible gap.
With --since, add --fail-on-exclusion to fail when a tracked file leaves the
registry under its own name or in an exact staged move.
Add --candidates to inspect unmarked terms on both sides of the edit.
A candidate alone leaves the exit code unchanged.
An unmatched citation or a probe with no affected claims exits 1. Errors exit 2.
Queries read the source files by default. --published reads the last verified index.
--candidate reads the latest build without replacing the index. Published reviews
use the candidate for prepare, record, and record-batch.
Use --both prepare [ID ...] when the same evidence covers the source and page.
Open decisions.json in the printed directory. Fill in assessment and evidence.
Keep the base, claim IDs, and fingerprints unchanged.
Run --both record-batch DIRECTORY to get both proposed review files in a new directory.

npm run content:review -- --pinned test
npm run content:review -- coverage --since origin/main --fail-on-loss --fail-on-exclusion --candidates
npm run --silent content:review -- --candidate coverage --against ../previous --candidates --json
npm run --silent content:review -- probe apps/web/src/data/comparisons.ts --stdin --json
npm run --silent content:review -- --pinned probe cumulus.reviews.json --in music --stdin --json
npm run content:review -- references https://vapor.town/api/billing/plans --summary
npm run content:review -- references --in vapor --registry-only
npm run --silent content:review -- --published references --graph --json
npm run content:review -- --pinned --candidate check --summary
npm run content:review -- --pinned --candidate explain cli.search
npm run --silent content:review -- --pinned --published prepare

Use cumulus --help for query arguments. Read the evidence before recording a decision.`;

if (import.meta.main && process.argv.length === 3 && ["-h", "--help"].includes(process.argv[2])) {
  console.log(usage);
} else if (import.meta.main) {
  try {
    const binary = process.env.CUMULUS_BIN ? resolve(process.env.CUMULUS_BIN) : "cumulus";
    const options = parseQuery(argv);
    if (!options.args.length || options.args[0] === "test") {
      // Catch local review wording errors before fetching any release sources.
      const { verifyReviewNames } = await import("./content-pins.mjs");
      verifyReviewNames();
    }
    const { probeAlias } = options;
    const localProbe = options.args[0] === "probe" && (!probeAlias || probeAlias === "site");
    if (options.references || localProbe || options.args[0] === "coverage") {
      if (options.pinned) {
        await verifyPinnedBinary(binary);
      }
      await query(binary, {}, options);
    } else if (options.pinned) {
      const { withPinnedSources } = await import("./content-pins.mjs");
      await withPinnedSources(binary, (repos) => query(binary, repos, options), probeAlias);
    } else {
      const repos = await localSources();
      if (probeAlias) assert.ok(Object.hasOwn(repos, probeAlias), "Unknown source repository");
      await query(binary, probeAlias ? { [probeAlias]: repos[probeAlias] } : repos, options);
    }
  } catch (error) {
    // Offline queries reserve exit 1 for a valid result, including a coverage loss.
    if (!lookup) throw error;
    console.error(error.message);
    process.exitCode = 2;
  }
}
