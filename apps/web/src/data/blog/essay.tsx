// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Fragment, type ComponentType } from "react";
import { MarkdownView } from "../../components/MarkdownView";
import { MarginNote, ProseWithNote, SectionHeading } from "../../components/blog/TuftePrimitives";
import { readNext } from "./read-next";
import type { BlogNavItem } from "./manifest";
import type { BlogPostDocument } from "./types";

interface Section {
  id: string;
  label: string;
  body: string;
  figure?: ComponentType;
  details?: { id: string; label: string; text: string }[];
  note?: { term: string; text: string; anchor: string };
}

// Keep article headings, note text, and links identical in the reader and feed.
export function essay(
  meta: BlogNavItem,
  sourceCheckedAt: string,
  opening: string,
  sections: Section[],
): BlogPostDocument {
  const next = readNext(meta.slug);
  return {
    ...meta,
    ...(meta.publishedAt < sourceCheckedAt ? { updatedAt: sourceCheckedAt } : {}),
    headings: sections.map(({ id, label }) => ({ id, label })),
    highlights: sections.slice(0, 3).map(({ label }) => label),
    review: {
      author: "Vapor engineering",
      reviewer: "Codex (GPT-6)",
      reviewerType: "AI editorial review",
      sourceCheckedAt,
    },
    markdownBody: [
      opening,
      ...(sections.some(({ figure }) => figure)
        ? [`[Open the article](https://vapor.town/blog/${meta.slug}) with JavaScript enabled to use the interactive figures.`]
        : []),
      ...sections.map(({ label, note, body, details }) =>
        [
          `## ${label}`,
          ...(note ? [note.anchor, `> **Note (${note.term}):** ${note.text}`] : []),
          body,
          ...(details ?? []).flatMap((part) => [`### ${part.label}`, part.text]),
        ].join("\n\n"),
      ),
      `**Try it** [${next.title}](https://vapor.town${next.href}). ${next.description}`,
      `**Related article** [${next.article.title}](https://vapor.town/blog/${next.article.slug})`,
    ].join("\n\n"),
    renderBody: () => (
      <>
        <MarkdownView markdown={opening} />
        {sections.map(({ id, label, note, body, details, figure: Figure }) => (
          <Fragment key={id}>
            <SectionHeading id={id}>{label}</SectionHeading>
            {note && (
              <ProseWithNote note={<MarginNote id={`${id}-note`} term={note.term}>{note.text}</MarginNote>}>
                <MarkdownView markdown={note.anchor} />
              </ProseWithNote>
            )}
            <MarkdownView markdown={body} />
            {details?.map((part) => (
              <Fragment key={part.id}>
                <h3 id={part.id}>{part.label}</h3>
                <MarkdownView markdown={part.text} />
              </Fragment>
            ))}
            {Figure && <Figure />}
          </Fragment>
        ))}
      </>
    ),
  };
}
