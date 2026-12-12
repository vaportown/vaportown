// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { DocPage, SiteMeta } from "@vaportown/contracts";

export const SITE_META: SiteMeta = {
  name: "VAPOR.TOWN",
  domain: "vapor.town",
  url: "https://vapor.town",
  repoUrl: "https://github.com/vaportown/vapor",
  tagline:
    "Pool AI subscriptions, rotate stalled agents in place, and share web sign-ins",
  description:
    "Vapor pools Claude Code, Codex, and Antigravity across your subscriptions, rotates live in the same terminal pane at quota limits, and isolates agent browsing.",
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
    "Install Vapor for Mac or the Linux CLI, import your Claude Code, Codex, and Antigravity accounts, and launch an agent that rotates at a limit.",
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
    "Give an agent a standing brief, set a fuel allowance, and choose when it returns. Follow a pass, answer a Forum question, and resume after a pause.",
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
    "See how Vapor detects a 5-hour or weekly quota stop, selects your healthiest backup subscription, and swaps sessions live in the same terminal pane.",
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
    "Git worktrees & parallel agents",
    "Architecture",
    "Running parallel coding agents with Git worktrees",
    "Run concurrent Claude Code, Codex, and Antigravity branches in isolated Git worktrees with shared dependency caches and 2x2 Rex pane tiling.",
  ),
  item(
    "portable-agents-md-and-claude-md",
    "AGENTS.md & CLAUDE.md",
    "Architecture",
    "Sharing one portable AGENTS.md across Claude Code, Codex, and Antigravity",
    "Keep one lean AGENTS.md below 800 tokens, bridge CLAUDE.md with @AGENTS.md, and extract domain runbooks into on-demand SKILL.md files.",
  ),
  item(
    "coding-agent-sandboxing-and-permissions",
    "Sandboxing & permissions",
    "Architecture",
    "Sandboxing Claude Code, Codex, and Antigravity without skip-permissions",
    "Replace bare dangerously-skip-permissions flags with scoped settings.json rules, macOS Seatbelt, Linux Landlock, Git worktrees, and WebKit profiles.",
  ),
  item(
    "context-engineering-compaction-and-subagents",
    "Context cliffs & compaction",
    "Architecture",
    "Context engineering, /compact checkpoints, and subagent isolation",
    "Keep coding sessions below the 200K and 272K 2x pricing cliffs using lean AGENTS.md preambles, subagent search forks, and /compact checkpoints.",
  ),
  item(
    "claude-code-auto-mode-and-permission-guardrails",
    "Claude Code Auto Mode",
    "Architecture",
    "Claude Code Auto Mode, safety classifiers, and Vapor guardrails",
    "Configure Claude Code Auto Mode alongside scoped settings.json rules, Git worktrees, and Vapor Mission fuel caps without running skip-permissions.",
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
    "Accounts & local service",
    "Operations",
    "Accounts and the local service",
    "Manage subscriptions with Vapor's local background service (vapord), inspect usage probes, and share pools across two hosts.",
  ),
  item(
    "plugins",
    "Plugins",
    "Operations",
    "Plugins",
    "Scaffold, hot-reload, and test JSON lifecycle hooks, custom account selectors, and routing plugins inside ~/.config/vapor/plugins/.",
  ),
  item(
    "cloud-relay",
    "Cloud Relay & iOS (Pro)",
    "Operations",
    "Multi-machine Cloud Relay and Vapor for iOS",
    "Link Macs, Linux hosts, and iPhone over Cloud Relay to monitor pools, unblock sessions, and sync state across devices.",
  ),
  item(
    "remote-and-mobile-coding-agents",
    "Remote & mobile control",
    "Operations",
    "Remote and mobile control for Claude Code, Codex, and Antigravity",
    "Control Claude Code, Codex, and Antigravity away from your desk over SSH with persistent panes or unblock sessions from iPhone via Cloud Relay.",
  ),
  item(
    "cli-skills-and-mcp-setup",
    "CLI skills & MCP setup",
    "Operations",
    "Configuring CLI skills and MCP servers across Claude Code, Codex, and Antigravity",
    "Configure progressive-disclosure SKILL.md CLI skills and per-repository MCP servers across Claude Code, Codex CLI, and Google Antigravity.",
  ),
  item(
    "hooks-and-cross-agent-lifecycle",
    "Hooks & cross-agent lifecycle",
    "Operations",
    "Claude Code hooks versus cross-harness Vapor lifecycle plugins",
    "Compare Claude Code PreToolUse and Stop hooks with Vapor JSON lifecycle and capability plugins across Claude Code, Codex, and Antigravity.",
  ),
  item(
    "quota-errors-and-limit-troubleshooting",
    "Quota & rate-limit recovery",
    "Operations",
    "Troubleshooting Claude Code, Codex, and Antigravity quota and session limits",
    "Diagnose 5-hour rolling bars, model-specific weekly sub-caps, per-turn tool limits, and 200K context cliffs, and recover with Vapor rotation.",
  ),
  item(
    "authenticated-browser-workflows-and-human-handoff",
    "Authenticated web handoffs",
    "Operations",
    "Driving authenticated web workflows and human 2FA handoffs in Vapor Browser",
    "Run persistent isolated WebKit profiles, inspect compact --epoch snapshots, and hand off logins or 2FA in a native window without Chrome cookies.",
  ),
  item(
    "structured-agent-skills-and-tdd-workflows",
    "Structured skills & TDD loops",
    "Operations",
    "Structured SKILL.md, property-based testing, and review workflows",
    "Compose portable SKILL.md playbooks, fast-check property tests, and cross-vendor diff reviews across Claude Code, Codex CLI, and Antigravity.",
  ),
  item(
    "coding-agent-outage-and-cross-vendor-failover",
    "Outage & brownout failover",
    "Operations",
    "Surviving Claude Code and Codex outages with cross-vendor failover",
    "Separate upstream 529 brownouts from local OAuth or 5-hour quota stops, and resume an in-flight Git worktree on a healthy vendor in Vapor.",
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
    "ClawHub & SKILL.md browsing",
    "Operations",
    "Browser automation for ClawHub and SKILL.md agents with Vapor Browser",
    "Install the Vapor Browser skill from ClawHub or skills.sh to share signed-in macOS WebKit profiles across OpenClaw, Claude Code, Codex, and Antigravity.",
  ),
  item(
    "claude-code-channels-and-webhook-triggers",
    "Channels & webhook triggers",
    "Operations",
    "Event-driven coding agents with Claude Code Channels and Vapor Missions",
    "Compare inbound Telegram, Discord, and CI webhook triggers in Claude Code Channels against fuel-budgeted Vapor Missions and paired iPhone Forum answers.",
  ),
  item(
    "clean-uninstall-and-reset-claude-code-codex-antigravity",
    "Uninstall & reset harnesses",
    "Operations",
    "Cleanly uninstalling or resetting Claude Code, Codex CLI, and Antigravity",
    "Remove stale npm or Homebrew binaries, scrub orphaned OAuth and Keychain entries, and reset Claude Code, Codex CLI, Antigravity, or Vapor profiles cleanly.",
  ),
  item(
    "openai-codex-cli-install-config-and-pooling",
    "Codex CLI setup & pooling",
    "Operations",
    "OpenAI Codex CLI setup, config.toml, and subscription pooling",
    "Install OpenAI Codex CLI on macOS and Linux, configure .codex/config.toml sandboxes, isolate CODEX_HOME profiles, and claim earned resets in Vapor.",
  ),
  item(
    "opencode-and-oh-my-opencode-setup-with-vapor",
    "OpenCode alongside Vapor",
    "Operations",
    "Running OpenCode and oh-my-opencode alongside Vapor pools",
    "Pair OpenCode and oh-my-opencode API workflows with pooled Claude Max, ChatGPT Pro, and AI Ultra subscriptions, portable AGENTS.md, and Vapor Trail.",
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
    "Post-quantum cryptography and Vapor CBOM",
    "Vapor's post-quantum CBOM: hybrid X25519MLKEM768 TLS 1.3, X-Wing device boxes, Ed25519 + ML-DSA-65 signing agility, and verification steps.",
  ),
  item(
    "llms-txt-guide",
    "llms.txt & Markdown twins",
    "Operations",
    "Implementing /llms.txt and Markdown negotiation",
    "Implement /llms.txt, /llms-full.txt, Accept: text/markdown negotiation, Link alternate headers, and Content-Signal.",
  ),
  item(
    "faq",
    "Common questions",
    "Operations",
    "Common questions",
    "Answers on Free vs. Vapor Pro pricing, vendor terms, Keychain credential storage, terminal support, token cost accounting, and OS requirements.",
  ),
];
