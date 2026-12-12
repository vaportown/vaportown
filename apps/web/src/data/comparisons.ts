// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { VLINT_RELEASE } from "./product";
import { COMPARE_NAV_ITEMS, type CompareNavItem } from "./compare-nav";

export interface ComparisonSection {
  readonly codeBlock?: {
    readonly title: string;
    readonly lang: string;
    readonly code: string;
  };
  readonly paragraphs: readonly string[];
  readonly id: string;
  readonly heading: string;
  readonly bullets?: readonly string[];
}

export interface ComparisonFaq {
  readonly question: string;
  readonly answer: string;
}

export interface ComparisonPageSpec extends CompareNavItem {
  readonly eyebrow: string;
  /** Concise 2-3 sentence answer-first summary right below H1 for AEO/GEO extraction */
  readonly summary: string;
  readonly matrixHeaders: readonly string[];
  readonly matrixRows: readonly (readonly string[])[];
  readonly sections: readonly ComparisonSection[];
  readonly faqs: readonly ComparisonFaq[];
  readonly relatedToolSlug: string;
  readonly relatedDocSlug: string;
  readonly relatedBlogSlug: string;
}

function navMeta(slug: string): CompareNavItem {
  const found = COMPARE_NAV_ITEMS.find((c) => c.slug === slug);
  if (!found) throw new Error(`Missing COMPARE_NAV_ITEMS entry for ${slug}`);
  return found;
}

