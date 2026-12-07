export interface ToolNavItem {
  readonly slug: string;
  readonly path: string;
  readonly mdPath: string;
  readonly navLabel: string;
  readonly category: string;
  readonly title: string;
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
