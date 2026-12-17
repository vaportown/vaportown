// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { marked } from "marked";
import { parse } from "parse5";
import { SaxesParser } from "saxes";
import { formatNewsProvenanceNote, NEWS_CORRECTIONS_URL, newsCitations, newsPublicationDates, newsSourceGroups } from "../packages/domain/src/news.ts";
import { newsFiles } from "./news-files.mjs";

const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
const collapse = text => text.replace(/\s+/gu, " ").trim();
const skip = new Set(["script", "style", "template", "noscript", "svg"]);

// The headline, citations, and review use no inline styling. A style on
// any ancestor can hide descendants, even when their own text is intact.
function children(node) {
  return (node.childNodes ?? []).filter(child => {
    if (skip.has(child.tagName)) return false;
    if ((child.tagName === "details" || child.tagName === "dialog") && attr(child, "open") === undefined) return false;
    return !child.attrs?.some(({ name, value }) =>
      name === "style" || name === "hidden" || name === "inert" ||
      (name === "aria-hidden" && value.trim().toLowerCase() === "true"));
  });
}

function text(node) {
  if (node.nodeName === "#text") return node.value;
  if (node.tagName === "br") return " ";
  return children(node).map(text).join("");
}

function* elements(node, tag) {
  if (node.tagName === tag) yield node;
  for (const child of children(node)) yield* elements(child, tag);
}

function verifyNewsMetadata(document, root, topic, headline) {
  const [head] = elements(root, "head");
  const articles = head.childNodes
    .filter(node => node.tagName === "script" && attr(node, "type") === "application/ld+json")
    .flatMap(script => JSON.parse(text(script))["@graph"] ?? [])
    .filter(node => node["@type"] === "NewsArticle");
  const label = document + ": NewsArticle";
  assert.equal(articles.length, 1, label + " missing or repeated");
  const [article] = articles;
  assert.equal(article.headline, headline, label + " headline differs");
  assert.equal(article.url, "https://vapor.town/news/" + topic.slug, label + " URL differs");
  assert.deepEqual(article.citation, newsCitations(topic).map(s => s.url), label + " citations differ");
  const { published, modified } = newsPublicationDates(topic);
  assert.equal(article.datePublished, published, label + " publication date differs");
  assert.equal(article.dateModified, modified, label + " update date differs");
  assert.deepEqual(article.author, { "@type": "Organization", name: "Vapor News", url: "https://vapor.town/news#reporting" },
    label + " author differs");
  assert.equal(article.image, "https://vapor.town/og/news-" + topic.slug + ".png", label + " image differs");
}

