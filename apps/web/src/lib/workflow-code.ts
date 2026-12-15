// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export function workflowCodeTitle(lang: string) {
  return lang === "json" ? "JSON" : lang === "text" ? "Agent brief" : "Shell";
}

// Marked escapes code spans in both renderers. Keep arguments in the site's
// inline code color and distinguish the executable without changing the text.
export function markWorkflowCommands(html: string) {
  return html.replace(/<code>(vapor|npm|cargo)(?= [^<\n]+<\/code>)/g,
    '<code><span class="wf-executable">$1</span>');
}
