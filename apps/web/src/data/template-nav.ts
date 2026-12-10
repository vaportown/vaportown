// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface TemplateNavItem {
  readonly mdPath: string;
  readonly slug: string;
  readonly path: string;
  readonly title: string;
  readonly navLabel: string;
  readonly category: string;
  readonly description: string;
}

function templateItem(
  slug: string,
  navLabel: string,
  category: string,
  title: string,
  description: string,
): TemplateNavItem {
  return {
    slug,
    path: `/templates/${slug}`,
    mdPath: `/templates/${slug}.md`,
    navLabel,
    category,
    title,
    description,
  };
}

export const TEMPLATE_NAV_ITEMS: readonly TemplateNavItem[] = [
  templateItem(
    "karpathy-minimal-claude-md-and-agents-md",
    "Minimal AGENTS.md & CLAUDE.md",
    "Core blueprints",
    "Minimal AGENTS.md and Karpathy-style CLAUDE.md template",
    "Keep one <500-token portable AGENTS.md with an @AGENTS.md CLAUDE.md bridge across Claude Code, Codex CLI, Antigravity, and Cursor.",
  ),
  templateItem(
    "best-claude-code-skills-and-mcp-servers",
    "Claude Code skills & MCP setup",
    "Skills & MCP",
    "Best Claude Code SKILL.md skills vs. MCP servers blueprint",
    "Replace 25,000-token global MCP schemas with on-demand SKILL.md CLI playbooks for GitHub, browser sessions, and local SQLite telemetry.",
  ),
  templateItem(
    "claude-code-hooks-and-guardrails",
    "Claude Code hooks & guardrails",
    "Lifecycle hooks",
    "Claude Code settings.json hooks and permission guardrails",
    "Copy-paste PreToolUse, PostToolUse, and Stop hook recipes in .claude/settings.json paired with cross-provider Vapor lifecycle plugins.",
  ),
  templateItem(
    "typescript-nextjs-and-react",
    "TypeScript, React & Next.js",
    "Stack templates",
    "TypeScript, React, and Next.js AGENTS.md and SKILL.md template",
    "Portable <650-token AGENTS.md blueprint for strict TypeScript, React, Vite or Next.js, property-based fast-check tests, and WCAG checks.",
  ),
  templateItem(
    "rust-cargo-and-workspace",
    "Rust & Cargo workspaces",
    "Stack templates",
    "Rust and Cargo workspace AGENTS.md and clippy gate template",
    "Portable <600-token AGENTS.md blueprint for Rust workspaces enforcing cargo check, strict clippy lints, proptest invariants, and MSRV.",
  ),
  templateItem(
    "swift-macos-and-appkit",
    "Swift & native macOS apps",
    "Stack templates",
    "Swift 6 and native macOS AppKit AGENTS.md blueprint",
    "Portable AGENTS.md template for 120 Hz layer-backed macOS Swift and AppKit applications, XCTest suites, and Sparkle release verification.",
  ),
  templateItem(
    "python-uv-and-fastapi",
    "Python, uv & FastAPI",
    "Stack templates",
    "Python, uv, ruff, and FastAPI AGENTS.md and SKILL.md template",
    "Portable <600-token AGENTS.md blueprint for modern Python services using uv lockfiles, ruff, pyright or mypy, and Hypothesis property tests.",
  ),
  templateItem(
    "cloudflare-workers-d1-and-r2",
    "Cloudflare Workers, D1 & R2",
    "Stack templates",
    "Cloudflare Workers, D1, R2, and Durable Objects AGENTS.md",
    "Portable AGENTS.md template for Cloudflare Workers enforcing workerd integration tests, D1 100-parameter batch bounds, and bundle budgets.",
  ),
  templateItem(
    "playwright-and-vapor-browser-testing",
    "Vapor Browser & UI journeys",
    "Verification",
    "Vapor Browser and deterministic UI journey SKILL.md template",
    "Equip Claude Code, Codex CLI, OpenClaw, and Antigravity with isolated macOS WebKit profiles, 2FA handoffs, and user-journey verification.",
  ),
  templateItem(
    "monorepo-git-worktrees-and-swarms",
    "Monorepo Git worktrees",
    "Multi-agent",
    "Parallel Git worktrees and multi-agent AGENTS.md template",
    "Coordinate concurrent Claude Code, Codex CLI, and Antigravity branches across isolated Git worktrees without lockfile or port collisions.",
  ),
];

export function templatesLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = [
    "## Portable AGENTS.md, CLAUDE.md, & SKILL.md Stack Blueprints",
    "",
    `- [Stack Blueprints Directory](${base}/templates.md): Production-tested <800-token AGENTS.md, CLAUDE.md, SKILL.md, and hook templates across TypeScript, Rust, Swift, Python, and Cloudflare Workers.`,
  ];
  for (const item of TEMPLATE_NAV_ITEMS) {
    lines.push(`- [${item.title}](${base}${item.mdPath}): ${item.description}`);
  }
  return `${lines.join("\n")}\n`;
}

export function templatesSitemapPaths(): readonly string[] {
  const paths: string[] = ["/templates", "/templates.md"];
  for (const item of TEMPLATE_NAV_ITEMS) {
    paths.push(item.path, item.mdPath);
  }
  return paths;
}
