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
    "Price fresh input, cache reads, cache writes, and output for Claude Code, Codex, or Antigravity. Compare the estimate with your subscription fee.",
  ),
  toolItem(
    "mcp-vs-cli-token-estimator",
    "MCP vs. CLI token estimator",
    "Context engineering",
    "MCP server vs. CLI skill token cost calculator",
    "Compare input tokens for an MCP server and a CLI skill. Adjust how many definitions the client sends and how often it calls a tool.",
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
    "Test a sample subscription against your busiest five hours of coding. Adjust the number of panes, hours, and turns in each session.",
  ),
  toolItem(
    "agent-sandbox-policy-builder",
    "Sandbox & permission builder",
    "Security & sandboxing",
    "Claude Code and Codex sandbox and permission policy builder",
    "Draft Claude Code rules for common commands. Compare Codex sandbox and approval flags, then check which settings apply to your checkout.",
  ),
  toolItem(
    "routing-toml-simulator",
    "Multi-agent routing.toml builder",
    "Multi-agent routing",
    "Multi-agent task router and routing.toml generator",
    "Test which Rex window and coding client a tagged prompt selects. Generate routing.toml rules for Claude Code, Codex, and Antigravity.",
  ),
  toolItem(
    "coding-agent-workstation-bootstrap",
    "Agent install & account bootstrapper",
    "Setup & operations",
    "Claude Code, Codex, and Antigravity install and account bootstrapper",
    "Plan a fresh macOS or Linux setup for Claude Code, Codex, Antigravity, and Vapor. See the sign-in and update commands for each client.",
  ),
  toolItem(
    "context-window-and-compaction-simulator",
    "Context cliff & compaction simulator",
    "Context engineering",
    "Context window cliff, extended thinking, and compaction simulator",
    "See how a coding session grows over 30 turns. Compare summaries and separate searches, and see when the model’s input rate changes.",
  ),
  toolItem(
    "agent-transcript-markdown-scrubber",
    "JSONL transcript scrubber & exporter",
    "Transcripts & privacy",
    "Coding agent JSONL transcript scrubber and Markdown exporter",
    "Convert a JSONL excerpt to Markdown in your browser. Mask common credential and home path patterns, then check what remains before sharing.",
  ),
  toolItem(
    "llms-txt-and-ai-crawler-validator",
    "llms.txt & AI crawler builder",
    "GEO & AI discovery",
    "llms.txt, ClaudeBot, and AI crawler robots.txt builder",
    "Write robots.txt rules for ClaudeBot, GPTBot, and search crawlers. Check which rules cover your homepage and draft an llms.txt index for public guides.",
  ),
  toolItem(
    "post-quantum-readiness-calculator",
    "Post-quantum message sizes",
    "Security & sandboxing",
    "Post-quantum key and signature size calculator",
    "Compare TLS key shares, X-Wing device boxes, and Ed25519 and ML-DSA-65 signatures. Calculate binary, Base64, and hex sizes.",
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
