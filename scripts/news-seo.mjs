#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Private SEO / AEO / GEO research brief generator for vapor.town/news.
 *
 * Follows docs/editorial/guide.md:
 * 1. Inventories existing vapor.town routes (/blog, /compare, /tools, /docs) so
 *    each brief links relevant pages and avoids cannibalizing existing targets.
 * 2. Checks Google Search Console 28-day search analytics via search-lift.mjs.
 * 3. Queries Ahrefs Keywords Explorer using a 14-day local cache + dual transport:
 *    - Primary: `ahrefs` CLI (`ahrefs keywords overview` & `matching-terms`) when
 *      remaining API key units >= 50.
 *    - Fallback: Signed-in `vapor-browser --profile ahrefs` Keywords Explorer read
 *      when API key units are exhausted (as noted in docs/editorial/guide.md).
 *
 * All raw Ahrefs and GSC numbers remain strictly in local private state under:
 *   ~/.local/state/vapor/missions/vaportown-news/
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const STATE_DIR =
  process.env.VAPOR_NEWS_STATE_DIR ??
  resolve(homedir(), ".local/state/vapor/missions/vaportown-news");
const AHREFS_CACHE_PATH = resolve(STATE_DIR, "ahrefs-cache.json");
const BRIEFS_DIR = resolve(STATE_DIR, "briefs");
const CACHE_TTL_MS = 14 * 86_400_000;
const MIN_API_UNIT_RESERVE = 50;

