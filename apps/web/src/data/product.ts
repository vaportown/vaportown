// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

/** Install commands and shared facts, so every page and guide quotes the same thing. */
export const INSTALL = {
  cumulus: "brew install vaportown/tap/cumulus",
  mac: "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-mac/main/scripts/install.sh | sh -s -- --with-vapor",
  cli: "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh | sh",
  cargo: "cargo install --git https://github.com/vaportown/vapor.git vapor vapord",
  browser:
    "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-browser/main/scripts/install.sh | sh",
  claudeReset:
    "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-plugin-claude-reset/main/scripts/install.sh | sh",
} as const;

// claim[mac.install]
export const MAC_HOST_SETUP = `${INSTALL.mac} --start-new-host
export PATH="$HOME/.local/bin:$PATH"
vapor daemon status
vapor harness import
vapor harness status`;

// claim[trail.commands]
export const TRAIL_CHECK = `vapor trail --version
vapor trail sync
vapor trail status`;
export const TRAIL_MONTH = 'vapor trail fuel --month "$(date -u +%Y-%m)"';
// claim[trail.install]
export const TRAIL_COMPATIBILITY = "Use the Vapor Trail version bundled with your host. Before you update a standalone Trail job, check every host that shares its index. An older host may be unable to resume sync after a newer parser writes to the index.";

export const REPOS = {
  vapor: "https://github.com/vaportown/vapor",
  mac: "https://github.com/vaportown/vapor-mac",
  browser: "https://github.com/vaportown/vapor-browser",
  music: "https://github.com/vaportown/vapor-music",
  forum: "https://github.com/vaportown/vapor-forum",
  trail: "https://github.com/vaportown/vapor-trail",
  cumulus: "https://github.com/vaportown/cumulus",
  spec: "https://github.com/vaportown/vapor-spec",
  vlint: "https://github.com/vaportown/vlint",
  reset: "https://github.com/vaportown/vapor-plugin-claude-reset",
  diagrams: "https://github.com/vaportown/vapor-diagrams",
} as const;

// claim[browser.commands]
export const BROWSER_COMMANDS = "Use the CLI or an MCP client to inspect a page, hand a sign-in back to the person, and replay a workflow by name.";

export const CUMULUS_VERSION = "0.2.0";
// claim[tools.cumulus.install]
export const CUMULUS_RUST = "1.90";
// claim[tools.cumulus.install]
export const CUMULUS_RELEASE = `${REPOS.cumulus}/releases/tag/v${CUMULUS_VERSION}`;
export const VLINT_VERSION = "0.8.0";
export const VLINT_RELEASE = `${REPOS.vlint}/releases/download/v${VLINT_VERSION}/vaportown-vlint-${VLINT_VERSION}.tgz`;

export const HOME = {
  title: "Run your coding agents on your own hardware",
  summary: "Run Claude Code, Codex, and Antigravity across your subscriptions. When Claude Code or Codex hits a limit, Vapor can start a fresh session in the same pane with up to 20 recent turns.",
  terms: "Free on macOS 14+ (Apple silicon) and Linux · Source available under FSL-1.1-MIT",
} as const;

export const CLI = {
  title: "Keep working in the same terminal pane",
  summary: "Vapor starts Claude Code, Codex, or Antigravity on an eligible subscription. At a Claude Code or Codex limit, a replacement session can pick up the work in your terminal.",
} as const;

export const BROWSER = {
  title: "Share a staging sign-in across coding agents",
  summary: "Sign in to a named WebKit profile on your Mac. Agents can share that sign-in across tabs, and you can take over for two-factor authentication.",
} as const;

export const DOWNLOAD = {
  title: "Install Vapor and import your sign-ins",
  summary: "Choose the app for an Apple silicon Mac or the CLI for macOS and Linux. The CLI includes Vapor Trail for measuring session usage.",
} as const;

// claim[trail.commands]
export const TRAIL_FEE_EXAMPLE = `${TRAIL_CHECK}
vapor trail accounts
# Replace work-claude, the UTC month, and the monthly fee in US dollars.
vapor trail fuel --account work-claude --month 2026-11 --fee 200`;
