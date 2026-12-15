// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ToolNavItem } from "../tool-nav";

export const TOOL_GROUPS = ["All", "Costs", "Context", "Setup", "Security", "Web"] as const;
export type ToolGroup = typeof TOOL_GROUPS[number];

const categories: Readonly<Record<string, Exclude<ToolGroup, "All">>> = {
  "Token economics": "Costs",
  "Context engineering": "Context",
  "Multi-agent routing": "Setup",
  "Setup & operations": "Setup",
  "Security & sandboxing": "Security",
  "Transcripts & privacy": "Security",
  "GEO & AI discovery": "Web",
  "Visual linting": "Web",
};

function toolGroup(tool: ToolNavItem) {
  return categories[tool.category];
}

// Treat file names, slugs and prose alike, so “AGENTS.md” also matches “agents md”.
function words(text: string) {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function filterTools(tools: readonly ToolNavItem[], group: ToolGroup, query: string) {
  const terms = words(query);
  if (query.trim() && !terms.length) return [];
  return tools.filter(tool => {
    if (group !== "All" && toolGroup(tool) !== group) return false;
    const text = words([
      tool.navLabel, tool.title, tool.description, tool.slug, tool.category, toolGroup(tool),
    ].join(" ")).join(" ");
    return terms.every(term => text.includes(term));
  });
}
