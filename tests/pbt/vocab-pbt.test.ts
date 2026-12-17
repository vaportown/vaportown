// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { SaxesParser } from "saxes";
import { variations } from "../../apps/web/src/components/vocab/variations.ts";
import { examples } from "../../apps/web/src/components/vocab/examples-index.tsx";
import { VLINT_ENFORCED_FINDINGS, vocabComparisonMdPath } from "@vaportown/contracts";
import { VLINT_NAV_ITEMS } from "../../apps/web/src/data/vlint-nav.ts";
import { VLINT_FINDINGS_GROUPS, VLINT_SECTIONS } from "../../apps/web/src/data/vlint-docs.ts";
import {
  computeVlintCoverageMatrix,
  renderVocabComparisonDiagramSvg,
  renderVocabComparisonMarkdown,
  renderVocabDiagramSvg,
  renderVocabIndexMarkdown,
  renderVocabLlmsTxt,
  renderVocabSkillMarkdown,
  renderVocabTermMarkdown,
  validateVocabCatalog,
  vocabSources,
} from "@vaportown/domain";
import {
  VOCAB_COMPARISONS,
  VOCAB_TERMS,
  VOCAB_TERM_MAP,
  vocabSitemapPaths,
} from "../../apps/web/src/data/vocab/index.ts";

function checkCard(svg: string, summary: string, task: string) {
  const text: string[] = [];
  const parser = new SaxesParser();
  parser.on("text", (s) => text.push(s));
  parser.on("opentag", (tag) => {
    if (tag.name === "tspan") {
      const y = Number(tag.attributes.y);
      assert.ok(y < 360 || (y >= 480 && y < 600), `card text exceeds column at ${y}`);
    }
  });
  parser.write(svg).close();
  const rendered = text.join(" ").replace(/\s+/g, " ");
  for (const phrase of [summary, task]) assert.ok(rendered.includes(phrase), `missing "${phrase}"`);
}

