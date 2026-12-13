// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { DocPage, SiteMeta } from "@vaportown/contracts";
import { HANDOFF_DESCRIPTION } from "./product";

export const SITE_META: SiteMeta = {
  name: "VAPOR.TOWN",
  domain: "vapor.town",
  url: "https://vapor.town",
  repoUrl: "https://github.com/vaportown/vapor",
  tagline:
    "Run coding agents across your subscriptions on macOS and Linux",
  description:
    "Vapor chooses a subscription for each coding session. Claude Code and Codex can hand off work in the same terminal pane at a quota limit.",
  licenseLabel: "FSL-1.1-MIT",
};

export const DOC_GROUPS: readonly DocPage["group"][] = [
  "Overview",
  "Architecture",
  "Operations",
];

export interface DocNavItem {
  readonly navLabel: string;
  readonly title: string;
  readonly mdPath: string;
  readonly description: string;
  readonly path: string;
  readonly slug: string;
  readonly group: DocPage["group"];
}

function item(
  slug: string,
  navLabel: string,
  group: DocPage["group"],
  title: string,
  description: string,
): DocNavItem {
  return {
    slug,
    path: `/docs/${slug}`,
    mdPath: `/docs/${slug}.md`,
    navLabel,
    group,
    title,
    description,
  };
}

