// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { NewsTopic } from "@vaportown/contracts";
import { escapeMarkdownInlineHtml, newsSourceGroups } from "@vaportown/domain";
import { slugifyHeading } from "./heading-id";

// The contents use stable editorial IDs. The original static pages used
// the heading text. A heading must never claim another section's bookmark.
export function newsBookmarks(topic: NewsTopic) {
  const sections = [
    ...(topic.evidenceTable ? [{ id: "evidence", heading: topic.evidenceTable.caption }] : []),
    ...topic.sections,
    { id: "limits", heading: "Limits" },
    ...(topic.faqs.length ? [{ id: "questions", heading: "Common questions" }] : []),
    ...(topic.correction ? [{ id: "correction", heading: "Correction" }] : []),
    ...newsSourceGroups(topic).map(({ id, label }) => ({ id, heading: label })),
    ...(topic.relatedLinks.length ? [{ id: "related", heading: "Related on Vapor" }] : []),
  ];
  const used = new Set(["root", "table-title", ...sections.map(section => section.id)]);
  return sections.map(({ id, heading }) => {
    const markdown = escapeMarkdownInlineHtml(heading);
    const slug = slugifyHeading(markdown);
    const alias = slug && !used.has(slug) ? slug : undefined;
    if (alias) used.add(alias);
    return { id, heading, markdown, alias };
  });
}
