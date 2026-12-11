// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { ComponentProps } from "react";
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
      description: "Pool AI subscriptions, rotate stalled agents in place, and share web sign-ins",
      group: "Pages",
      shortcut: "g h",
      keywords: ["home", "landing", "vapor"],
      onSelect: () => go("/"),
    },
    {
      id: "cmd-harness",
      label: "Vapor CLI (/harness)",
      description: "Rotate rate-limited agents live in the same terminal pane on Mac and Linux",
      group: "Pages",
      shortcut: "g r",
      keywords: ["cli", "harness", "router", "subscriptions", "accounts", "limit", "terminal", "linux", "vapord"],
      onSelect: () => go("/harness"),
    },
    {
      id: "cmd-app",
      label: "Vapor App (/app)",
      description: "Dispatch and unblock coding agents from the Mac menu bar, ⌘O window, and iPhone",
      group: "Pages",
      shortcut: "g a",
      keywords: ["mac", "ios", "iphone", "menu bar", "app", "dispatch", "rex", "routing.toml", "vapor.app"],
      onSelect: () => go("/app"),
    },
    {
      id: "cmd-studio",
      label: "Vapor Studio (/studio)",
      description: "Every app, CLI, browser, usage ledger, music desk, and icon study in Vapor",
      group: "Pages",
      shortcut: "g s",
      keywords: ["studio", "suite", "products", "music", "forum", "browser", "trail"],
      onSelect: () => go("/studio"),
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
      description: "Share one web sign-in across every coding agent outside personal Chrome",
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
      description: "Calculators for coding agent token costs, $200 plan ceilings, and MCP schema overhead",
      group: "Pages",
      keywords: ["tools", "calculator", "pricing", "claude code pricing", "cost", "mcp", "tokens", "fuel"],
      onSelect: () => go("/tools"),
    },
    {
      id: "cmd-models",
      label: "Model Token Pricing (/models)",
      description: "Four-bucket prompt-cache rates, 200K context cliffs, and subscription break-even tables",
      group: "Pages",
      keywords: ["models", "token pricing", "opus", "sonnet", "codex", "gemini", "cache"],
      onSelect: () => go("/models"),
    },
    {
      id: "cmd-templates",
      label: "AGENTS.md & SKILL.md Blueprints (/templates)",
      description: "Copy-pasteable repository instructions under 800 tokens and hook recipes",
      group: "Pages",
      keywords: ["templates", "agents.md", "claude.md", "skill.md", "hooks", "blueprints"],
      onSelect: () => go("/templates"),
    },
    {
      id: "cmd-directory",
      label: "Site Directory (/directory)",
      description: "Complete flat HTML and Markdown index of every Vapor resource",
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
      id: "cmd-buildlog",
      label: "Buildlog (/buildlog)",
      description: "Chronological multi-repo build chronicle and swimlane",
      group: "Pages",
      shortcut: "g b",
      keywords: ["buildlog", "timeline", "commits", "waves", "history", "repos"],
      onSelect: () => go("/buildlog"),
    },
    {
      id: "cmd-vision",
      label: "Vision & Manifesto (/vision)",
      description: "Licklider symbiosis, Homebrew sovereignty, malleable UI, and agent cities",
      group: "Pages",
      shortcut: "g v",
      keywords: ["vision", "manifesto", "licklider", "homebrew", "malleable", "field", "cities", "symbiosis", "hypercard"],
      onSelect: () => go("/vision"),
    },
    {
      id: "cmd-blog",
      label: "Engineering blog (/blog)",
      description: "Deep dives on verification, live terminal handoffs, agent browsers, and token economics",
      group: "Pages",
      shortcut: "g e",
      keywords: ["blog", "essays", "engineering", "writing", "tla", "rex", "browser", "trail"],
      onSelect: () => go("/blog"),
    },
    {
      id: "cmd-vocab",
      label: "Design engineering vocabulary (/vocab)",
      description: "120 UI and layout terms, 22 X vs. Y disambiguations, live @vaportown/ui specimens, and ra lint rules",
      group: "Pages",
      keywords: ["vocab", "vocabulary", "glossary", "components", "design", "ui", "ra", "prompts"],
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
      keywords: [doc.slug, doc.navLabel, doc.group, doc.description],
      searchOnly: doc.group !== "Overview",
      onSelect: () => go(doc.path),
    })),
  ];
  const workflows = WORKFLOWS.map(item => ({
    id: "cmd-workflow-" + item.slug,
    label: item.title,
    description: item.summary,
    group: "Workflows",
    keywords: ["workflow", item.purpose, item.mode, item.host],
    onSelect: () => go(workflowPath(item)),
  }));
  return <CommandMenu {...props} items={[...pages, ...items, ...workflows]} />;
}
