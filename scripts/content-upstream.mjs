// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Manual release discovery. CI verifies the reviewed pins without calling this endpoint.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { citedLines, compareCitations } from "./content-citations.mjs";
import { routeOf, scopeOf } from "./content-leads.mjs";
import { previewRows, stagePublished } from "./content-review.mjs";
import { extractGuide } from "./content-guides.mjs";
import { checkout, guideProducts, pins, releaseTag, sourceRepos } from "./content-pins.mjs";

const root = resolve(import.meta.dirname, "..");
const read = (path) => JSON.parse(readFileSync(join(root, path), "utf8"));
const required = read("config/public-claims.json");

async function request(url, accept) {
  const response = await fetch(url, {
    headers: { accept, "user-agent": "vaportown-content-review" },
    redirect: "error", signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, 200, "GitHub returned HTTP " + response.status);
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    assert.ok(size <= 1024 * 1024, "Release response exceeds 1 MiB");
    parts.push(part);
  }
  return Buffer.concat(parts).toString("utf8");
}

export async function latest(alias, get = request) {
  assert.ok(Object.hasOwn(pins, alias) && pins[alias].tag, "Choose a release repository");
  const repo = "vaportown/" + sourceRepos[alias];
  const api = "https://api.github.com/repos/" + repo;
  const release = JSON.parse(await get(api + "/releases/latest", "application/vnd.github+json"));
  const tag = release.tag_name;
  assert.match(tag, releaseTag, "Expected a stable release tag");
  assert.ok(release.draft === false && release.prerelease === false && release.immutable === true &&
    release.html_url === "https://github.com/" + repo + "/releases/tag/" + tag, "Expected an immutable release in " + repo);
  // target_commitish can be "main". Resolve the fully qualified tag to its commit.
  const commit = (await get(api + "/commits/refs/tags/" + tag, "application/vnd.github.sha")).trim();
  assert.match(commit, /^[0-9a-f]{40}$/, "Expected a release commit");
  return { tag, commit };
}

// README wording and the archived reset installer can change separately from releases.
export async function latestSource(alias, get = request) {
  assert.ok(Object.hasOwn(pins, alias) && pins[alias].branch === "main", "Choose a source branch");
  const api = "https://api.github.com/repos/vaportown/" + sourceRepos[alias];
  const commit = (await get(api + "/commits/refs/heads/main", "application/vnd.github.sha")).trim();
  assert.match(commit, /^[0-9a-f]{40}$/, "Expected a source commit");
  return { commit };
}

const product = { vapor: "Vapor(?: CLI)?", "vapor-opencode": "Vapor(?: CLI)?", mac: "Vapor for Mac", browser: "Vapor Browser",
  music: "Vapor Music", trail: "Vapor Trail", "trail-standalone": "Vapor Trail",
  vlint: "vlint", cumulus: "Cumulus" };
const location = ({ document, extractedLine }) => ({ document, extractedLine });

// A source citation can drift even without a watch. Match the version on
// the named product or repository, including a second link on the same line.
const number = String.raw`v?(\d{1,9}\.\d{1,9}\.\d{1,9})\b(?![-+]|\.\d)`;
const byName = Object.values(product).join("|");
const versionedProduct = new RegExp(String.raw`\b(?:${byName})\s+${number}`, "i");

