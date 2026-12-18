#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * End-to-end discovery, anti-monoculture ranking, Ahrefs/GSC research,
 * Gemini 4 Neon synthesis, compiler, and integrity checker for vapor.town/news.
 *
 * Usage:
 *   node --import tsx scripts/news.mjs collect [--retry]
 *   node --import tsx scripts/news.mjs sync
 *   node --import tsx scripts/news.mjs rank [--limit 4]
 *   node --import tsx scripts/news.mjs research [--limit 4] [--retry]
 *   node --import tsx scripts/news.mjs posts [--story slug] [--check]
 *   node --import tsx scripts/news.mjs synthesize [--limit 4]
 *   node --import tsx scripts/news.mjs build
 *   node --import tsx scripts/news.mjs check
 *   node --import tsx scripts/news.mjs status
 */

import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { collectTbpn } from "./news-tbpn.mjs";
import { collectHn, collectSources, currentItems } from "./news-capture.mjs";
import { fetchBoundedText, fetchBytes } from "./news-http.mjs";
import { candidateUrl, githubIssueEvidence, publisherLinks, researchLead, searchEpisodeLeads } from "./news-sources.mjs";
import { fingerprint, readState, STATE_DIR, writeState } from "./news-state.mjs";
import { quotaAwareModel, resumableModel } from "./news-model.mjs";
import { missionStep, reportRecovery } from "./news-recovery.mjs";
import { draftStory } from "./news-draft.mjs";
import { publicPost, searchPosts } from "./news-posts.mjs";

const execFileAsync = promisify(execFile);
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseFragment } from "parse5";
import { newsFiles } from "./news-files.mjs";
import {
  clusterNewsCandidates,
  compileNewsDataset,
  newsCitations,
  newsPostId,
  extractPrimaryEntity,
  selectDiverseNewsShortlist,
} from "../packages/domain/src/news.ts";
import {
  buildPrivateSeoBrief,
  checkAhrefsApiHeadroom,
  querySearchConsoleSnapshot,
} from "./news-seo.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const NEWS_DIR = resolve(ROOT, "news");
const CONFIG_PATH = resolve(NEWS_DIR, "config.json");
const FEEDS_PATH = resolve(NEWS_DIR, "feeds.json");
const TOPICS_PATH = resolve(NEWS_DIR, "topics.json");

const WEB_DATA_OUT = resolve(ROOT, "apps/web/src/data/news.generated.json");
const WEB_NAV_OUT = resolve(ROOT, "apps/web/src/data/news-nav.ts");
const PUBLIC_DIR = resolve(ROOT, "apps/web/public");
const PUBLIC_NEWS_DIR = resolve(PUBLIC_DIR, "news");

const TBPN_CANDIDATES_PATH = resolve(STATE_DIR, "candidates-tbpn.json");
const HN_CANDIDATES_PATH = resolve(STATE_DIR, "candidates-hn.json");
const X_CANDIDATES_PATH = resolve(STATE_DIR, "candidates-x.json");
const SHORTLIST_PATH = resolve(STATE_DIR, "shortlist.json");
const RESEARCHED_PATH = resolve(STATE_DIR, "researched-shortlist.json");
const REPORTING_QUEUE_PATH = resolve(STATE_DIR, "reporting-queue.json");

function captureId() {
  return fingerprint([TBPN_CANDIDATES_PATH, HN_CANDIDATES_PATH, X_CANDIDATES_PATH, CONFIG_PATH, FEEDS_PATH,
    resolve(STATE_DIR, "source-map.json"), resolve(STATE_DIR, "coverage.json")].map(file => readState(file)));
}

function optionValue(args, name) {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

const HTML_ENTITY_MAP = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
  "#x27": "'",
  "#x2019": "\u2019",
  nbsp: " ",
};

