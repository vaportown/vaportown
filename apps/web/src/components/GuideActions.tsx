// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { PageOutline, revealItem } from "./PageOutline";
import "./guides.css";

type Format = "editorial" | "markdown";

// A section link, including one reached with Back, needs its formatted heading.
// Keep the source view local to the visit in which the reader requested it.
export function useGuideFormat() {
  const visit = useRouterState({ select: state => state.location });
  const [source, setSource] = useState<typeof visit>();
  const mode: Format = source === visit ? "markdown" : "editorial";
  return [mode, (next: Format) => setSource(next === "markdown" ? visit : undefined)] as const;
}

export function GuideKicker({ index, children }: { index: string; children: ReactNode }) {
  return (
    <div className="reading-kicker">
      <span>{children}</span>
      <a href={index} className="reading-link guide-jump">All guides <span aria-hidden="true">↓</span></a>
    </div>
  );
}

export function GuideSidebar({ id, label, slug, children }: {
  id: string;
  label: string;
  slug: string;
  children: ReactNode;
}) {
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    const list = sidebar.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!list || !item) return;
    const resize = new ResizeObserver(() => revealItem(list, item));
    resize.observe(list);
    return () => resize.disconnect();
  }, [slug]);
  return (
    <aside ref={sidebar} id={id} tabIndex={-1} className="docs-sidebar" aria-label={label}>
      {children}
    </aside>
  );
}

export function GuideOutline({ sections }: {
  sections: readonly { readonly heading: string; readonly id: string }[];
}) {
  const headings = useMemo(() => sections.map(({ id, heading }) => ({ id, label: heading })), [sections]);
  return headings.length > 1 ? <PageOutline headings={headings} /> : null;
}

export function GuideActions({ path, value, onChange, children }: {
  path: string;
  value: Format;
  onChange: (format: Format) => void;
  children?: ReactNode;
}) {
  return (
    <div className="docs-actions guide-actions">
      {(["editorial", "markdown"] as const).map(format => (
        <button
          key={format}
          type="button"
          aria-pressed={value === format}
          onClick={() => onChange(format)}
        >
          {format === "editorial" ? "Formatted" : "Markdown"}
        </button>
      ))}
      <a href={path} className="reading-link">Raw .md</a>
      {children}
    </div>
  );
}
