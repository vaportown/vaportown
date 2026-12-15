// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Only associate a mark with the named product. A human reviewer, a generic
// workflow and a third-party Claude wrapper need no vendor logo.
export const guideMarks: Record<string, readonly string[]> = {
  "codex-vs-claude-code": ["codex", "claudecode"],
  "claude-code-vs-cursor": ["claudecode", "cursor"],
  "antigravity-vs-claude-code": ["antigravity", "claudecode", "cursor"],
  "opencode-vs-claude-code": ["opencode", "claudecode"],
  "vapor-browser-vs-playwright-mcp": ["browser", "playwright"],
  "terminals-for-coding-agents": ["ghostty", "tmux"],
  "coding-agent-memory-and-coordination": ["claude", "forum"],
  "vapor-music-vs-strudel-and-sonic-pi": ["music"],
  "user-journey-verification-vs-visual-regression": ["playwright", "chromatic"],
  "claude-max-vs-chatgpt-pro-vs-google-ai-ultra": ["claude", "openai", "gemini"],
  "local-subscription-routing-vs-api-gateways": ["claude-code-router", "litellm", "vapor"],
  "vapor-browser-vs-agent-browser-and-browser-use": ["browser", "vercel"],
  "adversarial-agent-review-vs-ai-code-review-bots": ["githubcopilot", "coderabbit", "codex"],
  "cline-windsurf-and-copilot-cli-vs-terminal-agents": ["cline", "windsurf", "githubcopilot"],
  "claude-agent-teams-and-cowork-vs-vapor": ["claudecode", "claude", "vapor"],
  "agentic-coding-vs-vibe-coding-platforms": ["lovable", "v0", "replit"],
  "openclaw-vs-hermes-agent-vs-vapor": ["openclaw", "hermesagent", "vapor"],
  "openclaw-vs-claude-code": ["openclaw", "claudecode"],
  "codex-vs-cursor": ["codex", "cursor"],
  "antigravity-vs-cursor": ["antigravity", "cursor"],
  "aws-kiro-spec-driven-ide-vs-vapor": ["kiro", "vapor"],
  "claude-code-ui-wrappers-vs-vapor": ["claude", "vapor"],
  "playwright-tohavescreenshot-vs-visual-linting": ["playwright"],
  "applitools-percy-chromatic-alternatives": ["percy", "chromatic"],
  "gemini-cli-vs-claude-code-and-codex": ["geminicli", "antigravity"],
  "forgejo-vs-gitea": ["forgejo", "gitea"],
  "aws-codecommit-alternatives": ["aws", "github", "gitlab"],
};

const productMarks = new Map<string, string>([
  ["AWS CodeCommit", "aws"], ["Azure Repos", "azuredevops"], ["Both through Vapor", "vapor"],
  ["CC Switch", "cc-switch"], ["Claude Code Router", "claude-code-router"],
  ["ChatGPT Pro", "openai"], ["Chrome DevTools MCP", "chrome"],
  ["Chromatic", "chromatic"], ["CLAUDE.md", "claude"], ["Claude Cowork", "claude"],
  ["Claude Max", "claude"], ["Claude Ultra", "claude"], ["Cline", "cline"],
  ["Codeberg", "codeberg"], ["CodeRabbit", "coderabbit"], ["CodexBar", "codexbar"],
  ["Devin", "devin"], ["Devin Local", "devin"], ["Forgejo", "forgejo"],
  ["Gemini CLI", "geminicli"], ["Gerrit", "gerrit"], ["Ghostty", "ghostty"],
  ["Git alone", "git"], ["Git worktree", "git"], ["Gitea", "gitea"], ["GitHub", "github"],
  ["GitHub Actions", "githubactions"], ["GitHub Copilot", "githubcopilot"],
  ["GitHub Copilot CLI", "githubcopilot"], ["GitLab", "gitlab"], ["Google AI Ultra", "gemini"],
  ["Hermes Agent", "hermesagent"], ["Hermes /goal", "hermesagent"], ["Kiro", "kiro"],
  ["LiteLLM", "litellm"], ["Lovable", "lovable"], ["OpenClaw", "openclaw"],
  ["OpenCode", "opencode"], ["OpenCode with Claude Agent", "opencode"], ["OpenHands", "openhands"],
  ["OpenRouter", "openrouter"], ["Percy", "percy"], ["Replit", "replit"],
  ["T3 Code", "t3code"], ["Vapor", "vapor"], ["Vapor Browser", "browser"], ["Vapor Forum", "forum"],
  ["Vapor Missions", "vapor"], ["Vapor Music", "music"], ["Vapor Trail", "trail"],
  ["Vercel agent-browser", "vercel"], ["WezTerm", "wezterm"], ["Zed", "zed"],
  ["agent-browser", "vercel"], ["ccusage", "ccusage"], ["tmux", "tmux"],
  ["toHaveScreenshot", "playwright"], ["v0", "v0"], ["vapor-spec", "vapor"],
]);

const families = new Map([
  ["Claude Code", "claudecode"], ["Antigravity", "antigravity"], ["Codex", "codex"],
  ["Playwright", "playwright"], ["Grok Build", "grok"],
]);

const studio = new Set(["vapor", "browser", "forum", "music", "trail"]);

export function productMark(name: string) {
  const direct = productMarks.get(name);
  if (direct) return direct;
  if (name === "Claude Code Usage Monitor") return;
  for (const [family, mark] of families) {
    if (name === family || name.startsWith(family + " ")) return mark;
  }
}

export function markSource(name: string) {
  const folder = studio.has(name) ? "studio-icons" : "compare-icons";
  const extension = name === "litellm" ? "png" : "svg";
  return `/${folder}/${name}.${extension}`;
}
