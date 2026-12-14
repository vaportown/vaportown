#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/**
 * End-to-end discovery, anti-monoculture ranking, Ahrefs/GSC research,
 * Gemini 4 Neon synthesis, compiler, and integrity checker for vapor.town/news.
 *
 * Usage:
 *   node --import tsx scripts/news.mjs sync
 *   node --import tsx scripts/news.mjs rank [--limit 4]
 *   node --import tsx scripts/news.mjs research [--limit 4]
 *   node --import tsx scripts/news.mjs synthesize [--limit 4]
 *   node --import tsx scripts/news.mjs build
 *   node --import tsx scripts/news.mjs check
 *   node --import tsx scripts/news.mjs status
 */

import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";

const execFileAsync = promisify(execFile);
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseFragment } from "parse5";
import {
  canonicalizeNewsUrl,
  clusterNewsCandidates,
  compileNewsDataset,
  isBlockedPrimarySourceHost,
  renderNewsIndexMarkdown,
  renderNewsRssXml,
  renderNewsTopicMarkdown,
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
const WATERMARKS_PATH = resolve(NEWS_DIR, "watermarks.json");
const TOPICS_PATH = resolve(NEWS_DIR, "topics.json");

const WEB_DATA_OUT = resolve(ROOT, "apps/web/src/data/news.generated.json");
const WEB_NAV_OUT = resolve(ROOT, "apps/web/src/data/news-nav.ts");
const PUBLIC_JSON_OUT = resolve(ROOT, "apps/web/public/news.json");
const PUBLIC_MD_OUT = resolve(ROOT, "apps/web/public/news.md");
const PUBLIC_NEWS_DIR = resolve(ROOT, "apps/web/public/news");

const STATE_DIR =
  process.env.VAPOR_NEWS_STATE_DIR ??
  resolve(homedir(), ".local/state/vapor/missions/vaportown-news");
const TBPN_CANDIDATES_PATH = resolve(STATE_DIR, "candidates-tbpn.json");
const HN_CANDIDATES_PATH = resolve(STATE_DIR, "candidates-hn.json");
const X_CANDIDATES_PATH = resolve(STATE_DIR, "candidates-x.json");
const SHORTLIST_PATH = resolve(STATE_DIR, "shortlist.json");
const RESEARCHED_PATH = resolve(STATE_DIR, "researched-shortlist.json");

function optionValue(args, name) {
  const idx = args.indexOf(name);
  return idx >= 0 ? args[idx + 1] : undefined;
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function readJsonSafe(filePath, fallback) {
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, value) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function fetchBoundedText(url, { timeoutMs = 12_000, maxBytes = 1_500_000, accept } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "user-agent": "vaportown-news/1.0 (+https://vapor.town/news)",
        ...(accept ? { accept } : {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const reader = res.body?.getReader();
    if (!reader) {
      const txt = await res.text();
      return { text: txt.slice(0, maxBytes), finalUrl: res.url || url };
    }
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        chunks.push(value.subarray(0, Math.max(0, value.byteLength - (total - maxBytes))));
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    return { text: merged.toString("utf8"), finalUrl: res.url || url };
  } finally {
    clearTimeout(timer);
  }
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

const TBPN_SKIP_CHAPTER_RE =
  /^(?:𝕏 timeline reactions|x timeline reactions|wsj mansion section|intro|outro|sponsors?|ad read|closing|housekeeping|banter)$/i;

async function resolveTbpnTopicUrl(chapterTitle, chapterSummary) {
  const cleanQuery = chapterTitle
    .split(/[.|—–:]/)[0]
    .replace(/[^A-Za-z0-9.+-]+/g, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 6)
    .join(" ");
  if (cleanQuery.length < 4) return null;

  try {
    const algoliaUrl = `https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=6&query=${encodeURIComponent(cleanQuery)}`;
    const { text } = await fetchBoundedText(algoliaUrl, { timeoutMs: 8_000, maxBytes: 200_000 });
    const parsed = JSON.parse(text);
    for (const hit of parsed.hits ?? []) {
      const candidateUrl = typeof hit.url === "string" ? canonicalizeNewsUrl(hit.url) : null;
      if (!candidateUrl) continue;
      const host = new URL(candidateUrl).hostname;
      if (!isBlockedPrimarySourceHost(host)) {
        return {
          url: candidateUrl,
          hnDiscussionUrl: hit.objectID ? `https://news.ycombinator.com/item?id=${hit.objectID}` : undefined,
          hnPoints: typeof hit.points === "number" ? hit.points : undefined,
        };
      }
    }
  } catch {
    // Algolia lookup is opportunistic.
  }

  const inlineUrlMatch = /https?:\/\/[^\s)<>"']+/i.exec(chapterSummary);
  if (inlineUrlMatch) {
    const canonical = canonicalizeNewsUrl(inlineUrlMatch[0]);
    if (canonical && !isBlockedPrimarySourceHost(new URL(canonical).hostname)) {
      return { url: canonical };
    }
  }
  return null;
}

export async function syncTbpn(maxEpisodes = 2) {
  const watermarks = readJson(WATERMARKS_PATH);
  const feedUrl = watermarks.tbpn.feedUrl;
  const { text: xml } = await fetchBoundedText(feedUrl, { timeoutMs: 12_000, maxBytes: 1_500_000 });

  const itemBlocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
  const episodes = [];
  const seenEpisodeNumbers = new Set();

  for (const block of itemBlocks) {
    const title = decodeHtmlEntities(/<title>([\s\S]*?)<\/title>/.exec(block)?.[1]?.trim() ?? "");
    const guid = /<guid[^>]*>([\s\S]*?)<\/guid>/.exec(block)?.[1]?.trim() ?? "";
    const pubDateRaw = /<pubDate>([\s\S]*?)<\/pubDate>/.exec(block)?.[1]?.trim() ?? "";
    const link = /<link>([\s\S]*?)<\/link>/.exec(block)?.[1]?.trim() ?? "";
    const episodeNum = /<itunes:episode>(\d+)<\/itunes:episode>/.exec(block)?.[1] ?? null;
    const chaptersUrl = /<podcast:chapters[^>]+url="([^"]+)"/.exec(block)?.[1] ?? null;
    const transcriptUrl =
      /<podcast:transcript[^>]+url="([^"]+)"[^>]+type="text\/plain"/.exec(block)?.[1] ??
      /<podcast:transcript[^>]+type="text\/plain"[^>]+url="([^"]+)"/.exec(block)?.[1] ??
      null;
    const summaryHtml =
      /<itunes:summary>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/itunes:summary>/.exec(block)?.[1] ??
      /<description>\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*<\/description>/.exec(block)?.[1] ??
      "";

    if (!title || !guid) continue;
    // Prefer full episode over Diet TBPN duplicate when episode number already captured.
    const isDiet = /\bdiet tbpn\b/i.test(title);
    if (episodeNum && isDiet && seenEpisodeNumbers.has(episodeNum)) continue;
    if (episodeNum && !isDiet) seenEpisodeNumbers.add(episodeNum);

    episodes.push({
      guid,
      title,
      episodeNum,
      publishedAt: Number.isFinite(Date.parse(pubDateRaw))
        ? new Date(pubDateRaw).toISOString()
        : new Date().toISOString(),
      link,
      chaptersUrl,
      transcriptUrl,
      summaryText: stripHtmlToText(summaryHtml),
    });
    if (episodes.length >= maxEpisodes) break;
  }

  const candidates = [];
  for (const ep of episodes) {
    let chapters = [];
    let transcriptText = "";
    if (ep.chaptersUrl) {
      try {
        const { text } = await fetchBoundedText(ep.chaptersUrl, { timeoutMs: 10_000, maxBytes: 250_000 });
        chapters = JSON.parse(text)?.chapters ?? [];
      } catch {
        chapters = [];
      }
    }
    if (ep.transcriptUrl) {
      try {
        const { text } = await fetchBoundedText(ep.transcriptUrl, { timeoutMs: 12_000, maxBytes: 900_000 });
        transcriptText = text;
      } catch {
        transcriptText = "";
      }
    }

    const totalDuration = Math.max(
      1,
      chapters.reduce((max, c) => Math.max(max, Number(c.endTime ?? 0)), 3600),
    );

    for (let idx = 0; idx < chapters.length; idx++) {
      const ch = chapters[idx];
      const rawTitle = String(ch.title ?? "").trim();
      if (!rawTitle) continue;
      const headline = rawTitle.split(/\.\s+/)[0]?.trim() ?? rawTitle;
      if (TBPN_SKIP_CHAPTER_RE.test(headline)) continue;
      // Skip lifestyle/entertainment guest segments unrelated to software, hardware, AI, or autonomous systems
      if (/\b(?:late-night television|saturday night live|jimmy kimmel|mansion section|collectible-car)\b/i.test(rawTitle)) {
        continue;
      }

      const startSec = Number(ch.startTime ?? 0);
      const endSec = Number(ch.endTime ?? startSec + 420);
      const durationSec = Math.max(60, endSec - startSec);

      // Approximate slice of transcript proportional to chapter window
      let transcriptSlice = "";
      if (transcriptText.length > 200) {
        const startIdx = Math.floor((startSec / totalDuration) * transcriptText.length);
        const endIdx = Math.min(
          transcriptText.length,
          Math.ceil((endSec / totalDuration) * transcriptText.length) + 800,
        );
        transcriptSlice = transcriptText.slice(startIdx, Math.min(endIdx, startIdx + 3200)).trim();
      }

      const resolved = await resolveTbpnTopicUrl(headline, rawTitle);
      const url = resolved?.url ?? ep.link;

      candidates.push({
        id: `tbpn:${ep.episodeNum ?? ep.guid.slice(0, 8)}:${idx + 1}`,
        channel: "tbpn",
        title: headline.length > 110 ? `${headline.slice(0, 107)}...` : headline,
        summaryText: [rawTitle, transcriptSlice ? `Transcript excerpt: ${transcriptSlice.slice(0, 1100)}` : ""]
          .filter(Boolean)
          .join("\n\n"),
        url,
        discussionUrl: ep.link,
        publishedAt: ep.publishedAt,
        metrics: {
          tbpnDurationSec: durationSec,
          ...(resolved?.hnPoints ? { hnScore: resolved.hnPoints } : {}),
        },
      });
    }
  }

  mkdirSync(STATE_DIR, { recursive: true });
  writeJson(TBPN_CANDIDATES_PATH, {
    schemaVersion: 1,
    syncedAt: new Date().toISOString(),
    latestEpisode: episodes[0] ?? null,
    items: candidates,
  });

  if (episodes[0]) {
    const nextWatermarks = {
      ...watermarks,
      updatedAt: new Date().toISOString(),
      tbpn: {
        ...watermarks.tbpn,
        lastEpisodeGuid: episodes[0].guid,
        lastPublishedAt: episodes[0].publishedAt,
      },
    };
    writeJson(WATERMARKS_PATH, nextWatermarks);
  }

  console.log(`[tbpn] Captured ${candidates.length} structured chapter topics across ${episodes.length} episode(s).`);
  return candidates;
}