/** Mirrors DOC_PAGES in ./docs.ts without its bodies, so the shell stays small. */
export const DOC_NAV_ITEMS: readonly DocNavItem[] = [
  item(
    "getting-started",
    "Getting started",
    "Overview",
    "Getting started with Vapor",
    "Install Vapor on a Mac or Linux host, import your coding agent sign-ins, and start your first session from the terminal.",
  ),
  item(
    "install-and-update-claude-code-codex-and-antigravity",
    "Install & update harnesses",
    "Overview",
    "Installing and updating Claude Code, Codex CLI, and Antigravity",
    "Install and update native Claude Code, OpenAI Codex CLI, Google Antigravity, and Vapor on macOS and Linux without sudo npm permission errors.",
  ),
  item(
    "missions",
    "Missions",
    "Overview",
    "Running a Mission",
    "Start a Mission with one prompt. To bring the agent back, give it a standing brief, set a fuel allowance, and choose when it returns.",
  ),
  item(
    "mac-app",
    "Vapor for Mac",
    "Overview",
    "Vapor for Mac",
    "Dispatch coding agents with ⌘⇧V, manage active panes in the ⌘O desktop window, monitor 5-hour and weekly subscription meters, and claim resets.",
  ),
  item(
    "vapor-browser",
    "Vapor Browser",
    "Overview",
    "Vapor Browser",
    "Share one web sign-in per profile across coding agents, hand off 2FA in a native window, replay workflows, and browse standalone.",
  ),
  item(
    "coding-agent-pricing-and-quotas",
    "Agent pricing & quota limits",
    "Overview",
    "Claude Code, Codex, and Antigravity pricing, plans, and quota limits",
    "Compare Claude Code, Codex CLI, and Antigravity $20, $100, and $200 subscriptions against cache-tier API pricing and 5-hour or weekly limits.",
  ),
  item(
    "in-place-rotation",
    "Switching at a limit",
    "Architecture",
    "What happens at a 5-hour or weekly limit",
    HANDOFF_DESCRIPTION,
  ),
  item(
    "rex-task-dispatch",
    "Sending tasks",
    "Architecture",
    "Sending tasks into Rex",
    "Route dispatched prompts into 2×2 Superlogical Rex panes, reclaim exited slots automatically, and customize placement with routing.toml or plugins.",
  ),
  item(
    "git-worktrees-for-coding-agents",
    "Git worktrees",
    "Architecture",
    "Run two coding agents in separate Git worktrees",
    "Give Claude Code and Codex different checkouts, verify their starting commit, and keep build outputs, databases, and ports from colliding.",
  ),
  item(
    "portable-agents-md-and-claude-md",
    "AGENTS.md & CLAUDE.md",
    "Architecture",
    "Sharing AGENTS.md across Claude Code, Codex, and Antigravity",
    "Keep test commands in one AGENTS.md. Check which file each client reads, preserve Claude-specific rules, and move occasional procedures into skills.",
  ),
  item(
    "coding-agent-sandboxing-and-permissions",
    "Sandboxing & permissions",
    "Architecture",
    "Permissions and sandboxes for Claude Code, Codex, and Antigravity",
    "Choose who approves a command, limit what it can touch, and check how a worktree, the client sandbox, and Vapor interact before a long run.",
  ),
  item(
    "context-engineering-compaction-and-subagents",
    "Context and compaction",
    "Architecture",
    "When to compact a coding session or start a new one",
    "Use a short handoff note to keep a failing test reproducible across compaction. Decide when to delegate a search or start a new session.",
  ),
  item(
    "claude-code-auto-mode-and-permission-guardrails",
    "Claude Code auto mode",
    "Architecture",
    "Who approves a command in Claude Code and Vapor?",
    "Separate Claude Code auto mode from Vapor’s folder approval and permission review. Try a manual session, then choose where a second opinion helps.",
  ),
  item(
    "reset-claiming",
    "Reset claiming",
    "Operations",
    "Claiming earned resets",
    "Redeem banked OpenAI Codex quota resets automatically over app-server JSON-RPC and claim eligible Claude resets in one click on macOS.",
  ),
  item(
    "pool-and-rex",
    "Local service",
    "Operations",
    "Check subscriptions and the local service",
    "Check which subscriptions a host can use. Inspect quota readings, manage the Vapor service, and query another host over SSH.",
  ),
  item(
    "plugins",
    "Plugins",
    "Operations",
    "Plugins",
    "Create a Vapor plugin, test two session events, and inspect the result. Compare a notification hook with a plugin that helps select a subscription.",
  ),
  item(
    "cloud-relay",
    "Cloud Relay & iOS (Pro)",
    "Operations",
    "Multi-machine Cloud Relay and Vapor for iOS",
    "Pair a Mac or Linux host through Vapor Pro Cloud Relay. With access to the iOS companion, you can check a session and reply from your phone.",
  ),
  item(
    "remote-and-mobile-coding-agents",
    "Remote and mobile access",
    "Operations",
    "How to return to a coding agent from another device",
    "Reconnect to a Mac or Linux terminal over SSH, or answer a project question from Vapor for iOS. Test what survives when your laptop disconnects.",
  ),
  item(
    "cli-skills-and-mcp-setup",
    "Skills and MCP",
    "Operations",
    "How to choose a CLI, a skill, or an MCP server",
    "Teach Claude Code, Codex, and Antigravity the same browser check. Decide which parts belong in a command, a SKILL.md file, or an MCP server.",
  ),
  item(
    "hooks-and-cross-agent-lifecycle",
    "Client hooks and plugins",
    "Operations",
    "When to use a coding agent hook or a Vapor plugin",
    "Choose the right place to run a formatter or report a handoff. Test a Vapor plugin with a sample event before waiting for a quota limit.",
  ),
  item(
    "quota-errors-and-limit-troubleshooting",
    "Quota troubleshooting",
    "Operations",
    "Troubleshoot a Claude Code, Codex, or Antigravity limit",
    "Tell a quota reset from a context limit, a sign-in failure, or a busy service. Read Vapor’s meters and check whether the next session is likely to fit.",
  ),
  item(
    "authenticated-browser-workflows-and-human-handoff",
    "Browser sign-in handoffs",
    "Operations",
    "Hand a signed-in browser tab to a person and get it back",
    "Use a named Vapor Browser profile for staging, check the account after sign-in, and recover when an element reference goes out of date.",
  ),
  item(
    "structured-agent-skills-and-tdd-workflows",
    "Testing a skill",
    "Operations",
    "Write a SKILL.md that can fail its own test",
    "Turn a release checklist into a repeatable skill. Give it one passing case, one failing case, and a decision that belongs to a reviewer.",
  ),
  item(
    "coding-agent-outage-and-cross-vendor-failover",
    "Outage recovery",
    "Operations",
    "Recover work when a coding agent stops responding",
    "Distinguish a provider outage from an exhausted subscription. Check for pending writes and remote jobs before handing a checkout to another client.",
  ),
  item(
    "mac-mini-always-on-coding-agent-host",
    "Mac mini agent host",
    "Operations",
    "Running an always-on Mac mini coding agent host with Vapor",
    "Configure an Apple silicon Mac mini as a headless 24/7 host for Vapor Missions, OpenClaw, Claude Code, and Codex with LaunchAgents, WebKit, and Cloud Relay.",
  ),
  item(
    "clawhub-and-agent-skills-browser-automation",
    "Browser skills and ClawHub",
    "Operations",
    "Use Vapor Browser with a ClawHub or SKILL.md agent",
    "Check the skill publisher, install the browser on the machine that runs the agent, and verify that a test account and a visitor see different pages.",
  ),
  item(
    "claude-code-channels-and-webhook-triggers",
    "Channels and CI events",
    "Operations",
    "Claude Code Channels or a Vapor Mission for a CI failure?",
    "Route a failed build to a running Claude Code session or a Vapor Mission. Keep retries from duplicating work and attach replies to the right build.",
  ),
  item(
    "clean-uninstall-and-reset-claude-code-codex-antigravity",
    "Uninstall and reset",
    "Operations",
    "Uninstalling a coding CLI without losing work",
    "Diagnose duplicate installs of Claude Code, Codex, or Antigravity. Remove the right binary and decide separately what to do with logins and local history.",
  ),
  item(
    "openai-codex-cli-install-config-and-pooling",
    "Codex setup",
    "Operations",
    "Installing Codex CLI and adding a second sign-in to Vapor",
    "Check which Codex CLI runs, verify project settings in config.toml, and add a second authorized sign-in to Vapor without replacing the first.",
  ),
  item(
    "opencode-and-oh-my-opencode-setup-with-vapor",
    "OpenCode and Oh My OpenAgent",
    "Operations",
    "Using OpenCode and Oh My OpenAgent alongside Vapor",
    "Choose which client runs a task, compare sign-in options, share AGENTS.md, and connect OpenCode to Vapor Browser without adding a second router.",
  ),
  item(
    "telemetry",
    "Telemetry",
    "Operations",
    "Telemetry: what Vapor sends and how to turn it off",
    "The usage events and crash reports the Vapor CLI, vapord, and the Vapor apps send to vapor.town, the first-run notice, and every way to turn telemetry off.",
  ),
  item(
    "updates",
    "Updates",
    "Operations",
    "Updating Vapor: self-update, release channels, and opt-outs",
    "How the Vapor CLI and vapord install signed releases, how the stable and beta channels work, why vapord restarts only when idle, and how to turn updates off.",
  ),
  item(
    "post-quantum-security",
    "Post-quantum security",
    "Operations",
    "Post-quantum cryptography in Vapor",
    "Inspect key exchange, device record sizes, and release signature checks in Vapor. See which choices depend on the peer and configured keys.",
  ),
  item(
    "llms-txt-guide",
    "llms.txt and Markdown",
    "Operations",
    "Serve llms.txt and Markdown versions of your docs",
    "Build a short llms.txt index, serve Markdown and HTML at one URL, and check response headers, cache behavior, and alternate links with curl.",
  ),
  item(
    "faq",
    "Common questions",
    "Operations",
    "Common questions about Vapor",
    "Find out what runs locally, when you need Vapor Pro or Rex, which systems can host a session, and how to read the cost of a turn.",
  ),
];
