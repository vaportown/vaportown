// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { it } from "node:test";
import fc from "fast-check";
import { parseFragment } from "parse5";
import { elements, text } from "../support/html.ts";
import { loadBlogBundle } from "../../apps/web/blog/build.mjs";
import { renderLandingRouteHtml } from "../../apps/web/blog/landing-prerender.mjs";
import { newsBookmarks } from "../../apps/web/src/lib/news-bookmarks.ts";
import { compileNewsDataset, formatNewsProvenanceNote, isNewsDataset, newsCitations, newsPublicationDates, newsSourceGroups } from "@vaportown/domain";
import { verifyNewsArticle, verifyNewsPublication, verifyNewsSitemap } from "../../scripts/content-news.mjs";
import { newsFiles } from "../../scripts/news-files.mjs";
import { passages, serialize } from "../../scripts/content-review.mjs";
import { scopeOf } from "../../scripts/content-leads.mjs";

const review = {
  author: "Editor", draftedBy: "Draft", reviewer: "Reviewer", reviewerType: "AI review" as const,
  sourceCheckedAt: "2026-01-03",
};
const note = formatNewsProvenanceNote(review);
const heading = "<h2>Primary sources</h2>";

it("keeps both bookmark formats on the same static heading for every article", async () => {
  const bundle = await loadBlogBundle();
  const load = (file: string) => JSON.parse(readFileSync(file, "utf8"));
  const { dataset, files } = newsFiles(load("news/config.json"), load("news/topics.json"));
  for (const topic of dataset.topics) {
    const path = "/news/" + topic.slug;
    const markdown = files.get(path.slice(1) + ".md");
    const rendered = parseFragment(renderLandingRouteHtml(path, bundle, markdown));
    const headings = elements(rendered, "h2");
    const expected = newsBookmarks(topic);
    assert.equal(headings.length, expected.length, path);
    const seen = new Set<string>();
    for (const [i, { id, alias, heading }] of expected.entries()) {
      const h2 = headings[i]!;
      assert.equal(text(h2), heading.replaceAll("`", ""), path);
      const targets = [h2, ...elements(h2, "span")].flatMap(node =>
        node.attrs.filter(a => a.name === "id").map(a => a.value));
      assert.deepEqual(targets, alias ? [id, alias] : [id], path);
      for (const target of targets) {
        assert.ok(!seen.has(target), path + "#" + target);
        seen.add(target);
      }
    }
    for (const { id } of topic.sections) assert.ok(seen.has(id), path + "#" + id);
    assert.ok(seen.has("sources") && seen.has("primary-sources"));
    assert.throws(() => renderLandingRouteHtml(path, bundle, markdown.replace("\n## ", "\n## Wrong ")),
      /Unexpected Markdown section/);
    assert.throws(() => renderLandingRouteHtml(path, bundle, markdown.replace("\n## ", "\n### ")),
      /section bookmarks/);
  }
});

it("reserves reader landmarks and never lets a heading take another section's bookmark", () => {
  const config = JSON.parse(readFileSync("news/config.json", "utf8"));
  const archive = JSON.parse(readFileSync("news/topics.json", "utf8"));
  const { dataset } = compileNewsDataset(config, archive);
  const lead = dataset.topics[0]!;
  const original = lead.sections[0]!;
  const sections = [
    { ...original, id: "kept", heading: "Another heading" },
    { ...original, id: "another-heading", heading: "Kept" },
    { ...original, id: "limits-test", heading: "Limits" },
    { ...original, id: "first", heading: "Read `usage.cost`" },
    { ...original, id: "second", heading: "Read usage.cost" },
  ];
  const story = { ...lead, sections };
  const entries = newsBookmarks(story);
  const ids = entries.flatMap(({ id, alias }) => alias ? [id, alias] : [id]);
  assert.equal(ids.length, new Set(ids).size);
  assert.equal(entries.find(e => e.id === "first")?.alias, "read-usagecost");
  assert.equal(entries.find(e => e.id === "second")?.alias, undefined);
  assert.ok(isNewsDataset({ ...dataset, topics: [story] }));
  for (const id of ["kept", "root", "table-title", "sources", "discussion", "limits", "questions",
    "correction", "related", "evidence", "two words", "invalid#hash"]) {
    const topics = [{ ...lead, sections: [...sections, { ...original, id }] }];
    assert.equal(isNewsDataset({ ...dataset, topics }), false, id);
    assert.ok(compileNewsDataset(config, { ...archive, topics }).errors.some(e => e.includes("section id")), id);
  }
});

