// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { COMPARISON_GROUPS, type ComparisonTable } from "../data/compare-groups";
import { COMPARE_PAGES } from "../data/comparisons";

function indexRows(table: ComparisonTable) {
  const names = table.rows.map(([name]) => name);
  return { names, tools: names.join(" ").toLowerCase() };
}

const guides = COMPARE_PAGES.map(item => ({
  item,
  title: item.navLabel.toLowerCase(),
  text: [item.title, item.navLabel, item.category, item.description].join(" ").toLowerCase(),
  ...indexRows(item.table),
}));
const tables = COMPARISON_GROUPS.map(group => ({
  group,
  text: [group.label, group.title].join(" ").toLowerCase(),
  ...indexRows(group),
}));

export function findComparisons(query: string, order: string) {
  // "Claude vs Codex" and "Codex Claude" should find the same guide first,
  // even when the two products are separated by a CLI name.
  const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u)
    .filter(word => word && word !== "vs" && word !== "versus" && word !== "and");
  const matches = (text: string) => words.every(word => text.includes(word));
  const hasMatch = ({ text, tools }: { text: string; tools: string }) => matches(text + " " + tools);
  const related = (names: string[]) => names.filter(name => words.some(word => name.toLowerCase().includes(word)));
  const results = guides.filter(hasMatch);
  if (order === "topic" || order === "name") {
    results.sort(({ item: a }, { item: b }) =>
      (order === "topic" && a.category.localeCompare(b.category, "en")) || a.navLabel.localeCompare(b.navLabel, "en"));
  } else if (words.length) {
    const rank = (guide: typeof guides[number]) => matches(guide.title) ? 0 : matches(guide.text) ? 1 : 2;
    results.sort((a, b) => rank(a) - rank(b));
  }
  return {
    guides: results.map(({ item, text, names }) => ({ item, tools: matches(text) ? [] : related(names) })),
    tables: words.length ? tables.filter(hasMatch).map(({ group, names }) => ({ group, tools: related(names) })) : [],
  };
}
