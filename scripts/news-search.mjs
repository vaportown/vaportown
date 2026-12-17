#!/usr/bin/env node
// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// The standalone command refreshes the private report even on a day without leads.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { mapLimit, readState, STATE_DIR, writeState } from "./news-state.mjs";
import { pacificDate, searchConsoleReader, shiftDate, summarizeRows, validDate } from "./search-lift.mjs";

const NEWS_FILTER = "^https?://(www[.])?vapor[.]town/news($|[./?#])";
const NEWS = new RegExp(NEWS_FILTER);
const DAY = 86_400_000;
const ROW_LIMIT = 25_000;

function parseRow({ keys, clicks, impressions, ctr, position }, dimensions, start, end) {
  if (!Array.isArray(keys) || keys.length !== dimensions.length ||
      !keys.every(k => typeof k === "string" && k.length) ||
      !validDate(keys[0]) || keys[0] < start || keys[0] > end ||
      (keys.length > 1 && !NEWS.test(keys[1])) ||
      ![clicks, impressions, ctr, position].every(n => Number.isFinite(n) && n >= 0) ||
      !Number.isSafeInteger(clicks) || !Number.isSafeInteger(impressions)) {
    throw new Error("Invalid Search Console row");
  }
  return { ...Object.fromEntries(dimensions.map((key, i) => [key, keys[i]])), clicks, impressions, ctr, position };
}

function groupRows(rows, byQuery) {
  const groups = Map.groupBy(rows, row => JSON.stringify([row.page, row.query]));
  return [...groups.values()].map(group => {
    const { page, query } = group[0];
    const { metrics } = summarizeRows(group, group[0].date, group.at(-1).date);
    if (byQuery) return { page, query, ...metrics };
    return { page, ...metrics, daily: group.map(({ page, ...row }) => row) };
  }).sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks);
}

function period(daily, pages, pageQueries, errors) {
  const metrics = daily.length ? summarizeRows(daily, daily[0].date, daily.at(-1).date).metrics : null;
  const total = (rows, field) => rows.reduce((sum, row) => sum + row[field], 0);
  if (metrics && !errors.includes("pages_unavailable") &&
      ["clicks", "impressions"].some(key => total(pages, key) !== metrics[key])) {
    errors.push("page_totals_differ");
  }
  const disclosedQueryImpressions = errors.includes("pageQueries_unavailable") || !metrics
    ? null : total(pageQueries, "impressions");
  return { metrics, disclosedQueryImpressions, daily, pages: groupRows(pages, false),
    pageQueries: groupRows(pageQueries, true) };
}

export async function newsAnalytics(analytics, now) {
  const endDate = pacificDate(now);
  const startDate = shiftDate(endDate, -27);
  const request = {
    startDate, endDate, type: "web", aggregationType: "byPage", rowLimit: ROW_LIMIT,
    dimensionFilterGroups: [{ groupType: "and", filters: [
      { dimension: "page", operator: "includingRegex", expression: NEWS_FILTER },
    ] }],
  };
  const errors = [];
  const incompleteDates = [];
  async function read(view, dimensions, dataState) {
    try {
      const data = await analytics({ ...request, dimensions, dataState });
      if (data.responseAggregationType !== "byPage") throw new Error("Expected page-level totals");
      const rows = (data.rows ?? []).map(row => parseRow(row, dimensions, startDate, endDate));
      const first = data.metadata?.first_incomplete_date ?? data.metadata?.firstIncompleteDate;
      if (first != null) {
        if (!validDate(first)) throw new Error("Invalid incomplete date");
        incompleteDates.push(first);
      }
      if (rows.length >= ROW_LIMIT) errors.push(view + "_row_limit");
      return rows.sort((a, b) => a.date.localeCompare(b.date));
    } catch {
      errors.push(view + "_unavailable");
      return [];
    }
  }

  // Ask Google which dates are final. A missing date can mean no reported rows.
  // Keep the date on each detail request so a cutoff never splits a page total.
  const [confirmed, all, pages, queries] = await Promise.all([
    read("final", ["date"], "final"),
    read("daily", ["date"], "all"),
    read("pages", ["date", "page"], "all"),
    read("pageQueries", ["date", "page", "query"], "all"),
  ]);
  const firstIncompleteDate = incompleteDates.sort()[0] ?? null;
  const final = confirmed.filter(row => !firstIncompleteDate || row.date < firstIncompleteDate);
  if (final.length !== confirmed.length) errors.push("finality_changed");
  const dates = new Set(final.map(row => row.date));
  const isFinal = row => dates.has(row.date);
  const provisional = row => !isFinal(row);
  const finalRows = period(final, pages.filter(isFinal), queries.filter(isFinal), errors);
  const provisionalRows = period(all.filter(provisional), pages.filter(provisional), queries.filter(provisional), errors);
  return {
    startDate, endDate, timeZone: "America/Los_Angeles", type: "web", aggregationType: "byPage",
    firstIncompleteDate, errors: [...new Set(errors)].sort(),
    limits: "Dates without rows are absent. Google may withhold queries or return only top rows. Use daily totals for clicks and impressions.",
    final: finalRows, provisional: provisionalRows,
  };
}

