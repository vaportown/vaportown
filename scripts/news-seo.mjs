#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Private SEO / AEO / GEO research brief generator for vapor.town/news.
 *
 * Follows docs/editorial/guide.md:
 * 1. Inventories existing vapor.town routes (/blog, /compare, /tools, /docs) so
 *    each brief links relevant pages and avoids cannibalizing existing targets.
 * 2. Checks page-level Web traffic and indexing for the News archive.
 * 3. Queries Ahrefs Keywords Explorer using a one-day local cache + dual transport:
 *    - Primary: `ahrefs` CLI (`ahrefs keywords overview` & `matching-terms`) when
 *      the available units cover the requested rows.
 *    - Fallback: Signed-in `vapor-browser --profile ahrefs` Keywords Explorer read
 *      when API key units are exhausted (as noted in docs/editorial/guide.md).
 *
 * All raw Ahrefs and GSC numbers remain strictly in local private state under:
 *   ~/.local/state/vapor/missions/vaportown-news/
 */

import { readState, STATE_DIR, writeState } from "./news-state.mjs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CACHE_TTL_MS = 24 * 3_600_000;
const MIN_API_UNIT_RESERVE = 50;

function runCmd(bin, args, timeoutMs = 25_000) {
  const pathEnv = `${process.env.PATH ?? ""}:${resolve(homedir(), ".local/bin")}`;
  return execFileSync(bin, args, {
    cwd: ROOT,
    encoding: "utf8",
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, PATH: pathEnv },
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

export function checkAhrefsApiHeadroom(run = runCmd) {
  try {
    const { limits_and_usage: limits } = JSON.parse(run("ahrefs", ["account", "limits", "--json"], 12_000));
    const { units_limit_workspace: wsLimit, units_usage_workspace: wsUsed,
      units_limit_api_key: keyLimitNum, units_usage_api_key: keyUsed } = limits;
    if (![wsLimit, wsUsed, keyUsed].every(Number.isFinite) || !(keyLimitNum === null || Number.isFinite(keyLimitNum))) {
      return { available: false, remainingUnits: null, resetDate: null, reason: "unparsed_limits" };
    }
    const wsRemaining = Math.max(0, wsLimit - wsUsed);
    const keyRemaining = keyLimitNum !== null ? Math.max(0, keyLimitNum - keyUsed) : wsRemaining;
    const remainingUnits = Math.min(wsRemaining, keyRemaining);

    return {
      available: remainingUnits >= MIN_API_UNIT_RESERVE,
      remainingUnits,
      workspaceRemaining: wsRemaining,
      keyLimit: keyLimitNum,
      keyUsed,
      resetDate: limits.usage_reset_date ?? null,
      reason: remainingUnits >= MIN_API_UNIT_RESERVE ? "ok" : "api_unit_cap_near_limit",
    };
  } catch {
    return {
      available: false,
      remainingUnits: 0,
      resetDate: null,
      reason: "ahrefs_cli_unavailable",
    };
  }
}

function normalizeTerm(value) {
  return typeof value === "string" ? value.trim().toLowerCase().replace(/\s+/g, " ") : "";
}

function exactOverview(rows, seedKeyword, country) {
  const matches = rows.filter(row => normalizeTerm(row?.keyword) === normalizeTerm(seedKeyword) &&
    (row?.country == null || normalizeTerm(row.country) === country));
  if (matches.length !== 1) return null;
  const row = matches[0];
  const result = { ...row, keyword: row.keyword.trim() };
  const metrics = ["volume", "difficulty", "traffic_potential", "cpc", "clicks"];
  for (const key of metrics) {
    if (key === "volume" || key in row) {
      result[key] = Number.isFinite(row[key]) && row[key] >= 0 ? row[key] : null;
    }
  }
  return metrics.some(key => result[key] != null) ? result : null;
}

// Batch the exact terms. The two suggestion lists belong only to the first
// term, even if another term gets a higher volume or the first has no row.
function queryAhrefsCli(seeds, country, remaining, run, primary) {
  // https://docs.ahrefs.com/en/api/docs/limits-consumption
  // Charge the full row limit against the available units before each request.
  const query = (command, keywords, fields, limit, rowCost, extra = []) => {
    const cost = Math.max(MIN_API_UNIT_RESERVE, limit * rowCost);
    if (cost > remaining) return null;
    remaining -= cost;
    const { keywords: rows } = JSON.parse(run("ahrefs", [
      "keywords", command, "--country", country, "--select", fields, "--limit", String(limit),
      ...extra, "--json", "--keywords", keywords,
    ]));
    if (!Array.isArray(rows)) throw new Error("Missing keyword rows");
    return rows;
  };
  const rows = query("overview", seeds.join(","),
    "keyword,volume,difficulty,traffic_potential,parent_topic,intents,serp_features", seeds.length, 43);
  if (!rows) return null;
  const suggestions = (fields, cost, extra = []) => {
    if (seeds[0] !== primary) return null;
    try {
      return query("matching-terms", seeds[0], fields, 4, cost, ["--order-by", "volume:desc", ...extra]);
    } catch {
      return null;
    }
  };
  const matching = suggestions("keyword,volume,difficulty,traffic_potential,parent_topic", 32);
  const questions = suggestions("keyword,volume,difficulty", 21, ["--terms", "questions"]);
  return seeds.map((seedKeyword, i) => ({
    source: "ahrefs-api-v3",
    queriedAt: new Date().toISOString().slice(0, 10),
    country, seedKeyword,
    overview: exactOverview(rows, seedKeyword, country),
    matchingTerms: i ? [] : matching ?? [],
    questionTerms: i ? [] : questions ?? [],
    suggestions: seedKeyword !== primary ? "skipped" : matching && questions ? "ok" : "partial",
  }));
}

export function normalizeAhrefsOpReceipt(receipt, seedKeyword, country = "us") {
  if (!receipt || typeof receipt !== "object") return null;
  const today = new Date().toISOString().slice(0, 10);
  if (receipt.state === "handoff_required") {
    return {
      source: "ahrefs-vapor-browser-signed-out",
      queriedAt: today,
      country,
      seedKeyword,
      handoffId:
        typeof receipt.handoffId === "string" && receipt.handoffId.trim()
          ? receipt.handoffId.trim()
          : null,
      overview: null,
      matchingTerms: [],
    };
  }
  const rows = receipt.output?.keywords;
  if (receipt.state !== "ok" || !Array.isArray(rows) || rows.length === 0 ||
      (receipt.output.country != null && normalizeTerm(receipt.output.country) !== country)) {
    return null;
  }
  const finiteOrNull = val => Number.isFinite(val) && val >= 0 ? val : null;
  const normalizedRows = rows
    .filter((row) => row && typeof row === "object" && typeof row.keyword === "string" && row.keyword.trim() &&
      (row.country == null || normalizeTerm(row.country) === country))
    .map((row) => ({
      keyword: row.keyword.trim(),
      volume: finiteOrNull(row.volume),
      difficulty: finiteOrNull(row.difficulty),
      cpc: finiteOrNull(row.cpc),
      clicks: finiteOrNull(row.clicks),
      parent_topic: typeof row.parentTopic === "string" && row.parentTopic.trim() ? row.parentTopic.trim() : null,
    }));
  const primary = exactOverview(normalizedRows, seedKeyword, country);
  if (!primary) return null;
  const rest = normalizedRows.filter(row => normalizeTerm(row.keyword) !== normalizeTerm(seedKeyword));
  return {
    source: "ahrefs-vapor-browser",
    rungUsed: typeof receipt.rungUsed === "string" ? receipt.rungUsed : "network_tap",
    queriedAt: today,
    country,
    seedKeyword,
    overview: primary,
    matchingTerms: rest,
  };
}

function closeVaporBrowserHandoffTab(handoffId) {
  if (!handoffId || typeof handoffId !== "string") return;
  let leakedTabId = null;
  if (handoffId.startsWith("transient:")) {
    leakedTabId = handoffId.slice("transient:".length).trim() || null;
  } else {
    try {
      const status = JSON.parse(runCmd("vapor-browser", ["handoff", "status", handoffId], 8_000));
      leakedTabId = typeof status?.tabID === "string" && status.tabID.trim() ? status.tabID.trim() : null;
    } catch {
      leakedTabId = null;
    }
  }
  if (!leakedTabId) return;
  try {
    runCmd("vapor-browser", ["close", leakedTabId], 8_000);
  } catch {
    // Ignore close error on already-closed tab.
  }
}

function queryAhrefsVaporBrowser(seedKeyword, country = "us") {
  try {
    const raw = runCmd(
      "vapor-browser",
      [
        "op",
        "run",
        "ahrefs.keywords.overview@1",
        "--profile",
        "ahrefs",
        "--params",
        JSON.stringify({ keyword: seedKeyword, country, maxRows: 15 }),
      ],
      45_000,
    );
    const receipt = JSON.parse(raw);
    const viaOp = normalizeAhrefsOpReceipt(receipt, seedKeyword, country);
    if (viaOp) {
      if (viaOp.source === "ahrefs-vapor-browser-signed-out" && viaOp.handoffId) {
        closeVaporBrowserHandoffTab(viaOp.handoffId);
      }
      return viaOp;
    }
    if (receipt?.state === "ok" && Array.isArray(receipt.output?.keywords)) {
      return { source: "ahrefs-vapor-browser", queriedAt: new Date().toISOString().slice(0, 10),
        country, seedKeyword, overview: null, matchingTerms: [] };
    }
  } catch {
    // Fall back to snapshot/type/click DOM flow when running an older vapor-browser binary.
  }

  let tabId = null;
  try {
    const opened = JSON.parse(
      runCmd("vapor-browser", [
        "open",
        "https://app.ahrefs.com/keywords-explorer",
        "--profile",
        "ahrefs",
        "--reason",
        `Ahrefs Keywords Explorer brief for ${seedKeyword}`,
      ]),
    );
    tabId = opened?.tabId ?? null;
    if (!tabId) throw new Error("No tabId from vapor-browser");

    runCmd("vapor-browser", ["wait", tabId, "--selector", "textarea", "--timeout", "12"]);
    const snapJson = JSON.parse(
      runCmd("vapor-browser", ["snapshot", tabId, "--max-elements", "60", "--json"]),
    );
    const epoch = snapJson.epoch;
    const elements = snapJson.elements ?? [];
    const keywordBox = elements.find(
      (el) =>
        (el.role === "textbox" || el.tag === "textarea") &&
        /enter keywords/i.test(`${el.name ?? ""} ${el.placeholder ?? ""} ${el.label ?? ""}`),
    );
    const searchBtn = elements.find(
      (el) => el.role === "button" && /^search$/i.test((el.name ?? el.label ?? "").trim()),
    );

    if (!keywordBox || !searchBtn) {
      // Check whether profile was redirected to login
      const checkAuth = JSON.parse(
        runCmd("vapor-browser", [
          "eval",
          tabId,
          `(() => ({ url: location.href, title: document.title }))()`,
        ]),
      );
      const info = checkAuth?.value ?? checkAuth?.result ?? checkAuth;
      if (/\/user\/login/i.test(info?.url ?? "")) {
        return {
          source: "ahrefs-vapor-browser-signed-out",
          queriedAt: new Date().toISOString().slice(0, 10),
          country,
          seedKeyword,
          overview: null,
          matchingTerms: [],
        };
      }
      throw new Error("Keywords Explorer search controls not found in snapshot");
    }

    runCmd("vapor-browser", [
      "type",
      tabId,
      keywordBox.ref ?? `@e${keywordBox.id}`,
      seedKeyword,
      "--epoch",
      String(epoch),
    ]);
    const afterTypeSnap = JSON.parse(
      runCmd("vapor-browser", ["snapshot", tabId, "--max-elements", "50", "--json"]),
    );
    const searchBtnNext =
      (afterTypeSnap.elements ?? []).find(
        (el) => el.role === "button" && /^search$/i.test((el.name ?? el.label ?? "").trim()),
      ) ?? searchBtn;
    runCmd("vapor-browser", [
      "click",
      tabId,
      searchBtnNext.ref ?? `@e${searchBtnNext.id}`,
      "--epoch",
      String(afterTypeSnap.epoch ?? epoch),
    ]);

    try {
      runCmd("vapor-browser", ["wait", tabId, "--text", "Keyword Difficulty", "--timeout", "12"]);
    } catch {
      // Multi-keyword view renders a table with KD / SV columns instead of "Keyword Difficulty" label.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2500);
    }

    const evalOut = JSON.parse(
      runCmd("vapor-browser", [
        "eval",
        tabId,
        `(() => {
          const tableRows = Array.from(document.querySelectorAll("table tr"))
            .slice(0, 18)
            .map((tr) =>
              Array.from(tr.querySelectorAll("th, td"))
                .map((c) => (c.textContent || "").trim().replace(/\\s+/g, " "))
                .filter(Boolean),
            )
            .filter((r) => r.length >= 2);
          return { tableRows };
        })()`,
      ]),
    );
    const res = evalOut?.value ?? evalOut?.result ?? evalOut;
    return {
      source: "ahrefs-vapor-browser",
      queriedAt: new Date().toISOString().slice(0, 10),
      country,
      seedKeyword,
      overview: null,
      matchingTerms: [],
      needsManualReview: true,
      extractedRows: res.tableRows ?? [],
    };
  } catch {
    return {
      source: "ahrefs-unavailable",
      queriedAt: new Date().toISOString().slice(0, 10),
      country,
      seedKeyword,
      error: "browser_lookup_unavailable",
      overview: null,
      matchingTerms: [],
    };
  } finally {
    if (tabId) {
      try {
        runCmd("vapor-browser", ["close", tabId], 8_000);
      } catch {
        // Ignore close error.
      }
    }
  }
}

function validSeed(term) {
  return /^[a-z0-9][a-z0-9 +.\-]{0,99}$/i.test(term);
}

export function lookupAhrefsKeywords(seeds, country = "us",
  { state = STATE_DIR, run = runCmd, browser = queryAhrefsVaporBrowser } = {}) {
  if (!seeds.length || seeds.length > 3 || !seeds.every(term => typeof term === "string" && validSeed(term))) {
    throw new Error("Choose one to three public search terms.");
  }
  const file = resolve(state, "ahrefs-cache.json");
  let cache;
  try {
    const saved = readState(file, { entries: {} });
    if (saved?.entries && typeof saved.entries === "object" && !Array.isArray(saved.entries)) cache = saved;
  } catch { /* Preserve a damaged cache and continue without it. */ }
  const key = term => country + ":" + normalizeTerm(term);
  const results = new Map();
  for (const seed of seeds) {
    const entry = cache?.entries[key(seed)];
    const age = Date.now() - Date.parse(entry?.cachedAt);
    const value = entry?.payload;
    const overview = exactOverview([value?.overview], seed, country);
    if (age >= 0 && age < CACHE_TTL_MS && value?.country === country && overview?.volume != null &&
        normalizeTerm(value.seedKeyword) === normalizeTerm(seed) &&
        !(seed === seeds[0] && value.suggestions === "skipped")) {
      results.set(seed, { ...value, overview, fromCache: true });
    }
  }
  const missing = seeds.filter(seed => !results.has(seed));
  if (missing.length) {
    const headroom = checkAhrefsApiHeadroom(run);
    let fresh;
    let reason = headroom.reason;
    if (headroom.available) {
      try {
        fresh = queryAhrefsCli(missing, country, headroom.remainingUnits, run, seeds[0]);
        if (!fresh) reason = "api_unit_cap_near_limit";
      } catch {
        reason = "api_unavailable";
      }
    }
    if (!fresh) {
      let blocked = false;
      fresh = missing.map(seedKeyword => {
        if (blocked) return { source: "ahrefs-skipped", seedKeyword, country, overview: null, matchingTerms: [] };
        const value = browser(seedKeyword, country);
        blocked = value.source !== "ahrefs-vapor-browser" || value.needsManualReview;
        return { ...value, apiSkippedReason: reason };
      });
    }
    let changed = false;
    for (const value of fresh) {
      results.set(value.seedKeyword, value);
      if (!cache || value.overview?.volume == null) continue;
      cache.entries[key(value.seedKeyword)] = { cachedAt: new Date().toISOString(), payload: value };
      changed = true;
    }
    if (changed) {
      try { writeState(file, cache); } catch { cache = null; }
    }
  }
  return seeds.map(seed => {
    const value = results.get(seed);
    const volumeStatus = value.overview?.volume != null ? "measured"
      : value.needsManualReview ? "manual_review"
      : ["ahrefs-api-v3", "ahrefs-vapor-browser"].includes(value.source) ? "no_estimate" : "unavailable";
    return { ...value, volumeStatus, ...(!cache && { cacheUnavailable: true }) };
  });
}

export function lookupAhrefsKeyword(seedKeyword, country = "us") {
  return lookupAhrefsKeywords([seedKeyword], country)[0];
}

export function querySearchConsoleSnapshot(run = runCmd, state = STATE_DIR) {
  try {
    const { recordedAt, file } = JSON.parse(run(process.execPath, ["scripts/news-search.mjs"], 50_000));
    if (file !== recordedAt.replaceAll(":", "-") + "-search-console.json" ||
        new Date(recordedAt).toISOString() !== recordedAt) throw new Error("Unrecognized report");
    const report = readState(resolve(state, "briefs", file));
    if (report.recordedAt !== recordedAt) throw new Error("Outdated report");
    return { ...report, file };
  } catch {
    return { status: "unavailable", errors: ["search_console_unavailable"] };
  }
}

export function loadVaporSiteInventory() {
  return [
    { href: "/harness", label: "Vapor CLI session router", topics: ["claude code", "codex", "antigravity", "quota", "harness", "pty", "worktree", "land"] },
    { href: "/app", label: "Vapor for Mac & Missions", topics: ["mission", "macos", "menu bar", "fuel", "iphone", "background agent"] },
    { href: "/browser", label: "Vapor Browser WebKit profiles", topics: ["browser", "webkit", "passkey", "2fa", "playwright", "mcp", "automation", "login"] },
    { href: "/docs/coding-agent-pricing-and-quotas", label: "Coding agent pricing and quotas", topics: ["skydive", "allowance", "usage limits", "quotas", "quota"] },
    { href: "/models", label: "Model pricing & prompt caching rates", topics: ["pricing", "token", "cache", "claude", "gemini", "gpt", "deepseek", "cost"] },
    { href: "/tools/agent-cost-calculator", label: "Coding agent cost calculator", topics: ["cost", "token", "subscription", "api", "yield", "subsidy", "openrouter", "cache"] },
    { href: "/tools/llms-txt-and-ai-crawler-validator", label: "llms.txt & AI crawler validator", topics: ["llms.txt", "aeo", "geo", "seo", "crawler", "markdown"] },
    { href: "/compare", label: "Compare coding agent routers & workspaces", topics: ["compare", "opencode", "cursor", "workspace", "router"] },
    { href: "/developers", label: "Cumulus, vapor-spec, and vlint developer tools", topics: ["verification", "spec", "documentation", "visual lint", "tla+", "lean 4"] },
    { href: "/music", label: "Vapor Music browser synthesizer & sequencer", topics: ["audio", "music", "sequencer", "webgl", "web audio", "synthesis"] },
    { href: "/buildlog", label: "Vapor multi-repo engineering buildlog", topics: ["velocity", "commits", "fuel", "trail", "swarm"] },
    { href: "/prompts", label: "The prompts that built Vapor", topics: ["prompts", "prompting", "buildlog"] },
  ];
}

// The public search title and opened document titles can contain different
// parts of a name. Never use timeline text, handles, or other cluster labels.
export function deriveKeywordSeeds(title, primaryEntity, pillar, publicTitles = []) {
  function tokens(text) {
    const clean = text.normalize("NFKC").replace(/\p{Dash_Punctuation}/gu, "-")
      .replace(/https?:\/\/\S+|\S*@[\w.]+|['’]s\b|\bsupport for\b|\b\d+(?:\.\d+)?[%×]/gi, " ")
      .replace(/\b[a-z0-9]+-[a-z]*\d[^ ]*/gi, word => word.replaceAll("-", " "));
    return (clean.match(/[a-z0-9][a-z0-9.+-]*/gi) ?? [])
      .filter(word => word.length <= 45).map(word => ({
        term: word.toLowerCase().replace(/[.-]+$/, ""),
        named: /^[A-Z]/.test(word), version: /^v?\d+(?:\.\d+)*$/i.test(word),
      }));
  }
  const ignore = new Set(("a an and are as at before after by for from how i in is it its my of on or " +
    "the to was were what who why with your pdf show ask hn confirms introducing announcing launches " +
    "releases dropping keeps same future developer old updates uses replaces says id ids mb gb would " +
    "need back even reports than between weighs fixes one two three").split(" "));
  const original = tokens(title);
  const headline = original.filter(w => !ignore.has(w.term));
  const documents = publicTitles.map(tokens);
  const inSources = word => documents.some(doc => doc.some(w => w.term === word.term));
  const names = headline.filter(w => w.named && !w.version);
  const entity = headline.find(w => w.term === normalizeTerm(primaryEntity));
  const first = names.find(inSources) ?? entity ?? names[0] ?? headline.find(w => !w.version) ?? headline[0];
  if (!first) return [pillar.replaceAll("-", " ")];

  // Keep the release identifier beside the product it names.
  const product = [first.term];
  let release = [];
  for (const words of [original, ...documents]) {
    for (const [index, word] of words.entries()) {
      if (word.term !== first.term) continue;
      const phrase = [first.term];
      for (const next of words.slice(index + 1, index + 5)) {
        if (next.term === "api" || (!next.named && !next.version) || ignore.has(next.term)) break;
        phrase.push(next.term);
        if (next.version && phrase.length > release.length) release = [...phrase];
        if (words === original && !next.version && phrase.length === 2 && product.length === 1) product.push(next.term);
      }
    }
  }
  const context = headline.filter(w => !product.includes(w.term) && !release.includes(w.term) && !w.version);
  const words = [...new Set(context.map(w => w.term))];
  const need = /\b(?:pricing|billing|bills|breach|costs?|limits?|migration|upgrade|outage|(?:token )?usage|signing key|api name|allowance|payouts?)\b/
    .exec(words.join(" "))?.[0];
  const action = need ? [need === "bills" ? "pricing" : need] :
    context.filter(w => !documents.length || inSources(w) || w.named || w.term.includes("-")).slice(0, 2).map(w => w.term);
  if (need && words.includes("api") && !need.includes("api")) action.unshift("api");
  const subject = release.length === 2 && /^\d+$/.test(release[1]) ? release : product;
  const phrases = [action.length ? [...subject, ...new Set(action)] : [], release, product].map(parts => parts.join(" "));
  return [...new Set(phrases.filter(validSeed))];
}

export function deriveSeedKeyword(title, primaryEntity, pillar) {
  return deriveKeywordSeeds(title, primaryEntity, pillar)[0];
}

function keywordPlan(candidate, state) {
  const automatic = deriveKeywordSeeds(candidate.title, candidate.primaryEntity, candidate.pillar, candidate.publicTitles);
  try {
    const terms = readState(resolve(state, "keyword-map.json"), {})[candidate.clusterId];
    if (terms === undefined) return { seeds: automatic, method: "title" };
    if (Array.isArray(terms) && terms.length && terms.length <= 3 &&
        terms.every(term => typeof term === "string" && validSeed(term.trim()))) {
      return { seeds: [...new Set(terms.map(normalizeTerm))], method: "keyword-map" };
    }
  } catch { /* A bad optional file must not hold a story. */ }
  return { seeds: automatic, method: "invalid_keyword_map" };
}

function summarizeSearch(report, seeds) {
  if (!report) return { status: "skipped" };
  const { status, recordedAt, file, startDate, endDate, firstIncompleteDate, errors, limits } = report;
  const names = new Set(seeds.map(seed => seed.split(/[^a-z0-9]/, 1)[0]));
  const matches = ({ page, query = "" }) =>
    (page.slice(page.indexOf("/news") + 5) + " " + query).toLowerCase().split(/[^a-z0-9]+/).some(w => names.has(w));
  const compact = ({ daily, ...row }) => row;
  const summary = period => period && ({
    metrics: period.metrics, disclosedQueryImpressions: period.disclosedQueryImpressions,
    observedDays: period.daily.length,
    relatedPages: period.pages.filter(matches).slice(0, 5).map(compact),
    relatedPageQueries: period.pageQueries.filter(matches).slice(0, 8),
  });
  return { status, recordedAt, file, startDate, endDate, firstIncompleteDate, errors, limits,
    final: summary(report.final), provisional: summary(report.provisional),
    topPages: report.final?.pages.slice(0, 5).map(compact) ?? [],
    topQueries: report.final?.pageQueries.slice(0, 8) ?? [] };
}

export function buildPrivateSeoBrief(candidate, gscSnapshot = null, options = {}) {
  const state = options.state ?? STATE_DIR;
  const { seeds, method } = keywordPlan(candidate, state);
  const [ahrefs, ...alternatives] = lookupAhrefsKeywords(seeds, "us", options);
  const inventory = loadVaporSiteInventory();
  const haystack = " " + [candidate.title, ...seeds].join(" ").toLowerCase().replace(/[^a-z0-9.]+/g, " ") + " ";
  const matchedInternalLinks = inventory
    .map((entry) => ({
      ...entry,
      hits: entry.topics.filter(t => haystack.includes(" " + t + " ") || haystack.includes(" " + t + "s ")).length,
    }))
    .filter((entry) => entry.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map(({ href, label }) => ({ href, label }));

  const brief = {
    schemaVersion: 1,
    recordedAt: new Date().toISOString(),
    clusterId: candidate.clusterId,
    candidateTitle: candidate.title,
    pillar: candidate.pillar,
    seedKeyword: seeds[0],
    keywordSource: method,
    ahrefs: { ...ahrefs, alternatives },
    gscSummary: summarizeSearch(gscSnapshot, seeds),
    recommendedInternalLinks: matchedInternalLinks,
    optimizationChecklist: {
      seo: "Title <= 68 chars with primary entity/query early; unique meta description 110-160 chars; non-cannibalizing /news/<slug> URL.",
      aeo: "Name the change and its consequence. Include a table or questions only if they add information.",
      geo: "Denominated primary-source measurements, explicit limits section, NewsArticle + FAQPage JSON-LD citation URLs, and 1:1 /news/<slug>.md twin.",
    },
  };

  const today = new Date().toISOString().slice(0, 10);
  const briefPath = resolve(state, "briefs", `${today}-${candidate.clusterId}.json`);
  writeState(briefPath, brief);
  return { brief, briefPath };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const kw = process.argv.slice(2).join(" ").trim() || "coding agent benchmarks";
  console.log(JSON.stringify({ headroom: checkAhrefsApiHeadroom(), lookup: lookupAhrefsKeyword(kw) }, null, 2));
}