export async function syncHackerNews({ topLimit = 85, newLimit = 45, concurrency = 12 } = {}) {
  const config = readJson(CONFIG_PATH);
  const watermarks = readJson(WATERMARKS_PATH);
  const nowMs = Date.now();
  const windowCutoffSec = Math.floor((nowMs - 48 * 3_600_000) / 1000);

  const [topRes, newRes] = await Promise.all([
    fetchBoundedText("https://hacker-news.firebaseio.com/v0/topstories.json", { timeoutMs: 10_000, maxBytes: 100_000 }),
    fetchBoundedText("https://hacker-news.firebaseio.com/v0/newstories.json", { timeoutMs: 10_000, maxBytes: 100_000 }),
  ]);

  const topIds = (JSON.parse(topRes.text) ?? []).slice(0, topLimit);
  const newIds = (JSON.parse(newRes.text) ?? []).slice(0, newLimit);
  const uniqueIds = [...new Set([...topIds, ...newIds])];

  const results = [];
  for (let i = 0; i < uniqueIds.length; i += concurrency) {
    const slice = uniqueIds.slice(i, i + concurrency);
    const fetched = await Promise.all(
      slice.map(async (id) => {
        try {
          const { text } = await fetchBoundedText(
            `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
            { timeoutMs: 8_000, maxBytes: 128_000 },
          );
          return JSON.parse(text);
        } catch {
          return null;
        }
      }),
    );
    for (const item of fetched) {
      if (!item || item.type !== "story" || item.deleted || item.dead) continue;
      if (typeof item.title !== "string" || !item.title.trim()) continue;
      if (typeof item.score !== "number" || item.score < config.diversity.minHnScore) continue;
      if (typeof item.time !== "number" || item.time < windowCutoffSec) continue;

      const discussionUrl = `https://news.ycombinator.com/item?id=${item.id}`;
      const articleUrl =
        typeof item.url === "string" && canonicalizeNewsUrl(item.url)
          ? canonicalizeNewsUrl(item.url)
          : discussionUrl;

      results.push({
        id: `hn:${item.id}`,
        channel: "hacker-news",
        title: item.title.trim(),
        summaryText: typeof item.text === "string" ? stripHtmlToText(item.text).slice(0, 1200) : item.title.trim(),
        url: articleUrl,
        discussionUrl,
        authorHandle: typeof item.by === "string" ? item.by : undefined,
        publishedAt: new Date(item.time * 1000).toISOString(),
        metrics: {
          hnScore: item.score,
          hnComments: typeof item.descendants === "number" ? item.descendants : 0,
        },
      });
    }
  }

  mkdirSync(STATE_DIR, { recursive: true });
  const nowIso = new Date(nowMs).toISOString();
  writeJson(HN_CANDIDATES_PATH, {
    schemaVersion: 1,
    syncedAt: nowIso,
    totalFetched: uniqueIds.length,
    items: results,
  });

  writeJson(WATERMARKS_PATH, {
    ...watermarks,
    updatedAt: nowIso,
    hackerNews: { lastWindowEnd: nowIso },
  });

  console.log(`[hn] Selected ${results.length} qualifying Hacker News stories from ${uniqueIds.length} inspected items.`);
  return results;
}

export function runRank(limit = 4) {
  const config = readJson(CONFIG_PATH);
  const topicsFile = existsSync(TOPICS_PATH)
    ? readJson(TOPICS_PATH)
    : { schemaVersion: 1, topics: [] };

  const tbpn = readJsonSafe(TBPN_CANDIDATES_PATH, { items: [] }).items ?? [];
  const hn = readJsonSafe(HN_CANDIDATES_PATH, { items: [] }).items ?? [];
  const x = readJsonSafe(X_CANDIDATES_PATH, { items: [] }).items ?? [];
  const allCandidates = [...tbpn, ...hn, ...x];

  const recentArchive = (topicsFile.topics ?? []).map((t) => ({
    slug: t.slug,
    title: t.title,
    pillar: t.pillar,
    primaryEntity: t.primaryEntity,
    entities: t.entities,
    authorHandles: t.authorHandles ?? [],
    sourceUrls: (t.sources ?? []).map((s) => s.url),
    publishedAt: t.publishedAt,
  }));

  const nowMs = Date.now();
  const clusters = clusterNewsCandidates(allCandidates, config.pillars, nowMs, config.diversity);
  const shortlist = selectDiverseNewsShortlist(clusters, recentArchive, config.diversity, nowMs, limit);

  mkdirSync(STATE_DIR, { recursive: true });
  writeJson(SHORTLIST_PATH, {
    schemaVersion: 1,
    rankedAt: new Date(nowMs).toISOString(),
    candidateCounts: { tbpn: tbpn.length, hackerNews: hn.length, xFeed: x.length },
    totalClusters: clusters.length,
    shortlist,
  });

  console.log(
    `[rank] Clustered ${allCandidates.length} candidates (TBPN=${tbpn.length}, HN=${hn.length}, X=${x.length}) into ${clusters.length} distinct topics -> shortlisted ${shortlist.length}:`,
  );
  for (let i = 0; i < shortlist.length; i++) {
    const s = shortlist[i];
    console.log(
      `  ${i + 1}. [${s.pillar}${s.isSerendipitySlot ? " · EXPLORATION" : ""}] ${s.title} (${s.selectionReason}) -> ${s.primaryUrl}`,
    );
  }
  return shortlist;
}

function fetchEphemeralBrowserExtract(url) {
  let tabId = null;
  try {
    const opened = JSON.parse(
      execFileSync(
        "vapor-browser",
        ["open", url, "--ephemeral", "--reason", "Read public primary source text"],
        { encoding: "utf8", timeout: 15_000, stdio: ["ignore", "pipe", "pipe"] },
      ),
    );
    tabId = opened?.tabId ?? null;
    if (!tabId) return null;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2800);
    const raw = execFileSync(
      "vapor-browser",
      [
        "eval",
        tabId,
        `(() => ({
          url: location.href,
          title: document.title || "",
          text: (document.body?.innerText || "").slice(0, 12000),
          hasCaptcha: Boolean(
            document.querySelector('iframe[src*="challenges.cloudflare.com"], iframe[src*="recaptcha"], iframe[src*="hcaptcha"], .cf-turnstile')
          ) || /^(?:just a moment|attention required|verify you are human)/i.test(document.title || "")
        }))()`,
      ],
      { encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "pipe"] },
    );
    const parsed = JSON.parse(raw);
    const res = parsed?.value ?? parsed?.result ?? parsed;
    // Never wait out, click through, or bypass an anti-bot challenge.
    if (!res || res.hasCaptcha || (res.text ?? "").trim().length < 200) {
      return null;
    }
    return res;
  } catch {
    return null;
  } finally {
    if (tabId) {
      try {
        execFileSync("vapor-browser", ["close", tabId], { stdio: "ignore", timeout: 6_000 });
      } catch {
        // Ignore close failure.
      }
    }
  }
}

async function fetchPdfExtract(rawPdfUrl, displayUrl, publisher) {
  const tmpPdf = resolve(STATE_DIR, `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`);
  try {
    mkdirSync(STATE_DIR, { recursive: true });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    let pdfBytes;
    try {
      const res = await fetch(rawPdfUrl, { redirect: "follow", signal: controller.signal });
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      pdfBytes = Buffer.from(ab.slice(0, 12 * 1024 * 1024));
    } finally {
      clearTimeout(timer);
    }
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

async function fetchPrimarySourceEvidence(url) {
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
          maxBytes: 45_000,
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

  // Fetch clean Markdown body + comments for GitHub Issue and Pull Request URLs
  const ghIssueMatch =
    /^https?:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(issues|pull)\/(\d+)\/?$/.exec(url);
  if (ghIssueMatch) {
    const [, owner, repo, kindPath, num] = ghIssueMatch;
    const canonicalIssueUrl = `https://github.com/${owner}/${repo}/${kindPath}/${num}`;
    try {
      const [issueRes, commentsRes] = await Promise.all([
        fetchBoundedText(`https://api.github.com/repos/${owner}/${repo}/issues/${num}`, {
          timeoutMs: 8_000,
          maxBytes: 150_000,
          accept: "application/vnd.github+json",
        }),
        fetchBoundedText(`https://api.github.com/repos/${owner}/${repo}/issues/${num}/comments?per_page=8`, {
          timeoutMs: 8_000,
          maxBytes: 150_000,
          accept: "application/vnd.github+json",
        }).catch(() => null),
      ]);
      const issue = JSON.parse(issueRes.text);
      const comments = commentsRes ? JSON.parse(commentsRes.text) : [];
      const commentText = Array.isArray(comments)
        ? comments
            .slice(0, 6)
            .map((c) => `Comment by @${c.user?.login ?? "user"} (${c.created_at ?? "n/a"}):\n${String(c.body ?? "").slice(0, 1200)}`)
            .join("\n\n")
        : "";
      return {
        url: canonicalIssueUrl,
        title: `${issue.title ?? `${owner}/${repo}#${num}`} · Issue #${num} · ${owner}/${repo}`.slice(0, 160),
        publisher: "GitHub",
        kind: "repository",
        extract: [
          `Repository: ${owner}/${repo} (#${num}, state=${issue.state ?? "open"}, author=@${issue.user?.login ?? "unknown"}, created=${issue.created_at ?? "n/a"})`,
          `Title: ${issue.title ?? ""}`,
          `Body:\n${String(issue.body ?? "").slice(0, 7500)}`,
          commentText ? `Comments:\n${commentText}` : "",
        ]
          .filter(Boolean)
          .join("\n\n"),
      };
    } catch {
      // Fall through to generic HTML fetch.
    }
  }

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
    const { text: html, finalUrl } = await fetchBoundedText(url, { timeoutMs: 12_000, maxBytes: 900_000 });
    const canonical = canonicalizeNewsUrl(finalUrl) ?? url;
    const host = new URL(canonical).hostname;
    const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
    const pageTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, " ").trim() : host;
    const siteNameMatch = /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i.exec(html);
    const publisher = siteNameMatch ? decodeHtmlEntities(siteNameMatch[1]).trim() : host;
    const stripped = stripHtmlToText(html).slice(0, 11_000);
    if (stripped.length >= 350) {
      const kind =
        host === "arxiv.org" || host === "openreview.net"
          ? "paper"
          : host === "github.com"
            ? "repository"
            : /benchmark|eval/i.test(pageTitle)
              ? "benchmark"
              : "release";
      return {
        url: canonical,
        title: pageTitle.slice(0, 160),
        publisher,
        kind,
        extract: stripped,
      };
    }
  } catch {
    // Try ephemeral WebKit render when plain HTTP fetch fails or returns an unhydrated SPA shell.
  }

  const browserRes = fetchEphemeralBrowserExtract(url);
  if (browserRes) {
    const canonical = canonicalizeNewsUrl(browserRes.url) ?? url;
    const host = new URL(canonical).hostname;
    return {
      url: canonical,
      title: (browserRes.title || host).slice(0, 160),
      publisher: host,
      kind: "release",
      extract: browserRes.text.slice(0, 11_000),
    };
  }

  return {
    url,
    title: url,
    publisher: new URL(url).hostname,
    kind: "documentation",
    extract: "",
  };
}

export async function runResearch(limit = 4) {
  const shortlistData = readJsonSafe(SHORTLIST_PATH, null);
  const shortlist = (shortlistData?.shortlist ?? []).slice(0, limit);
  if (shortlist.length === 0) {
    console.log("[research] Shortlist is empty. Run `news.mjs sync` and `news.mjs rank` first.");
    return [];
  }

  const gscSnapshot = querySearchConsoleSnapshot();
  const researched = [];

  for (const candidate of shortlist) {
    console.log(`[research] Fetching primary sources & Ahrefs/GSC brief for: ${candidate.title}`);
    const primaryEvidence = await fetchPrimarySourceEvidence(candidate.primaryUrl);

    // If primaryUrl was a Transistor share link (TBPN-only item without HN match), search web/Algolia or skip if no non-transcript source exists
    const extraUrls = [
      ...new Set(
        candidate.items
          .map((i) => canonicalizeNewsUrl(i.url))
          .filter(
            (u) =>
              u &&
              u !== primaryEvidence.url &&
              !isBlockedPrimarySourceHost(new URL(u).hostname) &&
              !/^https?:\/\/(?:x\.com|twitter\.com|news\.ycombinator\.com|share\.transistor\.fm)\b/i.test(u),
          ),
      ),
    ].slice(0, 2);

    const extraEvidences = [];
    for (const u of extraUrls) {
      extraEvidences.push(await fetchPrimarySourceEvidence(u));
    }

    const { brief, briefPath } = buildPrivateSeoBrief(candidate, gscSnapshot);
    researched.push({
      candidate,
      primaryEvidence,
      extraEvidences,
      seoBrief: brief,
      seoBriefPath: briefPath,
    });
  }

  writeJson(RESEARCHED_PATH, {
    schemaVersion: 1,
    researchedAt: new Date().toISOString(),
    items: researched,
  });
  console.log(`[research] Completed primary-source + Ahrefs/GSC substantiation for ${researched.length} topic(s).`);
  return researched;
}

const GEMINI_TOPIC_SCHEMA = {
  type: "object",
  properties: {
    slug: { type: "string" },
    title: { type: "string" },
    dek: { type: "string" },
    seoDescription: { type: "string" },
    directAnswer: { type: "string" },
    targetQuery: { type: "string" },
    readingMinutes: { type: "integer" },
    primaryEntity: { type: "string" },
    entities: { type: "array", items: { type: "string" } },
    evidenceTable: {
      type: "object",
      properties: {
        caption: { type: "string" },
        headers: { type: "array", items: { type: "string" } },
        rows: { type: "array", items: { type: "array", items: { type: "string" } } },
      },
      required: ["caption", "headers", "rows"],
      additionalProperties: false,
    },
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          heading: { type: "string" },
          paragraphs: { type: "array", items: { type: "string" } },
          codeBlock: {
            type: "object",
            properties: {
              language: { type: "string" },
              code: { type: "string" },
            },
            required: ["language", "code"],
            additionalProperties: false,
          },
        },
        required: ["id", "heading", "paragraphs"],
        additionalProperties: false,
      },
    },
    limits: { type: "string" },
    faqs: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          answer: { type: "string" },
        },
        required: ["question", "answer"],
        additionalProperties: false,
      },
    },
    relatedLinks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          label: { type: "string" },
          href: { type: "string" },
          reason: { type: "string" },
        },
        required: ["label", "href", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: [
    "slug",
    "title",
    "dek",
    "seoDescription",
    "directAnswer",
    "targetQuery",
    "readingMinutes",
    "primaryEntity",
    "entities",
    "evidenceTable",
    "sections",
    "limits",
    "faqs",
    "relatedLinks",
  ],
  additionalProperties: false,
};

