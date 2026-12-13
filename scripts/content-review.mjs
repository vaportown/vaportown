// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Extract published text here. Cumulus resolves sources, selectors, and watches.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { parse } from "parse5";
import { SaxesParser } from "saxes";
import { verifyExamples, verifyHandoffPassage, verifyTrailExamples, verifyTrailPassage } from "./content-examples.mjs";

const root = resolve(import.meta.dirname, "..");
export const sourceRepos = {
  cumulus: "cumulus", vapor: "vapor", spec: "vapor-spec", vlint: "vlint",
  browser: "vapor-browser", mac: "vapor-mac", trail: "vapor-trail",
};

const blocks = new Set("title main nav div section article aside footer header p li dt dd h1 h2 h3 h4 h5 h6 pre td th br button blockquote figcaption".split(" "));
const skip = new Set(["script", "style", "svg", "template"]);
const meta = new Set(["description", "og:title", "og:description", "og:image:alt", "twitter:title", "twitter:description", "twitter:image:alt"]);
const signals = {
  amount: /\$\d|\b\d+(?:\.\d+)?\s*(?:ms|MB|GB|seconds?|minutes?|hours?|days?)\b|\d%/i,
  license: /open[ -]source|source[ -]available|FSL-1.1|MIT license/i,
  compatibility: /\b(?:macOS|Linux|Windows|iOS|Apple silicon|ARM64|x86_64)\b/i,
  version: /\bv?\d+\.\d+\.\d+\b/,
  procedure: /\b(?:(?:vapor(?:-browser)?|bunx|npx|brew|curl|cargo) [a-z-]|vlint (?:look|snap|walk|map|diff|check|init)\b|cumulus (?:check|demo|scan|record|find|explain|affected|candidates)\b|trail (?:sync|fuel|status|runway)\b)/,
  time: /\b(?:latest|currently|today|yesterday|newest|recently)\b/i,
  absolute: /\b(?:never|always|guarantees?|every|only)\b/i,
};

export function extractHtml(html, onMarkdown) {
  const lines = [];
  let parts = [];
  function flush() {
    const line = parts.join("").replace(/\s+/gu, " ").trim();
    if (line) lines.push(line);
    parts = [];
  }
  function visit(node) {
    if (skip.has(node.tagName)) return;
    if (node.nodeName === "#text") parts.push(node.value);
    if (blocks.has(node.tagName)) flush();
    if (node.attrs?.length) {
      const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
      if (node.tagName === "link" && attrs.rel === "alternate" && attrs.type === "text/markdown") {
        onMarkdown?.(attrs.href);
      }
      if (node.tagName === "meta" && meta.has(attrs.name ?? attrs.property) && attrs.content) lines.push(attrs.content);
      for (const key of ["alt", "aria-label", "title"]) if (attrs[key]) lines.push(attrs[key]);
    }
    for (const child of node.childNodes ?? []) visit(child);
    if (blocks.has(node.tagName)) flush();
  }
  visit(parse(html));
  flush();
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

export function passages(document, source, onMarkdown) {
  const lines = document.endsWith(".html") ? extractHtml(source, onMarkdown)
    : document.endsWith(".xml") ? feed(source) : source.split(/\r?\n/);
  const result = [];
  for (const [index, raw] of lines.entries()) {
    // Cumulus also recognizes the Unicode next-line and record separators.
    const text = raw.replace(/[\s\u001c-\u001e\u0085]+/gu, " ").trim();
    if (!text) continue;
    verifyTrailPassage(document, index + 1, text);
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
  for (const claim of claims) {
    assert.equal(claim.status, "ok", claim.id + " " + claim.reasons.join(", "));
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

function publicReviews(claims) {
  const evidence = JSON.parse(readFileSync(join(root, "config/public-reviews.json"), "utf8"));
  // Upstream comparisons project only the claims for one repository.
  return Object.fromEntries(Object.entries(evidence).filter(([id]) => Object.hasOwn(claims, id)));
}

function stagePublished(build, out, config, required) {
  const files = new Map();
  const alternates = new Map();
  const expected = sitemapFiles(readFileSync(join(build, "sitemap.xml"), "utf8"));
  const names = readdirSync(build, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile())
    .map((item) => relative(build, join(item.parentPath, item.name)))
    .filter((name) => /\.(html|md)$/.test(name) || expected.has(name))
    .sort();
  assert.ok(names.includes("index.html") && names.includes("index.md"), "Run npm run build before reviewing the site.");
  for (const name of names) {
    const rows = passages(name, readFileSync(join(build, name), "utf8"), (href) => {
      const url = new URL(href, "https://vapor.town/" + name);
      assert.ok(url.origin === "https://vapor.town" && url.pathname.endsWith(".md"), name + ": invalid Markdown twin");
      assert.ok(!alternates.has(name), name + ": duplicate Markdown twin");
      alternates.set(name, url.pathname.slice(1));
    });
    const file = name + ".txt";
    files.set(file, rows);
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), serialize(rows));
  }
  for (const name of expected) {
    assert.ok(files.get(name + ".txt")?.length, name + ": missing sitemap document or empty extraction");
  }
  for (const [name, twin] of alternates) {
    assert.ok(files.get(twin + ".txt")?.length, name + ": missing Markdown twin " + twin);
  }
  const registry = renderRegistry(config, [...files.keys()]);
  if (required !== undefined) {
    const watched = Object.entries(registry.claims).filter(([, claim]) => claim.mentions?.length).map(([id]) => id);
    assert.deepEqual(watched.sort(), Object.keys(required).sort(), "Assign each published claim to a route in config/public-claims.json");
    for (const [id, paths] of Object.entries(required)) assert.ok(paths.length, id + ": no required routes");
  }
  writeFileSync(join(out, "cumulus.json"), JSON.stringify(registry, null, 2) + "\n");
  writeFileSync(join(out, "cumulus.reviews.json"), JSON.stringify(publicReviews(registry.claims), null, 2) + "\n");
  return { files, expected, alternates, registry };
}

export function inventory(build, out, config, scan, required) {
  const { files, expected, alternates, registry } = stagePublished(build, out, config, required);
  const claims = scan(out);
  assert.deepEqual(claims.map(({ id }) => id).sort(), Object.keys(registry.claims).sort());
  attachWatches(files, claims);
  for (const [id, paths] of Object.entries(required ?? {})) {
    for (const path of paths) {
      assert.ok(files.get(path + ".txt")?.some((row) => row.watches.includes(id)), id + ": missing watch on " + path);
    }
  }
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
      id, [...new Set(occurrences.map(({ path }) => path.slice(0, -4)))].sort(),
    ])),
  }, null, 2) + "\n");
  return report;
}

