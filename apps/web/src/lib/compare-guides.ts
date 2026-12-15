// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { COMPARE_NAV_ITEMS } from "../data/compare-nav";

const guides = COMPARE_NAV_ITEMS.map(item => ({
  item,
  title: item.navLabel.toLowerCase(),
  text: [item.title, item.navLabel, item.category, item.description].join(" ").toLowerCase(),
}));

export function findComparisons(query: string, order: string) {
  // "Claude vs Codex" and "Codex Claude" should find the same guide first,
  // even when the two products are separated by a CLI name.
  const words = query.toLowerCase().split(/[^\p{L}\p{N}]+/u)
    .filter(word => word && word !== "vs" && word !== "versus" && word !== "and");
  const matches = (text: string) => words.every(word => text.includes(word));
  const results = guides.filter(guide => matches(guide.text));
  if (order === "topic" || order === "name") {
    results.sort(({ item: a }, { item: b }) =>
      (order === "topic" && a.category.localeCompare(b.category, "en")) || a.navLabel.localeCompare(b.navLabel, "en"));
  } else if (words.length) {
    results.sort((a, b) => Number(matches(b.title)) - Number(matches(a.title)));
  }
  return results.map(guide => guide.item);
}