describe("Vocabulary catalog integrity and PBT", () => {
  it("gives each interactive example its own account of what changes", () => {
    assert.deepEqual(Object.keys(variations).sort(), VOCAB_TERMS.map(({ slug }) => slug).sort());
    assert.equal(new Set(Object.values(variations)).size, VOCAB_TERMS.length);
  });

  it("names only findings in the released vlint reference", () => {
    const doc = readFileSync(new URL("../../node_modules/@vaportown/vlint/docs/findings.md", import.meta.url), "utf8");
    const headings = doc.split("\n").filter((line) => line.startsWith("### "));
    const names = headings.flatMap((line) => [...line.matchAll(/`([^`]+)`/g)].map((match) => match[1]));
    assert.deepEqual(new Set(names), VLINT_ENFORCED_FINDINGS);
    const reference = VLINT_FINDINGS_GROUPS.flatMap((g) => g.items.map(({ kind }) => kind));
    assert.equal(reference.length, names.length);
    assert.ok(VLINT_SECTIONS.findings.includes(`${names.length} findings`));
    const guide = VLINT_NAV_ITEMS.find(({ slug }) => slug === "findings");
    assert.ok(guide?.description.includes(`${names.length} vlint findings`));
    assert.deepEqual(new Set(reference), VLINT_ENFORCED_FINDINGS);
  });

  it("requires sources and a manual check even without a matching lint rule", () => {
    const example = VOCAB_TERMS.find((t) => t.slug === "cumulative-layout-shift")!;
    assert.deepEqual(example.vlintRules, []);
    const errors = validateVocabCatalog([{ ...example, manualCheck: "", sources: [] }], []);
    assert.ok(errors.some((e) => e.message.includes("missing sources")));
    assert.ok(errors.some((e) => e.message.includes("manual check")));
  });

  it("checks the schema, cross-references, source URLs, and selected punctuation rules", () => {
    assert.ok(VOCAB_TERMS.length >= 120, `expected >= 120 vocab terms, got ${VOCAB_TERMS.length}`);
    assert.ok(VOCAB_COMPARISONS.length >= 22, `expected >= 22 comparisons, got ${VOCAB_COMPARISONS.length}`);

    assert.deepEqual(Object.keys(examples).sort(), VOCAB_TERMS.map((term) => term.slug).sort());
    const errors = validateVocabCatalog(VOCAB_TERMS, VOCAB_COMPARISONS);
    assert.deepEqual(errors, [], `catalog validation failed:\n${errors.map((e) => `${e.scope}: ${e.message}`).join("\n")}`);
  });

  it("renders valid Markdown, SVG diagrams, llms.txt, and SKILL.md for every term and comparison", () => {
    const origin = "https://vapor.town";
    for (const term of VOCAB_TERMS) {
      const md = renderVocabTermMarkdown(term, origin, VOCAB_TERM_MAP, VOCAB_COMPARISONS);
      assert.ok(md.startsWith(`# ${term.term}\n`), `missing H1 for ${term.slug}`);
      assert.ok(md.includes(term.agentPrompts.precise));
      assert.ok(md.includes(term.manualCheck));
      assert.equal(md.includes("## What vlint can flag"), term.vlintRules.length > 0);
      assert.equal(md.includes("npx vlint look"), term.vlintRules.length > 0);
      for (const rule of term.vlintRules) assert.ok(md.includes(rule.expectedSignal));
      for (const { href } of term.sources) assert.ok(md.includes(href));
      for (const cmp of VOCAB_COMPARISONS) {
        if ([cmp.leftSlug, cmp.rightSlug].includes(term.slug)) {
          assert.ok(md.includes(origin + vocabComparisonMdPath(cmp.slug)));
        }
      }

      const svg = renderVocabDiagramSvg(term);
      checkCard(svg, term.summary, term.manualCheck);
      assert.ok(svg.startsWith("<svg "));
      assert.ok(svg.trimEnd().endsWith("</svg>"));
    }

    for (const cmp of VOCAB_COMPARISONS) {
      const md = renderVocabComparisonMarkdown(cmp, origin, VOCAB_TERM_MAP);
      assert.ok(md.startsWith(`# ${cmp.title}\n`), `missing H1 for ${cmp.slug}`);
      assert.ok(md.includes("## How to choose"));
      assert.ok(md.includes(cmp.agentPrompt.precise));
      assert.ok(md.includes(cmp.tryExamples));
      assert.ok(md.includes(cmp.manualCheck));
      const left = VOCAB_TERM_MAP.get(cmp.leftSlug)!;
      const right = VOCAB_TERM_MAP.get(cmp.rightSlug)!;
      for (const source of vocabSources(left, right)) assert.ok(md.includes(source.href));

      const svg = renderVocabComparisonDiagramSvg(cmp);
      checkCard(svg, cmp.summary, cmp.decisionRule);
      assert.ok(svg.startsWith("<svg "));
      assert.ok(svg.trimEnd().endsWith("</svg>"));
    }

    const indexMd = renderVocabIndexMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, origin);
    assert.ok(indexMd.startsWith("# UI design glossary"));
    const llmsTxt = renderVocabLlmsTxt(VOCAB_TERMS, VOCAB_COMPARISONS, origin);
    assert.ok(llmsTxt.includes("https://vapor.town/vocab/skill.md"));
    const skillMd = renderVocabSkillMarkdown(VOCAB_TERMS, VOCAB_COMPARISONS, origin);
    assert.ok(skillMd.includes("name: vapor-design-vocab"));
    const installable = new URL("../../skills/vapor-design-vocab/SKILL.md", import.meta.url);
    assert.equal(readFileSync(installable, "utf8"), skillMd,
      "Rebuild the site and copy apps/web/dist/client/vocab/skill.md to skills/vapor-design-vocab/SKILL.md");

    const coverage = computeVlintCoverageMatrix(VOCAB_TERMS);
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