function readJsonSafe(filePath, fallback) {
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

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

export function checkAhrefsApiHeadroom() {
  try {
    const raw = runCmd("ahrefs", ["account", "limits"], 10_000);
    // Strip ANSI escape codes from table borders before matching.
    const out = raw.replace(/\x1b\[[0-9;]*m/g, "");
    const wsLimitMatch = /units_limit_workspace\D+([\d,]+)/.exec(out);
    const wsUsageMatch = /units_usage_workspace\D+([\d,]+)/.exec(out);
    const keyLimitLine = /units_limit_api_key\s*│\s*([^\n│]+)/.exec(out)?.[1]?.trim() ?? "";
    const keyUsageMatch = /units_usage_api_key\D+([\d,]+)/.exec(out);
    const resetMatch = /usage_reset_date\D+([0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]+Z)/.exec(out);

    if (!wsLimitMatch || !wsUsageMatch) {
      return { available: false, remainingUnits: 0, resetDate: null, reason: "unparsed_limits" };
    }
    const wsLimit = Number(wsLimitMatch[1].replace(/,/g, ""));
    const wsUsed = Number(wsUsageMatch[1].replace(/,/g, ""));
    const wsRemaining = Math.max(0, wsLimit - wsUsed);

    const keyLimitNum = /^[\d,]+$/.test(keyLimitLine)
      ? Number(keyLimitLine.replace(/,/g, ""))
      : null;
    const keyUsed = keyUsageMatch ? Number(keyUsageMatch[1].replace(/,/g, "")) : 0;
    const keyRemaining = keyLimitNum !== null ? Math.max(0, keyLimitNum - keyUsed) : wsRemaining;
    const remainingUnits = Math.min(wsRemaining, keyRemaining);

    return {
      available: remainingUnits >= MIN_API_UNIT_RESERVE,
      remainingUnits,
      workspaceRemaining: wsRemaining,
      keyLimit: keyLimitNum,
      keyUsed,
      resetDate: resetMatch?.[1] ?? null,
      reason: remainingUnits >= MIN_API_UNIT_RESERVE ? "ok" : "api_unit_cap_near_limit",
    };
  } catch (err) {
    return {
      available: false,
      remainingUnits: 0,
      resetDate: null,
      reason: err instanceof Error ? err.message : "ahrefs_cli_unavailable",
    };
  }
}

function queryAhrefsCli(seedKeyword, country = "us") {
  const today = new Date().toISOString().slice(0, 10);
  const overviewRaw = runCmd("ahrefs", [
    "keywords",
    "overview",
    "--country",
    country,
    "--select",
    "keyword,volume,difficulty,traffic_potential,parent_topic,serp_features",
    "--json",
    seedKeyword,
  ]);
  let matching = [];
  try {
    const matchRaw = runCmd("ahrefs", [
      "keywords",
      "matching-terms",
      "--country",
      country,
      "--limit",
      "6",
      "--order-by",
      "volume:desc",
      "--select",
      "keyword,volume,difficulty,traffic_potential,parent_topic",
      "--json",
      seedKeyword,
    ]);
    matching = JSON.parse(matchRaw)?.keywords ?? [];
  } catch {
    // Overview succeeded; matching-terms is supplementary.
  }
  let questionTerms = [];
  try {
    const qRaw = runCmd("ahrefs", [
      "keywords",
      "matching-terms",
      "--country",
      country,
      "--terms",
      "questions",
      "--limit",
      "5",
      "--order-by",
      "volume:desc",
      "--select",
      "keyword,volume,difficulty",
      "--json",
      seedKeyword,
    ]);
    questionTerms = JSON.parse(qRaw)?.keywords ?? [];
  } catch {
    // Question queries are supplementary.
  }
  const overview = JSON.parse(overviewRaw)?.keywords?.[0] ?? null;
  return {
    source: "ahrefs-api-v3",
    queriedAt: today,
    country,
    seedKeyword,
    overview,
    matchingTerms: matching,
    questionTerms,
  };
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
  if (receipt.state !== "ok" || !Array.isArray(rows) || rows.length === 0) {
    return null;
  }
  const finiteOrNull = (val) => (typeof val === "number" && Number.isFinite(val) ? val : null);
  const normalizedRows = rows
    .filter((row) => row && typeof row === "object" && typeof row.keyword === "string" && row.keyword.trim())
    .map((row) => ({
      keyword: row.keyword.trim(),
      volume: finiteOrNull(row.volume),
      difficulty: finiteOrNull(row.difficulty),
      cpc: finiteOrNull(row.cpc),
      clicks: finiteOrNull(row.clicks),
      parent_topic: typeof row.parentTopic === "string" && row.parentTopic.trim() ? row.parentTopic.trim() : null,
    }));
  if (normalizedRows.length === 0) return null;
  const targetSeed = String(seedKeyword ?? "").trim().toLowerCase();
  const primaryIdx = normalizedRows.findIndex((row) => row.keyword.toLowerCase() === targetSeed);
  const resolvedIdx = primaryIdx >= 0 ? primaryIdx : 0;
  const primary = normalizedRows[resolvedIdx];
  const rest = normalizedRows.filter((_, idx) => idx !== resolvedIdx);
  const hasSignal =
    normalizedRows.length > 1 ||
    [primary.volume, primary.difficulty, primary.cpc, primary.clicks, primary.parent_topic].some(
      (v) => v !== null,
    );
  if (!hasSignal) return null;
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
    const viaOp = normalizeAhrefsOpReceipt(JSON.parse(raw), seedKeyword, country);
    if (viaOp) {
      if (viaOp.source === "ahrefs-vapor-browser-signed-out" && viaOp.handoffId) {
        closeVaporBrowserHandoffTab(viaOp.handoffId);
      }
      return viaOp;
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
          const title = document.title || "";
          const url = location.href;
          const bodyText = (document.body?.innerText || "").slice(0, 10000);
          const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4"))
            .map((h) => (h.textContent || "").trim())
            .filter(Boolean)
            .slice(0, 20);
          const tableRows = Array.from(document.querySelectorAll("table tr"))
            .slice(0, 18)
            .map((tr) =>
              Array.from(tr.querySelectorAll("th, td"))
                .map((c) => (c.textContent || "").trim().replace(/\\s+/g, " "))
                .filter(Boolean),
            )
            .filter((r) => r.length >= 2);
          return { url, title, headings, tableRows, snippet: bodyText.slice(0, 3500) };
        })()`,
      ]),
    );
    const res = evalOut?.value ?? evalOut?.result ?? evalOut;
    return {
      source: "ahrefs-vapor-browser",
      queriedAt: new Date().toISOString().slice(0, 10),
      country,
      seedKeyword,
      resultUrl: res.url,
      pageTitle: res.title,
      headings: res.headings ?? [],
      extractedRows: res.tableRows ?? [],
      rawSnippet: res.snippet ?? "",
    };
  } catch (err) {
    return {
      source: "ahrefs-unavailable",
      queriedAt: new Date().toISOString().slice(0, 10),
      country,
      seedKeyword,
      error: err instanceof Error ? err.message : String(err),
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

export function lookupAhrefsKeyword(seedKeyword, country = "us") {
  mkdirSync(STATE_DIR, { recursive: true });
  const cache = readJsonSafe(AHREFS_CACHE_PATH, { entries: {} });
  const key = `${country}:${seedKeyword.toLowerCase().trim()}`;
  const cached = cache.entries?.[key];
  if (cached && Date.now() - Date.parse(cached.cachedAt ?? "1970-01-01") < CACHE_TTL_MS) {
    return { ...cached.payload, fromCache: true };
  }

  const headroom = checkAhrefsApiHeadroom();
  let payload;
  if (headroom.available) {
    try {
      payload = queryAhrefsCli(seedKeyword, country);
    } catch {
      payload = queryAhrefsVaporBrowser(seedKeyword, country);
    }
  } else {
    payload = {
      ...queryAhrefsVaporBrowser(seedKeyword, country),
      apiSkippedReason: `${headroom.reason} (${headroom.remainingUnits} units left until ${headroom.resetDate ?? "reset"})`,
    };
  }

  // Only cache positive lookups so transient sign-out/network errors retry on future passes.
  if (payload.source === "ahrefs-api-v3" || payload.source === "ahrefs-vapor-browser") {
    cache.entries = cache.entries ?? {};
    cache.entries[key] = {
      cachedAt: new Date().toISOString(),
      payload,
    };
    writeFileSync(AHREFS_CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`, "utf8");
  }
  return payload;
}

