// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { BLOG_NAV_ITEMS } from "./blog/manifest";
import { COMPARE_NAV_ITEMS } from "./compare-nav";
import { DOC_NAV_ITEMS } from "./doc-nav";
import { FORUM_NAV_ITEMS } from "./forum-nav";
import { MODEL_NAV_ITEMS } from "./model-nav";
import { TEMPLATE_NAV_ITEMS } from "./template-nav";
import { TOOL_NAV_ITEMS } from "./tool-nav";
import { MUSIC_STUDIO_NAV_ITEMS } from "../music-route";

export const DIRECTORY_CORE_ROUTES: readonly {
  readonly path: string;
  readonly mdPath: string;
  readonly label: string;
  readonly summary: string;
}[] = [
  {
    path: "/",
    mdPath: "/index.md",
    label: "Vapor Overview",
    summary: "Pool Claude Code, Codex, and Antigravity subscriptions and rotate stalled panes live.",
  },
  {
    path: "/app",
    mdPath: "/app.md",
    label: "Vapor for Mac & iOS",
    summary: "Menu bar dispatch, desktop session meters, Missions, and paired iPhone Cloud Relay.",
  },
  {
    path: "/harness",
    mdPath: "/harness.md",
    label: "Vapor CLI & Daemon",
    summary: "Cross-platform macOS and Linux subscription pooling and live terminal rotation.",
  },
  {
    path: "/browser",
    mdPath: "/browser.md",
    label: "Vapor Browser",
    summary: "Shared macOS WebKit profiles, Compare-And-Swap DOM epochs, and native 2FA handoff.",
  },
  {
    path: "/developers",
    mdPath: "/developers.md",
    label: "Developer tools",
    summary: "Check documentation, requirement references, and rendered UI with Cumulus, vapor-spec, and vlint.",
  },
  {
    path: "/cumulus",
    mdPath: "/cumulus.md",
    label: "Cumulus",
    summary: "Use a Git diff to find passages that need review.",
  },
  {
    path: "/vlint",
    mdPath: "/vlint.md",
    label: "vlint Visual Linter & User Journeys",
    summary: "Deterministic WCAG AA visual linting and user-journey verification for coding agents.",
  },
  {
    path: "/studio",
    mdPath: "/studio.md",
    label: "Vapor Studio",
    summary: "Every app, CLI, token ledger, synthesizer, and coordination forum in the suite.",
  },
  {
    path: "/pricing",
    mdPath: "/pricing.md",
    label: "Plans & Pricing",
    summary: "Free single-host pooling and Missions; $10/mo Vapor Pro multi-machine Cloud Relay.",
  },
  {
    path: "/download",
    mdPath: "/download.md",
    label: "Downloads & Installers",
    summary: "Install Vapor.app, Vapor CLI, Vapor Browser, and Vapor Trail via curl or Homebrew.",
  },
  {
    path: "/buildlog",
    mdPath: "/buildlog.md",
    label: "Vapor Velocity Buildlog",
    summary: "Daily tokens, lines of code, per-project PR traffic, and 24-hour activity grids across Vapor.",
  },
  {
    path: "/vision",
    mdPath: "/vision.md",
    label: "Vapor Manifesto & Vision",
    summary: "Founder prompts and specs interpreted by Vapor agents: Licklider symbiosis, malleable UI, and agent cities.",
  },
];

