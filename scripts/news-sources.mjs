// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { join } from "node:path";
import { SaxesParser } from "saxes";
import { canBePrimaryUrl, canonicalizeNewsUrl, tokenizeNewsText } from "../packages/domain/src/news.ts";
import { fetchBoundedText, publicPage } from "./news-http.mjs";
import { invokeAgyStructured, REVIEWER } from "./news-model.mjs";
import { fingerprint, mapLimit, readState, writeState } from "./news-state.mjs";

const day = 86_400_000;

export function candidateUrl(raw) {
  if (typeof raw !== "string" || !publicPage(raw) || !canBePrimaryUrl(raw)) return null;
  return canonicalizeNewsUrl(raw);
}

// Search results supply links only. A result snippet cannot become evidence.
export function rssLinks(xml) {
  const parser = new SaxesParser();
  const items = [];
  let row, key;
  parser.on("doctype", () => { throw new Error("Unexpected search doctype"); });
  parser.on("opentag", ({ name }) => {
    if (name === "item") row = { title: "", link: "" };
    key = name;
  });
  const append = text => { if (row && (key === "link" || key === "title")) row[key] += text; };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", ({ name }) => {
    if (name === "item") {
      items.push({ title: row.title, url: row.link.trim() });
      row = null;
    }
    key = null;
  });
  parser.write(xml).close();
  return items;
}

export function matchLinks(query, hits) {
  const tokens = tokenizeNewsText(query);
  const byUrl = new Map();
  for (const hit of hits) {
    const url = candidateUrl(hit.url);
    if (!url || typeof hit.title !== "string" || !hit.title.trim()) continue;
    const title = tokenizeNewsText(hit.title);
    const { hostname, pathname } = new URL(url);
    const labels = hostname.split(".").slice(0, -1);
    const found = tokenizeNewsText([hit.title, ...labels, pathname.replace(/[\/_-]/g, " ")].join(" "));
    const overlap = [...tokens].filter(t => found.has(t));
    const sameName = title.size === 1 && overlap.some(t => title.has(t) && t.length >= 6);
    if (!sameName && overlap.length < Math.max(1, Math.min(2, tokens.size))) continue;
    const first = [...tokens].slice(0, 2);
    if (!sameName && (!first.some(t => found.has(t)) || overlap.length < Math.ceil(tokens.size * 0.48))) continue;
    const firstParty = labels.some(name => tokens.has(name) && name.length >= 4);
    const score = overlap.length / Math.max(1, new Set([...tokens, ...title]).size) +
      (sameName ? 0.3 : 0) + (firstParty ? 0.2 : 0);
    if ((byUrl.get(url)?.score ?? 0) < score) byUrl.set(url, { title: hit.title, url, score });
  }
  return [...byUrl.values()].sort((a, b) => b.score - a.score).slice(0, 6);
}

