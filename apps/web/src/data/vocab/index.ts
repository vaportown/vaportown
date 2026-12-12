// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import {
  VOCAB_DISCIPLINES,
  VOCAB_PILLARS,
  vocabComparisonMdPath,
  vocabComparisonPath,
  vocabTermMdPath,
  vocabTermPath,
  type VocabComparison,
  type VocabDisciplineId,
  type VocabPillarId,
  type VocabTerm,
} from "@vaportown/contracts";
import { DESIGN_COMPARISONS } from "./design-comparisons";
import { DESIGN_COMPONENT_TERMS } from "./design-components";
import { DESIGN_DEFECT_TERMS } from "./design-defects";
import { DESIGN_INTERACTION_TERMS } from "./design-interaction";
import { DESIGN_LAYOUT_TERMS } from "./design-layout";
import { DESIGN_MOTION_TERMS } from "./design-motion";
import { DESIGN_SURFACE_TERMS } from "./design-surface";

/**
 * Extension point for Software Engineering vocabulary.
 * Add software-<pillar>.ts modules here to populate the "software" discipline
 * without changing routes, schema, compiler, or AEO/GEO generation.
 */
export const SOFTWARE_VOCAB_TERMS: readonly VocabTerm[] = [];
export const SOFTWARE_VOCAB_COMPARISONS: readonly VocabComparison[] = [];

export const VOCAB_TERMS: readonly VocabTerm[] = [
  ...DESIGN_COMPONENT_TERMS,
  ...DESIGN_LAYOUT_TERMS,
  ...DESIGN_MOTION_TERMS,
  ...DESIGN_SURFACE_TERMS,
  ...DESIGN_INTERACTION_TERMS,
  ...DESIGN_DEFECT_TERMS,
  ...SOFTWARE_VOCAB_TERMS,
];

export const VOCAB_COMPARISONS: readonly VocabComparison[] = [
  ...DESIGN_COMPARISONS,
  ...SOFTWARE_VOCAB_COMPARISONS,
];

export const VOCAB_TERM_MAP: ReadonlyMap<string, VocabTerm> = new Map(
  VOCAB_TERMS.map((term) => [term.slug, term]),
);

export const VOCAB_COMPARISON_MAP: ReadonlyMap<string, VocabComparison> = new Map(
  VOCAB_COMPARISONS.map((cmp) => [cmp.slug, cmp]),
);

export function getVocabTermBySlug(slug: string): VocabTerm | undefined {
  return VOCAB_TERM_MAP.get(slug);
}

export function getVocabComparisonBySlug(slug: string): VocabComparison | undefined {
  return VOCAB_COMPARISON_MAP.get(slug);
}

export function getVocabTermsByDiscipline(discipline: VocabDisciplineId): readonly VocabTerm[] {
  return VOCAB_TERMS.filter((t) => t.discipline === discipline);
}

export function getVocabTermsByPillar(pillar: VocabPillarId): readonly VocabTerm[] {
  return VOCAB_TERMS.filter((t) => t.pillar === pillar);
}

export function getVocabComparisonsForTerm(slug: string): readonly VocabComparison[] {
  return VOCAB_COMPARISONS.filter((c) => c.leftSlug === slug || c.rightSlug === slug);
}

export function vocabSitemapPaths(): readonly string[] {
  const paths: string[] = [
    "/vocab",
    "/vocab.md",
    "/vocab/skill",
    "/vocab/skill.md",
    "/vocab/llms.txt",
  ];
  for (const term of VOCAB_TERMS) {
    paths.push(vocabTermPath(term), vocabTermMdPath(term));
  }
  for (const cmp of VOCAB_COMPARISONS) {
    paths.push(vocabComparisonPath(cmp.slug), vocabComparisonMdPath(cmp.slug));
  }
  return paths;
}

export function vocabLlmsSection(origin: string): string {
  let base = origin;
  while (base.endsWith("/")) {
    base = base.slice(0, -1);
  }
  const designCount = getVocabTermsByDiscipline("design").length;
  return [
    "## Engineering Vocabulary",
    "",
    `- [Vapor Engineering Vocabulary Index](${base}/vocab.md): ${designCount} canonical design engineering terms, ${VOCAB_COMPARISONS.length} side-by-side disambiguations, live @vaportown/ui primitives, exact agent prompts, and deterministic vlint visual lint rules.`,
    `- [Vocabulary dedicated llms.txt](${base}/vocab/llms.txt): Complete Markdown index of every term, comparison, and visual defect page.`,
    `- [Installable Vocabulary Skill (SKILL.md)](${base}/vocab/skill.md): Drop-in coding-agent skill teaching Claude Code, Codex, and Antigravity exact UI terminology and vlint verification commands.`,
    "",
  ].join("\n");
}

export { VOCAB_DISCIPLINES, VOCAB_PILLARS };
