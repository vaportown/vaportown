// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { marked } from "marked";
import { parse } from "parse5";
import { formatNewsProvenanceNote, newsCitations, newsSourceGroups } from "../packages/domain/src/news.ts";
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
  assert.equal(article.datePublished, topic.publishedAt + "T12:00:00Z", label + " publication date differs");
  assert.equal(article.dateModified, topic.updatedAt + "T12:00:00Z", label + " update date differs");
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

export function verifyNews(root, build) {
  const load = name => readFileSync(join(root, name), "utf8");
  const { dataset, files } = newsFiles(JSON.parse(load("news/config.json")), JSON.parse(load("news/topics.json")));
  assert.ok(load("apps/web/src/data/news.generated.json") === files.get("news.json"),
    "The News page data is out of date. Run npm run news:build.");
  const read = name => readFileSync(join(build, name), "utf8");
  const assets = readdirSync(join(build, "assets")).filter(name => /^news\.generated-[\w-]+\.json$/.test(name));
  assert.equal(assets.length, 1, "Expected one News data file for the interactive page.");
  assert.ok(read(join("assets", assets[0])) === files.get("news.json"), "Rebuild the interactive News page.");
  verifyNewsPublication(dataset, files, read);
}