const GEMINI_REVIEW_SCHEMA = {
  type: "object",
  properties: {
    approved: { type: "boolean" },
    issues: { type: "array", items: { type: "string" } },
  },
  required: ["approved", "issues"],
  additionalProperties: false,
};

async function invokeAgyStructured(model, schema, promptText) {
  const isolatedCwd = resolve(tmpdir(), "vaportown-news-agy-empty");
  mkdirSync(isolatedCwd, { recursive: true });
  const { stdout: raw } = await execFileAsync(
    "agy",
    [
      "--disable-slash-commands",
      "--model",
      model,
      "--output-format",
      "json",
      "--json-schema",
      JSON.stringify(schema),
      `--print=${promptText}`,
    ],
    {
      cwd: isolatedCwd,
      encoding: "utf8",
      timeout: 150_000,
      maxBuffer: 16 * 1024 * 1024,
    },
  );
  const line = raw
    .trim()
    .split("\n")
    .reverse()
    .find((l) => l.trim().startsWith("{"));
  if (!line) throw new Error(`agy (${model}) returned no JSON line`);
  const envelope = JSON.parse(line);
  if (envelope.structured_output) return envelope.structured_output;
  if (typeof envelope.response === "string") return JSON.parse(envelope.response);
  throw new Error(`agy (${model}) returned no structured_output`);
}

