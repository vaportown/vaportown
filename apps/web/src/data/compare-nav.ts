export interface CompareNavItem {
  readonly slug: string;
  readonly path: string;
  readonly mdPath: string;
  readonly navLabel: string;
  readonly category: string;
  readonly title: string;
  readonly description: string;
}

function compareItem(
  slug: string,
  navLabel: string,
  category: string,
  title: string,
  description: string,
): CompareNavItem {
  return {
    slug,
    path: `/compare/${slug}`,
    mdPath: `/compare/${slug}.md`,
    navLabel,
    category,
    title,
    description,
  };
}

export const COMPARE_NAV_ITEMS: readonly CompareNavItem[] = [
  compareItem(
    "codex-vs-claude-code",
    "Codex CLI vs. Claude Code",
    "Coding harnesses",
    "Codex CLI vs. Claude Code for terminal engineering",
    "Compare OpenAI Codex CLI and Claude Code across sandboxing, cache-tier token costs, $200 subscription limits, and live multi-account pooling.",
  ),
  compareItem(
    "claude-code-vs-cursor",
    "Claude Code vs. Cursor",
    "IDE vs. terminal",
    "Claude Code vs. Cursor for multi-repo agent workflows",
    "Compare Claude Code in a GPU terminal with Cursor Composer across multi-worktree execution, prompt cache quotas, and inline diff review.",
  ),
  compareItem(
    "antigravity-vs-claude-code",
    "Antigravity vs. Claude Code",
    "Coding harnesses",
    "Google Antigravity vs. Claude Code and Cursor",
    "Compare Google Antigravity, Claude Code, and Cursor across subagent artifacts, CLI sandboxes, AI Ultra 20x ceilings, and pooled sessions.",
  ),
  compareItem(
    "opencode-vs-claude-code",
    "OpenCode vs. Claude Code",
    "Open-source harnesses",
    "OpenCode vs. Claude Code and subscription pools",
    "Compare OpenCode's open-source multi-provider TUI and API routing against Claude Code's subsidized Max plans and pooled terminal rotation.",
  ),
  compareItem(
    "vapor-browser-vs-playwright-mcp",
    "Vapor Browser vs. Playwright MCP",
    "Agent browsers",
    "Vapor Browser vs. Playwright MCP and agent-browser",
    "Compare Vapor Browser's shared macOS WebKit profiles and 2FA handoff against Playwright MCP, Chrome DevTools MCP, and Vercel agent-browser.",
  ),
  compareItem(
    "terminals-for-coding-agents",
    "Terminals for coding agents",
    "Terminals & multiplexers",
    "Ghostty, WezTerm, tmux, Zellij, cmux, and Rex compared",
    "Compare Ghostty, WezTerm, Kitty, tmux, Zellij, cmux, and Superlogical Rex across DEC 2026 rendering, SSH persistence, and agent pane handoff.",
  ),
];

export function compareLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = ["## Technical Comparisons", ""];
  for (const item of COMPARE_NAV_ITEMS) {
    lines.push(`- [${item.title}](${base}${item.mdPath}): ${item.description}`);
  }
  return `${lines.join("\n")}\n`;
}

export function compareSitemapPaths(): readonly string[] {
  const paths: string[] = [];
  for (const item of COMPARE_NAV_ITEMS) {
    paths.push(item.path, item.mdPath);
  }
  return paths;
}
