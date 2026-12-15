// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { TOOL_NAV_ITEMS } from "../../apps/web/src/data/tool-nav";
import { TOOL_GROUPS, filterTools } from "../../apps/web/src/data/tools/directory";
import { isSiteOrigin } from "../../apps/web/src/lib/tool-origin";

it("retains the complete catalog and assigns each tool to one task", () => {
  const all = filterTools(TOOL_NAV_ITEMS, "All", "");
  assert.deepEqual(all, TOOL_NAV_ITEMS);
  const groups = TOOL_GROUPS.filter(group => group !== "All");
  const byGroup = groups.flatMap(group => {
    const matches = filterTools(all, group, "");
    assert.ok(matches.length, group);
    return matches;
  });
  assert.equal(byGroup.length, all.length);
  assert.deepEqual(new Set(byGroup), new Set(all));
});

it("matches public labels, filenames and slugs in any word order", () => {
  fc.assert(fc.property(
    fc.constantFrom(...TOOL_NAV_ITEMS),
    fc.constantFrom("navLabel", "slug", "title"),
    fc.constantFrom(" ", "_", "/", "."),
    (tool, field, joiner) => {
      const terms = tool[field].toUpperCase().split(/[^A-Z0-9]+/);
      const query = terms.reverse().join(joiner);
      assert.ok(filterTools(TOOL_NAV_ITEMS, "All", query).includes(tool), query);
    },
  ));
  assert.equal(filterTools(TOOL_NAV_ITEMS, "Context", "agents.md")[0]?.slug, "agents-md-token-auditor");
  assert.equal(filterTools(TOOL_NAV_ITEMS, "Security", "WCAG").length, 0);
  assert.equal(filterTools(TOOL_NAV_ITEMS, "All", "...").length, 0);
});

it("accepts HTTP origins for sample files and rejects extra URL components", () => {
  for (const origin of ["https://example.com", "HTTP://localhost:8080/", "https://[::1]", " https://a.example/ "]) {
    assert.equal(isSiteOrigin(origin), true, origin);
  }
  for (const invalid of ["", "//example.com", "file://example.com", "http://a b", "http://invalid:65536"]) {
    assert.equal(isSiteOrigin(invalid), false, invalid);
  }
  fc.assert(fc.property(fc.webUrl(), value => {
    const { origin } = new URL(value);
    assert.ok(isSiteOrigin(origin));
    for (const suffix of ["/docs", "/..", "?page=docs", "#start", "\\docs"]) {
      assert.equal(isSiteOrigin(origin + suffix), false);
    }
    assert.equal(isSiteOrigin(origin.replace("://", "://guest@example.")), false);
  }));
});

it("intersects task and search filters without hiding or reordering later results", () => {
  fc.assert(fc.property(fc.string(), fc.constantFrom(...TOOL_GROUPS), (text, group) => {
    const task = filterTools(TOOL_NAV_ITEMS, group, "");
    const query = filterTools(TOOL_NAV_ITEMS, "All", text);
    assert.deepEqual(filterTools(TOOL_NAV_ITEMS, group, text), task.filter(tool => query.includes(tool)));
    assert.deepEqual(filterTools(TOOL_NAV_ITEMS, group, "  "), task);
  }));
});