export function querySearchConsoleSnapshot() {
  try {
    const raw = runCmd("node", ["scripts/search-lift.mjs", "--days=28", "--pages", "--queries", "--json"], 15_000);
    return JSON.parse(raw);
  } catch (err) {
    return {
      status: "unavailable",
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

export function loadVaporSiteInventory() {
  return [
    { href: "/harness", label: "Vapor CLI session router", topics: ["claude code", "codex", "antigravity", "quota", "harness", "pty", "worktree", "land"] },
    { href: "/app", label: "Vapor for Mac & Missions", topics: ["mission", "macos", "menu bar", "fuel", "iphone", "background agent"] },
    { href: "/browser", label: "Vapor Browser WebKit profiles", topics: ["browser", "webkit", "passkey", "2fa", "playwright", "mcp", "automation", "login"] },
    { href: "/models", label: "Model pricing & prompt caching rates", topics: ["pricing", "token", "cache", "claude", "gemini", "gpt", "deepseek", "cost"] },
    { href: "/tools/agent-cost-calculator", label: "Coding agent cost calculator", topics: ["cost", "token", "subscription", "api", "yield", "subsidy"] },
    { href: "/tools/llms-txt-and-ai-crawler-validator", label: "llms.txt & AI crawler validator", topics: ["llms.txt", "aeo", "geo", "seo", "crawler", "markdown"] },
    { href: "/compare", label: "Compare coding agent routers & workspaces", topics: ["compare", "opencode", "cursor", "workspace", "router"] },
    { href: "/developers", label: "Cumulus, vapor-spec, and vlint developer tools", topics: ["verification", "spec", "documentation", "visual lint", "tla+", "lean 4"] },
    { href: "/music", label: "Vapor Music browser synthesizer & sequencer", topics: ["audio", "music", "sequencer", "webgl", "web audio", "synthesis"] },
    { href: "/buildlog", label: "Vapor multi-repo engineering buildlog", topics: ["velocity", "commits", "fuel", "trail", "swarm"] },
    { href: "/vision", label: "The Vapor Manifesto", topics: ["symbiosis", "field", "malleable", "personal computing", "homebrew"] },
  ];
}

export function deriveSeedKeyword(title, primaryEntity, pillar) {
  const filler = new Set([
    "the", "a", "an", "for", "with", "from", "into", "about", "after", "before",
    "and", "or", "in", "on", "of", "to", "by", "at", "is", "are", "was", "were",
    "i", "my", "found", "how", "what", "why", "pdf",
  ]);
  const tokens = title
    .replace(/^@[A-Za-z0-9_]+:\s*/, "")
    .replace(/[^A-Za-z0-9.+-]+/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !filler.has(w));
  const core = tokens.slice(0, 3).join(" ");
  if (primaryEntity && primaryEntity.toLowerCase() !== "general") {
    const ent = primaryEntity.toLowerCase();
    if (core.includes(ent)) return core;
    return `${ent} ${tokens.slice(0, 2).join(" ")}`.trim();
  }
  return core || pillar.replace(/-/g, " ");
}

export function buildPrivateSeoBrief(candidate, gscSnapshot = null) {
  mkdirSync(BRIEFS_DIR, { recursive: true });
  const seedKeyword = deriveSeedKeyword(candidate.title, candidate.primaryEntity, candidate.pillar);
  const ahrefs = lookupAhrefsKeyword(seedKeyword, "us");
  const inventory = loadVaporSiteInventory();
  const haystack = `${candidate.title} ${candidate.entities.join(" ")} ${candidate.pillar}`.toLowerCase();
  const matchedInternalLinks = inventory
    .map((entry) => ({
      ...entry,
      hits: entry.topics.filter((t) => haystack.includes(t)).length,
    }))
    .filter((entry) => entry.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map(({ href, label }) => ({ href, label }));

  const fallbackLinks =
    matchedInternalLinks.length > 0
      ? matchedInternalLinks
      : [{ href: "/harness", label: "Vapor CLI session router" }];

  const brief = {
    schemaVersion: 1,
    recordedAt: new Date().toISOString(),
    clusterId: candidate.clusterId,
    candidateTitle: candidate.title,
    pillar: candidate.pillar,
    seedKeyword,
    ahrefs,
    gscSummary: gscSnapshot
      ? {
          status: gscSnapshot.segments?.all?.status ?? gscSnapshot.status ?? "unknown",
          topPages: (gscSnapshot.topPages ?? []).slice(0, 5),
          topQueries: (gscSnapshot.nonbrandQueries ?? gscSnapshot.queries ?? []).slice(0, 8),
        }
      : { status: "skipped" },
    recommendedInternalLinks: fallbackLinks,
    optimizationChecklist: {
      seo: "Title <= 68 chars with primary entity/query early; unique meta description 110-160 chars; non-cannibalizing /news/<slug> URL.",
      aeo: "Direct-answer lede (45-65 words) naming actor, mechanism, and numbers; 2-6 column comparison/evidence table; 2-3 specific technical Q&As.",
      geo: "Denominated primary-source measurements, explicit limits section, NewsArticle + FAQPage JSON-LD citation URLs, and 1:1 /news/<slug>.md twin.",
    },
  };

  const today = new Date().toISOString().slice(0, 10);
  const briefPath = resolve(BRIEFS_DIR, `${today}-${candidate.clusterId}.json`);
  writeFileSync(briefPath, `${JSON.stringify(brief, null, 2)}\n`, "utf8");
  return { brief, briefPath };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const kw = process.argv.slice(2).join(" ").trim() || "coding agent benchmarks";
  console.log(JSON.stringify({ headroom: checkAhrefsApiHeadroom(), lookup: lookupAhrefsKeyword(kw) }, null, 2));
}
