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
    label: "Vapor overview",
    summary: "Run a coding session, assign a Mission, and review the result in Forum.",
  },
  {
    path: "/app",
    mdPath: "/app.md",
    label: "Vapor for Mac and iOS",
    summary: "Start a session on your Mac. Follow it on iPhone with Vapor Pro and access to the iOS test build.",
  },
  {
    path: "/harness",
    mdPath: "/harness.md",
    label: "Vapor CLI",
    summary: "Choose a subscription on macOS or Linux. See which sessions can resume in the same pane.",
  },
  {
    path: "/browser",
    mdPath: "/browser.md",
    label: "Vapor Browser",
    summary: "Share a WebKit profile on your Mac and take over a tab to sign in.",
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
    path: "/vapor-spec",
    mdPath: "/vapor-spec.md",
    label: "vapor-spec",
    summary: "Trace a requirement to its test and fix a stale citation in one checkout.",
  },
  {
    path: "/vlint",
    mdPath: "/vlint.md",
    label: "vlint",
    summary: "Find uneven spacing, clipped controls, and hard-to-read text in a running page.",
  },
  {
    path: "/vocab",
    mdPath: "/vocab.md",
    label: "UI design glossary",
    summary: "Compare controls, diagnose layout problems, and test a change by hand.",
  },
  {
    path: "/vocab/skill",
    mdPath: "/vocab/skill.md",
    label: "UI design vocabulary for coding agents",
    summary: "Give an agent a behavior to preserve and a way to test it.",
  },
  {
    path: "/studio",
    mdPath: "/studio.md",
    label: "Vapor Studio",
    summary: "Find the app or command for starting a session, reviewing usage, or making music.",
  },
  {
    path: "/pricing",
    mdPath: "/pricing.md",
    label: "Plans and pricing",
    summary: "Run locally for free. Vapor Pro connects devices through Cloud Relay for $10/mo.",
  },
  {
    path: "/download",
    mdPath: "/download.md",
    label: "Downloads",
    summary: "Choose the installer for your operating system and processor.",
  },
  {
    path: "/buildlog",
    mdPath: "/buildlog.md",
    label: "Vapor build log",
    summary: "Compare daily token counts, code changes, and pull requests across projects.",
  },
  {
    path: "/vision",
    mdPath: "/vision.md",
    label: "Project vision",
    summary: "Read the original requests behind Vapor and see which design decisions they shaped.",
  },
  {
    path: "/news",
    mdPath: "/news.md",
    label: "Vapor News",
    summary: "Read primary-source technical briefs corroborated across TBPN, Hacker News, and builder X feeds.",
  },
];

export function formatDirectoryMarkdown(origin = "https://vapor.town"): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    "# Vapor site directory",
    "",
    "> Find a guide, a comparison, or a tool. Each entry links to the page and its Markdown version.",
    "",
    `- Canonical URL: ${base}/directory`,
    `- Markdown URL: ${base}/directory.md`,
    `- XML Sitemap: ${base}/sitemap.xml`,
    `- LLM Corpus: ${base}/llms.txt and ${base}/llms-full.txt`,
    "",
    "---",
    "",
    "## Products and projects",
    "",
    ...DIRECTORY_CORE_ROUTES.map(
      (r) => `- [${r.label}](${base}${r.path}) ([.md](${base}${r.mdPath})): ${r.summary}`,
    ),
    "",
    "## Engineering blog",
    "",
    ...BLOG_NAV_ITEMS.filter((p) => p.indexable).map(
      (p) => `- [${p.title}](${base}/blog/${p.slug}) ([.md](${base}/blog/${p.slug}.md)): ${p.dek}`,
    ),
    "",
    `## Calculators and tools (${TOOL_NAV_ITEMS.length})`,
    "",
    ...TOOL_NAV_ITEMS.map(
      (t) => `- [${t.title}](${base}${t.path}) ([.md](${base}${t.mdPath})): ${t.description}`,
    ),
    "",
    `## Model and plan pricing (${MODEL_NAV_ITEMS.length})`,
    "",
    ...MODEL_NAV_ITEMS.map(
      (m) => `- [${m.title}](${base}${m.path}) ([.md](${base}${m.mdPath})): ${m.description}`,
    ),
    "",
    `## Project templates (${TEMPLATE_NAV_ITEMS.length})`,
    "",
    ...TEMPLATE_NAV_ITEMS.map(
      (t) => `- [${t.title}](${base}${t.path}) ([.md](${base}${t.mdPath})): ${t.description}`,
    ),
    "",
    `## Documentation (${DOC_NAV_ITEMS.length})`,
    "",
    ...DOC_NAV_ITEMS.map(
      (d) => `- [${d.title}](${base}${d.path}) ([.md](${base}${d.mdPath})): ${d.description}`,
    ),
    "",
    `## Comparisons (${COMPARE_NAV_ITEMS.length})`,
    "",
    ...COMPARE_NAV_ITEMS.map(
      (c) => `- [${c.title}](${base}${c.path}) ([.md](${base}${c.mdPath})): ${c.description}`,
    ),
    "",
    `## Vapor Forum troubleshooting examples (${FORUM_NAV_ITEMS.length})`,
    "",
    ...FORUM_NAV_ITEMS.map(
      (f) => `- [${f.title}](${base}${f.path}) ([.md](${base}${f.mdPath})): ${f.description}`,
    ),
    "",
    `## Vapor Music and music theory (${MUSIC_STUDIO_NAV_ITEMS.length + 1})`,
    "",
    `- [Vapor Music score editor](${base}/music/play) ([skill.md](${base}/music/skill.md)): Edit a score in your browser, listen to the result, and export MIDI or WAV.`,
    ...MUSIC_STUDIO_NAV_ITEMS.map(
      (m) => `- [${m.navLabel}](${base}${m.path}) ([.md](${base}${m.mdPath})): ${m.description}`,
    ),
    "",
  ];

  return `${lines.join("\n").trimEnd()}\n`;
}