export const COMPARE_PAGES: readonly ComparisonPageSpec[] = [
  {
    ...navMeta("codex-vs-claude-code"),
    eyebrow: "Coding harnesses · Technical comparison",
    summary:
      "OpenAI Codex CLI favors OS-level kernel sandboxing (macOS Seatbelt and Linux Landlock), concise repository edits, and banked quota resets, while Claude Code offers richer lifecycle hooks, subagent orchestration, and higher $200/month API token ceilings ($11,726 on Opus 5.5 versus $4,484 on GPT-6.2 Sol). Most high-throughput builders run both side by side in Vapor rather than relying on one vendor's 5-hour quota bar.",
    matrixHeaders: [
      "Dimension",
      "OpenAI Codex CLI",
      "Claude Code",
      "Running both in Vapor",
    ],
    matrixRows: [
      [
        "Core runtime & license",
        "Open-source Rust/TypeScript CLI (Apache-2.0, openai/codex)",
        "First-party Anthropic terminal CLI & SDK",
        "Wraps unmodified codex and claude binaries (FSL-1.1-MIT)",
      ],
      [
        "Execution sandbox",
        "Native macOS Seatbelt & Linux Landlock filesystem/network policy",
        "Permission prompts, allowlists, and PreToolUse shell hooks",
        "Preserves each vendor CLI's native sandbox and config folder",
      ],
      [
        "Warm 110K-token turn cost",
        "$0.11 on GPT-6.2 Sol ($0.44 on Astra)",
        "$0.22 on Claude Opus 5.5 ($0.42 on Fable 5.2)",
        "Priced locally in cents via Vapor Trail (0 prompt bytes stored)",
      ],
      [
        "$200/mo plan API ceiling",
        "$4,484/mo (Sol) to $3,538/mo (Astra) on ChatGPT Pro 200",
        "$11,726/mo (Opus 5.5) or $2,460/mo (Fable 5.2 cap) on Max/Ultra",
        "Pools multiple Claude & Codex logins; rotates in place at limits",
      ],
      [
        "Quota reset recovery",
        "Supports banked reset claims over codex app-server JSON-RPC",
        "Rolling 5-hour and weekly resets (optional macOS claim helper)",
        "Claims Codex resets automatically and forecasts P10-P90 runway",
      ],
      [
        "Repo instructions & skills",
        "AGENTS.md + .agents/skills/*/SKILL.md + .codex/config.toml",
        "CLAUDE.md + .claude/skills/*/SKILL.md + .mcp.json",
        "Syncs shared Vapor Browser & Trail skills across both CLIs",
      ],
    ],
    sections: [
      {
        id: "where-codex-wins",
        heading: "Where OpenAI Codex CLI wins",
        paragraphs: [
          "Codex CLI enforces write boundaries at the operating-system kernel layer rather than relying solely on tool-call prompts. On macOS it spawns subcommands under Seatbelt profiles, and on Linux it applies Landlock and seccomp filters so test suites run autonomously without network exfiltration.",
          "At standard reference rates (models.dev/2026-12-06), warm 110,000-token turns on GPT-6.2 Sol cost $0.11 (11 fuel), roughly half the per-turn API list cost of Claude Opus 5.5 ($0.22). Codex transcripts also write native quota snapshots and support programmatic redemption of banked resets.",
        ],
        bullets: [
          "Open-source CLI repository (Apache-2.0) with inspectable sandbox policies and JSON-RPC app-server protocol.",
          "Surgical multi-file diffs with low verbosity on well-specified Rust, Go, Python, and TypeScript tasks.",
          "Project-scoped .codex/config.toml keeps per-repository MCP servers isolated from global sessions.",
        ],
      },
      {
        id: "where-claude-code-wins",
        heading: "Where Claude Code wins",
        paragraphs: [
          "Claude Code excels at long-horizon exploration across unfamiliar monorepos, parallel subagent fan-out, and customizable lifecycle hooks (PreToolUse, PostToolUse, Stop). When a refactor spans dozens of files and requires iterative browser or test verification, Opus 5.5 sustains coherent multi-step plans with fewer human nudges.",
          "On $200/month individual tiers, SemiAnalysis benchmarks (2026-12-03) measured up to $11,726/month of API-equivalent Opus 5.5 usage (58.6x fee) at full 5-hour and weekly utilization, provided you avoid exhausting separate Sonnet/Fable weekly sub-caps.",
        ],
        bullets: [
          "Rich hook and slash-command ecosystem (.claude/settings.json, .claude/skills/, and opt-in OTLP telemetry).",
          "Built-in subagent delegation for parallel read-only codebase research without polluting main context.",
          "Higher measured monthly dollar ceiling on flagship Opus 5.5 workloads.",
        ],
      },
      {
        id: "pooling-both",
        heading: "Pooling Codex CLI and Claude Code together in Vapor",
        paragraphs: [
          "Choosing exclusively between Codex CLI and Claude Code leaves your engineering velocity hostage to a single vendor's 5-hour rate-limit window or service outage. Vapor imports both ~/.claude and ~/.codex logins, routes tasks by remaining quota runway, and swaps stalled sessions live inside the same terminal pane.",
        ],
        codeBlock: {
          title: "Pool Claude Code and Codex CLI on one workstation",
          lang: "bash",
          code: `vapor pool import
# -> Enrolled claude:default (~/.claude) and codex:default (~/.codex)

# Launch on your healthiest subscription with live in-place rotation:
vapor claude
vapor codex

# Audit real API-equivalent spend across both CLIs in cents:
trail sync && trail status`,
        },
      },
    ],
    faqs: [
      {
        question: "Is Codex CLI or Claude Code cheaper for daily terminal development?",
        answer:
          "On pay-as-you-go API keys, warm cached turns on GPT-6.2 Sol ($0.11 per 110K turn) cost roughly half as much as Claude Opus 5.5 ($0.22). On $200/month subscriptions, Claude's Opus 5.5 ceiling ($11,726/mo API value) exceeds ChatGPT Pro 200 ($4,484/mo on Sol), though both deliver 17x to 58x more tokens than raw API billing.",
      },
      {
        question: "Can Claude Code and Codex CLI share the same skills and browser session?",
        answer:
          "Yes. Running vapor-browser setup-agents installs the CLI skill for both Claude Code and Codex CLI, allowing concurrent claude and codex panes to share one authenticated macOS WebKit profile (--profile work) without Chrome profile-lock errors.",
      },
      {
        question: "What happens in Vapor when Claude Code hits a 5-hour usage limit?",
        answer:
          "If you have a second Claude subscription enrolled, Vapor boots a shadow PTY off-screen and swaps the active terminal pane in ~1.65 seconds. You can also dispatch parallel tasks onto Codex CLI or Antigravity panes while waiting for a 5-hour window to reset.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "coding-agent-pricing-and-quotas",
    relatedBlogSlug: "measuring-ai-subscription-subsidies",
  },
  {
    ...navMeta("claude-code-vs-cursor"),
    eyebrow: "IDE vs. terminal · Technical comparison",
    summary:
      "Cursor integrates low-latency tab autocomplete, inline diff hunk review, and multi-model Composer chat inside a VS Code fork, whereas Claude Code runs directly in your terminal, SSH session, or Git worktree grid with full shell autonomy and subsidized 5-hour/weekly Anthropic Max quotas. Many engineers keep Cursor or Zed for manual edits while running autonomous Claude Code and Codex waves in Vapor.",
    matrixHeaders: [
      "Dimension",
      "Cursor (IDE & Composer)",
      "Claude Code (Terminal CLI)",
      "Pairing an editor with Vapor",
    ],
    matrixRows: [
      [
        "Primary interface",
        "VS Code desktop fork (macOS, Windows, Linux)",
        "Any terminal emulator, tmux, Rex, or headless SSH host",
        "Keep Zed/VS Code/Cursor for edits; run 2x2 agent panes in Rex",
      ],
      [
        "Keystroke autocomplete",
        "Sub-100ms multi-line Tab prediction",
        "None (autonomous turn-based CLI agent)",
        "Editor handles Tab; Vapor handles background feature branches",
      ],
      [
        "Parallel multi-branch work",
        "Background cloud agents or multiple heavy Electron windows",
        "Lightweight CLI processes across local Git worktrees",
        "4 concurrent worktrees in one 120 Hz GPU window with ~0 RAM tax",
      ],
      [
        "Subscription economics",
        "$20 Pro / $200 Ultra credit pool across bundled vendor models",
        "$20 Pro / $100 Max 5x / $200 Max 20x direct Anthropic quota",
        "Pool multiple Claude, Codex, and Antigravity plans with 0 markup",
      ],
      [
        "Remote Linux & mobile",
        "Requires VS Code Remote-SSH desktop client",
        "Runs natively over plain SSH or Mosh",
        "Unblock sessions from iPhone via Vapor for iOS + Cloud Relay",
      ],
    ],
    sections: [
      {
        id: "where-cursor-wins",
        heading: "Where Cursor beats Claude Code and Vapor",
        paragraphs: [
          "Cursor remains superior whenever a human is typing code line by line or reviewing surgical hunks visually. Its custom Tab model predicts multi-line edits across cursor jumps, and its inline diff viewer lets you accept or reject three lines inside a 600-line file without leaving your editor.",
          "Cursor also ships native Windows and Linux desktop GUIs and lets you switch a single chat thread from an Anthropic model to an OpenAI or Gemini model in one dropdown.",
        ],
        bullets: [
          "Best-in-class Tab autocomplete and visual hunk-by-hunk diff acceptance.",
          "Familiar VS Code extension, debugger, and LSP ecosystem on macOS, Windows, and Linux.",
          "Single $20 or $200 invoice covering multiple upstream model families.",
        ],
      },
      {
        id: "where-claude-code-wins",
        heading: "Where terminal-native Claude Code wins",
        paragraphs: [
          "Once tasks shift from single-file edits to end-to-end engineering loops (creating a Git worktree, running migrations, executing property-based tests, inspecting a staging URL, and opening a pull request), Electron IDE sidebars become a bottleneck. Four Electron windows running four worktrees consume gigabytes of RAM, whereas four terminal panes cost megabytes.",
          "Direct Anthropic Max subscriptions also avoid intermediary model-router markups and context truncation, preserving full 200K+ prompt caches directly against Anthropic's prefix cache.",
        ],
        bullets: [
          "Full shell composability: pipes, headless Linux servers, CI reproduction, and custom hooks.",
          "Unmodified 200K context window and transparent JSONL token receipts in ~/.claude/projects.",
          "Pairs with Vapor for live multi-account rotation when a 5-hour quota bar hits 100%.",
        ],
      },
      {
        id: "hybrid-workflow",
        heading: "Running Cursor or Zed alongside Vapor worktree panes",
        paragraphs: [
          "You do not have to uninstall your editor to adopt terminal harnesses. Use your editor on your main checkout for interactive code reading, and dispatch autonomous background tasks into isolated Git worktrees via Vapor.",
        ],
        codeBlock: {
          title: "Dispatch an isolated worktree agent while keeping your editor clean",
          lang: "bash",
          code: `git worktree add ../app-auth-fix -b fix/auth-nonce origin/main
cd ../app-auth-fix && vapor claude`,
        },
      },
    ],
    faqs: [
      {
        question: "Should I pay for Cursor Ultra ($200) or Claude Max ($100/$200)?",
        answer:
          "If 80% of your day is manual coding with Tab autocomplete and inline chat, Cursor Pro ($20) or Ultra ($200) fits best. If you run autonomous multi-file test-and-fix loops, keeping Cursor Pro ($20) for Tab completion while putting your heavy budget into direct Claude Max or ChatGPT Pro subscriptions pooled in Vapor typically yields far higher token throughput.",
      },
      {
        question: "Can I use Claude Code inside Cursor's integrated terminal?",
        answer:
          "Yes. You can run vapor claude or vapor codex directly inside Cursor's integrated terminal pane, gaining Vapor's multi-subscription pool and automatic quota rotation while viewing changed files in Cursor's editor tabs.",
      },
      {
        question: "How do I review diffs produced by terminal agents without Cursor Composer?",
        answer:
          "Run git diff or gh pr diff in a side pane, open the worktree in Zed or VS Code, or require agents to open focused pull requests gated by automated unit, property-based, and browser journey checks.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "git-worktrees-for-coding-agents",
    relatedBlogSlug: "rex-and-the-layer-above-the-harness",
  },
  {
    ...navMeta("antigravity-vs-claude-code"),
    eyebrow: "Coding harnesses · Technical comparison",
    summary:
      "Google Antigravity (agy CLI and IDE) pairs high-context Gemini 4 Neon and Carbon models with structured brain/ planning artifacts, parallel subagents, and generous Google AI Ultra 20x ceilings ($10,436/month on Neon), while Claude Code and Cursor lead on shell hook ecosystems and inline IDE ergonomics. Vapor treats Antigravity as a first-class pooled provider alongside Claude Code and Codex.",
    matrixHeaders: [
      "Dimension",
      "Google Antigravity (agy)",
      "Claude Code",
      "Cursor",
    ],
    matrixRows: [
      [
        " Surfaces",
        "Antigravity CLI (agy), Antigravity IDE, & Python SDK",
        "Terminal CLI, IDE extensions, & web tasks",
        "VS Code fork desktop IDE & cloud agents",
      ],
      [
        "Planning & artifacts",
        "Structured brain/<conv-id>/ Markdown artifacts, plans, & transcripts",
        "CLAUDE.md, plan mode, and ~/.claude/projects JSONL logs",
        "Composer plans, .cursor/rules, and inline diff hunks",
      ],
      [
        "Flagship $200/mo ceiling",
        "$10,436/mo (Gemini 4 Neon) / $3,477/mo (Carbon) on AI Ultra 20x",
        "$11,726/mo (Opus 5.5) / $2,460/mo (Fable 5.2) on Max/Ultra",
        "Credit-metered Ultra pool across third-party models",
      ],
      [
        "Warm 110K-token turn cost",
        "$0.095 on Gemini 4 Neon ($0.265 on Carbon)",
        "$0.22 on Opus 5.5 ($0.42 on Fable 5.2)",
        "Varies by selected upstream model",
      ],
      [
        "Vapor & Trail support",
        "vapor agy dispatch + trail sync --agy zero-text indexing",
        "vapor claude live pane rotation + trail sync --claude",
        "Connects to Vapor Browser via stdio MCP",
      ],
    ],
    sections: [
      {
        id: "where-antigravity-wins",
        heading: "Where Google Antigravity wins",
        paragraphs: [
          "Antigravity organizes every session around a persistent brain/<conversation-id>/ workspace containing structured implementation plans, scratch scripts, and compact JSONL transcripts (transcript.jsonl paired with transcript_full.jsonl). That layout makes multi-step research, visual screenshot inspection, and subagent delegation unusually clean.",
          "Economically, Google AI Ultra 20x ($200/month) offers a separate quota pool from Anthropic and OpenAI. On fast high-context Gemini 4 Neon runs, published SemiAnalysis benchmarks measure $10,436/month in API list value (52.2x subscription fee), giving teams a massive third capacity lane when Claude and Codex windows are busy.",
        ],
        bullets: [
          "First-class artifact and subagent transcript architecture in ~/.gemini/antigravity-cli/brain/.",
          "Low per-turn cache-read cost ($0.15/1M input on Neon) and strong multimodal screenshot inspection.",
          "Independent Google quota windows that stay fresh when Anthropic or OpenAI rate-limit.",
        ],
      },
      {
        id: "where-claude-and-cursor-win",
        heading: "Where Claude Code and Cursor beat Antigravity",
        paragraphs: [
          "Claude Code's terminal TUI maturity, deterministic shell hook pipeline, and Opus 5.5 deep-refactoring consistency remain hard to beat on intricate Rust or formal-verification edits. Meanwhile, Cursor wins on sub-100ms interactive keystroke prediction for hands-on editing.",
          "Note also that within Vapor, live shadow-PTY mid-session rotation currently supports Claude Code and Codex CLI; Antigravity accounts participate in Vapor's launch-time headroom routing, Rex task dispatch, and Vapor Trail fuel accounting.",
        ],
      },
      {
        id: "three-provider-stack",
        heading: "Unifying Antigravity, Claude Code, and Codex on one Mac",
        paragraphs: [
          "Across Vapor's own 32-hour Buildlog chronicle, combining Antigravity, Claude Code, and Codex eliminated vendor downtime and kept seven verified merges per hour flowing through CI.",
        ],
        codeBlock: {
          title: "Sync skills and audit token spend across all three harnesses",
          lang: "bash",
          code: `# Install shared WebKit browser skill for Claude, Codex, and Antigravity:
vapor-browser setup-agents

# Launch Antigravity through Vapor's account router:
vapor agy

# Reconcile Claude, Codex, and Antigravity token spend in cents:
trail sync && trail status`,
        },
      },
    ],
    faqs: [
      {
        question: "Does Vapor Trail parse Google Antigravity transcripts?",
        answer:
          "Yes. Vapor Trail scans ~/.gemini/antigravity-cli/brain without following symlinks, reconciles parent and subagent call receipts, maps effort-qualified Gemini model IDs against models.dev rates, and stores zero prompt bytes on disk by default.",
      },
      {
        question: "Can Antigravity share web logins with Claude Code and Codex?",
        answer:
          "Yes. Antigravity reads the vapor-browser SKILL.md skill natively, letting agy, claude, and codex reuse the same signed-in macOS WebKit profile (--profile work) concurrently.",
      },
      {
        question: "How does Google AI Ultra 20x compare with Claude Max 20x?",
        answer:
          "Both cost $200/month and deliver over $10,000/month in theoretical maximum API tokens on their highest-ceiling models ($10,436 on Gemini 4 Neon vs. $11,726 on Claude Opus 5.5), while applying tighter caps (~$3,477 on Carbon and ~$2,460 on Fable 5.2) on secondary tiers.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "cli-skills-and-mcp-setup",
    relatedBlogSlug: "measuring-ai-subscription-subsidies",
  },
  {
    ...navMeta("opencode-vs-claude-code"),
    eyebrow: "Open-source harnesses · Technical comparison",
    summary:
      "OpenCode provides an open-source, provider-agnostic terminal and desktop coding agent that connects to 75+ LLM providers, local models, and OpenCode Zen/Go API gateways, whereas Claude Code locks to Anthropic models while unlocking 12x to 58x subscription subsidies on flat-rate Claude Max plans. Vapor complements both by pooling flat-rate vendor CLIs without an HTTP proxy.",
    matrixHeaders: [
      "Dimension",
      "OpenCode",
      "Claude Code",
      "Vapor + First-Party CLIs",
    ],
    matrixRows: [
      [
        "Source license",
        "Open source (MIT)",
        "Proprietary Anthropic CLI",
        "Source-available (FSL-1.1-MIT -> MIT after 2 years)",
      ],
      [
        "Model flexibility",
        "Anthropic, OpenAI, Gemini, OpenRouter, Bedrock, Ollama, Zen",
        "Anthropic Claude models (direct, Bedrock, or Vertex)",
        "Runs native claude, codex, and agy CLIs side by side",
      ],
      [
        "Billing path",
        "Pay-as-you-go API keys, OpenCode Zen, or OpenCode Go",
        "Claude Pro ($20) / Max ($100-$200) or API keys",
        "Pools flat-rate subscriptions directly; zero token markup",
      ],
      [
        "Transcript tools",
        "Supported by Atuin Threads & ccusage",
        "Supported by Vapor Trail, ccusage, Atuin, Letta, Entire",
        "Zero-text SQLite ledger + calibrated P10-P90 quota runway",
      ],
    ],
    sections: [
      {
        id: "where-opencode-wins",
        heading: "Where OpenCode beats Claude Code and Vapor",
        paragraphs: [
          "OpenCode shines whenever you want a single open-source client binary across macOS, Linux, and Windows that talks to any OpenAI-compatible endpoint, AWS Bedrock, Google Vertex, or local llama.cpp/Ollama server. Its client/server architecture and customizable themes (including community distributions like oh-my-opencode) give you complete control over prompts and tool execution.",
          "If your organization mandates enterprise cloud gateways (Bedrock, Vertex, or LiteLLM) rather than individual $200 subscriptions, OpenCode routes across models inside one TUI without switching binaries.",
        ],
        bullets: [
          "MIT-licensed source code with pluggable providers, LSP integration, and client-server TUI/desktop views.",
          "Works air-gapped with local weights or enterprise API gateways on Windows, Linux, and macOS.",
          "Connects directly to Vapor Browser over stdio or Streamable HTTP MCP (vapor-browser mcp-config --agent opencode).",
        ],
      },
      {
        id: "subscription-subsidy-gap",
        heading: "Why individual builders keep first-party Claude Code and Codex CLIs",
        paragraphs: [
          "The economic catch with pure API-key routing is prompt volume. A heavy agentic workday (180 to 400 turns at 110K context) costs $900 to $3,500/month even with 96% prompt caching on pay-as-you-go APIs, whereas a $200/month Claude Max or ChatGPT Pro subscription absorbs that workload flat-rate.",
          "Because vendors restrict flat-rate consumer/pro subscriptions to their official first-party CLIs and forbid third-party OAuth token proxying, running unmodified claude, codex, and agy binaries inside Vapor is the compliant way to combine multi-vendor resilience with flat-rate subscription economics.",
        ],
        codeBlock: {
          title: "Connect Vapor Browser to OpenCode alongside pooled vendor CLIs",
          lang: "bash",
          code: `# Emit Vapor Browser MCP or CLI skill config for OpenCode:
vapor-browser mcp-config --agent opencode

# Run flat-rate Claude Code and Codex pools in adjacent panes:
vapor claude
vapor codex`,
        },
      },
    ],
    faqs: [
      {
        question: "Can I use my $200 Claude Max login inside third-party API routers?",
        answer:
          "Anthropic and OpenAI restrict flat-rate subscription OAuth credentials to their authorized first-party interfaces. Vapor avoids credential extraction or HTTP proxying by launching the unmodified claude, codex, and agy binaries against their own per-account configuration folders.",
      },
      {
        question: "Does Vapor Browser work with OpenCode?",
        answer:
          "Yes. Run vapor-browser mcp-config --agent opencode or install the vapor-browser CLI skill so OpenCode shares named macOS WebKit profiles alongside Claude Code, Codex, and Antigravity.",
      },
      {
        question: "When is API billing in OpenCode cheaper than a $200 subscription?",
        answer:
          "Light or sporadic usage (under ~35 warm cached turns per workday, or workloads routed primarily to small flash/mini models) often costs $25 to $90/month on raw API keys. Use /tools/agent-cost-calculator to check your exact break-even point.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "coding-agent-pricing-and-quotas",
    relatedBlogSlug: "rex-and-the-layer-above-the-harness",
  },
  {
    ...navMeta("vapor-browser-vs-playwright-mcp"),
    eyebrow: "Agent browsers · Technical comparison",
    summary:
      "Playwright MCP, Chrome DevTools MCP, and Vercel agent-browser drive Chromium over CDP or Playwright refs for Linux CI and Blink DevTools traces, while Vapor Browser runs a 7.3 MB native macOS WebKit daemon that shares UUIDv5 WKWebsiteDataStore profiles across concurrent Claude Code, Codex, and Antigravity panes, cuts per-observation tokens from 3,800 to 100,000+ down to 200 to 800, and enforces --epoch click checks with 120 Hz 2FA handoff.",
    matrixHeaders: [
      "Capability",
      "Vapor Browser",
      "Playwright MCP",
      "Chrome DevTools MCP",
      "Vercel agent-browser",
    ],
    matrixRows: [
      [
        "Browser engine & footprint",
        "Native macOS WKWebView (7.3 MB app, ~130 MB idle RAM)",
        "Bundled Chromium via Node Playwright (~450 to 730 MB)",
        "Attaches to local Chrome/Chromium over CDP (~450 MB+)",
        "Rust CLI + Node Playwright Chromium daemon (~450 to 730 MB)",
      ],
      [
        "Turn-1 tool schema tax",
        "~65 idle CLI skill tokens (or 18-tool stdio/HTTP MCP)",
        "3,000 to 8,000+ JSON-Schema tokens on every turn",
        "3,000 to 8,000+ JSON-Schema tokens on every turn",
        "~65 idle CLI skill tokens (0 MCP schemas)",
      ],
      [
        "Tokens per page snapshot",
        "200 to 800 tokens (@e1..@e150 refs + 1,000-char preview)",
        "3,800 to 100,000+ tokens (unpruned ARIA DOM dumps)",
        "3,800 to 50,000+ tokens (raw CDP accessibility/DOM tree)",
        "300 to 950 tokens (compact @eN ref list)",
      ],
      [
        "Concurrent multi-agent profile sharing",
        "Yes (UUIDv5 WKWebsiteDataStore shared across panes)",
        "Single-process Chromium --user-data-dir lock",
        "Shares live Chrome instance (exposes personal cookies)",
        "Isolated sessions; per-dir Chromium lock",
      ],
      [
        "Stale-DOM misclick protection",
        "Monotonic --epoch CAS check rejects outdated clicks",
        "Ref/locator retry without CAS epoch counter",
        "UID snapshot refs without CAS epoch counter",
        "Ref snapshots (@eN) without CAS epoch counter",
      ],
      [
        "Auth, 2FA, passkey & SSO handoff",
        "120 Hz login/show --wait footer; saved WebKit passkeys; logs webauthn_blocked",
        "Manual headed launch flags; no structured return bar",
        "Uses personal Chrome session; no isolation or return signal",
        "Headed mode; no native macOS handoff footer",
      ],
    ],
    sections: [
      {
        id: "token-overhead-math",
        heading: "Token overhead: compact accessibility refs versus Playwright MCP DOM dumps",
        paragraphs: [
          "Running Playwright MCP as your default Claude Code browser creates a two-layer token drain. First, registering 20 to 60 MCP browser tools injects 3,000 to 8,000+ JSON-Schema tokens into turn 1 on every coding step, even when the agent is editing backend Rust or SQL. Second, unpruned ARIA accessibility trees emit 3,800 tokens on small forms and 50,000 to 100,000+ tokens on dense cloud consoles (documented in microsoft/playwright-mcp issue #889).",
          "Three Playwright MCP snapshots on a staging admin console can consume half of a 200,000-token Claude Code window and trigger the 2x long-context pricing cliff. Vapor Browser's CLI SKILL.md costs ~65 idle tokens on turn 1 and returns 200 to 800 tokens per snapshot (capped at @e1..@e150 interactive elements plus a 1,000-character text preview), reducing monthly browser context overhead by more than 10x in a 120-turn daily workflow.",
        ],
        bullets: [
          "Vapor Browser CLI: ~65 idle frontmatter tokens + 200 to 800 tokens per snapshot + 35 to 110 ms loopback call time.",
          "Playwright MCP: 3,000 to 8,000+ fixed turn-1 schema tokens + 3,800 to 100,000+ tokens per ARIA snapshot + 180 to 450 ms per step.",
          "Chrome DevTools MCP: 3,000 to 8,000+ turn-1 schema tokens, suited for V8 CPU profiles and network HAR inspection rather than routine clicks.",
          "Need MCP for a GUI IDE like Cursor or Windsurf? Run vapor-browser mcp to expose the same 18-tool interface over stdio or HTTP.",
        ],
      },
      {
        id: "wkwebsitedatastore-and-auth-handoff",
        heading: "macOS WKWebsiteDataStore profile isolation and 2FA/passkey handoffs",
        paragraphs: [
          "Chromium locks each --user-data-dir to a single browser process. On a Mac running three concurrent Claude Code or Codex panes, Playwright MCP forces a choice between repeating SSO and 2FA across separate Chromium directories or attaching to personal Chrome via --autoConnect and exposing banking, email, and production cloud cookies to prompt injection.",
          "Vapor Browser maps every named profile (work, staging, docs) to a deterministic UUIDv5 WKWebsiteDataStore inside macOS WebKit. Cookies, localStorage, IndexedDB, and saved WebKit passkeys persist per profile with zero access to personal Safari or Chrome data, and multiple terminal agents open tabs inside the same named profile simultaneously.",
        ],
        bullets: [
          "SSO and TOTP 2FA: vapor-browser login <profile> <url> --message '...' or show <tabId> --wait opens a native 120 Hz window with a Return to agent (⌘↩) bar so credentials stay out of agent prompts.",
          "Saved passkeys: A passkey stored inside a Vapor Browser profile signs in on the originating page; creating a new passkey or using one cross-origin hands off to the visible window.",
          "Explicit WebKit auth boundaries: Hardware USB/NFC WebAuthn security keys (YubiKey) without TOTP fallback trigger NotAllowedError in WKWebView (logged as webauthn_blocked with an Open in Browser button), and Google OAuth clients that reject embedded web-views (disallowed_useragent) require desktop Chrome or Safari.",
        ],
        codeBlock: {
          title: "Sign in once, share across Claude Code and Codex, and guard clicks with --epoch",
          lang: "bash",
          code: `vapor-browser login work https://staging.example.com \\
  --message "Sign in to staging, then click Return to agent"

vapor-browser open https://staging.example.com/deploys --profile work
# -> tab_1
vapor-browser snapshot tab_1 --selector "main"
# -> epoch 4 · @e7 button "Promote build #184"
vapor-browser click tab_1 @e7 --epoch 4
vapor-browser logs tab_1
vapor-browser close tab_1`,
        },
      },
      {
        id: "where-chromium-tools-win",
        heading: "Where Playwright MCP, Chrome DevTools MCP, and agent-browser win",
        paragraphs: [
          "Vapor Browser links macOS WebKit.framework on Apple silicon (macOS 14+), leaving three workloads to Chromium drivers: Linux and Windows execution, Chrome Manifest V3 extension testing, and Blink DevTools performance flamegraphs or network HAR tracing.",
          "In Linux GitHub Actions containers or Windows workstations without a Mac host, Playwright or Vercel agent-browser is the direct fit. For Blink-only CSS regressions or V8 heap snapshots, Chrome DevTools MCP gives direct protocol access.",
        ],
        bullets: [
          "Linux and Windows OS execution or headless Docker CI (Playwright MCP, Chrome DevTools MCP, and agent-browser).",
          "Hardware USB/NFC WebAuthn keys without OTP fallback and Google OAuth clients enforcing disallowed_useragent.",
          "Low-level CDP network throttling, coverage, and V8 CPU trace inspection (Chrome DevTools MCP).",
        ],
      },
    ],
    faqs: [
      {
        question: "What is the best Claude Code browser setup on macOS?",
        answer:
          "For daily local development in Claude Code on macOS 14+ (Apple silicon), vapor-browser CLI paired with its SKILL.md costs ~65 idle tokens per turn, returns 200 to 800 tokens per snapshot, isolates named WKWebsiteDataStore profiles from personal Chrome, and hands off SSO or 2FA in a native 120 Hz window. Reach for Playwright MCP or Chrome DevTools MCP only when you need Linux execution, Chrome extensions, or Blink DevTools profiling.",
      },
      {
        question: "How does Playwright MCP compare vs. Vapor Browser on token usage?",
        answer:
          "Playwright MCP registers 20+ tool schemas (3,000 to 8,000+ tokens on turn 1 of every prompt) and returns unpruned ARIA DOM trees ranging from 3,800 to 100,000+ tokens on complex dashboards. Vapor Browser's CLI skill adds ~65 idle tokens and emits 200 to 800 tokens per compact @eN snapshot, avoiding premature context compaction and the 200K 2x token pricing cliff.",
      },
      {
        question: "What does --epoch prevent during agent browser automation?",
        answer:
          "Single-page apps re-render asynchronously after hydration or background polls. Vapor Browser increments a monotonic epoch counter on every navigation or DOM change; passing --epoch N turns each click or type command into a Compare-And-Swap check that fails closed rather than clicking a shifted destructive control.",
      },
      {
        question: "Can Linux SSH agents drive a signed-in Mac Vapor Browser profile?",
        answer:
          "Yes. Forward 127.0.0.1:7846 over an authenticated SSH tunnel or rex forward with --auth-token-file and export VAPOR_BROWSER_URL on the Linux host so remote Claude Code or Codex sessions reuse your Mac's isolated WebKit sign-ins and 2FA handoff window.",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "vapor-browser",
    relatedBlogSlug: "agent-browsers-and-vapor-browser",
  },
  {
    ...navMeta("terminals-for-coding-agents"),
    eyebrow: "Terminals & multiplexers · Technical comparison",
    summary:
      "Ghostty, Kitty, and Alacritty provide fast GPU-accelerated terminal rendering without built-in session persistence, while tmux and Zellij persist headless PTYs across SSH drops at the cost of nested VT translation, and cmux or Superlogical Rex add native macOS agent workspace awareness. Vapor runs inside any POSIX terminal and adds optional 2x2 pane dispatch when paired with Rex.",
    matrixHeaders: [
      "Terminal / Mux",
      "Architecture",
      "DEC 2026 sync frames",
      "SSH / detach persistence",
      "Agent status & pane dispatch",
    ],
    matrixRows: [
      [
        "Ghostty",
        "Native Zig + Metal/OpenGL GPU terminal",
        "Yes (flicker-free TUI redraws)",
        "Via external tmux / Zellij / SSH",
        "Clean VT compliance; pair with vapor claude / vapor tui",
      ],
      [
        "WezTerm",
        "Rust GPU terminal + built-in mux domains",
        "Yes",
        "Built-in local & SSH mux server",
        "Lua scriptable panes & status bar; works with vapor CLI",
      ],
      [
        "tmux",
        "Headless C POSIX terminal multiplexer",
        "Passthrough / recent 3.4+ sync support",
        "Gold-standard remote server persistence",
        "Scriptable send-keys/panes; extra escape-sequence translation layer",
      ],
      [
        "Zellij",
        "Rust terminal workspace & multiplexer",
        "Supported",
        "Local & remote session detach/reattach",
        "WASM plugin panes & discoverable keybinding bar",
      ],
      [
        "cmux",
        "Ghostty-libghostty macOS agent terminal",
        "Yes (via libghostty)",
        "Local macOS workspace tabs",
        "Vertical agent tab sidebar + split-pane web inspector",
      ],
      [
        "Superlogical Rex",
        "Native macOS 120 Hz Metal terminal + daemon",
        "Yes",
        "Persistent local & forwarded sessions",
        "8-method RexClient trait for Vapor 2x2 dispatch & status badges",
      ],
    ],
    sections: [
      {
        id: "what-agents-stress",
        heading: "Three terminal behaviors coding agents stress-test",
        paragraphs: [
          "Human shell typing rarely redraws 80 lines of styled Unicode 30 times per second, whereas full-screen coding agent TUIs (Claude Code, Codex CLI, OpenCode, vapor tui) stream diffs, spinners, and permission prompts continuously. Three low-level details determine whether four concurrent agents feel crisp or unusable:",
        ],
        bullets: [
          "Synchronized output (DEC private mode 2026): Buffers multi-chunk TUI frame clears until the end-of-frame marker so spinners and diff views never tear.",
          "Terminal query isolation (DA1, DSR, DECCKM, bracketed paste): If a supervisor swaps or detaches a child agent mid-session without resetting terminal modes and filtering belated Device Attributes replies, raw ^[[?62;c garbage leaks into the next prompt.",
          "Session survivability vs. zero lock-in: Remote Linux builds need tmux, Zellij, or a persistent mux daemon so closing a MacBook lid never kills a 20-minute test run.",
        ],
      },
      {
        id: "choosing-your-stack",
        heading: "Picking the right terminal stack with Vapor",
        paragraphs: [
          "Vapor deliberately decouples subscription pooling and shadow-PTY rotation from your choice of terminal emulator. Its Rust RexClient trait contains only eight methods and falls back gracefully whenever Superlogical Rex is absent:",
        ],
        bullets: [
          "Ghostty, iTerm2, Kitty, or Alacritty users: Run vapor claude, vapor codex, or vapor agy directly in any tab or split; live in-place quota rotation works identically.",
          "Remote SSH + tmux or Zellij users: Run vapord and vapor claude inside your remote tmux session so multi-account rotation survives disconnects.",
          "Vapor.app + Superlogical Rex users: Unlock ⌘⇧V menu bar dispatch into automatic 2x2 tiled Rex windows with exited-slot reclamation and ⌘O session focus.",
        ],
        codeBlock: {
          title: "Use Vapor in Ghostty/tmux or dispatch 2x2 panes into Rex",
          lang: "bash",
          code: `# Works in Ghostty, WezTerm, Kitty, iTerm2, Alacritty, tmux, or Zellij:
vapor claude

# Optional: dispatch into 2x2 Superlogical Rex panes via routing.toml:
vapor dispatch "Add fast-check shrink tests for token quota parser"`,
        },
      },
    ],
    faqs: [
      {
        question: "Does Vapor require Superlogical Rex or a proprietary terminal?",
        answer:
          "No. Vapor's CLI (vapor claude, vapor codex, vapor agy, and vapor tui) runs in any standard POSIX terminal including Ghostty, WezTerm, Kitty, iTerm2, Alacritty, macOS Terminal.app, tmux, Zellij, and Linux SSH. Rex is strictly optional for 2x2 GUI pane tiling.",
      },
      {
        question: "Should I use Ghostty or WezTerm for running multiple coding agents on macOS?",
        answer:
          "Both render TUI frames smoothly with DEC 2026 synchronized output. Choose Ghostty for native macOS SwiftUI tabs/splits and minimal config, WezTerm if you want built-in cross-platform SSH multiplexer domains configured in Lua, or Rex if you want native Vapor ⌘⇧V 2x2 task tiling.",
      },
      {
        question: "Is it safe to run vapor claude inside tmux over SSH?",
        answer:
          "Yes. Vapor's PTY supervisor filters terminal capability queries (DA1/DA2/DSR) and restores cursor, bracketed-paste, and mouse modes across live account rotations so tmux panes stay clean across quota handoffs.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "rex-task-dispatch",
    relatedBlogSlug: "rex-and-the-layer-above-the-harness",
  },
  {
    ...navMeta("coding-agent-memory-and-coordination"),
    eyebrow: "Memory & swarms · Technical comparison",
    summary:
      "CLAUDE.md and AGENTS.md store static repository instructions, Letta manages long-term LLM self-editing memory blocks, and Entire links transcripts to Git commits, whereas Vapor Forum coordinates live parallel agents on one host via SQLite task claims, overlapping-path warnings, and human-answered decision threads.",
    matrixHeaders: [
      "System",
      "State storage",
      "Primary job",
      "Parallel conflict prevention",
      "Where it wins",
    ],
    matrixRows: [
      [
        "CLAUDE.md / AGENTS.md",
        "Checked-in Markdown + ~/.claude/projects memory files",
        "Static repo rules & single-agent notes",
        "None (last writer overwrites file)",
        "Zero-daemon setup read natively by every major CLI",
      ],
      [
        "Letta (MemGPT & Letta Code)",
        "Stateful agent memory blocks + trajectory-v1 JSON",
        "Self-editing long-horizon persona & recall memory",
        "Per-agent memory isolation",
        "Persistent cross-session agent learning and background reflection",
      ],
      [
        "Entire (entireio/cli)",
        "Git shadow refs (entire/checkpoints/v1) + commit trailers",
        "Post-hoc commit-to-prompt provenance & tree rewind",
        "Records history per branch; does not lock live paths",
        "Auditing why a merged commit changed specific lines",
      ],
      [
        "Vapor Forum (vapor.db)",
        "SQLite on the project host, with paired access through Vapor Pro",
        "Live multi-agent task claims, open questions, & shared decisions",
        "One active claim per task on a host. Overlapping paths trigger a warning.",
        "Seeing who owns a task and where edits may overlap",
      ],
    ],
    sections: [
      {
        id: "memory-vs-coordination",
        heading: "Why static memory files break down under four parallel agents",
        paragraphs: [
          "A single coding agent benefits enormously from a concise AGENTS.md file and per-project notes. As soon as you run three or four concurrent sessions across Claude Code, Codex CLI, and Antigravity, static Markdown stops being enough: two agents claim the same bug, edit overlapping TypeScript interfaces, or guess differently on an unresolved schema question.",
          "Stateful memory frameworks like Letta solve long-term recall across weeks of sessions, while Git provenance tools like Entire and SpecStory record transcripts alongside commits. Live coordination during an active sprint requires a local transactional store shared across running harnesses.",
        ],
      },
      {
        id: "how-vapor-forum-coordinates",
        heading: "Coordinating task claims and human answers in Vapor Forum",
        paragraphs: [
          "Forum stores claims, questions, and project decisions in vapor.db on the project host. Two agents can work on separate tasks that touch the same file. Forum warns them when their claimed paths overlap.",
        ],
        bullets: [
          "Run vapor tui and press 3 to read project threads, task claims, and open questions.",
          "To reply in Vapor for Mac 0.11.2 or later, open Forum on the connected host, select the question, type a reply, and choose Answer. Select Keep as project decision to share that answer with other sessions.",
          "A Mission can wait for a specific Forum question. Its next pass receives the answer when the Mission is active and has enough fuel. You can also answer from Vapor for iOS paired with the same host through Vapor Pro.",
        ],
        codeBlock: {
          title: "Inspect shared Forum threads and active claims in the terminal",
          lang: "bash",
          code: `# Open the Vapor TUI and press 3 for Forum threads, claims, and open questions:
vapor tui

# Audit your static AGENTS.md / CLAUDE.md preamble footprint alongside Forum:
# https://vapor.town/tools/agents-md-token-auditor`,
        },
      },
    ],
    faqs: [
      {
        question: "Does Vapor Forum replace AGENTS.md or CLAUDE.md?",
        answer:
          "No. Keep durable build commands, architecture boundaries, and code style rules in AGENTS.md (bridged to CLAUDE.md via @AGENTS.md). Use Vapor Forum for dynamic sprint state: who owns an in-progress task, which edits may overlap, and which design decisions the project has kept.",
      },
      {
        question: "Where does Vapor Forum store project threads and task claims?",
        answer:
          "Forum runs locally in vapor.db. When you use a paired device to answer a Mission question, select the host that owns the Mission. Disconnected hosts can each claim the same task before they sync.",
      },
      {
        question: "When should I use Letta or Entire alongside Vapor?",
        answer:
          "Use Entire when you want Git commit trailers and entire rewind checkpoints in pull requests, and use Letta (@letta-ai/trajectory) when building self-reflecting agents or exporting normalized trajectories for fine-tuning.",
      },
    ],
    relatedToolSlug: "agents-md-token-auditor",
    relatedDocSlug: "portable-agents-md-and-claude-md",
    relatedBlogSlug: "rex-and-the-layer-above-the-harness",
  },
  {
    ...navMeta("vapor-music-vs-strudel-and-sonic-pi"),
    eyebrow: "Live-coding & WebAudio · Technical comparison",
    summary:
      "Strudel (TidalCycles in JavaScript) and Sonic Pi excel at live-coded algorithmic cycle patterns and classroom synthesis, whereas Vapor Music encodes an entire multi-instrument arrangement, chord progression, synth patch, and effect chain directly inside a shareable URL with a 3D WebGL 2 piano roll, Auto-DJ beat-matched crossfading, WAV/MIDI export, and a one-file SKILL.md for AI agents.",
    matrixHeaders: [
      "Dimension",
      "Vapor Music (vapor.town/music)",
      "Strudel (strudel.cc)",
      "Sonic Pi",
    ],
    matrixRows: [
      [
        "Runtime & install",
        "Zero-install browser WebAudio + WebGL 2 (URL is the score)",
        "Zero-install browser WebAudio + Canvas/WebGL REPL",
        "Desktop application (SuperCollider + Ruby audio engine)",
      ],
      [
        "Composition model",
        "Declarative scenes, chord progressions, drum lanes, & synth effects",
        "Functional TidalCycles mini-notation & cycle combinators",
        "Imperative Ruby threads, live_loop blocks, & OSC cues",
      ],
      [
        "Sharing & persistence",
        "Entire score lives as plain text in vapor.town/music/<score>",
        "URL hash base64 snippets or Strudel pastebin links",
        "Local .rb buffer files",
      ],
      [
        "Exports",
        "One-click Save MIDI and Save WAV directly in browser",
        "Audio recording & MIDI/OSC output routing",
        "Local audio recording & hardware MIDI/OSC out",
      ],
      [
        "AI agent integration",
        "Dedicated /music/skill.md + live Auto-DJ session handoff CLI",
        "General LLM JavaScript/Tidal prompting",
        "General LLM Ruby prompting",
      ],
    ],
    sections: [
      {
        id: "where-strudel-and-sonic-pi-win",
        heading: "Where Strudel and Sonic Pi beat Vapor Music",
        paragraphs: [
          "Strudel brings Alex McLean's TidalCycles pattern algebra into the browser: nested polymeters, Euclidean rhythms, sample slicing, and functional transformations (jux,iter, fast, every) make it unmatched for algorave improvisation and sample-heavy breakbeats.",
          "Sonic Pi pairs a mature SuperCollider synthesis server with sample-accurate Ruby threads, hardware MIDI/OSC clock sync, and multichannel studio routing that go beyond browser WebAudio sandboxes.",
        ],
        bullets: [
          "TidalCycles mini-notation, custom sample banks, and algorave REPL ergonomics (Strudel).",
          "SuperCollider DSP depth, multi-output hardware audio interfaces, and live OSC show control (Sonic Pi).",
        ],
      },
      {
        id: "where-vapor-music-wins",
        heading: "Where Vapor Music wins: URL scores, chord rerolling, and agent DJ sets",
        paragraphs: [
          "A Vapor Music link carries the score, including chords, voicings, drum patterns, synth hooks, filter sweeps, and ducking. The player renders the track on your device and draws its notes and effects on a 3D piano roll.",
          "You can reroll rhythm and harmony palettes (Lo-fi, City pop, Ambient, Club) as an instant chord progression and arrangement generator, export clean standard MIDI or WAV files, or hand your active DJ brief to any coding agent via https://vapor.town/music/skill.md so the agent composes and beat-mixes the incoming track.",
        ],
        codeBlock: {
          title: "Let any coding agent compose and verify a playable Vapor Music link",
          lang: "bash",
          code: `# Point Claude Code, Codex, or Antigravity at the compact score skill:
# "Read https://vapor.town/music/skill.md and write a city-pop chord progression at 108 BPM."

# Or open the browser synth, chord generator, and MIDI exporter directly:
open https://vapor.town/music`,
        },
      },
    ],
    faqs: [
      {
        question: "Can I export Vapor Music chord progressions and arrangements to MIDI for my DAW?",
        answer:
          "Yes. Open any generated or edited score at vapor.town/music, click Edit score, and choose Save MIDI (or Save WAV) to import the exact notes and voicings into Ableton Live, Logic Pro, Reaper, or Bitwig.",
      },
      {
        question: "How can an AI coding agent compose music in Vapor Music?",
        answer:
          "Save https://vapor.town/music/skill.md into ~/.claude/skills/vapor-music/SKILL.md (or pass the URL in a prompt). The skill teaches the full scene, chord, instrument, and effect grammar plus live DJ-set handoff in a few kilobytes.",
      },
      {
        question: "Does Vapor Music require WebGL 2 or external sample downloads?",
        answer:
          "The browser synthesizes instruments and drum hits from the score. Playback needs no audio samples. The 3D piano roll uses WebGL 2. You can also check a score and render audio from the command line.",
      },
    ],
    relatedToolSlug: "agents-md-token-auditor",
    relatedDocSlug: "cli-skills-and-mcp-setup",
    relatedBlogSlug: "formal-verification-and-testing",
  },
  {
    ...navMeta("user-journey-verification-vs-visual-regression"),
    eyebrow: "UI verification · Technical comparison",
    summary:
      "Pixel-diff visual regression tools (Playwright toHaveScreenshot, Percy, Chromatic) compare bitmaps against golden baselines that break on subpixel font hinting or intentional copy edits, whereas deterministic user-journey verification (vlint) replays complete task and recovery flows while asserting WCAG AA composited text contrast, 320px viewport fit, and reviewable checkpoint images.",
    matrixHeaders: [
      "Capability",
      "vlint user journeys (vlint.journeys.json)",
      "Playwright toHaveScreenshot",
      "Cloud visual diff SaaS (Percy / Chromatic)",
    ],
    matrixRows: [
      [
        "Primary oracle",
        "Task & recovery assertions + WCAG AA pixel contrast + 320px fit",
        "Pixel-by-pixel PNG threshold diff against golden files",
        "Hosted cross-browser DOM/bitmap diff + PR review UI",
      ],
      [
        "Noise on intentional copy edits",
        "Zero golden-bitmap churn when text changes",
        "Fails every changed text bitmap until --update-snapshots",
        "Flags every copy edit for manual baseline approval",
      ],
      [
        "Catches low-contrast first-commit bugs",
        "Yes (measures composited ink vs. background contrast directly)",
        "No (a brand-new screen with white-on-white text becomes its own baseline)",
        "No (approving a broken initial baseline cements the bug)",
      ],
      [
        "Agent debugging ergonomics",
        "vlint map -> vlint walk -> structured actions, expects, & PNG checkpoints",
        "Diff mask PNGs stored in git or LFS",
        "External SaaS dashboard login required",
      ],
    ],
    sections: [
      {
        id: "why-pixel-diffs-fail-agents",
        heading: "Why golden bitmap diffs fail high-velocity agentic UI work",
        paragraphs: [
          "When coding agents merge seven pull requests an hour, golden pixel-diff snapshots create two opposite failure modes. First, harmless copy improvements or macOS-versus-Linux font rasterization differences trigger false-positive CI failures that train developers to rubber-stamp snapshot updates.",
          "Second, when an agent builds a brand-new screen (such as an interactive calculator or mobile drawer), no prior baseline exists. If the agent accidentally places light ink on a paper card, generating the initial snapshot passes CI without complaint.",
        ],
      },
      {
        id: "where-chromatic-and-percy-win",
        heading: "Where Chromatic, Percy, and Playwright snapshots win",
        paragraphs: [
          "Traditional visual regression tools remain valuable for frozen design-system component libraries (Storybook stories) where any 2-pixel padding shift across Safari, Firefox, and Chrome is by definition a regression, and where human designers review visual diffs in a hosted web dashboard.",
        ],
        bullets: [
          "Cross-engine Storybook matrix diffs across Chrome, Firefox, and Safari (Chromatic / Percy).",
          "Detecting subtle CSS spacing or shadow regressions on locked static marketing components (toHaveScreenshot).",
        ],
      },
      {
        id: "journey-first-verification",
        heading: "Combining vlint user journeys with composited contrast invariants",
        paragraphs: [
          "In Vapor's verification stack, vlint.journeys.json maps each real user goal (happy path plus explicit broken-state recovery) to deterministic Playwright steps against a pinned Chromium revision, asserts zero horizontal overflow down to 320px, measures actual composited WCAG AA text contrast on open menus and cards, and writes numbered PNG checkpoints for visual inspection.",
        ],
        codeBlock: {
          title: "Map and replay a deterministic user journey locally",
          lang: "bash",
          code: `npx --no-install vlint map
VAPOR_URL=http://127.0.0.1:5173 npx --no-install vlint walk explore-vapor-tools-and-comparisons`,
        },
      },
    ],
    faqs: [
      {
        question: "How does composited contrast checking catch bugs that DOM unit tests miss?",
        answer:
          "JSDOM unit tests never compute cascading stylesheets, translucent surfaces, or overlapping popovers. Measuring computed foreground luminance against the actual composited background inside headless Chromium catches low-contrast tokens on the very first run without needing a prior baseline image.",
      },
      {
        question: "Why test every web journey at both 1440px desktop and 320px mobile?",
        answer:
          "Monospace code blocks, comparison tables, and flex toolbars that look clean at 1440px frequently cause horizontal scrollbars on narrow phones. Asserting documentElement.scrollWidth <= window.innerWidth + 1 at 320px catches layout overflow deterministically.",
      },
      {
        question: "Can coding agents inspect vlint walk checkpoints directly?",
        answer:
          "Yes. Multimodal coding agents read the numbered checkpoint PNGs emitted by vlint walk in order alongside the journey's expected outcomes, catching visual clutter or awkward wrapping that even passing DOM assertions allow.",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "vapor-browser",
    relatedBlogSlug: "visual-linting-without-screenshots",
  },
  {
    ...navMeta("claude-max-vs-chatgpt-pro-vs-google-ai-ultra"),
    eyebrow: "Token economics · Flagship coding subscriptions",
    summary:
      "Claude Max ($100 5x and $200 20x), ChatGPT Pro ($200), and Google AI Ultra ($250) each subsidize thousands of dollars in monthly cached API tokens behind opaque 5-hour and weekly meters. Pooling cross-vendor plans inside Vapor eliminates single-vendor weekly lockouts and unlocks cross-model adversarial review.",
    matrixHeaders: [
      "Dimension",
      "Claude Pro / Max ($20, $100, $200)",
      "ChatGPT Plus / Pro ($20, $200)",
      "Google AI Pro / Ultra ($20, $250)",
    ],
    matrixRows: [
      [
        "Native terminal harness",
        "Claude Code (claude)",
        "OpenAI Codex CLI (codex)",
        "Google Antigravity (agy)",
      ],
      [
        "Flagship coding model",
        "Claude Opus 5.5 & Fable 5.2",
        "GPT-6.2 Astra & Sol",
        "Gemini 4 Carbon & Ion",
      ],
      [
        "Published $200/$250 API ceiling",
        "~$2,460 to $11,726/mo (cache-tier dependent)",
        "~$3,538 to $4,484/mo",
        "~$3,477 to $10,436/mo",
      ],
      [
        "Quota enforcement",
        "5-hour rolling window + shared weekly Opus sub-cap",
        "5-hour rolling window + weekly burst cap + banked resets",
        "Rolling prompt/compute allowance across 1M-context sessions",
      ],
      [
        "Long-context pricing cliff",
        "2x rate above 200K input tokens",
        "2x rate above 272K input tokens",
        "2x rate above 200K input tokens (up to 1M window)",
      ],
      [
        "Vapor integration",
        "CLAUDE_CONFIG_DIR pooling, in-place rotation, macOS reset helper",
        "CODEX_HOME pooling, JSON-RPC auto reset claiming, pane swap",
        "Antigravity login import, live quota probe, fallback routing",
      ],
    ],
    sections: [
      {
        id: "twenty-vs-hundred-vs-two-hundred",
        heading: "When to step up from $20 plans to $100 Max 5x or $200 flagship tiers",
        paragraphs: [
          "Entry $20 plans (Claude Pro, ChatGPT Plus, Google AI Pro) handle light solo coding, quick explanations, and occasional 20-turn bug fixes. Once an agent runs multi-file refactors or automated test loops at 100+ turns per workday, a single 5-hour bar on a $20 plan saturates mid-morning.",
          "Stepping up to Claude Max 5x ($100) covers steady single-pane workdays. Stepping up to $200 flagship plans (Claude Max 20x or ChatGPT Pro) delivers 12x to 24x your monthly subscription fee in warm cached API tokens.",
        ],
        bullets: [
          "Choose one $100 Max 5x seat for single-pane daily feature work (~100 to 160 turns/day).",
          "Choose one $200 Max 20x or ChatGPT Pro seat for heavy multi-hour refactors on a single vendor.",
          "Choose a $400 cross-vendor pair ($200 Claude Max + $200 ChatGPT Pro) over two single-vendor $200 seats so weekly model sub-caps and provider outages never halt your terminal.",
        ],
      },
      {
        id: "pooling-and-trail-calibration",
        heading: "Pooling subscriptions in Vapor and pricing real value with Vapor Trail",
        paragraphs: [
          "Percentage bars hide cache warmth: seeding a cold 150K context burns 5-hour quota roughly 10x faster than warm 0.10x cache reads. Vapor Trail prices every local Claude Code, Codex, and Antigravity turn in cents (1 fuel = $0.01) with zero prompt text stored on disk, while Vapor rotates across your pooled accounts inside the same terminal pane.",
        ],
        codeBlock: {
          title: "Pool cross-vendor plans and audit monthly subsidy multiples",
          lang: "bash",
          code: `vapor login import --all
vapor pool status

# After installing Vapor Trail, price your local month against a $200 fee:
trail sync
trail fuel --month 2026-12 --fee 200`,
        },
      },
    ],
    faqs: [
      {
        question: "Is Claude Max ($100 or $200) worth it over Claude Pro ($20) for Claude Code?",
        answer:
          "Yes for daily terminal engineering. Claude Pro ($20) routinely hits its 5-hour cap within 30 to 50 multi-file turns on Opus, whereas Max 5x ($100) and Max 20x ($200) expand 5-hour throughput by roughly 5x and 20x while keeping per-token costs far below raw API billing.",
      },
      {
        question: "Should I buy ChatGPT Pro ($200) or Claude Max 20x ($200) for coding?",
        answer:
          "Claude Max 20x excels at interactive planning, nuanced UI edits, and subagent orchestration in Claude Code, while ChatGPT Pro excels at long unattended Seatbelt/Landlock runs and deep systems debugging in Codex CLI. Engineers running parallel panes get the highest uptime by pairing one seat of each inside Vapor.",
      },
      {
        question: "Can I use two $100 Claude Max 5x accounts instead of one $200 Max 20x account?",
        answer:
          "Vapor supports pooling two $100 accounts via separate CLAUDE_CONFIG_DIR directories, giving you two independent weekly clocks and two banked 5-hour resets, though one $200 Max 20x account still provides roughly twice the total monthly token allowance.",
      },
    ],
    relatedToolSlug: "subscription-pool-planner",
    relatedDocSlug: "coding-agent-pricing-and-quotas",
    relatedBlogSlug: "measuring-ai-subscription-subsidies",
  },
  {
    ...navMeta("local-subscription-routing-vs-api-gateways"),
    eyebrow: "Multi-agent routing · Architecture comparison",
    summary:
      "API proxy routers (claude-code-router, LiteLLM, OpenRouter) override ANTHROPIC_BASE_URL to translate Claude Code requests into pay-per-token API calls, forfeiting flat-rate $200 subscription subsidies and first-party prompt caches. Vapor routes native claude, codex, and agy CLIs directly over their official OAuth logins.",
    matrixHeaders: [
      "Dimension",
      "Vapor (routing.toml + native CLIs)",
      "claude-code-router (local proxy)",
      "LiteLLM / OpenRouter gateways",
    ],
    matrixRows: [
      [
        "Billing model",
        "Preserves flat-rate $20-$250 OAuth subscriptions & banked resets",
        "Pay-per-token API keys on downstream providers",
        "Pay-per-token API keys (+ gateway markup on hosted tiers)",
      ],
      [
        "Transport mechanism",
        "Launches unmodified claude, codex, and agy binaries per isolated config dir",
        "Intercepts ANTHROPIC_BASE_URL HTTP JSON and rewrites tool schemas",
        "Central HTTP proxy translating OpenAI/Anthropic chat completions",
      ],
      [
        "Prompt cache fidelity",
        "100% native vendor ephemeral & prefix cache hit rates (95%-98%)",
        "Cache breakpoints often degrade across schema translation",
        "Provider-dependent; cross-model failover starts with cold cache",
      ],
      [
        "Vendor harness features",
        "Full native subagents, Seatbelt/Landlock sandboxes, & compaction",
        "Limited to Claude Code client surface; non-Anthropic tool quirks",
        "No terminal pane rotation or local quota-bar awareness",
      ],
      [
        "Vendor ToS posture",
        "Uses documented CLAUDE_CONFIG_DIR and CODEX_HOME isolation",
        "Requires API keys; never spoof subscription OAuth tokens",
        "Enterprise API billing compliance & team spend caps",
      ],
    ],
    sections: [
      {
        id: "when-api-gateways-win",
        heading: "Where API gateways and claude-code-router make sense",
        paragraphs: [
          "If your organization mandates centralized zero-data-retention enterprise API billing, per-department chargeback keys, or routing Claude Code's terminal UI onto self-hosted open-weight models (DeepSeek, Qwen, local vLLM), an HTTP gateway like LiteLLM, OpenRouter, or claude-code-router solves a problem OAuth subscriptions do not target.",
        ],
        bullets: [
          "Routing requests to self-hosted or open-weight models behind an OpenAI-compatible endpoint.",
          "Centralized enterprise API key governance, SSO spend budgets, and Bedrock or Vertex IAM roles.",
        ],
      },
      {
        id: "why-native-cli-routing-wins",
        heading: "Why native CLI orchestration wins on cost, caching, and tool reliability",
        paragraphs: [
          "Heavy agentic coding burns $1,000 to $4,500/month at raw API rates. Routing through an API proxy forces every turn onto metered per-token billing and discards Codex CLI's native OS sandboxing and Antigravity's native workspace tools.",
          "Vapor sits one layer above the harness: ~/.config/vapor/routing.toml dispatches each task to the right unmodified vendor binary, watches real 5-hour and weekly subscription headroom, and swaps rate-limited sessions in place inside your terminal pane.",
        ],
        codeBlock: {
          title: "Route tasks across native OAuth harnesses with Vapor",
          lang: "bash",
          code: `# Launch unmodified vendor CLIs against your healthiest subscription:
vapor claude
vapor codex

# Or inspect your active routing.toml and pool meters:
vapor pool status`,
        },
      },
    ],
    faqs: [
      {
        question: "Does Vapor proxy ANTHROPIC_BASE_URL or spoof OAuth headers?",
        answer:
          "No. Vapor never intercepts HTTPS traffic, rewrites model payloads, or spoofs client headers. It sets documented environment directories such as CLAUDE_CONFIG_DIR and CODEX_HOME and spawns the official vendor CLI binary.",
      },
      {
        question: "Can I combine flat-rate OAuth subscriptions with API fallback?",
        answer:
          "Yes. Keep your primary and secondary OAuth subscriptions enrolled in Vapor so 99% of daily work runs under flat-rate subscription pools, and reserve API keys strictly for headless CI runners where interactive OAuth logins are inappropriate.",
      },
    ],
    relatedToolSlug: "routing-toml-simulator",
    relatedDocSlug: "in-place-rotation",
    relatedBlogSlug: "rex-and-the-layer-above-the-harness",
  },
  {
    ...navMeta("vapor-browser-vs-agent-browser-and-browser-use"),
    eyebrow: "Agent browsers · CLI, LLM wrapper, and cloud comparison",
    summary:
      "Browser Use and Stagehand wrap Playwright inside an inner LLM planner loop (5,000 to 25,000+ tokens and 1.5 to 5 s per action), Vercel agent-browser exposes compact Playwright CLI refs (300 to 950 tokens), and Browserbase hosts remote Chromium fleets. Vapor Browser runs a 7.3 MB native macOS WKWebView daemon (~130 MB idle RAM) emitting 200 to 800 tokens per @eN snapshot with UUIDv5 WKWebsiteDataStore isolation, --epoch click guards, and 120 Hz 2FA handoffs.",
    matrixHeaders: [
      "Dimension",
      "Vapor Browser (macOS CLI)",
      "Vercel agent-browser",
      "Browser Use / Stagehand",
      "Browserbase (Cloud)",
    ],
    matrixRows: [
      [
        "Browser engine & footprint",
        "macOS WKWebView (7.3 MB app, ~130 MB idle RAM)",
        "Playwright Chromium (~450 to 730 MB on disk, ~450 MB+ RAM)",
        "Playwright Chromium + Python/TS SDK (500+ MB stack)",
        "Remote cloud Chromium fleet ($0.10/hr + $8 to $10/GB proxies)",
      ],
      [
        "Tokens & latency per action",
        "200 to 800 tokens/snapshot; 35 to 110 ms loopback HTTP",
        "300 to 950 tokens/snapshot; 120 to 320 ms local CDP",
        "5,000 to 25,000+ tokens/step; 1,500 to 5,000 ms inner LLM",
        "1,200 to 25,000 tokens; 2,500 to 3,600 ms cold start + WAN RTT",
      ],
      [
        "Concurrent profile isolation",
        "Named UUIDv5 WKWebsiteDataStore shared across parallel panes",
        "Isolated Chromium user-data-dir (single-process lock)",
        "Single-process Chromium profile lock per script",
        "Separate cloud contexts; cookies stored in third-party cloud",
      ],
      [
        "Auth, 2FA & passkey handoff",
        "120 Hz login / show --wait with ⌘↩ bar; saved WebKit passkeys",
        "Manual headed launch; no dedicated handoff return bar",
        "Cookie injection or custom terminal pause hooks",
        "Remote Live View iframe over WebRTC",
      ],
      [
        "Stale-DOM safety & diagnostics",
        "Monotonic --epoch CAS + 100-entry console/5xx ring buffer",
        "@eN ref list without monotonic --epoch CAS",
        "Inner LLM retries hide raw HTTP 4xx/5xx traces",
        "Playwright selector timeouts; no direct localhost access",
      ],
      [
        "OS support & boundaries",
        "macOS 14+ Apple silicon (no Chrome extensions or USB WebAuthn)",
        "macOS, Linux, Windows",
        "macOS, Linux, Windows",
        "Any OS (cloud API; requires tunnel for localhost)",
      ],
    ],
    sections: [
      {
        id: "browser-use-vs-playwright-and-cli-refs",
        heading: "Browser Use vs. raw Playwright vs. compact CLI refs in coding agents",
        paragraphs: [
          "Choosing between Browser Use, raw Playwright, and a CLI accessibility-ref browser depends on whether an outer coding model is already driving the workflow. In a standalone Python cron script with no outer LLM, Browser Use's inner planner loop turns natural-language steps into Playwright actions without hand-written CSS selectors.",
          "Inside Claude Code, Codex CLI, or Antigravity, the outer coding agent already holds your repository diff, API schemas, and failing test traces. Calling Browser Use or Stagehand from a coding agent introduces a second nested LLM that burns 5,000 to 25,000+ extra tokens and 1.5 to 5 seconds per click while summarizing away raw HTTP 422 responses and console.error traces. Direct Playwright scripts avoid nested LLM latency but emit 3,800 to 100,000+ tokens when serialized through ARIA MCP servers, whereas compact CLI ref tools (Vapor Browser at 200 to 800 tokens and agent-browser at 300 to 950 tokens) keep the outer coding model directly in control.",
        ],
        bullets: [
          "Browser Use / Stagehand: best for standalone backend automations that have no outer reasoning agent.",
          "Playwright / agent-browser: best for Linux CI, Windows workstations, and cross-browser E2E suites.",
          "Vapor Browser: best for daily macOS Claude Code, Codex, and Antigravity workflows needing concurrent signed-in profiles and low token overhead.",
        ],
      },
      {
        id: "wkwebsitedatastore-and-handoff",
        heading: "WKWebsiteDataStore isolation, 2FA handoff, and --epoch safety on macOS",
        paragraphs: [
          "Vapor Browser binds each named profile (staging, billing, docs) to its own persistent UUIDv5 WKWebsiteDataStore outside personal Safari and Chrome. Multiple terminal panes share that signed-in profile concurrently without triggering Chromium's single-process user-data-dir lock, and every click passes --epoch N so asynchronous SPA re-renders fail closed instead of clicking a shifted button.",
          "When staging requires SSO, a 6-digit TOTP code, or a saved passkey, vapor-browser login or show --wait opens a 120 Hz macOS window with a Return to agent (⌘↩) footer. Sites enforcing physical USB/NFC WebAuthn hardware keys without TOTP fallback log webauthn_blocked and offer an Open in Browser escape hatch, while Google OAuth flows that reject embedded web-views require desktop Chrome or Safari.",
        ],
        codeBlock: {
          title: "Sign in once per named WebKit profile and drive with --epoch refs",
          lang: "bash",
          code: `vapor-browser login staging https://staging.example.com \\
  --message "Sign in to staging so the agent can verify the billing flow."

vapor-browser snapshot tab_1
vapor-browser click tab_1 @e14 --epoch 3
vapor-browser logs tab_1
vapor-browser close tab_1`,
        },
      },
      {
        id: "where-alternatives-win",
        heading: "Where agent-browser, Browser Use, and Browserbase fit best",
        paragraphs: [
          "On Linux CI containers or Windows workstations where Apple's WKWebView does not exist, Vercel agent-browser gives coding agents a compact CLI ref loop without MCP schema bloat. When a backend service needs 500 concurrent headless browsers for parallel scraping, Browserbase removes local RAM ceilings. And when automating a web flow from Python without an outer coding agent, Browser Use provides its own planner loop.",
        ],
        bullets: [
          "Linux and Windows developer machines or headless Docker CI containers (agent-browser / Playwright).",
          "High-concurrency remote scraping and residential proxy pools (Browserbase).",
          "Chrome-specific extension testing, Blink DevTools traces, or USB hardware WebAuthn keys.",
        ],
      },
    ],
    faqs: [
      {
        question: "Browser Use vs. Playwright: which should a coding agent call?",
        answer:
          "Use Browser Use when building a standalone Python automation that has no outer coding agent. When running inside Claude Code, Codex CLI, or Antigravity, avoid nested inner-LLM loops (which add 5,000 to 25,000+ tokens and 1.5 to 5 seconds per step); prefer direct Playwright/agent-browser on Linux CI or Vapor Browser's compact CLI refs (200 to 800 tokens/snapshot) on macOS.",
      },
      {
        question: "How does Vapor Browser differ from Vercel agent-browser?",
        answer:
          "Both favor a token-lean CLI ref loop over verbose Playwright MCP schemas. Vapor Browser links macOS's native WKWebView instead of bundling Chromium, cutting idle RAM by roughly 3x, shares named UUIDv5 WKWebsiteDataStore profiles concurrently across panes, and adds monotonic --epoch navigation safety plus a native macOS 2FA handoff footer (⌘↩).",
      },
      {
        question: "Why avoid attaching a Claude Code browser to personal Chrome?",
        answer:
          "Attaching CDP or automation extensions to your personal Default Chrome profile exposes banking, email, and production cloud sessions to prompt-injection text rendered on any untrusted page. Named Vapor Browser profiles isolate cookies per project domain while letting multiple agents share one authorized staging login.",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "authenticated-browser-workflows-and-human-handoff",
    relatedBlogSlug: "agent-browsers-and-vapor-browser",
  },
  {
    ...navMeta("adversarial-agent-review-vs-ai-code-review-bots"),
    eyebrow: "Verification & review · Engineering workflow comparison",
    summary:
      "SaaS AI code review bots (CodeRabbit, Greptile, GitHub Copilot Review) post asynchronous PR comments after a branch is pushed, without executing your state machines or visual UI journeys. Pairing cross-vendor local coding agents (Codex reviewing Claude diffs and vice versa) with fast-check property-based tests, deterministic simulation, and vlint browser journeys blocks bugs before merge.",
    matrixHeaders: [
      "Dimension",
      "Cross-vendor Vapor review + 5-layer gates",
      "SaaS PR review bots (CodeRabbit / Greptile)",
      "Same-session self-review",
    ],
    matrixRows: [
      [
        "Model independence",
        "Distinct model family critiques the author's diff (e.g., Codex reviews Claude)",
        "Single configured SaaS model reading PR diff hunks",
        "Same model & contaminated context that authored the bug",
      ],
      [
        "Execution authority",
        "Runs typecheck, fast-check PBT counterexamples, DST seeds, & vlint screenshots",
        "Static AST/RAG graph reading; does not execute local browser or DB invariants",
        "Runs whichever unit tests the authoring prompt remembered",
      ],
      [
        "Feedback latency",
        "Pre-push or local worktree check in 15-45 seconds",
        "2-8 minutes after GitHub webhook round-trip",
        "Immediate, but misses shared-assumption blind spots",
      ],
      [
        "Marginal cost",
        "$0 extra on pooled flat-rate Claude Max + ChatGPT Pro subscriptions",
        "$15-$30+ per developer seat per month",
        "Burns extra quota on the authoring account",
      ],
    ],
    sections: [
      {
        id: "where-pr-bots-help",
        heading: "Where hosted GitHub PR review bots still add value",
        paragraphs: [
          "Hosted review bots require zero workstation setup and enforce baseline hygiene across large teams where contributors push from varied editors without local agent harnesses. Repository-indexed bots like Greptile or CodeRabbit can also summarize unfamiliar PRs for human reviewers.",
        ],
        bullets: [
          "Zero-install PR summaries and style checks across heterogeneous org contributors.",
          "Automated changelog drafting and ticket-link reminders on GitHub webhooks.",
        ],
      },
      {
        id: "adversarial-funnel",
        heading: "Why cross-vendor adversarial review + executable proofs catch deeper bugs",
        paragraphs: [
          "At seven agent commits an hour, line-by-line comment bots produce noise on style while missing race conditions, cache-math edge cases, and light-on-light CSS regressions. Routing implementation to one model family and adversarial review to a second vendor inside Vapor breaks correlated reasoning blind spots.",
          "Coupling that adversarial pass with fast-check shrinking, deterministic simulation testing, and vlint walk composited WCAG contrast assertions turns subjective review comments into deterministic CI gates.",
        ],
        codeBlock: {
          title: "Run cross-vendor diff review and executable verification gates",
          lang: "bash",
          code: `# Author on Claude Code, then run an adversarial review pass on Codex CLI:
vapor codex exec "Review git diff origin/main...HEAD for state, auth, and edge-case bugs."

# Back the review with executable property and journey proofs:
npm run test:pbt && npx --no-install vlint walk explore-vapor-tools-and-comparisons`,
        },
      },
    ],
    faqs: [
      {
        question: "Why shouldn't the same coding agent session review its own pull request?",
        answer:
          "An agent reviewing its own session carries the exact assumptions that produced the implementation. Spawning a fresh session on a different model vendor (for example, OpenAI GPT-6.2 reviewing an Anthropic Claude Opus 5.5 diff) surfaces unstated assumptions and boundary errors.",
      },
      {
        question: "How do I automate cross-vendor review routing in Vapor?",
        answer:
          "Set require_distinct_vendor = true under [review] and assign distinct primary harnesses to [routes.implementation] and [routes.review] in ~/.config/vapor/routing.toml.",
      },
    ],
    relatedToolSlug: "routing-toml-simulator",
    relatedDocSlug: "rex-task-dispatch",
    relatedBlogSlug: "formal-verification-and-testing",
  },
  {
    ...navMeta("cline-windsurf-and-copilot-cli-vs-terminal-agents"),
    eyebrow: "Coding agents · IDE extensions & forks vs. terminal harnesses",
    summary:
      "Cline and Roo Code run inside VS Code with bring-your-own API keys, Windsurf embeds an agentic Cascade sidebar inside a VS Code fork, and GitHub Copilot CLI extends Copilot seats to the shell. Standalone terminal harnesses (Claude Code, Codex CLI, Antigravity) pooled in Vapor avoid per-token API bills, survive editor restarts, and tile across parallel Git worktrees and SSH hosts.",
    matrixHeaders: [
      "Dimension",
      "Claude Code + Codex + Antigravity in Vapor",
      "Cline / Roo Code (VS Code)",
      "Windsurf (VS Code fork)",
      "GitHub Copilot CLI",
    ],
    matrixRows: [
      [
        "Runtime host",
        "Any terminal (Ghostty, Rex, tmux, SSH, or VS Code integrated terminal)",
        "VS Code extension host process",
        "Dedicated Windsurf desktop editor fork",
        "Terminal CLI tied to GitHub Copilot seat",
      ],
      [
        "Pricing & token ceiling",
        "Flat-rate $20-$250 OAuth subscriptions pooled with live rotation",
        "Metered BYOK API billing (OpenRouter, Anthropic, OpenAI)",
        "Monthly seat credits ($15-$60/mo) + overage packs",
        "Included premium request allowance per Copilot tier",
      ],
      [
        "Parallelism",
        "4-8 concurrent Git worktrees tiled in 2x2 Rex panes or headless Missions",
        "One active task loop per VS Code window",
        "Editor-bound Cascade threads per workspace window",
        "Interactive shell command & agent sessions",
      ],
      [
        "OS sandboxing",
        "Native Codex Seatbelt/Landlock + scoped Claude settings.json",
        "VS Code workspace approval prompts or auto-approve toggles",
        "Editor command allowlist prompts",
        "Interactive shell confirmation prompts",
      ],
    ],
    sections: [
      {
        id: "when-ide-extensions-fit",
        heading: "Where Cline, Roo Code, Windsurf, and Copilot CLI shine",
        paragraphs: [
          "Developers who prefer visual inline diff hunk approval inside an editor sidebar get immediate ergonomics from Windsurf or Cline/Roo Code. Teams standardized on enterprise GitHub Copilot seats can adopt GitHub Copilot CLI without procuring separate Anthropic or OpenAI subscriptions.",
        ],
        bullets: [
          "Open-weight or custom OpenRouter model experimentation via BYOK keys (Cline / Roo Code).",
          "Inline autocomplete + visual sidebar flow inside one editor binary (Windsurf).",
          "Existing enterprise GitHub Copilot billing and org policy integration (Copilot CLI).",
        ],
      },
      {
        id: "why-terminal-harnesses-scale",
        heading: "Why full-time multi-agent builders move to terminal harnesses + Vapor",
        paragraphs: [
          "BYOK extensions like Cline charge raw API rates on every 120K-token turn, turning a heavy week of parallel refactors into hundreds of dollars in metered invoices. Editor-bound forks tie every agent loop to a heavy Electron window that cannot persist on a remote Linux server or rotate across vendors mid-task.",
          "Running Claude Code, Codex CLI, and Antigravity inside your terminal with Vapor lets you keep your favorite editor (Zed, Neovim, VS Code, JetBrains) purely for reading and editing while pooled flat-rate subscriptions handle parallel background execution.",
        ],
        codeBlock: {
          title: "Run pooled terminal agents alongside any editor",
          lang: "bash",
          code: `# Keep Zed, Neovim, or VS Code open for editing while Vapor pools terminal panes:
vapor login import --all
vapor claude
vapor codex`,
        },
      },
    ],
    faqs: [
      {
        question: "Why is Cline or Roo Code often more expensive per month than Claude Code or Codex CLI?",
        answer:
          "Cline and Roo Code bill every prompt token directly against an API key (Anthropic, OpenAI, or OpenRouter), whereas Claude Code ($100-$200 Max) and Codex CLI ($200 ChatGPT Pro) run on flat-rate subscriptions that subsidize 5x to 20x their monthly fee in cached API tokens.",
      },
      {
        question: "Can I use Vapor inside VS Code, Cursor, Windsurf, or Zed?",
        answer:
          "Yes. Open the integrated terminal inside any editor and run vapor claude, vapor codex, or vapor agy to get multi-account subscription pooling and live quota rotation without leaving your editor.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "git-worktrees-for-coding-agents",
    relatedBlogSlug: "rex-and-the-layer-above-the-harness",
  },
  {
    ...navMeta("claude-agent-teams-and-cowork-vs-vapor"),
    eyebrow: "Memory & swarms · Single-vendor vs. cross-vendor coordination",
    summary:
      "Claude Code experimental Agent Teams spawn peer Claude processes tied to one Anthropic login, and Claude Desktop Cowork runs local document and folder tasks inside Anthropic's desktop GUI. Vapor can run Claude Code, OpenAI Codex CLI, and Google Antigravity side by side in Rex panes. Forum lets agents on the same host see who owns a task and where planned edits overlap.",
    matrixHeaders: [
      "Dimension",
      "Vapor Forum + Rex + Missions",
      "Claude Code Agent Teams",
      "Claude Desktop Cowork",
    ],
    matrixRows: [
      [
        "Supported models & vendors",
        "Claude Code + Codex CLI + Antigravity working in the same repo",
        "Anthropic Claude models only",
        "Anthropic Claude desktop models only",
      ],
      [
        "Quota & outage survival",
        "Claude Code and Codex can resume a quota-limited session on another eligible account for that provider",
        "N teammates multiply burn against one shared 5-hour and weekly bar",
        "Bound to one signed-in Claude desktop subscription",
      ],
      [
        "Edit conflict prevention",
        "Host-scoped task claims, file-path overlap warnings, and separate Git worktrees",
        "Shared mailbox prompts; requires manual worktree discipline",
        "Scoped local folder permissions for document & file tasks",
      ],
      [
        "Human decision inbox",
        "Read questions in vapor tui. Answer in Vapor for Mac or in Vapor for iOS paired with the project host.",
        "Terminal lead-agent prompt in the spawning shell",
        "Desktop chat window prompts",
      ],
      [
        "Adversarial diff review",
        "Run a separate review session with another provider",
        "Same-model-family peer review",
        "Not designed for Git PR verification pipelines",
      ],
    ],
    sections: [
      {
        id: "when-claude-teams-and-cowork-fit",
        heading: "Where Claude Code Agent Teams and Cowork fit well",
        paragraphs: [
          "Claude Desktop Cowork targets non-terminal knowledge work: organizing local folders, drafting spreadsheets, and summarizing PDFs without opening a shell. Claude Code's built-in Agent Teams flag lets a single Claude lead session fan out homogeneous Claude workers for quick single-vendor experiments when you have ample Max 20x quota headroom.",
        ],
        bullets: [
          "Non-repository office, spreadsheet, and file-organization tasks (Claude Cowork).",
          "Short single-vendor fan-out bursts inside one Claude Max 20x seat (Claude Code Agent Teams).",
        ],
      },
      {
        id: "why-cross-vendor-swarms-win",
        heading: "Coordinating long-running work across providers and worktrees",
        paragraphs: [
          "Four parallel teammates running on one Anthropic login burn your 5-hour quota window 4x faster and halt simultaneously whenever a weekly Opus sub-cap or upstream 529 brownout hits.",
          "Run agents in separate Git worktrees and tile their sessions in Rex panes. When an agent needs a decision, read its Forum question in the terminal or on Mac. In Vapor for Mac 0.11.2 or later, open Forum on the connected host and select the question. Choose Keep as project decision before you answer if other sessions should use the reply.",
        ],
        codeBlock: {
          title: "Coordinate cross-vendor panes with Vapor Forum and pooled logins",
          lang: "bash",
          code: `vapor pool import
vapor tui
# Press 3 in vapor tui (or open Vapor.app ⌘O) to inspect Forum claims & questions`,
        },
      },
    ],
    faqs: [
      {
        question: "What is the difference between Claude Cowork and Claude Code?",
        answer:
          "Claude Code is Anthropic's terminal-native software engineering CLI built around Git, shell execution, test runners, and repository CLAUDE.md files. Claude Cowork is a desktop GUI mode inside the Claude app aimed at general file, document, and office workflows rather than multi-branch software verification.",
      },
      {
        question: "Can I run Claude Code subagents or Agent Teams inside Vapor?",
        answer:
          "Yes. Launching via vapor claude runs the unmodified Claude Code binary, so native subagents work normally while Vapor monitors your 5-hour and weekly meters, claims eligible resets, and pairs Claude panes alongside Codex CLI and Antigravity panes.",
      },
    ],
    relatedToolSlug: "subscription-pool-planner",
    relatedDocSlug: "missions",
    relatedBlogSlug: "rex-and-the-layer-above-the-harness",
  },
  {
    ...navMeta("agentic-coding-vs-vibe-coding-platforms"),
    eyebrow: "Coding agents · Hosted prompt-to-app builders vs. repository engineering",
    summary:
      "Hosted vibe-coding platforms (Lovable, Bolt, Replit, v0) spin up browser previews from a natural-language prompt in seconds, making them ideal for throwaway prototypes and landing-page mockups. Production codebases require local Git worktrees, strict type/property/simulation gates, isolated authenticated browsers, and pooled terminal harnesses (Claude Code, Codex CLI, Antigravity) orchestrated in Vapor.",
    matrixHeaders: [
      "Dimension",
      "Agentic repo stack (Claude + Codex + Vapor)",
      "Hosted vibe-coding apps (Lovable / Bolt / Replit)",
    ],
    matrixRows: [
      [
        "Source of truth",
        "Your local Git repository, custom CI workflows, & monorepo toolchains",
        "Platform-managed cloud container or opinionated web template",
      ],
      [
        "Language & runtime support",
        "Any stack: Rust, Swift, Go, Python, C++, Cloudflare Workers, iOS/macOS",
        "Primarily React/Next.js/Vite web apps + managed Postgres/Supabase",
      ],
      [
        "Verification depth",
        "TypeScript/Rust compilers, fast-check PBT, DST seeds, Lean/TLA+, & vlint WCAG walks",
        "Visual iframe preview + basic build check",
      ],
      [
        "Token economics",
        "Flat-rate $20-$250 vendor subscriptions (5x-20x API value via prompt caching)",
        "Platform message/credit packs ($25-$200+/mo) with opaque per-edit burn",
      ],
      [
        "Multi-model review",
        "Codex CLI adversarially reviews Claude Code diffs before merge",
        "Single platform-selected model pipeline",
      ],
    ],
    sections: [
      {
        id: "when-vibe-coding-platforms-win",
        heading: "Where Lovable, Bolt, v0, and Replit excel",
        paragraphs: [
          "When a product manager, designer, or founder wants a clickable CRUD prototype or UI variation in five minutes without installing Node, Git, or a terminal, browser sandboxes remove every local setup step and publish a shareable preview URL immediately.",
        ],
        bullets: [
          "Zero-install browser prototyping for non-engineers and greenfield UI sketches.",
          "Instant hosted preview URLs for standard React + Tailwind + Supabase templates.",
        ],
      },
      {
        id: "graduating-to-verified-agentic-engineering",
        heading: "Graduating from prompt-and-pray sandboxes to verified multi-agent engineering",
        paragraphs: [
          "Hosted app builders hit a wall around 5,000 to 15,000 lines of code: unverified edits regress existing flows, credit packs drain on fix-the-fix loops, and custom native binaries or strict security boundaries cannot run inside the browser container.",
          "Exporting the repository to Git and running Claude Code, Codex CLI, and Antigravity locally under Vapor lets you enforce fast-check property tests, vlint visual journeys, and cross-vendor diff reviews while paying flat subscription rates.",
        ],
        codeBlock: {
          title: "Clone an exported prototype and run verified local agents",
          lang: "bash",
          code: `git clone git@github.com:org/exported-app.git && cd exported-app
printf '@AGENTS.md\\n' > CLAUDE.md
vapor login import --all
vapor claude`,
        },
      },
    ],
    faqs: [
      {
        question: "What is the difference between vibe coding and agentic engineering?",
        answer:
          "Vibe coding accepts LLM-generated code by eyeballing a live preview without reading diffs or enforcing invariants. Agentic engineering uses autonomous coding agents (Claude Code, Codex CLI, Antigravity) inside a disciplined verification harness of type systems, property-based tests, deterministic simulations, and adversarial cross-model reviews.",
      },
      {
        question: "How do I move a Lovable, Bolt, or v0 project into Claude Code and Codex?",
        answer:
          "Export or sync the project to a standard GitHub repository, clone it locally, add a concise AGENTS.md (<800 tokens) listing your build and test commands, and launch vapor claude or vapor codex inside an isolated git worktree.",
      },
    ],
    relatedToolSlug: "coding-agent-workstation-bootstrap",
    relatedDocSlug: "install-and-update-claude-code-codex-and-antigravity",
    relatedBlogSlug: "formal-verification-and-testing",
  },
  {
    ...navMeta("openclaw-vs-hermes-agent-vs-vapor"),
    eyebrow: "Always-on agents · Architectural comparison",
    summary:
      "OpenClaw is a self-hosted personal messaging gateway connecting WhatsApp, Telegram, Slack, Discord, and iMessage to ClawHub skills over API keys. Nous Research's Hermes Agent is a self-improving trajectory loop that synthesizes skills from past runs across SSH, Docker, and Modal sandboxes. Vapor sits above unmodified Claude Code, Codex CLI, and Antigravity binaries to run fuel-capped repository Missions across subsidized flat-rate coding subscriptions.",
    matrixHeaders: [
      "Dimension",
      "OpenClaw",
      "Nous Hermes Agent",
      "Vapor Missions & Forum",
    ],
    matrixRows: [
      [
        "Primary job",
        "24/7 personal messaging assistant across 15+ chat apps",
        "Self-improving agent loop for research, servers, and API models",
        "Multi-account repository engineering across vendor coding CLIs",
      ],
      [
        "Token billing model",
        "Pay-per-token API keys or routers (linear heartbeat spend)",
        "Nous Portal, OpenRouter, or custom OpenAI-compatible endpoints",
        "Pools flat-rate Claude Max, ChatGPT Pro, and AI Ultra logins",
      ],
      [
        "Memory & skills",
        "Markdown workspace notes + static ClawHub SKILL.md installs",
        "Autonomous skill synthesis from trajectories + SQLite FTS5 search",
        "Portable AGENTS.md + ClawHub/skills.sh skills + SQLite Forum decisions",
      ],
      [
        "Execution isolation",
        "Host shell daemon (optional Docker setup per user)",
        "Local, Docker, SSH, Singularity, Daytona, and Modal backends",
        "Git worktrees + vendor Seatbelt/Landlock + UUIDv5 WebKit profiles",
      ],
      [
        "Browser automation",
        "Chrome CDP or community browser skills",
        "Headless browser or MCP web tools",
        "Vapor Browser (7.3 MB macOS WebKit, --epoch refs, 120 Hz 2FA handoff)",
      ],
      [
        "Budget & human Q&A",
        "Provider API spend alerts + chat replies in Telegram/Slack",
        "Token usage tracking + Telegram/Discord/Slack/CLI gateway",
        "Cent-level fuel caps via Vapor Trail 0.2.0 + iPhone Forum answers",
      ],
    ],
    sections: [
      {
        id: "where-openclaw-and-hermes-differ",
        heading: "Where OpenClaw and Nous Hermes Agent each excel",
        paragraphs: [
          "OpenClaw optimizes for ambient reachability: one Node-based gateway on a Mac mini or Linux server keeps a persistent assistant inside WhatsApp, Telegram, Signal, Discord, Slack, and iMessage, backed by plain Markdown memory files and thousands of community SKILL.md packages on ClawHub.",
          "Hermes Agent, built by Nous Research (MIT), optimizes for compounding procedural memory and remote compute isolation. When Hermes completes a complex debugging or ML workflow, it extracts a reusable skill from its own trajectory, indexes past transcripts in SQLite FTS5, and dispatches shell steps into Docker, SSH, Daytona, or Modal containers.",
        ],
        bullets: [
          "Choose OpenClaw when you want one personal inbox assistant reachable from every consumer chat client.",
          "Choose Hermes Agent when you run open-weight or OpenRouter models and want automatic skill synthesis plus remote container backends.",
          "Install the vapor-browser ClawHub skill if you run OpenClaw or Hermes on macOS and want isolated WebKit sign-ins instead of personal Chrome attachment.",
        ],
      },
      {
        id: "why-vapor-missions-win-for-repos",
        heading: "Why repository engineering favors Vapor Missions over API gateways",
        paragraphs: [
          "Sustained multi-repository engineering burns tens of millions of cached input tokens per day. Running 100,000-token heartbeat turns over raw API keys forfeits the 10x to 58x subsidy built into $200 flat-rate coding plans (Claude Max, ChatGPT Pro, and Google AI Ultra), especially when 15-minute idle intervals expire 5-minute prompt caches.",
          "Vapor runs unmodified claude, codex, and agy binaries inside isolated Git worktrees, enforces per-pass fuel allowances priced in cents by Vapor Trail 0.2.0, prevents overlapping edits through Vapor Forum task claims, and rotates live to your healthiest backup subscription when a 5-hour bar hits.",
        ],
        codeBlock: {
          title: "mac-mini-stack.sh",
          lang: "bash",
          code: `# Share isolated WebKit profiles with OpenClaw/Hermes via ClawHub
npx clawhub@latest install vapor-browser

# Run fuel-budgeted coding passes across pooled flat-rate subscriptions
vapor pool import
vapor mission setup`,
        },
      },
    ],
    faqs: [
      {
        question: "What is the main architectural difference between Hermes Agent and OpenClaw?",
        answer:
          "OpenClaw is a messaging-centric personal gateway with static Markdown memory and ClawHub community skills across 15+ chat platforms. Nous Hermes Agent is a trajectory-learning harness with SQLite FTS5 session recall, closed-loop skill synthesis from completed tasks, and six execution backends including Docker, SSH, Daytona, and Modal.",
      },
      {
        question: "Can OpenClaw, Hermes Agent, and Vapor run on the same Mac mini?",
        answer:
          "Yes. Many engineers run OpenClaw or Hermes for chat triage and open-weight API workflows, install the vapor-browser skill from ClawHub so web automation stays inside isolated macOS WebKit profiles, and use Vapor Missions to run repository coding passes across pooled Claude Max, ChatGPT Pro, and AI Ultra subscriptions.",
      },
      {
        question: "How does Vapor cap runaway spend on autonomous background runs?",
        answer:
          "Every Vapor Mission defines an explicit fuel allowance in cents (1 fuel = $0.01 USD, measured locally by Vapor Trail 0.2.0 across four cache buckets) and pauses cleanly when its pass budget is spent or when it posts a blocking question to Vapor Forum.",
      },
    ],
    relatedToolSlug: "subscription-pool-planner",
    relatedDocSlug: "mac-mini-always-on-coding-agent-host",
    relatedBlogSlug: "always-on-agent-harnesses-market-map",
  },
  {
    ...navMeta("openclaw-vs-claude-code"),
    eyebrow: "Always-on agents · Harness comparison",
    summary:
      "OpenClaw runs an always-on personal assistant daemon across WhatsApp, Telegram, Discord, and Slack using pay-per-token API keys, while Claude Code (paired with Claude Code Channels or Claude Desktop Cowork) is Anthropic's repository-focused coding harness backed by subsidized Pro and Max plans. Wrapping Claude Code inside Vapor adds 24/7 Mission scheduling, multi-account quota rotation, and cross-vendor Codex and Antigravity failover.",
    matrixHeaders: [
      "Dimension",
      "OpenClaw",
      "Claude Code (+ Channels / Cowork)",
      "Claude Code + Codex in Vapor",
    ],
    matrixRows: [
      [
        "Core design target",
        "Always-on personal chat gateway & life/ops assistant",
        "Repository coding CLI, desktop folder Cowork, & webhook Channels",
        "Multi-subscription CLI supervisor, Missions, Forum, & WebKit browser",
      ],
      [
        "Cost on heavy coding",
        "Metered API billing ($50 to $500+/mo on frequent 100K+ turns)",
        "Flat-rate Pro ($20) or Max ($100/$200) up to $11,726/mo API value",
        "Pools multiple Claude, Codex, and Antigravity plans; rotates at 100%",
      ],
      [
        "Chat & mobile reach",
        "Native WhatsApp, Telegram, Signal, Slack, Discord, iMessage",
        "Claude Code Channels (Telegram/Discord/webhooks) into open session",
        "Vapor Pro Cloud Relay ($10/mo) + paired iPhone Forum Q&A",
      ],
      [
        "Security & sandboxing",
        "Long-lived daemon with broad tool & third-party skill surface",
        "Scoped .claude/settings.json permissions, Auto Mode, & hooks",
        "Preserves native CLI sandboxes + isolated UUIDv5 WebKit profiles",
      ],
      [
        "5-hour quota behavior",
        "No 5-hour bar on API keys, subject to API RPM/TPM & wallet spend",
        "Session halts until the 5-hour or weekly window resets",
        "Swaps stalled session live in the same terminal pane to backup login",
      ],
    ],
    sections: [
      {
        id: "openclaw-vs-claude-economics",
        heading: "API heartbeat billing versus flat-rate coding subscriptions",
        paragraphs: [
          "OpenClaw excels when short conversational turns arrive throughout the day over WhatsApp or Telegram. Pointing an API-billed daemon at deep monorepo refactors changes the math: multi-turn coding loops carry 80,000 to 200,000 tokens of repository context on every tool call.",
          "Claude Code runs directly against flat-rate Claude Pro and Max subscriptions where warm cache reads and subsidized 5-hour windows deliver multiples of their monthly fee. Claude Desktop Cowork extends similar agent loops to local document folders, while Claude Code Channels forwards Telegram or webhook events into an active terminal session.",
        ],
      },
      {
        id: "closing-the-always-on-gap-with-vapor",
        heading: "Adding always-on persistence and failover with Vapor",
        paragraphs: [
          "The main reason developers reach for OpenClaw over standalone Claude Code is persistence: standalone Claude Code stops when a 5-hour quota hits or when a single vendor experiences a 529 brownout.",
          "Running Claude Code under Vapor gives you standing background Missions with fuel budgets in cents, automatic in-place account rotation across multiple Claude and OpenAI Codex logins, and structured Forum questions you can answer from Vapor for Mac or a paired iPhone.",
        ],
        codeBlock: {
          title: "pooled-claude-mission.sh",
          lang: "bash",
          code: `vapor pool import
vapor claude                 # interactive session with live quota rotation
vapor mission setup          # standing background passes with a fuel budget`,
        },
      },
    ],
    faqs: [
      {
        question: "Should I use OpenClaw or Claude Code for software engineering?",
        answer:
          "Use Claude Code (standalone or pooled inside Vapor) for repository engineering, test execution, and pull-request workflows so you capture subsidized Pro/Max coding quotas and native diff tooling. Use OpenClaw when you want a multi-channel personal assistant across WhatsApp, Signal, Slack, and iMessage.",
      },
      {
        question: "How does Claude Cowork compare to OpenClaw?",
        answer:
          "Claude Cowork runs inside Anthropic's desktop app over explicit folder grants for knowledge-work and file tasks on a Claude subscription, avoiding self-hosted daemon hardening. OpenClaw is open-source (MIT), runs headless 24/7 on your own server, and connects to external chat apps and arbitrary model providers via API keys.",
      },
      {
        question: "Can OpenClaw use Vapor Browser on macOS?",
        answer:
          "Yes. Install the vapor-browser skill from ClawHub (npx clawhub@latest install vapor-browser) so OpenClaw drives named WKWebView profiles on 127.0.0.1:7846 without touching your personal Chrome cookies.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "claude-code-channels-and-webhook-triggers",
    relatedBlogSlug: "always-on-agent-harnesses-market-map",
  },
  {
    ...navMeta("codex-vs-cursor"),
    eyebrow: "IDE vs. terminal · Workflow comparison",
    summary:
      "Cursor embeds fast tab autocomplete, inline cmd+K edits, and visual multi-file Composer diffs inside a VS Code fork, while OpenAI Codex CLI runs as an open-source (Apache-2.0) terminal harness enforced by macOS Seatbelt and Linux Landlock sandboxes on subsidized ChatGPT Plus and Pro plans. Many engineers keep Cursor or Zed open for manual inspection while running parallel Codex CLI and Claude Code worktrees in Vapor.",
    matrixHeaders: [
      "Dimension",
      "OpenAI Codex CLI",
      "Cursor (IDE + Composer)",
      "Codex + Claude in Vapor",
    ],
    matrixRows: [
      [
        "Interface & footprint",
        "Lightweight Rust/TS terminal CLI & JSON-RPC app-server",
        "Full Electron VS Code fork with inline tab & Composer panes",
        "Any GPU terminal (Ghostty, Rex, tmux, SSH) + ⌘⇧V Mac menu bar",
      ],
      [
        "OS sandbox enforcement",
        "Kernel-enforced macOS Seatbelt & Linux Landlock policies",
        "Workspace command allowlists & optional cloud background VMs",
        "Preserves Codex kernel sandboxes across isolated Git worktrees",
      ],
      [
        "Pricing & $200 ceiling",
        "Included in ChatGPT Plus ($20) & Pro ($200, ~$3.5K-$4.5K API value)",
        "Pro ($20), Pro+ ($60), Ultra ($200) credit pool + overage billing",
        "Pools Codex, Claude Max, & AI Ultra logins; claims Codex resets",
      ],
      [
        "Tab autocomplete",
        "None (turn-based autonomous execution & diff review)",
        "Best-in-class sub-100ms multi-line tab prediction",
        "Pairs cleanly alongside lightweight Zed, Neovim, or Cursor editors",
      ],
      [
        "Parallel branch scaling",
        "Low RAM per CLI process across 4 to 8 Git worktrees",
        "Each open Electron window duplicates extension-host memory",
        "Tiles 2x2 Rex panes, tracks Forum claims, & rotates stalled panes",
      ],
    ],
    sections: [
      {
        id: "when-cursor-wins",
        heading: "When Cursor beats a terminal CLI",
        paragraphs: [
          "When you are actively typing code by hand, sculpting UI styling line by line, or stepping through an unfamiliar codebase with Visual Studio Code debuggers and LSP hovers, Cursor's low-latency tab completion and inline hunk accept/reject UI provide tighter visual feedback than any terminal loop.",
          "Cursor also lets you switch models mid-thread inside one GUI without managing separate provider accounts, up until your monthly included credit pool shifts to usage-based billing.",
        ],
      },
      {
        id: "when-codex-and-vapor-win",
        heading: "When OpenAI Codex CLI and Vapor outperform Cursor",
        paragraphs: [
          "Once tasks shift from keystroke assistance to autonomous feature delivery, bug reproduction, and test-suite verification across three or four concurrent Git worktrees, Codex CLI's kernel-level Seatbelt/Landlock sandboxing and tiny memory footprint shine.",
          "Running Codex CLI alongside Claude Code inside Vapor unlocks direct first-party ChatGPT Pro and Claude Max quota pools, automatic redemption of banked Codex resets over app-server JSON-RPC, and live in-place rotation when a five-hour limit arrives.",
        ],
        codeBlock: {
          title: "codex-worktree-in-vapor.sh",
          lang: "bash",
          code: `git worktree add ../repo-fix-sandbox -b fix/sandbox origin/main
cd ../repo-fix-sandbox
vapor codex   # launches on least-used Codex login & claims banked resets`,
        },
      },
    ],
    faqs: [
      {
        question: "Does ChatGPT Plus or Pro include OpenAI Codex CLI without extra API bills?",
        answer:
          "Yes. Signing in to Codex CLI with a ChatGPT Plus ($20/month) or ChatGPT Pro ($200/month) account draws against rolling 5-hour and weekly subscription quotas rather than per-token API billing, and supports banked quota resets that Vapor can redeem automatically.",
      },
      {
        question: "Can I use Cursor and OpenAI Codex CLI on the same repository?",
        answer:
          "Yes. Share one concise AGENTS.md at the repository root (read natively by both Cursor and Codex CLI), use Cursor for interactive editing and visual diff inspection, and dispatch parallel background worktrees through vapor codex and vapor claude.",
      },
      {
        question: "How does Codex CLI sandboxing compare to Cursor's auto-run mode?",
        answer:
          "Cursor's auto-run relies primarily on command allowlists or remote Linux containers for Background Agents, whereas Codex CLI enforces local filesystem write paths and network blocks at the OS kernel level via macOS Seatbelt and Linux Landlock.",
      },
    ],
    relatedToolSlug: "agent-sandbox-policy-builder",
    relatedDocSlug: "coding-agent-sandboxing-and-permissions",
    relatedBlogSlug: "rex-and-the-layer-above-the-harness",
  },
  {
    ...navMeta("antigravity-vs-cursor"),
    eyebrow: "IDE vs. terminal · Multi-agent comparison",
    summary:
      "Google Antigravity combines an agent-first IDE mission control view, structured plan and walkthrough artifacts, and the terminal agy CLI backed by Gemini 4 and Claude models on Google AI Pro and AI Ultra plans. Cursor focuses on fast inline tab prediction, Composer hunks, and model-agnostic IDE editing. Vapor pools Antigravity's agy CLI alongside Claude Code and Codex CLI so multi-agent teams are never bottlenecked on one vendor.",
    matrixHeaders: [
      "Dimension",
      "Google Antigravity (IDE + agy CLI)",
      "Cursor",
      "Antigravity + Claude + Codex in Vapor",
    ],
    matrixRows: [
      [
        "Core workflow model",
        "Manager view, structured plan artifacts, subagents, & agy CLI",
        "Editor-first tab completion, cmd+K inline edits, & Composer",
        "Cross-vendor CLI pooling, 2x2 Rex panes, Missions, & Vapor Forum",
      ],
      [
        "CLI & headless support",
        "First-party agy CLI with sandboxed run_command & SKILL.md skills",
        "Cursor Agent CLI + cloud background containers",
        "Wraps agy, claude, and codex across macOS and Linux SSH",
      ],
      [
        "Subscription tiers",
        "Free preview, Google AI Pro ($20), Google AI Ultra ($250, 20x)",
        "Hobby, Pro ($20), Pro+ ($60), Ultra ($200) credit tiers",
        "Combines AI Ultra, Claude Max, and ChatGPT Pro headroom",
      ],
      [
        "Browser verification",
        "Built-in browser subagent (Chrome-based) or Vapor Browser skill",
        "MCP browser servers or simple embedded preview",
        "Shared 7.3 MB macOS WebKit profiles across agy, claude, and codex",
      ],
      [
        "Cost & transcript audit",
        "JSONL transcripts in ~/.gemini/antigravity-cli/brain/",
        "Opaque credit burn dashboard in account settings",
        "Vapor Trail 0.2.0 prices agy, claude, & codex turns in cents locally",
      ],
    ],
    sections: [
      {
        id: "antigravity-artifacts-vs-cursor-inline",
        heading: "Antigravity's artifact-driven subagents versus Cursor's inline speed",
        paragraphs: [
          "Cursor grew out of speeding up the human programmer at the cursor position: multi-line tab prediction, quick inline rewrites, and side-by-side Composer diffs. If 70% of your day is spent writing code directly in an editor, Cursor feels immediately natural.",
          "Google Antigravity treats autonomous task delegation as the primary surface. Both the Antigravity IDE and the terminal agy CLI organize work around reviewable Markdown plan artifacts, parallel research subagents, and sandboxed command execution powered by long-context Gemini 4 models alongside third-party frontier models.",
        ],
      },
      {
        id: "pooling-agy-with-vapor",
        heading: "Running agy CLI alongside Claude Code and Codex in Vapor",
        paragraphs: [
          "Relying on any single IDE leaves you exposed to quota exhaustion and single-model blind spots during code review. Running agy inside Vapor lets you pair Antigravity's 1M-context Gemini 4 exploration with Claude Opus 5.5 architecture passes and Codex CLI's surgical test fixes.",
          "Vapor Trail 0.2.0 also indexes ~/.gemini/antigravity-cli transcripts alongside ~/.claude and ~/.codex, pricing every cached and uncached turn in cents with zero prompt text stored on disk.",
        ],
        codeBlock: {
          title: "pool-antigravity-vapor.sh",
          lang: "bash",
          code: `vapor pool import          # discovers claude, codex, and agy sign-ins
vapor agy                  # launch Antigravity CLI through Vapor
trail sync && trail status # price agy, claude, and codex logs in cents`,
        },
      },
    ],
    faqs: [
      {
        question: "What is the main difference between Google Antigravity and Cursor?",
        answer:
          "Cursor is an editor-centric IDE optimized around sub-100ms tab completions and inline Composer diffs, while Google Antigravity pairs a multi-agent Manager interface and structured plan/walkthrough artifacts with the standalone agy terminal CLI on Google AI Pro and AI Ultra plans.",
      },
      {
        question: "Does Antigravity have a terminal CLI like Claude Code and Codex?",
        answer:
          "Yes. Antigravity ships the agy CLI with sandboxed command execution, subagent delegation, conversation transcripts, and portable SKILL.md customization folders, which Vapor can launch and track alongside Claude Code and Codex CLI.",
      },
      {
        question: "Can Antigravity and Cursor share the same repository instructions?",
        answer:
          "Yes. Keep shared build, test, and style rules in a root AGENTS.md file under 800 tokens and place progressive-disclosure workflows in SKILL.md folders so Antigravity, Cursor, Claude Code, and Codex CLI follow identical project invariants.",
      },
    ],
    relatedToolSlug: "context-window-and-compaction-simulator",
    relatedDocSlug: "install-and-update-claude-code-codex-and-antigravity",
    relatedBlogSlug: "measuring-ai-subscription-subsidies",
  },
  {
    ...navMeta("aws-kiro-spec-driven-ide-vs-vapor"),
    eyebrow: "Verification & review · Spec-driven engineering",
    summary:
      "Amazon's AWS Kiro IDE structures AI coding around three generated Markdown files (requirements.md in EARS notation, design.md, and tasks.md) plus file-save agent hooks. While prose specs clarify intent before coding, Markdown checklists cannot prove absence of race conditions or state-machine deadlocks. Vapor pairs multi-vendor terminal agents with executable five-layer formal verification (TypeScript/Rust types, fast-check PBT, deterministic simulation, Lean 4, and TLA+) running in 40 seconds of CI.",
    matrixHeaders: [
      "Dimension",
      "AWS Kiro (IDE & CLI)",
      "Executable specs + Vapor stack",
    ],
    matrixRows: [
      [
        "Specification medium",
        "Generated Markdown prose (EARS requirements.md, design.md, tasks.md)",
        "Executable TLA+ models, Lean 4 proofs, fast-check PBTs, & vlint journeys",
      ],
      [
        "What catches a bug",
        "Human reading the Markdown spec or LLM file-save review hook",
        "Deterministic compiler, model checker, and 10,000-seed simulation",
      ],
      [
        "Runtime & editor lock-in",
        "Code OSS fork IDE + Kiro CLI tied to Kiro credit tiers",
        "Any editor or GPU terminal wrapping unmodified claude, codex, & agy",
      ],
      [
        "Spec drift risk",
        "High once hotfixes land outside the three-file Kiro ceremony",
        "Zero drift: CI fails in <40s whenever code diverges from the proof/PBT",
      ],
      [
        "Cross-model adversarial check",
        "Primarily Claude-backed Kiro agent inside one vendor pool",
        "Author on Claude Opus 5.5, adversarially review on Codex or Gemini 4",
      ],
    ],
    sections: [
      {
        id: "what-aws-kiro-gets-right",
        heading: "What AWS Kiro gets right about upfront planning",
        paragraphs: [
          "AWS Kiro rightly pushes back against blind prompt-and-pray coding. Translating a vague feature request into EARS (Easy Approach to Requirements Syntax) acceptance criteria, an explicit data-flow design, and ordered implementation tasks prevents many avoidable misunderstandings on greenfield CRUD features.",
          "Kiro's IDE hooks also automate routine chores when files change, such as refreshing documentation stubs or running unit tests on save.",
        ],
      },
      {
        id: "why-prose-specs-are-not-verification",
        heading: "Why Markdown specs drift while executable invariants compound",
        paragraphs: [
          "At seven or more agent commits an hour, three prose Markdown files per feature quickly turn into ceremony that humans skim and future commits silently invalidate. A prose paragraph saying 'sessions never double-claim a task or lose messages during relay reconnects' cannot explore interleavings.",
          "In the Vapor engineering stack, planning artifacts stay lightweight (Vapor Forum decisions, plan reviews, and concise AGENTS.md rules), while invariants live as machine-checked TLA+ state specifications, Lean 4 theorems, fast-check property suites, deterministic fault-injected simulations, and pinned vlint UI journeys.",
        ],
        codeBlock: {
          title: "verify-in-40s.sh",
          lang: "bash",
          code: `npm run typecheck          # Layer 1: strict static contracts
npm run test:pbt           # Layer 2: fast-check property invariants
npm run test:dst           # Layer 3: deterministic fault simulation
# Layer 4 & 5 in CI: TLA+ Apalache/TLC model checking & Lean 4 oracle proofs`,
        },
      },
    ],
    faqs: [
      {
        question: "What is AWS Kiro and how is it priced?",
        answer:
          "AWS Kiro is Amazon's agentic IDE (built on Code OSS) and companion CLI built around spec-driven development (EARS requirements, design docs, and task lists) and automated agent hooks, billed via monthly Kiro Pro, Pro+, and Power credit tiers.",
      },
      {
        question: "Can I do spec-driven development in Claude Code, Codex, and Vapor without Kiro?",
        answer:
          "Yes. Portable SKILL.md files and plan-mode workflows generate EARS requirements and task checklists in any repository, and pairing them with fast-check property tests, deterministic simulations, and cross-vendor agent review in Vapor enforces those specs mechanically on every PR.",
      },
      {
        question: "When is AWS Kiro a better fit than terminal agents?",
        answer:
          "Kiro fits enterprise teams standardized on AWS IAM Identity Center who want an opinionated VS Code fork guiding junior and mid-level developers through a uniform requirements-design-tasks document template.",
      },
    ],
    relatedToolSlug: "agents-md-token-auditor",
    relatedDocSlug: "structured-agent-skills-and-tdd-workflows",
    relatedBlogSlug: "formal-verification-and-testing",
  },
  {
    ...navMeta("claude-code-ui-wrappers-vs-vapor"),
    eyebrow: "IDE vs. terminal · Desktop & GUI orchestration",
    summary:
      "Standard Claude web/desktop chat cannot directly edit local Git worktrees or run test suites, which led developers to adopt third-party web and Electron wrappers ('Claude Code UI' dashboards) around the claude CLI. While browser wrappers render markdown chats nicely, they struggle with interactive TUI prompts, multi-vendor Codex and Antigravity sessions, and 5-hour quota stops. Vapor for Mac pairs native 120 Hz AppKit menus (⌘⇧V / ⌘O) and 2x2 GPU terminal panes with live subscription rotation.",
    matrixHeaders: [
      "Dimension",
      "Claude chat (web / desktop)",
      "Community Claude Code UI wrappers",
      "Vapor for Mac + Rex / Ghostty",
    ],
    matrixRows: [
      [
        "Local repo & shell execution",
        "Sandboxed cloud artifacts or limited Cowork folder grants",
        "Spawns local claude -p or SDK subprocesses behind a local web server",
        "Native PTY execution in Rex, Ghostty, iTerm2, tmux, or SSH",
      ],
      [
        "Multi-vendor support",
        "Anthropic models only",
        "Usually Claude-only (breaks when Anthropic hits 529 or 5h cap)",
        "Pools Claude Code, OpenAI Codex CLI, and Google Antigravity",
      ],
      [
        "5-hour quota exhaustion",
        "Blocks thread until window resets",
        "Subprocess exits or stalls with rate-limit error",
        "Swaps session live in the same pane to healthiest backup account",
      ],
      [
        "Mobile remote access",
        "Claude iOS app (cloud chat only, not your local Git branch)",
        "Requires exposing a local Node/Vite web port over VPN/tunnel",
        "Outbound-only Cloud Relay ($10/mo Pro) + paired iPhone Forum Q&A",
      ],
      [
        "UI overhead & latency",
        "Browser tab / Electron wrapper",
        "Extra localhost Node server + browser DOM re-rendering",
        "Native Apple silicon menu bar app + 120 Hz GPU terminal rendering",
      ],
    ],
    sections: [
      {
        id: "claude-vs-claude-code",
        heading: "Claude vs. Claude Code: chat assistant versus repository harness",
        paragraphs: [
          "Standard Claude (claude.ai and the chat tab of Claude Desktop) runs in Anthropic's cloud without direct access to your local compiler toolchain, Git worktrees, SSH keys, or localhost dev servers. Claude Code runs locally on your workstation inside your repository, reading files, executing tests, and committing verified diffs against the same Pro or Max subscription.",
          "Community 'Claude Code UI' projects wrap that CLI in a localhost React dashboard so developers can browse sessions in a browser or on a phone over Tailscale. The trade-off is losing raw PTY responsiveness, interactive diff/permission prompts, and cross-vendor resilience.",
        ],
      },
      {
        id: "native-mac-dispatch-with-vapor",
        heading: "Native macOS control without wrapping the PTY in a browser",
        paragraphs: [
          "Vapor for Mac gives you visual multi-session control without sacrificing a real terminal. Press ⌘⇧V from any window to dispatch a task, open the ⌘O session manager to watch 5-hour and weekly quota meters alongside calibrated Vapor Trail runway estimates, and tile 2x2 live panes in Superlogical Rex.",
          "When you step away from your desk, Vapor Pro's outbound-only Cloud Relay lets a paired iPhone check Mission fuel balances and answer blocking Forum questions without opening inbound ports on your workstation.",
        ],
        codeBlock: {
          title: "vapor-mac-and-tui.sh",
          lang: "bash",
          code: `curl -fsSL https://github.com/vaportown/vapor-mac/releases/latest/download/install.sh | sh
vapor daemon install && vapor pool import
vapor   # full-screen TUI dashboard, or press Cmd+Shift+V in Vapor.app`,
        },
      },
    ],
    faqs: [
      {
        question: "What is the difference between Claude and Claude Code?",
        answer:
          "Claude (claude.ai) is a cloud chat interface for writing, analysis, and isolated code snippets, whereas Claude Code is an agentic command-line harness that operates directly inside your local Git repository, runs build and test suites, delegates to subagents, and opens pull requests using your Claude Pro or Max subscription.",
      },
      {
        question: "Do I need a third-party Claude Code UI to manage multiple parallel agents?",
        answer:
          "No. Vapor provides both a native Apple silicon macOS app (⌘⇧V quick dispatch, ⌘O session window, live quota meters, and 2x2 Rex pane tiling) and a cross-platform full-screen terminal dashboard (vapor tui) that manages Claude Code, Codex CLI, and Antigravity together.",
      },
      {
        question: "How do I monitor or unblock local coding agents from my phone safely?",
        answer:
          "Instead of exposing a localhost Claude Code web UI port to the network, run Vapor Missions locally and connect over Vapor Pro's outbound-only Cloud Relay ($10/month) so you can inspect progress and answer Forum questions from a paired iPhone.",
      },
    ],
    relatedToolSlug: "routing-toml-simulator",
    relatedDocSlug: "mac-app",
    relatedBlogSlug: "rex-and-the-layer-above-the-harness",
  },
  {
    ...navMeta("playwright-tohavescreenshot-vs-visual-linting"),
    eyebrow: "UI verification · Playwright visual testing",
    summary:
      "Playwright's built-in toHaveScreenshot() compares rendered PNGs against committed golden baselines, while @axe-core/playwright audits static DOM accessibility roles. Deterministic visual linting with vlint (MIT) inspects Chromium's real post-cascade boxes, scroll-stepped hit targets, vertical gutters, full-bleed edges, and two-picture painted WCAG contrast on the first run with zero stored baseline screenshots and zero macOS-versus-Linux font flake.",
    matrixHeaders: [
      "Dimension",
      "Playwright toHaveScreenshot()",
      "@axe-core/playwright",
      "vlint visual linter (MIT)",
    ],
    matrixRows: [
      [
        "Oracle & detection method",
        "Pixel-by-pixel PNG diff against committed baseline images",
        "DOM & computed CSS rules (ARIA, labels, solid-color contrast)",
        "Deterministic layout, gutter, sliver, hit-test, and painted pixel rules",
      ],
      [
        "Catches first-run bugs on new UI",
        "No (a brand-new broken screen becomes its own golden baseline)",
        "ARIA & simple solid-color contrast only; misses overflow and clipping",
        "Yes (flags overflow, clipping, overlap, uneven gutters, and low contrast immediately)",
      ],
      [
        "Cross-OS font rendering flake",
        "High between macOS CoreText and Linux FreeType CI containers",
        "Zero (inspects DOM attributes and CSS values)",
        "Zero (measures layout geometry and painted pixel luminance, not raw font hinting)",
      ],
      [
        "Contrast over gradients, photos & WebGL",
        "Not checked",
        "Marks gradients, photos, and canvas backgrounds as incomplete",
        "Two-picture painted WCAG AA check (4.5:1 normal, 3:1 large) over any surface",
      ],
      [
        "Network isolation & state setup",
        "Manual page.route() mocks; unmocked calls can hit live hosts",
        "Requires separate test harness setup",
        "Fail-closed closed-world sandbox per state; flags unmocked origins as outside",
      ],
      [
        "Coding agent repair loop",
        "Agent sees a red pixel diff PNG and guesses which CSS rule broke",
        "Structured JSON for ARIA violations only",
        "One plain-English sentence naming exact element, selector, and pixel delta",
      ],
    ],
    sections: [
      {
        id: "why-tohavescreenshot-flakes",
        heading: "Why Playwright toHaveScreenshot() breaks across local dev and Linux CI",
        paragraphs: [
          "Playwright's expect(page).toHaveScreenshot() is fast to drop into an existing test suite, but its golden PNGs encode OS-specific subpixel font hinting, scrollbar chrome, and GPU compositing. Snapshots generated on an Apple silicon Mac routinely fail inside Linux Docker CI with 1% to 3% pixel diffs, forcing teams to either run Docker locally just to update snapshots or raise maxDiffPixelRatio until real regressions slip through.",
          "Even more importantly, pixel diffing only detects change from a prior approved image. When a coding agent builds a new pricing card, responsive drawer, or footer bar from scratch, there is no baseline to compare against, so clipped buttons, 20px non-collapsing doubled gutters, and faint text are written straight into the new golden file.",
        ],
      },
      {
        id: "why-axe-core-alone-misses-layout",
        heading: "Where @axe-core/playwright stops and visual linting begins",
        paragraphs: [
          "axe-core excels at semantic accessibility: missing form labels, broken landmark hierarchy, invalid ARIA attributes, and contrast on flat solid background colors. It intentionally does not judge visual layout geometry, and it marks text sitting over CSS gradients, hero photographs, translucent scrims, or WebGL canvases as incomplete.",
          "vlint complements axe-core by inspecting what Chromium actually laid out and painted: horizontal page overflow (page-scroll), overflow: hidden clipping (cut-off), colliding text runs (overlap), sticky headers covering buttons halfway down a scrolled page (covered), uneven vertical gutters across grid/flex boundaries (uneven-gutter), stray bottom slivers on full-bleed sections (edge-sliver), and two-picture painted WCAG AA contrast.",
        ],
        bullets: [
          "Keep @axe-core/playwright for full WCAG semantic ARIA, keyboard order, and form-role audits.",
          "Keep toHaveScreenshot() only for frozen design-system primitives where any 1px aesthetic shift must be human-reviewed.",
          "Run vlint check on every app pull request to catch first-run CSS layout, responsive overflow, and painted contrast bugs without maintaining baseline PNGs.",
        ],
      },
      {
        id: "drop-in-playwright-workflow",
        heading: "Running vlint alongside an existing Playwright suite",
        paragraphs: [
          "Because vlint builds on playwright-core and reuses Playwright's installed Chromium binary, teams already running Playwright tests can add zero-baseline visual linting in two minutes without signing up for a hosted SaaS dashboard or committing binary snapshot folders to Git.",
        ],
        codeBlock: {
          title: "Lint any running Playwright dev or preview server with zero baselines",
          lang: "bash",
          code: `npm install -D ${VLINT_RELEASE} playwright-core
npx playwright-core install chromium
npx vlint look http://127.0.0.1:4173/ --at desktop,phone
npx vlint snap && npx vlint diff   # plain-English structural diff during CSS refactors`,
        },
      },
    ],
    faqs: [
      {
        question: "Does vlint replace Playwright end-to-end functional tests?",
        answer:
          "No. Keep Playwright for multi-step functional assertions and business logic. Pair it with vlint look and vlint check so every route and visual-risk state (empty, loading, overflowing, dark mode, 390px phone) is checked deterministically for CSS layout and painted contrast regressions with zero golden PNGs.",
      },
      {
        question: "How does vlint avoid false alarms on valid CSS patterns like text-overflow: ellipsis?",
        answer:
          "Every rule in vlint is gated against a tricky.html fixture containing deliberate ellipses, multi-line clamps, horizontal scrollers, off-screen drawers, wide section breaks, and inset cards. Rules prefer silence over guessing so coding agents never receive noisy false positives.",
      },
      {
        question: "Can I still see what changed visually during a big CSS refactor without golden PNGs?",
        answer:
          "Yes. Run vlint snap before editing and vlint diff afterward to print exact structural deltas (elements that moved, resized, appeared, disappeared, or triggered new findings) without committing PNG snapshots to Git.",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "vapor-browser",
    relatedBlogSlug: "visual-linting-without-screenshots",
  },
  {
    ...navMeta("applitools-percy-chromatic-alternatives"),
    eyebrow: "UI verification · Visual regression testing tools",
    summary:
      "Hosted visual regression platforms (Applitools Eyes, BrowserStack Percy, Chromatic) and open-core screenshot-diff tools (Argos CI, Lost Pixel) bill per snapshot or require human baseline approval queues on every PR. Open-source visual linting with vlint (MIT) runs locally in headless Chromium with zero per-snapshot billing and zero baseline images, catching objective layout, gutter, hit-test, and painted WCAG contrast bugs automatically.",
    matrixHeaders: [
      "Dimension",
      "Applitools Eyes / Percy / Chromatic",
      "Argos CI / Lost Pixel",
      "vlint visual linter (MIT)",
    ],
    matrixRows: [
      [
        "Pricing & hosting model",
        "Per-screenshot or per-seat SaaS subscription (hosted diff review)",
        "Open-core OSS runner + hosted GitHub PR diff dashboard",
        "100% open-source MIT CLI; runs locally and in your own GitHub Actions",
      ],
      [
        "Baseline images required",
        "Yes (every screen, theme, and viewport needs an approved baseline)",
        "Yes (branch-based PNG baseline storage and approval)",
        "None (measures rendered Chromium geometry & painted pixels directly)",
      ],
      [
        "First-run bug detection",
        "No (initial capture has no baseline to diff against)",
        "No (flags changes against main branch baseline only)",
        "Yes (catches overflow, clipping, uneven gutters, covered controls, WCAG contrast on commit 1)",
      ],
      [
        "PR approval bottleneck",
        "Requires human reviewer clicking Approve in external web dashboard",
        "Requires human visual diff approval on intentional copy/layout edits",
        "Fully automated exit 0/1 CI gate with plain-English diagnostic lines",
      ],
      [
        "Cross-browser Storybook matrix",
        "Strong (Safari, Firefox, Chrome, Edge cloud rendering grids)",
        "Good for Storybook & Playwright screenshot uploads",
        "Focused on deterministic Chromium web QA + native macOS vlint walk journeys",
      ],
      [
        "Fit for autonomous coding agents",
        "Low (external SaaS dashboard blocks unsupervised agent repair loops)",
        "Medium (agent still cannot approve intentional pixel shifts alone)",
        "Built for agents (bundled skill, deterministic text findings, closed-world mocks)",
      ],
    ],
    sections: [
      {
        id: "hosted-visual-diff-tradeoffs",
        heading: "Why teams look for Applitools, Percy, and Chromatic alternatives",
        paragraphs: [
          "Commercial visual regression platforms were built for an earlier release cadence where a team shipped a few UI pull requests per week and a QA engineer reviewed a hosted dashboard of highlighted PNG diffs. Under high-velocity agentic development, per-snapshot billing scales linearly with every commit and viewport matrix, while human review queues turn into a merge bottleneck.",
          "Open-core tools such as Argos CI and Lost Pixel solve vendor lock-in and bring cleaner GitHub PR integrations for Storybook and Playwright screenshots, but they still share the structural limit of bitmap diffing: they measure whether pixels changed, not whether the rendered page is actually broken.",
        ],
      },
      {
        id: "visual-linting-vs-screenshot-platforms",
        heading: "Choosing between deterministic visual linting and screenshot diff platforms",
        paragraphs: [
          "Think of visual linting the same way you think of TypeScript or ESLint: an objective, zero-baseline gate that runs on every local edit and pull request without human sign-off. Whenever a pull request introduces horizontal overflow on a 390px phone, clips a heading inside overflow: hidden, doubles a vertical gutter across a CSS grid boundary, leaves a 10px sliver under a full-bleed canvas, covers a button under a sticky header, or drops text contrast below WCAG AA, vlint exits 1 with the exact selector and measurement.",
        ],
        bullets: [
          "Use vlint (MIT) as your default zero-cost CI gate and coding-agent self-check across every app route, empty state, error state, and responsive viewport.",
          "Use Chromatic or Percy if you maintain a multi-team Storybook design system that specifically requires human designer sign-off on cross-engine Safari/Firefox/Chrome aesthetics.",
          "Use Argos CI or Lost Pixel if you want open-core hosted screenshot history alongside Playwright or Storybook without enterprise Applitools seat pricing.",
        ],
      },
      {
        id: "ci-migration-quickstart",
        heading: "Adding a zero-baseline vlint check gate in GitHub Actions",
        paragraphs: [
          "Migrating your PR visual gate from paid screenshot diffing to deterministic visual linting takes one config file and one CI step, with no external API tokens, no cloud upload of pre-release UI screenshots, and zero monthly snapshot quotas.",
        ],
        codeBlock: {
          title: "Zero-baseline GitHub Actions visual lint gate with vlint",
          lang: "yaml",
          code: `- run: npm ci
- run: npx playwright-core install --with-deps chromium
- run: npx vlint check`,
        },
      },
    ],
    faqs: [
      {
        question: "Is vlint completely free and open source for commercial repositories?",
        answer:
          "Yes. vlint is MIT-licensed, runs locally on macOS and Linux CI runners with zero external services, and never uploads screenshots or page DOMs to a third-party SaaS.",
      },
      {
        question: "How is vlint different from Applitools Visual AI?",
        answer:
          "Applitools Visual AI uses proprietary cloud computer-vision models to compare a new screenshot against a stored baseline screenshot. vlint runs zero AI models, stores zero baseline images, and measures Chromium's actual layout tree, scroll-stepped hit targets, and painted background pixels deterministically.",
      },
      {
        question: "Can I pair vlint with Storybook, Argos CI, or Chromatic?",
        answer:
          "Yes. Many teams run vlint check on every full-app pull request to block objective layout, responsive, and WCAG contrast bugs automatically, while keeping Storybook screenshot diffs only on core design-system token packages.",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "vapor-browser",
    relatedBlogSlug: "visual-linting-without-screenshots",
  },
  {
    ...navMeta("gemini-cli-vs-claude-code-and-codex"),
    eyebrow: "Coding harnesses · Gemini CLI vs. Antigravity vs. Claude & Codex",
    summary:
      "Google ships two terminal-capable agent harnesses: open-source Gemini CLI (Apache-2.0, npm @google/gemini-cli) and Google Antigravity (agy CLI + desktop IDE backed by Google AI Pro and AI Ultra subscriptions). Teams frequently run Gemini CLI or Antigravity for 1M-context repo reconnaissance alongside Claude Code and Codex CLI inside a shared Vapor subscription pool.",
    matrixHeaders: [
      "Dimension",
      "Gemini CLI (@google/gemini-cli)",
      "Google Antigravity (agy)",
      "Claude Code + Codex in Vapor",
    ],
    matrixRows: [
      [
        "License & binary",
        "Apache-2.0 open-source Node CLI",
        "Official Google agentic CLI & IDE",
        "Native vendor CLIs orchestrated by Vapor",
      ],
      [
        "Primary models",
        "Gemini 3.1 Pro & Flash (1M window)",
        "Gemini 3.1 Pro + Claude pool models",
        "Claude Opus 5.5, GPT-6.2 Sol, Gemini 3.1 Pro",
      ],
      [
        "Subscription & free tier",
        "Generous Google sign-in free tier + API key",
        "Google AI Pro ($20) & AI Ultra ($250)",
        "Pool $20 to $250 plans across all 3 vendors",
      ],
      [
        "Instruction files",
        "GEMINI.md or configured AGENTS.md",
        "AGENTS.md + .gemini/skills/*/SKILL.md",
        "One root AGENTS.md + @AGENTS.md bridge",
      ],
      [
        "Quota limit recovery",
        "Falls back to Flash or paid Vertex/AI Studio key",
        "Per-login AI Pro / AI Ultra rolling quota",
        "Live in-place rotation in the same terminal pane",
      ],
    ],
    sections: [
      {
        id: "gemini-cli-vs-antigravity",
        heading: "How Gemini CLI differs from Google Antigravity",
        paragraphs: [
          "Gemini CLI (@google/gemini-cli) is Google's open-source terminal agent focused on Gemini 3.1 Pro and Gemini 3.1 Flash with a 1,000,000-token context window, built-in Google Search grounding, and a generous free personal Google login tier.",
          "Google Antigravity (invoked via agy in the terminal or the Antigravity desktop environment) adds structured subagent execution, verification artifacts, isolated sandboxes, and access to Google AI Ultra 20x model quotas ($3,477 to $10,436/month in published API-equivalent throughput).",
        ],
      },
      {
        id: "1m-context-reconnaissance-and-pooling",
        heading: "Combining 1M-token Gemini sweeps with Claude and Codex edits",
        paragraphs: [
          "Because Gemini 3.1 Pro holds up to 1,000,000 tokens in a single window while charging $0.20/1M on cache reads below the 200K cliff, it excels at whole-monorepo dependency mapping, large log triage, and multimodal UI verification.",
          "Rather than choosing one vendor CLI, Vapor lets you run Gemini/Antigravity alongside Claude Code and OpenAI Codex CLI in 2x2 Superlogical Rex panes, sharing one portable AGENTS.md and rotating stalled sessions in place when a 5-hour or weekly quota bar fills.",
        ],
        codeBlock: {
          title: "bridge-gemini-claude-codex.sh",
          lang: "bash",
          code: `# Keep one canonical AGENTS.md for Codex CLI & Antigravity, bridged to Claude & Gemini CLI:
printf '@AGENTS.md\\n' > CLAUDE.md
ln -s AGENTS.md GEMINI.md

# Pool Claude, Codex, and Antigravity logins locally:
vapor pool import
vapor agy`,
        },
      },
    ],
    faqs: [
      {
        question: "Is Google Gemini CLI free to use in the terminal?",
        answer:
          "Yes. Signing into @google/gemini-cli with a personal Google login grants a daily free-tier request allowance against Gemini models, while production workloads can attach a Gemini API key, Vertex AI project, or switch to Google Antigravity on an AI Pro ($20/month) or AI Ultra ($250/month) plan.",
      },
      {
        question: "Can Gemini CLI, Claude Code, and Codex CLI share one instruction file?",
        answer:
          "Yes. Author your build, test, and repository rules once in AGENTS.md (read natively by Codex CLI and Antigravity), write @AGENTS.md inside CLAUDE.md for Claude Code, and either symlink GEMINI.md -> AGENTS.md or set contextFileName to AGENTS.md in .gemini/settings.json.",
      },
      {
        question: "Which terminal coding harness has the lowest cache-read cost?",
        answer:
          "At published models.dev rates, Gemini 3.1 Flash ($0.05/1M cache reads), GPT-6.2 Sol ($0.175/1M cache reads), and Gemini 3.1 Pro ($0.20/1M cache reads below 200K) undercut Claude Opus 5.5 ($0.50/1M cache reads), though flat-rate $100 to $250 subscriptions subsidize all four heavily.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "portable-agents-md-and-claude-md",
    relatedBlogSlug: "measuring-ai-subscription-subsidies",
  },
  {
    ...navMeta("forgejo-vs-gitea"),
    eyebrow: "Git forges · Governance & automation comparison",
    summary:
      "Forgejo is a community-governed hard fork of Gitea stewarded by non-profit Codeberg e.V. under GPLv3+, while Gitea is maintained by for-profit Gitea Ltd. under MIT with commercial Enterprise add-ons. Both expose Gitea-compatible /api/v1 endpoints and GitHub-style Actions runners, and Vapor's 10-forge PR shepherd (vapor prs and vapor land) drives both through one shared forgejo adapter with head-commit SHA pinning.",
    matrixHeaders: [
      "Dimension",
      "Forgejo",
      "Gitea",
      "Vapor PR automation (both)",
    ],
    matrixRows: [
      [
        "Governance & stewardship",
        "Codeberg e.V. (German non-profit) + community steering",
        "Gitea Ltd. (for-profit company founded by core maintainers)",
        "Independent FSL-1.1-MIT client; zero vendor lock-in",
      ],
      [
        "Software license",
        "GPLv3+ (from Forgejo v9.0 onward; MIT for earlier releases)",
        "MIT for core; commercial license for Gitea Enterprise tiers",
        "FSL-1.1-MIT (converts to MIT after two years)",
      ],
      [
        "Release cadence & fork status",
        "Hard fork (Feb 2024); quarterly releases + 1-year LTS branches",
        "Independent upstream releases; Gitea Cloud & Enterprise editions",
        "Supports Codeberg, self-hosted Forgejo, Gitea, and Gogs",
      ],
      [
        "REST API compatibility",
        "/api/v1 (Gitea-compatible plus Forgejo-specific extensions)",
        "/api/v1 (upstream Gitea REST API)",
        "Shared forgejo adapter with FORGEJO_TOKEN or GITEA_TOKEN",
      ],
      [
        "CI / Actions runner",
        "forgejo-runner (Forgejo Actions, compatible workflow YAML)",
        "act_runner (Gitea Actions, GitHub Actions YAML subset)",
        "vapor land watches commit statuses and squash-merges on green",
      ],
      [
        "Federation & flagship host",
        "Active ForgeFed / ActivityPub roadmap; powers codeberg.org",
        "Limited federation priority; powers gitea.com SaaS",
        "Auto-detects codeberg.org and allowlisted self-hosted domains",
      ],
    ],
    sections: [
      {
        id: "governance-and-license-split",
        heading: "Governance and license divergence after the 2024 hard fork",
        paragraphs: [
          "Forgejo began in late 2022 as a community-governed soft fork of Gitea after Gitea Ltd. incorporated and transferred Gitea trademarks and domains to the for-profit entity. In February 2024, Forgejo transitioned to a hard fork under Codeberg e.V. (a registered German non-profit association) and moved new versions (v9.0+) from MIT to GPLv3+ to prevent closed-source proprietary re-licensing.",
          "Gitea remains permissively licensed under MIT for its core binary while offering paid Gitea Enterprise features (such as advanced compliance, support SLAs, and hosted Cloud tiers) through Gitea Ltd. Engineering teams pick Forgejo when non-profit governance, copyleft guarantees, and zero paywalled features matter; teams pick Gitea when an MIT license for proprietary forks or a commercial vendor SLA is required.",
        ],
        bullets: [
          "Forgejo powers Codeberg.org (one of the largest free-software Git hosts) and ships predictable quarterly releases alongside Long-Term Support (LTS) branches.",
          "Gitea maintains commercial enterprise support contracts, official Docker images, and hosted SaaS at gitea.com.",
          "Database migrations from older Gitea versions to Forgejo are supported up to matching schema checkpoints, though the two schemas diverge further with every major release.",
        ],
      },
      {
        id: "api-and-actions-parity",
        heading: "REST /api/v1 compatibility and Actions runner parity",
        paragraphs: [
          "Both forges preserve the /api/v1/repos/{owner}/{repo}/pulls REST API, personal access token authentication, and commit-status reporting, so CLI tools and CI integrations built for Gitea usually work against Forgejo with zero path changes.",
          "For built-in CI, both projects run GitHub-Actions-style YAML workflows under .forgejo/workflows/ or .gitea/workflows/ (and .github/workflows/ fallback) using Go runner binaries derived from nektos/act: forgejo-runner on Forgejo and act_runner on Gitea. Forgejo Actions adds security hardening around untrusted pull-request triggers and runner isolation, while Gitea Actions tracks upstream act_runner compatibility.",
        ],
        bullets: [
          "Both expose commit status checks and pull-request merge endpoints accepting an exact head_commit_id guard.",
          "Public repositories on Codeberg and self-hosted Forgejo or Gitea instances can be inspected over /api/v1 without a token; write operations and private repos require FORGEJO_TOKEN or GITEA_TOKEN.",
          "Keep self-hosted Forgejo/Gitea domains explicitly allowlisted via VAPOR_FORGE_HOSTS so ambient tokens never leave approved hosts.",
        ],
      },
      {
        id: "vapor-multi-forge-shepherd",
        heading: "Driving Forgejo, Gitea, and Codeberg PRs with Vapor",
        paragraphs: [
          "Vapor's 10-forge PR engine handles Forgejo, Gitea, Gogs, and Codeberg through one shared forgejo adapter inside vapord. Both vapor land (short-lived CI landing up to 24 hours) and vapor prs (durable multi-day PR shepherding with SQLite revival packets) auto-detect codeberg.org URLs and self-hosted /pulls/<n> paths, check commit statuses, and pin head_commit_id when squash-merging so a late push never lands unverified code.",
        ],
        codeBlock: {
          title: "Track and land Forgejo, Codeberg, and self-hosted Gitea pull requests",
          lang: "bash",
          code: `# Allowlist your self-hosted Forgejo or Gitea domain for ambient token auth
export VAPOR_FORGE_HOSTS="git.internal.example"
export FORGEJO_TOKEN="..."   # or GITEA_TOKEN

# Track an upstream Codeberg PR with an automatic post-merge follow-up
vapor prs track https://codeberg.org/forgejo/forgejo/pulls/5120 \\
  --external \\
  --followup-repo acme/infra \\
  --followup-goal "Upgrade Forgejo Helm chart once upstream fix releases"

# Watch CI checks on a self-hosted Gitea/Forgejo PR and squash-merge on green
vapor land https://git.internal.example/platform/api/pulls/84`,
        },
      },
    ],
    faqs: [
      {
        question: "Should a new self-hosted team choose Forgejo or Gitea?",
        answer:
          "Choose Forgejo if you want non-profit Codeberg e.V. governance, GPLv3+ licensing with no commercial feature gating, LTS branches, and active ForgeFed federation work. Choose Gitea if your organization requires a permissive MIT core license for proprietary modifications or wants a commercial support contract from Gitea Ltd.",
      },
      {
        question: "Are Forgejo and Gitea APIs still compatible?",
        answer:
          "Yes for core repository, pull-request, issue, and commit-status workflows under /api/v1. Newer Forgejo-specific features (such as quota management and ForgeFed endpoints) and newer Gitea Enterprise endpoints diverge, so standard Git and PR automation tools work across both while admin scripts should target one forge.",
      },
      {
        question: "How does Vapor support both Forgejo and Gitea in coding agent workflows?",
        answer:
          "Vapor's Rust multi-forge core routes Forgejo, Gitea, Gogs, and Codeberg through one forgejo adapter supporting FORGEJO_TOKEN and GITEA_TOKEN, DNS-validated SSRF checks, host-scoped tokens via VAPOR_FORGE_HOSTS, commit-status polling, head_commit_id pinned squash merges in vapor land, and multi-day revival packets in vapor prs.",
      },
    ],
    relatedToolSlug: "routing-toml-simulator",
    relatedDocSlug: "git-worktrees-for-coding-agents",
    relatedBlogSlug: "multi-forge-pr-shepherd-and-btw-messaging",
  },
  {
    ...navMeta("aws-codecommit-alternatives"),
    eyebrow: "Git forges · Migration & multi-forge comparison",
    summary:
      "AWS closed CodeCommit to new AWS customers in July 2024 while continuing to support existing customers, prompting engineering teams to evaluate GitHub, GitLab, Forgejo, Gerrit, and SourceHut. Because Vapor's 10-forge PR shepherd supports AWS CodeCommit via the aws CLI alongside all five replacement forges, coding agents can keep landing and tracking pull requests across both old and new repositories during a phased migration.",
    matrixHeaders: [
      "Dimension",
      "AWS CodeCommit (existing)",
      "GitHub / Enterprise",
      "GitLab (Cloud / Self-Managed)",
      "Forgejo (Self-Hosted)",
      "Gerrit & SourceHut",
    ],
    matrixRows: [
      [
        "Availability & hosting",
        "Existing AWS customers only (closed to new signups July 2024)",
        "SaaS (github.com) or self-hosted GitHub Enterprise Server",
        "SaaS (gitlab.com) or self-managed inside your own AWS VPC",
        "Single Go binary on EC2/EKS/RDS inside your private AWS VPC",
        "Self-hosted JVM (Gerrit) or sr.ht / custom mailing-list forge",
      ],
      [
        "AWS IAM & CodeBuild integration",
        "Native IAM SigV4 Git credentials & direct CodePipeline trigger",
        "AWS CodeConnections (OIDC / GitHub App) + OIDC role assume",
        "AWS CodeConnections + GitLab Runner IAM roles on EC2/EKS",
        "Webhooks + forgejo-runner on EC2/EKS with IAM instance profiles",
        "Custom webhooks, Zuul/Jenkins, or sr.ht builds with AWS OIDC",
      ],
      [
        "Review & merge model",
        "Pull requests + IAM approval rule templates (no built-in CI UI)",
        "Pull requests, Actions, native auto-merge, code owners",
        "Merge requests, nested subgroups, Merge When Pipeline Succeeds",
        "Pull requests, Forgejo Actions, zero per-seat SaaS fees",
        "Patchset/CL review (Gerrit Submit API; SourceHut git send-email)",
      ],
      [
        "Vapor PR shepherd & landing",
        "Full via aws codecommit CLI (--source-commit-id squash merge)",
        "Full via gh CLI (native auto-merge + cancel recall)",
        "Full via glab / GITLAB_TOKEN (nested subgroups + MWPS recall)",
        "Full via FORGEJO_TOKEN (head_commit_id pinned squash merge)",
        "Full tracking (Gerrit revision Submit API; sr.ht watch-only)",
      ],
    ],
    sections: [
      {
        id: "codecommit-status-and-aws-guidance",
        heading: "AWS CodeCommit current status and why teams migrate",
        paragraphs: [
          "In July 2024, Amazon Web Services discontinued AWS CodeCommit onboarding for new AWS customers while keeping existing repositories operational for current customers. AWS's own migration guidance points teams toward third-party Git providers integrated via AWS CodeConnections (formerly CodeStar Connections) for CodePipeline and CodeBuild.",
          "Even for existing customers still running CodeCommit, two operational limits push teams toward a replacement forge: CodeCommit lacks native pull-request CI pipelines and modern code-review UX, and onboarding newly provisioned AWS Organization tenants into CodeCommit is blocked.",
        ],
        bullets: [
          "GitHub or GitHub Enterprise: fastest path for teams already using GitHub Actions, Dependabot, and OIDC federation into AWS IAM roles.",
          "Self-managed GitLab inside an AWS VPC: strongest fit for regulated enterprises needing nested subgroup hierarchies, built-in container registries, and strict private-network residency.",
          "Self-hosted Forgejo on EC2 or EKS: lowest operational footprint (single Go binary + PostgreSQL/RDS) with zero per-seat SaaS cost inside private AWS VPCs.",
          "Gerrit Code Review or SourceHut (sr.ht): suited to monorepo patch-series review (AOSP/Go style) or email-patch open-source teams.",
        ],
      },
      {
        id: "phased-migration-without-breaking-agents",
        heading: "Running phased CodeCommit migrations with Vapor's 10-forge shepherd",
        paragraphs: [
          "Large AWS organizations rarely cut over 200 repositories in one weekend. For months, billing services stay in AWS CodeCommit while platform services move to GitLab, GitHub, or self-hosted Forgejo. GitHub-only agent scripts break mid-migration whenever an engineer opens a branch in an unmigrated CodeCommit repo.",
          "Vapor's multi-forge engine supports AWS CodeCommit directly via the local aws CLI (using your active AWS_PROFILE or IAM role credentials) alongside GitHub, GitLab, Forgejo, Gerrit, and SourceHut. Coding agents run the exact same vapor prs track and vapor land commands on both legacy CodeCommit URLs and target-forge URLs, pinning --source-commit-id on CodeCommit squash merges and evaluating CodeCommit approval rules automatically.",
        ],
        codeBlock: {
          title: "Mirror a CodeCommit repository and track PRs on both forges during cutover",
          lang: "bash",
          code: `# 1. Mirror full refs and tags from CodeCommit to your destination forge
git clone --mirror https://git-codecommit.us-east-1.amazonaws.com/v1/repos/billing-api
cd billing-api.git
git push --mirror git@gitlab.com:acme/platform/billing-api.git

# 2. Keep tracking active AWS CodeCommit PRs during staged migration
vapor prs track https://us-east-1.console.aws.amazon.com/codesuite/codecommit/repositories/billing-api/pull-requests/91

# 3. Land pull requests on the destination forge using the same workflow
vapor land https://gitlab.com/acme/platform/billing-api/-/merge_requests/12`,
        },
      },
    ],
    faqs: [
      {
        question: "Is AWS CodeCommit shut down for existing customers?",
        answer:
          "No. AWS closed CodeCommit to new AWS customers in July 2024, while continuing to support existing customers who already have CodeCommit repositories. Teams still migrate to avoid onboarding blocks on new AWS tenants and to gain integrated CI and modern pull-request tooling.",
      },
      {
        question: "What is the closest self-hosted AWS VPC replacement for AWS CodeCommit?",
        answer:
          "For minimal infrastructure overhead inside a private AWS VPC with zero per-seat licensing, self-hosted Forgejo on EC2 or EKS backed by Amazon RDS is the leanest option. For enterprises requiring built-in DevSecOps scanning, nested subgroups, and commercial SLAs inside their VPC, self-managed GitLab is the primary alternative.",
      },
      {
        question: "How does Vapor interact with AWS CodeCommit pull requests?",
        answer:
          "Vapor invokes the local aws codecommit CLI using your existing IAM profile (AWS_PROFILE) with zero separate API proxy. vapor prs tracks CodeCommit PR status, comments, and revivals across daemon restarts, while vapor land evaluates CodeCommit approval rules and performs --source-commit-id pinned squash merges once approved.",
      },
    ],
    relatedToolSlug: "routing-toml-simulator",
    relatedDocSlug: "git-worktrees-for-coding-agents",
    relatedBlogSlug: "multi-forge-pr-shepherd-and-btw-messaging",
  },
];

export function getComparisonBySlug(slug: string): ComparisonPageSpec | undefined {
  return COMPARE_PAGES.find((c) => c.slug === slug);
}

export function renderComparisonMarkdown(
  page: ComparisonPageSpec,
  origin: string,
): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `- Category: ${page.category}`,
    `- Canonical URL: ${base}${page.path}`,
    `- Markdown URL: ${base}${page.mdPath}`,
    "",
    "---",
    "",
    page.summary,
    "",
    "## Side-by-side comparison",
    "",
    `| ${page.matrixHeaders.join(" | ")} |`,
    `| ${page.matrixHeaders.map(() => "---").join(" | ")} |`,
    ...page.matrixRows.map((row) => `| ${row.join(" | ")} |`),
    "",
  ];

  for (const sec of page.sections) {
    lines.push(`## ${sec.heading}`, "");
    for (const p of sec.paragraphs) {
      lines.push(p, "");
    }
    if (sec.bullets && sec.bullets.length > 0) {
      for (const b of sec.bullets) {
        lines.push(`- ${b}`);
      }
      lines.push("");
    }
    if (sec.codeBlock) {
      lines.push(
        `\`\`\`${sec.codeBlock.lang}`,
        sec.codeBlock.code.trim(),
        "```",
        "",
      );
    }
  }

  lines.push("## Frequently asked questions", "");
  for (const f of page.faqs) {
    lines.push(`### ${f.question}`, "", f.answer, "");
  }

  lines.push(
    "## Related Vapor resources",
    "",
    `- Interactive calculator: ${base}/tools/${page.relatedToolSlug}`,
    `- Documentation guide: ${base}/docs/${page.relatedDocSlug}`,
    `- Engineering essay: ${base}/blog/${page.relatedBlogSlug}`,
    "",
  );

  return `${lines.join("\n").trimEnd()}\n`;
}
