// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { BLOG_NAV_ITEMS } from "./blog/manifest";
import { COMPARE_NAV_ITEMS } from "./compare-nav";
import { DOC_NAV_ITEMS } from "./doc-nav";
import { FORUM_NAV_ITEMS } from "./forum-nav";
import { MODEL_LINKS } from "./model-nav";
import { ROUTE_PAGE_META } from "./route-meta";
import { WORKFLOWS, workflowPath } from "./system-nav";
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
    path: "/pricing",
    mdPath: "/pricing.md",
    label: "Plans and pricing",
    summary: "Run locally for free. Vapor Pro connects devices through Cloud Relay for $10/mo.",
  },
  {
    path: "/download",
    mdPath: "/download.md",
    label: "Downloads",
    // claim[cli.platforms]
    summary: "Download the Mac app or install the CLI on macOS or Linux.",
  },
  {
    path: "/buildlog",
    mdPath: "/buildlog.md",
    label: "Vapor build log",
    summary: "Compare daily token counts, code changes, and pull requests across projects.",
  },
  {
    path: "/prompts",
    mdPath: "/prompts.md",
    label: "The prompts that built Vapor",
    summary: "Read excerpts from the first ten days and follow each to a related commit.",
  },
  {
    path: "/news",
    mdPath: "/news.md",
    label: "Vapor News",
    summary: ROUTE_PAGE_META["/news"]!.description,
  },
];

interface DirectoryEntry {
  readonly title: string;
  readonly navLabel?: string;
  readonly path: string;
  readonly mdPath: string;
  readonly description: string;
}

interface DirectorySection {
  readonly id: string;
  readonly label: string;
  readonly title: string;
  readonly href?: string;
  readonly entries: readonly DirectoryEntry[];
}

// Keep the section links, the compact index and both reading formats in sync.
export const DIRECTORY_SECTIONS: readonly DirectorySection[] = [
  {
    id: "products", label: "Products", title: "Products and projects",
    entries: DIRECTORY_CORE_ROUTES.map(({ label, summary, path, mdPath }) =>
      ({ title: label, description: summary, path, mdPath })),
  },
  { id: "models", label: "Models", title: "Coding models and pricing", href: "/models", entries: MODEL_LINKS },
  { id: "tools", label: "Tools", title: "Calculators and tools", href: "/tools", entries: TOOL_NAV_ITEMS },
  {
    id: "workflows", label: "Workflows", title: "Workflows", href: "/workflows",
    entries: WORKFLOWS.map(item => ({
      path: workflowPath(item), mdPath: workflowPath(item) + ".md", title: item.title, description: item.summary,
    })),
  },
  { id: "docs", label: "Docs", title: "Documentation", entries: DOC_NAV_ITEMS },
  { id: "compare", label: "Compare", title: "Comparisons", href: "/compare", entries: COMPARE_NAV_ITEMS },
  { id: "templates", label: "Templates", title: "Project templates", href: "/templates", entries: TEMPLATE_NAV_ITEMS },
  { id: "forum", label: "Forum", title: "Vapor Forum troubleshooting examples", href: "/forum", entries: FORUM_NAV_ITEMS },
  {
    id: "blog", label: "Blog", title: "Engineering blog", href: "/blog",
    entries: BLOG_NAV_ITEMS.filter(post => post.indexable).map(({ slug, title, dek }) => ({
      path: "/blog/" + slug, mdPath: "/blog/" + slug + ".md", title, description: dek,
    })),
  },
  {
    id: "music", label: "Music", title: "Vapor Music and music theory", href: "/music",
    entries: [
      { path: "/music/play", mdPath: "/music/skill.md", title: "Vapor Music score editor",
        description: "Edit a score in your browser, listen to the result, and export MIDI or WAV." },
      ...MUSIC_STUDIO_NAV_ITEMS.map(item => ({ ...item, title: item.navLabel })),
    ],
  },
];

export function formatDirectoryMarkdown(origin = "https://vapor.town"): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    "# Vapor site directory",
    "",
    "> Find a guide, a comparison, or a tool. Use the Markdown links to save a guide or open the music skill.",
    "",
    `- Canonical URL: ${base}/directory`,
    `- Markdown URL: ${base}/directory.md`,
    `- XML Sitemap: ${base}/sitemap.xml`,
    `- LLM Corpus: ${base}/llms.txt and ${base}/llms-full.txt`,
    "",
    "---",
    "",
    ...DIRECTORY_SECTIONS.flatMap(group => [
      `## ${group.title} (${group.entries.length})`,
      "",
      ...(group.href ? [`[${group.label}](${base}${group.href})`, ""] : []),
      ...group.entries.map(item =>
        `- [${item.title}](${base}${item.path}) ([${item.mdPath === "/music/skill.md" ? "skill.md" : ".md"}](${base}${item.mdPath})): ${item.description}`),
      "",
    ]),
  ];
  return lines.join("\n");
}