function buildVerifiedSources(item, publishedDate) {
  const sources = [];
  const seenUrls = new Set();

  const addSource = (title, url, publisher, kind, channel) => {
    const canonical = canonicalizeNewsUrl(url);
    if (!canonical || seenUrls.has(canonical)) return;
    const host = new URL(canonical).hostname;
    if (isBlockedPrimarySourceHost(host)) return;
    seenUrls.add(canonical);
    sources.push({
      id: `src-${sources.length + 1}`,
      title: title.slice(0, 140),
      url: canonical,
      publisher: publisher.slice(0, 60),
      publishedAt: publishedDate,
      channel,
      kind,
    });
  };

  if (
    item.primaryEvidence?.url &&
    !/^https?:\/\/(?:share\.transistor\.fm|x\.com|twitter\.com|news\.ycombinator\.com)\b/i.test(
      item.primaryEvidence.url,
    )
  ) {
    addSource(
      item.primaryEvidence.title,
      item.primaryEvidence.url,
      item.primaryEvidence.publisher,
      item.primaryEvidence.kind,
      "primary",
    );
  }
  for (const ex of item.extraEvidences ?? []) {
    addSource(ex.title, ex.url, ex.publisher, ex.kind, "primary");
  }
  for (const candItem of item.candidate.items) {
    if (candItem.channel === "hacker-news" && candItem.discussionUrl) {
      addSource(
        `Hacker News discussion: ${candItem.title}`,
        candItem.discussionUrl,
        "Hacker News",
        "discussion",
        "hacker-news",
      );
    } else if (candItem.channel === "tbpn" && candItem.discussionUrl) {
      addSource(
        `TBPN episode segment: ${candItem.title}`,
        candItem.discussionUrl,
        "TBPN",
        "transcript",
        "tbpn",
      );
    } else if (candItem.channel === "x-feed" && candItem.discussionUrl) {
      addSource(
        `X thread by @${candItem.authorHandle ?? "author"}`,
        candItem.discussionUrl,
        "X",
        "discussion",
        "x-feed",
      );
    }
  }
  return sources;
}

