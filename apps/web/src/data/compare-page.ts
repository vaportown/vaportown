// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { CompareNavItem } from "./compare-nav";
import { type ComparisonTable, tableMarkdown } from "./compare-groups";

type Link = readonly [label: string, href: string];

interface ComparisonSection {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly references?: readonly Link[];
  readonly codeBlock?: { title: string; lang: string; code: string };
}

export interface ComparisonContent {
  readonly reviewedAt: string;
  readonly summary: string;
  readonly table: ComparisonTable;
  readonly sections: readonly ComparisonSection[];
  readonly faqs: readonly { question: string; answer: string }[];
  readonly related: readonly Link[];
}

export type ComparisonPageSpec = CompareNavItem & ComparisonContent;

export function renderComparisonMarkdown(page: ComparisonPageSpec, origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const link = ([label, href]: Link) => `- [${label}](${new URL(href, base).href})`;
  const lines: string[] = [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `- Category: ${page.category}`,
    `- Reviewed: ${page.reviewedAt}`,
    `- Canonical URL: ${base}${page.path}`,
    `- Markdown URL: ${base}${page.mdPath}`,
    "",
    "---",
    "",
    page.summary,
    "",
    `## ${page.table.title}`,
    "",
    ...tableMarkdown(page.table, base),
    "",
  ];
  for (const { heading, paragraphs, codeBlock, references } of page.sections) {
    lines.push(`## ${heading}`, "", ...paragraphs.flatMap((text) => [text, ""]));
    if (codeBlock) lines.push(codeBlock.title, "", "```" + codeBlock.lang, codeBlock.code.trim(), "```", "");
    if (references) lines.push(...references.map(link), "");
  }
  lines.push("## Frequently asked questions", "");
  for (const { question, answer } of page.faqs) lines.push(`### ${question}`, "", answer, "");
  lines.push("## Related resources", "", ...page.related.map(link));
  return lines.join("\n") + "\n";
}
