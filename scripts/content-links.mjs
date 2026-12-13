// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A link is a place to look. A review of the same URL elsewhere says
// nothing about whether this page makes the same claim.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { BlockList } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { marked } from "marked";
import { parse } from "parse5";
import { routeOf, scopeOf } from "./content-leads.mjs";

const usage = `npm run content:links -- [--route PATH] [--url URL] [--gaps] [--all] [--limit N] [--json]

Scan outbound HTTP links in the latest HTML and Markdown build, offline.
Match source URLs and dependent claims in the same build with Cumulus 0.8.
Ignore the fragment only. A match means a related claim occurs on the page.
Check the wording and source before treating it as evidence.

Use --gaps for links without a related claim on that page. Use --route for
one page or --all to include history, aliases, and reference pages.
--limit counts resources. By default, scan current pages.`;
const key = url => url.split("#", 1)[0];
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;

// BlockList compares IPv4 addresses and their IPv6 mappings alike.
const local = new BlockList();
local.addAddress("0.0.0.0");
local.addSubnet("127.0.0.0", 8);
local.addAddress("::", "ipv6");
local.addAddress("::1", "ipv6");

function external(url) {
  if (!/^https?:\/\/[^/\s]/i.test(url) || /[\s\\\p{Cc}]/u.test(url)) return false;
  let host;
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password) return false;
    host = parsed.hostname.replace(/\.$/, "");
  } catch { return false; }
  if (host.startsWith("[")) return !local.check(host.slice(1, -1), "ipv6");
  if (/^\d+(?:\.\d+){3}$/.test(host)) return !local.check(host);
  return host !== "vapor.town" && host !== "www.vapor.town" && host !== "localhost" && !host.endsWith(".localhost");
}

export function parseLinkOptions(args) {
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    route: { type: "string" }, url: { type: "string" }, limit: { type: "string" },
    json: { type: "boolean" }, all: { type: "boolean" }, gaps: { type: "boolean" },
  } });
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== "option") continue;
    if (seen.has(token.name)) throw new Error("Repeated option --" + token.name);
    seen.add(token.name);
  }
  if (values.url !== undefined && !external(values.url)) throw new Error("Supply an external HTTP or HTTPS URL.");
  if (values.route !== undefined && !/^\/(?!\/)[^?\s#\\\p{Cc}]*$/u.test(values.route)) throw new Error("Supply a route beginning with /.");
  if (values.limit !== undefined && (!/^[1-9]\d*$/.test(values.limit) || !Number.isSafeInteger(Number(values.limit)))) {
    throw new Error("Use a positive integer for --limit.");
  }
  return { ...values, limit: values.limit === undefined ? undefined : Number(values.limit) };
}

const skip = new Set(["script", "style", "template", "svg", "nav", "footer"]);

// Render Markdown to inert HTML so the same walk handles entities,
// reference definitions, raw HTML, code fences, and nested link labels.
// Use the anchor's position among outbound links in this document. The
// generated HTML cannot tell us a line number in the Markdown source.
export function outboundLinks(document, source) {
  const html = document.endsWith(".md") ? marked.parse(source, { async: false }) : source;
  const links = [];
  const stack = [{ node: parse(html) }];
  while (stack.length) {
    const item = stack.pop();
    const { node } = item;
    if (skip.has(node.tagName)) continue;
    let anchor = item.anchor;
    if (node.tagName === "a") {
      const url = node.attrs.find(attr => attr.name === "href")?.value.trim();
      if (!url || !external(url)) continue;
      anchor = { document, ordinal: links.length + 1, url, label: "" };
      links.push(anchor);
    }
    if (anchor && node.value) anchor.label += node.value;
    if (anchor && node.tagName === "img") anchor.label += node.attrs.find(attr => attr.name === "alt")?.value ?? "";
    for (let i = (node.childNodes?.length ?? 0) - 1; i >= 0; i--) stack.push({ node: node.childNodes[i], anchor });
  }
  for (const link of links) link.label = link.label.replace(/\s+/g, " ").trim().slice(0, 180);
  return links;
}

// Propagate each distinct resource once per claim in the CLI's dependency
// order. Keep registration separate from occurrence in this exact file.
export function resourcesByClaim(graph) {
  const parents = new Map(), resources = new Map();
  if (!Array.isArray(graph)) throw new Error("Expected the Cumulus reference graph.");
  const text = s => typeof s === "string" && s.length > 0;
  for (const { id, via, direct, occurrences } of graph) {
    if (!text(id) || parents.has(id) || !Array.isArray(via) || !Array.isArray(direct) ||
        !direct.every(item => text(item.url)) || !Array.isArray(occurrences) ||
        !occurrences.every(item => text(item.path))) throw new Error("Invalid reference row.");
    const urls = new Set(direct.map(({ url }) => key(url)));
    const reached = new Set(urls);
    for (const parent of via) {
      if (!parents.has(parent)) throw new Error("Missing parent " + parent);
      for (const resource of parents.get(parent)) reached.add(resource);
    }
    parents.set(id, reached);
    const documents = new Set(occurrences.map(item => item.path));
    for (const resource of reached) {
      if (!resources.has(resource)) resources.set(resource, []);
      resources.get(resource).push({ id, direct: urls.has(resource), documents });
    }
  }
  return resources;
}

export function linkReport(links, graph, { route, url, all, gaps, limit } = {}) {
  const resources = resourcesByClaim(graph);
  const groups = new Map();
  let total = 0, matched = 0;
  for (const { document, ordinal, url: target, label, reviewFile } of links) {
    const path = routeOf(document), resource = key(target);
    if ((!route && !all && scopeOf(document) !== "current") ||
        (route && path !== route) || (url && resource !== key(url))) continue;
    total++;
    const refs = resources.get(resource) ?? [];
    const here = refs.filter(row => row.documents.has(reviewFile ?? document + ".txt")).map(row => row.id);
    if (gaps && here.length) continue;
    matched++;
    if (!groups.has(resource)) {
      groups.set(resource, {
        resource,
        direct: refs.filter(row => row.direct).map(row => row.id),
        inherited: refs.filter(row => !row.direct).map(row => row.id),
        links: [],
      });
    }
    const match = here.length ? "here" : refs.length ? "elsewhere" : "unregistered";
    groups.get(resource).links.push({ document, route: path, ordinal, url: target, label, match, here });
  }
  const rows = [...groups.values()].sort((a, b) => b.links.length - a.links.length || order(a.resource, b.resource));
  return { total, matched, resources: rows.length, groups: rows.slice(0, limit) };
}

const plain = value => value.replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, " ");