export async function runSynthesize(limit = 4) {
  const config = readJson(CONFIG_PATH);
  const researchedData = readJsonSafe(RESEARCHED_PATH, null);
  const items = (researchedData?.items ?? []).slice(0, limit);
  if (items.length === 0) {
    console.log("[synthesize] No researched items found. Run `news.mjs research` first.");
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const existingTopicsFile = existsSync(TOPICS_PATH)
    ? readJson(TOPICS_PATH)
    : {
        schemaVersion: 1,
        meta: {
          title: "Vapor News",
          subtitle:
            "Primary-source technical briefs across coding agents, harnesses, local models, generative media, and systems engineering.",
          methodNote:
            "Each brief links primary repositories, papers, specifications, and vendor releases surfaced across TBPN episodes, Hacker News, and builder timelines.",
          updatedAt: new Date().toISOString(),
        },
        topics: [],
      };

  const topicsBySlug = new Map(existingTopicsFile.topics.map((t) => [t.slug, t]));

  const synthesizeOne = async (item) => {
    const sources = buildVerifiedSources(item, today);
    const hasPrimary = sources.some(
      (s) => s.kind !== "discussion" && s.kind !== "transcript",
    );
    const totalEvidenceChars =
      (item.primaryEvidence?.extract?.length ?? 0) +
      item.candidate.items.reduce((acc, ci) => acc + (ci.summaryText?.length ?? 0), 0);
    if (!hasPrimary || totalEvidenceChars < 350) {
      console.log(
        `[synthesize] Skipping "${item.candidate.title}" (hasPrimary=${hasPrimary}, evidenceChars=${totalEvidenceChars}).`,
      );
      return null;
    }

    console.log(`[synthesize] Drafting "${item.candidate.title}" with Gemini 4 Neon (gemini-4-neon-high)...`);
    const basePrompt = [
      "Do NOT call any tools or read any files. All evidence and writing rules are supplied inline below. Respond immediately in a single turn with the structured JSON object.",
      "You are writing a technical topic brief for https://vapor.town/news.",
      "Obey these public prose rules strictly:",
      "- Sentence case for title and all section headings. Zero two-part clickbait colons in title. Use the Oxford comma in every list of three or more items.",
      "- Sentence length & parentheticals (STYLE.md): target an average sentence length of 14 to 18 words and split any sentence before it passes 28 words. Cap inline parentheticals at one short gloss (<= 10 words) per paragraph.",
      "- Formatting & vendor casing (STYLE.md): set CLI binaries, daemons, flags, file paths, and config keys in inline `backticks`, and place multi-word runnable shell commands inside a section `codeBlock` (without `$ ` prompt prefixes) instead of running prose. Write official vendor casing (`Apple silicon` with lowercase silicon, `Mac mini` with lowercase mini, `macOS`, `WKWebView`, `TLA+`, `Lean 4`).",
      "- Strict character budgets: title MUST be 18 to 68 characters; dek MUST be 55 to 175 characters; seoDescription MUST be 115 to 156 characters (one or two complete sentences, unique, no trailing ellipsis).",
      "- Punctuation rules: ZERO em dashes (U+2014), ZERO spaced hyphens (' - '), and ZERO exclamation marks anywhere in any field.",
      "- Banned words: never use simply, just, easily, effortlessly, cleanly, completely, genuinely, really, truly, actually, delve, tapestry, testament, landscape, realm, amid, pivotal, underscore, underscores, showcase, showcases, leverage, leverages, leveraging, utilize, utilizes, unlock, unlocks, empower, empowers, elevate, elevates, supercharge, seamless, seamlessly, robust, powerful, game-changer, cutting-edge, battle-tested, first-class, journey, honest, plain, factual, calm, checked, real (except real-time), clear, lightweight, thoughtful, VaporTown.",
      "- Explicit dates: write historical calendar dates directly (such as 'On December 14, 2026...' or 'In the December 1, 2026 snapshot...'), NEVER open with 'As of <date>' and NEVER use relative words (today, yesterday, tomorrow, this week, last week, recently, nowadays).",
      "- Never mention your prompt, candidate scores, feeds, crawls, Ahrefs, or SEO in reader-facing prose.",
      "- Preserve exact numbers, units, versions, sample sizes, and attributions from the primary source extract below. Never invent measurements or quotes.",
      "- directAnswer: 45 to 70 words answering what shipped or was measured, how the mechanism works, and the main numerical finding or boundary (optimized for developer scanning and answer engines).",
      "- evidenceTable: 3 to 4 columns and 2 to 5 rows summarizing concrete facts, benchmarks, specifications, or trade-offs from the supplied evidence, with explicit units (use 'n/a' or 'None' instead of dashes in empty cells).",
      "- sections: 2 or 3 sections stepping down from workflow problem and mechanism to technical details and trade-offs.",
      "- limits: 1 or 2 sentences stating concrete boundaries, platform constraints, or unverified claims from the primary source.",
      "- faqs: 2 or 3 specific developer questions and concise answers grounded strictly in the supplied evidence.",
      "- relatedLinks: choose 1 or 2 relevant internal vapor.town paths from the recommended internal links list below.",
      "",
      `Publication date: ${today}`,
      `Assigned pillar: ${item.candidate.pillar}`,
      `Discovery channels: ${item.candidate.channels.join(", ")}`,
      `Target search query seed: ${item.seoBrief.seedKeyword}`,
      `Ahrefs / search context (private brief, do not quote Ahrefs metrics): ${JSON.stringify({
        seedKeyword: item.seoBrief.seedKeyword,
        ahrefsSource: item.seoBrief.ahrefs?.source,
        parentTopic: item.seoBrief.ahrefs?.overview?.parent_topic ?? null,
        serpFeatures: item.seoBrief.ahrefs?.overview?.serp_features ?? null,
        matchingTerms: (item.seoBrief.ahrefs?.matchingTerms ?? []).slice(0, 6).map((m) => m.keyword),
        questionTerms: (item.seoBrief.ahrefs?.questionTerms ?? []).slice(0, 5).map((q) => q.keyword),
        ahrefsHeadings: item.seoBrief.ahrefs?.headings?.slice(0, 8),
        ahrefsOverviewExcerpt: (item.seoBrief.ahrefs?.rawSnippet ?? "").slice(0, 1100),
      })}`,
      `Recommended vapor.town internal links: ${JSON.stringify(item.seoBrief.recommendedInternalLinks)}`,
      "",
      "=== DISCOVERY SIGNALS ===",
      JSON.stringify(
        item.candidate.items.map((ci) => ({
          channel: ci.channel,
          title: ci.title,
          summaryText: ci.summaryText.slice(0, 1600),
          metrics: ci.metrics,
        })),
        null,
        2,
      ),
      "",
      "=== PRIMARY SOURCE EVIDENCE ===",
      `Primary URL: ${item.primaryEvidence.url}`,
      `Title: ${item.primaryEvidence.title}`,
      `Publisher: ${item.primaryEvidence.publisher}`,
      `Extract:\n${item.primaryEvidence.extract.slice(0, 9500)}`,
      ...(item.extraEvidences ?? []).map(
        (ex) => `\nAdditional primary URL: ${ex.url}\nTitle: ${ex.title}\nExtract:\n${ex.extract.slice(0, 3500)}`,
      ),
    ].join("\n");

    let draft = await invokeAgyStructured("gemini-4-neon-high", GEMINI_TOPIC_SCHEMA, basePrompt);

    const assembleTopic = (d) => ({
      slug: d.slug,
      title: d.title,
      dek: d.dek,
      seoDescription: d.seoDescription,
      directAnswer: d.directAnswer,
      targetQuery: d.targetQuery,
      pillar: item.candidate.pillar,
      isSerendipity: Boolean(item.candidate.isSerendipitySlot),
      publishedAt: today,
      updatedAt: today,
      readingMinutes: Math.max(2, Math.min(12, Number(d.readingMinutes) || 4)),
      channels: item.candidate.channels,
      primaryEntity: d.primaryEntity || item.candidate.primaryEntity,
      entities: d.entities?.length ? d.entities.slice(0, 8) : item.candidate.entities,
      ...(item.candidate.authorHandles?.length ? { authorHandles: item.candidate.authorHandles } : {}),
      evidenceTable: d.evidenceTable,
      sections: d.sections,
      limits: d.limits,
      faqs: d.faqs,
      sources,
      relatedLinks: (d.relatedLinks ?? []).filter((r) => r.href?.startsWith("/")).slice(0, 3),
      review: {
        author: "Vapor editorial mission",
        draftedBy: "Gemini 4 Neon",
        reviewerType: "AI review",
        reviewer: "Gemini 4 Carbon",
        sourceCheckedAt: today,
      },
    });

    let candidateTopic = assembleTopic(draft);
    let check = compileNewsDataset(config, {
      ...existingTopicsFile,
      topics: [candidateTopic],
    });

    if (check.errors.length > 0) {
      console.log(`[synthesize] Repairing ${check.errors.length} compiler finding(s) with Gemini 4 Neon...`);
      const repairPrompt = [
        basePrompt,
        "",
        "=== PREVIOUS DRAFT ===",
        JSON.stringify(draft, null, 2),
        "",
        "=== COMPILER ERRORS TO FIX ===",
        check.errors.join("\n"),
        "",
        "Return the corrected JSON object fixing every listed error while keeping all facts accurate.",
      ].join("\n");
      draft = await invokeAgyStructured("gemini-4-neon-high", GEMINI_TOPIC_SCHEMA, repairPrompt);
      candidateTopic = assembleTopic(draft);
      check = compileNewsDataset(config, {
        ...existingTopicsFile,
        topics: [candidateTopic],
      });
    }

    if (check.errors.length > 0) {
      console.error(`[synthesize] Skipping ${candidateTopic.slug}; unresolved compiler errors:`, check.errors);
      return null;
    }

    // Independent model review against primary source extract
    console.log(`[synthesize] Running independent factual review (gemini-4-carbon-medium) for ${candidateTopic.slug}...`);
    const reviewPrompt = [
      "Do NOT call any tools or read any files. Respond immediately in a single turn with the JSON verdict.",
      "Audit this technical brief draft against the primary source extract.",
      "Approve ONLY if:",
      "1. Every quantitative claim, version, and attribution is supported by the primary source or discovery signals (no fabricated numbers).",
      "2. Prose obeys STYLE.md (no em dashes, no exclamation marks, no hype or unverified superlatives).",
      "3. Limits are stated accurately.",
      "",
      "=== DRAFT ===",
      JSON.stringify(candidateTopic, null, 2),
      "",
      "=== PRIMARY SOURCE EXTRACT ===",
      item.primaryEvidence.extract.slice(0, 8500),
      ...(item.extraEvidences ?? []).map(
        (ex) => `\n=== ADDITIONAL PRIMARY SOURCE (${ex.url}) ===\n${ex.extract.slice(0, 3500)}`,
      ),
      "\n=== DISCOVERY SIGNALS ===",
      JSON.stringify(
        item.candidate.items.map((ci) => ({
          channel: ci.channel,
          title: ci.title,
          summaryText: ci.summaryText.slice(0, 1200),
        })),
        null,
        2,
      ),
    ].join("\n");

    const reviewVerdict = await invokeAgyStructured("gemini-4-carbon-medium", GEMINI_REVIEW_SCHEMA, reviewPrompt);
    if (!reviewVerdict.approved && (reviewVerdict.issues ?? []).length > 0) {
      console.log(`[synthesize] Applying reviewer corrections from Gemini 4 Carbon...`);
      const fixReviewPrompt = [
        basePrompt,
        "",
        "=== CURRENT DRAFT ===",
        JSON.stringify(draft, null, 2),
        "",
        "=== INDEPENDENT REVIEWER FINDINGS ===",
        reviewVerdict.issues.join("\n"),
        "",
        "Revise the draft to resolve every reviewer finding while preserving all STYLE.md and character-budget rules.",
      ].join("\n");
      draft = await invokeAgyStructured("gemini-4-neon-high", GEMINI_TOPIC_SCHEMA, fixReviewPrompt);
      candidateTopic = assembleTopic(draft);
      check = compileNewsDataset(config, {
        ...existingTopicsFile,
        topics: [candidateTopic],
      });
      if (check.errors.length > 0) {
        console.error(`[synthesize] Post-review draft failed compiler checks:`, check.errors);
        return null;
      }
    }

    console.log(`[synthesize] Admitted /news/${candidateTopic.slug} ("${candidateTopic.title}")`);
    return candidateTopic;
  };

  // Synthesize in bounded parallel batches of 3
  for (let i = 0; i < items.length; i += 3) {
    const batch = items.slice(i, i + 3);
    const settled = await Promise.all(
      batch.map((item) =>
        synthesizeOne(item).catch((err) => {
          console.error(`[synthesize] Error on "${item.candidate.title}":`, err.message);
          return null;
        }),
      ),
    );
    for (const admitted of settled) {
      if (admitted) topicsBySlug.set(admitted.slug, admitted);
    }
  }

  const nextTopicsFile = {
    ...existingTopicsFile,
    meta: {
      ...existingTopicsFile.meta,
      updatedAt: new Date().toISOString(),
    },
    topics: [...topicsBySlug.values()].sort(
      (a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug),
    ),
  };
  writeJson(TOPICS_PATH, nextTopicsFile);
  console.log(`[synthesize] Saved ${nextTopicsFile.topics.length} total topic brief(s) to news/topics.json.`);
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
    readingMinutes: t.readingMinutes,
    channels: t.channels,
    faqs: t.faqs,
    citationUrls: t.sources.map((s) => s.url),
  }));

  return [
    "// Copyright 2026 XTE Industries LLC",
    "// SPDX-License-Identifier: FSL-1.1-MIT",
    "// Generated by scripts/news.mjs build. Do not edit by hand.",
    "",
    'import type { NewsFaqItem, NewsPillarId, NewsSourceChannel } from "@vaportown/contracts";',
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
    "  readonly readingMinutes: number;",
    '  readonly channels: readonly Exclude<NewsSourceChannel, "primary">[];',
    "  readonly faqs: readonly NewsFaqItem[];",
    "  readonly citationUrls: readonly string[];",
    "}",
    "",
    `export const NEWS_NAV_ITEMS: readonly NewsNavItem[] = ${JSON.stringify(navItems, null, 2)};`,
    "",
    "export function newsSitemapPaths(): readonly string[] {",
    '  const paths: string[] = ["/news", "/news.md", "/news/rss.xml"];',
    "  for (const item of NEWS_NAV_ITEMS) {",
    "    paths.push(`/news/${item.slug}`, `/news/${item.slug}.md`);",
    "  }",
    "  return paths;",
    "}",
    "",
  ].join("\n");
}

