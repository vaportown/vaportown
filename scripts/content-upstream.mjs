// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Manual release discovery. CI verifies the reviewed pins without calling this endpoint.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { inventory, sourceRepos } from "./content-review.mjs";
import { checkout, pins, registry, releaseTag } from "./verify-content.mjs";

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

const product = { vapor: "Vapor(?: CLI)?", mac: "Vapor for Mac", browser: "Vapor Browser",
  trail: "Vapor Trail", vlint: "vlint", cumulus: "Cumulus" };
const location = ({ document, extractedLine }) => ({ document, extractedLine });

// Put copyable install instructions ahead of dated examples and feed copies.
function priority(row) {
  if (/^(blog\/|buildlog|llms)/.test(row.document)) return 3;
  if (row.text.includes("gh release download") || row.text.includes("/releases/download/")) return 0;
  return row.document.endsWith(".md") ? 1 : 2;
}

export function passagesFor(alias, tag, rows, affected) {
  // A version in an install command may change even if every selector stayed true.
  const version = new RegExp("\\bv?" + tag.slice(1).replaceAll(".", "\\.") + "\\b");
  const named = new RegExp("\\b" + product[alias] + " v?\\d+\\.\\d+\\.\\d+\\b|" +
    "vaportown/" + sourceRepos[alias] + "(?:/releases/|\\s|$)", "i");
  const leads = rows.filter((row) => row.signals.includes("version") &&
    ((row.watches.length && version.test(row.text)) || named.test(row.text)));
  leads.sort((a, b) => priority(a) - priority(b));
  return {
    claims: affected.map(({ id, status, reasons }) => ({
      id, status, reasons,
      passages: rows.filter((row) => row.watches.includes(id)).map(location),
    })),
    versionLeads: leads.map(location),
  };
}

// Follow dependencies in both directions. A child needs every parent for
// evaluation, but only changes in the selected repository can trigger a diff.
export function relatedClaims(config, alias) {
  const entries = Object.entries(config.claims);
  const ids = new Set(entries.filter(([, claim]) =>
    claim.sources?.some((s) => s.repository === alias)).map(([id]) => id));
  assert.ok(ids.size, "No registered sources for " + alias);
  for (const parent of ids) {
    for (const [id, claim] of entries) if (claim.dependsOn?.includes(parent)) ids.add(id);
  }
  for (const id of ids) for (const parent of config.claims[id].dependsOn ?? []) ids.add(parent);
  return Object.fromEntries(entries.filter(([id]) => ids.has(id)));
}

export async function compare(alias, pin, candidate, {
  build = join(root, "apps/web/dist/client"), open = checkout, config = registry, routes = required,
} = {}) {
  assert.ok(existsSync(join(build, "sitemap.xml")), "Run npm run build to compare published passages");
  const binary = process.env.CUMULUS_BIN ? resolve(process.env.CUMULUS_BIN) : "cumulus";
  const dir = mkdtempSync(join(tmpdir(), "vapor-upstream-"));
  try {
    const out = join(dir, "published");
    const run = (cwd, ...args) => execFileSync(binary, args, {
      cwd, encoding: "utf8", timeout: 45_000, maxBuffer: 64 * 1024 * 1024, stdio: "pipe",
    });
    assert.equal(run(dir, "--version").trim(), pins.cumulus.tag.slice(1), "Install the reviewed Cumulus version");
    const claims = relatedClaims(config, alias);
    const { path, select } = await open(dir, alias, pin, claims);
    const bindings = ["--repo", alias + "=" + path, "--repo", "site=" + root];
    const others = new Set(Object.values(claims).flatMap((c) => (c.sources ?? []).map((s) => s.repository)));
    for (const repo of others) {
      if (repo && repo !== alias) bindings.push("--repo", repo + "=" + (await open(dir, repo, pins[repo], claims)).path);
    }
    const expected = Object.fromEntries(Object.keys(claims).filter((id) => claims[id].mentions?.length)
      .map((id) => [id, routes[id]]));
    inventory(build, out, { claims }, (cwd) => JSON.parse(run(cwd, "scan", "--json", ...bindings)), expected);

    // Pin first so every old blob is available locally when Cumulus reads Git history.
    await select(candidate);
    const affected = JSON.parse(run(out, "affected", "--in", alias, "--since", pin.commit, "--summary", "--json", ...bindings));
    const rows = readFileSync(join(out, "passages.jsonl"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
    return passagesFor(alias, pin.tag, rows, affected);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export async function inspect(alias, lookup = latest, impact = compare) {
  assert.ok(Object.hasOwn(pins, alias), "Unknown source alias");
  const pin = pins[alias];
  if (!pin.tag) return { alias, pin, status: "locked" };
  let release;
  try {
    release = await lookup(alias);
    if (release.tag === pin.tag) {
      assert.equal(release.commit, pin.commit, "Reviewed tag points to a different commit");
      return { alias, pin, release, status: "unchanged" };
    }
    const result = await impact(alias, pin, release);
    return { alias, pin, release, status: "changed", ...result };
  } catch (error) {
    const detail = error?.stderr?.toString().trim() || error?.message || "Release check failed";
    const message = detail.split("\n")[0].replace(/[\p{C}]/gu, "").slice(0, 240);
    return { alias, pin, release, status: "unavailable", error: message };
  }
}

function print(row) {
  const { alias, status, pin, release, error } = row;
  const version = (r) => (r.tag ? r.tag + " " : "") + r.commit;
  console.log(alias, status, version(pin) + (release && status !== "unchanged" ? " -> " + version(release) : ""));
  if (error) console.log("  " + error);
  if (status !== "changed") return;
  const show = (label, items) => {
    const examples = items.slice(0, 3).map((p) => p.document + ":" + p.extractedLine);
    console.log("  " + label, items.length, ...examples);
  };
  for (const claim of row.claims) show(claim.id + " " + claim.reasons.join(", "), claim.passages);
  if (!row.claims.length) console.log("  No selected values changed.");
  show("Version references to review", row.versionLeads);
}

if (import.meta.main) {
  try {
    const { values } = parseArgs({ options: { in: { type: "string", multiple: true }, json: { type: "boolean" } } });
    const aliases = values.in ?? Object.keys(pins);
    if (values.in) assert.equal(aliases.length, 1);
    const rows = [];
    for (const alias of aliases) rows.push(await inspect(alias));
    if (values.json) console.log(JSON.stringify(rows, null, 2));
    else rows.forEach(print);
    process.exitCode = rows.some((r) => r.status === "unavailable") ? 2 : Number(rows.some((r) => r.status === "changed"));
  } catch {
    console.error("Use npm run content:upstream -- [--in " + Object.keys(pins).join("|") + "] [--json]");
    process.exitCode = 2;
  }
}