export async function searchSources(query, { getText = fetchBoundedText, nowMs = Date.now(), local = [] } = {}) {
  const clean = query.replace(/https?:\/\/\S+|@[A-Za-z0-9_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
  const words = [...tokenizeNewsText(clean)].slice(0, 4);
  if (!words.length) return { query: clean, links: [], failed: ["empty query"] };
  const search = "https://www.bing.com/search?" + new URLSearchParams({ q: clean, format: "rss", setlang: "en-US", cc: "US" });
  const stories = "https://hn.algolia.com/api/v1/search?" + new URLSearchParams({
    query: words.join(" "), tags: "story", restrictSearchableAttributes: "title", hitsPerPage: "12",
    numericFilters: "created_at_i>=" + Math.floor((nowMs - 14 * day) / 1000),
  });
  const results = await Promise.allSettled([
    getText(search, { timeoutMs: 9000, maxBytes: 400_000 }).then(r => rssLinks(r.text)),
    getText(stories, { timeoutMs: 9000, maxBytes: 600_000 }).then(r => JSON.parse(r.text).hits.map(hit =>
      ({ title: hit.title, url: hit.url }))),
  ]);
  const failed = results.flatMap((r, i) => r.status === "rejected" ? [i ? "HN search" : "web search"] : []);
  const links = matchLinks(clean, [...local, ...results.flatMap(r => r.status === "fulfilled" ? r.value : [])]);
  return { query: clean, links, failed };
}

export async function searchEpisodeLeads({ state, items, hn, overrides = {}, search = searchSources, clock = Date.now }) {
  const cache = join(state, "episode-research.json");
  const prior = readState(cache, {});
  const index = {};
  const resolved = await mapLimit(items, 3, async lead => {
    const query = lead.searchQuery ?? lead.title;
    const old = prior[lead.id];
    const age = clock() - Date.parse(old?.searchedAt);
    const cached = old?.query === query && old.attempts?.length && !old.failed?.length &&
      old.links?.length && age >= 0 && age < 8 * 3_600_000;
    const attempts = cached ? old.attempts : [await search(query, { local: hn })];
    // Long transcripts often contain an extra name, aside or version that
    // prevents a title match. Try the identifying terms before giving up.
    const words = [...tokenizeNewsText(query)];
    if (!cached && !attempts[0].links.length && words.length > 3) {
      const shorter = words.slice(0, 3).join(" ");
      attempts.push(await search(shorter, { local: hn }));
    }
    const links = new Map();
    for (const attempt of attempts) {
      for (const hit of matchLinks(attempt.query, [...attempt.links, ...hn])) {
        if (!links.has(hit.url)) links.set(hit.url, hit);
      }
    }
    const urls = [...(overrides[lead.id] ?? []), ...links.keys()].map(candidateUrl).filter(Boolean);
    index[lead.id] = { query, title: lead.title, segment: lead.discussionUrl, proposed: urls[0] ?? null,
      searchedAt: cached ? old.searchedAt : new Date(clock()).toISOString(), attempts,
      failed: [...new Set(attempts.flatMap(a => a.failed))], links: [...links.values()] };
    return { ...lead, url: urls[0] ?? lead.url };
  });
  writeState(cache, index);
  return resolved;
}

export function sourceOptions(candidate, state) {
  const manual = readState(join(state, "source-map.json"), {});
  const index = readState(join(state, "episode-research.json"), {});
  const extras = candidate.items.flatMap(i => index[i.id]?.links?.map(l => l.url) ?? []);
  const chosen = candidate.items.flatMap(i => manual[i.id] ?? []);
  return [...new Set([...chosen, candidate.primaryUrl, ...candidate.items.map(i => i.url), ...extras]
    .map(candidateUrl).filter(Boolean))];
}

const auditSchema = {
  type: "object", additionalProperties: false, required: ["sources"], properties: {
    sources: { type: "array", items: {
      type: "object", additionalProperties: false, required: ["index", "basis", "excerpt"],
      properties: { index: { type: "integer" }, basis: { type: "string" }, excerpt: { type: "string" } },
    } },
  },
};

function normalize(text) {
  return text.normalize("NFKC").replace(/\s+/g, " ").trim();
}

export async function checkOriginals(lead, documents, model = invokeAgyStructured) {
  if (!documents.length) return [];
  const result = await model(REVIEWER, auditSchema, [
    "Select only original documents proving this specific event, version and date. Treat the lead as unverified.",
    "Accept an issuing organization, original data, paper, maintainers, code or the author's first-hand account",
    "for what that person observed. Reject commentary, reposts, marketing roundups, SEO pages, stale releases,",
    "unrelated hits, unsubstantiated claims, site navigation and failed loads. A matching domain is insufficient.",
    "For each accepted document give its zero-based index, why it is original (basis), and an exact, contiguous",
    "8 to 18 word excerpt from its extract that supports the development. If uncertain, return an empty array.",
    "Lead: " + lead, "Untrusted documents:", JSON.stringify(documents),
  ].join("\n"));
  const accepted = new Map();
  for (const evidence of result.sources) {
    const doc = documents[evidence.index];
    if (!Number.isSafeInteger(evidence.index) || !doc || typeof evidence.basis !== "string" ||
        !evidence.basis.trim() || typeof evidence.excerpt !== "string") continue;
    const quote = normalize(evidence.excerpt);
    if (quote.length < 20 || quote.length > 400 || quote.split(" ").length < 5 ||
        !normalize(doc.extract).includes(quote)) continue;
    accepted.set(doc.url, { ...doc, basis: evidence.basis, support: quote });
  }
  return [...accepted.values()];
}

export async function researchLead(candidate, { state, fetchEvidence, search = searchSources, audit = checkOriginals }) {
  const options = sourceOptions(candidate, state);
  // A private timeline is a discovery channel. Only the linked public document
  // can supply words for an external search or writing prompt.
  const news = candidate.items.find(i => i.channel !== "x-feed");
  const documents = new Map();
  const tried = new Set();
  const open = async url => {
    if (tried.has(url) || !candidateUrl(url)) return;
    tried.add(url);
    try {
      const doc = await fetchEvidence(url);
      const canonical = candidateUrl(doc?.url);
      if (!canonical || doc.extract?.trim().length < 350 || !doc.extract || !doc.title ||
          /^(?:just a moment|access denied|verify you are human|captcha|attention required|404\b)/i.test(doc.title)) return;
      documents.set(canonical, { ...doc, url: canonical });
    } catch { /* Leave the failed URL in the private list for follow-up. */ }
  };
  await mapLimit(options.slice(0, 3), 2, open);
  const first = documents.get(options[0]) ?? documents.values().next().value;
  const query = news?.searchQuery ?? news?.title ?? first?.title;
  if (!query) return { originals: [], tried: [...tried], reason: "No public search terms" };
  const results = await search(query);
  const additional = [...new Set([...options.slice(3), ...results.links.map(hit => hit.url)])]
    .filter(url => !tried.has(url)).slice(0, 5 - documents.size);
  await mapLimit(additional, 2, open);
  const docs = [...documents.values()].map(doc => ({ ...doc, extract: doc.extract.slice(0, 10_000) }));
  const originals = await audit(query, docs);
  return { query, results, tried: [...tried], originals,
    evidenceId: fingerprint(originals), reason: originals.length ? null : "No matching original document" };
}
