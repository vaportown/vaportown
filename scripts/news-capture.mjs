// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { join } from "node:path";
import { canonicalizeNewsUrl } from "../packages/domain/src/news.ts";
import { fetchBoundedText } from "./news-http.mjs";
import { fingerprint, mapLimit, readState, writeState } from "./news-state.mjs";

const hour = 3_600_000;
const firebase = "https://hacker-news.firebaseio.com/v0/";

export async function collectHn({ state, minScore, nowMs, getText = fetchBoundedText,
  topLimit = 85, newLimit = 45, concurrency = 10 }) {
  const file = join(state, "candidates-hn.json");
  const previous = readState(file);
  const end = Math.floor(nowMs / 1000);
  // Revisit the last 36 hours to catch stories that crossed the threshold
  // late. Paginate older missed days separately so a burst cannot hide them.
  const prior = Date.parse(previous?.lastWindowEnd);
  const start = Math.max(nowMs - 7 * 24 * hour, Math.min(Number.isFinite(prior) ? prior : nowMs, nowMs - 36 * hour));
  const cutoff = Math.floor(start / 1000);
  const load = async url => JSON.parse((await getText(url, { timeoutMs: 10_000, maxBytes: 1_500_000 })).text);
  const errors = [];
  const byId = new Map();
  const dead = new Set();
  function add({ id, type, dead: removed, deleted, title, time, score, url, by, descendants }) {
    if (!Number.isSafeInteger(id)) return;
    if (removed || deleted) {
      dead.add(id);
      byId.delete(id);
      return;
    }
    if (type !== "story" || dead.has(id) || !title?.trim() || !(score >= minScore) ||
        !(time >= cutoff && time <= end)) return;
    const discussionUrl = "https://news.ycombinator.com/item?id=" + id;
    const external = typeof url === "string" && canonicalizeNewsUrl(url);
    if (!external) return;
    byId.set(id, {
      id: "hn:" + id, channel: "hacker-news", title: title.trim(), summaryText: title.trim(),
      url: external, discussionUrl, authorHandle: by, publishedAt: new Date(time * 1000).toISOString(),
      metrics: { hnScore: score, hnComments: descendants ?? 0 },
    });
  }
  let archived = 0;
  async function history(from = cutoff, through = end) {
    let pages = 1;
    for (let page = 0; page < Math.min(pages, 10); page++) {
      const filters = "created_at_i>=" + from + ",created_at_i<=" + through + ",points>=" + minScore;
      const params = new URLSearchParams({ tags: "story", numericFilters: filters, hitsPerPage: "100", page: String(page) });
      const result = await load("https://hn.algolia.com/api/v1/search_by_date?" + params);
      if (!Array.isArray(result.hits) || !Number.isInteger(result.nbPages)) throw new Error("Invalid HN archive");
      // Algolia caps a query at 1,000 hits. Split busy catch-up periods at
      // whole seconds before advancing the cursor, without overlapping a boundary.
      if (page === 0 && (result.nbHits > 1000 || result.nbPages > 10)) {
        if (through - from < 3600) throw new Error("Truncated HN window");
        const midpoint = Math.floor((from + through) / 2);
        await history(midpoint + 1, through);
        await history(from, midpoint);
        return;
      }
      pages = result.nbPages;
      archived += result.hits.length;
      for (const hit of result.hits) {
        add({ id: Number(hit.objectID), type: "story", title: hit.title, url: hit.url,
          time: hit.created_at_i, score: hit.points, by: hit.author, descendants: hit.num_comments });
      }
    }
  }
  async function list(name, limit) {
    try {
      const ids = await load(firebase + name + ".json");
      if (!Array.isArray(ids) || !ids.length) throw new Error("Empty HN list");
      return ids.filter(Number.isSafeInteger).slice(0, limit);
    } catch {
      errors.push(name + " unavailable");
      return [];
    }
  }
  const [top, fresh] = await Promise.all([
    list("topstories", topLimit), list("newstories", newLimit),
    history().catch(() => errors.push("archive unavailable")),
  ]);
  const ids = [...new Set([...top, ...fresh])];
  let failed = 0;
  const articles = await mapLimit(ids, concurrency, async id => {
    try {
      const result = await load(firebase + "item/" + id + ".json");
      if (result?.id === id) return result;
    } catch {}
    failed++;
  });
  for (const article of articles) if (article) add(article);
  if (failed > ids.length * 0.1) errors.push("missing HN items");
  if (!byId.size && errors.length) throw new Error(errors.join(", "));
  const syncedAt = new Date(nowMs).toISOString();
  const result = {
    schemaVersion: 1, status: errors.length ? "partial" : "ok", errors, syncedAt,
    windowStart: new Date(start).toISOString(), lastWindowEnd: errors.length ? previous?.lastWindowEnd : syncedAt,
    totalFetched: ids.length - failed, archived, failed,
    items: [...byId.values()].sort((a, b) => b.metrics.hnScore - a.metrics.hnScore || a.id.localeCompare(b.id)),
  };
  writeState(file, result);
  return result;
}

export function currentItems(capture, now, since = now - 24 * hour) {
  const stamp = Date.parse(capture?.scannedAt ?? capture?.syncedAt);
  if (!(stamp >= since && stamp <= now) || !["ok", "partial"].includes(capture?.status)) return [];
  return capture.items.filter(i => {
    const time = Date.parse(i.publishedAt);
    const window = i.channel === "hacker-news" && Date.parse(capture.windowStart);
    const oldest = window ? Math.max(now - 7 * 24 * hour, window - 1000) : now - (i.channel === "tbpn" ? 96 : 48) * hour;
    return time <= now && time >= oldest;
  });
}

// Run each source independently. Save the incomplete run first so an
// interruption cannot accidentally promote a previous day's shortlist.
export async function collectSources({ state, jobs, clock = Date.now, retry = false }) {
  const file = join(state, "coverage.json");
  const now = clock();
  const previous = retry ? readState(file) : null;
  const started = Date.parse(previous?.startedAt);
  const resume = started <= now && now - started < 6 * hour;
  const report = { startedAt: new Date(resume ? started : now).toISOString(), sources: {} };
  // A successful source is reusable within a pass only when its exact
  // capture still exists. Record reused results before starting new work.
  if (resume) {
    for (const key of Object.keys(jobs)) {
      const source = previous.sources?.[key];
      if (source?.status !== "ok" || !source.captureId) continue;
      const data = readState(join(state, "candidates-" + key + ".json"));
      const at = Date.parse(data?.syncedAt ?? data?.scannedAt);
      if (at >= started && at <= now && fingerprint(data) === source.captureId) report.sources[key] = source;
    }
  }
  writeState(file, report);
  await Promise.all(Object.entries(jobs).map(async ([key, run]) => {
    if (report.sources[key]) return;
    try {
      const data = await run();
      report.sources[key] = {
        status: data.status, items: data.items.length, errors: data.errors, captureId: fingerprint(data),
        episodes: data.reports, recentEpisodes: data.recentEpisodes, pending: data.pending, remaining: data.remaining,
        feedError: data.feedError, videoError: data.videoError,
        failed: data.failed, windowStart: data.windowStart,
      };
    } catch (error) {
      report.sources[key] = { status: "failed", error: String(error.message).split("\n")[0].slice(0, 180), items: 0 };
    }
    writeState(file, report);
  }));
  report.finishedAt = new Date(clock()).toISOString();
  report.complete = ["tbpn", "hn", "x"].every(key => report.sources[key]?.status === "ok");
  writeState(file, report);
  return report;
}