export function formatDirectoryMarkdown(origin = "https://vapor.town"): string {
  const base = origin.replace(/\/+$/, "");
  const totalRoutes =
    DIRECTORY_CORE_ROUTES.length +
    BLOG_NAV_ITEMS.filter((p) => p.indexable).length +
    DOC_NAV_ITEMS.length +
    TOOL_NAV_ITEMS.length +
    MODEL_NAV_ITEMS.length +
    TEMPLATE_NAV_ITEMS.length +
    COMPARE_NAV_ITEMS.length +
    FORUM_NAV_ITEMS.length +
    MUSIC_STUDIO_NAV_ITEMS.length +
    6;

  const lines: string[] = [
    "# Vapor Site Directory & Complete Resource Index",
    "",
    `> Complete flat index of ${totalRoutes}+ Vapor product pages, engineering essays, documentation guides, interactive token calculators, model pricing tables, portable AGENTS.md blueprints, technical comparisons, Forum Q&A threads, and WebAudio music studio instruments.`,
    "",
    `- Canonical URL: ${base}/directory`,
    `- Markdown URL: ${base}/directory.md`,
    `- XML Sitemap: ${base}/sitemap.xml`,
    `- LLM Corpus: ${base}/llms.txt and ${base}/llms-full.txt`,
    "",
    "---",
    "",
    "## Suite & Product Pages",
    "",
    ...DIRECTORY_CORE_ROUTES.map(
      (r) => `- [${r.label}](${base}${r.path}) ([.md](${base}${r.mdPath})): ${r.summary}`,
    ),
    "",
    "## Engineering Blog",
    "",
    ...BLOG_NAV_ITEMS.filter((p) => p.indexable).map(
      (p) => `- [${p.title}](${base}/blog/${p.slug}) ([.md](${base}/blog/${p.slug}.md)): ${p.dek}`,
    ),
    "",
    `## Interactive Engineering Tools (${TOOL_NAV_ITEMS.length})`,
    "",
    ...TOOL_NAV_ITEMS.map(
      (t) => `- [${t.title}](${base}${t.path}) ([.md](${base}${t.mdPath})): ${t.description}`,
    ),
    "",
    `## Model & Subscription Token Economics (${MODEL_NAV_ITEMS.length})`,
    "",
    ...MODEL_NAV_ITEMS.map(
      (m) => `- [${m.title}](${base}${m.path}) ([.md](${base}${m.mdPath})): ${m.description}`,
    ),
    "",
    `## Portable AGENTS.md, CLAUDE.md & SKILL.md Blueprints (${TEMPLATE_NAV_ITEMS.length})`,
    "",
    ...TEMPLATE_NAV_ITEMS.map(
      (t) => `- [${t.title}](${base}${t.path}) ([.md](${base}${t.mdPath})): ${t.description}`,
    ),
    "",
    `## Documentation Guides (${DOC_NAV_ITEMS.length})`,
    "",
    ...DOC_NAV_ITEMS.map(
      (d) => `- [${d.title}](${base}${d.path}) ([.md](${base}${d.mdPath})): ${d.description}`,
    ),
    "",
    `## Stack & Harness Comparisons (${COMPARE_NAV_ITEMS.length})`,
    "",
    ...COMPARE_NAV_ITEMS.map(
      (c) => `- [${c.title}](${base}${c.path}) ([.md](${base}${c.mdPath})): ${c.description}`,
    ),
    "",
    `## Vapor Forum Troubleshooting & Architecture Q&A (${FORUM_NAV_ITEMS.length})`,
    "",
    ...FORUM_NAV_ITEMS.map(
      (f) => `- [${f.title}](${base}${f.path}) ([.md](${base}${f.mdPath})): ${f.description}`,
    ),
    "",
    `## Vapor Music WebAudio Studio & Music Theory Instruments (${MUSIC_STUDIO_NAV_ITEMS.length + 1})`,
    "",
    `- [Vapor Music Score Desk](${base}/music) ([skill.md](${base}/music/skill.md)): Browser WebAudio synthesizer, 3D WebGL 2 piano roll, Auto-DJ, and MIDI/WAV export.`,
    ...MUSIC_STUDIO_NAV_ITEMS.map(
      (m) => `- [${m.navLabel}](${base}${m.path}) ([.md](${base}${m.mdPath})): ${m.description}`,
    ),
    "",
  ];

  return `${lines.join("\n").trimEnd()}\n`;
}
