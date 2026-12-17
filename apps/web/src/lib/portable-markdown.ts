// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { marked } from "marked";

// A feed item or downloaded file has no reliable base URL. Markdown readers
// also generate their own heading IDs. Point fragments at the HTML article.
export function portableMarkdown(markdown: string, page: string): string {
  const tokens = marked.lexer(markdown);
  let out = "", cursor = 0;
  marked.walkTokens(tokens, (token) => {
    const link = token.type === "link" || token.type === "image";
    // Advance past literal examples before looking for an identical link.
    if (!link && !["code", "codespan", "html", "escape"].includes(token.type)) return;
    if (link && URL.canParse(token.href)) return;
    if (!link && !token.raw.includes("[")) return;
    // GFM unescapes pipes before tokenizing a table cell. Match the earlier
    // spelling so a later, identical example cannot consume this link.
    let raw = token.raw;
    let start = markdown.indexOf(raw, cursor);
    if (raw.includes("|")) {
      const escaped = raw.replaceAll("|", "\\|");
      const cell = markdown.indexOf(escaped, cursor);
      if (cell >= 0 && (start < 0 || cell < start)) {
        raw = escaped;
        start = cell;
      }
    }
    if (start < 0) throw new Error("Cannot locate Markdown in " + page + ": " + token.raw.slice(0, 60));
    out += markdown.slice(cursor, start);
    cursor = start + raw.length;
    if (!link) {
      out += raw;
      return;
    }
    const target = raw.lastIndexOf("](" + token.href);
    if (target < 0) throw new Error("Use an absolute URL for " + token.raw + " in " + page);
    const href = new URL(token.href, page).href;
    out += raw.slice(0, target + 2) + href + raw.slice(target + 2 + token.href.length);
    token.href = href;
  });
  out += markdown.slice(cursor);

  // Marked supplies raw text without offsets. Check the edited Markdown against
  // the original parse with only the destinations changed.
  if (marked.parse(out, { async: false }) !== marked.parser(tokens)) {
    throw new Error("The exported links changed the content of " + page);
  }
  return out;
}
