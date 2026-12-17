// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { marked } from "marked";
import { portableMarkdown } from "../../apps/web/src/lib/portable-markdown.ts";

const page = "https://vapor.town/blog/subscription-yield-measured-locally";

it("keeps table anchors and downloads usable outside the page without changing examples", () => {
  const row = "[Claude Code](#claude-ultra-and-fable-cap)";
  const example = "\\" + row + "\n\n`" + row + "`\n\n```md\n" + row + "\n```\n\n";
  const article = example + "| Client | File |\n| --- | --- |\n| " + row +
    ' | [Data](/examples/subscription-usage.json "USD") |\n';
  assert.equal(portableMarkdown(article, page), example +
    "| Client | File |\n| --- | --- |\n| [Claude Code](" + page +
    '#claude-ultra-and-fable-cap) | [Data](https://vapor.town/examples/subscription-usage.json "USD") |\n');
});

it("resolves repeated destinations exactly once and keeps absolute and inline code links intact", () => {
  fc.assert(fc.property(fc.array(fc.constantFrom("#here", "/docs", "../tools", "/docs?q=a#b",
    "https://example.org/index#here", "mailto:reader@example.org"), { minLength: 1, maxLength: 20 }), hrefs => {
    const line = (href: string) => "[visit](" + href + ") `[visit](" + href + ")`";
    const md = hrefs.map(line).join("\n\n");
    const result = portableMarkdown(md, page);
    const seen: string[] = [];
    marked.walkTokens(marked.lexer(result), token => {
      if (token.type === "link") seen.push(token.href);
    });
    assert.deepEqual(seen, hrefs.map(href => new URL(href, page).href));
    assert.equal(result, hrefs.map(href => "[visit](" + new URL(href, page).href + ") `[visit](" + href + ")`").join("\n\n"));
    assert.equal(portableMarkdown(result, page), result);
  }));
});

it("keeps literal commands and escaped table separators when exporting a guide", () => {
  const table = [
    "| Example | Documentation |",
    "| --- | --- |",
    "| `vlint look <url\\|state> [--at phone]` | [Network](/vlint/docs/how-it-works#network) |",
    "| `[One\\|two](/docs)` | [One\\|two](/docs) |",
  ].join("\n");
  const expected = table.replace("[Network](/", "[Network](https://vapor.town/")
    .replace("| [One\\|two](/", "| [One\\|two](https://vapor.town/");
  assert.equal(portableMarkdown(table, "https://vapor.town/vlint/docs/reference"), expected);
});