export function cmdBuild() {
  const config = readJson(CONFIG_PATH);
  const topicsFile = readJson(TOPICS_PATH);
  const { dataset, errors } = compileNewsDataset(config, topicsFile);
  if (errors.length > 0) {
    console.error("News dataset compilation failed:");
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  const jsonBytes = `${JSON.stringify(dataset, null, 2)}\n`;
  mkdirSync(dirname(WEB_DATA_OUT), { recursive: true });
  mkdirSync(PUBLIC_NEWS_DIR, { recursive: true });

  writeFileSync(WEB_DATA_OUT, jsonBytes, "utf8");
  writeFileSync(PUBLIC_JSON_OUT, jsonBytes, "utf8");
  writeFileSync(WEB_NAV_OUT, renderNewsNavModule(dataset), "utf8");
  writeFileSync(PUBLIC_MD_OUT, renderNewsIndexMarkdown(dataset), "utf8");

  const rssXml = renderNewsRssXml(dataset);
  writeFileSync(resolve(PUBLIC_NEWS_DIR, "rss.xml"), rssXml, "utf8");
  writeFileSync(resolve(PUBLIC_NEWS_DIR, "feed.xml"), rssXml, "utf8");

  const expectedMdNames = new Set(dataset.topics.map((t) => `${t.slug}.md`));
  for (const existing of readdirSync(PUBLIC_NEWS_DIR)) {
    if (existing.endsWith(".md") && !expectedMdNames.has(existing)) {
      rmSync(resolve(PUBLIC_NEWS_DIR, existing));
    }
  }
  for (const topic of dataset.topics) {
    writeFileSync(
      resolve(PUBLIC_NEWS_DIR, `${topic.slug}.md`),
      renderNewsTopicMarkdown(topic),
      "utf8",
    );
  }

  console.log(
    `Compiled /news dataset (${dataset.stats.totalTopics} topics, ${dataset.stats.multiSourceTopics} multi-source, ${dataset.stats.serendipityTopics} exploration, ${dataset.stats.totalPrimarySources} primary citations).`,
  );
}

export function cmdCheck() {
  const config = readJson(CONFIG_PATH);
  const topicsFile = readJson(TOPICS_PATH);
  const { dataset, errors } = compileNewsDataset(config, topicsFile);
  const failures = [...errors];

  const expectedJson = `${JSON.stringify(dataset, null, 2)}\n`;
  const expectedNav = renderNewsNavModule(dataset);
  const expectedIndexMd = renderNewsIndexMarkdown(dataset);
  const expectedRss = renderNewsRssXml(dataset);

  for (const [label, filePath, expected] of [
    ["apps/web/src/data/news.generated.json", WEB_DATA_OUT, expectedJson],
    ["apps/web/public/news.json", PUBLIC_JSON_OUT, expectedJson],
    ["apps/web/src/data/news-nav.ts", WEB_NAV_OUT, expectedNav],
    ["apps/web/public/news.md", PUBLIC_MD_OUT, expectedIndexMd],
    ["apps/web/public/news/rss.xml", resolve(PUBLIC_NEWS_DIR, "rss.xml"), expectedRss],
    ["apps/web/public/news/feed.xml", resolve(PUBLIC_NEWS_DIR, "feed.xml"), expectedRss],
  ]) {
    if (!existsSync(filePath)) {
      failures.push(`${label} is missing. Run \`npm run news:build\`.`);
    } else if (readFileSync(filePath, "utf8") !== expected) {
      failures.push(`${label} is out of date. Run \`npm run news:build\`.`);
    }
  }

  for (const topic of dataset.topics) {
    const mdPath = resolve(PUBLIC_NEWS_DIR, `${topic.slug}.md`);
    const expectedTopicMd = renderNewsTopicMarkdown(topic);
    if (!existsSync(mdPath)) {
      failures.push(`apps/web/public/news/${topic.slug}.md is missing.`);
    } else if (readFileSync(mdPath, "utf8") !== expectedTopicMd) {
      failures.push(`apps/web/public/news/${topic.slug}.md is out of date.`);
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
  const watermarks = readJson(WATERMARKS_PATH);
  const config = readJson(CONFIG_PATH);
  const topicsFile = existsSync(TOPICS_PATH)
    ? readJson(TOPICS_PATH)
    : { schemaVersion: 1, meta: { title: "Vapor News", subtitle: "-", methodNote: "-", updatedAt: new Date().toISOString() }, topics: [] };
  const { dataset } = compileNewsDataset(config, topicsFile);
  const xState = readJsonSafe(X_CANDIDATES_PATH, { status: "unscanned", items: [] });
  const ahrefs = checkAhrefsApiHeadroom();

  console.log("=== Vapor News Status ===");
  console.log(`TBPN watermark: guid=${watermarks.tbpn.lastEpisodeGuid ?? "none"} (${watermarks.tbpn.lastPublishedAt ?? "never"})`);
  console.log(`HN watermark:   ${watermarks.hackerNews.lastWindowEnd ?? "never"}`);
  console.log(`X feed state:   status=${xState.status} (${(xState.items ?? []).length} cached posts)`);
  console.log(
    `Ahrefs quota:   API=${ahrefs.available ? "ready" : "fallback-to-vapor-browser"} (${ahrefs.remainingUnits} API units remaining; reset=${ahrefs.resetDate ?? "unknown"})`,
  );
  console.log(
    `Published:      ${dataset.stats.totalTopics} topics (${dataset.stats.multiSourceTopics} multi-source, ${dataset.stats.serendipityTopics} exploration)`,
  );
  console.log(`Pillar spread:  ${JSON.stringify(dataset.stats.pillarCounts)}`);
}

export async function runNewsCli(argv = process.argv.slice(2)) {
  const subcmd = argv[0] ?? "status";
  const restArgs = argv.slice(1);
  const limitArg = Number.parseInt(optionValue(restArgs, "--limit") ?? "4", 10);

  switch (subcmd) {
    case "sync":
      await syncTbpn();
      await syncHackerNews();
      break;
    case "sync-tbpn":
      await syncTbpn();
      break;
    case "sync-hn":
      await syncHackerNews();
      break;
    case "rank":
      runRank(limitArg);
      break;
    case "research":
      await runResearch(limitArg);
      break;
    case "synthesize":
      await runSynthesize(limitArg);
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
      console.error(`Unknown subcommand "${subcmd}". Use sync, rank, research, synthesize, build, check, or status.`);
      process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await runNewsCli();
}
