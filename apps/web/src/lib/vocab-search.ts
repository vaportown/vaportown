// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  VOCAB_PILLARS, vocabComparisonPath, vocabTermPath,
  type VocabPillarId, type VocabTerm,
} from "@vaportown/contracts";
import { getVocabTermBySlug, VOCAB_COMPARISONS, VOCAB_TERMS } from "../data/vocab";

export type VocabSection = "compare" | VocabPillarId;
export const vocabSections = [
  ...VOCAB_PILLARS.filter(({ id }) => VOCAB_TERMS.some(({ pillar }) => id === pillar)),
  { id: "compare", shortLabel: "Comparisons", label: "Compare two options", description: "" },
] as const;

export interface VocabEntry {
  readonly title: string;
  readonly href: string;
  readonly section: VocabSection;
  readonly summary: string;
  readonly examples: readonly VocabTerm[];
}

function normalize(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// Readers often know the symptom or gesture before they know the control's name.
const hints: Readonly<Record<string, readonly string[]>> = {
  "context-menu": ["right click", "right click menu"],
  "modal-dialog": ["modal window", "popup"],
  drawer: ["side panel", "sidebar"],
  "text-clipping": ["text cut off", "cropped text", "missing words"],
  "horizontal-overflow": ["page scrolls sideways"],
  "low-contrast-surface": ["hard to read"],
  "occluded-control": ["blocked button"],
};

function index(entry: VocabEntry, slug: string, other: string[]) {
  const title = normalize(entry.title);
  const aliases = [slug, ...entry.examples.flatMap((term) => [
    term.term, term.slug, term.primaryKeyword, ...term.aka, ...(hints[term.slug] ?? []),
  ])].map(normalize);
  const text = normalize([title, ...aliases, entry.summary, ...other].join(" "));
  return { entry, name: title.replaceAll(" ", ""), aliases, text: " " + text };
}

const entries = [
  ...VOCAB_TERMS.map((term) => index({
    title: term.term, href: vocabTermPath(term), section: term.pillar,
    summary: term.summary, examples: [term],
  }, term.slug, [
    ...(term.secondaryKeywords ?? []), ...(term.cssPrimitives ?? []),
    ...term.vlintRules.map((rule) => rule.finding),
  ])),
  ...VOCAB_COMPARISONS.map((cmp) => index({
    title: cmp.title, href: vocabComparisonPath(cmp.slug), section: "compare",
    summary: cmp.summary, examples: [getVocabTermBySlug(cmp.leftSlug)!, getVocabTermBySlug(cmp.rightSlug)!],
  }, cmp.slug, [cmp.decisionRule])),
];

export function searchVocab(query: string): VocabEntry[] {
  if (!query.trim()) return entries.map(({ entry }) => entry);
  const normalized = normalize(query);
  if (!normalized) return [];
  const words = normalized.split(" ");
  const compact = words.join("");
  // Preserve editorial order within each rank and prefer names over incidental mentions.
  const exact: VocabEntry[] = [], keywords: VocabEntry[] = [], names: VocabEntry[] = [], related: VocabEntry[] = [];
  for (const { entry, name, aliases, text } of entries) {
    if (name === compact) exact.push(entry);
    else if (entry.section !== "compare" && aliases.includes(normalized)) keywords.push(entry);
    else if (name.includes(compact)) names.push(entry);
    else if (words.every((word) => text.includes(" " + word))) related.push(entry);
  }
  return [...exact, ...keywords, ...names, ...related];
}

export function readVocabFilters(search: Record<string, unknown>) {
  return {
    section: vocabSections.find(({ id }) => id === search.section)?.id,
    query: typeof search.q === "string" ? search.q : "",
    definitions: search.view === "definitions",
  };
}
