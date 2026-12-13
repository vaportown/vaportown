// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Fragment, type ReactNode } from "react";
import {
  formatShortcutKeys,
  matchWholeShortcut,
  parseShortcutText,
  type ShortcutTextSegment,
} from "./shortcuts-machine.js";

export { matchWholeShortcut, parseShortcutText, type ShortcutTextSegment };

export type KbdPlatform = "auto" | "mac";

export interface KbdProps {
  readonly children?: string | undefined;
  readonly platform?: KbdPlatform | undefined;
  readonly className?: string | undefined;
  readonly keys?: string | undefined;
  readonly tokens?: readonly string[] | undefined;
}

export function detectIsMac(): boolean {
  // Node exposes the build host's navigator. Keep static HTML independent of it.
  if (typeof window === "undefined" || typeof navigator === "undefined") return true;
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
}

export function Kbd({ keys, tokens, platform = "auto", children, className }: KbdProps) {
  const isMac = platform === "mac" ? true : detectIsMac();
  const renderedTokens = tokens
    ? tokens
    : keys
      ? formatShortcutKeys(keys, isMac)
      : children
        ? [children]
        : [];

  return (
    <span className={className ? `ui-kbd-group ${className}` : "ui-kbd-group"}>
      {renderedTokens.map((tok, i) => (
        <kbd key={`${tok}-${i}`} className="ui-kbd">
          {tok}
        </kbd>
      ))}
    </span>
  );
}

export interface ShortcutTextProps {
  readonly text: string;
  readonly platform?: KbdPlatform | undefined;
}

export function ShortcutText({ text, platform = "auto" }: ShortcutTextProps): ReactNode {
  const isMac = platform === "mac" ? true : detectIsMac();
  const segments = parseShortcutText(text, isMac);
  if (segments.length === 1 && segments[0]?.kind === "text") {
    return text;
  }
  return segments.map((seg, idx) =>
    seg.kind === "kbd" ? (
      <Kbd key={`kbd-${idx}-${seg.raw}`} tokens={seg.tokens} />
    ) : (
      <Fragment key={`txt-${idx}`}>{seg.value}</Fragment>
    ),
  );
}
