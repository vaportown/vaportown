// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Fragment, type ReactNode } from "react";

/** `backtick` spans become inline code, matching the Markdown twin. */
export function withInlineCode(text: string): ReactNode {
  const parts = text.split(/`([^`]+)`/);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? <code key={idx}>{part}</code> : <Fragment key={idx}>{part}</Fragment>,
  );
}
