// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface ToolNavItem {
  readonly mdPath: string;
  readonly slug: string;
  readonly path: string;
  readonly title: string;
  readonly navLabel: string;
  readonly category: string;
  readonly description: string;
}

function toolItem(
  slug: string,
  navLabel: string,
  category: string,
  title: string,
  description: string,
): ToolNavItem {
  return {
    slug,
    path: `/tools/${slug}`,
    mdPath: `/tools/${slug}.md`,
    navLabel,
    category,
    title,
    description,
  };
}

export const TOOL_NAV_ITEMS: readonly ToolNavItem[] = [
  toolItem(
    "agent-cost-calculator",
    "Agent cost & quota calculator",
    "Token economics",
    "Coding agent pricing and subscription cost calculator",
    "Calculate Claude Code, Codex CLI, and Antigravity API token costs across prompt cache tiers and compare $20, $100, and $200 subscriptions.",
  ),
  toolItem(
    "mcp-vs-cli-token-estimator",
    "MCP vs. CLI token estimator",
    "Context engineering",
    "MCP server schema tax vs. CLI skill token estimator",
    "Estimate per-turn context overhead and monthly token spend across MCP tool schemas versus progressive-disclosure SKILL.md CLI skills.",
  ),
  toolItem(
    "agents-md-token-auditor",
    "CLAUDE.md & AGENTS.md auditor",
    "Context engineering",
    "CLAUDE.md and AGENTS.md token and portability auditor",
    "Audit CLAUDE.md and AGENTS.md instruction files locally for per-turn token cost, cross-harness drift, and progressive SKILL.md extraction.",
  ),
  toolItem(
    "subscription-pool-planner",
    "Subscription pool & tier planner",
    "Token economics",
    "Claude Max, ChatGPT Pro, and AI Ultra subscription pool planner",
    "Compare $20, $100, $200, and $250 coding plans against multi-seat and cross-vendor Vapor pools across 5-hour limits, weekly caps, and API value.",
  ),
  toolItem(
    "agent-sandbox-policy-builder",
    "Sandbox & permission builder",
    "Security & sandboxing",
    "Claude Code and Codex sandbox and permission policy builder",
    "Replace bare dangerously-skip-permissions flags with scoped Claude settings.json rules, Codex Seatbelt or Landlock flags, and isolated Git worktrees.",
  ),
  toolItem(
    "routing-toml-simulator",
    "Multi-agent routing.toml builder",
    "Multi-agent routing",
    "Multi-agent task router and routing.toml generator",
    "Route planning, implementation, adversarial diff review, and browser tasks across Claude Code, Codex CLI, and Antigravity without API proxy shims.",
  ),
  toolItem(
    "coding-agent-workstation-bootstrap",
    "Agent install & account bootstrapper",
    "Setup & operations",
    "Claude Code, Codex, and Antigravity install and account bootstrapper",
    "Generate a non-root macOS or Linux setup script for Claude Code, Codex CLI, Antigravity, and Vapor with isolated multi-account directories.",
  ),
  toolItem(
    "context-window-and-compaction-simulator",
    "Context cliff & compaction simulator",
    "Context engineering",
    "Context window cliff, extended thinking, and compaction simulator",
    "Simulate 30-turn coding sessions across 200K, 272K, and 1M context windows, extended thinking levels, /compact checkpoints, and subagent forks.",
  ),
  toolItem(
    "agent-transcript-markdown-scrubber",
    "JSONL transcript scrubber & exporter",
    "Transcripts & privacy",
    "Coding agent JSONL transcript scrubber and Markdown exporter",
    "Convert local Claude Code, Codex, and Antigravity JSONL session logs into clean Markdown in your browser with secrets and home paths redacted.",
  ),
  toolItem(
    "llms-txt-and-ai-crawler-validator",
    "llms.txt & AI crawler builder",
    "GEO & AI discovery",
    "llms.txt, ClaudeBot, and AI crawler robots.txt builder",
    "Generate and audit robots.txt rules for ClaudeBot, GPTBot, OAI-SearchBot, and PerplexityBot alongside llms.txt and HTTP Content-Signal headers.",
  ),
  toolItem(
    "post-quantum-readiness-calculator",
    "PQC wire-budget & readiness",
    "Security & sandboxing",
    "Post-quantum cryptography wire-budget and migration calculator",
    "Compare NIST FIPS 203 (ML-KEM-768, X25519MLKEM768, X-Wing) and FIPS 204 (ML-DSA-65) wire budgets and build a post-quantum migration plan.",
  ),
  toolItem(
    "theme-contrast-checker",
    "Dark mode palette & APCA checker",
    "Visual linting",
    "Dark mode color palette, WCAG 2.2, and APCA contrast checker",
    "Color palette contrast checker for CSS light-dark() and color-mix(). Test WCAG 2.1 and 2.2 (4.5:1) and APCA contrast in dark mode and export a Node CI gate.",
  ),
];

export function toolsLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = [
    "## Interactive Engineering Tools",
    "",
    `- [Interactive Tools Index](${base}/tools.md): Free calculators for coding-agent cache-tier token costs, $200 subscription multiples, and MCP context overhead.`,
  ];
  for (const item of TOOL_NAV_ITEMS) {
    lines.push(`- [${item.title}](${base}${item.mdPath}): ${item.description}`);
  }
  return `${lines.join("\n")}\n`;
}

export function toolsSitemapPaths(): readonly string[] {
  const paths: string[] = ["/tools", "/tools.md"];
  for (const item of TOOL_NAV_ITEMS) {
    paths.push(item.path, item.mdPath);
  }
  return paths;
}