export function formatLinks(report) {
  const lines = [report.matched + " of " + report.total + " links, " + report.groups.length +
    " of " + report.resources + " resources"];
  for (const { resource, direct, inherited, links } of report.groups) {
    lines.push("", resource);
    if (direct.length) lines.push("  cited by " + direct.join(", "));
    if (inherited.length) lines.push("  also affects " + inherited.join(", "));
    for (const { document, ordinal, label, here, match, url } of links) {
      const extra = url.slice(resource.length);
      lines.push("  " + document + " link " + ordinal + "  " + (here.join(", ") || match) +
        "  " + label + (extra ? "  " + extra : ""));
    }
  }
  return lines.map(plain).join("\n");
}

export async function inspectBuild(binary, options = {}) {
  const root = resolve(import.meta.dirname, "..");
  const { readReferenceConfig, verifyPinnedBinary } = await import("./content-binary.mjs");
  await verifyPinnedBinary(binary);
  const config = readReferenceConfig(binary, join(root, "cumulus.json"));
  const { stagePublicText } = await import("./content-review.mjs");
  const read = file => JSON.parse(readFileSync(join(root, file), "utf8"));
  const temp = mkdtempSync(join(tmpdir(), "cumulus-links-"));
  try {
    const links = [];
    stagePublicText(join(root, "apps/web/dist/client"), temp, config, read("config/public-claims.json"),
      (document, source, reviewFile) => {
        if (!/\.(?:md|html)$/.test(document)) return;
        if ((!options.route && !options.all && scopeOf(document) !== "current") || (options.route && options.route !== routeOf(document))) return;
        for (const item of outboundLinks(document, source)) links.push({ ...item, reviewFile });
      });
    const result = spawnSync(binary, ["references", "--graph", "--json"], {
      cwd: temp, encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
    });
    if (result.error) throw result.error;
    if (result.status !== 0 && !(result.status === 1 && result.stdout.trim() === "[]")) {
      throw new Error(result.stderr.trim() || "Cumulus failed to read the graph.");
    }
    return linkReport(links, JSON.parse(result.stdout), options);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
    console.log(usage);
  } else {
    try {
      const options = parseLinkOptions(args);
      const binary = process.env.CUMULUS_BIN ? resolve(process.env.CUMULUS_BIN) : "cumulus";
      const report = await inspectBuild(binary, options);
      console.log(options.json ? JSON.stringify(report) : formatLinks(report));
      if (!report.matched) process.exitCode = 1;
    } catch (error) {
      console.error(plain(error.message));
      process.exitCode = 2;
    }
  }
}
