// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A read-only queue for human review. A lead is not evidence that a claim is wrong.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { resolveVlintDocSlug } from "../apps/web/src/data/vlint-nav.ts";

const scopes = ["current", "history", "alias", "feed", "reference"];
const priorities = ["high", "medium", "low"];
const usage = `npm run content:leads -- [--candidate [--pinned]] [--json] [--route <path>] [--limit N] [--all]

Look for unwatched passages in the last verified index. Use --candidate to read
the latest build. Add --pinned to compare it with the exact source revisions.
Use --all to include history, aliases, feeds, and reference material.

npm run --silent content:leads -- --candidate --pinned --route /docs/cloud-relay --json`;
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export function parseOptions(args) {
  const { values } = parseArgs({ args, options: {
    candidate: { type: "boolean" }, pinned: { type: "boolean" },
    json: { type: "boolean" }, all: { type: "boolean" }, route: { type: "string" }, limit: { type: "string" },
  } });
  if (values.pinned && !values.candidate) throw new Error("Use --pinned with --candidate.");
  if (values.limit !== undefined && (!/^[1-9]\d*$/.test(values.limit) || !Number.isSafeInteger(Number(values.limit)))) {
    throw new Error("Choose a positive integer for --limit.");
  }
  if (values.route !== undefined && !values.route.trim()) throw new Error("Supply a path for --route.");
  return { ...values, limit: values.limit === undefined ? undefined : Number(values.limit) };
}

export function readPassages(data) {
  if (!data.trim()) throw new Error("The passage inventory is empty. Run npm run content:review.");
  const strings = list => Array.isArray(list) && list.every(item => typeof item === "string" && item.length);
  const position = n => Number.isSafeInteger(n) && n > 0;
  return data.trimEnd().split(/\r?\n/).map((text, i) => {
    let row;
    try { row = JSON.parse(text); } catch { /* Include the inventory position below. */ }
    if (!row || typeof row.document !== "string" || !row.document || typeof row.text !== "string" ||
        !row.text || !strings(row.watches) || !strings(row.signals) || !position(row.line) || !position(row.extractedLine)) {
      throw new Error("Invalid passages.jsonl record on line " + (i + 1));
    }
    return row;
  });
}

export function routeOf(doc) {
  return "/" + doc.replace(/(?:^|\/)index\.html$|^index\.md$|\.(?:md|html)$/g, "");
}

