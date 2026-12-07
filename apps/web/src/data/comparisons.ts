import { COMPARE_NAV_ITEMS, type CompareNavItem } from "./compare-nav";

export interface ComparisonSection {
  readonly id: string;
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly bullets?: readonly string[];
  readonly codeBlock?: {
    readonly title: string;
    readonly lang: string;
    readonly code: string;
  };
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
      "Playwright MCP, Chrome DevTools MCP, and Vercel agent-browser drive Chromium over CDP or Playwright refs, making them ideal for Linux CI and Chromium DevTools traces, whereas Vapor Browser runs a 7.3 MB native macOS WebKit daemon that shares named signed-in profiles across concurrent agents, enforces --epoch DOM version checks, and hands off 2FA in a 120 Hz window outside your personal Chrome.",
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
        "Native macOS WKWebView (7.3 MB app + CLI daemon)",
        "Bundled Chromium via Node Playwright",
        "Attaches to local Chrome/Chromium over CDP",
        "Rust CLI + Node Playwright Chromium daemon",
      ],
      [
        "Concurrent multi-agent profile sharing",
        "Yes (UUIDv5 WKWebsiteDataStore shared across panes)",
        "Single-process Chromium user-data-dir lock",
        "Shares live Chrome instance (risks personal tabs)",
        "Isolated sessions; per-dir Chromium lock",
      ],
      [
        "Isolated from personal Chrome cookies",
        "Always (dedicated WebKit data stores)",
        "Yes when launched with separate profile dir",
        "No when attached to daily-driver Chrome",
        "Yes in default isolated daemon mode",
      ],
      [
        "Context overhead per turn",
        "~65 idle tokens via CLI SKILL.md (or stdio/HTTP MCP)",
        "~4,800+ JSON-Schema tool tokens on every turn",
        "~5,200+ JSON-Schema tool tokens on every turn",
        "Compact CLI ref snapshots (@e1, @e2)",
      ],
      [
        "Stale-DOM misclick protection",
        "Monotonic --epoch CAS check rejects outdated clicks",
        "Ref/locator retry without CAS epoch counter",
        "UID snapshot refs without CAS epoch gate",
        "Ref snapshots (@eN) without CAS epoch gate",
      ],
      [
        "Human 2FA / SSO handoff & workflows",
        "120 Hz show --wait banner + vapor-browser teach replay",
        "Manual headed launch flags; no structured return footer",
        "Manual interaction in attached Chrome window",
        "Headed mode; no native macOS handoff footer",
      ],
    ],
    sections: [
      {
        id: "where-chromium-tools-win",
        heading: "Where Playwright MCP, Chrome DevTools MCP, and agent-browser win",
        paragraphs: [
          "Vapor Browser uses macOS WebKit (WKWebView) on Apple silicon (macOS 14+), so it intentionally leaves three jobs to Chromium tooling: Linux and Windows execution, Chrome-specific extension testing, and Chromium DevTools performance flamegraphs or network HAR tracing.",
          "If you run headless browser checks inside Linux GitHub Actions containers, Playwright or Vercel's agent-browser CLI is the right tool. If you are debugging a Chromium-only layout bug or inspecting V8 CPU profiles, Google's chrome-devtools-mcp is purpose-built for that job.",
        ],
        bullets: [
          "Linux and Windows OS compatibility (Playwright MCP, Chrome DevTools MCP, and agent-browser).",
          "Hardware USB/NFC WebAuthn security keys on sites without OTP fallback (WKWebView blocks navigator.credentials.get()).",
          "Low-level CDP network throttling, coverage, and V8 CPU trace inspection (Chrome DevTools MCP).",
        ],
      },
      {
        id: "where-vapor-browser-wins",
        heading: "Where Vapor Browser wins on a multi-agent Mac",
        paragraphs: [
          "On a developer workstation running three or four coding agents concurrently against localhost, staging dashboards, and SaaS admin consoles, Chromium's single-process profile lock forces an ugly trade-off: either attach agents to your personal Chrome (exposing banking, email, and session cookies to prompt injection) or maintain N separate Chromium folders and repeat SSO + 2FA N times.",
          "Vapor Browser maps each named profile (work, staging, docs) to an isolated macOS WKWebsiteDataStore. You sign in once via vapor-browser login work <url> --message '...', click Return to agent, and every Claude Code, Codex, and Antigravity pane reuses that authenticated session simultaneously.",
        ],
        codeBlock: {
          title: "Sign in once, share across agents, and guard clicks with --epoch",
          lang: "bash",
          code: `vapor-browser login work https://staging.example.com \\
  --message "Sign in to staging, then click Return to agent"

vapor-browser open https://staging.example.com/deploys --profile work
# -> tab_1
vapor-browser snapshot tab_1 --selector "main"
# -> epoch 4 · @e7 button "Promote build #184"
vapor-browser click tab_1 @e7 --epoch 4
vapor-browser close tab_1`,
        },
      },
    ],
    faqs: [
      {
        question: "Why prefer the vapor-browser CLI skill over raw browser MCP in terminal agents?",
        answer:
          "Raw browser MCP servers inject 20+ tool JSON schemas (~5,000 tokens) into every turn of your coding session, even when you are editing backend Rust or SQL. The vapor-browser CLI skill costs ~65 idle tokens and still exposes an identical stdio/HTTP MCP endpoint for GUI clients like Cursor or Windsurf.",
      },
      {
        question: "What does --epoch prevent during agent browser automation?",
        answer:
          "Modern SPAs re-render asynchronously after hydration or network polls. Vapor Browser increments a monotonic epoch counter whenever navigations or snapshots observe DOM changes; passing --epoch N turns every click or type into a Compare-And-Swap operation that fails closed rather than clicking a shifted destructive button.",
      },
      {
        question: "Can Linux SSH agents drive a signed-in Mac Vapor Browser profile?",
        answer:
          "Yes. Forward 127.0.0.1:7846 over an authenticated SSH tunnel with --auth-token-file and set VAPOR_BROWSER_URL on the remote Linux host so remote agents reuse your Mac's isolated WebKit sign-ins and 2FA handoff window.",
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
        "Local host SQLite + optional Vapor Pro Cloud Relay sync",
        "Live multi-agent task claims, open questions, & shared decisions",
        "Single active claim per task + overlapping file-path warnings",
        "Preventing four concurrent agents from editing the same module",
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
          "Vapor Forum ships inside Vapor's local SQLite database (vapor.db). Agents claim tasks before mutating files, inspect warnings when another active claim touches overlapping paths, and post blocking architectural questions that pause a Mission until answered in vapor tui, Vapor.app, or on a paired iPhone.",
        ],
        bullets: [
          "Open vapor tui and press 3 (or open Forum in Vapor for Mac) to read project threads, active task claims, and waiting questions.",
          "Saved human answers become durable project decisions visible to subsequent Claude Code, Codex, and Antigravity sessions.",
          "When a Mission waits on an open Forum question, answering it marks the Mission eligible for its next pass without burning idle tokens.",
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
          "No. Keep durable build commands, architecture boundaries, and code style rules in AGENTS.md (bridged to CLAUDE.md via @AGENTS.md). Use Vapor Forum for dynamic sprint state: who owns an in-progress task, which file paths are claimed, and human answers to mid-task design questions.",
      },
      {
        question: "Where does Vapor Forum store project threads and task claims?",
        answer:
          "On your workstation inside Vapor's local SQLite database (vapor.db) with zero cloud requirement. If you enable Vapor Pro ($10/month), supported workspace records sync across your paired Macs, Linux hosts, and iPhone.",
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
          "Vapor Music treats a musical piece like a readable link: harmonic scenes, voicings, drum kits, filter sweeps, sidechain ducking, chorus, and tape echo sit in plain text right after vapor.town/music/. Opening the link synthesizes every voice client-side with zero uploaded audio files and draws every active effect directly on a 3D WebGL 2 piano roll.",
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
          "All instruments and effects synthesize locally in WebAudio with zero external sample packs. The 3D piano roll uses WebGL 2, while the plain-text score editor and CLI verifier run anywhere.",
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
      "Pixel-diff visual regression tools (Playwright toHaveScreenshot, Percy, Chromatic) compare bitmaps against golden baselines that break on subpixel font hinting or intentional copy edits, whereas deterministic user-journey verification (ra) replays complete task and recovery flows while asserting WCAG AA composited text contrast, 320px viewport fit, and reviewable checkpoint images.",
    matrixHeaders: [
      "Capability",
      "ra user journeys (ra.journeys.json)",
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
        "ra map -> ra walk -> structured actions, expects, & PNG checkpoints",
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
        heading: "Combining ra user journeys with composited contrast invariants",
        paragraphs: [
          "In Vapor's verification stack, ra.journeys.json maps each real user goal (happy path plus explicit broken-state recovery) to deterministic Playwright steps against a pinned Chromium revision, asserts zero horizontal overflow down to 320px, measures actual composited WCAG AA text contrast on open menus and cards, and writes numbered PNG checkpoints for visual inspection.",
        ],
        codeBlock: {
          title: "Map and replay a deterministic user journey locally",
          lang: "bash",
          code: `npx --no-install ra map
VAPOR_URL=http://127.0.0.1:5173 npx --no-install ra walk explore-vapor-tools-and-comparisons`,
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
        question: "Can coding agents inspect ra walk checkpoints directly?",
        answer:
          "Yes. Multimodal coding agents read the numbered checkpoint PNGs emitted by ra walk in order alongside the journey's expected outcomes, catching visual clutter or awkward wrapping that even passing DOM assertions allow.",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "vapor-browser",
    relatedBlogSlug: "formal-verification-and-testing",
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
