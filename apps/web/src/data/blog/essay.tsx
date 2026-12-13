// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Fragment, type ReactNode } from "react";
import { MarkdownView } from "../../components/MarkdownView";
import { MarginNote, ProseWithNote, SectionHeading } from "../../components/blog/TuftePrimitives";
import type { BlogNavItem } from "./manifest";
import type { BlogPostDocument } from "./types";

interface Section {
  id: string;
  label: string;
  body: string;
  figure?: ReactNode;
  details?: { id: string; label: string; text: string }[];
  note?: { term: string; text: string; anchor: string };
}

// Keep article headings, note text, and links identical in the reader and feed.
export function essay(meta: BlogNavItem, opening: string, sections: Section[]): BlogPostDocument {
  return {
    ...meta,
    ...(meta.publishedAt < "2026-12-12" ? { updatedAt: "2026-12-12" } : {}),
    headings: sections.map(({ id, label }) => ({ id, label })),
    highlights: sections.slice(0, 3).map(({ label }) => label),
    review: {
      author: "Vapor engineering",
      reviewer: "Pending independent review",
      reviewerType: "AI editorial review",
      sourceCheckedAt: "2026-12-12",
    },
    markdownBody: [
      opening,
      ...sections.map(({ label, note, body, details }) =>
        [
          `## ${label}`,
          ...(note ? [note.anchor, `> **Note (${note.term}):** ${note.text}`] : []),
          body,
          ...(details ?? []).flatMap((part) => [`### ${part.label}`, part.text]),
        ].join("\n\n"),
      ),
    ].join("\n\n"),
    renderBody: () => (
      <>
        <MarkdownView markdown={opening} />
        {sections.map(({ id, label, note, body, details, figure }) => (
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
            {figure}
          </Fragment>
        ))}
      </>
    ),
  };
}
