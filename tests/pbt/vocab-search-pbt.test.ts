// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { vocabComparisonPath, vocabTermPath } from "@vaportown/contracts";
import { VOCAB_COMPARISONS, VOCAB_TERMS } from "../../apps/web/src/data/vocab/index.ts";
import { readVocabFilters, searchVocab, vocabSections } from "../../apps/web/src/lib/vocab-search.ts";

test("the glossary preserves all canonical entries and ranks each name and slug first", () => {
  const entries = searchVocab("");
  const paths = [
    ...VOCAB_TERMS.map(vocabTermPath),
    ...VOCAB_COMPARISONS.map(({ slug }) => vocabComparisonPath(slug)),
  ];
  assert.deepEqual(entries.map((entry) => entry.href), paths);
  assert.equal(new Set(paths).size, entries.length);
  for (const entry of entries) {
    assert.ok(vocabSections.some(({ id }) => id === entry.section));
    assert.ok(entry.examples.every(Boolean));
    assert.equal(searchVocab(entry.title)[0]?.href, entry.href);
    assert.equal(searchVocab(entry.href.split("/").at(-1)!)[0]?.href, entry.href);
  }

  fc.assert(fc.property(fc.constantFrom(...entries), fc.constantFrom("   ", "/", "--", ".", ": "),
    (entry, space) => {
      const query = entry.title.toUpperCase().replace(/[^A-Z0-9]+/g, space);
      assert.equal(searchVocab(query)[0]?.href, entry.href);
    }));
});

test("readers can start with a symptom, gesture, alias, comparison or CSS property", () => {
  for (const term of VOCAB_TERMS) {
    for (const query of [term.primaryKeyword, ...term.aka, ...(term.cssPrimitives ?? [])]) {
      assert.ok(searchVocab(query).some((item) => item.href === vocabTermPath(term)), `${query} → ${term.slug}`);
    }
  }
  for (const [query, slug] of [
    ["combo box", "combobox"],
    ["right click menu", "context-menu"],
    ["modal window", "modal-dialog"],
    ["text cut off", "defects/text-clipping"],
    ["blocked button", "defects/occluded-control"],
    ["overflow: clip", "overflow-clipping"],
    ["dropdown vs combobox", "compare/dropdown-menu-vs-combobox"],
  ] as const) {
    assert.equal(searchVocab(query)[0]?.href, `/vocab/${slug}`);
  }
  assert.deepEqual(searchVocab("???"), []);
  assert.deepEqual(searchVocab("no-such-example"), []);
});

test("a malformed bookmark falls back to the catalog without hiding any valid filters", () => {
  fc.assert(fc.property(fc.jsonValue(), fc.jsonValue(), fc.jsonValue(), (q, section, view) => {
    const state = readVocabFilters({ q, section, view });
    assert.equal(state.query, typeof q === "string" ? q : "");
    assert.equal(state.definitions, view === "definitions");
    assert.equal(state.section, vocabSections.find((entry) => entry.id === section)?.id);
  }));
  assert.deepEqual(readVocabFilters({ q: "drawer", section: "compare", view: "definitions" }),
    { query: "drawer", section: "compare", definitions: true });
});