function decodeHtmlEntities(input) {
  return String(input).replace(
    /&(amp|lt|gt|quot|apos|#39|#x27|#x2019|nbsp);/gi,
    (full, name) => HTML_ENTITY_MAP[String(name).toLowerCase()] ?? full,
  );
}

const SKIP_HTML_TAGS = new Set(["script", "style", "noscript", "svg", "template"]);
const BLOCK_HTML_TAGS = new Set([
  "p",
  "div",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "tr",
  "section",
  "article",
  "blockquote",
  "br",
]);

function stripHtmlToText(html) {
  const fragment = parseFragment(String(html));
  const chunks = [];
  const visit = (node) => {
    if (!node) return;
    if (node.tagName && SKIP_HTML_TAGS.has(node.tagName)) return;
    if (node.nodeName === "#text" && typeof node.value === "string") {
      chunks.push(node.value);
      return;
    }
    if (Array.isArray(node.childNodes)) {
      for (const child of node.childNodes) visit(child);
    }
    if (node.tagName && BLOCK_HTML_TAGS.has(node.tagName)) {
      chunks.push("\n");
    }
  };
  visit(fragment);
  return chunks
    .join(" ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function syncTbpn(maxEpisodes = 3) {
  const result = await collectTbpn({
    state: STATE_DIR, config: readJson(FEEDS_PATH).tbpn, getText: fetchBoundedText,
    nowMs: Date.now(), maxEpisodes,
  });
  console.log("[tbpn]", result.status, result.reports, result.errors, result.pending ?? "");
  return result;
}

export async function syncHackerNews(options = {}) {
  const result = await collectHn({
    state: STATE_DIR, minScore: readJson(CONFIG_PATH).diversity.minHnScore, nowMs: Date.now(), ...options,
  });
  console.log("[hn]", result.status, result.items.length, "qualifying links since", result.windowStart);
  return result;
}

async function collect(includeX, limit, retry = false) {
  const jobs = { tbpn: () => syncTbpn(), hn: () => syncHackerNews() };
  if (includeX) jobs.x = async () => {
    // The browser collector uses synchronous CLI calls. Isolate it from
    // concurrent feed requests so its waits cannot starve their timeouts.
    await execFileAsync(process.execPath, [resolve(ROOT, "scripts/news-x-scan.mjs"), "--profile", "x"],
      { timeout: 480_000, killSignal: "SIGTERM" });
    return readState(X_CANDIDATES_PATH);
  };
  const report = await collectSources({ state: STATE_DIR, jobs, retry });
  console.log("[coverage]", JSON.stringify(report.sources));
  reportRecovery((report.sources.tbpn?.errors ?? []).flatMap(e => e.pendingWindows ?? []),
    "coverage.json", includeX ? "npm run news:collect -- --retry" : "npm run news:sync", includeX && limit);
  if (includeX) {
    await runRank(limit);
    const queue = readState(REPORTING_QUEUE_PATH);
    if (queue?.searchErrors) {
      console.error("Search was incomplete for", queue.searchErrors, "TBPN leads. Inspect episode-research.json.");
      process.exitCode = 2;
    }
  }
  if (Object.values(report.sources).some(source => source.status !== "ok")) {
    console.error("Incomplete capture. Inspect coverage.json and retry missing sources. Available leads remain usable.");
    process.exitCode = 2;
  }
}

export async function runRank(limit = 4, picks = []) {
  const snapshot = captureId();
  const config = readJson(CONFIG_PATH);
  const topicsFile = readJson(TOPICS_PATH);
  const nowMs = Date.now();
  const coverage = readState(resolve(STATE_DIR, "coverage.json"));
  const since = Math.max(nowMs - 86_400_000, Date.parse(coverage?.startedAt) || 0);
  const hn = currentItems(readState(HN_CANDIDATES_PATH), nowMs, since);
  const x = currentItems(readState(X_CANDIDATES_PATH), nowMs, since);
  const overrides = readState(resolve(STATE_DIR, "source-map.json"), {});
  const leadsToSearch = currentItems(readState(TBPN_CANDIDATES_PATH), nowMs, since);
  const catalog = await publisherLinks(readJson(FEEDS_PATH).publishers, leadsToSearch, { nowMs });
  if (catalog.unavailable.length) console.warn("Optional publisher feeds unavailable:", catalog.unavailable);
  const tbpn = await searchEpisodeLeads({
    state: STATE_DIR, items: leadsToSearch, hn, publishers: catalog.links, overrides,
    progress: (done, total) => console.log("[tbpn] searched", done, "of", total, "leads"),
  });
  const allCandidates = [...tbpn, ...hn, ...x].map(item => {
    const manual = overrides[item.id]?.map(candidateUrl).find(Boolean);
    return manual ? { ...item, url: manual } : item;
  });
  const recentArchive = topicsFile.topics.map(topic => ({
    ...topic, sourceUrls: newsCitations(topic).map(s => s.url),
  }));
  const clusters = clusterNewsCandidates(allCandidates, config.pillars, nowMs, config.diversity);
  const selected = picks.map(id => {
    const cluster = clusters.find(c => c.items.some(i => i.id === id));
    if (!cluster || !selectDiverseNewsShortlist([cluster], recentArchive, config.diversity, nowMs, 1).length) {
      throw new Error("Selected lead missing, previously covered or without a public document: " + id);
    }
    return cluster;
  });
  const shortlist = selected.length ? [...new Set(selected)].slice(0, limit)
    : selectDiverseNewsShortlist(clusters, recentArchive, config.diversity, nowMs, limit);
  if (captureId() !== snapshot) throw new Error("Capture changed during search. Run news:rank again.");
  const index = readState(resolve(STATE_DIR, "episode-research.json"));
  const covered = new Map(recentArchive.flatMap(t => t.sourceUrls.map(url => [candidateUrl(url), t.slug])));
  const selectedIds = new Set(shortlist.flatMap(c => c.items.map(i => i.id)));
  const leads = tbpn.map(lead => {
    const doc = index[lead.id].proposed;
    const prior = doc && covered.get(doc);
    const status = selectedIds.has(lead.id) ? "shortlisted" : prior ? "check for update" :
      doc ? "verify document" : "find original";
    return { id: lead.id, title: lead.title, segment: lead.discussionUrl, status,
      proposed: doc, prior, failed: index[lead.id].failed };
  });
  const counts = Object.fromEntries(Object.entries(Object.groupBy(leads, l => l.status)).map(([k, v]) => [k, v.length]));
  const searchErrors = leads.filter(l => l.failed.length).length;
  const perFeed = {};
  for (const channel of ["hacker-news", "tbpn", "x-feed"]) {
    const pool = clusters.filter(c => c.channels.includes(channel));
    perFeed[channel] = selectDiverseNewsShortlist(pool, recentArchive, config.diversity, nowMs, limit).map(c => {
      const lead = c.items.find(i => i.channel === channel);
      return { id: lead.id, url: c.primaryUrl, selected: selectedIds.has(lead.id) };
    });
  }
  const ranked = {
    schemaVersion: 1, rankedAt: new Date(nowMs).toISOString(), archiveId: fingerprint(topicsFile),
    captureId: snapshot, indexId: fingerprint(index),
    candidateCounts: { tbpn: tbpn.length, hackerNews: hn.length, xFeed: x.length },
    totalClusters: clusters.length, shortlist,
  };
  writeState(REPORTING_QUEUE_PATH, { rankedAt: ranked.rankedAt, counts, searchErrors,
    unavailablePublishers: catalog.unavailable, perFeed, leads });
  writeState(SHORTLIST_PATH, ranked);
  console.log("[tbpn] Reporting queue", counts, "incomplete searches", searchErrors);
  console.log("[rank]", ranked.candidateCounts, clusters.length, "clusters,", shortlist.length, "shortlisted.");
  for (const topic of shortlist) {
    console.log(topic.clusterId, topic.channels.join(", "), new URL(topic.primaryUrl).hostname);
  }
  return shortlist;
}

async function fetchPdfExtract(rawPdfUrl, displayUrl, publisher) {
  const tmpPdf = resolve(STATE_DIR, `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`);
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    const { bytes: pdfBytes } = await fetchBytes(rawPdfUrl, { timeoutMs: 15_000, maxBytes: 12 * 1024 * 1024 });
    if (!pdfBytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) return null;
    writeFileSync(tmpPdf, pdfBytes);
    const txt = execFileSync("pdftotext", ["-l", "6", tmpPdf, "-"], {
      encoding: "utf8",
      timeout: 10_000,
      stdio: ["ignore", "pipe", "pipe"],
    })
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (txt.length < 150) return null;
    const firstLine = txt.split("\n").find((l) => l.trim().length > 6)?.trim() ?? displayUrl;
    return {
      url: displayUrl,
      title: firstLine.slice(0, 140),
      publisher,
      kind: "paper",
      extract: txt.slice(0, 11_000),
    };
  } catch {
    return null;
  } finally {
    try {
      if (existsSync(tmpPdf)) rmSync(tmpPdf);
    } catch {
      // Ignore cleanup error.
    }
  }
}

export async function fetchPrimarySourceEvidence(url) {
  if (!candidateUrl(url)) return null;
  // Handle GitHub blob PDFs (e.g. github.com/openai/math/blob/main/.../paper.pdf) via raw URL + pdftotext
  const ghPdfMatch =
    /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/blob\/([^/]+)\/(.+\.pdf)$/i.exec(url);
  if (ghPdfMatch) {
    const [, owner, repo, branch, filePath] = ghPdfMatch;
    const rawPdfUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${filePath}`;
    const extracted = await fetchPdfExtract(rawPdfUrl, url, `GitHub (${owner}/${repo})`);
    if (extracted) return extracted;
  }
  if (/\.pdf(?:$|\?)/i.test(url)) {
    const extracted = await fetchPdfExtract(url, url, new URL(url).hostname);
    if (extracted) return extracted;
  }

  // Fetch raw Markdown model/dataset cards for Hugging Face Hub repositories
  const hfMatch =
    /^https?:\/\/huggingface\.co\/(datasets\/|spaces\/)?([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/.exec(url);
  if (hfMatch) {
    const kindPrefix = hfMatch[1] ?? "";
    const owner = hfMatch[2];
    const repo = hfMatch[3];
    const canonicalHf = `https://huggingface.co/${kindPrefix}${owner}/${repo}`;
    const apiKind = kindPrefix === "datasets/" ? "datasets" : kindPrefix === "spaces/" ? "spaces" : "models";
    try {
      const [metaRes, cardRes] = await Promise.all([
        fetchBoundedText(`https://huggingface.co/api/${apiKind}/${owner}/${repo}`, {
          timeoutMs: 8_000,
          maxBytes: 150_000,
          accept: "application/json",
        }).catch(() => null),
        fetchBoundedText(`${canonicalHf}/raw/main/README.md`, {
          timeoutMs: 8_000,
          maxBytes: 45_000, truncate: true,
        }).catch(() => null),
      ]);
      const meta = metaRes ? JSON.parse(metaRes.text) : null;
      const cardText = cardRes?.text?.slice(0, 10_500) ?? "";
      if (meta || cardText.length >= 200) {
        return {
          url: canonicalHf,
          title: `${owner}/${repo} on Hugging Face`,
          publisher: "Hugging Face",
          kind: apiKind === "datasets" ? "benchmark" : "release",
          extract: [
            `Hugging Face ${apiKind.slice(0, -1)}: ${owner}/${repo}`,
            meta ? `Downloads: ${meta.downloads ?? "n/a"}, Likes: ${meta.likes ?? "n/a"}, Last modified: ${meta.lastModified ?? "n/a"}` : "",
            meta?.tags?.length ? `Tags: ${meta.tags.slice(0, 16).join(", ")}` : "",
            cardText ? `README card:\n${cardText}` : "",
          ]
            .filter(Boolean)
            .join("\n"),
        };
      }
    } catch {
      // Fall through to generic HTML fetch.
    }
  }

  // Prefer official .md documentation twin on code.claude.com/docs when available
  if (/^https?:\/\/code\.claude\.com\/docs\/en\/[A-Za-z0-9/_-]+$/.test(url)) {
    try {
      const mdRes = await fetchBoundedText(`${url}.md`, { timeoutMs: 8_000, maxBytes: 90_000 });
      if (mdRes.text.trim().length >= 350) {
        const heading = /^#\s+(.+)$/m.exec(mdRes.text)?.[1]?.trim() ?? "Claude Code Docs";
        return {
          url,
          title: `${heading} | Claude Code Docs`.slice(0, 160),
          publisher: "Anthropic",
          kind: "documentation",
          extract: mdRes.text.slice(0, 11_000),
        };
      }
    } catch {
      // Fall through to generic HTML fetch.
    }
  }

  // A stale HTML preview can omit a correction or a newly shipped fix.
  const issue = await githubIssueEvidence(url);
  if (issue !== undefined) return issue;

  // Rewrite GitHub repo URLs to also fetch raw README excerpt when helpful
  const ghMatch = /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/.exec(url);
  if (ghMatch) {
    const [, owner, repo] = ghMatch;
    try {
      const apiRes = await fetchBoundedText(`https://api.github.com/repos/${owner}/${repo}`, {
        timeoutMs: 8_000,
        maxBytes: 150_000,
        accept: "application/vnd.github+json",
      });
      const meta = JSON.parse(apiRes.text);
      let readme = "";
      try {
        const rmRes = await fetchBoundedText(
          `https://raw.githubusercontent.com/${owner}/${repo}/${meta.default_branch ?? "main"}/README.md`,
          { timeoutMs: 8_000, maxBytes: 40_000 },
        );
        readme = rmRes.text.slice(0, 9_000);
      } catch {
        readme = "";
      }
      return {
        url: `https://github.com/${owner}/${repo}`,
        title: `${owner}/${repo}: ${meta.description ?? "GitHub repository"}`,
        publisher: "GitHub",
        kind: "repository",
        extract: [
          `Repository: ${owner}/${repo}`,
          `Description: ${meta.description ?? "n/a"}`,
          `License: ${meta.license?.spdx_id ?? "unspecified"}`,
          `Stars: ${meta.stargazers_count ?? "n/a"}, Language: ${meta.language ?? "n/a"}, Created: ${meta.created_at ?? "n/a"}, Pushed: ${meta.pushed_at ?? "n/a"}`,
          readme ? `README excerpt:\n${readme}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
      };
    } catch {
      // Fall through to generic HTML fetch.
    }
  }

  try {
    const { text: html, finalUrl } = await fetchBoundedText(url, { timeoutMs: 12_000, maxBytes: 2_000_000, truncate: true });
    const canonical = candidateUrl(finalUrl);
    if (!canonical) return null;
    const host = new URL(canonical).hostname;
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const pageTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : host;
    const siteNameMatch = /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i.exec(html);
    const publisher = siteNameMatch ? decodeHtmlEntities(siteNameMatch[1]).trim() : host;
    const main = /<article\b[^>]*>([\s\S]+?)<\/article>/i.exec(html)?.[1] ??
      /<main\b[^>]*>([\s\S]+?)<\/main>/i.exec(html)?.[1];
    const stripped = stripHtmlToText(main || html).slice(0, 11_000);
    if (stripped.length >= 350) {
      const kind =
        host === "arxiv.org" || host === "openreview.net"
          ? "paper"
          : host === "github.com"
            ? "repository"
            : /benchmark|eval/i.test(pageTitle) ? "benchmark"
            : /docs?\.|\/docs?\//i.test(canonical) ? "documentation"
            : /releases?\b|changelog/i.test(pageTitle) ? "release" : "report";
      return {
        url: canonical,
        title: pageTitle.slice(0, 160),
        publisher,
        kind,
        extract: stripped,
      };
    }
  } catch { /* A failed fetch never becomes a citation. */ }
  return null;
}

function freshShortlist() {
  const ranked = readState(SHORTLIST_PATH);
  const start = readState(resolve(STATE_DIR, "coverage.json"))?.startedAt;
  const stamp = Date.parse(ranked?.rankedAt);
  const now = Date.now();
  if (!(stamp >= now - 86_400_000 && stamp <= now) || stamp < Date.parse(start) ||
      ranked.archiveId !== fingerprint(readJson(TOPICS_PATH)) || ranked.captureId !== captureId() ||
      ranked.indexId !== fingerprint(readState(resolve(STATE_DIR, "episode-research.json")))) {
    throw new Error("Capture or archive changed. Run news:rank again.");
  }
  return ranked;
}

export async function runResearch(limit = 4, retry = false) {
  const ranked = freshShortlist();
  const shortlist = ranked.shortlist.slice(0, limit);
  const research = { schemaVersion: 1, shortlistId: fingerprint(ranked), items: [], held: [] };
  const previous = retry ? readState(RESEARCHED_PATH) : null;
  const resume = previous?.shortlistId === research.shortlistId;
  if (resume) {
    research.items = previous.items.filter(item => shortlist.some(c => fingerprint(c) === fingerprint(item.candidate))
      && fingerprint(item.originals) === item.evidenceId);
    research.held = previous.held.filter(item => shortlist.some(c => c.clusterId === item.id));
  }
  writeState(RESEARCHED_PATH, research);
  const done = new Set([...research.items.map(item => item.candidate.clusterId),
    ...research.held.filter(h => !h.failed).map(h => h.id)]);
  const pending = shortlist.filter(candidate => !done.has(candidate.clusterId));
  const gscSnapshot = pending.length ? querySearchConsoleSnapshot() : null;
  const model = quotaAwareModel();
  for (const candidate of pending) {
    console.log("[research]", candidate.clusterId);
    // Keep every pending request on disk until its replacement is ready.
    const held = research.held.find(h => h.id === candidate.clusterId);
    research.held = research.held.filter(h => h !== held);
    try {
      const path = resolve(STATE_DIR, "research", fingerprint(candidate.clusterId) + ".json");
      const saved = held?.reportId ? readState(path) : null;
      const prepared = saved && fingerprint(saved) === held.reportId ? saved.prepared : undefined;
      const report = await researchLead(candidate, { state: STATE_DIR, shortlistId: research.shortlistId,
        model, prepared, fetchEvidence: fetchPrimarySourceEvidence });
      writeState(path, report);
      if (!report.originals.length) {
        research.held.push({ id: candidate.clusterId, reason: report.reason, failed: report.failed,
          request: report.request, resetAt: report.resetAt, reportId: report.prepared ? fingerprint(report) : undefined });
        continue;
      }
      const { brief } = buildPrivateSeoBrief({ ...candidate, title: report.query,
        publicTitles: report.originals.map(doc => doc.title),
        primaryEntity: extractPrimaryEntity(report.query) }, gscSnapshot);
      research.items.push({ candidate, originals: report.originals, evidenceId: report.evidenceId, seoBrief: brief,
        request: report.request });
    } catch (error) {
      research.held.push({ id: candidate.clusterId, reason: error.message.split("\n")[0].slice(0, 150), failed: true });
    } finally {
      writeState(RESEARCHED_PATH, research);
    }
  }
  research.researchedAt = new Date().toISOString();
  writeState(RESEARCHED_PATH, research);
  console.log("[research]", research.items.length, "eligible,", research.held.length, "held.");
  reportRecovery(research.held.filter(h => h.reportId), "researched-shortlist.json", "npm run news:research -- --retry", limit);
  if (research.held.some(h => h.failed)) process.exitCode = 2;
  // An optional discussion search must not hold a verified article or
  // leak into its model inputs. A new search replaces the private report.
  try {
    await runPosts();
  } catch {
    console.warn("[posts] Search incomplete. Rerun news:posts before using any suggestions.");
  }
  return research.items;
}

function freshResearch() {
  const ranked = freshShortlist();
  const research = readState(RESEARCHED_PATH);
  if (!research?.researchedAt || research.shortlistId !== fingerprint(ranked) ||
      research.items.some(item => item.evidenceId !== fingerprint(item.originals) ||
        !ranked.shortlist.some(c => fingerprint(c) === fingerprint(item.candidate)))) {
    throw new Error("Run news:research on this shortlist before drafting.");
  }
  return research;
}

export async function runPosts(slug, check = false) {
  const topics = readJson(TOPICS_PATH).topics.filter(topic => !slug || topic.slug === slug);
  if (slug && !topics.length) throw new Error("Choose a published news slug.");
  if (check) {
    let checked = 0;
    for (const { slug, post } of topics) {
      if (!post) continue;
      const confirmed = await publicPost(newsPostId(post.url)).catch(() => null);
      if (confirmed?.url !== post.url || confirmed.author !== post.author || confirmed.publishedAt !== post.publishedAt) {
        console.error("[posts] Recheck the public link, byline and date in", slug);
        process.exitCode = 2;
      } else checked++;
    }
    console.log("[posts] Confirmed", checked, "public links. Read each post to verify its summary.");
    return;
  }
  const nowMs = Date.now();
  const research = slug ? null : freshResearch();
  const stories = research ? research.items.map(({ candidate, originals }) => ({ id: candidate.clusterId, originals })) :
    topics.map(t => ({ id: t.slug, entity: t.primaryEntity, angle: t.title + " " + t.directAnswer, originals: newsCitations(t) }));
  const path = resolve(STATE_DIR, slug ? "posts/" + slug + ".json" : "posts.json");
  const start = { startedAt: new Date(nowMs).toISOString(), shortlistId: research?.shortlistId ?? null };
  writeState(path, start);
  const since = Math.max(nowMs - 86_400_000, Date.parse(readState(resolve(STATE_DIR, "coverage.json"))?.startedAt) || 0);
  const feed = currentItems(readState(X_CANDIDATES_PATH), nowMs, since);
  const report = await searchPosts(stories, { nowMs, feed, diversity: readJson(CONFIG_PATH).diversity,
    feeds: readJson(FEEDS_PATH).discussion });
  writeState(path, { ...start, ...report, finishedAt: new Date().toISOString() });
  const count = report.items.reduce((n, row) => n + row.posts.length, 0);
  console.log("[posts]", count, "public links for review across", stories.length, "stories.");
  if (report.unavailableFeeds.length || report.items.some(row => row.failed || row.unavailable)) {
    console.warn("[posts] Some public references were unavailable. Check the private report.");
  }
}

export async function runSynthesize(limit = 4, preview = false, externalReview = false) {
  const research = freshResearch();
  const archive = readJson(TOPICS_PATH);
  const config = readJson(CONFIG_PATH);
  const now = new Date().toISOString();
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Puerto_Rico",
    year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
  const model = resumableModel(STATE_DIR, date);
  const results = { draftedAt: now, shortlistId: research.shortlistId, preview, proposals: [], topics: [], held: [] };
  const path = resolve(STATE_DIR, "drafts.json");
  writeState(path, results);
  for (const item of research.items.slice(0, limit)) {
    const id = item.candidate.clusterId;
    const work = externalReview ? { model } :
      missionStep(STATE_DIR, "proposal", [research.shortlistId, id, item.evidenceId, date], model);
    console.log("[draft]", id);
    try {
      const { topic, proposal, issues, figures } = await draftStory(item, {
        archive: { ...archive, topics: [...results.topics, ...archive.topics] }, config, date, externalReview, model: work.model,
      });
      if (proposal) {
        results.proposals.push({ id, proposal, issues, figures, request: work.request });
        console.log("[draft]", figures.length, "figures to check,", figures.filter(f => !f.passages.length).length,
          "without matching digits in the cited extracts. Review figures in drafts.json.");
      } else if (topic) results.topics.push(topic);
      else results.held.push({ id, issues, request: work.request, failed: work.request ? true : undefined });
    } catch (error) {
      results.held.push({ id, failed: true, issues: [error.message], request: work.request, resetAt: error.resetAt });
    }
    writeState(path, results);
  }
  if (!externalReview) console.log("[draft]", results.proposals.length,
    "private proposals in drafts.json. Review sources and get an independent review before publication.");
  console.log("[draft]", results.topics.length, "approved,", results.held.length, "held.");
  reportRecovery(results.held, "drafts.json", "npm run news:synthesize -- --preview", limit);
  if (results.held.some(item => item.failed)) process.exitCode = 2;
  if (preview || !results.topics.length) return results;
  if (fingerprint(freshShortlist()) !== results.shortlistId) throw new Error("Shortlist changed during drafting.");
  const next = { ...archive, meta: { ...archive.meta, updatedAt: now }, topics: [...results.topics, ...archive.topics] };
  const { errors } = compileNewsDataset(config, next);
  if (errors.length) throw new Error(errors.join("\n"));
  writeFileSync(TOPICS_PATH, JSON.stringify(next, null, 2) + "\n");
  cmdBuild();
  return results;
}

function renderNewsNavModule(dataset) {
  const navItems = dataset.topics.map((t) => ({
    slug: t.slug,
    title: t.title,
    dek: t.dek,
    seoDescription: t.seoDescription,
    directAnswer: t.directAnswer,
    pillar: t.pillar,
    isSerendipity: t.isSerendipity,
    publishedAt: t.publishedAt,
    updatedAt: t.updatedAt,
    publishedTime: t.publishedTime,
    updatedTime: t.updatedTime,
    primaryEntity: t.primaryEntity,
    readingMinutes: t.readingMinutes,
    channels: t.channels,
    faqs: t.faqs,
    citationUrls: newsCitations(t).map((s) => s.url),
  }));

  return [
    "// Copyright 2026 XTE Industries LLC",
    "// SPDX-License-Identifier: FSL-1.1-MIT",
    "// Generated by scripts/news.mjs build. Do not edit by hand.",
    "",
    'import type { NewsFaqItem, NewsPillarId, NewsSourceChannel } from "@vaportown/contracts";',
    'import { newsPublicationDates } from "@vaportown/domain";',
    'export { newsArticleMeta } from "./news-article-meta";',
    "",
    "export interface NewsNavItem {",
    "  readonly slug: string;",
    "  readonly title: string;",
    "  readonly dek: string;",
    "  readonly seoDescription: string;",
    "  readonly directAnswer: string;",
    "  readonly pillar: NewsPillarId;",
    "  readonly isSerendipity: boolean;",
    "  readonly publishedAt: string;",
    "  readonly updatedAt: string;",
    "  readonly publishedTime?: string;",
    "  readonly updatedTime?: string;",
    "  readonly primaryEntity: string;",
    "  readonly readingMinutes: number;",
    '  readonly channels: readonly Exclude<NewsSourceChannel, "primary">[];',
    "  readonly faqs: readonly NewsFaqItem[];",
    "  readonly citationUrls: readonly string[];",
    "}",
    "",
    `export const NEWS_NAV_ITEMS: readonly NewsNavItem[] = ${JSON.stringify(navItems, null, 2)};`,
    "",
    "export const NEWS_SITEMAP: ReadonlyMap<string, string> = new Map([",
    `  ["/news", ${JSON.stringify(dataset.meta.updatedAt)}],`,
    "  ...NEWS_NAV_ITEMS.map(item => [`/news/${item.slug}`, newsPublicationDates(item).modified] as const),",
    "]);",
    "",
  ].join("\n");
}

function publication() {
  const { dataset, files } = newsFiles(readJson(CONFIG_PATH), readJson(TOPICS_PATH));
  const outputs = new Map([
    [WEB_DATA_OUT, files.get("news.json")],
    [WEB_NAV_OUT, renderNewsNavModule(dataset)],
  ]);
  for (const [name, text] of files) outputs.set(resolve(PUBLIC_DIR, name), text);
  return { dataset, outputs };
}

export function cmdBuild() {
  const { dataset, outputs } = publication();
  mkdirSync(dirname(WEB_DATA_OUT), { recursive: true });
  mkdirSync(PUBLIC_NEWS_DIR, { recursive: true });
  for (const [file, text] of outputs) writeFileSync(file, text, "utf8");
  for (const existing of readdirSync(PUBLIC_NEWS_DIR)) {
    const file = resolve(PUBLIC_NEWS_DIR, existing);
    if (existing.endsWith(".md") && !outputs.has(file)) rmSync(file);
  }

  console.log(
    `Compiled /news dataset (${dataset.stats.totalTopics} topics, ${dataset.stats.multiSourceTopics} multi-source, ${dataset.stats.serendipityTopics} exploration, ${dataset.stats.totalPrimarySources} primary citations).`,
  );
}

export function cmdCheck() {
  const { dataset, outputs } = publication();
  const failures = [];
  for (const [filePath, expected] of outputs) {
    const label = relative(ROOT, filePath);
    if (!existsSync(filePath)) {
      failures.push(`${label} is missing. Run \`npm run news:build\`.`);
    } else if (readFileSync(filePath, "utf8") !== expected) {
      failures.push(`${label} is out of date. Run \`npm run news:build\`.`);
    }
  }

  if (failures.length > 0) {
    console.error(`News integrity check failed (${failures.length} issue(s)):`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exit(1);
  }
  console.log(
    `News integrity check passed (${dataset.stats.totalTopics} topics, STYLE.md & primary-source gates clean, artifacts byte-fresh).`,
  );
}

export function cmdStatus() {
  const { dataset } = compileNewsDataset(readJson(CONFIG_PATH), readJson(TOPICS_PATH));
  const coverage = readState(resolve(STATE_DIR, "coverage.json"));
  console.log("Last collection:", coverage?.startedAt ?? "none",
    coverage?.complete ? "complete" : coverage?.finishedAt ? "partial" : "unconfirmed");
  const now = Date.now();
  const since = Math.max(now - 86_400_000, Date.parse(coverage?.startedAt) || 0);
  for (const [key, path] of [["tbpn", TBPN_CANDIDATES_PATH], ["hn", HN_CANDIDATES_PATH], ["x", X_CANDIDATES_PATH]]) {
    const source = readState(path);
    console.log(key, coverage?.sources[key]?.status ?? source?.status ?? "unavailable",
      source?.syncedAt ?? source?.scannedAt ?? "never", currentItems(source, now, since).length, "eligible leads");
  }
  const queue = readState(REPORTING_QUEUE_PATH);
  if (queue) console.log("TBPN follow-up:", queue.rankedAt, queue.counts, "search errors", queue.searchErrors);
  const draft = readState(resolve(STATE_DIR, "drafts.json"));
  if (draft) console.log("Drafts:", draft.draftedAt, draft.proposals?.length ?? 0, "awaiting review,", draft.topics?.length ?? 0, "approved,", draft.held?.length ?? 0, "held.");
  console.log("Published:", dataset.stats.totalTopics, "stories,", dataset.stats.totalPrimarySources, "primary citations.");
  console.log("Ahrefs API:", checkAhrefsApiHeadroom().available ? "available" : "check quota or sign-in");
}

export async function runNewsCli(argv = process.argv.slice(2)) {
  const subcmd = argv[0] ?? "status";
  const restArgs = argv.slice(1);
  const limitArg = Number(restArgs.includes("--limit") ? optionValue(restArgs, "--limit") : 4);

  if (!Number.isInteger(limitArg) || limitArg < 1 || limitArg > 30) throw new Error("Use --limit 1 to 30.");
  switch (subcmd) {
    case "collect":
      await collect(true, limitArg, restArgs.includes("--retry"));
      break;
    case "sync":
      await collect(false, limitArg);
      break;
    case "sync-tbpn":
      if ((await syncTbpn()).status !== "ok") process.exitCode = 2;
      break;
    case "sync-hn":
      if ((await syncHackerNews()).status !== "ok") process.exitCode = 2;
      break;
    case "rank":
      await runRank(limitArg, (optionValue(restArgs, "--pick") ?? "").split(",").filter(Boolean));
      break;
    case "research":
      await runResearch(limitArg, restArgs.includes("--retry"));
      break;
    case "posts":
      await runPosts(optionValue(restArgs, "--story"), restArgs.includes("--check"));
      break;
    case "synthesize":
      await runSynthesize(limitArg, restArgs.includes("--preview"), restArgs.includes("--external-review"));
      break;
    case "build":
      cmdBuild();
      break;
    case "check":
      cmdCheck();
      break;
    case "status":
      cmdStatus();
      break;
    default:
      console.error(`Unknown subcommand "${subcmd}". Use collect, sync, rank, research, posts, synthesize, build, check, or status.`);
      process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runNewsCli();
}
