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
    "Project instructions",
    "A minimal AGENTS.md and an optional CLAUDE.md import",
    "Give coding agents the test command and review boundary in one file. Check whether Claude Code needs an import before editing its project rules.",
  ),
  templateItem(
    "best-claude-code-skills-and-mcp-servers",
    "Claude Code skills & MCP setup",
    "Skills & MCP",
    "A SKILL.md template for checking pull requests with the CLI",
    "Use the GitHub CLI to find a pull request’s head and checks. Package the sequence as a skill, and decide when an MCP server would help.",
  ),
  templateItem(
    "claude-code-hooks-and-guardrails",
    "Claude Code hooks & guardrails",
    "Lifecycle hooks",
    "A Claude Code PreToolUse hook you can test locally",
    "Send a sample tool event to a Claude Code hook, confirm how exit status 2 blocks a call, and distinguish a project reminder from a sandbox.",
  ),
  templateItem(
    "typescript-nextjs-and-react",
    "TypeScript, React & Next.js",
    "Stack templates",
    "TypeScript, React, and Next.js AGENTS.md and SKILL.md template",
    "Give a TypeScript agent a fast local check and a separate browser test for a React or Next.js change, including a failed request and a retry.",
  ),
  templateItem(
    "rust-cargo-and-workspace",
    "Rust & Cargo workspaces",
    "Stack templates",
    "AGENTS.md for a Rust workspace with Cargo and Clippy",
    "Specify a focused cargo test, workspace checks, and the regression case a reviewer needs. Use separate target directories for simultaneous builds.",
  ),
  templateItem(
    "swift-macos-and-appkit",
    "Swift & native macOS apps",
    "Stack templates",
    "AGENTS.md for a Swift and AppKit project",
    "Separate a Swift package test from a window interaction that needs macOS. Document the scheme, fixture, and keyboard path an agent should check.",
  ),
  templateItem(
    "python-uv-and-fastapi",
    "Python, uv & FastAPI",
    "Stack templates",
    "AGENTS.md and a test skill for Python, uv, and FastAPI",
    "Run tests in a locked uv project, substitute a test dependency in FastAPI, and check that the next request cannot inherit an earlier test’s state.",
  ),
  templateItem(
    "cloudflare-workers-d1-and-r2",
    "Cloudflare Workers, D1 & R2",
    "Stack templates",
    "AGENTS.md for Cloudflare Workers, D1, and R2",
    "Test a Worker that writes an object to R2 and a row to D1. Exercise retries and missing objects with local bindings before considering a deployment.",
  ),
  templateItem(
    "playwright-and-vapor-browser-testing",
    "Vapor Browser & UI journeys",
    "Verification",
    "A browser verification skill for Playwright and Vapor Browser",
    "Test the same page as a member and a visitor. Recheck the account after sign-in and record enough detail to repeat the failure without sharing credentials.",
  ),
  templateItem(
    "monorepo-git-worktrees-and-swarms",
    "Monorepo Git worktrees",
    "Multi-agent",
    "Parallel Git worktrees and a monorepo AGENTS.md",
    "Assign separate branches to a parser change and its documentation. Keep shared migrations, generated files, test databases, and ports under control.",
  ),
];

export function templatesLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = [
    "## AGENTS.md, CLAUDE.md, and SKILL.md templates",
    "",
    `- [Template directory](${base}/templates.md): Adapt a project instruction file, skill, or hook. Check the commands against a project you know.`,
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