export function scopeOf(doc) {
  if (doc === "news.json" || /\.xml$|(?:^|\/)llms(?:-full)?\.txt$/.test(doc)) return "feed";
  const route = routeOf(doc);
  if (/^\/(?:blog|buildlog|prompts)(?:\/|$)|^\/forum\//.test(route)) return "history";
  const slug = /^\/vlint\/docs\/([^/]+)$/.exec(route)?.[1];
  if (/^\/(?:ra|music\/legacy)(?:\/|$)/.test(route) || (slug && resolveVlintDocSlug(slug) !== slug)) return "alias";
  if (/^\/(?:vocab|music-assets|fonts|lab|404)(?:\/|$)/.test(route)) return "reference";
  return "current";
}

// The inventory recognizes broad prices, versions, and procedures. Add narrow
// cues for claims that lack a number, such as a default or a trial condition.
const cues = {
  removal: /\b(?:rm\s+(?:--recursive\b|-[a-zA-Z]*[rR][a-zA-Z]*\b)|(?:brew|npm|vapor daemon)\s+uninstall\b)/,
  access: /\b(?:free trial|trial eligibility|grace period|renewal payment|cancel during the trial|paid subscription|requires? Vapor Pro|renews? automatically)\b/i,
  privacy: /(?:\b(?:VAPOR_TELEMETRY_DISABLED|DO_NOT_TRACK|(?:stores?|retains?|deletes?|collects?|sends?) (?:your |no |the )?(?:prompts?|transcripts?|usage data)|telemetry.*(?:default|disable|turn off)|opt[- ](?:in|out).{0,35}telemetry)|--include-text)\b/i,
  command: /\b(?:vapor(?:-browser)? --[a-z-]+|trail (?:forecast|baseline|badge|list|turns|--version)|vlint (?:map|walk|doctor)|cumulus (?:record|chunks|candidates|--version))\b/,
  fuel: /\b(?:one|[\d,]+) (?:micro)?fuel (?:=|is\b|represents\b)/i,
};

// Look for the decision and its object together. A model name, the word
// "only", or a reference to an account is weak evidence on its own.
const conditions = Object.entries({
  selection: [
    /\b(?:chooses|selects|picks|prefers|requests|uses) (?:(?:the|its) )?(?:highest|lowest|latest|newest|first|last|maximum|minimum|most recent)\b[^.!?\n]{0,36}\b(?:model|effort|provider|tier|profile|engine)\b/i,
  ],
  default: [/\b(?:enabled|disabled|on|off|allowed|blocked|required) by default\b/i],
  handling: [
    /\b(?:never|does not|doesn['’]t|cannot|can['’]t|will not|won['’]t)\b[^.!?\n]{0,44}\b(?:upload|send|contact|transmit)s?\b[^.,!?\n]{0,34}\b(?:files?|text|data|inputs?|prompts?|provider|server|service|network|cloud)\b/i,
    /\b(?:reads|uses|checks|processes|scans) (?:only (?:the )?pasted \w+|pasted \w+ only)\b/i,
    /(?<!\b(?:what|which|whether|where) )\b(?:runs|processed|read|stored|saved|stays?|remains?) (?:entirely )?(?:locally|on (?:this|your) (?:device|machine)|in (?:your|this) browser)\b/i,
  ],
  storage: [
    /\b(?:replace|overwrite|erase|merge|reset)s? (?:my|your|existing|saved|local)\b[^.!?\n]{0,20}\b(?:settings|preferences|files|data|history)\b/i,
    /\bkeep (?:my|your) (?:settings|preferences)\b[^.!?\n]{0,60}\b(?:import|file|replace)\b/i,
  ],
  requirement: [
    /\b(?:offer|support|work|run|execute)s?\b[^.!?\n]{0,48}\bwithout (?:an? )?(?:account|subscription|model|sign-in|login|connection)\b/i,
    /\b(?:cannot|can['’]t|must not)\b[^.!?\n]{0,48}\b(?:sign[ -]in|login|same (?:persistent )?profile)\b/i,
  ],
  allowance: [
    /\b(?:plan|subscription|tier)s?\b[^.!?\n]{0,32}\b(?:include|offer|grant|provide|buy|give)s?\b[^.!?\n]{0,32}\b(?:allowance|quota|credit)s?\b/i,
    /\b(?:increase|raise|reduce|double)s?\b[^.!?\n]{0,32}\b(?:allowance|quota|limit)s?\b/i,
  ],
});

const question = /\?\s*\**$/;
function operatingCondition(text) {
  // The Markdown extractor can place the title after the fence language.
  const title = text.replace(/^\x60{3}\w* /, "");
  if (question.test(title) || /^(?:#{1,6} |[-*] \[|\/\/|\/\*|<)/.test(title)) return;
  if (/^(?:install|migrate|upgrade|uninstall|reset) (?:on|for|in|to) [^.!?\n]{1,50}\bonly\b|\bonly (?:for|in|on) [^.!?\n]{0,44}\b(?:prefix|installation|host|machine)\b/i.test(title)) return "setup";
  if (title !== text) return;
  return conditions.find(([, rules]) => rules.some(rule => rule.test(text)))?.[0];
}

const actions = {
  removal: "Check what gets removed and how to recover",
  policy: "Check the stated scope of the removal policy",
  release: "Compare the release and platform requirements",
  command: "Check the example against CLI help",
  access: "Check eligibility and renewal terms",
  privacy: "Verify the default and the opt-out",
  price: "Check the amount, units, and date",
  license: "Check the license and its scope",
  selection: "Check selection order and exceptions",
  default: "Verify the default setting",
  handling: "Check what data leaves the device",
  storage: "Check which saved data the operation changes",
  requirement: "Verify prerequisites and access limits",
  allowance: "Check which plans include this allowance",
  setup: "Check where this instruction applies",
  wording: "Check the scope and date",
};

function classify(text, signals, condition) {
  const has = s => signals.includes(s);
  // The broad version heuristic also matches parts of IPv4 addresses.
  const version = has("version") && /(?<![\d.])\bv?\d+\.\d+\.\d+\b(?!\.\d)/.test(text);
  // An example can describe a rule such as Bash(rm -rf /*). Keep it
  // prominent, but direct reviewers to the rule. If there is a second
  // command outside the rule, the removal takes precedence.
  const outside = has("removal") ? text.replace(/\bBash\(rm\s+[^()]*\)|\brm -rf or\b/g, " ") : "";
  const topic = has("removal") ? (cues.removal.test(outside) ? "removal" : "policy") : version ? "release" : has("access") ? "access" : has("privacy") ? "privacy"
    : condition ? condition
    : has("command") || has("procedure") ? "command" : has("license") ? "license"
    : has("fuel") || has("amount") ? "price" : has("compatibility") ? "release" : "wording";
  const navigation = /^(?:- \[|\x60{3}|#{1,6} |[-*] (?:URL|Markdown): )/.test(text);
  const precise = version || has("command") || has("access") || has("privacy") || has("fuel") || has("license")
    || (has("procedure") && /--[\w-]+|\b(?:install|update|upgrade)\b/.test(text))
    || /\$\d[\d,.]*(?:\s*\/|\s+per\b)|\bmacOS \d+/.test(text);
  // A platform name in a link or a percentage in a style is a weak lead.
  // Keep precise signals ahead of this fallback, even in questions.
  const weak = question.test(text) || /^(?:[-*] \*\*(?:[\w-]+ )?(?:URL|Markdown):\*\* |:root\b|(?:--)?[a-z][\w-]*:[^;]*;$)/i.test(text);
  const priority = has("removal") || condition ? "high"
    : navigation || topic === "wording" ? "low" : precise ? "high" : weak ? "low" : "medium";
  return { priority, action: actions[topic] };
}

/**
 * @param {{document:string, text:string, line:number, extractedLine:number, signals:string[], watches:string[]}[]} rows
 * @param {{route?:string, all?:boolean, limit?:number}} [options]
 */
export function collectLeads(rows, { route, all = false, limit } = {}) {
  const path = route?.replace(/^\/?/, "/").replace(/\/$/, "") || "/";
  const exact = /\.(?:html|md|txt|xml)$/.test(path);
  const counts = Object.fromEntries(scopes.map(scope => [scope, 0]));
  const groups = new Map();
  let indexed = 0, unwatched = 0, added = 0, matched = 0;
  for (const { document, text, line, extractedLine, signals, watches } of rows) {
    if (route && path !== (exact ? "/" + document : routeOf(document))) continue;
    indexed++;
    if (watches.length) continue;
    const extra = Object.keys(cues).filter(key => cues[key].test(text));
    const condition = operatingCondition(text);
    if (condition) extra.push(condition);
    if (!signals.length && !extra.length) continue;
    if (signals.length) unwatched++;
    else added++;
    const scope = scopeOf(document);
    counts[scope]++;
    if (!all && !route && scope !== "current") continue;
    matched++;
    // Filter each occurrence before grouping. The same wording may have a
    // watch in a guide but lack one in a template or metadata description.
    const key = scope + "\0" + text;
    if (!groups.has(key)) groups.set(key, { scope, text, condition, signals: new Set(extra), locations: [] });
    const group = groups.get(key);
    for (const signal of signals) group.signals.add(signal);
    group.locations.push({ document, extractedLine, line });
  }
  if (route && !indexed) throw new Error("No indexed route matches " + route);
  const ranked = [...groups.values()].map(({ scope, text, condition, signals, locations }) => {
    const tags = [...signals].sort();
    locations.sort((a, b) => compare(a.document, b.document) || a.extractedLine - b.extractedLine || a.line - b.line);
    return { scope, ...classify(text, tags, condition), signals: tags, text, locations };
  });
  // Surface the best lead for each review action before another from the same
  // queue. A long price comparison should not crowd a release out of the list.
  ranked.sort((a, b) => b.signals.length - a.signals.length
    || b.locations.length - a.locations.length || compare(a.text, b.text));
  const depth = new Map();
  const queues = Map.groupBy(ranked, g => [g.scope, g.priority, g.action].join("/"));
  for (const queue of queues.values()) {
    // A run of version numbers in News can hide an install instruction.
    // Alternate within each action. A passage shared with a guide goes with the guide.
    const byNews = Map.groupBy(queue, g => g.scope === "current"
      && g.locations.every(({ document }) => /^\/news(?:\/|$)/.test(routeOf(document))));
    const product = byNews.get(false) ?? [], news = byNews.get(true) ?? [];
    let rank = 0;
    for (let i = 0; i < Math.max(product.length, news.length); i++) {
      if (product[i]) depth.set(product[i], rank++);
      if (news[i]) depth.set(news[i], rank++);
    }
  }
  ranked.sort((a, b) => scopes.indexOf(a.scope) - scopes.indexOf(b.scope)
    || priorities.indexOf(a.priority) - priorities.indexOf(b.priority) || depth.get(a) - depth.get(b));
  const result = ranked.slice(0, limit);
  return { summary: { indexed, unwatched, added, counts, matched, groups: ranked.length, shown: result.length }, groups: result };
}

function plain(text) {
  return text.replace(/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu, " ");
}

/** @param {ReturnType<typeof collectLeads> & {pending?: string[]}} report */
export function formatLeads({ summary, groups, pending }) {
  const lines = [
    `Review leads · ${summary.shown} of ${summary.groups} groups · ${summary.matched} unwatched passages`,
    scopes.map(key => key + " " + summary.counts[key]).join(" · "),
  ];
  if (pending) lines.unshift(`Candidate build · ${pending.length} claims need review across the site`);
  for (const { scope, priority, action, text, locations } of groups) {
    const first = locations[0];
    const more = locations.length > 1 ? " +" + (locations.length - 1) : "";
    const excerpt = text.length > 185 ? text.slice(0, 184) + "…" : text;
    lines.push("", `${priority} · ${action} · ${scope} · ${first.document}:${first.extractedLine}${more}`, "  " + excerpt);
  }
  lines.push("", "Use --json for full passages and locations. Use --all or --route <path> for other scopes.");
  return lines.map(plain).join("\n");
}

async function loadPassages({ candidate, pinned }) {
  if (!candidate) {
    const file = new URL("../apps/web/dist/cumulus/passages.jsonl", import.meta.url);
    return { rows: readPassages(readFileSync(file, "utf8")) };
  }
  const { candidatePassages, localSources } = await import("./content-review.mjs");
  const binary = process.env.CUMULUS_BIN ? resolve(process.env.CUMULUS_BIN) : "cumulus";
  if (!pinned) return candidatePassages(binary, await localSources());
  const { withPinnedSources } = await import("./content-pins.mjs");
  return withPinnedSources(binary, (repos) => candidatePassages(binary, repos));
}

if (import.meta.main && process.argv.length === 3 && ["-h", "--help"].includes(process.argv[2])) {
  console.log(usage);
} else if (import.meta.main) {
  try {
    const options = parseOptions(process.argv.slice(2));
    const { rows, pending } = await loadPassages(options);
    const report = collectLeads(rows, { ...options, limit: options.limit ?? (options.json || options.all ? undefined : 12) });
    if (pending) report.pending = pending;
    console.log(options.json ? JSON.stringify(report, null, 2) : formatLeads(report));
  } catch (error) {
    console.error(plain(error.message));
    console.error(usage);
    process.exitCode = 2;
  }
}
