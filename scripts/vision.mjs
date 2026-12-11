#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * Canonical archive sync, local prompt discovery, compiler, and integrity checker
 * for vapor.town/vision.
 *
 * Usage:
 *   node --import tsx scripts/vision.mjs sync [--fetch] [--src-root <dir>]
 *   node --import tsx scripts/vision.mjs scan-prompts [--since <iso>] [--limit <n>]
 *   node --import tsx scripts/vision.mjs status
 *   node --import tsx scripts/vision.mjs build
 *   node --import tsx scripts/vision.mjs check
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileVisionDataset, renderVisionMarkdown } from "../packages/domain/src/vision.ts";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const VISION_DIR = resolve(ROOT, "vision");
const SOURCES_PATH = resolve(VISION_DIR, "sources.json");
const PROMPTS_PATH = resolve(VISION_DIR, "prompts.json");
const LINEAGE_PATH = resolve(VISION_DIR, "lineage.json");
const MANIFESTO_PATH = resolve(VISION_DIR, "manifesto.json");

const WEB_DATA_OUT = resolve(ROOT, "apps/web/src/data/vision.generated.json");
const PUBLIC_JSON_OUT = resolve(ROOT, "apps/web/public/vision.json");
const PUBLIC_MD_OUT = resolve(ROOT, "apps/web/public/vision.md");

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function optionValue(args, name) {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function git(cwd, args) {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function resolveRepoCheckout(repoId, srcRoot) {
  const aliases = repoId === ".github" ? ["hraness-github", ".github"] : [repoId];
  const candidates = [
    ...(repoId === "vaportown" ? [ROOT] : []),
    ...aliases.map((name) => resolve(srcRoot, name)),
  ];
  for (const dir of candidates) {
    if (existsSync(resolve(dir, ".git"))) {
      return dir;
    }
  }
  return null;
}

function resolveOriginMainSha(cwd) {
  for (const ref of ["origin/main", "main", "HEAD"]) {
    try {
      return git(cwd, ["rev-parse", "--verify", ref]);
    } catch {
      // Fall through to next ref candidate.
    }
  }
  return null;
}

function loadInputs() {
  const sourcesFile = readJson(SOURCES_PATH);
  const promptsFile = readJson(PROMPTS_PATH);
  const lineageFile = readJson(LINEAGE_PATH);
  const manifestoFile = readJson(MANIFESTO_PATH);
  return {
    sources: sourcesFile.sources ?? [],
    prompts: promptsFile.prompts ?? [],
    lineage: lineageFile.lineage ?? [],
    manifesto: manifestoFile,
  };
}

function cmdSync(args) {
  const shouldFetch = args.includes("--fetch");
  const srcRootArg = optionValue(args, "--src-root");
  const srcRoot = srcRootArg
    ? resolve(srcRootArg)
    : process.env.VAPOR_SRC_ROOT
      ? resolve(process.env.VAPOR_SRC_ROOT)
      : resolve(ROOT, "..");

  const sourcesFile = readJson(SOURCES_PATH);
  const fetchedRepos = new Set();
  let updatedCount = 0;

  const nextSources = sourcesFile.sources.map((source) => {
    const dir = resolveRepoCheckout(source.repo, srcRoot);
    if (!dir) {
      console.log(`  [skip] ${source.id} (${source.repo}): checkout not found under ${srcRoot}`);
      return source;
    }
    if (shouldFetch && !fetchedRepos.has(dir)) {
      git(dir, ["fetch", "origin", "main", "--quiet"]);
      fetchedRepos.add(dir);
    }
    const sha = resolveOriginMainSha(dir);
    if (!sha) return source;
    if (source.lastSeenSha !== sha) {
      updatedCount += 1;
      console.log(`  [sync] ${source.id} (${source.repo}): ${sha.slice(0, 7)}`);
    }
    return {
      ...source,
      lastSeenSha: sha,
    };
  });

  if (updatedCount > 0) {
    writeJson(SOURCES_PATH, {
      schemaVersion: 1,
      sources: nextSources,
    });
  }
  console.log(`Vision source sync complete (${nextSources.length} tracked artifacts, ${updatedCount} watermark updates).`);
}

const VISION_KEYWORDS_RE =
  /\b(vision|manifesto|licklider|engelbart|alan kay|smalltalk|hypercard|xanadu|ted nelson|malleable|tools for thought|symbiosis|personal computing|homebrew|cities|peer-to-peer|field|forum|mission|workflows|degrees of freedom|lineage|ecosystem|computer of the future)\b/gi;

const SKIP_PROMPT_RE =
  /^(?:# AGENTS\.md|<INSTRUCTIONS>|<user_instructions>|<developer_instructions>|<environment_context>|<environment_details>|<turn_aborted>|<local-command-|<command-name>|<system-reminder>|<task-notification>|\[Message\]|PR watch:|This session is being continued|The following is a summary|You are a subagent|Message Type:|Vapor:|Mission:|Continue the interrupted turn)/i;

function cmdScanPrompts(args) {
  const sinceIso = optionValue(args, "--since") ?? "2026-12-03T00:00:00Z";
  const limit = Number.parseInt(optionValue(args, "--limit") ?? "15", 10);
  const minMs = Date.parse(sinceIso);
  if (!Number.isFinite(minMs)) {
    throw new Error(`Invalid --since timestamp: ${sinceIso}`);
  }

  const { prompts: existingPrompts } = loadInputs();
  const knownSnippets = existingPrompts.map((p) =>
    p.verbatimQuote.replace(/\s+/g, " ").trim().slice(0, 80).toLowerCase(),
  );

  const home = homedir();
  const candidates = [];

  const stripImageBlocks = (input) => {
    let out = input;
    for (;;) {
      const start = out.indexOf("<image ");
      if (start === -1) break;
      const close = out.indexOf("</image>", start + 7);
      if (close === -1) break;
      out = out.slice(0, start) + out.slice(close + 8);
    }
    return out.trim();
  };

  const consider = (provider, sessionAlias, timestampIso, rawText) => {
    const clean = stripImageBlocks(rawText);
    if (!clean || SKIP_PROMPT_RE.test(clean)) return;
    const tsMs = Date.parse(timestampIso);
    if (!Number.isFinite(tsMs) || tsMs < minMs) return;
    const words = clean.split(/\s+/).length;
    if (words < 45) return;
    const matches = [...new Set((clean.match(VISION_KEYWORDS_RE) ?? []).map((m) => m.toLowerCase()))];
    if (matches.length < 3) return;
    const norm = clean.replace(/\s+/g, " ").toLowerCase();
    if (knownSnippets.some((s) => s.length >= 24 && norm.includes(s))) return;
    candidates.push({
      provider,
      sessionAlias,
      timestamp: timestampIso,
      timestampMs: tsMs,
      words,
      keywords: matches.sort(),
      preview: clean.replace(/\s+/g, " ").slice(0, 220),
    });
  };

  // 1. Compact Antigravity transcripts
  const brainDir = resolve(home, ".gemini/antigravity-cli/brain");
  if (existsSync(brainDir)) {
    for (const id of readdirSync(brainDir).sort()) {
      const tf = resolve(brainDir, id, ".system_generated/logs/transcript.jsonl");
      if (!existsSync(tf)) continue;
      const st = statSync(tf);
      if (st.mtimeMs < minMs || st.size > 15_000_000) continue;
      const lines = readFileSync(tf, "utf8").split("\n");
      let isSubagent = false;
      const localRows = [];
      for (const line of lines) {
        if (line.includes('"subagent"')) {
          try {
            if (String(JSON.parse(line).source).toLowerCase() === "subagent") {
              isSubagent = true;
              break;
            }
          } catch {
            // Ignore malformed line.
          }
        }
        if (!line.includes("USER_INPUT")) continue;
        try {
          const row = JSON.parse(line);
          if (String(row.type).toUpperCase() !== "USER_INPUT") continue;
          const rawContent =
            typeof row.content === "string"
              ? row.content
              : typeof row.content?.text === "string"
                ? row.content.text
                : "";
          if (/you are a subagent/i.test(rawContent)) {
            isSubagent = true;
            break;
          }
          const start = rawContent.indexOf("<USER_REQUEST>");
          const end = rawContent.indexOf("</USER_REQUEST>");
          const body =
            start >= 0 && end > start
              ? rawContent.slice(start + "<USER_REQUEST>".length, end)
              : rawContent;
          localRows.push([id.slice(0, 8), String(row.created_at ?? ""), body]);
        } catch {
          // Ignore partial line.
        }
      }
      if (!isSubagent) {
        for (const [alias, ts, body] of localRows) {
          consider("antigravity", alias, ts, body);
        }
      }
    }
  }

  // 2. Codex & Claude history ledgers
  for (const [provider, rel] of [
    ["codex", ".codex/history.jsonl"],
    ["claude", ".claude/history.jsonl"],
  ]) {
    const hp = resolve(home, rel);
    if (!existsSync(hp) || statSync(hp).size > 20_000_000) continue;
    for (const line of readFileSync(hp, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        const rawTs = row.ts ?? row.timestamp ?? 0;
        const tsIso =
          typeof rawTs === "number"
            ? new Date(rawTs > 1e12 ? rawTs : rawTs * 1000).toISOString()
            : String(rawTs);
        const text = String(row.text ?? row.display ?? row.prompt ?? "");
        const sid = String(row.session_id ?? row.sessionId ?? "local").slice(0, 8);
        consider(provider, `${provider}:${sid}`, tsIso, text);
      } catch {
        // Ignore partial line.
      }
    }
  }

  candidates.sort((a, b) => b.keywords.length - a.keywords.length || b.timestampMs - a.timestampMs);
  const top = candidates.slice(0, Math.max(1, limit));
  console.log(
    `Scanned local prompt stores since ${sinceIso}: ${existingPrompts.length} curated in vision/prompts.json, ${candidates.length} uncurated vision-keyword candidates found.`,
  );
  for (const c of top) {
    console.log(
      `  ${c.timestamp.slice(0, 16)} | ${c.provider.padEnd(11)} | ${String(c.words).padStart(4)}w | [${c.keywords.slice(0, 5).join(", ")}]\n    ${c.preview}`,
    );
  }
}

function cmdStatus() {
  const { sources, prompts, lineage, manifesto } = loadInputs();
  const { dataset, errors } = compileVisionDataset(manifesto, prompts, sources, lineage);
  console.log(
    `Vision Archive Status: ${dataset.stats.totalTheses} theses, ${dataset.stats.totalPrompts} curated prompts (${dataset.stats.totalPromptWords} words), ${dataset.stats.totalSources} repo sources across ${dataset.stats.totalRepos} repos, ${dataset.stats.totalLineageNodes} lineage milestones.`,
  );
  console.log(
    `Standing Missions: ${dataset.missionSubstrate.map((m) => `${m.missionId} (${m.targetRoute})`).join(", ")}`,
  );
  if (errors.length > 0) {
    console.log(`Validation issues (${errors.length}):`);
    for (const err of errors) console.log(`  - ${err}`);
  } else {
    console.log("Integrity: OK (0 errors).");
  }
}

function cmdBuild() {
  const { sources, prompts, lineage, manifesto } = loadInputs();
  const { dataset, errors } = compileVisionDataset(manifesto, prompts, sources, lineage);
  if (errors.length > 0) {
    console.error(`vision:build FAILED (${errors.length} error${errors.length === 1 ? "" : "s"}):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  const jsonPayload = `${JSON.stringify(dataset, null, 2)}\n`;
  const mdPayload = renderVisionMarkdown(dataset, "https://vapor.town");

  mkdirSync(dirname(WEB_DATA_OUT), { recursive: true });
  mkdirSync(dirname(PUBLIC_JSON_OUT), { recursive: true });
  writeFileSync(WEB_DATA_OUT, jsonPayload, "utf8");
  writeFileSync(PUBLIC_JSON_OUT, jsonPayload, "utf8");
  writeFileSync(PUBLIC_MD_OUT, mdPayload, "utf8");

  console.log(
    `vision:build OK (${dataset.stats.totalTheses} theses, ${dataset.stats.totalPrompts} prompts, ${dataset.stats.totalSources} sources, ${dataset.stats.totalLineageNodes} lineage nodes).`,
  );
}

function cmdCheck() {
  const { sources, prompts, lineage, manifesto } = loadInputs();
  const { dataset, errors } = compileVisionDataset(manifesto, prompts, sources, lineage);
  const checkErrors = [...errors];

  const expectedJson = `${JSON.stringify(dataset, null, 2)}\n`;
  const expectedMd = renderVisionMarkdown(dataset, "https://vapor.town");

  for (const [label, filePath, expected] of [
    ["apps/web/src/data/vision.generated.json", WEB_DATA_OUT, expectedJson],
    ["apps/web/public/vision.json", PUBLIC_JSON_OUT, expectedJson],
    ["apps/web/public/vision.md", PUBLIC_MD_OUT, expectedMd],
  ]) {
    if (!existsSync(filePath)) {
      checkErrors.push(`Missing generated artifact ${label} (run npm run vision:build).`);
    } else if (readFileSync(filePath, "utf8") !== expected) {
      checkErrors.push(`Stale generated artifact ${label} (run npm run vision:build).`);
    }
  }

  if (checkErrors.length > 0) {
    console.error(`vision:check FAILED (${checkErrors.length} issue${checkErrors.length === 1 ? "" : "s"}):`);
    for (const err of checkErrors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(
    `vision:check OK (${dataset.stats.totalTheses} theses, ${dataset.stats.totalPrompts} prompts, ${dataset.stats.totalSources} sources, artifacts fresh).`,
  );
}

const [, , command = "status", ...rest] = process.argv;
switch (command) {
  case "sync":
    cmdSync(rest);
    break;
  case "scan-prompts":
    cmdScanPrompts(rest);
    break;
  case "status":
    cmdStatus();
    break;
  case "build":
    cmdBuild();
    break;
  case "check":
    cmdCheck();
    break;
  default:
    console.error(`Unknown command "${command}". Expected: sync | scan-prompts | status | build | check`);
    process.exit(1);
}
