// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { parseFragment } from "parse5";
import {
  extractPrimaryEntity, newsPostId, newsPostTime, scoreNewsCandidate, tokenizeNewsText,
} from "../packages/domain/src/news.ts";
import { fetchBoundedText } from "./news-http.mjs";
import { candidateUrl, publisherLinks } from "./news-sources.mjs";
import { mapLimit } from "./news-state.mjs";

const day = 86_400_000;
const options = { timeoutMs: 7500, maxBytes: 350_000 };

// A reference can contain tracking parameters, an old handle or the old
// domain. Trust only the numeric ID until the public provider confirms it.
function referenceId(url) {
  if (typeof url !== "string") return;
  const link = url.replace(/^https?:\/\/(?:www\.)?(?:twitter|x)\.com\//i, "https://x.com/").split(/[?#]/, 1)[0];
  return newsPostId(link);
}

function content(node) {
  if (node.nodeName === "#text") return node.value;
  return (node.childNodes ?? []).map(content).join(" ");
}

export async function publicPost(id, getText = fetchBoundedText) {
  if (!Number.isFinite(newsPostTime(id))) return null;
  const api = "https://publish.x.com/oembed?" + new URLSearchParams({
    url: "https://x.com/i/status/" + id, omit_script: "true", hide_thread: "true", dnt: "true",
  });
  // No account, browser cookies, search words or handles. Never load the
  // widget, evaluate markup or return its HTML to the writer or the site.
  const { text, finalUrl } = await getText(api, { ...options, maxBytes: 48_000, accept: "application/json" });
  if (new URL(finalUrl ?? api).origin !== "https://publish.x.com") return null;
  const data = JSON.parse(text);
  if (data?.type !== "rich" || data.provider_name !== "X" || typeof data.html !== "string" ||
      typeof data.author_name !== "string" || !data.author_name.trim() ||
      typeof data.url !== "string" || newsPostId(data.url) !== id ||
      data.url !== data.author_url + "/status/" + id || !data.url.startsWith("https://x.com/")) return null;
  const block = parseFragment(data.html).childNodes.find(n => n.tagName === "blockquote");
  const paragraph = block?.childNodes.find(n => n.tagName === "p");
  const permalink = block?.childNodes.find(n => n.tagName === "a" &&
    n.attrs.find(a => a.name === "href")?.value.split("?")[0] === data.url);
  const publishedAt = new Date(newsPostTime(id)).toISOString().slice(0, 10);
  if (!paragraph || !permalink || Date.parse(content(permalink).trim() + " UTC") !== Date.parse(publishedAt)) return null;
  return { url: data.url, author: data.author_name.trim(), publishedAt, text: content(paragraph) };
}

// Search only the vocabulary of opened public documents. Never use the
// cluster label, which can contain an unpublished home timeline item.
export function postSubject(originals, entity, angle = "") {
  function normalize(text) {
    return text.normalize("NFKC").replace(/\p{Dash_Punctuation}/gu, "-").replace(/https?:\/\/\S+/gi, " ")
      .replace(/\b(?:gh|github) sponsors?\b/gi, "GitHub Sponsors");
  }
  function words(text) {
    return " " + normalize(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() + " ";
  }
  // Fresh originals have the publisher's full page title, before anyone
  // has assigned a primary entity. A site suffix can outrank the product.
  const first = originals[0];
  const headline = normalize(first.title)
    .replace(/\s+[-|·]\s+([^|·]+)$/, (suffix, site) => words(first.publisher).includes(words(site)) ? "" : suffix)
    .replace(/^(?:meet|introducing|announcing|using|welcome to|what|how|why|state of)\s+/i, "");
  const inferred = /\bGitHub Sponsors\b/.test(headline) ? "GitHub Sponsors" : extractPrimaryEntity(headline);
  const subject = entity || (inferred === "general" ? extractPrimaryEntity(first.publisher) : inferred);
  // Require a name as well as scoring the surrounding words. Two common
  // words in long release titles produced many unrelated popular results.
  const name = words(subject);
  const terms = [...tokenizeNewsText(normalize([angle, ...originals.map(d => d.title)].join(" ")))]
    .filter(t => !name.includes(words(t)));
  const generic = subject.length < 5 || originals.some(d => words(d.publisher).includes(name));
  function relevance(text) {
    if (subject === "general" || !name.trim() || !words(text).includes(name)) return 0;
    const tokens = tokenizeNewsText(normalize(text));
    const hits = terms.filter(t => tokens.has(t));
    if (generic && !hits.length) return 0;
    return 1 + Math.min(hits.length, 5);
  }
  return { subject, relevance };
}

async function publicReferences(story, subject, relevance, catalog, nowMs, getText) {
  const pages = catalog.map(hit => ({ url: hit.url, rank: relevance(hit.title) }))
    .filter(hit => hit.rank).sort((a, b) => b.rank - a.rank).slice(0, 3);
  const urls = [...new Set([...story.originals.slice(0, 3), ...pages].map(s => s.url).filter(candidateUrl))];
  const refs = [];
  let failed = 0;
  if (subject !== "general") {
    try {
      const params = new URLSearchParams({ query: subject, tags: "story", hitsPerPage: "50",
        numericFilters: "created_at_i>" + Math.floor((nowMs - 7 * day) / 1000) });
      const { text } = await getText("https://hn.algolia.com/api/v1/search_by_date?" + params, options);
      for (const hit of JSON.parse(text).hits) {
        if (referenceId(hit.url)) refs.push(hit.url);
      }
    } catch { failed++; }
  }
  // A page pointing to a post is a route to the post, never a vote for
  // a factual claim. Do not fetch any URL supplied by the post itself.
  const links = await mapLimit(urls, 3, async url => {
    try {
      const { text } = await getText(url, { ...options, maxBytes: 2_100_000, truncate: true });
      return [...text.matchAll(/<a\b[^>]{0,1500}?\bhref=["'](https?:\/\/(?:www\.)?(?:twitter|x)\.com\/\w{1,15}\/status\/\d+)(?:[?#"'])/gi)]
        .map(m => m[1]).slice(0, 20);
    } catch { failed++; return []; }
  });
  // Interleave the indexes so a busy thread or roundup cannot consume
  // the entire verification budget before a first-hand link is checked.
  const groups = [...links, refs];
  const ordered = Array.from({ length: 12 }, (_, i) => groups.map(group => group[i])).flat().filter(Boolean);
  return { refs: ordered, failed };
}

async function shortlist(story, context) {
  const { feed, diversity, catalog, nowMs, getText } = context;
  const { subject, relevance } = postSubject(story.originals, story.entity, story.angle);
  const ids = new Map();
  const recent = id => nowMs >= newsPostTime(id) && nowMs - newsPostTime(id) <= 7 * day;
  for (const item of feed) {
    if (item.channel !== "x-feed" || item.protected || item.isProtected || item.author?.protected ||
        item.author?.isProtected || item.promoted) continue;
    const id = referenceId(item.discussionUrl);
    if (!id || !recent(id) || item.id !== "x:" + id) continue;
    const match = relevance(item.summaryText);
    const url = candidateUrl(item.url);
    const linked = url && story.originals.some(d => url === candidateUrl(d.url));
    if (!match && !linked) continue;
    const score = scoreNewsCandidate(item, nowMs, diversity);
    ids.set(id, { match: linked ? 10 : match, score: Number.isFinite(score) ? score : 0 });
  }
  const local = ids.size;
  const { refs, failed } = await publicReferences(story, subject, relevance, catalog, nowMs, getText);
  for (const url of refs) {
    const id = referenceId(url);
    if (id && recent(id) && !ids.has(id)) ids.set(id, { match: 0, score: 0 });
  }
  const ranked = [...ids].sort(([, a], [, b]) => b.match - a.match || b.score - a.score);
  const queue = ranked.slice(0, Math.min(local, 6)).concat(ranked.slice(local), ranked.slice(6, local));
  let unavailable = 0;
  const checks = await mapLimit(queue.slice(0, 12), 2, async ([id, { score }]) => {
    let post;
    try { post = await publicPost(id, getText); } catch { /* Omit unconfirmed and inaccessible posts. */ }
    if (!post) { unavailable++; return; }
    // Check relevance again on the public text. A quote, a page sidebar
    // or a viral post with a similar title can be about a different story.
    const { text, ...link } = post;
    const match = relevance(text);
    if (match) return { link, match, score, media: /pic\.twitter\.com\//i.test(text) };
  });
  const authors = new Set();
  const posts = [];
  for (const { link } of checks.filter(Boolean).sort((a, b) =>
    b.match - a.match || Number(b.media) - Number(a.media) || b.score - a.score ||
    b.link.publishedAt.localeCompare(a.link.publishedAt))) {
    const author = new URL(link.url).pathname.split("/")[1].toLowerCase();
    if (authors.has(author)) continue;
    authors.add(author);
    posts.push(link);
    if (posts.length === 3) break;
  }
  return { id: story.id, subject, local, found: ids.size, checked: checks.length, unavailable, failed, posts };
}

export async function searchPosts(stories, { feed, diversity, feeds, nowMs, getText = fetchBoundedText }) {
  const leads = stories.flatMap(s => s.originals.map(d => ({ title: d.title, searchQuery: d.publisher })));
  const { links, unavailable } = await publisherLinks(feeds, leads, { getText, nowMs });
  const items = await mapLimit(stories, 2, story => shortlist(story, { feed, diversity, catalog: links, nowMs, getText }));
  return { unavailableFeeds: unavailable, items };
}
