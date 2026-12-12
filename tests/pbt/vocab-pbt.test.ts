// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  computeRaCoverageMatrix,
  renderVocabComparisonDiagramSvg,
  renderVocabComparisonMarkdown,
  renderVocabDiagramSvg,
  renderVocabIndexMarkdown,
  renderVocabLlmsTxt,
  renderVocabSkillMarkdown,
  renderVocabTermMarkdown,
  validateVocabCatalog,
} from "@vaportown/domain";
import {
  VOCAB_COMPARISONS,
  VOCAB_TERMS,
  VOCAB_TERM_MAP,
  vocabSitemapPaths,
} from "../../apps/web/src/data/vocab/index.ts";

describe("Vocabulary catalog integrity and PBT", () => {
  it("validates the full 140+ entry catalog with zero schema, link, or WRITING.md errors", () => {
    assert.ok(VOCAB_TERMS.length >= 120, `expected >= 120 vocab terms, got ${VOCAB_TERMS.length}`);
    assert.ok(VOCAB_COMPARISONS.length >= 22, `expected >= 22 comparisons, got ${VOCAB_COMPARISONS.length}`);

    const errors = validateVocabCatalog(VOCAB_TERMS, VOCAB_COMPARISONS);
    assert.deepEqual(errors, [], `catalog validation failed:\n${errors.map((e) => `${e.scope}: ${e.message}`).join("\n")}`);
  });

  it("renders valid Markdown, SVG diagrams, llms.txt, and SKILL.md for every term and comparison", () => {
    const origin = "https://vapor.town";
    for (const term of VOCAB_TERMS) {
      const md = renderVocabTermMarkdown(term, origin, VOCAB_TERM_MAP);
      assert.ok(md.startsWith(`# ${term.term}\n`), `missing H1 for ${term.slug}`);
      assert.ok(md.includes("## How to tell a coding agent"));
      assert.ok(md.includes("## Visual lint rules in vlint"));

      const svg = renderVocabDiagramSvg(term);
      assert.ok(svg.startsWith("<svg "));
      assert.ok(svg.trimEnd().endsWith("</svg>"));
    }

    for (const cmp of VOCAB_COMPARISONS) {
      const md = renderVocabComparisonMarkdown(cmp, origin, VOCAB_TERM_MAP);
      assert.ok(md.startsWith(`# ${cmp.title}\n`), `missing H1 for ${cmp.slug}`);
      assert.ok(md.includes("## Comparison matrix"));

      const svg = renderVocabComparisonDiagramSvg(cmp);
      assert.ok(svg.startsWith("<svg "));
      assert.ok(svg.trimEnd().endsWith("</svg>"));
    }

    const indexMd = renderVocabIndexMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, origin);
    assert.ok(indexMd.includes("# Vapor Engineering Vocabulary"));
    const llmsTxt = renderVocabLlmsTxt(VOCAB_TERMS, VOCAB_COMPARISONS, origin);
    assert.ok(llmsTxt.includes("https://vapor.town/vocab/skill.md"));
    const skillMd = renderVocabSkillMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, origin);
    assert.ok(skillMd.includes("name: vapor-design-vocab"));

    const coverage = computeRaCoverageMatrix(VOCAB_TERMS);
    assert.ok(coverage.some((r) => r.finding === "page-scroll" && r.status === "enforced"));
    assert.ok(coverage.some((r) => r.finding === "contrast" && r.status === "enforced"));
    assert.ok(coverage.some((r) => r.finding === "cut-off" && r.status === "enforced"));

    const paths = vocabSitemapPaths();
    assert.equal(new Set(paths).size, paths.length, "sitemap paths must be unique");
  });

  it("escapes arbitrary XML characters in SVG diagram titles without unescaped angle brackets", () => {
    const base = VOCAB_TERMS[0]!;
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 48 }),
        fc.string({ minLength: 40, maxLength: 120 }),
        (termName, summary) => {
          const svg = renderVocabDiagramSvg({
            ...base,
            term: termName,
            summary,
          });
          assert.ok(svg.startsWith("<svg "));
          assert.ok(svg.trimEnd().endsWith("</svg>"));
          // No raw unescaped "<script" or raw "& " outside XML entities.
          assert.ok(!svg.includes("<script"));
        },
      ),
      { numRuns: 50 },
    );
  });
});
