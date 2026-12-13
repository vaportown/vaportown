// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AGENT_RATE_MODELS, TRAIL_BENCHMARKS } from "../apps/web/src/data/tools/rates.ts";
import { parse } from "parse5";
import { CUMULUS_RELEASE, CUMULUS_RUST, CUMULUS_VERSION, INSTALL, REPOS, TRAIL_FEE_EXAMPLE } from "../apps/web/src/data/product.ts";

// The CLI ships its own Trail reader. Mixing it with a standalone writer
// can leave the host unable to resume its index. Only mask the named evidence
// in the versioned Mission example, never the rest of the line or the whole guide.
export function verifyTrailPassage(document, line, text) {
  if (!/^(?:(?:docs|compare|models|tools)\/|download(?:\.md|\/index\.html)$)/.test(document)) return;
  if (document === "docs/missions.md" || document === "docs/missions/index.html") {
    text = text
      .replace("The download includes the CLI, daemon, and Trail 0.1.3.", "")
      .replace("[Trail 0.1.3 release](https://github.com/vaportown/vapor-trail/releases/tag/v0.1.3)", "");
  }
  if (document === "docs/missions/index.html") text = text.replace("Trail 0.1.3 release", "");
  const location = document + ":" + line;
  const pin = /\btrail\s+(?:(?:zero-prompt )?usage ledger\s+|standalone\s+|binary\s+)?\(?v?\d+\.\d+|\bvapor-trail\/releases\/download\/v?\d+/i;
  const installer = /\bgh release (?:download|verify-asset)\b.*\bvaportown\/vapor-trail\b|\btap\/vapor-trail\b|vapor-mac\/releases\/latest\/download\/install\.sh/i;
  assert.ok(!pin.test(text) && !installer.test(text), location + ": trail.install requires the companion shipped with Vapor");
  const obsolete = /\btrail (?:turns\b|status\b[^;|&]*--(?:days|provider)\b)/;
  const missingAccount = /\btrail fuel\b(?![^;|&]*--account\b)[^;|&]*--fee\b/;
  const missingPath = /\btrail sync\s+--(?:agy|claude|codex)(?:$|[;|&]|\s+--)/;
  assert.ok(![obsolete, missingAccount, missingPath].some((pattern) => pattern.test(text)),
    location + ": trail.commands needs the released CLI syntax");
}

// Compare the complete published table with the same Trail source tree that
// supplies the CLI checks. Never run shell text extracted from the website.
export function verifyTrailExamples(build, source) {
  const load = (name) => JSON.parse(readFileSync(join(source, "data", name + ".json"), "utf8"));
  const prices = load("rates");
  const study = load("benchmarks");
  const rates = (entry) => ({
    freshInputPerM: entry.input,
    cacheReadPerM: entry.cache_read,
    cacheWritePerM: entry.cache_write ?? null,
    outputPerM: entry.output,
  });
  assert.equal(prices.date, "2026-12-06");
  assert.equal(study.date, "2026-12-03");
  for (const { id, vendor, label, harness, tier, ...base } of AGENT_RATE_MODELS) {
    const row = prices.providers[vendor.toLowerCase()][id];
    assert.deepEqual(base, rates(row), id);
    assert.deepEqual(tier ? [tier] : [], (row.tiers ?? []).map((step) => {
      assert.equal(step.tier.type, "context");
      return { above: step.tier.size, ...rates(step) };
    }), id);
  }
  assert.deepEqual(TRAIL_BENCHMARKS, study.rows.map(({ plan, model, fee_usd, monthly_api_usd }) =>
    ({ plan, model, fee: fee_usd, api: monthly_api_usd })));
  for (const path of [
    "blog/claude-code-pricing-and-real-session-costs",
    "blog/measuring-ai-subscription-subsidies",
    "docs/coding-agent-pricing-and-quotas",
    "tools/agent-cost-calculator",
    "compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra",
  ]) {
    const md = readFileSync(join(build, path + ".md"), "utf8");
    const html = readFileSync(join(build, path, "index.html"), "utf8");
    assert.ok(md.includes(TRAIL_FEE_EXAMPLE), path + " needs the complete monthly example in Markdown");
    assert.ok(samples(html).some((block) => block.includes(TRAIL_FEE_EXAMPLE)), path + " needs the same commands in HTML");
  }
}

// Check only the product descriptions. Measurements in the original articles
// and mixed feeds retain the conditions of the run that produced them.
export function verifyHandoffPassage(document, line, text) {
  if (!/^(?:index|(?:harness|docs\/(?:getting-started|in-place-rotation)|models\/claude-pro-vs-max-5x-20x)(?:\/index)?)\.(?:md|html)$/.test(document)) return;
  const fixedCount = /\blast 20 (?:conversation )?(?:turns|messages)\b|\b20-turn handoff file\b/i;
  const fullCopy = /\b(?:copy of the full transcript|full (?:conversation )?transcript saved on disk|handoff file is standard Markdown|handoff summary of the active Git worktree)\b/i;
  const reversed = /\b(?:stalled process exited and launches|once the stalled child process exits)\b/i;
  assert.ok(![fixedCount, fullCopy, reversed].some((pattern) => pattern.test(text)),
    document + ":" + line + ": cli.handoff needs a conditional message count, provider-specific staging, and a readiness check");
}

function samples(html) {
  const results = [];
  function content(node) {
    if (["script", "style", "svg", "template"].includes(node.tagName)) return "";
    const value = node.value ?? node.childNodes?.map(content).join("") ?? "";
    if (["pre", "samp"].includes(node.tagName)) results.push(value);
    return value;
  }
  content(parse(html));
  return results;
}

// Test the code a reader copies. Treat every block as data and invoke only
// known arguments, even if a pull request changes the published commands.
export function verifyExamples(build, run, source) {
  const read = (path) => readFileSync(join(build, path), "utf8");
  const manifest = readFileSync(join(source, "Cargo.toml"), "utf8");
  assert.equal(manifest.match(/^version\s*=\s*"([^"]+)"$/m)?.[1], CUMULUS_VERSION);
  assert.equal(manifest.match(/^rust-version\s*=\s*"([^"]+)"$/m)?.[1], CUMULUS_RUST);
  const html = read("cumulus/index.html");
  const markdown = read("cumulus.md");
  const blocks = samples(html);
  const install = INSTALL.cumulus + "\ncumulus demo";
  const clone = "git clone --branch v" + CUMULUS_VERSION + " " + REPOS.cumulus + ".git";
  assert.ok(html.includes(CUMULUS_RELEASE) && markdown.includes(CUMULUS_RELEASE));
  assert.ok(samples(read("developers/index.html")).includes(install) && read("developers.md").includes(install));
  const article = read("blog/documentation-drift.md");
  const registry = blocks.find((block) => block.startsWith("{") && block.includes('"claims"'));
  const platforms = blocks.find((block) => block.startsWith("{") && block.includes('"os"'));
  const readme = blocks.find((block) => block.startsWith("<!-- claim[cli.platforms] -->"));
  const guide = blocks.find((block) => block.startsWith("# Install"));
  const output = run(build, "demo").trimEnd();
  for (const code of [install, output, registry, readme, guide, platforms, "cumulus affected --since origin/main",
    "cumulus check --since origin/main --summary", clone + "\ncd cumulus\n./cumulus demo"]) {
    assert.ok(code && blocks.includes(code) && markdown.includes(code), "Missing Cumulus example in HTML or Markdown: " + code);
  }

  for (const code of [install, output, registry, readme, guide, platforms, "cumulus affected --since HEAD",
    "cumulus candidates\ncumulus check", 'base=$(git merge-base origin/main HEAD) && cumulus affected --since "$base"']) {
    assert.ok(article.includes("\n" + code + "\n"), "Missing Cumulus example in the article: " + code);
  }

  const dir = mkdtempSync(join(tmpdir(), "cumulus-site-"));
  try {
    const git = (...args) => execFileSync("git", args, { cwd: dir });
    const initial = JSON.parse(platforms);
    const change = (delta) => writeFileSync(join(dir, "platforms.json"), JSON.stringify({ ...initial, ...delta }));
    const affected = () => run(dir, "affected", "--since", "origin/main").trimEnd();
    const check = () => run(dir, "check", "--since", "origin/main", "--summary");
    git("init", "-q");
    writeFileSync(join(dir, "cumulus.json"), registry);
    writeFileSync(join(dir, "README.md"), readme);
    writeFileSync(join(dir, "install.md"), guide);
    writeFileSync(join(dir, "platforms.json"), platforms);
    git("add", ".");
    git("-c", "user.name=Example", "-c", "user.email=example@example.org", "-c", "commit.gpgsign=false", "commit", "-qm", "Sample release");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    assert.deepEqual(initial, { os: ["macOS", "Linux"], color: "clay" });
    change({ color: "sand" });
    assert.equal(affected(), "", "Editing the color must leave the /os claim alone.");
    assert.equal(check(), "");
    assert.equal(run(dir, "affected", "--since", "HEAD"), "");
    change({ os: ["macOS"] });
    assert.equal(affected(), output, "Removing Linux must flag both displayed passages.");
    assert.equal(run(dir, "affected", "--since", "HEAD").trimEnd(), output);
    assert.throws(check, (error) => error.status === 1 && /cli\.platforms .*occurrences=2/.test(error.stdout));
    writeFileSync(join(dir, "install.md"), guide + "\n\nBuild from source on Ubuntu.\n");
    assert.match(run(dir, "candidates"), /Ubuntu/);
    run(dir, "check");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
