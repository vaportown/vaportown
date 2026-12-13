// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { renderDocMarkdown } from "@vaportown/domain";
import fc from "fast-check";
import { marked } from "marked";
import { POST_AGENT_BROWSERS } from "../../apps/web/src/data/blog/post-agent-browsers.tsx";
import { COMPARE_PAGES, renderComparisonMarkdown } from "../../apps/web/src/data/comparisons.ts";
import { DOC_PAGES, SITE_META } from "../../apps/web/src/data/docs.ts";
import { FORUM_THREADS, renderForumThreadMarkdown } from "../../apps/web/src/data/forum-threads.ts";

// Only run this fixed predicate with generated input. Never send a published
// command, article, or URL to a shell.
const predicate = (expected: string) => `END { exit (NR != 1 || $0 != "${expected}") }`;
const selectTab = "END { if (NR == 1 && /^tab_[0-9]+$/) print }";

test("browser examples check the returned status before a follow-up command", () => {
  const pages = [
    ...DOC_PAGES.map((p) => [p.path, renderDocMarkdown(p, SITE_META)] as const),
    ...COMPARE_PAGES.map((p) => [p.path, renderComparisonMarkdown(p, SITE_META.url)] as const),
    ...FORUM_THREADS.map((p) => [p.path, renderForumThreadMarkdown(p, SITE_META.url)] as const),
    ["/blog/" + POST_AGENT_BROWSERS.slug, POST_AGENT_BROWSERS.markdownBody] as const,
  ];
  const covered = new Set<string>();
  for (const [path, markdown] of pages) {
    for (const block of marked.lexer(markdown)) {
      if (block.type !== "code") continue;
      const lines = block.text.trim().split("\n").map((s: string) => s.trim());
      for (const [index, line] of lines.entries()) {
        const match = /\bvapor-browser (login|show|teach)\b/.exec(line);
        if (!match || index === lines.length - 1) continue;
        const operation = match[1];
        const label = path + " " + operation;
        const expected = operation === "teach" ? "learned" : "done";
        assert.equal(lines[0], "(", label);
        assert.equal(lines.at(-1), ")", label);
        assert.match(line, /^result=\$\(vapor-browser .+\) \|\| exit 1$/, label);
        if (operation === "show") assert.match(line, / --wait\b/, label);
        if (line.includes('show "$tab"')) {
          assert.equal(lines[index - 3], `tab=$(printf '%s' "$tabs" | plutil -extract "$n.tabId" raw -expect string - |`, label);
          assert.equal(lines[index - 2], `awk '${selectTab}')`, label);
          assert.equal(lines[index - 1], 'test -n "$tab" || exit 1', label);
        }
        assert.equal(lines[index + 1], `printf '%s' "$result" | plutil -extract status raw -expect string - |`, label);
        assert.equal(lines[index + 2], `awk '${predicate(expected)}' || exit 1`, label);
        covered.add(path.split("/")[1] + "/" + operation);
      }
    }
  }
  for (const key of ["docs/login", "docs/show", "docs/teach", "compare/login", "forum/show", "blog/show"]) {
    assert.ok(covered.has(key), key);
  }
});

test("the selected tab ID must be one complete line before command substitution", () => {
  for (const id of ["tab_5", "tab_5\n", "\ntab_5", "tab_5x", "--url", "", "tab_5\ntab_1"]) {
    const result = spawnSync("awk", [selectTab], { input: id + "\n", encoding: "utf8", timeout: 2000 });
    assert.equal(result.status, 0);
    assert.equal(result.stdout, id === "tab_5" ? "tab_5\n" : "");
  }
});

test("only a single exact success status can resume the example", () => {
  for (const expected of ["done", "learned"]) {
    const check = (value: string) => {
      const result = spawnSync("awk", [predicate(expected)], { input: value + "\n", timeout: 2000 });
      assert.equal(result.status, value === expected ? 0 : 1, JSON.stringify(value));
    };
    for (const value of ["done", "learned", "cancelled", "", expected + "\n", "\n" + expected]) check(value);
    fc.assert(fc.property(fc.string({ maxLength: 28 }), (suffix) => check(expected + suffix)), { numRuns: 12 });
  }
});