// The reporting date uses Puerto Rico time. With no UTC instant, wait until
// the full date has elapsed before counting the first 48 hours.
export function inspectionDue(topic, now) {
  if (typeof topic?.slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic.slug) ||
      !validDate(topic.publishedAt)) return null;
  const start = topic.publishedTime ?? shiftDate(topic.publishedAt, 1) + "T04:00:00Z";
  if (typeof start !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(start) ||
      !validDate(start.slice(0, 10))) return null;
  const age = now.getTime() - Date.parse(start);
  if (!Number.isFinite(age) || age < 2 * DAY || age > 28 * DAY) return null;
  return { page: "https://vapor.town/news/" + topic.slug, published: topic.publishedTime ?? topic.publishedAt,
    milestone: age >= 7 * DAY ? "7d" : "48h" };
}

async function inspectDue(inspect, topics, state, now) {
  const file = resolve(state, "search-inspections.json");
  const history = readState(file, []);
  const due = topics.map(topic => inspectionDue(topic, now)).filter(target => target &&
    !history.some(row => row.page === target.page && row.milestone === target.milestone && row.published === target.published));
  const results = await mapLimit(due.slice(0, 12), 4, async target => {
    try {
      const data = await inspect(target.page);
      const row = data.inspectionResult.indexStatusResult;
      if (!["PASS", "FAIL", "NEUTRAL"].includes(row.verdict)) throw new Error("Indexing status unknown");
      const { verdict, coverageState, lastCrawlTime, googleCanonical, userCanonical } = row;
      return { ...target, checkedAt: now.toISOString(), verdict, coverageState, lastCrawlTime, googleCanonical, userCanonical };
    } catch {
      return { ...target, error: "inspection_unavailable" };
    }
  });
  const completed = results.filter(row => !row.error);
  if (completed.length) writeState(file, [...history, ...completed]);
  return { results, deferred: due.length - results.length, failed: results.length - completed.length };
}

export async function refreshNewsSearch({ reader = searchConsoleReader, state = STATE_DIR, now = new Date(),
  topics = JSON.parse(readFileSync(new URL("../news/topics.json", import.meta.url), "utf8")).topics } = {}) {
  const recordedAt = now.toISOString();
  let report;
  try {
    const { analytics, inspect, domain } = await reader(8_000);
    if (domain !== "vapor.town") throw new Error("Wrong Search Console property");
    const [web, inspections] = await Promise.all([
      newsAnalytics(analytics, now),
      inspectDue(inspect, topics, state, now).catch(() => null),
    ]);
    if (!inspections || inspections.failed || inspections.deferred) web.errors.push("inspections_incomplete");
    const hasRows = web.final.daily.length || web.provisional.daily.length;
    const status = web.errors.length ? "partial" : hasRows ? "ok" : "no_data";
    report = { recordedAt, status, ...web, inspections };
  } catch {
    report = { recordedAt, status: "unavailable", errors: ["search_console_unavailable"] };
  }
  const file = recordedAt.replaceAll(":", "-") + "-search-console.json";
  writeState(resolve(state, "briefs", file), report);
  return { recordedAt, file, status: report.status, errors: report.errors };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // Keep queries, providers' error bodies, and analytics out of the Mission log.
  console.log(JSON.stringify(await refreshNewsSearch()));
}
