// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// A page of News as plain HTML: for search engines, for people without JavaScript, and until the script of the page runs.
import { newsPublicationDates } from "@vaportown/domain";
import { Marked } from "marked";
import { code, SITE } from "../../site/layout.mjs";
import { slugifyHeading } from "../src/lib/heading-id.ts";
import { newsBookmarks } from "../src/lib/news-bookmarks.ts";
import { newsTime } from "../src/lib/news-time.ts";

const stamp = (value) => `<time datetime="${value}">${newsTime(value)}</time>`;

function byline(topic) {
  const { published, modified } = newsPublicationDates(topic);
  const updated = modified === published ? "" : ` Updated ${stamp(modified)}.`;
  return `<p>By <a href="/news#reporting" rel="author">Vapor News</a>. Published ${stamp(published)}.${updated}</p>\n`;
}

/** The front page without a topic, or one story. A section of a story keeps the id that the interactive page gives it. */
export function newsText(markdown, topic) {
  const [, title, lead] = /^# ([^\n]+)\n\n(?:> ([^\n]+)\n\n)?/.exec(markdown);
  const marks = topic && newsBookmarks(topic);
  let next = 0;
  const reader = new Marked({
    walkTokens(token) {
      if (token.type === "link" && token.href.startsWith(`${SITE}/`)) token.href = token.href.slice(SITE.length);
    },
    renderer: {
      heading({ tokens, depth, text }) {
        const html = this.parser.parseInline(tokens);
        if (depth !== 2) return `<h${depth}>${html}</h${depth}>\n`;
        if (!marks) return `<h2 id="${slugifyHeading(text)}">${html}</h2>\n`;
        const mark = marks[next++];
        if (mark?.markdown !== text) throw new Error(`Unexpected Markdown section: ${text}`);
        return `<h2 id="${mark.id}">${mark.alias ? `<span id="${mark.alias}">${html}</span>` : html}</h2>\n`;
      },
      code: ({ text, lang }) => `${code(text, lang || "text")}\n`,
    },
  });
  const body = reader.parse(markdown.slice(markdown.indexOf("\n---\n") + 5));
  if (marks && next !== marks.length) throw new Error("Markdown headings do not match the section bookmarks");
  const links = topic
    ? `<a href="/news">Vapor News</a> <a href="/news/${topic.slug}.md">Markdown</a>`
    : `<a href="/news/rss.xml">RSS</a> <a href="/news.md">Markdown</a>`;
  return `<article class="page prose vn-text" data-static>
<nav aria-label="News">${links}</nav>
<h1>${reader.parseInline(title)}</h1>
${topic ? byline(topic) : ""}${lead ? `<p>${reader.parseInline(lead)}</p>\n` : ""}${body}</article>`;
}