// A URL in navigation, a hidden copy of a note, or an HTML comment cannot
// stand in for the sources and review a reader sees in the brief.
export function verifyNewsArticle(document, source, topic) {
  const markdown = document.endsWith(".md");
  const root = parse(markdown ? marked.parse(source, { async: false }) : source);
  const headline = topic.title.replace(/`([^`]+)`/g, "$1");
  if (!markdown) verifyNewsMetadata(document, root, topic, headline);
  const bodies = [...elements(root, markdown ? "body" : "article")];
  assert.equal(bodies.length, 1, document + ": expected one brief");
  const [body] = bodies;
  const titles = [...elements(body, "h1")].map(h => collapse(text(h)));
  assert.deepEqual(titles, [collapse(headline)], document + ": headline differs");
  const posts = [...elements(body, "a")].filter(a => /^https?:\/\/(?:www\.)?(?:x|twitter)\.com\//i.test(attr(a, "href")));
  assert.deepEqual(posts.map(a => attr(a, "href")), topic.post ? [topic.post.url] : [], document + ": public post differs");
  if (topic.post) {
    const { author, publishedAt, summary } = topic.post;
    const byline = author + " on X";
    assert.equal(text(posts[0]), byline, document + ": public post author differs");
    const line = posts[0].parentNode;
    assert.equal(line.tagName, "p", document + ": expected an attributed summary");
    assert.equal(collapse(text(line)), collapse(byline + " · " + publishedAt + " " + summary),
      document + ": public post date or summary differs");
  }
  for (const group of newsSourceGroups(topic)) {
    const headings = [...elements(body, "h2")].filter(h => collapse(text(h)) === group.label);
    assert.equal(headings.length, 1, document + ": expected one heading for " + group.label);
    const siblings = children(headings[0].parentNode).filter(node => node.tagName);
    const list = siblings[siblings.indexOf(headings[0]) + 1];
    assert.equal(list?.tagName, "ul", document + ": missing sources list for " + group.label);
    const links = [...elements(list, "a")].map(a => [attr(a, "href"), collapse(text(a))]);
    assert.deepEqual(links, group.links.map(s => [s.url, collapse(s.title)]), document + ": sources differ for " + group.label);
  }
  const notes = [...elements(body, "p")].map(p => collapse(text(p)))
    .filter(line => line.includes("Primary sources checked on"));
  assert.deepEqual(notes, [collapse(formatNewsProvenanceNote(topic.review))], document + ": review differs");
}

export function verifyNewsPublication(dataset, files, read) {
  for (const [name, expected] of files) {
    assert.ok(read(name) === expected, name + " is out of date. Run npm run news:build and rebuild the site.");
  }
  for (const topic of dataset.topics) {
    const base = "news/" + topic.slug;
    for (const name of [base + ".md", base + "/index.html"]) verifyNewsArticle(name, read(name), topic);
  }
}

export function verifyNewsSitemap(dataset, sitemap) {
  const expected = [["https://vapor.town/news", dataset.meta.updatedAt], ...dataset.topics.map(topic =>
    ["https://vapor.town/news/" + topic.slug, newsPublicationDates(topic).modified])];
  const news = [];
  const parser = new SaxesParser();
  let depth = 0, row, field;
  parser.on("doctype", () => assert.fail("News sitemap cannot declare a document type"));
  parser.on("opentag", ({ name }) => {
    ++depth;
    if (depth === 1) assert.equal(name, "urlset", "News sitemap root");
    if (depth === 2) {
      assert.equal(name, "url", "News sitemap entry");
      row = {};
    }
    if (depth === 3 && (name === "loc" || name === "lastmod")) {
      assert.ok(!Object.hasOwn(row, name), "News sitemap repeated " + name);
      field = name;
      row[name] = "";
    }
    if (depth > 3 && field) assert.fail("News sitemap nested " + field);
  });
  const append = value => { if (field) row[field] += value; };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", () => {
    if (depth === 3) field = undefined;
    if (depth === 2) {
      const loc = row.loc?.trim();
      assert.ok(loc, "News sitemap missing loc");
      if (/^https:\/\/vapor\.town\/news(?:$|[./?#])/.test(loc)) news.push([loc, row.lastmod?.trim()]);
    }
    --depth;
  });
  parser.write(sitemap).close();
  assert.deepEqual(news.sort(), expected.sort(), "News sitemap requires canonical pages with their actual revision dates");
}

export function verifyNewsHead(root, base) {
  const [head] = elements(root, "head");
  const links = head.childNodes.filter(node => node.tagName === "link");
  const targets = (rel, type) => links.filter(link => attr(link, "rel") === rel && (!type || attr(link, "type") === type))
    .map(link => attr(link, "href"));
  assert.deepEqual(targets("canonical"), ["https://vapor.town/" + base], base + " canonical");
  assert.ok(targets("alternate", "application/rss+xml").includes("/news/rss.xml"), base + " RSS alternate");
  assert.deepEqual(targets("alternate", "text/markdown"), ["/" + base + ".md"], base + " Markdown alternate");
  for (const meta of elements(root, "meta")) {
    if (/^(robots|googlebot|bingbot)$/i.test(attr(meta, "name") ?? "")) {
      assert.doesNotMatch(attr(meta, "content") ?? "", /\b(?:noindex|none)\b/i, base + " blocks indexing");
    }
  }
}

function verifyNewsDiscovery(dataset, read, bytes) {
  verifyNewsSitemap(dataset, read("sitemap.xml"));
  const origin = "https://vapor.town";
  for (const topic of [null, ...dataset.topics]) {
    const base = topic ? "news/" + topic.slug : "news";
    const root = parse(read(base + "/index.html"));
    verifyNewsHead(root, base);
    const markdown = parse(marked.parse(read(base + ".md"), { async: false }));
    const links = (page, href, label) => [...elements(page, "a")].some(a =>
      [href, origin + href].includes(attr(a, "href")) && (!label || collapse(text(a)) === label));
    const image = "/og/" + (topic ? "news-" + topic.slug : "vapor-news") + ".png";
    const card = bytes(image.slice(1));
    assert.equal(card.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", base + " expected a PNG");
    assert.deepEqual([card.readUInt32BE(16), card.readUInt32BE(20)], [1200, 630], base + " sharing image size");
    const meta = key => [...elements(root, "meta")]
      .filter(m => (attr(m, "property") ?? attr(m, "name")) === key).map(m => attr(m, "content"));
    for (const key of ["og:image", "twitter:image"]) assert.deepEqual(meta(key), [origin + image], base + " " + key);
    assert.deepEqual(meta("og:video"), [], base + " unrelated video");
    assert.ok(meta("og:image:alt")[0]?.trim(), base + " missing image description");
    assert.deepEqual(meta("og:image:alt"), meta("twitter:image:alt"), base + " inconsistent image description");
    if (!topic) {
      assert.ok([...elements(root, "h2")].some(h => attr(h, "id") === "reporting"), "Missing reporting section");
      for (const page of [root, markdown]) assert.ok(links(page, NEWS_CORRECTIONS_URL), "Missing corrections contact");
      continue;
    }
    const { published, modified } = newsPublicationDates(topic);
    assert.deepEqual(meta("article:published_time"), [published], base + " article publication");
    assert.deepEqual(meta("article:modified_time"), [modified], base + " article revision");
    const visible = [...elements(root, "time")].map(t => attr(t, "datetime"));
    assert.ok(visible.includes(published) && visible.includes(modified), base + " visible dates");
    for (const page of [root, markdown]) {
      assert.ok(links(page, "/news#reporting", "Vapor News"), base + " missing byline");
      for (const { href, label } of topic.relatedLinks) assert.ok(links(page, href, label), base + " missing " + href);
    }
  }
}

export function verifyNews(root, build, bytes = name => readFileSync(join(build, name))) {
  const load = name => readFileSync(join(root, name), "utf8");
  const { dataset, files } = newsFiles(JSON.parse(load("news/config.json")), JSON.parse(load("news/topics.json")));
  assert.ok(load("apps/web/src/data/news.generated.json") === files.get("news.json"),
    "The News page data is out of date. Run npm run news:build.");
  const read = name => bytes(name).toString("utf8");
  const assets = readdirSync(join(build, "assets")).filter(name => /^news\.generated-[\w-]+\.json$/.test(name));
  assert.equal(assets.length, 1, "Expected one News data file for the interactive page.");
  const asset = "assets/" + assets[0];
  assert.ok(read(asset) === files.get("news.json"), "Rebuild the interactive News page.");
  verifyNewsPublication(dataset, files, read);
  verifyNewsDiscovery(dataset, read, bytes);
  return asset;
}
