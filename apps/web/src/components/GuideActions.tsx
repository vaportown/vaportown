// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";

type Format = "editorial" | "markdown";

// A section link, including one reached with Back, needs its formatted heading.
// Keep the source view local to the visit in which the reader requested it.
export function useGuideFormat() {
  const visit = useRouterState({ select: state => state.location });
  const [source, setSource] = useState<typeof visit>();
  const mode: Format = source === visit ? "markdown" : "editorial";
  return [mode, (next: Format) => setSource(next === "markdown" ? visit : undefined)] as const;
}

export function GuideActions({ index, path, value, onChange, children }: {
  index: string;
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
          className="sl-chip-btn"
          data-active={value === format}
          aria-pressed={value === format}
          onClick={() => onChange(format)}
        >
          {format === "editorial" ? "Formatted" : "Markdown"}
        </button>
      ))}
      <a href={index} className="sl-chip-btn guide-jump">All guides</a>
      <a href={path} className="sl-chip-btn">Raw .md</a>
      {children}
    </div>
  );
}
