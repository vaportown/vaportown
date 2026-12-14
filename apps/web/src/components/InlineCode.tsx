// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Fragment, type ReactNode } from "react";
import { Kbd, ShortcutText, matchWholeShortcut } from "@vaportown/ui";

/** `backtick` spans become inline code, matching the Markdown twin. */
export function withInlineCode(text: string): ReactNode {
  const parts = text.split(/`([^`]+)`/);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? <code key={idx}>{part}</code> : <Fragment key={idx}>{part}</Fragment>,
  );
}

// Share links, bold labels, and code with the Markdown edition. Keep
// code spans opaque, including link examples inside a code span.
export function withGuideLinks(text: string): ReactNode {
  return text.split(/(`[^`]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\((?:https:\/\/|\/(?!\/))[^\s()]+\))/).map((part, idx) => {
    if (idx % 2 === 0) return <Fragment key={idx}><ShortcutText text={part} /></Fragment>;
    if (part.startsWith("`")) {
      const literal = part.slice(1, -1);
      const kbdTokens = matchWholeShortcut(literal);
      return kbdTokens ? <Kbd key={idx} tokens={kbdTokens} /> : <code key={idx}>{literal}</code>;
    }
    if (part.startsWith("**")) {
      return <strong key={idx}>{withGuideLinks(part.slice(2, -2))}</strong>;
    }
    const split = part.indexOf("](");
    return <a key={idx} className="sl-link" href={part.slice(split + 2, -1)}>{part.slice(1, split)}</a>;
  });
}
