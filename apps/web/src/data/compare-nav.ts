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
    "Terminal agents",
    "Codex CLI vs. Claude Code on the same repository",
    "Give both terminal agents the same failing test. Compare how they read instructions, ask for access, and explain the change you have to review.",
  ),
  compareItem(
    "claude-code-vs-cursor",
    "Claude Code vs. Cursor",
    "IDE vs. terminal",
    "Claude Code vs. Cursor for editing a change across two repos",
    "Follow a changed API field from the editor to a second repository. Compare Claude Code with Cursor, which ships under the Grok Build name.",
  ),
  compareItem(
    "antigravity-vs-claude-code",
    "Antigravity, Claude Code, and Cursor",
    "Browser testing",
    "Google Antigravity vs. Claude Code and Cursor for UI fixes",
    "Reproduce a checkout bug at phone width. Compare Antigravity’s browser and artifacts with Claude Code, Playwright, and Cursor’s Grok Build agent.",
  ),
  compareItem(
    "opencode-vs-claude-code",
    "OpenCode vs. Claude Code",
    "Model selection",
    "OpenCode vs. Claude Code for models and subscriptions",
    "Trace one coding request from the client to the account that pays. Compare OpenCode providers, the Claude Agent integration, and Claude Code.",
  ),
  compareItem(
    "vapor-browser-vs-playwright-mcp",
    "Vapor Browser vs. Playwright MCP",
    "Agent browsers",
    "Vapor Browser vs. Playwright MCP and agent-browser",
    "Test a signed-in session and a new visitor in the same run. Compare WebKit profiles, Playwright MCP isolation, and browser snapshots on the CLI.",
  ),
  compareItem(
    "terminals-for-coding-agents",
    "Terminals for coding agents",
    "Terminal sessions",
    "Terminals for coding agents from Ghostty to tmux and Rex",
    "Choose a terminal, multiplexer, or remote shell for Claude Code and Codex. Check what survives a closed window, a network drop, or a host restart.",
  ),
  compareItem(
    "coding-agent-memory-and-coordination",
    "Agent memory and coordination",
    "Project history",
    "CLAUDE.md memory, Letta, Entire, and Vapor Forum",
    "A second agent must know why a migration changed and who owns it. Compare project instructions, agent memory, Git checkpoints, and task claims.",
  ),
  compareItem(
    "vapor-music-vs-strudel-and-sonic-pi",
    "Vapor Music, Strudel, and Sonic Pi",
    "Making music",
    "Vapor Music vs. Strudel, Sonic Pi, and browser synths",
    "Make the same four bars faster. Compare a live pattern, a loop in Sonic Pi, a BeepBox song, and an editable Vapor Music score you can share.",
  ),
  compareItem(
    "user-journey-verification-vs-visual-regression",
    "User journeys vs. visual regression",
    "UI verification",
    "User journey testing vs. visual regression testing",
    "Compare a browser journey, a screenshot diff, and visual linting on the same checkout. See which test catches a missing order or a covered button.",
  ),
  compareItem(
    "claude-max-vs-chatgpt-pro-vs-google-ai-ultra",
    "Claude Max, ChatGPT Pro, and Google AI Ultra",
    "Token economics",
    "Claude Max vs. ChatGPT Pro vs. Google AI Ultra for coding",
    "Compare individual coding plans using one week of work. Check which limit stopped you, whether the next plan changes it, and what its fee covers.",
  ),
  compareItem(
    "local-subscription-routing-vs-api-gateways",
    "Claude Code Router, LiteLLM, and Vapor",
    "Model selection",
    "Claude Code Router, LiteLLM, and Vapor subscription routing",
    "Trace a rate limit through a gateway and a terminal session. Compare Claude Code Router, CC Switch, LiteLLM, OpenRouter, OpenCode, and Vapor.",
  ),
  compareItem(
    "vapor-browser-vs-agent-browser-and-browser-use",
    "Vapor Browser, agent-browser, and Browser Use",
    "Agent browsers",
    "Vapor Browser vs. Vercel agent-browser, Browser Use, and Stagehand",
    "Compare ways to automate a report download when its menu changes. Choose between a browser CLI, a task agent, a script, and a hosted browser.",
  ),
  compareItem(
    "adversarial-agent-review-vs-ai-code-review-bots",
    "AI code review bots and local reviewers",
    "Code review",
    "AI code review bots vs. a second agent in your checkout",
    "Ask a second agent and a pull request bot to find the same regression. Compare the evidence you get, where to run tests, and who approves a fix.",
  ),
  compareItem(
    "cline-windsurf-and-copilot-cli-vs-terminal-agents",
    "Cline, Windsurf, and Copilot CLI",
    "Editors and terminals",
    "Cline, Windsurf, and GitHub Copilot CLI for repository work",
    "Compare Cline, Devin Desktop, and GitHub Copilot CLI on a failing build. See what happened to Windsurf’s Cascade and where to review commands.",
  ),
  compareItem(
    "claude-agent-teams-and-cowork-vs-vapor",
    "Claude Code teams, Cowork, and Vapor",
    "Project coordination",
    "Claude Code agent teams vs. Cowork and Vapor Missions",
    "Choose between Claude Code teammates, a Cowork task, and a Vapor Mission. Follow one release question from the first review to the owner’s answer.",
  ),
  compareItem(
    "agentic-coding-vs-vibe-coding-platforms",
    "App builders and coding agents",
    "Building an application",
    "Agentic coding vs. vibe coding in an app builder",
    "Build a small booking app, then change its data model. Compare Lovable, v0, Replit, a cloud coding agent, and a local CLI at the first rollback.",
  ),
  compareItem(
    "openclaw-vs-hermes-agent-vs-vapor",
    "OpenClaw vs. Hermes Agent vs. Vapor",
    "Always-on agents",
    "OpenClaw vs. Nous Hermes Agent vs. Vapor Missions",
    "Compare a scheduled job, a persistent goal, and a project that waits for a decision. See what keeps running, who receives the result, and where to stop.",
  ),
  compareItem(
    "openclaw-vs-claude-code",
    "OpenClaw vs. Claude Code",
    "Always-on agents",
    "OpenClaw vs. Claude Code for acting on a message",
    "Follow a failed build from chat to a running coding session. Compare OpenClaw, Claude Code Channels, cloud tasks, and a project record.",
  ),
  compareItem(
    "codex-vs-cursor",
    "Codex CLI vs. Cursor",
    "IDE vs. terminal",
    "Codex CLI vs. Cursor for delegating a repository change",
    "Send one change to a local or cloud agent. Compare Codex CLI, Codex Cloud, and Cursor’s Grok Build workspace when the task comes back.",
  ),
  compareItem(
    "antigravity-vs-cursor",
    "Antigravity vs. Cursor",
    "IDE vs. terminal",
    "Google Antigravity vs. Cursor for parallel coding tasks",
    "Compare Antigravity and Cursor’s Grok Build on a two-part migration. Decide who divides the work, runs it, and checks the combined result.",
  ),
  compareItem(
    "aws-kiro-spec-driven-ide-vs-vapor",
    "Kiro specs and vapor-spec",
    "Requirements",
    "Kiro specs vs. vapor-spec for a requirement that must last",
    "Compare Kiro, Spec Kit, OpenSpec, and vapor-spec on a duplicate import. Follow a requirement from the first proposal to a test in another repository.",
  ),
  compareItem(
    "claude-code-ui-wrappers-vs-vapor",
    "Claude Code interfaces",
    "Local and remote access",
    "Claude Code UI options from Claude Desktop to Paseo and Vapor",
    "Compare Claude Desktop, Remote Control, Codex on mobile, CloudCLI, Happy, T3 Code, Paseo, and Vapor. Test which checkout and conversation your phone can reach.",
  ),
  compareItem(
    "playwright-tohavescreenshot-vs-visual-linting",
    "Playwright screenshots and vlint",
    "UI verification",
    "Playwright toHaveScreenshot vs. visual linting with vlint",
    "Make a screenshot test repeatable, then introduce a layout defect into the first baseline. Compare Playwright, axe-core, and vlint on that page.",
  ),
  compareItem(
    "applitools-percy-chromatic-alternatives",
    "Visual testing platforms",
    "UI verification",
    "Applitools, Percy, Chromatic, and Argos alternatives",
    "Choose who captures screenshots, stores baselines, and approves changes. Compare hosted visual review with Playwright, BackstopJS, and vlint.",
  ),
  compareItem(
    "gemini-cli-vs-claude-code-and-codex",
    "Gemini CLI and Antigravity",
    "Terminal agents",
    "Gemini CLI vs. Antigravity, Claude Code, and Codex",
    "Check which Gemini CLI sign-ins changed, what to move into Antigravity, and when to try Claude Code or Codex on the same repository.",
  ),
  compareItem(
    "forgejo-vs-gitea",
    "Forgejo vs. Gitea",
    "Git forges",
    "Forgejo vs. Gitea for a self-hosted Git service",
    "Compare Forgejo and Gitea governance, migration limits, Actions runners, and pull request checks. Rehearse one change before moving a server.",
  ),
  compareItem(
    "aws-codecommit-alternatives",
    "AWS CodeCommit alternatives",
    "Git forges",
    "AWS CodeCommit alternatives and a migration rehearsal",
    "Check CodeCommit availability, compare hosted and self-managed Git options, and verify branches, tags, approvals, and builds before a cutover.",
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
