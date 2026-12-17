// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { harnessText, GuideText } from "./HarnessText";
import { Fragment, type ReactNode } from "react";
import { Kbd, matchWholeShortcut } from "@vaportown/ui";
import { wrapShell } from "../lib/shell-wrap";

export function InlineCode({ text }: { text: string }) {
  return <code>{wrapShell(text, (word, start, style) => (
    <span key={start} className={style}>{word}</span>
  ))}</code>;
}

function inlineCodeParts(text: string): string[] {
  return text.split(/`([^`]+)`/);
}

/** `backtick` spans become inline code, matching the Markdown twin. */
export function withInlineCode(text: string): ReactNode {
  const parts = inlineCodeParts(text);
  if (parts.length === 1) return harnessText(text);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? <InlineCode key={idx} text={part} /> : <Fragment key={idx}>{harnessText(part)}</Fragment>,
  );
}

// Share links, bold labels, and code with the Markdown edition. Keep
// code spans opaque, including link examples inside a code span.
function guideParts(text: string) {
  return text.split(/(`[^`]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\((?:https:\/\/|\/(?!\/))[^\s()]+\))/).map((part, idx) => {
    if (idx % 2 === 0) return {kind: "text", text: part} as const;
    if (part.startsWith("`")) return {kind: "code", text: part.slice(1, -1)} as const;
    if (part.startsWith("**")) return {kind: "strong", text: part.slice(2, -2)} as const;
    const split = part.indexOf("](");
    return {kind: "link", text: part.slice(1, split), href: part.slice(split + 2, -1)} as const;
  });
}

export function guideLabel(text: string): string {
  return guideParts(text).map(part => {
    if (part.kind === "strong") return guideLabel(part.text);
    if (part.kind === "link") return inlineCodeParts(part.text).join("");
    return part.text;
  }).join("");
}

export function withGuideLinks(text: string): ReactNode {
  return guideParts(text).map((part, idx) => {
    switch (part.kind) {
      case "text":
        return <Fragment key={idx}><GuideText text={part.text} /></Fragment>;
      case "code": {
        const keys = matchWholeShortcut(part.text);
        return keys ? <Kbd key={idx} tokens={keys} /> : <InlineCode key={idx} text={part.text} />;
      }
      case "strong":
        return <strong key={idx}>{withGuideLinks(part.text)}</strong>;
      case "link":
        return <a key={idx} className="sl-link" href={part.href}>{withInlineCode(part.text)}</a>;
    }
  });
}
