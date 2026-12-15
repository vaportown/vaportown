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
export function rssLinks(xml, publisher) {
  const parser = new SaxesParser();
  const items = [];
  let row, key;
  parser.on("doctype", () => { throw new Error("Unexpected search doctype"); });
  parser.on("opentag", ({ name, attributes }) => {
    if (name === "item" || name === "entry") row = { title: "", link: "" };
    if (row && name === "link" && attributes.href && (!attributes.rel || attributes.rel === "alternate")) {
      row.link = attributes.href;
    }
    key = name;
  });
  const append = text => {
    if (row && ["title", "link", "pubDate", "published", "updated", "description", "summary", "content"].includes(key)) {
      row[key] = ((row[key] ?? "") + text).slice(0, 2048);
    }
  };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", ({ name }) => {
    if (name === "item" || name === "entry") {
      const hit = { title: row.title.trim(), url: row.link.trim() };
      if (publisher) {
        const published = Date.parse(row.pubDate || row.published || row.updated);
        const teaser = row.description || row.summary || row.content || "";
        hit.teaser = teaser.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 480);
        hit.publisher = publisher;
        if (Number.isFinite(published)) hit.indexedDate = new Date(published).toISOString();
      }
      items.push(hit);
      row = null;
    }
    key = null;
  });
  parser.write(xml).close();
  return items;
}

// Publisher feeds often have the release before general web search has
// indexed it. They are link indexes only. Verify the destination as usual.
export async function publisherLinks(feeds, leads, { getText = fetchBoundedText, nowMs = Date.now() } = {}) {
  const names = new Set(leads.flatMap(i => (i.title + " " + i.searchQuery).toLowerCase().match(/[a-z0-9]+/g) ?? []));
  const relevant = feeds.filter(f => f.terms.some(t => names.has(t.toLowerCase())));
  const results = await mapLimit(relevant, 3, async feed => {
    try {
      const { text, finalUrl } = await getText(feed.url, { timeoutMs: 12000, maxBytes: 3_000_000 });
      const host = new URL(finalUrl ?? feed.url).hostname.replace(/^www\./, "");
      const links = rssLinks(text, feed.name).filter(hit => {
        const url = candidateUrl(hit.url);
        const age = nowMs - Date.parse(hit.indexedDate);
        return url && new URL(url).hostname === host && age >= 0 && age <= 14 * day;
      });
      return { links };
    } catch {
      return { links: [], failed: feed.name };
    }
  });
  return { links: results.flatMap(r => r.links), unavailable: results.map(r => r.failed).filter(Boolean) };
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
    if (/^\/(?:about|login|signup|contact|home|search)?\/?$/i.test(pathname)) continue;
    const path = pathname.replace(/[\/_-]/g, " ");
    const headline = tokenizeNewsText(hit.title + " " + path);
    const source = tokenizeNewsText([hit.publisher ?? "", ...labels].join(" "));
    const found = tokenizeNewsText([hit.title, hit.teaser ?? "", ...source, path].join(" "));
    const overlap = [...tokens].filter(t => found.has(t));
    const firstParty = [...source].some(name => tokens.has(name) && name.length >= 4);
    const words = [...tokens];
    const named = overlap.filter(t => headline.has(t) && !source.has(t));
    // A shared publisher or generic product mention in a teaser isn't enough.
    if (hit.publisher && ((!source.has(words[0]) && !headline.has(words[0])) ||
        (!named.some(t => words.slice(0, 2).includes(t)) && named.length < 2))) continue;
    const recent = hit.publisher && hit.indexedDate && firstParty && overlap.length >= 3;
    if (overlap.length < Math.max(1, Math.min(2, tokens.size))) continue;
    const first = [...tokens].slice(0, 2);
    if (!recent && (!first.some(t => found.has(t)) || overlap.length < Math.ceil(tokens.size * 0.48))) continue;
    const score = (overlap.length + named.length) / Math.max(1, new Set([...tokens, ...title]).size) +
      (recent ? 0.55 : 0) + (firstParty ? 0.2 : 0);
    if ((byUrl.get(url)?.score ?? 0) < score) byUrl.set(url, { title: hit.title, url, score,
      ...(hit.indexedDate ? { indexedDate: hit.indexedDate, publisher: hit.publisher } : {}) });
  }
  return [...byUrl.values()].sort((a, b) => b.score - a.score).slice(0, 6);
}

