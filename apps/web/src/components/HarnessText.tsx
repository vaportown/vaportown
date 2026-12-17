// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ReactNode } from "react";
import { ShortcutText } from "@vaportown/ui";
import { harnessRuns } from "../lib/harness-names";

// spec[impl ui.design.site-and-app]
// The name remains selectable text. An enclosing link or control owns the
// interaction, and its accessible name needs no second copy in the icon.
export function harnessText(text: string, shortcuts = false): ReactNode {
  const parts: ReactNode[] = [];
  for (const run of harnessRuns(text)) {
    if (run.src) {
      parts.push(
        <span key={run.start} className="harness-name" data-type="ui">
          <img src={run.src} width={16} height={16} alt="" fetchPriority="low" />{run.text}
        </span>,
      );
    } else {
      parts.push(shortcuts ? <ShortcutText key={run.start} text={run.text} /> : run.text);
    }
  }
  return parts.length === 1 ? parts[0] : parts;
}

export function GuideText({ text }: { text: string }) {
  return harnessText(text, true);
}
