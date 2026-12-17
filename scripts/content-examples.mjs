// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { devNull, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { usageStudy } from "../apps/web/src/data/blog/subscription-study.ts";
import { buildWorkstationBootstrap } from "../apps/web/src/data/tools/catalog.ts";
import { AGENT_RATE_MODELS, TRAIL_BENCHMARKS } from "../apps/web/src/data/tools/rates.ts";
import { readConfig } from "@vaportown/vlint";
import { parse } from "parse5";
import { strFromU8, unzipSync } from "fflate";
import { marked } from "marked";
import { cumulus, SETUP, spec as specGuide, vlint } from "../apps/web/src/data/guide-setup.ts";
import { RECEIPT_FINDING } from "../apps/web/src/data/vlint-docs.ts";
import { CLI_VERSION, CUMULUS_RELEASE, CUMULUS_RUST, CUMULUS_VERSION, INSTALL, LOCAL_BIN_PATH, PINNED_CLI_INSTALL, REPOS, TRAIL_FEE_EXAMPLE, TRAIL_FORECAST_EXAMPLE, TRAIL_PAYER_LOOKUP, TRAIL_PAYER_STEP } from "../apps/web/src/data/product.ts";

// Check the entire example before indexing commands separately. A sequence of
// line matches alone cannot catch an install step moving below its first use.
export function workstationScript(document, source) {
  const route = "tools/coding-agent-workstation-bootstrap";
  if (![route + "/index.html", route + ".md", "llms-full.txt"].includes(document)) return;
  const { installScript } = buildWorkstationBootstrap({
    platform: "macos-arm64",
    harnesses: ["claude", "codex", "agy"],
    seatsPerHarness: 2,
    includeVaporBrowser: true,
    includeVaporTrail: true,
  });
  if (document.endsWith(".html")) return installScript;
  // The combined reference includes other shell examples. Count candidates
  // before checking their contents so a correct copy cannot hide a stale one.
  const scripts = marked.lexer(source).filter((token) => token.type === "code" &&
    (document !== "llms-full.txt" || token.text.includes("# Fresh host:")));
  assert.ok(scripts.length === 1 && scripts[0].lang === "sh" && scripts[0].text === installScript,
    document + ": tools.workstation needs one generated install script in order");
}

// The passage walker flattens inline content. A hidden argument or link
// can match the expected text even when a reader cannot use it.
export function verifyExampleText(element, expected, claim) {
  const hidden = (node) => node.attrs?.some(({ name, value }) =>
    name === "hidden" || (name === "aria-hidden" && value.trim().toLowerCase() === "true") ||
    (name === "style" && /(?:^|;)\s*(?:display|visibility|opacity|content-visibility)\s*:/i.test(value)));
  for (let node = element; node; node = node.parentNode) {
    assert.ok(!hidden(node), claim + " example is hidden");
  }
  function text(node) {
    if (node.nodeName === "#text") return node.value;
    // The shell highlighter emits class names on spans. Extra attributes
    // such as hidden and style can change the text a reader sees.
    assert.ok((node.tagName === "code" || node.tagName === "span") &&
      node.attrs.every(attr => attr.name === "class"), claim + " expects visible inline text");
    return node.childNodes.map(text).join("");
  }
  assert.equal(element.childNodes.map(text).join(""), expected, claim + " example text differs");
}

// Published passages ignore scripts. Check the product offer in its own
// vocabulary so an invisible price change cannot pass the prose checks.
export function verifyMonthlyOffer(html, monthly) {
  const products = [];
  function visit(node) {
    if (node.tagName === "script" && node.attrs.some((a) => a.name === "type" && a.value === "application/ld+json")) {
      const data = JSON.parse(node.childNodes.map((n) => n.value).join(""));
      for (const row of data["@graph"] ?? [data]) {
        if (row["@id"] === "https://vapor.town/#software") products.push(row);
      }
      return;
    }
    for (const child of node.childNodes ?? []) visit(child);
  }
  visit(parse(html));
  assert.equal(products.length, 1, "Expected one Vapor application in the homepage JSON-LD");
  const [product] = products;
  assert.equal(product["@type"], "SoftwareApplication");
  assert.equal(monthly.interval, "month");
  const plans = product.offers.filter((row) => row.url === "https://vapor.town/pricing");
  assert.equal(plans.length, 1, "Expected one monthly Vapor Pro offer");
  const [plan] = plans;
  assert.equal(plan["@type"], "Offer");
  assert.equal(plan.name, "Vapor Pro (monthly)");
  assert.equal(plan.priceCurrency, monthly.currency.toUpperCase());
  assert.match(plan.price, /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/);
  const [units, fraction = ""] = plan.price.split(".");
  assert.equal(Number(units + fraction.padEnd(2, "0")), monthly.amountCents, "Vapor Pro price in homepage JSON-LD");
}

// The Mac installer and app can pin different releases from the standalone tools.
// Read each declaration as data
// and count assignments separately so a second, computed override also fails.
export function verifyMacBundlePin(root, macSource) {
  const release = /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/;
  function literal(path, name, assignments, declaration) {
    const source = readFileSync(path, "utf8");
    const value = declaration.exec(source)?.[1];
    assert.ok(source.match(assignments)?.length === 1 && value && release.test(value),
      "Expected one literal release for " + name + " in " + path);
    return value;
  }
  const product = join(root, "apps/web/src/data/product.ts");
  const site = literal(product, "MAC_CLI_VERSION",
    /\b(?:const|let|var)\s+MAC_CLI_VERSION\b|\bMAC_CLI_VERSION\s*[:=]/g,
    /(?:^|\n)export const MAC_CLI_VERSION = "([\d.]+)";(?=\r?\n|$)/);
  const installer = literal(join(macSource, "scripts/install.sh"), "VAPOR_PINNED_RELEASE",
    /\bVAPOR_PINNED_RELEASE\s*[:+]?=/g, /(?:^|\n)VAPOR_PINNED_RELEASE="v([\d.]+)"(?=\r?\n|$)/);
  assert.equal(site, installer, "MAC_CLI_VERSION " + site + " differs from the Mac installer's VAPOR_PINNED_RELEASE v" + installer);

  const browser = literal(product, "MAC_BROWSER_VERSION",
    /\b(?:const|let|var)\s+MAC_BROWSER_VERSION\b|\bMAC_BROWSER_VERSION\s*[:=]/g,
    /(?:^|\n)export const MAC_BROWSER_VERSION = "([\d.]+)";(?=\r?\n|$)/);
  const manifest = JSON.parse(readFileSync(join(macSource, "Resources/Builtins/browser-release.json"), "utf8"));
  assert.equal(browser, manifest?.version, "MAC_BROWSER_VERSION differs from the helper in browser-release.json");
}

// Check the documented tab-first form without running any command from a page.
// HTML flattens adjacent code lines. Stop at the first word outside this example.
function verifyBrowserWait(text, location) {
  for (const suffix of text.split(/\bvapor-browser wait\b/).slice(1)) {
    const message = location + ": browser.wait needs a tab and --selector or --text";
    let args = suffix.trimStart();
    const tab = /^(?:tab_[\w-]+|<tabId>|\$[A-Za-z_]\w*)(?=\s)/.exec(args);
    assert.ok(tab, message);
    args = args.slice(tab[0].length).trimStart();
    const flags = new Set();
    while (args.startsWith("--")) {
      const option = /^--(text|selector|timeout)(?:=|\s+)(?:"([^"]*)"|'([^']*)'|([^\s"'`;&|]+))/.exec(args);
      assert.ok(option, message);
      const [, key, doubleQuoted, singleQuoted, word] = option;
      const value = doubleQuoted ?? singleQuoted ?? word;
      assert.ok(value && !word?.startsWith("--") && !flags.has(key), message);
      if (key === "timeout") assert.ok(Number.isFinite(Number(value)) && Number(value) > 0, message);
      flags.add(key);
      args = args.slice(option[0].length).trimStart();
    }
    assert.ok(flags.has("text") || flags.has("selector"), message);
  }
}

