// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ComponentProps } from "react";
import { GuideText } from "./HarnessText";
import { CommandMenu } from "@vaportown/ui/CommandMenu";
import type { CommandItem } from "@vaportown/ui";
import { BLOG_NAV_ITEMS } from "../data/blog/manifest";
import { COMPARE_NAV_ITEMS } from "../data/compare-nav";
import { DOC_NAV_ITEMS } from "../data/doc-nav";
import { TOOL_NAV_ITEMS } from "../data/tool-nav";
import { WORKFLOWS, workflowPath } from "../data/system-nav";

type Props = ComponentProps<typeof CommandMenu> & { go: (path: string) => void };

export default function SiteCommandMenu({ go, items, ...props }: Props) {
  const pages: readonly CommandItem[] = [
    {
      id: "cmd-home",
      label: "Home",
      description: "Run coding agents across your subscriptions on macOS or Linux.",
      group: "Pages",
      shortcut: "g h",
      keywords: ["home", "landing", "vapor"],
      onSelect: () => go("/"),
    },
    {
      id: "cmd-harness",
      label: "Vapor CLI (/harness)",
      description: "Continue a Claude Code or Codex review in the same terminal pane at a limit.",
      group: "Pages",
      shortcut: "g r",
      keywords: ["cli", "harness", "router", "subscriptions", "accounts", "limit", "terminal", "linux", "vapord"],
      onSelect: () => go("/harness"),
    },
    {
      id: "cmd-forum",
      label: "Vapor Forum (/forum)",
      description: "Read project threads, check task claims, and keep a decision",
      group: "Pages",
      keywords: ["forum", "board", "agents", "claims", "questions", "decisions", "missions"],
      onSelect: () => go("/forum"),
    },
    {
      id: "cmd-music",
      label: "Vapor Music (/music)",
      description: "Play a live score, guide the ensemble, and export MIDI",
      group: "Pages",
      keywords: ["listen", "music", "score", "audio", "midi"],
      onSelect: () => go("/music"),
    },
    {
      id: "cmd-browser",
      label: "Vapor Browser (/browser)",
      description: "Give agents a work profile separate from your personal browser.",
      group: "Pages",
      shortcut: "g w",
      keywords: ["browser", "webkit", "mcp", "profiles", "chrome", "handoff", "vapor-browser"],
      onSelect: () => go("/browser"),
    },
    {
      id: "cmd-compare",
      label: "Compare (/compare)",
      description: "Where Vapor fits next to account switchers, agent workspaces, and Chrome setups",
      group: "Pages",
      keywords: ["compare", "alternatives", "versus", "claude-swap", "conductor", "codexbar"],
      onSelect: () => go("/compare"),
    },
    {
      id: "cmd-tools",
      label: "Interactive Tools (/tools)",
      description: "Compare token costs, busy periods, and tool definitions",
      group: "Pages",
      keywords: ["tools", "calculator", "pricing", "claude code pricing", "cost", "mcp", "tokens", "fuel"],
      onSelect: () => go("/tools"),
    },
    {
      id: "cmd-workflows",
      label: "Workflows (/workflows)",
      description: "Try a decision or set up a recurring Mission.",
      group: "Pages",
      keywords: ["workflows", "missions", "steps", "checks"],
      onSelect: () => go("/workflows"),
    },
    {
      id: "cmd-models",
      label: "Compare coding models (/models)",
      description: "Check pass rates, costs, launch commands, and subscription limits",
      group: "Pages",
      keywords: ["models", "terminal-bench", "token pricing", "opus", "sonnet", "codex", "gemini", "cache"],
      onSelect: () => go("/models"),
    },
    {
      id: "cmd-templates",
      label: "AGENTS.md & SKILL.md Blueprints (/templates)",
      description: "Examples of project instructions, skills, and hooks",
      group: "Pages",
      keywords: ["templates", "agents.md", "claude.md", "skill.md", "hooks", "blueprints"],
      onSelect: () => go("/templates"),
    },
    {
      id: "cmd-directory",
      label: "Site directory (/directory)",
      description: "Find guides, coding tools, models, and workflows in HTML or Markdown.",
      group: "Pages",
      keywords: ["directory", "sitemap", "index", "all pages"],
      onSelect: () => go("/directory"),
    },
    ...TOOL_NAV_ITEMS.map((tool) => ({
      id: `cmd-tool-${tool.slug}`,
      label: tool.title,
      description: `${tool.category} · ${tool.path}`,
      group: "Interactive tools",
      keywords: [tool.slug, tool.navLabel, tool.category, tool.description],
      searchOnly: true,
      onSelect: () => go(tool.path),
    })),
    ...COMPARE_NAV_ITEMS.map((cmp) => ({
      id: `cmd-cmp-${cmp.slug}`,
      label: cmp.title,
      description: `${cmp.category} · ${cmp.path}`,
      group: "Comparisons",
      keywords: [cmp.slug, cmp.navLabel, cmp.category, cmp.description],
      searchOnly: true,
      onSelect: () => go(cmp.path),
    })),
    {
      id: "cmd-blog",
      label: "Engineering blog (/blog)",
      description: "Run examples of handoffs, browser automation, verification, and cost estimates",
      group: "Pages",
      shortcut: "g e",
      keywords: ["blog", "essays", "engineering", "writing", "tla", "rex", "browser", "trail"],
      onSelect: () => go("/blog"),
    },
    {
      id: "cmd-news",
      label: "Vapor News (/news)",
      description: "Read developer news and follow original sources.",
      group: "Pages",
      keywords: ["news", "briefs", "tbpn", "hacker news", "benchmarks", "releases"],
      onSelect: () => go("/news"),
    },
    {
      id: "cmd-developers",
      label: "Developer tools (/developers)",
      description: "Choose a check for documentation, requirements, or rendered UI.",
      group: "Pages",
      keywords: ["requirements traceability", "vapor-spec", "vlint", "Cumulus"],
      onSelect: () => go("/developers"),
    },
    {
      id: "cmd-cumulus",
      label: "Cumulus (/cumulus)",
      description: "Find documentation drift in a Git diff.",
      group: "Pages",
      keywords: ["documentation", "claims", "docs as code", "stale"],
      onSelect: () => go("/cumulus"),
    },
    {
      id: "cmd-vapor-spec",
      label: "vapor-spec (/vapor-spec)",
      description: "Trace a requirement to its test and check a citation with Cumulus.",
      group: "Pages",
      keywords: ["requirements traceability", "vapor-spec", "specification", "coverage", "citation"],
      onSelect: () => go("/vapor-spec"),
    },
    {
      id: "cmd-vlint",
      label: "vlint (/vlint)",
      description: "Find clipped text and covered controls. Try the sample receipt at two widths.",
      group: "Pages",
      keywords: ["ra", "visual linting", "visual testing", "CSS", "overflow", "receipt"],
      onSelect: () => go("/vlint"),
    },
    {
      id: "cmd-vocab",
      label: "UI design glossary (/vocab)",
      description: "Find a control, compare two patterns, or diagnose a layout defect",
      group: "Pages",
      keywords: ["vocab", "vocabulary", "glossary", "components", "design", "ui", "vlint", "prompts"],
      onSelect: () => go("/vocab"),
    },
    ...BLOG_NAV_ITEMS.filter((post) => post.indexable).map((post) => ({
      id: `cmd-blog-${post.slug}`,
      label: post.title,
      description: `${post.category} · /blog/${post.slug}`,
      group: "Engineering blog",
      keywords: [post.slug, post.category, post.dek],
      searchOnly: true,
      onSelect: () => go(`/blog/${post.slug}`),
    })),
    {
      id: "cmd-pricing",
      label: "Pricing (/pricing)",
      description: "Free on one machine; Vapor Pro for several",
      group: "Pages",
      keywords: ["pricing", "subscription", "pro"],
      onSelect: () => go("/pricing"),
    },
    {
      id: "cmd-account",
      label: "Account (/account)",
      description: "Manage billing and connected devices",
      group: "Pages",
      keywords: ["account", "billing", "pair", "device"],
      onSelect: () => go("/account"),
    },
    {
      id: "cmd-download",
      label: "Download (/download)",
      description: "Install the Mac app, the CLI, or Vapor Browser",
      group: "Pages",
      shortcut: "g i",
      keywords: ["download", "install", "dmg", "cargo"],
      onSelect: () => go("/download"),
    },
    ...DOC_NAV_ITEMS.map((doc) => ({
      id: `cmd-doc-${doc.slug}`,
      label: doc.title,
      description: `${doc.group} · ${doc.path}`,
      group: "Documentation",
      keywords: [doc.slug, doc.navLabel, doc.group, doc.description, ...(doc.slug === "getting-started" ? ["products", "suite"] : [])],
      searchOnly: doc.group !== "Overview",
      onSelect: () => go(doc.path),
    })),
  ];
  const workflows = WORKFLOWS.map(item => ({
    id: "cmd-workflow-" + item.slug,
    label: item.title,
    description: item.summary,
    group: "Workflows",
    searchOnly: true,
    keywords: ["workflow", item.purpose, item.mode, item.host],
    onSelect: () => go(workflowPath(item)),
  }));
  return <CommandMenu {...props} renderText={text => <GuideText text={text} />} items={[...pages, ...items, ...workflows]} />;
}