// Keep weaker hits for a reader to investigate. A shortened search can
// find just the organization or an earlier release of the same product.
function proposedDocument(query, hit, now) {
  const { pathname, hostname } = new URL(hit.url);
  const date = /\/(20\d\d)\/(\d\d)\/(\d\d)(?:\/|$)/.exec(pathname);
  const published = Date.parse(hit.indexedDate ?? (date && date.slice(1).join("-")));
  if (Number.isFinite(published) && (published > now || published < now - 7 * day)) return false;
  const words = [...tokenizeNewsText(query)];
  const title = tokenizeNewsText(hit.title + " " + pathname.replace(/[\/_-]/g, " "));
  const names = tokenizeNewsText((hit.publisher ?? "") + " " + hostname.split(".").slice(0, -1).join(" "));
  const matched = words.filter(word => title.has(word) || names.has(word));
  // Recency can relax a title match only for the named publisher. A
  // different issuer may use the same two words for an unrelated product.
  if (hit.indexedDate && names.has(words[0]) && matched.length >= 2 &&
      words.slice(0, 2).some(word => title.has(word) && !names.has(word))) return true;
  return matched.length >= Math.max(Math.min(3, words.length), Math.ceil(words.length / 2));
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

export async function searchEpisodeLeads({ state, items, hn, publishers = [], overrides = {},
  search = searchSources, clock = Date.now, progress = () => {} }) {
  const cache = join(state, "episode-research.json");
  const prior = readState(cache, {});
  const index = {};
  const resolved = await mapLimit(items, 3, async lead => {
    const query = lead.searchQuery ?? lead.title;
    const old = prior[lead.id];
    const age = clock() - Date.parse(old?.searchedAt);
    const cached = old?.query === query && old.attempts?.length && !old.failed?.length &&
      age >= 0 && age < (old.links?.length ? 8 : 2) * 3_600_000;
    const attempts = cached ? old.attempts : [await search(query, { local: hn })];
    // Long transcripts often contain an extra name, aside or version that
    // prevents a title match. Try the identifying terms before giving up.
    const words = [...tokenizeNewsText(query)];
    if (!cached && (!attempts[0].links.length || attempts[0].failed.length) && words.length > 3) {
      const shorter = words.slice(0, 3).join(" ");
      attempts.push(await search(shorter, { local: hn }));
    }
    const links = new Map(matchLinks(query, publishers).map(hit => [hit.url, hit]));
    for (const attempt of attempts) {
      for (const hit of matchLinks(attempt.query, [...publishers, ...attempt.links, ...hn])) {
        if (!links.has(hit.url)) links.set(hit.url, hit);
      }
    }
    const likely = [...links.values()].filter(hit => proposedDocument(query, hit, clock()));
    const urls = [...(overrides[lead.id] ?? []), ...likely.map(hit => hit.url)].map(candidateUrl).filter(Boolean);
    index[lead.id] = { query, title: lead.title, segment: lead.discussionUrl, proposed: urls[0] ?? null,
      searchedAt: cached ? old.searchedAt : new Date(clock()).toISOString(), attempts,
      failed: attempts[0].failed.filter(provider => attempts.every(a => a.failed.includes(provider))),
      links: [...links.values()] };
    const done = Object.keys(index).length;
    if (done % 10 === 0 && done < items.length) {
      writeState(cache, { ...prior, ...index });
      progress(done, items.length);
    }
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
