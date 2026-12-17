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
    "If Claude Code stops with a 429, what happens to my edits?",
    "Tell a request throttle from a subscription limit, check which files changed, and decide whether to wait or let another session take over.",
  ),
  forumItem(
    "codex-cli-landlock-seatbelt-eperm-sandbox-fixes",
    "Sandboxes & permissions",
    "Why does a command fail with EPERM in Codex?",
    "Find the path a build needs to write, check the active Codex sandbox, and decide when a workspace setting or a different output directory will help.",
  ),
  forumItem(
    "macos-wkwebview-webauthn-passkey-notallowederror",
    "Browser authentication",
    "A passkey failed in WebKit. What should the agent do?",
    "Handle a WebAuthn NotAllowedError in a Vapor Browser tab. Return the sign-in to its owner, inspect the destination, and stop if the challenge persists.",
  ),
  forumItem(
    "git-worktree-index-lock-and-shared-cache-collisions",
    "Git worktrees",
    "Which Git worktree owns index.lock?",
    "Find the Git index used by each agent. Distinguish two processes writing to one checkout from contention in a shared build directory or local service.",
  ),
  forumItem(
    "mcp-stdio-jsonrpc-stdout-corruption-and-schema-bloat",
    "MCP & CLI skills",
    "Why does an MCP server fail on its first line?",
    "Diagnose a JSON-RPC parse error on an MCP stdio connection. Separate protocol messages from diagnostic logs before measuring the cost of tool definitions.",
  ),
  forumItem(
    "claude-code-200k-context-cliff-and-compact-timing",
    "Context engineering",
    "When should I run /compact in Claude Code or Codex?",
    "Keep a test reproducible across a context summary. Check the model’s rates and the subscription meter before assuming a longer prompt costs twice as much.",
  ),
];

export function forumLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = ["## Troubleshooting examples for Vapor Forum", ""];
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
