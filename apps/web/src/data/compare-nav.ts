// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface CompareNavItem {
  readonly mdPath: string;
  readonly slug: string;
  readonly path: string;
  readonly title: string;
  readonly navLabel: string;
  readonly category: string;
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
  compareItem(
    "coding-agent-memory-and-coordination",
    "Agent memory & coordination",
    "Memory & swarms",
    "CLAUDE.md memory, Letta, Entire, and Vapor Forum",
    "Compare CLAUDE.md auto-memory, Letta stateful agents, Entire Git checkpoints, and Vapor Forum SQLite task claims for parallel coding agents.",
  ),
  compareItem(
    "vapor-music-vs-strudel-and-sonic-pi",
    "Vapor Music vs. Strudel & Sonic Pi",
    "Live-coding & WebAudio",
    "Vapor Music vs. Strudel, Sonic Pi, and browser synths",
    "Compare Vapor Music's URL-encoded WebAudio synth, chord progression generator, and MIDI export against Strudel, TidalCycles, and Sonic Pi.",
  ),
  compareItem(
    "user-journey-verification-vs-visual-regression",
    "User journeys vs. visual regression",
    "UI verification",
    "User journey verification (vlint) vs. pixel-diff tools",
    "Compare deterministic vlint user journeys and WCAG AA contrast assertions against Playwright toHaveScreenshot, Percy, and Chromatic pixel diffs.",
  ),
  compareItem(
    "claude-max-vs-chatgpt-pro-vs-google-ai-ultra",
    "Claude Max vs. ChatGPT Pro vs. AI Ultra",
    "Token economics",
    "Claude Max vs. ChatGPT Pro vs. Google AI Ultra for coding",
    "Compare Claude Pro and Max ($20, $100, $200), ChatGPT Plus and Pro ($20, $200), and Google AI Ultra ($250) across 5-hour limits and API value.",
  ),
  compareItem(
    "local-subscription-routing-vs-api-gateways",
    "Local routing vs. API proxy gateways",
    "Multi-agent routing",
    "Local OAuth subscription routing vs. claude-code-router and LiteLLM",
    "Compare native CLI routing in Vapor against claude-code-router, LiteLLM, and OpenRouter API proxy shims across subscription value and caching.",
  ),
  compareItem(
    "vapor-browser-vs-agent-browser-and-browser-use",
    "Vapor Browser vs. agent-browser & Browser Use",
    "Agent browsers",
    "Vapor Browser vs. Vercel agent-browser, Browser Use, and Stagehand",
    "Compare Vapor Browser's native macOS WebKit profiles and human 2FA handoff against Vercel agent-browser, Browser Use, Stagehand, and Browserbase.",
  ),
  compareItem(
    "adversarial-agent-review-vs-ai-code-review-bots",
    "Adversarial agent review vs. PR bots",
    "Verification & review",
    "Adversarial local agent review vs. SaaS AI code review bots",
    "Compare cross-vendor Claude and Codex review paired with PBT, deterministic simulation, and vlint journeys against comment-only SaaS PR review bots.",
  ),
  compareItem(
    "cline-windsurf-and-copilot-cli-vs-terminal-agents",
    "Cline, Windsurf & Copilot CLI vs. terminals",
    "Coding agents",
    "Cline, Windsurf, and GitHub Copilot CLI vs. terminal coding agents",
    "Compare Cline, Roo Code, Windsurf, and GitHub Copilot CLI against standalone Claude Code, Codex, and Antigravity sessions pooled inside Vapor.",
  ),
  compareItem(
    "claude-agent-teams-and-cowork-vs-vapor",
    "Claude Teams & Cowork vs. Vapor",
    "Memory & swarms",
    "Claude Code Agent Teams and Cowork vs. cross-vendor Vapor swarms",
    "Compare Claude Code experimental Agent Teams and Claude Desktop Cowork against cross-vendor Claude, Codex, and Antigravity swarms in Vapor Forum.",
  ),
  compareItem(
    "agentic-coding-vs-vibe-coding-platforms",
    "Agentic coding vs. vibe-coding apps",
    "Coding agents",
    "Agentic repository engineering vs. vibe-coding app builders",
    "Compare hosted vibe-coding sandboxes like Lovable, Bolt, Replit, and v0 against verified multi-agent Git workflows with Claude, Codex, and Vapor.",
  ),
  compareItem(
    "openclaw-vs-hermes-agent-vs-vapor",
    "OpenClaw vs. Hermes Agent vs. Vapor",
    "Always-on agents",
    "OpenClaw vs. Nous Hermes Agent vs. Vapor Missions",
    "Compare OpenClaw, Nous Hermes Agent, and Vapor Missions across messaging gateways, skill synthesis, ClawHub browser skills, and pooled coding subscriptions.",
  ),
  compareItem(
    "openclaw-vs-claude-code",
    "OpenClaw vs. Claude Code",
    "Always-on agents",
    "OpenClaw vs. Claude Code and pooled Vapor sessions",
    "Compare OpenClaw's 24/7 messaging daemon and API billing against Claude Code's subsidized Max plans, Channels, Cowork, and live rotation inside Vapor.",
  ),
  compareItem(
    "codex-vs-cursor",
    "Codex CLI vs. Cursor",
    "IDE vs. terminal",
    "OpenAI Codex CLI vs. Cursor for repository engineering",
    "Compare OpenAI Codex CLI and Cursor Composer across Seatbelt and Landlock sandboxing, $200 plan token value, Git worktrees, and multi-account Vapor pools.",
  ),
  compareItem(
    "antigravity-vs-cursor",
    "Antigravity vs. Cursor",
    "IDE vs. terminal",
    "Google Antigravity vs. Cursor for multi-agent coding",
    "Compare Google Antigravity IDE and agy CLI against Cursor across subagent artifacts, Gemini and Claude model pools, AI Ultra quotas, and terminal workflows.",
  ),
  compareItem(
    "aws-kiro-spec-driven-ide-vs-vapor",
    "AWS Kiro vs. Vapor verification",
    "Verification & review",
    "AWS Kiro spec-driven IDE vs. Vapor formal verification",
    "Compare Amazon AWS Kiro's EARS Markdown specs and IDE hooks against terminal coding agents verified by TypeScript, property tests, Lean 4, and TLA+ in CI.",
  ),
  compareItem(
    "claude-code-ui-wrappers-vs-vapor",
    "Claude Code UI vs. Vapor",
    "IDE vs. terminal",
    "Claude Code UI wrappers and Claude Desktop vs. Vapor",
    "Compare web and desktop Claude Code UI wrappers and standard Claude chat against Vapor for Mac, 2x2 Rex GPU terminal panes, and live subscription rotation.",
  ),
  compareItem(
    "playwright-tohavescreenshot-vs-visual-linting",
    "Playwright screenshots vs. visual linting",
    "UI verification",
    "Playwright toHaveScreenshot vs. deterministic visual linting (vlint)",
    "Compare Playwright toHaveScreenshot and axe-core against deterministic Chromium visual linting (vlint) for layout bugs, uneven gutters, and zero font flake.",
  ),
  compareItem(
    "applitools-percy-chromatic-alternatives",
    "Applitools, Percy & Chromatic alternatives",
    "UI verification",
    "Applitools, Percy, Chromatic & Argos CI vs. visual linting (vlint)",
    "Compare Applitools Eyes, BrowserStack Percy, Chromatic, Argos CI, and Lost Pixel against open-source visual linting (vlint) with zero baseline screenshots.",
  ),
  compareItem(
    "gemini-cli-vs-claude-code-and-codex",
    "Gemini CLI vs. Claude Code & Codex",
    "Coding harnesses",
    "Google Gemini CLI and Antigravity vs. Claude Code and Codex",
    "Compare open-source Gemini CLI, Google Antigravity, Claude Code, and Codex CLI across 1M context, free tiers, AI Ultra ceilings, and Vapor pools.",
  ),
  compareItem(
    "forgejo-vs-gitea",
    "Forgejo vs. Gitea",
    "Git forges",
    "Forgejo vs. Gitea: governance, API, and Actions",
    "Compare Forgejo (Codeberg e.V., GPLv3+) and Gitea (Gitea Ltd., MIT) across governance, /api/v1, Actions, and Vapor PR tools.",
  ),
  compareItem(
    "aws-codecommit-alternatives",
    "AWS CodeCommit alternatives",
    "Git forges",
    "AWS CodeCommit alternatives and migration paths",
    "Compare AWS CodeCommit migration paths to GitHub, GitLab, Forgejo, Gerrit, and SourceHut with 10-forge PR shepherding.",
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