function versionReferences(alias, tag, rows) {
  if (!tag) return [];
  const repo = "vaportown/" + sourceRepos[alias];
  const file = String.raw`https://(?:github\.com/${repo}/(?:blob|tree|raw)/|raw\.githubusercontent\.com/${repo}/)(?:refs/tags/)?`;
  const patterns = [
    ["download", String.raw`https://github\.com/${repo}/releases/download/${number}`],
    ["download", String.raw`\bgh release download\s+${number}(?=[^\r\n]*\s(?:--repo|-R)[= ]${repo}(?:\s|$))`],
    ["citation", file + number],
    ["mention", String.raw`https://github\.com/${repo}/releases/tag/${number}`],
    ["mention", String.raw`\b${product[alias]}\s+${number}`],
  ].map(([kind, source]) => ({ kind, re: new RegExp(source, "gi") }));
  const bare = new RegExp(String.raw`\b${number}`, "gi");
  const leads = [];
  for (const row of rows) {
    if (!row.signals.includes("version")) continue;
    const hits = [];
    for (const { kind, re } of patterns) {
      for (const match of row.text.matchAll(re)) hits.push({ kind, pinned: "v" + match[1] === tag });
    }
    // Keep the fallback for a watched passage such as "Requires v1.2.3".
    // Do not attribute a different project's named version to this product.
    if (!hits.length && row.watches.length && !versionedProduct.test(row.text) &&
        !/github(?:usercontent)?\.com\/|--repo[= ]/.test(row.text) &&
        [...row.text.matchAll(bare)].some((match) => "v" + match[1] === tag)) {
      hits.push({ kind: "mention", pinned: true });
    }
    if (hits.length) {
      const hit = hits.find((h) => h.pinned) ?? hits[0];
      leads.push({ ...location(row), ...hit, scope: scopeOf(row.document) });
    }
  }
  const rank = (lead) => (lead.scope === "current" ? 0 : lead.scope === "feed" ? 10 : 5)
    + (lead.kind === "download" ? 0 : lead.document.endsWith(".md") ? 1 : 2);
  return leads.sort((a, b) => rank(a) - rank(b));
}

export function passagesFor(alias, tag, rows, affected) {
  return {
    claims: affected.map(({ id, status, reasons }) => ({
      id, status, reasons,
      passages: rows.filter((row) => row.watches.includes(id)).map(location),
    })),
    versionLeads: versionReferences(alias, tag, rows),
  };
}

// Cumulus follows sources to dependent claims. For a comparison we also
// need their other parents, without following those parents to siblings.
export function relatedClaims(config, plan) {
  const ids = new Set(plan.map(({ id }) => id));
  for (const id of ids) for (const parent of config.claims[id].dependsOn ?? []) ids.add(parent);
  return Object.fromEntries(Object.entries(config.claims).filter(([id]) => ids.has(id)));
}