function escapeHtml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function sourceLink({ title, url }: { title: string; url: string }) {
  return '<li><a href="' + escapeHtml(url) + '">' + escapeHtml(title) + "</a></li>";
}

function metadata(urls: string[], slug = "example", date = "2026-01-03", updated = date, headline = "Sample brief") {
  const article = { headline, "@type": "NewsArticle", url: "https://vapor.town/news/" + slug, citation: urls,
    author: { "@type": "Organization", name: "Vapor News", url: "https://vapor.town/news#reporting" },
    image: "https://vapor.town/og/news-" + slug + ".png", datePublished: date, dateModified: updated };
  return '<script type="application/ld+json">' + JSON.stringify({ "@graph": [article] }) + "</script>";
}

const page = (sources: string, footer = note, title = "Sample brief") =>
  "<article><h1>" + title + "</h1>" + heading + "<ul>" + sources + "</ul><p>" + footer + "</p></article>";

it("compares the visible source titles, URLs, and review on the same brief", () => {
  fc.assert(fc.property(fc.uniqueArray(fc.integer({ min: 1, max: 500 }), { minLength: 2, maxLength: 6 }),
    fc.nat(), (ids, n) => {
      const sources = ids.map(id => ({ channel: "primary", kind: "report", title: 'One & "Two" & ' + id, url: "https://example.org/" + id + "?x=1&y=2&z=3" }));
      const html = sources.map(sourceLink);
      const topic = { title: "Sample `brief`", sources, review, slug: "example", publishedAt: "2026-01-03", updatedAt: "2026-01-03" };
      const urls = sources.map(source => source.url);
      const check = (markup: string, graph = metadata(urls)) =>
        verifyNewsArticle("news/example/index.html", graph + markup, topic);
      check(page(html.join("")));
      assert.throws(() => check(page(html.join(""), note, "Another brief")), /example.*headline/);
      for (const graph of [
        "", metadata(urls.slice(1)), metadata(urls, "another"), metadata(urls, "example", "2026-01-02"),
        metadata(urls).replace("2026-01-03", "2026-01-03T12:00:00Z"), metadata(urls).replace("Sample brief", "Another brief"),
        metadata(urls).replace("news-example.png", "vapor-blog.png"), metadata(urls).replace("#reporting", "#other"),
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
        "<details>" + original + "</details>", "<dialog>" + original + "</dialog>",
        ...['style="opacity:0"', 'style="content-visibility:hidden"', 'aria-hidden="TRUE"', "inert"]
          .map(attr => original.replace("<a ", "<a " + attr + " ")),
        original.replace("&amp; " + ids[i] + "</a>", "&amp; " + ids[other] + "</a>"),
      ]) {
        const changed = html.slice();
        changed[i] = damaged;
        assert.throws(() => check(page(changed.join(""))), /example.*sources/i);
      }
      const complete = page(html.join(""));
      for (const attr of ['style="opacity:0"', 'style="content-visibility:hidden"', 'aria-hidden="true"', "inert"]) {
        assert.throws(() => check(complete.replace("<p>", "<p " + attr + ">")), /example.*review/);
        assert.throws(() => check("<div " + attr + ">" + complete + "</div>"), /example.*one brief/);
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
    const links = newsSourceGroups(topic).map(group =>
      "<h2>" + group.label + "</h2><ul>" + group.links.map(sourceLink).join("") + "</ul>").join("");
    const title = topic.title.replace(/`([^`]+)`/g, "$1");
    const dates = newsPublicationDates(topic);
    const graph = metadata(newsCitations(topic).map(s => s.url),
      topic.slug, dates.published, dates.modified, title);
    const { post } = topic;
    const example = post ? '<p><a href="' + post.url + '">' + escapeHtml(post.author) + ' on X</a> · ' +
      post.publishedAt + "<br>" + escapeHtml(post.summary) + "</p>" : "";
    const brief = "<article><h1>" + escapeHtml(title) + "</h1>" + example + links +
      "<p>" + formatNewsProvenanceNote(topic.review) + "</p></article>";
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

it("keeps the public example readable and separate from original citations in both editions", () => {
  const config = JSON.parse(readFileSync("news/config.json", "utf8"));
  const archive = JSON.parse(readFileSync("news/topics.json", "utf8"));
  const post = { author: "Reader & Co", url: "https://x.com/example/status/2132557293476823001",
    publishedAt: "2026-12-14", summary: "A reader tried the new controls on a Mac." };
  const topic = { ...archive.topics[0], post };
  const { files } = newsFiles(config, { ...archive, topics: [topic] });
  const markdown = files.get("news/" + topic.slug + ".md");
  verifyNewsArticle("news/example.md", markdown, topic);
  for (const [before, after] of [
    [post.url, post.url + "?ref_src=feed"], [post.author, "Another reader"],
    [post.publishedAt + "\\", "2025-12-14\\"], [post.summary, "Different claim."],
  ]) assert.throws(() => verifyNewsArticle("news/example.md", markdown.replace(before, after), topic), /public post/);
  assert.ok(!newsCitations(topic).some(s => s.url === post.url));
  assert.ok(!files.get("news/rss.xml").includes("x.com/example"));
  const source = { title: "Release", url: "https://example.org/release", channel: "primary", kind: "release" };
  const story = { title: "Sample brief", slug: "example", review, post, sources: [source],
    publishedAt: "2026-01-03", updatedAt: "2026-01-03" };
  const card = '<p><a href="' + post.url + '">Reader &amp; Co on X</a> · ' + post.publishedAt + "<br>" + post.summary + "</p>";
  const display = (html: string, urls = [source.url]) =>
    verifyNewsArticle("news/example/index.html", metadata(urls) + page(sourceLink(source)).replace(heading, html + heading), story);
  display(card);
  for (const changed of ["", card + card, card.replace("<p>", "<p hidden>"), card.replace("Reader", "Sponsor"),
    card.replace("on a Mac", "on Linux"), card.replace("/example/", "/imposter/")]) {
    assert.throws(() => display(changed), /public post/);
  }
  assert.throws(() => display(card, [source.url, post.url]), /citations/);
});

it("rejects impossible calendar dates before emitting a feed or a review note", () => {
  const config = JSON.parse(readFileSync("news/config.json", "utf8"));
  const archive = JSON.parse(readFileSync("news/topics.json", "utf8"));
  const topic = archive.topics[0];
  const compile = (fields: object) => newsFiles(config, { ...archive, topics: [{ ...topic, publishedTime: undefined, updatedTime: undefined, ...fields }] });
  fc.assert(fc.property(fc.integer({ min: 1900, max: 2100 }), year => {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const valid = year + (leap ? "-02-29" : "-02-28");
    const invalid = year + (leap ? "-02-30" : "-02-29");
    compile({ publishedAt: valid, updatedAt: valid, review: { ...review, sourceCheckedAt: valid } });
    assert.throws(() => compile({ review: { ...review, sourceCheckedAt: invalid } }), /sourceCheckedAt/);
    assert.throws(() => compile({ publishedAt: valid, updatedAt: "1800-01-01" }), /predates publication/);
    assert.throws(() => compile({ publishedAt: invalid }), /publishedAt/);
    assert.throws(() => compile({ updatedAt: invalid }), /updatedAt/);
    assert.throws(() => compile({ sources: [{ ...topic.sources[0], publishedAt: invalid }] }), /publishedAt/);
  }), { numRuns: 12, examples: [[1900], [2000], [2100]] });
});

it("lists just the News hub and canonical stories with each substantive revision", () => {
  const dataset = { meta: { updatedAt: "2026-12-17T13:00:00Z" },
    topics: [{ slug: "story", publishedAt: "2026-12-14", updatedAt: "2026-12-16" }] };
  const row = (path: string, date: string) => "<url><loc>https://vapor.town" + path + "</loc><lastmod>" + date + "</lastmod></url>";
  const hub = row("/news", dataset.meta.updatedAt);
  const story = row("/news/story", "2026-12-16");
  const wrap = (rows: string) => '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + rows + "</urlset>";
  verifyNewsSitemap(dataset, wrap(hub + row("/newsroom", "2026-12-05") + story));
  for (const bad of [wrap(hub + story).replace("</urlset>", ""), wrap(hub + "<!--" + story + "-->"),
    wrap(hub + story.replace("</loc>", "</loc><loc>https://vapor.town/missing</loc>")),
    wrap(hub + story.replace("</lastmod>", "</lastmod><lastmod>2026-12-15</lastmod>"))]) {
    assert.throws(() => verifyNewsSitemap(dataset, bad));
  }
  for (const bad of [hub, hub + story + story, hub + story.replace("12-16", "12-11"),
    ...[".md", "/rss.xml", "/feed.xml", "/story.md", ".json"].map(suffix => hub + story + row("/news" + suffix, "2026-12-16"))]) {
    assert.throws(() => verifyNewsSitemap(dataset, wrap(bad)), /News sitemap/);
  }
});

it("does not invent a time for a date-only edition or backdate delivery after midnight", () => {
  const config = JSON.parse(readFileSync("news/config.json", "utf8"));
  const archive = JSON.parse(readFileSync("news/topics.json", "utf8"));
  const story = { ...archive.topics[0], publishedAt: "2026-12-15", updatedAt: "2026-12-15",
    publishedTime: undefined, updatedTime: undefined,
    review: { ...archive.topics[0].review, sourceCheckedAt: "2026-12-17" } };
  const compile = (item: object) => newsFiles(config, { ...archive, topics: [{ ...story, ...item }] });
  const onlyDate = compile({});
  const rss = onlyDate.files.get("news/rss.xml");
  assert.match(rss, /<dc:date>2026-12-15<\/dc:date>/);
  assert.doesNotMatch(rss, /<pubDate>/);
  fc.assert(fc.property(fc.integer({ min: 0, max: 86399 }), seconds => {
    const time = new Date(Date.UTC(2026, 11, 16, 0, 0, seconds));
    const publishedTime = time.toISOString();
    const { files, dataset } = compile({ publishedTime });
    assert.equal(isNewsDataset(dataset), true);
    assert.deepEqual(newsPublicationDates(dataset.topics[0]), { published: publishedTime, modified: publishedTime });
    assert.ok(files.get("news/rss.xml").includes("<pubDate>" + time.toUTCString() + "</pubDate>"));
    assert.ok(files.get("news/" + story.slug + ".md").includes("- Published: " + publishedTime));
    const earlier = new Date(time.valueOf() - 1).toISOString();
    assert.throws(() => compile({ publishedTime, updatedAt: "2026-12-16", updatedTime: earlier }), /chronological/);
  }), { numRuns: 20 });
  for (const publishedTime of [null, {}, "2026-02-30T01:00:00Z", "2026-12-16T24:00:00Z",
    "2026-12-14T23:59:59Z", "2026-12-16T04:00:00", "2026-12-16T05:00:00Z\n"]) {
    assert.throws(() => compile({ publishedTime }), /chronological/);
    assert.equal(isNewsDataset({ ...onlyDate.dataset, topics: [{ ...story, publishedTime }] }), false);
  }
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

it("uses an unambiguous build time for RSS in every time zone", () => {
  const config = JSON.parse(readFileSync("news/config.json", "utf8"));
  const archive = JSON.parse(readFileSync("news/topics.json", "utf8"));
  const rss = (updatedAt: string) => newsFiles(config, {
    ...archive, meta: { ...archive.meta, updatedAt },
  }).files.get("news/rss.xml");
  const utc = rss("2024-02-29T23:59:59.000Z");
  assert.equal(rss("2024-03-01T04:59:59+05:00"), utc);
  assert.equal(rss("2024-02-29T19:59:59-04:00"), utc);
  for (const invalid of [
    "2026-02-30T00:00:00Z", "2026-02-29T04:00:00-04:00", "2026-04-31T00:00:00+03:00",
    "2026-02-28T23:59:59", "2026-02-28T24:00:00Z", "2026-02-28T22:00:00+01:79",
  ]) assert.throws(() => rss(invalid), /meta.updatedAt/, invalid);
});
