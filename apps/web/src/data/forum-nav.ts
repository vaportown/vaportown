// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface ForumNavItem {
  readonly description: string;
  readonly title: string;
  readonly path: string;
  readonly category: string;
  readonly slug: string;
  readonly publishedAt: string;
  readonly mdPath: string;
}

function forumItem(
  slug: string,
  category: string,
  title: string,
  description: string,
  publishedAt = "2026-12-07",
): ForumNavItem {
  return {
    slug,
    path: `/forum/${slug}`,
    mdPath: `/forum/${slug}.md`,
    category,
    title,
    description,
    publishedAt,
  };
}

export const FORUM_NAV_ITEMS: readonly ForumNavItem[] = [
  forumItem(
    "claude-code-429-rate-limit-and-5-hour-window-recovery",
    "Quota & rate limits",
    "Recovering active diffs after Claude Code 429 or 5-hour limits",
    "Diagnose Claude Code HTTP 429, 5-hour session stops, and weekly Sonnet sub-caps, and resume your active Git worktree in place on a backup login in Vapor.",
  ),
  forumItem(
    "codex-cli-landlock-seatbelt-eperm-sandbox-fixes",
    "Sandboxes & permissions",
    "Fixing Codex CLI Landlock and macOS Seatbelt EPERM denials",
    "Resolve OpenAI Codex CLI EPERM and Operation not permitted errors in Cargo, npm, and Git worktrees without passing dangerous sandbox-bypass flags.",
  ),
  forumItem(
    "macos-wkwebview-webauthn-passkey-notallowederror",
    "Browser authentication",
    "Handling WKWebView WebAuthn NotAllowedError in agent browsers",
    "Understand why macOS WKWebView rejects navigator.credentials.get hardware passkeys with NotAllowedError and how to hand off OTP or SSO in Vapor Browser.",
  ),
  forumItem(
    "git-worktree-index-lock-and-shared-cache-collisions",
    "Git worktrees",
    "Preventing Git worktree index.lock and build cache collisions",
    "Fix fatal Unable to create index.lock errors, Cargo target contention, and port collisions when running parallel coding agents across Git worktrees.",
  ),
  forumItem(
    "mcp-stdio-jsonrpc-stdout-corruption-and-schema-bloat",
    "MCP & CLI skills",
    "Debugging MCP stdio JSON-RPC stdout crashes and schema bloat",
    "Fix MCP server unexpected non-whitespace character JSON-RPC crashes caused by stdout logging and cut 40K-token turn-1 tool schemas with SKILL.md CLIs.",
  ),
  forumItem(
    "claude-code-200k-context-cliff-and-compact-timing",
    "Context engineering",
    "Avoiding 200K and 272K context pricing cliffs with /compact",
    "Keep Claude Code and Codex CLI sessions below the 200K and 272K 2x token pricing cliffs by timing /compact checkpoints and delegating search subagents.",
  ),
];

export function forumLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = ["## Forum Troubleshooting & Architecture Q&A", ""];
  for (const item of FORUM_NAV_ITEMS) {
    lines.push(`- [${item.title}](${base}${item.mdPath}): ${item.description}`);
  }
  return `${lines.join("\n")}\n`;
}

export function forumSitemapPaths(): readonly string[] {
  const paths: string[] = [];
  for (const item of FORUM_NAV_ITEMS) {
    paths.push(item.path, item.mdPath);
  }
  return paths;
}