// The CLI ships its own Trail reader. Mixing it with a standalone writer
// can leave the host unable to resume its index. Check every setup guide.
export function verifyCommandPassage(document, line, text) {
  if (/^(?:(?:docs|templates)\/|blog\/(?:claude-code-skills-and-skill-md(?:\.md|\/index\.html)|(?:rss|atom|feed)\.xml)$|llms-full\.txt$)/.test(document)) {
    verifyBrowserWait(text, document + ":" + line);
  }
  if (!/^(?:(?:docs|compare|models|tools|templates)\/|download(?:\.md|\/index\.html)$)/.test(document)) return;
  const location = document + ":" + line;
  const pin = /\btrail\s+(?:(?:zero-prompt )?usage ledger\s+|standalone\s+|binary\s+)?\(?v?\d+\.\d+|\bvapor-trail\/releases\/download\/v?\d+/i;
  const installer = /\bgh release (?:download|verify-asset)\b.*\bvaportown\/vapor-trail\b|\btap\/vapor-trail\b|vapor-mac\/releases\/latest\/download\/install\.sh/i;
  assert.ok(!pin.test(text) && !installer.test(text), location + ": trail.install requires the companion shipped with Vapor");
  const obsolete = /\btrail (?:turns\b|status\b[^;|&]*--(?:days|provider)\b)/;
  // Keep flags on separate shell commands from satisfying one another.
  const badOptions = text.split(/[;|&`]/).some((part) => {
    const fuel = part.match(/\btrail fuel\b(.*)/)?.[1];
    if (fuel && (/\B--month[= ]YYYY-MM\b/.test(fuel) ||
        (/\B--fee\b/.test(fuel) && (!/\B--account\b/.test(fuel) || !/\B--month\b/.test(fuel))))) return true;
    return /\btrail forecast --/.test(part) && !/\btrail forecast\b.* --account\b/.test(part);
  });
  const missingPath = /\btrail sync\s+--(?:agy|claude|codex)(?:$|[;|&]|\s+--)/;
  assert.ok(!badOptions && ![obsolete, missingPath].some((pattern) => pattern.test(text)),
    location + ": trail.commands needs the released CLI syntax");
  assert.doesNotMatch(text, /\bvapor launch (?:claude|codex|agy)\b/,
    location + ": cli.worktrees needs a Git worktree and a provider command");
  assert.doesNotMatch(text, /\bvapor (?:pool|harness) add (?:claude|codex|agy)\b/,
    location + ": cli.harness needs --id, --provider, and --label");
}

// Sharing a renderer can put the same mistake in both formats. Compare the
// published columns to the six study inputs checked against Trail below.
export const studyPages = new Map([
  ["docs/coding-agent-pricing-and-quotas", ["Plan in study", "Model", "Monthly fee (USD)", "API equivalent for that month (USD)"]],
  ["tools/agent-cost-calculator", ["Plan", "Model", "Monthly fee in study", "Estimated monthly API value"]],
  ["blog/subscription-yield-measured-locally", ["Plan", "Model", "Monthly API estimate", "Times the fee"]],
]);

export function verifyStudyRows(page, rows) {
  const header = studyPages.get(page);
  if (!header) return;
  const expected = TRAIL_BENCHMARKS.map(({ plan, model, fee, api }) => {
    const name = page.startsWith("tools/") ? model : AGENT_RATE_MODELS.find(rate => rate.id === model)?.label;
    const estimate = "$" + api.toLocaleString("en-US");
    return page.startsWith("blog/")
      ? [plan, name, estimate, (api / fee).toFixed(1) + "×"]
      : [plan, name, "$" + fee, estimate];
  });
  const starts = rows.flatMap((row, i) => row.length === header.length && row.every((cell, j) => cell === header[j]) ? [i] : []);
  const message = page + ": expected one December 3 benchmark with the published units and values";
  assert.equal(starts.length, 1, message);
  const start = starts[0] + 1;
  // The study closes the tables on all three pages. Reject an extra plan
  // even if its label appears nowhere in the six inputs.
  assert.deepEqual(rows.slice(start), expected, message);
  const plans = new Set(expected.map(([plan]) => plan));
  assert.equal(rows.filter(([plan]) => plans.has(plan)).length, expected.length, message);
}

// Compare the complete published table with the same Trail source tree that
// supplies the CLI checks. Never run shell text extracted from the website.
export function verifyTrailExamples(build, source) {
  const load = (name) => JSON.parse(readFileSync(join(source, "data", name + ".json"), "utf8"));
  const prices = load("rates");
  const study = load("benchmarks");
  const download = readFileSync(join(build, "examples/subscription-usage.json"), "utf8");
  assert.deepEqual(JSON.parse(download), usageStudy, "The download must match the weekly readings and benchmark");
  const rates = (entry) => ({
    freshInputPerM: entry.input,
    cacheReadPerM: entry.cache_read,
    cacheWritePerM: entry.cache_write ?? null,
    outputPerM: entry.output,
  });
  assert.equal(prices.date, "2026-12-13");
  assert.equal(study.date, "2026-12-03");
  for (const { id, vendor, label, harness, tier, ...base } of AGENT_RATE_MODELS) {
    const row = prices.providers[vendor.toLowerCase()][id];
    assert.deepEqual(base, rates(row), id);
    if (!tier) assert.ok(!row.context_over_200k, id + " has an unmodeled legacy rate");
    assert.deepEqual(tier ? [tier] : [], (row.tiers ?? []).map((step) => {
      assert.equal(step.tier.type, "context");
      return { above: step.tier.size, ...rates(step) };
    }), id);
  }
  assert.deepEqual(TRAIL_BENCHMARKS, study.rows.map(({ plan, model, fee_usd, monthly_api_usd }) =>
    ({ plan, model, fee: fee_usd, api: monthly_api_usd })));
  const forecastGuide = "docs/quota-errors-and-limit-troubleshooting";
  for (const path of [
    forecastGuide,
    "blog/claude-code-pricing-and-real-session-costs",
    "blog/subscription-yield-measured-locally",
    "blog/measuring-ai-subscription-subsidies",
    "docs/coding-agent-pricing-and-quotas",
    "tools/agent-cost-calculator",
    "compare/claude-max-vs-chatgpt-pro-vs-google-ai-ultra",
  ]) {
    const md = readFileSync(join(build, path + ".md"), "utf8");
    const html = readFileSync(join(build, path, "index.html"), "utf8");
    // A single Copy button would run the example payer before the reader
    // could choose a subscription. Check the instruction between the commands.
    const example = path === forecastGuide ? TRAIL_FORECAST_EXAMPLE : TRAIL_FEE_EXAMPLE;
    const tokens = marked.lexer(md).filter(t => t.type === "code" || t.type === "paragraph");
    const rendered = samples(html, node => ["pre", "p"].includes(node.tagName));
    for (const [format, blocks] of [["Markdown", tokens.map(t => t.text)], ["HTML", rendered]]) {
      const text = blocks.map(block => block.trim());
      const lookup = text.indexOf(TRAIL_PAYER_LOOKUP);
      const report = text.indexOf(example);
      const step = format === "Markdown" ? TRAIL_PAYER_STEP : TRAIL_PAYER_STEP.replaceAll("`", "");
      assert.ok(lookup >= 0 && report > lookup && text.slice(lookup + 1, report).includes(step),
        `${path} needs a payer choice between separate commands in ${format}`);
    }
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

function samples(html, select = node => ["pre", "samp"].includes(node.tagName), project = (_, text) => text) {
  const results = [];
  function content(node) {
    if (["script", "style", "svg", "template"].includes(node.tagName)) return "";
    const value = node.value ?? node.childNodes?.map(content).join("") ?? "";
    if (select(node, value)) results.push(project(node, value));
    return value;
  }
  content(parse(html));
  return results;
}

// A Git hook can pass the caller's worktree, index, and Git directory to
// child processes. Give Git and Cumulus the same isolated environment.
function exampleCommand(cwd, command, args, input, stateHome) {
  return execFileSync(command, args, {
    cwd, input, encoding: "utf8", stdio: "pipe",
    env: {
      PATH: process.env.PATH, LC_ALL: "C", XDG_STATE_HOME: stateHome,
      GIT_ALLOW_PROTOCOL: "", GIT_TERMINAL_PROMPT: "0",
      GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: devNull,
    },
  });
}

export function withExampleRepository({ registry, readme, guide, platforms, cases }, replay) {
  const dir = mkdtempSync(join(tmpdir(), "cumulus-site-"));
  try {
    const git = (...args) => exampleCommand(dir, "git", args);
    git("init", "--quiet", "--template=");
    writeFileSync(join(dir, "cumulus.json"), registry);
    writeFileSync(join(dir, "README.md"), readme);
    writeFileSync(join(dir, "install.md"), guide);
    writeFileSync(join(dir, "platforms.json"), platforms);
    if (cases) writeFileSync(join(dir, "cumulus.tests.json"), cases);
    git("add", ".");
    git("-c", "user.name=Example", "-c", "user.email=example@example.org", "commit", "-qm", "Sample release");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    replay(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const moveCommand = "cumulus coverage --since origin/main --fail-on-loss --fail-on-exclusion";
const moveResult = "identical file outside the registry  install.txt  from install.md";

function verifyMoveExample(files, run) {
  const registry = files["cumulus.json"];
  const cases = files["cumulus.tests.json"];
  withExampleRepository({
    registry, cases, guide: files["install.md"], readme: files["README.md"], platforms: files["platforms.json"],
  }, dir => {
    const put = (file, data) => writeFileSync(join(dir, file), JSON.stringify(data));
    const coverage = () => run(dir, "coverage", "--since", "origin/main", "--fail-on-loss", "--fail-on-exclusion");
    const test = () => run(dir, "test").trimEnd();
    assert.match(coverage(), /^0 possible gaps/);
    assert.equal(test(), "4 of 4 cases passed");
    exampleCommand(dir, "git", ["mv", "install.md", "install.txt"]);
    const moved = JSON.parse(registry);
    moved.documents = ["README.md"];
    put("cumulus.json", moved);
    assert.equal(run(dir, "check", "--since", "origin/main", "--summary"), "");
    assert.throws(coverage, error => error.status === 1 && error.stdout.split("\n")[0] === moveResult);
    moved.documents.push("install.txt");
    put("cumulus.json", moved);
    assert.match(coverage(), /0 possible gaps in 2 documents/);
    assert.throws(test, error => error.status === 2 && error.stderr.includes("limit-download: expected a registered document"));
    const suite = JSON.parse(cases);
    suite.cases["limit-download"].path = "install.txt";
    put("cumulus.tests.json", suite);
    assert.throws(test, error => error.status === 2 && error.stderr.includes("retitle-guide: expected a registered document"));
    suite.cases["retitle-guide"].path = "install.txt";
    put("cumulus.tests.json", suite);
    assert.equal(test(), "4 of 4 cases passed");
  });
}

const headingCommand = "cumulus coverage --against ../documentation-drift --candidates";
const headingResult = "candidate  install.md  cli.platforms  added 1  previous []  current [1]";
const headingGuide = "<!-- watch[cli.platforms] -->\n# Install on Linux\n\n<!-- claim[cli.platforms] -->\nDownload the Linux build.";
const headingCase = `{
  "kind": "document",
  "path": "install.md",
  "before": "# Install on Linux",
  "after": "# Install on Windows",
  "expect": ["cli.platforms"]
}`;

// The title starts as a control. Adding Linux gives the title its own claim.
function verifyHeadingExample(parent, files, run) {
  const dir = join(parent, "heading");
  mkdirSync(dir);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const guide = join(dir, "install.md");
  const compare = (...args) => run(dir, "coverage", "--against", "../documentation-drift", "--candidates", ...args);
  const candidates = () => JSON.parse(compare("--json", "--fail-on-loss")).candidates;
  const test = () => run(dir, "test").trimEnd();
  const expectFailure = (reason) => assert.throws(test, (error) => error.status === 1 &&
    error.stdout.trimEnd() === "retitle-guide  document install.md\n  " + reason + " cli.platforms\n3 of 4 cases passed");
  assert.deepEqual(candidates(), []);
  const linux = files["install.md"].replace("# Install", "# Install on Linux");
  writeFileSync(guide, linux);
  assert.equal(test(), "4 of 4 cases passed");
  assert.equal(compare().split("\n")[0], headingResult);
  assert.deepEqual(candidates(), [{
    path: "install.md", matches: ["cli.platforms"], change: "added", count: 1, previousLines: [], currentLines: [1],
  }]);
  assert.equal(headingGuide + "\n", "<!-- watch[cli.platforms] -->\n" + linux);
  writeFileSync(guide, headingGuide + "\n");
  assert.deepEqual(candidates(), []);
  expectFailure("unexpected");
  const suite = JSON.parse(files["cumulus.tests.json"]);
  suite.cases["retitle-guide"] = JSON.parse(headingCase);
  writeFileSync(join(dir, "cumulus.tests.json"), JSON.stringify(suite));
  assert.equal(test(), "4 of 4 cases passed");
  writeFileSync(guide, linux);
  expectFailure("missed");
}

const splitCommand = "cumulus coverage --against ../documentation-drift";
const splitResult = "install.md:6  4 words without a claim  cli.platforms at install.md:4";
const splitGuide = "# Install\n\n<!-- claim[cli.platforms] -->\nChoose your platform.\n\nDownload the Linux build.";

// A reader can compare two copies of the ZIP without initializing Git.
function verifySplitExample(parent, files, run) {
  const copy = join(parent, "preview");
  mkdirSync(copy);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(copy, name), text);
  const guide = join(copy, "install.md");
  const compare = (...options) => run(copy, "coverage", "--against", "../documentation-drift", ...options);
  const pass = () => {
    assert.deepEqual(JSON.parse(compare("--json", "--fail-on-loss")).gaps, []);
    assert.equal(run(copy, "test").trimEnd(), "4 of 4 cases passed");
  };
  pass();
  writeFileSync(guide, splitGuide + "\n");
  assert.equal(compare().split("\n")[0], splitResult);
  assert.throws(() => compare("--fail-on-loss", "--json"), (error) => {
    assert.equal(error.status, 1);
    const { gaps, unregistered } = JSON.parse(error.stdout);
    assert.deepEqual(unregistered, []);
    assert.deepEqual(gaps, [{
      previous: { path: "install.md", startLine: 4, endLine: 4 },
      current: { path: "install.md", startLine: 6, endLine: 6 },
      claims: ["cli.platforms"], words: 4, ambiguous: false,
    }]);
    return true;
  });
  assert.throws(() => run(copy, "test"), (e) => e.status === 1 && e.stdout.includes("missed cli.platforms"));
  writeFileSync(guide, splitGuide.replace("platform.\n\n", "platform.\n") + "\n");
  pass();
}

const sampleEvidence = "Sample platforms.json lists macOS and Linux.";

// Replay the workshop before setting up Git. The edit cases can pass
// while a change to the selected text calls for a new review.
function verifyReviewedDemo(dir, files, run) {
  const strict = () => run(dir, "chunks", "cli.platforms", "--require-reviews", "--jsonl");
  const withheld = () => assert.throws(strict,
    (e) => e.status === 1 && e.stdout === "" && /passages withheld/.test(e.stderr));
  const ordinary = () => JSON.parse(run(dir, "chunks", "cli.platforms", "--json"));
  const put = (name, value) => writeFileSync(join(dir, name), value);
  const next = join(dir, "review.next.json");
  const ledger = join(dir, "cumulus.reviews.json");
  const readme = "The CLI runs on macOS and Linux.";
  const suffix = " Linux requires x86-64.";
  const registry = JSON.parse(files["cumulus.json"]);
  assert.deepEqual(Object.keys(registry.claims), ["cli.platforms"]);
  withheld();
  try {
    writeFileSync(next, run(dir, "record", "cli.platforms", "supported", "--evidence", sampleEvidence), { flag: "wx" });
    const reviews = JSON.parse(readFileSync(next, "utf8"));
    assert.deepEqual(Object.keys(reviews), ["cli.platforms"]);
    const record = reviews["cli.platforms"];
    assert.equal(record.assessment, "supported");
    assert.equal(record.evidence, sampleEvidence);
    assert.match(record.fingerprint, /^[a-f0-9]{64}$/);
    renameSync(next, ledger);

    const output = strict();
    const before = output.trimEnd().split("\n").map((line) => JSON.parse(line));
    assert.deepEqual(before.map(({ path, line, text }) => [path, line, text]), [
      ["README.md", 2, readme], ["install.md", 4, "Download the Linux build."],
    ]);
    for (const row of before) {
      assert.equal(row.claim, "cli.platforms");
      assert.equal(row.status, "ok");
      assert.equal(row.assessment, "supported");
      assert.equal(row.fingerprint, record.fingerprint);
      assert.match(row.key, /^[a-f0-9]{64}$/);
    }

    // A filtered export applies the review requirement to the whole registry.
    registry.claims["ui.color"] = { statement: "The color is clay.", review: "Read the color.",
      sources: [{ path: "platforms.json", pointer: "/color" }] };
    put("install.md", files["install.md"] + "\n<!-- claim[ui.color] -->\nThe color is clay.\n");
    put("cumulus.json", JSON.stringify(registry));
    assert.throws(() => run(dir, "check", "--require-reviews", "--json", "--summary"), (e) => {
      assert.deepEqual(JSON.parse(e.stdout).map(({ id, status }) => [id, status]), [["ui.color", "review"]]);
      return e.status === 1;
    });
    assert.deepEqual(ordinary(), before);
    withheld();
    put("install.md", files["install.md"]);
    put("cumulus.json", files["cumulus.json"]);
    assert.equal(strict(), output);

    put("README.md", files["README.md"].replace(readme, readme + suffix));
    assert.equal(run(dir, "test").trimEnd(), "4 of 4 cases passed");
    withheld();
    const after = ordinary();
    assert.equal(after.length, 2);
    assert.notEqual(after[0].key, before[0].key);
    assert.match(after[0].key, /^[a-f0-9]{64}$/);
    assert.notEqual(after[0].fingerprint, record.fingerprint);
    assert.match(after[0].fingerprint, /^[a-f0-9]{64}$/);
    assert.deepEqual(after, before.map((row) => ({
      ...row, status: "review", assessment: null, fingerprint: after[0].fingerprint,
      ...(row.path === "README.md" ? { key: after[0].key, text: readme + suffix } : {}),
    })));
    put("README.md", files["README.md"]);
    assert.equal(strict(), output);
  } finally {
    for (const name of ["README.md", "install.md", "cumulus.json"]) put(name, files[name]);
    rmSync(next, { force: true });
    rmSync(ledger, { force: true });
  }
}

// Check the extracted text before giving any of it to Cumulus. Use a fixed
// file list and fixed CLI arguments. Nothing from the archive runs as code.
function verifyDriftExample(build, article, expected, binary) {
  const html = readFileSync(join(build, "blog/documentation-drift/index.html"), "utf8");
  const blocks = samples(html).map((block) => block.trimEnd());
  const path = "/examples/documentation-drift.zip";
  assert.ok(html.includes(path) && article.includes(path), "Missing the five-file exercise");
  const bundle = unzipSync(readFileSync(join(build, path.slice(1))));
  const folder = "documentation-drift";
  const prefix = folder + "/";
  const instruction = "Open the " + folder + " folder that contains cumulus.json.";
  for (const page of ["cumulus/index.html", "cumulus.md"]) {
    const copy = readFileSync(join(build, page), "utf8");
    const start = copy.indexOf("Try exporting before review");
    const end = copy.indexOf("Save the evidence", start);
    assert.ok(start >= 0 && end > start && copy.slice(start, end).includes(instruction),
      page + " must name the folder inside the ZIP before the first export");
  }
  const names = ["README.md", "install.md", "platforms.json", "cumulus.json", "cumulus.tests.json"];
  assert.deepEqual(Object.keys(bundle).sort(), names.map((file) => prefix + file).sort());
  const files = Object.fromEntries(names.map((name) => [name, strFromU8(bundle[prefix + name])]));
  const cases = files["cumulus.tests.json"];
  const recipe = JSON.parse(cases);
  assert.deepEqual(recipe, {
    version: 1,
    cases: {
      "change-target": { path: "platforms.json", before: "Linux", after: "FreeBSD", expect: ["cli.platforms"] },
      "change-color": { path: "platforms.json", before: "clay", after: "sand", expect: [] },
      "limit-download": {
        kind: "document", path: "install.md",
        before: "Download the Linux build.", after: "Download the Linux build for Arm only.", expect: ["cli.platforms"],
      },
      "retitle-guide": { kind: "document", path: "install.md", before: "# Install", after: "# Get the CLI", expect: [] },
    },
  });
  for (const [name, code] of Object.entries(expected)) assert.equal(files[name], code + "\n", name);
  const prompt = "cumulus test\ncumulus explain cli.platforms\ncumulus candidates --uncovered";
  const found = "install.md:3  Download the Linux build.";
  const pass = "4 of 4 cases passed";
  const missed = "limit-download  document install.md\n  missed cli.platforms\n3 of 4 cases passed";
  for (const code of [...Object.values(files).map((text) => text.trimEnd()), prompt, pass, missed, found]) {
    assert.ok(blocks.includes(code) && article.includes("\n" + code + "\n"), "Article example changed: " + code);
  }

  const extracted = mkdtempSync(join(tmpdir(), "release-example-"));
  const dir = join(extracted, folder);
  const run = (cwd, ...args) => exampleCommand(cwd, binary, args, undefined, join(extracted, "state"));
  const put = (name, value) => writeFileSync(join(dir, name), value);
  const test = () => run(dir, "test").trimEnd();
  const uncovered = () => run(dir, "candidates", "--uncovered").trimEnd();
  const explain = () => run(dir, "explain", "cli.platforms");
  try {
    // Retain the verified archive paths so a reader can follow the same steps.
    mkdirSync(dir);
    for (const name of names) writeFileSync(join(extracted, prefix + name), bundle[prefix + name]);
    assert.throws(() => run(extracted, "test"), (e) => e.status === 2 && /cumulus\.json/.test(e.stderr));
    assert.equal(test(), pass);
    verifyReviewTime(dir, run);
    verifySplitExample(extracted, files, run);
    verifyHeadingExample(extracted, files, run);
    verifyMoveExample(files, run);
    verifyReviewedDemo(dir, files, run);
    assert.equal(readFileSync(join(dir, "platforms.json"), "utf8"), files["platforms.json"]);
    assert.match(explain(), /README\.md:2[\s\S]*install\.md:4/);
    assert.equal(uncovered(), "");

    const broad = JSON.parse(files["cumulus.json"]);
    delete broad.claims["cli.platforms"].sources[0].pointer;
    put("cumulus.json", JSON.stringify(broad));
    assert.throws(test, (e) => e.status === 1 && /change-color  platforms\.json\n  unexpected cli\.platforms\n3 of 4 cases passed/.test(e.stdout));
    put("cumulus.json", files["cumulus.json"]);

    const bare = files["install.md"].replace("<!-- claim[cli.platforms] -->\n", "");
    put("install.md", bare);
    assert.throws(test, (e) => e.status === 1 && e.stdout.trimEnd() === missed);
    const sourceOnly = JSON.parse(cases);
    delete sourceOnly.cases["limit-download"];
    delete sourceOnly.cases["retitle-guide"];
    put("cumulus.tests.json", JSON.stringify(sourceOnly));
    assert.equal(test(), "2 of 2 cases passed");
    put("cumulus.tests.json", cases);
    assert.match(explain(), /README\.md:2/);
    assert.doesNotMatch(explain(), /install\.md/);
    assert.equal(uncovered(), found);
    put("install.md", bare.replace("the Linux build", "the second archive"));
    assert.equal(uncovered(), "");
    put("install.md", files["install.md"]);
    assert.equal(test(), pass);
    assert.match(explain(), /install\.md:4/);
    assert.equal(uncovered(), "");

    put("platforms.json", JSON.stringify({ os: ["macOS"], color: "sand" }));
    assert.throws(test, (e) => e.status === 2 && /before is absent/.test(e.stderr));
  } finally {
    rmSync(extracted, { recursive: true, force: true });
  }
}

const reviewTime = "cumulus metrics enable\ncumulus check\ncumulus metrics sample --minutes 3 --corrections 0\ncumulus metrics sample --minutes 5 --corrections 1\ncumulus metrics";
const week = "cumulus metrics --days 7 --json";

function verifyReviewTime(dir, run) {
  const metrics = (...args) => run(dir, "metrics", ...args);
  const report = () => JSON.parse(metrics("--days", "7", "--json"));
  assert.equal(report().enabled, false);
  metrics("enable");
  run(dir, "check");
  metrics("sample", "--minutes", "3", "--corrections", "0");
  assert.equal(report().minutesPerCorrection, null);
  metrics("sample", "--minutes", "5", "--corrections", "1");
  assert.match(metrics(), /Minutes per correction 8\.00/);
  const totals = report();
  assert.equal(totals.commands.check.runs, 1);
  assert.equal(totals.samples, 2);
  assert.equal(totals.zeroCorrectionSamples, 1);
  assert.equal(totals.minutesPerCorrection, 8);
  metrics("miss");
  assert.equal(report().misses, 1);
  metrics("clear");
  assert.equal(report().enabled, false);
  assert.equal(report().samples, 0);
}

// Repeated URLs can hide a broken action. Check each label with its own target.
export function verifyCitationLinks(html, markdown, [spec, validator, test]) {
  const trail = [["turns-and-summaries.md", spec], ["digest.rs:57", validator], ["digest.rs:247", test]];
  const actions = [["Read the validator", validator], ["Read the test", test]];
  verifySpecLinks(html, markdown, trail, actions);
}

function verifySpecLinks(html, markdown, trail, actions = []) {
  const expected = [...trail, ...actions];
  const evidence = ([label, href]) => expected.some(([text, url]) => label === text || href === url);
  // A comment can start in a list item and hide a later link after rendering.
  function visibleLinks(source) {
    return samples(source, node => node.tagName === "a", (node, text) => {
      const link = [text.trim(), node.attrs.find(attr => attr.name === "href")?.value];
      if (evidence(link)) verifyExampleText(node, text, "Spec guide link");
      return link;
    }).filter(evidence);
  }
  assert.deepEqual(visibleLinks(html), expected, "Spec guide HTML links");
  assert.deepEqual(visibleLinks(marked.parse(markdown, { async: false })), trail, "Rendered spec guide links");
  const links = [];
  marked.walkTokens(marked.lexer(markdown), token => {
    if (token.type === "link") links.push([token.text, token.href]);
  });
  assert.deepEqual(links.filter(evidence), trail, "Spec guide Markdown links");
}

export function verifySpecComparison(page, copy, lookup) {
  function verifyLookup(source, command) {
    const blocks = samples(source, node => node.tagName === "pre", node => node);
    assert.equal(blocks.length, 1, "Expected one spec lookup in the comparison");
    verifyExampleText(blocks[0], command, "tools.spec");
  }
  verifyLookup(page, lookup);
  verifyLookup(marked.parse(copy, { async: false }), lookup + "\n");
  const commands = marked.lexer(copy).filter(token => token.type === "code");
  assert.deepEqual(commands.map(token => [token.lang, token.text]), [["sh", lookup]]);
  verifySpecLinks(page, copy, [["Trace the session title rule to a test", "https://vapor.town/vapor-spec"]]);
}

// Compare both reading formats with a disposable product pinned to the release.
export function verifyCitationLabels(html, markdown) {
  const headings = samples(html, node => node.tagName === "summary");
  assert.deepEqual(headings, ["Cite version 1Exit 1", "Cite version 2Exit 0"]);
  const labels = marked.lexer(markdown).filter(token =>
    (token.type === "heading" && token.depth === 3) ||
    (token.type === "paragraph" && token.text.startsWith("Output excerpt")));
  assert.deepEqual(labels.map(token => token.text), [
    "Cite version 1", "Output excerpt · exit 1",
    "Cite version 2", "Output excerpt · exit 0",
  ]);
}

// Only pass fixed arguments to Cumulus, including when the guide contains errors.
export function verifySpecGuide(html, markdown, vapor, binary) {
  verifyCitationLabels(html, markdown);
  const id = "session.title.generated";
  const current = id + "+2";
  const check = "cumulus spec check --summary";
  const lookup = "cumulus spec show " + id;
  const marker = (key, role = "ref") => "spec[" + role + " " + key + "]";
  const cite = key => "echo '" + marker(key) + "' > citation.md\n" + check;
  const clone = [
    "git clone --depth 1 --branch v" + CLI_VERSION + " \\",
    "  https://github.com/vaportown/vapor.git",
    "cd vapor",
    lookup,
  ].join("\n");
  const test = [
    "cargo test --locked -p vapor-providers --lib \\",
    "  digest::tests::a_boundary_requires_both_chapter_pairs_in_the_single_turn_response \\",
    "  -- --exact",
  ].join("\n");
  const commands = [clone, "git grep -nF '" + current + "' -- crates", cite(id), cite(current), test];
  const md = marked.lexer(markdown).filter(token => token.type === "code");
  assert.deepEqual(samples(html, node => node.tagName === "pre"), [clone, specGuide.prompt, ...commands.slice(1)], "Spec guide commands changed");
  assert.deepEqual(md.filter(token => token.lang === "bash").map(token => token.text), commands);
  const excerpts = samples(html, node => node.tagName === "samp");
  assert.equal(excerpts.length, 2);
  assert.deepEqual(md.filter(token => token.lang === "text").map(token => token.text), [specGuide.prompt, ...excerpts]);

  const dir = mkdtempSync(join(tmpdir(), "vapor-spec-guide-"));
  try {
    const run = (...args) => exampleCommand(dir, binary, ["spec", ...args]).trimEnd();
    const read = path => readFileSync(join(vapor, path), "utf8");
    mkdirSync(join(dir, ".spec"));
    for (const path of [".spec/index.json", ".spec/lock.json"]) writeFileSync(join(dir, path), read(path));
    writeFileSync(join(dir, ".spec/repo.json"), JSON.stringify({ components: ["core"] }));
    const rule = JSON.parse(read(".spec/index.json")).statements[id];
    const spec = REPOS.spec + "/blob/" + JSON.parse(read(".spec/lock.json")).commit + "/" + rule.file + "#L" + rule.line;
    const digest = "crates/vapor-providers/src/digest.rs";
    const rust = read(digest).split("\n");
    const links = [spec];
    for (const [role, from, to] of [["impl", 57, 62], ["verify", 247, 283]]) {
      assert.ok(rust[from - 1].includes(marker(current, role)));
      links.push(REPOS.vapor + "/blob/v" + CLI_VERSION + "/" + digest + "#L" + from + "-L" + to);
    }
    verifyCitationLinks(html, markdown, links);
    for (const page of [html, markdown]) assert.ok(page.includes(rule.text), "Missing rule: " + rule.text);
    run("ledger", "--init");
    const shown = run("show", id).split("\n");
    assert.ok(shown[0].startsWith("spec[" + current + "]"));
    assert.equal(shown[1], rule.text);
    assert.equal(shown[2], "applies: core");
    assert.equal(shown[3], "evidence: test");
    const citation = join(dir, "citation.md");
    writeFileSync(citation, marker(id) + "\n");
    assert.throws(() => run("check", "--summary"), error =>
      error.status === 1 && error.stdout.split("\n")[0] === excerpts[0] && error.stdout.includes(marker(current)));
    writeFileSync(citation, marker(current) + "\n");
    assert.equal(run("check", "--summary").split("\n").at(-1), excerpts[1]);
    assert.equal(excerpts[1], "passed");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}


// Compare the exact text that reaches a clipboard, including line breaks.
export function verifySetupPrompts(build) {
  const read = path => readFileSync(join(build, path), "utf8");
  const reference = read("llms-full.txt");
  const pages = {
    vapor: ["index", "harness", "download", "docs/getting-started", "docs/install-and-update-claude-code-codex-and-antigravity", "docs/missions"],
    mac: ["index", "app", "download", "docs/mac-app", "docs/getting-started", "docs/mac-mini-always-on-coding-agent-host"],
    browser: ["browser", "download", "docs/vapor-browser"],
    trail: ["download", "docs/coding-agent-pricing-and-quotas"],
    music: ["music/docs"],
    skills: ["docs/clawhub-and-agent-skills-browser-automation"],
  };
  for (const [name, { prompt }] of Object.entries(SETUP)) {
    const fence = "```text\n" + prompt + "\n```";
    assert.equal(reference.split(fence).length, 2, name + " needs one prompt in the complete reference");
    for (const path of pages[name]) {
      const html = path === "index" ? "index.html" : path + "/index.html";
      assert.equal(samples(read(html)).filter(text => text.trimEnd() === prompt).length, 1,
        html + " needs the " + name + " setup prompt");
      // Music publishes the package's unmodified SKILL.md as its alternate.
      if (name !== "music") assert.equal(read(path + ".md").split(fence).length, 2,
        path + ".md needs the " + name + " setup prompt");
    }
  }
}

// Test the code a reader copies. Treat every block as data and invoke only
// known arguments, even if a pull request changes the published commands.
export function verifyExamples(build, source, binary, vapor) {
  const run = (cwd, ...args) => exampleCommand(cwd, binary, args);
  const read = (path) => readFileSync(join(build, path), "utf8");
  const manifest = readFileSync(join(source, "Cargo.toml"), "utf8");
  assert.equal(manifest.match(/^version\s*=\s*"([^"]+)"$/m)?.[1], CUMULUS_VERSION);
  assert.equal(manifest.match(/^rust-version\s*=\s*"([^"]+)"$/m)?.[1], CUMULUS_RUST);
  const html = read("cumulus/index.html");
  const markdown = read("cumulus.md");
  const blocks = samples(html);
  const reference = read("llms-full.txt");
  for (const [route, guide] of [["cumulus", cumulus], ["vlint", vlint], ["vapor-spec", specGuide]]) {
    const request = "## Ask your agent\n\n```text\n" + guide.prompt + "\n```";
    for (const document of [read(route + ".md"), reference]) {
      assert.equal(document.split(request).length, 2, route + " needs one complete setup prompt per edition");
    }
  }
  const install = INSTALL.cumulus + " &&\n  cumulus demo";
  const clone = "git clone --branch v" + CUMULUS_VERSION + " " + REPOS.cumulus + ".git";
  assert.ok(html.includes(CUMULUS_RELEASE) && markdown.includes(CUMULUS_RELEASE));
  const codeBlocks = (md) => marked.lexer(md).filter(token => token.type === "code").map(token => token.text);
  verifySpecGuide(read("vapor-spec/index.html"), read("vapor-spec.md"), vapor, binary);
  const show = "cumulus spec show session.title.generated";
  for (const codes of [samples(read("developers/index.html")), codeBlocks(read("developers.md"))]) {
    assert.deepEqual(codes, [install, show, vlint.command], "Developer tools commands changed");
  }
  const comparison = "compare/aws-kiro-spec-driven-ide-vs-vapor";
  const trailId = "trail.identity.one-per-session";
  const lookup = "cumulus spec show " + trailId;
  const page = read(comparison + "/index.html");
  const copy = read(comparison + ".md");
  verifySpecComparison(page, copy, lookup);
  const rule = run(vapor, "spec", "show", trailId);
  assert.equal(rule, run(join(import.meta.dirname, ".."), "spec", "show", trailId));
  assert.deepEqual(rule.split("\n").slice(1, 3), [
    "Each session MUST have exactly one trail, and each trail MUST record exactly one session.",
    "applies: trail, core",
  ]);
  const article = read("blog/documentation-drift.md");
  const registry = blocks.find((block) => block.startsWith("{") && block.includes('"claims"'));
  const platforms = blocks.find((block) => block.startsWith("{") && block.includes('"os"'));
  const readme = blocks.find((block) => block.startsWith("<!-- claim[cli.platforms] -->"));
  const guide = blocks.find((block) => block.startsWith("# Install"));
  const row = blocks.find((block) => block.startsWith("{") && block.includes('"targets"'));
  const record = "cumulus record cli.platforms supported \\\n  --evidence '" + sampleEvidence + "' \\\n  > review.next.json";
  const output = run(build, "demo").trimEnd();
  const sentence = ["Download the Linux build.", "Download the Linux build on x86-64 only."];
  const heading = ["# Install", "# Download"];
  const probeCode = ([before, after]) =>
    "cumulus probe install.md \\\n  --before '" + before + "' \\\n  --after '" + after + "'";
  const fieldCode = (pointer, value) =>
    "cumulus probe platforms.json --pointer " + pointer + " --value '" + JSON.stringify(value) + "'";
  const [remove, color] = [
    fieldCode("/os", ["macOS"]), fieldCode("/color", "sand"),
  ];
  const strict = "cumulus chunks cli.platforms --require-reviews --jsonl";
  const testAndExport = "cumulus test\n" + strict;
  const report = "cumulus affected --since origin/main --by-source";
  const grouped = "platforms.json  pointer  changed  cli.platforms[0]\nreview  cli.platforms  occurrences=2";
  const workshop = [
    readme, guide, platforms, registry,
    probeCode(sentence), "document  cli.platforms", probeCode(heading), remove, "source  cli.platforms", color,
    report, grouped, "cumulus affected --since origin/main --changes-only",
    "cumulus check", "cumulus check --since origin/main --summary",
    reviewTime, week,
    moveCommand, moveResult,
    splitCommand, splitResult, splitGuide,
    headingCommand, headingResult, headingGuide, headingCase,
    testAndExport, record, "cat review.next.json", "mv review.next.json cumulus.reviews.json\n" + strict, testAndExport,
    "cumulus check --require-reviews\ncumulus chunks cli.platforms",
    "cumulus prepare cli.platforms > decisions.json", "cumulus record-batch < decisions.json > review.next.json",
    row, clone + "\ncd cumulus\n./cumulus demo",
  ];
  // The hero orders the install and sample output differently in each edition.
  // The two identical test-and-export blocks surround the saved review.
  for (const [edition, codes] of [["HTML", blocks], ["Markdown", codeBlocks(markdown)]]) {
    assert.ok(codes.includes(install) && codes.includes(output), edition + " needs the Cumulus demo and its output");
    for (const sample of [install, cumulus.prompt, cumulus.binary]) {
      assert.equal(codes.filter(code => code === sample).length, 1, edition + " needs one copy of each setup block");
    }
    const start = codes.indexOf(readme);
    assert.ok(start >= 2, edition + " needs the README sample");
    assert.deepEqual(codes.slice(start - 2, start), ["cumulus test", "4 of 4 cases passed"]);
    assert.deepEqual(codes.slice(start, start + workshop.length), workshop, edition + " Cumulus workshop order");
    assert.equal(codes.filter(code => workshop.includes(code)).length, workshop.length, edition + " duplicate workshop block");
  }

  for (const code of [install, output, registry, readme, guide, platforms, "cumulus affected --since HEAD",
    "cumulus candidates\ncumulus check", 'base=$(git merge-base origin/main HEAD) && cumulus affected --since "$base"']) {
    assert.ok(article.includes("\n" + code + "\n"), "Missing Cumulus example in the article: " + code);
  }

  verifyVendorNotice(build, html, markdown, blocks, run);
  verifyDriftExample(build, article, {
    "README.md": readme, "install.md": guide, "platforms.json": platforms, "cumulus.json": registry,
  }, binary);
  withExampleRepository({ registry, readme, guide, platforms }, (dir) => {
    const probe = ([before, after]) => run(dir, "probe", "install.md", "--before", before, "--after", after).trimEnd();
    const result = probe(sentence);
    assert.equal(result, "document  cli.platforms");
    const rewording = "Get the Linux build.";
    assert.ok(html.includes(rewording) && markdown.includes(rewording));
    assert.equal(probe([sentence[0], rewording]), result);
    const quiet = "No claim would reopen for this edit.";
    assert.throws(() => probe(heading), (e) => e.status === 1 && e.stdout.trimEnd() === quiet);
    for (const message of [result, quiet]) {
      assert.ok(html.includes(message) && markdown.includes(message), "Missing probe result: " + message);
    }
    assert.equal(readFileSync(join(dir, "install.md"), "utf8"), guide);
    const field = (pointer, value) =>
      run(dir, "probe", "platforms.json", "--pointer", pointer, "--value", JSON.stringify(value)).trimEnd();
    const removed = field("/os", ["macOS"]);
    assert.equal(removed, "source  cli.platforms");
    assert.ok(html.includes(removed) && markdown.includes(removed));
    assert.throws(() => field("/color", "sand"), (e) => e.status === 1 && e.stdout.trimEnd() === quiet);
    assert.equal(readFileSync(join(dir, "platforms.json"), "utf8"), platforms);
    const initial = JSON.parse(platforms);
    const change = (delta) => writeFileSync(join(dir, "platforms.json"), JSON.stringify({ ...initial, ...delta }));
    const bySource = () => run(dir, "affected", "--since", "origin/main", "--by-source").trimEnd();
    const affected = () => run(dir, "affected", "--since", "origin/main", "--changes-only").trimEnd();
    const check = () => run(dir, "check", "--since", "origin/main", "--summary");
    assert.deepEqual(initial, { os: ["macOS", "Linux"], color: "clay" });
    change({ color: "sand" });
    assert.equal(bySource(), "");
    assert.equal(affected(), "", "Editing the color must leave the /os claim alone.");
    assert.equal(check(), "");
    assert.equal(run(dir, "affected", "--since", "HEAD"), "");
    change({ os: ["macOS"] });
    assert.equal(bySource(), grouped);
    assert.equal(affected(), output, "Removing Linux must flag both displayed passages.");
    assert.equal(run(dir, "affected", "--since", "HEAD").trimEnd(), output);
    assert.throws(check, (error) => error.status === 1 && /cli\.platforms .*occurrences=2/.test(error.stdout));
    writeFileSync(join(dir, "install.md"), guide + "\n\nBuild from source on Ubuntu.\n");
    assert.equal(run(dir, "candidates").trimEnd(), "install.md:6  Build from source on Ubuntu.");
    assert.equal(run(dir, "check"), "");
    writeFileSync(join(dir, "install.md"), guide.replace("cli.platforms", "cli.downloads"));
    assert.throws(() => run(dir, "check"), (error) => error.status === 2 && /unknown claim cli\.downloads/.test(error.stderr));
    writeFileSync(join(dir, "install.md"), guide);

    const download = JSON.parse(registry);
    download.claims["cli.platforms"].maxAgeDays = 30;
    writeFileSync(join(dir, "cumulus.json"), JSON.stringify(download));
    assert.throws(() => run(dir, "check"), (error) => error.status === 1 && /cli\.platforms .*first review due/.test(error.stdout));
    const withDue = JSON.parse(registry);
    withDue.claims.color = { statement: "The color is clay.", review: "Read the color.", maxAgeDays: 1,
      sources: [{ path: "platforms.json", pointer: "/color" }], mentions: ["Linux"] };
    writeFileSync(join(dir, "cumulus.json"), JSON.stringify(withDue));
    assert.throws(() => run(dir, "check"), (error) =>
      error.status === 1 && /color .*first review due/.test(error.stdout) && !error.stdout.includes("cli.platforms"));
    assert.equal(affected(), output);
    assert.match(bySource(), /review  color  first review due  occurrences=/);
    assert.match(run(dir, "affected", "--since", "origin/main"), /color .*first review due/);
    assert.throws(check, (error) => error.status === 1 && /color .*first review due/.test(error.stdout));
    writeFileSync(join(dir, "cumulus.json"), registry);
    change({});
    const config = JSON.parse(registry);
    const target = JSON.parse(row);
    const bullet = "- " + readme.split("\n")[1];
    assert.deepEqual(target, { targets: [{ path: "README.md", quote: bullet.slice(2), context: "line" }] });
    Object.assign(config.claims["cli.platforms"], target);
    writeFileSync(join(dir, "cumulus.json"), JSON.stringify(config));
    const edit = (neighbor, suffix = "") => writeFileSync(join(dir, "README.md"), neighbor + "\n" + bullet + suffix + "\n");
    const requireReviews = () => run(dir, "check", "--require-reviews");
    const chunks = () => run(dir, "chunks", "cli.platforms").trim().split("\n").map((line) => JSON.parse(line));
    edit("- Install the CLI.");
    const next = run(dir, "record", "cli.platforms", "supported", "--evidence", sampleEvidence);
    assert.equal(JSON.parse(next)["cli.platforms"].evidence, sampleEvidence);
    writeFileSync(join(dir, "cumulus.reviews.json"), next);
    assert.equal(requireReviews(), "");
    const before = chunks();
    assert.equal(before.length, 2);
    const current = before.find(({ path }) => path === "README.md");
    assert.equal(current.text, bullet);
    assert.equal(current.context, "line");
    assert.equal(current.line, 2);
    edit("- Download the release.");
    assert.equal(requireReviews(), "");
    assert.deepEqual(chunks(), before);
    edit("- Download the release.", " On Linux only.");
    assert.throws(requireReviews, (error) => error.status === 1 && /cli\.platforms/.test(error.stdout));
    const after = chunks();
    assert.ok(after.every(({ status }) => status === "review"));
    assert.notEqual(after.find(({ path }) => path === "README.md").key, current.key);
    assert.equal(after.find(({ path }) => path === "install.md").key, before.find(({ path }) => path === "install.md").key);
    const packet = JSON.parse(run(dir, "prepare", "cli.platforms"));
    assert.deepEqual(Object.keys(packet.decisions), ["cli.platforms"]);
    const decision = packet.decisions["cli.platforms"];
    assert.equal(decision.assessment, null);
    assert.equal(decision.evidence, "");
    decision.assessment = "inconclusive";
    decision.evidence = "The sample release list does not establish the qualifier.";
    const submit = () => exampleCommand(dir, binary, ["record-batch"], JSON.stringify(packet));
    const proposed = JSON.parse(submit());
    assert.equal(proposed["cli.platforms"].assessment, "inconclusive");
    assert.equal(proposed["cli.platforms"].fingerprint, decision.fingerprint);
    edit("- Download the release.", " On Linux ARM only.");
    assert.throws(submit, (error) => error.status === 2 && !error.stdout && /evidence inputs changed/.test(error.stderr));
    assert.equal(readFileSync(join(dir, "cumulus.reviews.json"), "utf8"), next);
  });
}

// A passage can contain "Disallow: /" without identifying the bot it
// belongs to. Check each complete group in both copies of the example.
export function verifyCrawlerExample(html, markdown) {
  const allowed = ["*", "Claude-SearchBot", "Claude-User", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot"];
  const blocked = ["ClaudeBot", "GPTBot", "Google-Extended"];
  const expected = [
    ...allowed.map(name => "User-agent: " + name + "\nAllow: /\nDisallow: /api/\nDisallow: /auth/"),
    ...blocked.map(name => "User-agent: " + name + "\nDisallow: /"),
    "Sitemap: https://vapor.town/sitemap.xml",
  ].sort();
  for (const [edition, text] of [["HTML", html], ["Markdown", marked.parse(markdown, { async: false })]]) {
    const blocks = samples(text).filter(block => /(?:User-agent|Content-Signal):/i.test(block));
    assert.equal(blocks.length, 1, edition + " needs one crawler rules example");
    const [header, ...lines] = blocks[0].trim().replaceAll("\r\n", "\n").split("\n");
    assert.equal(header, "# Example response header: Content-Signal: search=yes, ai-input=yes, ai-train=no", edition);
    const groups = lines.map(line => line.trim()).join("\n").split(/\n{2,}/);
    assert.deepEqual(groups.sort(), expected, edition + " crawler groups differ from the documented choices");
  }
}

// Keep the project usable outside Git. A vendor notice affects an instruction
// via the release claim even when neither guide prints the vendor's URL.
function verifyVendorNotice(build, html, markdown, blocks, run) {
  const path = "/examples/vendor-notice.zip";
  assert.ok(html.includes(path) && markdown.includes(path), "Missing the vendor notice download");
  const bundle = unzipSync(readFileSync(join(build, path.slice(1))));
  const prefix = "vendor-notice/";
  const names = ["README.md", "install.md", "platforms.json", "cumulus.json", "cumulus.tests.json"];
  assert.deepEqual(Object.keys(bundle).sort(), names.map((name) => prefix + name).sort());
  const resource = "https://example.org/downloads";
  const url = resource + "#linux";
  const dir = mkdtempSync(join(tmpdir(), "cumulus-notice-"));
  try {
    const rows = (...args) => JSON.parse(run(dir, "references", ...args, "--json"));
    const preview = "cumulus references " + resource + " --registry-only";
    writeFileSync(join(dir, "cumulus.json"), bundle[prefix + "cumulus.json"]);
    const plan = rows(resource, "--registry-only");
    const text = run(dir, "references", resource, "--registry-only");
    assert.equal(text.match(/passages=unscanned/g)?.length, 2);
    assert.throws(() => rows(resource), (error) =>
      error.status === 2 && error.stdout === "" && error.stderr.includes("document missing"));
    for (const name of names) if (name !== "cumulus.json") writeFileSync(join(dir, name), bundle[prefix + name]);
    const registry = readFileSync(join(dir, "cumulus.json"), "utf8").trimEnd();
    const command = "cumulus references " + resource + " --summary";
    const summary = run(dir, "references", resource, "--summary").trimEnd();
    for (const code of [command, summary, preview, registry]) {
      assert.ok(blocks.includes(code) && markdown.includes("\n" + code + "\n"), "Vendor example differs from " + code);
    }
    const report = rows(resource);
    assert.deepEqual(plan, report.map((row) => ({ ...row, occurrences: null })));
    assert.deepEqual(report.map(({ id, via, direct, occurrences }) =>
      [id, via, direct, occurrences]), [
      ["release.targets", [], [{ index: 0, url, path: "platforms.json" }],
        [{ path: "README.md", line: 2, kind: "claim", text: "The CLI runs on macOS and Linux." }]],
      ["guide.download", ["release.targets"], [],
        [{ path: "install.md", line: 4, kind: "claim", text: "Download the Linux build." }]],
    ]);
    assert.deepEqual(rows("--graph"), report);
    assert.deepEqual(rows(resource + "#mac"), report);
    assert.deepEqual(rows(url, "--exact"), report);
    for (const args of [[resource, "--exact"], [resource + "?preview=1"]]) {
      assert.throws(() => rows(...args), (error) => error.status === 1 && error.stdout.trim() === "[]");
    }
    assert.equal(run(dir, "test").trim(), "4 of 4 cases passed");
    assert.equal(run(dir, "check"), "");
    const result = JSON.parse(run(dir, "test", "--json"));
    assert.deepEqual(result.map(({ id, kind, path, affected }) => [id, kind ?? "source", path, affected]), [
      ["color", "source", "platforms.json", []],
      ["download", "document", "install.md", ["guide.download"]],
      ["drop-linux", "source", "platforms.json", ["guide.download", "release.targets"]],
      ["heading", "document", "install.md", []],
    ]);
    // A missing evidence file must stop a check, while URL lookup remains usable.
    rmSync(join(dir, "platforms.json"));
    assert.deepEqual(rows(resource), report);
    assert.throws(() => run(dir, "check"), (error) => error.status === 1 && error.stdout.includes("release.targets"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Read the links a visitor gets with scripting disabled. Paths on disk are
// fixed by the two expected filenames and the validated build directory.
export function musicReferences(html, version) {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  const links = [];
  function visit(node, fallback) {
    if (["template", "svg", "script", "style"].includes(node.tagName)) return "";
    const inside = fallback || node.tagName === "noscript";
    const text = node.value ?? node.childNodes?.map(child => visit(child, inside)).join("") ?? "";
    if (inside && node.tagName === "a") {
      links.push([text.trim(), node.attrs.find(a => a.name === "href")?.value]);
    }
    return text;
  }
  visit(parse(html, { scriptingEnabled: false }), false);
  const folder = links[0]?.[1]?.split("/")[2];
  assert.ok(folder?.startsWith(version + "-") && /^[0-9a-f]{16}$/.test(folder.slice(version.length + 1)),
    "The Music fallback needs the installed version and the asset digest");
  assert.deepEqual(links, [
    ["Read the score language in Markdown", "/music-assets/" + folder + "/docs/language.md"],
    ["look up an instrument or effect", "/music-assets/" + folder + "/docs/reference.md"],
  ]);
  return folder;
}

// The skill and the stem guide link to different sections of the same file.
// Resolve only the fixed release paths below, never paths taken from Markdown.
export function musicSampleRecipe(version, documents) {
  const blob = REPOS.music + "/blob/v" + version + "/";
  const links = (path, expected) => {
    const found = [];
    marked.walkTokens(marked.lexer(documents.get(path)), token => {
      if (token.type === "link" && token.href.startsWith(REPOS.music + "/blob/")) {
        found.push([token.text, token.href]);
      }
    });
    assert.deepEqual(found, expected.map(([label, file]) => [label, blob + file]), path);
  };
  links("skill/SKILL.md", [
    ["the local singer", "docs/vocals.md#record-a-connected-line"],
    ["sample pack", "docs/samples.md"],
  ]);
  links("docs/stems.md", [
    ["local syllables", "docs/vocals.md#build-a-local-bank"],
    ["play local recordings", "docs/samples.md"],
  ]);
  links("docs/language.md", [["README", "README.md"]]);
  assert.ok(documents.get("README.md").includes("Vapor Music"));
  const vocals = marked.lexer(documents.get("docs/vocals.md"));
  const slug = text => text.toLowerCase().replace(/[^a-z0-9 -]/g, "").replaceAll(" ", "-");
  for (const title of ["Record a connected line", "Build a local bank"]) {
    const matches = [];
    marked.walkTokens(vocals, token => {
      if (token.type === "heading" && slug(token.text) === slug(title)) matches.push(token);
    });
    assert.ok(matches.length === 1 && vocals.includes(matches[0]) && matches[0].raw.trim() === "## " + title,
      "Missing or ambiguous Music heading: " + title);
  }

  const pack = ["pack", "-", "--take", "lead=line.wav", "--chop", "bits=lead"];
  const check = ["check", "-", "--samples", "pack.json"];
  const render = ["render", "-", "--samples", "pack.json", "--stems", "mix"];
  const recipe = [pack, check, render].map(args =>
    "vapor-music " + args.join(" ") + " < song.txt" + (args === pack ? " > pack.json" : "")).join("\n");
  const shell = file => marked.lexer(documents.get(file))
    .filter(t => t.type === "code" && t.lang === "sh").map(t => t.text);
  assert.ok(shell("skill/SKILL.md").includes(recipe), "Expected the complete Music sample recipe");
  const score = "v19.Flash/tempo=120/key=Am/human=0/auto=off/lead:emma.words=light,night.gate95/"
    + "bits:emma.words=night,light,night.dly20/d:k909/A=chords:Am,Am;lead:K.1--3---,.;bits:K.,5.7.5---;d.k:Xxxx";
  assert.ok(shell("docs/samples.md").some(block =>
    block.split("\n").includes("printf '%s\\n' '" + score + "' > song.txt")), "Expected the Music sample score");
  return { pack, check, render, score };
}

// Use the same installed package as the web build. Compare the signed source
// before running the local CLI. Never execute code scraped from a document.
export function verifyMusicExamples(build, source) {
  const read = (root, file) => readFileSync(join(root, file), "utf8");
  const installed = createRequire(new URL("../apps/web/package.json", import.meta.url));
  const pkg = dirname(installed.resolve("vapor-music/package.json"));
  const { version, bin } = JSON.parse(read(pkg, "package.json"));
  const tool = "bin/vapor-music.mjs";
  assert.equal(bin["vapor-music"], "./" + tool);
  const published = ["docs/language.md", "docs/reference.md", "docs/composing.md", "docs/dj.md", "docs/stems.md"];
  // These three destinations are GitHub files, outside the site's asset tree.
  const documents = ["skill/SKILL.md", ...published, "docs/vocals.md", "docs/samples.md", "README.md"];
  // The executable examples use the installed package. A version number
  // alone cannot bind their results to the files selected by Cumulus.
  for (const file of ["package.json", ...documents, tool, "bin/pack.mjs", "bin/stems.mjs", "check.mjs",
    "track/index.mjs", "track/source.mjs", "track/parse.mjs", "track/perform.mjs",
    "samples/index.mjs", "samples/files.mjs", "samples/wav.mjs", "audio/index.mjs", "audio/sources.mjs",
    "audio/engines/guide.mjs", "audio/patches.mjs", "audio/wav.mjs", "audio/describe.mjs", "audio/fx.mjs",
    "audio/mixer.mjs"]) {
    assert.ok(readFileSync(join(pkg, file)).equals(readFileSync(join(source, file))),
      "Music package differs from its pinned source in " + file);
  }
  const download = readFileSync(join(build, "music/skill.md"));
  assert.ok(download.equals(readFileSync(join(pkg, "skill/SKILL.md"))),
    "The Music download differs from the installed skill");
  const skill = download.toString("utf8");
  const prefix = "npx -y " + REPOS.music + "/releases/download/v" + version + "/vapor-music-" + version + ".tgz ";
  const guide = read(build, "music/docs/index.html");
  const folder = musicReferences(guide, version);
  assert.ok(download.equals(readFileSync(join(build, "music-assets", folder, "skill/SKILL.md"))),
    "The versioned Music skill differs from the download");
  for (const page of published) {
    assert.ok(readFileSync(join(build, "music-assets", folder, page)).equals(readFileSync(join(pkg, page))),
      "The versioned Music download differs from the installed " + page);
  }
  const recipe = musicSampleRecipe(version, new Map(documents.map(file => [file, read(pkg, file)])));
  const blocks = samples(guide);
  assert.ok(skill.includes("vapor-music new --context brief.json --style lofi --seed 29"));
  assert.ok(skill.includes('vapor-music submit "<score or URL>" --context brief.json --id take-29'));
  const check = prefix + 'check "<link>"';
  assert.ok(skill.includes(check));
  assert.ok(blocks.includes(check + "\n" + prefix + "inspect - < piece.txt"));
  assert.ok(blocks.includes(prefix + "new --context brief.json --style club --seed 7 > next.txt\n"
    + prefix + "submit - --context brief.json --id take-7 < next.txt"));
  const sample = skill.match(/^https:\/\/vapor\.town\/music\/v19\.\S+$/m)?.[0];
  assert.ok(sample && sample.length <= 16384, "Expected a sample score in the Music skill");
  const dir = mkdtempSync(join(tmpdir(), "music-site-"));
  const cli = (args, input = "", timeout = 20_000) => execFileSync(process.execPath, [join(pkg, tool), ...args], {
    cwd: dir, input, encoding: "utf8", stdio: "pipe", timeout,
    env: { PATH: process.env.PATH, HOME: dir, TMPDIR: dir, LC_ALL: "C" },
  }).trim();
  try {
    // The left-only take should be audible in both the lead and the chopped
    // reply. A fallback to the browser's sine guide would fill both channels.
    const { encodeWav } = installed(join(pkg, "audio/wav.mjs"));
    const rate = 24_000;
    const tone = Float32Array.from({ length: 2 * rate }, (_, i) => 0.15 * Math.sin(2 * Math.PI * 220 * i / rate));
    const take = Buffer.from(encodeWav(tone, new Float32Array(tone.length), rate));
    writeFileSync(join(dir, "line.wav"), take);
    const packed = cli(recipe.pack, recipe.score);
    const { parts, sha256 } = JSON.parse(packed);
    assert.equal(sha256["line.wav"], installed("node:crypto").createHash("sha256").update(take).digest("hex"));
    assert.equal(parts.lead.take, "line.wav");
    assert.deepEqual(Object.keys(parts.bits.slices).sort(), ["light", "night"]);
    writeFileSync(join(dir, "pack.json"), packed);
    assert.match(cli(recipe.check, recipe.score), /parts: lead=emma bits=emma d=k909/);
    assert.match(cli(recipe.render, recipe.score), /Wrote mix\/mix\.wav and 3 parts plus shared returns in mix/);
    // Flash has two 4/4 bars at 120 bpm. The renderer adds a four-second tail.
    const frames = (4 + 4) * 44_100;
    for (const name of ["01-lead.wav", "02-bits.wav", "03-d.wav", "00-returns.wav", "mix.wav"]) {
      const wav = readFileSync(join(dir, "mix", name));
      const master = name === "mix.wav";
      assert.equal(wav.toString("ascii", 0, 4), "RIFF");
      assert.equal(wav.readUInt16LE(20), master ? 1 : 3);
      assert.equal(wav.readUInt16LE(22), 2);
      assert.equal(wav.readUInt32LE(24), 44_100);
      assert.equal(wav.readUInt16LE(34), master ? 16 : 32);
      assert.equal(wav.length, (master ? 44 : 58) + frames * (master ? 4 : 8));
      if (name === "01-lead.wav" || name === "02-bits.wav") {
        let left = 0, right = 0;
        for (let at = 58; at < wav.length; at += 8) {
          left = Math.max(left, Math.abs(wav.readFloatLE(at)));
          right = Math.max(right, Math.abs(wav.readFloatLE(at + 4)));
        }
        assert.ok(left > 0.01 && right < left / 100, name + " must use the supplied recording");
      }
    }
    assert.throws(() => cli(recipe.render, recipe.score), { status: 1, stderr: /already exists/ });
    assert.ok(take.equals(readFileSync(join(dir, "line.wav"))));
    take[44] ^= 1;
    writeFileSync(join(dir, "line.wav"), take);
    assert.throws(() => cli(recipe.check, recipe.score), { status: 1, stderr: /SHA-256 mismatch for line\.wav/ });

    // Checking Glass Hours synthesizes the entire arrangement and effect tail.
    // Keep the shorter deadline for parser and submission commands.
    cli(["check", sample], "", 120_000);
    const inspection = JSON.parse(cli(["inspect", "-"], sample));
    assert.ok(inspection.tokens.length);
    assert.deepEqual(inspection.diagnostics, []);
    const brief = JSON.parse(cli(["dj-context", "-", "--at", "0"], sample));
    brief.sessionId = "cumulus-demo";
    writeFileSync(join(dir, "brief.json"), JSON.stringify(brief));
    for (const [style, seed] of [["club", "7"], ["lofi", "29"]]) {
      const id = "take-" + seed;
      const next = cli(["new", "--context", "brief.json", "--style", style, "--seed", seed]);
      // The published score exercised the full audio renderer above.
      // Inspect the complete generated score without rendering a second mix.
      const analysis = JSON.parse(cli(["inspect", "-"], next));
      assert.ok(analysis.tokens.length);
      assert.deepEqual(analysis.diagnostics, []);
      const input = seed === "7" ? "-" : next;
      const submit = () => cli(["submit", input, "--context", "brief.json", "--id", id], input === "-" ? next : "");
      const url = new URL(submit());
      assert.equal(url.origin, "https://vapor.town");
      assert.match(url.pathname, /^\/music\/v19\./);
      assert.equal(url.pathname, new URL(next).pathname);
      assert.equal(url.searchParams.get("submit"), "1");
      assert.equal(url.searchParams.get("session"), brief.sessionId);
      assert.equal(url.searchParams.get("id"), id);
      assert.equal(submit(), url.href);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Run the installed reader, never a command from a guide. File paths in the
// scratch project are fixed here so a changed recipe cannot direct a write.
export function verifyVlintExamples(build, source) {
  const installed = createRequire(import.meta.url);
  const pkg = dirname(installed.resolve("@vaportown/vlint/package.json"));
  const version = (root) => JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
  const pin = version(pkg);
  assert.equal(pin, version(source));
  const playwright = version(dirname(installed.resolve("playwright-core/package.json")));
  const read = (path) => readFileSync(join(build, path), "utf8");
  const blocks = (slug, ...inline) => {
    const path = slug ? "vlint/docs/" + slug : "vlint";
    const html = read(path + "/index.html");
    const markdown = read(path + ".md");
    const code = marked.lexer(markdown).filter((token) => token.type === "code").map((token) => token.text);
    assert.deepEqual(samples(html), code, path + " examples differ between HTML and Markdown");
    const commands = samples(html, node => node.tagName === "code" && node.parentNode?.tagName !== "pre");
    for (const command of inline) {
      assert.ok(commands.includes(command) && markdown.includes("`" + command + "`"), path + " needs " + command);
    }
    return code;
  };

  const release = `${REPOS.vlint}/releases/download/v${pin}/vaportown-vlint-${pin}.tgz`;
  const install = `npm install -D ${release} playwright-core@${playwright}\nnpx playwright-core install chromium`;
  const look = "npx vlint look receipt --at narrow,phone";
  // Match the entire job in both editions, including indentation and permissions.
  const workflow = `name: Receipt layout
on: [pull_request]
permissions:
  contents: read
jobs:
  visual:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7
        with:
          node-version: 24
      - run: npm ci
      - run: npx playwright-core install --with-deps chromium
      - run: npx vlint check fitted`;
  assert.deepEqual(blocks("in-ci", "npx vlint check receipt", "npx vlint check"), [workflow]);
  const receiptUrl = "https://vapor.town/examples/receipt/";
  const expected = [
    ...install.split("\n"), "npx vlint look " + receiptUrl + " --at narrow,phone",
  ].join(" &&\n  ");
  const bun = [
    `bun add -d ${release} playwright-core@${playwright}`,
    "bunx --no-install playwright-core install chromium",
    "bunx --no-install vlint look " + receiptUrl + " --at narrow,phone",
  ].join(" &&\n  ");
  assert.deepEqual(blocks(), [
    expected, RECEIPT_FINDING, `npx vlint look '${receiptUrl}#fit' --at narrow,phone`, vlint.prompt,
    bun, "npx vlint look http://127.0.0.1:3000/ --at narrow,phone",
  ]);
  const start = [
    "npm init -y", install, "mkdir fixture",
    "curl -fsS https://vapor.town/examples/receipt.html.txt -o fixture/receipt.html",
    "curl -fsS https://vapor.town/examples/receipt.config.mjs -o vlint.config.mjs",
    look,
  ].join("\n");
  const fix = ".receipt {\n  box-sizing: border-box;\n  width: 340px;\n  max-width: 100%;\n}";
  assert.deepEqual(blocks("quickstart"), [start, RECEIPT_FINDING, fix, "npx vlint check receipt\nnpx vlint check fitted"]);
  assert.ok(blocks("findings").includes(look));
  assert.ok(blocks("for-coding-agents").includes(
    "npx vlint snap receipt\nnpx vlint diff receipt\nnpx vlint check receipt\n" + look));
  const mapCommands = [
    "curl -fsS https://vapor.town/examples/receipt.journeys.json -o vlint.journeys.json",
    "curl -fsS https://vapor.town/examples/receipt.walk.mjs -o receipt.walk.mjs",
    "npx vlint map --summary",
    "npx vlint map delivery",
  ].join("\n");
  assert.deepEqual(blocks("user-journeys"), [mapCommands, "npx vlint walk delivery"]);

  const download = (name) => {
    const text = read("examples/" + name);
    assert.equal(text, readFileSync(new URL("../apps/web/public/examples/" + name, import.meta.url), "utf8"), name);
    return text;
  };
  // Match both modules as text. Only pass fixed data to the installed reader.
  const header = `export default {
  app: { static: "fixture" },
  views: ["narrow", "phone"],
  states: {`;
  assert.equal(download("receipt.config.mjs"), `// Run with vlint in a fresh directory that has fixture/receipt.html.
${header}
    receipt: "/receipt.html",
    fitted: "/receipt.html#fit",
  },
};
`);
  const [setup] = blocks("setting-up", "npx vlint check --config open.mjs");
  assert.equal(setup, `${header}
    paper: {
      url: "/receipt.html#fit",
      javascript: false,
      see: ["Order receipt", "$22.00"],
    },
    shipping: {
      url: "/receipt.html#fit",
      ready: "summary",
      async steps(page) {
        await page.locator("summary").click();
      },
      see: ["Standard delivery, 3 to 5 days", "$22.00"],
    },
  },
};`);
  const project = readConfig({
    app: { static: "fixture" }, views: ["narrow", "phone"],
    states: { receipt: "/receipt.html", fitted: "/receipt.html#fit" },
  }, build);
  assert.deepEqual(project.states.map(({ name, url }) => [name, url]), [["receipt", "/receipt.html"], ["fitted", "/receipt.html#fit"]]);
  assert.deepEqual(project.views.map(({ name, width }) => [name, width]), [["narrow", 320], ["phone", 390]]);
  const receipt = download("receipt.html.txt");
  assert.equal(read("examples/receipt/index.html"), receipt, "The hosted and downloadable receipts must match");
  // Automatic script injection adds a console error and a failed request to each look.
  const headers = read("_headers").split(/^\/examples\/receipt\/\s*$/m)[1]?.split(/^\S/m)[0];
  assert.match(headers ?? "", /^ +Cache-Control: [^\n]*\bno-transform\b/im, "Serve the receipt without transformations");
  const walk = download("receipt.walk.mjs");
  assert.match(receipt, /width: 340px;[^}]*}\s*\.receipt:target \{ max-width: 100%; \}/);
  assert.match(receipt, /<main id="fit" class="receipt">/);
  for (const text of ["Standard delivery, 3 to 5 days", "$22.00"]) {
    assert.ok([receipt, setup, walk].every((file) => file.includes(text)), "Missing receipt text: " + text);
  }
  assert.match(walk, /import \{ openBrowser \} from "@vaportown\/vlint";/);
  assert.match(walk, /const owned = await openBrowser\(\);/);
  assert.match(walk, /JSON\.stringify\(owned\.receipt\)/);
  assert.match(walk, /finally \{\s*await owned\.close\(\);/);

  // Use inert stand-ins. The CLI validates sources and steps without loading the config or running a walk.
  function checkMap(text, id, command, files, images) {
    const recipe = JSON.parse(text);
    assert.deepEqual(Object.keys(recipe.journeys), [id]);
    const journey = recipe.journeys[id];
    assert.deepEqual(journey.sources, files);
    assert.deepEqual(journey.run, command);
    assert.equal(journey.cwd, undefined);
    assert.deepEqual(journey.steps.map((step) => step.image), images);
    const dir = mkdtempSync(join(tmpdir(), "vlint-docs-"));
    try {
      mkdirSync(join(dir, "fixture"));
      writeFileSync(join(dir, "vlint.journeys.json"), text);
      for (const path of files) writeFileSync(join(dir, path), 'throw Error("map ran a replay")');
      const map = (...args) => JSON.parse(exampleCommand(dir, process.execPath,
        [join(pkg, "dist/cli.js"), "map", id, "--json", ...args]));
      assert.deepEqual(map(), recipe);
      const summary = map("--summary");
      assert.deepEqual([summary.journeys, summary.steps, summary.images, summary.sources],
        [1, images.length, images.filter(Boolean).length, files.length]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  checkMap(download("receipt.journeys.json"), "delivery", ["node", "receipt.walk.mjs"],
    ["receipt.walk.mjs", "fixture/receipt.html"], ["receipt.png", "delivery.png", "closed.png"]);
  const recipes = blocks("recipes", "npx vlint map --summary", "npx vlint walk estimate");
  checkMap(recipes.find((code) => code.startsWith("{") && code.includes('"journeys"')),
    "estimate", ["vlint", "check", "shipping"], ["vlint.config.mjs", "fixture/receipt.html"], [undefined]);
}

// A URL and a requested release sit on different lines in Markdown. Check
// the complete block as well as the passages that lead a reviewer to it.
export function verifyMissionInstall(document, source) {
  const expected = [PINNED_CLI_INSTALL + " &&", LOCAL_BIN_PATH + " &&", "vapor --version &&", "vapor trail --version"].join("\n");
  const isInstall = text => /installer=\$\(|VAPOR_VERSION=|\/scripts\/install\.sh/.test(text);
  const commands = document.endsWith(".html")
    ? samples(source, (node, text) => {
      if (node.tagName !== "pre" || !isInstall(text)) return false;
      verifyExampleText(node, expected, "cli.missions");
      return true;
    })
    : marked.lexer(source).filter(token => token.type === "code" &&
      (document !== "llms-full.txt" || token.lang === "sh Install on a fresh host" ||
        /VAPOR_VERSION=|vaportown\/vapor\/v/.test(token.text))).map(token => token.text);
  const installs = commands.filter(isInstall);
  assert.deepEqual(installs, [expected], document + " needs one cli.missions install block in order");
}