export async function compare(alias, pin, candidate, {
  build = join(root, "apps/web/dist/client"), open = checkout,
  registryFile = join(root, "cumulus.json"), routes = required,
} = {}) {
  const binary = process.env.CUMULUS_BIN ? resolve(process.env.CUMULUS_BIN) : "cumulus";
  const dir = mkdtempSync(join(tmpdir(), "vapor-upstream-"));
  try {
    const guide = guideProducts.find(name => alias === name + "-guide");
    function requireBuild() {
      assert.ok(existsSync(join(build, "sitemap.xml")), "Run npm run build to compare published passages. " +
        "Before building, run npm run content:review -- references --in " + alias + " --registry-only");
    }
    if (!guide) requireBuild();
    const out = join(dir, "published");
    const run = (cwd, ...args) => execFileSync(binary, args, {
      cwd, encoding: "utf8", timeout: 45_000, maxBuffer: 64 * 1024 * 1024, stdio: "pipe",
    });
    assert.equal(run(dir, "--version").trim(), pins.cumulus.tag.slice(1), "Install the reviewed Cumulus version");
    // Preserve duplicate keys until the native reader has validated the exact
    // input. No checkout or generated document belongs in the plan.
    const raw = readFileSync(registryFile);
    writeFileSync(join(dir, "cumulus.json"), raw);
    let plan;
    try {
      plan = JSON.parse(run(dir, "references", "--in", alias, "--registry-only", "--json"));
    } catch (error) {
      if (error.status === 1) throw new Error("No registered sources for " + alias);
      throw error;
    }
    const claims = relatedClaims(JSON.parse(raw.toString("utf8")), plan);
    const { path, select } = await open(dir, alias, pin, claims);
    // A new commit often leaves the shared sections untouched. Compare
    // them before requiring a build or opening the other repositories.
    if (guide) {
      const readGuide = () => extractGuide(guide, readFileSync(join(path, "README.md"), "utf8"));
      const before = readGuide();
      await select(candidate);
      if (isDeepStrictEqual(before, readGuide())) return { sameGuide: true };
      requireBuild();
      await select(pin);
    }
    const bindings = ["--repo", alias + "=" + path, "--repo", "site=" + root];
    const others = new Set(Object.values(claims).flatMap((c) => (c.sources ?? []).map((s) => s.repository)));
    for (const repo of others) {
      if (repo && repo !== alias) bindings.push("--repo", repo + "=" + (await open(dir, repo, pins[repo], claims)).path);
    }
    const expected = Object.fromEntries(Object.keys(claims).filter((id) => claims[id].mentions?.length)
      .map((id) => [id, routes[id]]));
    const stage = stagePublished(build, out, { claims }, expected, { subset: true });
    const { rows, pending } = previewRows(stage, JSON.parse(run(out, "scan", "--json", ...bindings)), expected);

    const citations = alias === "vapor" ? citedLines(alias, pin.tag, path, claims, rows) : new Map();
    // Pin first so every old blob is available locally when Cumulus reads Git history.
    await select(candidate);
    const { claims: affected, sources } = JSON.parse(run(out, "affected", "--in", alias, "--since", pin.commit,
      "--changes-only", "--by-source", "--json", ...bindings));
    const impact = passagesFor(alias, pin.tag, rows, affected);
    if (sources.length) impact.sources = sources;
    const links = compareCitations(citations, path, candidate.tag);
    return { ...impact, ...(links.length ? { citations: links } : {}), ...(pending.length ? { pending } : {}) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// A product query includes the companion release or README tracked separately.
export function reviewAliases(alias) {
  if (alias === undefined) return Object.keys(pins);
  const sources = [alias];
  if (alias === "trail") sources.push("trail-standalone");
  if (alias === "vapor") sources.push("vapor-opencode");
  const guide = alias + "-guide";
  if (Object.hasOwn(pins, guide)) sources.push(guide);
  return sources;
}

export async function inspect(alias, lookup, impact = compare) {
  assert.ok(Object.hasOwn(pins, alias), "Unknown source alias");
  const pin = pins[alias];
  if (alias === "trail") return { alias, pin, status: "bundled" };
  if (!pin.tag && !pin.branch) return { alias, pin, status: "locked" };
  let release;
  try {
    release = await (lookup ?? (pin.branch ? latestSource : latest))(alias);
    if (pin.branch) {
      assert.match(release.commit, /^[0-9a-f]{40}$/, "Expected a source commit");
      if (release.commit === pin.commit) return { alias, pin, release, status: "unchanged" };
    } else if (release.tag === pin.tag) {
      assert.equal(release.commit, pin.commit, "Reviewed tag points to a different commit");
      return { alias, pin, release, status: "unchanged" };
    }
    const result = await impact(alias, pin, release);
    return { alias, pin, release, status: result.sameGuide ? "unchanged" : "changed", ...result };
  } catch (error) {
    const detail = error?.stderr?.toString().trim() || error?.message || "Release check failed";
    const message = detail.split("\n")[0].replace(/[\p{C}]/gu, "").slice(0, 240);
    return { alias, pin, release, status: "unavailable", error: message };
  }
}

export function print(row, write = console.log) {
  const { alias, status, pin, release, error } = row;
  const version = (r) => (r.tag ? r.tag + " " : "") + r.commit;
  write(alias, status, version(pin) + (release && (status !== "unchanged" || row.sameGuide) ? " -> " + version(release) : ""));
  if (status === "bundled") write("  Use --in vapor to check for a change to the bundled version.");
  if (error) write("  " + error);
  if (status !== "changed") return;
  const location = p => p.document + ":" + p.extractedLine;
  const show = (label, items) => {
    const current = items.filter(p => scopeOf(p.document) === "current");
    const first = current.find(p => p.document.endsWith(".md")) ?? current[0] ?? items[0];
    write("  " + label, "(" + items.length + ")", ...(first ? [location(first)] : []));
  };
  // Only Cumulus decides which selections are shared. For a single owner
  // list repeated diagnostics together, keeping each registry index.
  const details = new Map(row.claims.map(({ id }) => [id, []]));
  const issue = ({ kind, problem = "changed" }) =>
    problem.startsWith(kind + " ") ? problem.slice(kind.length + 1) : problem;
  for (const source of row.sources ?? []) {
    const uses = Object.entries(source.uses);
    if (uses.length === 1) details.get(uses[0][0]).push(source);
    else write("  Shared", source.path, source.kind, issue(source),
      ...uses.map(([id, indices]) => id + "[" + indices.join(",") + "]"));
  }
  for (const { id, status, reasons, passages } of row.claims) {
    const files = Map.groupBy(details.get(id), s => s.path);
    const dependencies = reasons.filter(r => r.startsWith("review ") || r.startsWith("dependency "));
    show([status, id, ...dependencies].join("  "), passages);
    for (const [path, sources] of files) {
      const groups = Map.groupBy(sources, s => JSON.stringify([s.kind, s.problem, s.changed]));
      const labels = [...groups.values()].map(group => {
        const indices = group.flatMap(s => s.uses[id]);
        return group[0].kind + "[" + indices.join(",") + "] " + issue(group[0]);
      });
      write("    " + path, labels.join("  "));
    }
  }
  if (!row.claims.length) write("  No selected values changed.");
  const links = row.citations ?? [];
  for (const link of links) {
    if (link.status !== "moved") show(link.id + " " + link.status + " " + link.url, link.passages);
  }
  if (row.pending?.length) write("  Reviews due at the pinned release", row.pending.join(", "));
  const moved = links.filter(link => link.status === "moved");
  if (moved.length) write("  Exact matches at new lines. Check context before changing links.");
  for (const link of moved) show(link.id + " moved " + link.suggestedUrl, link.passages);
  const refs = row.versionLeads;
  const current = refs.filter((r) => r.scope === "current");
  const examples = (label, items) => {
    if (!items.length) return;
    // Keep Markdown first when the same route has a link in both formats.
    const routes = new Map();
    for (const item of items) {
      const key = routeOf(item.document);
      if (!routes.has(key)) routes.set(key, item);
    }
    write("  " + label + " (routes)", routes.size, ...[...routes.values()].slice(0, 3).map(location));
  };
  examples("Download commands and links", current.filter((r) => r.kind === "download"));
  examples("Pinned source citations", current.filter((r) => r.kind === "citation" && r.pinned));
  examples("Other mentions of the pin", current.filter((r) => r.kind === "mention" && r.pinned));
  examples("Other versions", current.filter((r) => !r.pinned && r.kind !== "download"));
  write("  Version references", refs.length, "including", refs.length - current.length,
    "in history, reference pages, aliases, or feeds. Use --json for all reasons and locations.");
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { in: { type: "string", multiple: true }, json: { type: "boolean" } } });
    if (values.in) assert.equal(values.in.length, 1);
    const aliases = reviewAliases(values.in?.[0]);
    const rows = [];
    for (const alias of aliases) rows.push(await inspect(alias));
    if (values.json) console.log(JSON.stringify(rows, null, 2));
    else rows.forEach(row => print(row));
    process.exitCode = rows.some((r) => r.status === "unavailable") ? 2 : Number(rows.some((r) => r.status === "changed"));
  } catch {
    console.error("Use npm run content:upstream -- [--in " + Object.keys(pins).join("|") + "] [--json]");
    process.exitCode = 2;
  }
}
