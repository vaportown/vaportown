// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import fc from "fast-check";
import { formatNewsProvenanceNote } from "@vaportown/domain";
import { verifyNewsArticle, verifyNewsPublication } from "../../scripts/content-news.mjs";
import { newsFiles } from "../../scripts/news-files.mjs";
import { passages, serialize } from "../../scripts/content-review.mjs";
import { scopeOf } from "../../scripts/content-leads.mjs";

const review = {
  author: "Editor", draftedBy: "Draft", reviewer: "Reviewer", reviewerType: "AI review" as const,
  sourceCheckedAt: "2026-01-03",
};
const note = formatNewsProvenanceNote(review);
const heading = "<h2>Primary sources</h2>";

function metadata(urls: string[], slug = "example", date = "2026-01-03", updated = date, headline = "Sample brief") {
  const article = { headline, "@type": "NewsArticle", url: "https://vapor.town/news/" + slug, citation: urls,
    datePublished: date + "T12:00:00Z", dateModified: updated + "T12:00:00Z" };
  return '<script type="application/ld+json">' + JSON.stringify({ "@graph": [article] }) + "</script>";
}

const page = (sources: string, footer = note, title = "Sample brief") =>
  "<article><h1>" + title + "</h1>" + heading + "<ul>" + sources + "</ul><p>" + footer + "</p></article>";

it("compares the visible source titles, URLs, and review on the same brief", () => {
  fc.assert(fc.property(fc.uniqueArray(fc.integer({ min: 1, max: 500 }), { minLength: 2, maxLength: 6 }),
    fc.nat(), (ids, n) => {
      const sources = ids.map(id => ({ title: "One & " + id, url: "https://example.org/" + id + "?x=1&y=2" }));
      const html = sources.map(({ title, url }) =>
        '<li><a href="' + url.replace("&", "&amp;") + '">' + title.replace("&", "&amp;") + "</a></li>");
      const topic = { title: "Sample `brief`", sources, review, slug: "example", publishedAt: "2026-01-03", updatedAt: "2026-01-03" };
      const urls = sources.map(source => source.url);
      const check = (markup: string, graph = metadata(urls)) =>
        verifyNewsArticle("news/example/index.html", graph + markup, topic);
      check(page(html.join("")));
      assert.throws(() => check(page(html.join(""), note, "Another brief")), /example.*headline/);
      for (const graph of [
        "", metadata(urls.slice(1)), metadata(urls, "another"), metadata(urls, "example", "2026-01-02"),
        metadata(urls).replace("T12:00:00Z", "Tinvalid"), metadata(urls).replace("Sample brief", "Another brief"),
      ]) {
        assert.throws(() => check(page(html.join("")), graph), /example.*NewsArticle/);
      }
      const i = n % sources.length;
      const other = (i + 1) % sources.length;
      const original = html[i]!;
      for (const damaged of [
        "", original + original, "<!--" + original + "-->", "<template>" + original + "</template>",
        '<li hidden>' + original.replace("<li>", ""), original.replace("<a ", '<a style="display:none" '),
        original.replace("/" + ids[i] + "?", "/" + ids[other] + "?"),
        original.replace("&amp; " + ids[i] + "</a>", "&amp; " + ids[other] + "</a>"),
      ]) {
        const changed = html.slice();
        changed[i] = damaged;
        assert.throws(() => check(page(changed.join(""))), /example.*sources/i);
      }
      assert.throws(() => check(page(html.join(""), note.replace("01-03", "01-04"))), /example.*review/);
      assert.throws(() => check(page(html.join(""), "<!--" + note + "-->")), /example.*review/);
      assert.throws(() => check(page(html.join(""), "<span hidden>" + note + "</span>")), /example.*review/);
    }), { numRuns: 24 });
});

it("checks both RSS names, the JSON feed, and Markdown against the archive", () => {
  const read = (name: string) => JSON.parse(readFileSync(name, "utf8"));
  const { files, dataset } = newsFiles(read("news/config.json"), read("news/topics.json"));
  const html = new Map<string, string>();
  for (const topic of dataset.topics) {
    const links = topic.sources.map((source: { title: string; url: string }) =>
      '<li><a href="' + source.url + '">' + source.title.replaceAll("&", "&amp;").replaceAll("<", "&lt;") + "</a></li>");
    const title = topic.title.replace(/`([^`]+)`/g, "$1");
    const graph = metadata(topic.sources.map((s: { url: string }) => s.url),
      topic.slug, topic.publishedAt, topic.updatedAt, title);
    const brief = page(links.join(""), formatNewsProvenanceNote(topic.review), title.replaceAll("&", "&amp;").replaceAll("<", "&lt;"));
    html.set("news/" + topic.slug + "/index.html", graph + brief);
  }
  const check = (changed?: string) => verifyNewsPublication(dataset, files,
    (name: string) => name === changed ? "stale" : files.get(name) ?? html.get(name));
  check();
  for (const name of ["news.json", "news.md", "news/rss.xml", "news/feed.xml", "news/" + dataset.topics[0].slug + ".md"]) {
    assert.ok(files.has(name));
    assert.throws(() => check(name), /news.*out of date/);
  }
  assert.equal(scopeOf("news.json"), "feed");
  assert.equal(scopeOf("news/feed.xml"), "feed");
  assert.equal(scopeOf("newsroom/index.html"), "current");
});

it("rejects impossible calendar dates before emitting a feed or a review note", () => {
  const config = JSON.parse(readFileSync("news/config.json", "utf8"));
  const archive = JSON.parse(readFileSync("news/topics.json", "utf8"));
  const topic = archive.topics[0];
  const compile = (fields: object) => newsFiles(config, { ...archive, topics: [{ ...topic, ...fields }] });
  fc.assert(fc.property(fc.integer({ min: 1900, max: 2100 }), year => {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const valid = year + (leap ? "-02-29" : "-02-28");
    const invalid = year + (leap ? "-02-30" : "-02-29");
    compile({ updatedAt: valid, review: { ...review, sourceCheckedAt: valid } });
    assert.throws(() => compile({ review: { ...review, sourceCheckedAt: invalid } }), /sourceCheckedAt/);
    assert.throws(() => compile({ publishedAt: invalid }), /publishedAt/);
    assert.throws(() => compile({ updatedAt: invalid }), /updatedAt/);
    assert.throws(() => compile({ sources: [{ ...topic.sources[0], publishedAt: invalid }] }), /publishedAt/);
  }), { numRuns: 12, examples: [[1900], [2000], [2100]] });
});

it("keeps the list name and source line for a feed value shared with a code sample", () => {
  fc.assert(fc.property(fc.array(fc.string({ maxLength: 15 }), { maxLength: 16 }), entries => {
    const topic = { entities: [...entries, "Linux", "macOS"], review: { sourceCheckedAt: "2026-01-03" } };
    const feed = JSON.stringify({ topics: [topic] }, null, 2);
    const rows = passages("news.json", feed);
    const linux = rows.filter(row => row.text.endsWith('"Linux",')).at(-1)!;
    assert.ok(linux.text.includes('"entities"'));
    assert.ok(linux.signals.includes("compatibility"));
    assert.equal(feed.split("\n")[linux.extractedLine - 1].trim(), '"Linux",');
    assert.ok(rows.some(row => row.text === '"sourceCheckedAt": "2026-01-03"'));
    assert.ok(!serialize(rows).includes('> "Linux",'));
  }), { numRuns: 30 });
});