export function review(binary, repos) {
  const dist = join(root, "apps/web/dist");
  const build = join(dist, "client");
  function run(cwd, ...args) {
    return execFileSync(binary, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  }
  const bindings = Object.entries(repos).flatMap(([name, dir]) => ["--repo", name + "=" + dir]);
  run(root, "check", "--summary", ...bindings);
  verifyExamples(build, run, repos.cumulus);
  verifyTrailExamples(build, repos.trail);
  const temp = mkdtempSync(join(dist, "cumulus-"));
  try {
    const config = JSON.parse(readFileSync(join(root, "cumulus.json"), "utf8"));
    const required = JSON.parse(readFileSync(join(root, "config/public-claims.json"), "utf8"));
    const result = inventory(build, temp, config, (cwd) =>
      JSON.parse(run(cwd, "scan", "--json", "--repo", "site=" + root, ...bindings)), required);
    const out = join(dist, "cumulus");
    rmSync(out, { recursive: true, force: true });
    renameSync(temp, out);
    console.log("Cumulus published passages", result);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const binary = process.env.CUMULUS_BIN ? resolve(process.env.CUMULUS_BIN) : "cumulus";
  const repos = Object.fromEntries(Object.entries(sourceRepos).map(([alias, name]) => [alias, resolve(root, "..", name)]));
  const args = process.argv.slice(2);
  if (!args.length) {
    review(binary, repos);
  } else {
    const published = args[0] === "--published";
    if (published) args.shift();
    assert.ok(["affected", "candidates", "check", "scan", "chunks", "explain", "find", "record"].includes(args[0]), "Choose a Cumulus query.");
    const dist = join(root, "apps/web/dist");
    // A changed passage invalidates the previous review. Prepare a fresh
    // candidate without replacing the last successful index or its evidence.
    const candidate = published && args[0] === "record" ? mkdtempSync(join(dist, "review-")) : undefined;
    try {
      const cwd = candidate ?? (published ? join(dist, "cumulus") : root);
      if (published) {
        const config = JSON.parse(readFileSync(join(root, "cumulus.json"), "utf8"));
        if (candidate) {
          stagePublished(join(dist, "client"), candidate, config, JSON.parse(readFileSync(join(root, "config/public-claims.json"), "utf8")));
        } else {
          const generated = JSON.parse(readFileSync(join(cwd, "cumulus.json"), "utf8"));
          verifyPublishedRegistry(generated, config);
          assert.deepEqual(JSON.parse(readFileSync(join(cwd, "cumulus.reviews.json"), "utf8")), publicReviews(generated.claims),
            "Published reviews changed. Run npm run content:review to rebuild the index.");
        }
        repos.site = root;
      }
      const bindings = Object.entries(repos).flatMap(([alias, path]) => ["--repo", alias + "=" + path]);
      const result = spawnSync(binary, [...args, ...bindings], { cwd, stdio: "inherit" });
      if (result.error) throw result.error;
      process.exitCode = result.status ?? 1;
    } finally {
      if (candidate) rmSync(candidate, { recursive: true, force: true });
    }
  }
}
