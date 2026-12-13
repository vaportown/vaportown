// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { MAC_HOST_SETUP, TRAIL_FEE_EXAMPLE, VLINT_RELEASE } from "./product";
import { COMPARE_NAV_ITEMS, type CompareNavItem } from "./compare-nav";
import browserArchive from "./browser-archive.json";

// claim[browser.archive]
const browserFootprint = `macOS WebKit (Vapor Browser ${browserArchive.version}, ${(browserArchive.unpackedBytes / 1_000_000).toFixed(1)} MB unpacked)`;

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
  readonly source?: { label: string; href: string };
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
      "Run the same small change in Codex and Claude Code. Compare how each asks for permission, shows edits, and runs a test before choosing which one to use for a larger change.",
    matrixHeaders: [
      "Dimension",
      "OpenAI Codex CLI",
      "Claude Code",
      "Running both in Vapor",
    ],
    matrixRows: [
      [
        "What you run",
        "Open-source Rust/TypeScript CLI (Apache-2.0, openai/codex)",
        "First-party Anthropic terminal CLI & SDK",
        "Wraps unmodified codex and claude binaries (FSL-1.1-MIT)",
      ],
      [
        "Execution sandbox",
        "Sandbox settings limit which files a command can change",
        "Permissions and hooks govern tool calls",
        "Preserves each vendor CLI's native sandbox and config folder",
      ],
      [
        "Where to check usage",
        "Token counts on individual model calls",
        "Input, cache reads, cache writes, and output in the transcript",
        "Trail normalizes recorded usage before applying model rates",
      ],
      [
        "At a limit",
        "Check the reset time and any banked reset",
        "Check when the limiting quota window resets",
        "Start a fresh session on an eligible subscription in the same pane",
      ],
      [
        "Quota reset recovery",
        "Supports banked reset claims over codex app-server JSON-RPC",
        "Rolling 5-hour and weekly resets (optional macOS claim helper)",
        "Try an available Codex reset before switching",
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
        heading: "Check what a Codex command can change",
        paragraphs: [
          "Give Codex a small fix in a scratch checkout. Before it runs a test, check which directories the sandbox lets the command write to. A compiler may need a cache outside the checkout.",
          "If the test needs network access, decide whether it can run against a local fixture. This often makes the same test easier to reproduce in CI.",
        ],
        bullets: [
          "Open-source CLI repository (Apache-2.0) with inspectable sandbox policies and JSON-RPC app-server protocol.",
          "Compare edits with git diff and check them against the requested scope.",
          "Project-scoped .codex/config.toml keeps per-repository MCP servers isolated from global sessions.",
        ],
      },
      {
        id: "where-claude-code-wins",
        heading: "Review a Claude Code tool call",
        paragraphs: [
          "Start a review in a repository with a CLAUDE.md file. Ask Claude Code to identify the project’s test command and explain when it would run that command. Check the response against the repository instructions.",
          "Try a hook that runs a fast check after a file edit. Inspect the result in the conversation and decide whether the feedback arrives early enough to change the next edit.",
        ],
        bullets: [
          "Rich hook and slash-command ecosystem (.claude/settings.json, .claude/skills/, and opt-in OTLP telemetry).",
          "Built-in subagent delegation for parallel read-only codebase research without polluting main context.",
          "Project instructions that can travel with the repository.",
        ],
      },
      {
        id: "pooling-both",
        heading: "Run both clients from the terminal",
        paragraphs: [
          "Use both clients when a review spans subscriptions. Vapor can select a ready sign-in at launch. At a limit, it can prepare another session and pass it the last part of the conversation.",
        ],
        codeBlock: {
          title: "Pool Claude Code and Codex CLI on one workstation",
          lang: "bash",
          code: `vapor harness import
vapor harness status

# Launch on your healthiest subscription with live in-place rotation:
vapor claude
vapor codex

# Compare metered and priced calls across both clients.
vapor trail sync && vapor trail status`,
        },
      },
    ],
    faqs: [
      {
        question: "Is Codex CLI or Claude Code cheaper for daily terminal development?",
        answer:
          "Start with your own mix of fresh input, cache reads, and output. Price the same workload at both model rates. For a subscription, compare the bill and how often you reach a limit. A modeled API cost alone cannot predict either outcome.",
      },
      {
        question: "Can Claude Code and Codex CLI share the same skills and browser session?",
        answer:
          "Yes. Running vapor-browser setup-agents installs the CLI skill for both Claude Code and Codex CLI, allowing concurrent claude and codex panes to share one authenticated macOS WebKit profile (--profile work) without Chrome profile-lock errors.",
      },
      {
        question: "What happens in Vapor when Claude Code hits a 5-hour usage limit?",
        answer:
          "If another subscription is ready, Vapor starts a replacement in the background. It checks whether the original session recovered before it switches the pane. A local JSON handoff can include terminal output and up to 20 recent messages.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "coding-agent-pricing-and-quotas",
    relatedBlogSlug: "measuring-ai-subscription-subsidies",
  },
  {
    ...navMeta("claude-code-vs-cursor"),
    source: { label: "Grok Build’s guide to legacy Cursor subscriptions", href: "https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans" },
    eyebrow: "IDE vs. terminal · Technical comparison",
    summary:
      "Cursor puts suggestions and review beside the code you’re editing. Claude Code can work through a repository from the terminal while you keep your editor open.",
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
        "Tab completions and edits across lines",
        "None (autonomous turn-based CLI agent)",
        "Editor handles Tab; Vapor handles background feature branches",
      ],
      [
        "Parallel multi-branch work",
        "Background cloud agents or multiple heavy Electron windows",
        "Lightweight CLI processes across local Git worktrees",
        "Open one worktree per agent and review its files in the editor",
      ],
      [
        "Subscription economics",
        "An editor plan with usage rules for the selected model",
        "Claude plan or API billing",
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
        heading: "Edit a few lines in Cursor",
        paragraphs: [
          "If you know the exact change, try completing it with Tab and accepting individual edits in the editor. Count the number of times you need to stop typing to correct a suggestion.",
          "Cursor also ships native Windows and Linux desktop GUIs and lets you switch a single chat thread from an Anthropic model to an OpenAI or Gemini model in one dropdown.",
        ],
        bullets: [
          "Best-in-class Tab autocomplete and visual hunk-by-hunk diff acceptance.",
          "Familiar VS Code extension, debugger, and LSP ecosystem on macOS, Windows, and Linux.",
          "Try the same edit with another model from the editor.",
        ],
      },
      {
        id: "where-claude-code-wins",
        heading: "Run a change through the terminal",
        paragraphs: [
          "For a change spanning several packages, give Claude Code the command that reproduces the failure. Let it inspect the result, edit the affected files, and repeat the check. Review the diff in the editor.",
          "Direct Anthropic Max subscriptions also avoid intermediary model-router markups and context truncation, preserving full 200K+ prompt caches directly against Anthropic's prefix cache.",
        ],
        bullets: [
          "Full shell composability: pipes, headless Linux servers, CI reproduction, and custom hooks.",
          "Inspect the recorded usage and tool calls after a long run.",
          "Pairs with Vapor for live multi-account rotation when a 5-hour quota bar hits 100%.",
        ],
      },
      {
        id: "hybrid-workflow",
        heading: "Keep the editor and the agent in separate checkouts",
        paragraphs: [
          "An agent running a migration or formatter in your checkout can interrupt an edit. Give it a separate worktree. Open that directory in Cursor or Zed to review its changes.",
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
        question: "How do I choose between paying for Cursor and Claude Code?",
        answer:
          "Choose two changes from your last week. Try an inline edit and a longer test run. Compare how much of your time goes to typing, waiting, and reviewing. Check plan limits for the models you actually used.",
      },
      {
        question: "Can I use Claude Code inside Cursor's integrated terminal?",
        answer:
          "Yes. In the editor’s terminal, change to the intended worktree and run vapor claude or vapor codex. Check the branch name before giving either client write access.",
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
      "Compare how Antigravity and Claude Code present a proposed change. Try the same review in the Antigravity workspace and in a terminal where you can inspect the diff yourself.",
    matrixHeaders: [
      "Dimension",
      "Google Antigravity (agy)",
      "Claude Code",
      "Cursor",
    ],
    matrixRows: [
      [
        "Where you work",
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
        "What to inspect before a change",
        "The proposed implementation plan",
        "The plan and requested permissions",
        "The files and proposed edits in the editor",
      ],
      [
        "What to inspect afterward",
        "Artifacts from the run and the Git diff",
        "Commands, test output, and the Git diff",
        "Inline changes and the test result",
      ],
      [
        "Vapor & Trail support",
        "Launch with vapor agy and index usage with vapor trail sync",
        "Launch with vapor claude and index usage with vapor trail sync",
        "Connects to Vapor Browser via stdio MCP",
      ],
    ],
    sections: [
      {
        id: "where-antigravity-wins",
        heading: "Review a plan in Antigravity",
        paragraphs: [
          "Antigravity organizes every session around a persistent brain/<conversation-id>/ workspace containing structured implementation plans, scratch scripts, and compact JSONL transcripts (transcript.jsonl paired with transcript_full.jsonl). That layout makes multi-step research, visual screenshot inspection, and subagent delegation unusually clean.",
          "Give the agent a change with a constraint, such as keeping an exported file readable by an older importer. Look for that constraint in the plan before it writes code.",
        ],
        bullets: [
          "Inspect plans and other artifacts from the session.",
          "Ask for a screenshot of the result when the change affects the interface.",
          "Check the Google allowance separately from usage on other providers.",
        ],
      },
      {
        id: "where-claude-and-cursor-win",
        heading: "Choose an editor or a terminal for the same change",
        paragraphs: [
          "In Cursor, inspect the proposed edit next to the code. In Claude Code, give the agent the test that reproduces the bug. Choose the one that makes it easier to spot a change outside the requested scope.",
          "Vapor can hand off a Claude Code or Codex session at a limit. For Antigravity, it selects a subscription at launch and records usage through Trail.",
        ],
      },
      {
        id: "three-provider-stack",
        heading: "Run the three coding clients on one Mac",
        paragraphs: [
          "Use a separate worktree for each agent that will edit files. Start each client from its own directory so you can compare the results without combining the changes.",
        ],
        codeBlock: {
          title: "Sync skills and audit token spend across all three harnesses",
          lang: "bash",
          code: `# Install shared WebKit browser skill for Claude, Codex, and Antigravity:
vapor-browser setup-agents

# Launch Antigravity through Vapor's account router:
vapor agy

# Reconcile Claude, Codex, and Antigravity token spend in cents:
vapor trail sync && vapor trail status`,
        },
      },
    ],
    faqs: [
      {
        question: "Does Vapor Trail parse Google Antigravity transcripts?",
        answer:
          "Yes. Trail reads local Antigravity records. Its default index keeps timing and usage metadata. Prompt text remains in the underlying transcripts, so protect those files too.",
      },
      {
        question: "Can Antigravity share web logins with Claude Code and Codex?",
        answer:
          "Yes. Antigravity reads the vapor-browser SKILL.md skill natively, letting agy, claude, and codex reuse the same signed-in macOS WebKit profile (--profile work) concurrently.",
      },
      {
        question: "How do Google AI Ultra and Claude Ultra compare for coding?",
        answer:
          "Try the same project on each plan. Track which model runs the work, how often a limit interrupts it, and whether you can finish before the next reset. The names of the tiers do not define a common unit of work.",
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
      "OpenCode lets you choose the model provider for a coding client. Claude Code gives you Anthropic’s coding workflow. Vapor Browser can supply web tools to either.",
    matrixHeaders: [
      "Dimension",
      "OpenCode",
      "Claude Code",
      "Vapor with the provider’s CLI",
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
        "A supported Claude plan or API billing",
        "Uses subscriptions configured on the host",
      ],
      [
        "Transcript tools",
        "Supported by Atuin Threads & ccusage",
        "Supported by Vapor Trail, ccusage, Atuin, Letta, Entire",
        "Local usage index and quota estimates for supported clients",
      ],
    ],
    sections: [
      {
        id: "where-opencode-wins",
        heading: "Choose the provider inside OpenCode",
        paragraphs: [
          "OpenCode suits a team that wants one client with a choice of providers. Try calling a hosted model and a model on your own machine from the same project.",
          "If your team uses an approved gateway, check its model identifiers, access policy, and support for the tools you need. A model returning a chat response alone does not tell you whether it can apply an edit.",
        ],
        bullets: [
          "MIT-licensed source code with pluggable providers, LSP integration, and client-server TUI/desktop views.",
          "Check whether your tools and model can work without a network connection.",
          "Connects directly to Vapor Browser over stdio or Streamable HTTP MCP (vapor-browser mcp-config --agent opencode).",
        ],
      },
      {
        id: "subscription-subsidy-gap",
        heading: "Choose the subscription outside the coding client",
        paragraphs: [
          "A developer with subscriptions to Claude Code and Codex may want the vendor’s own CLI for each. Vapor chooses a subscription for the next process and can hand off work at a limit.",
          "Connecting OpenCode to Vapor Browser gives it browser tools. It does not add OpenCode to the set of clients that Vapor routes.",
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
        question: "Can I use a Claude subscription in a third-party router?",
        answer:
          "Check the sign-in methods supported by both the provider and the client. A subscription and a billable API key can have different terms. Keep the provider’s login in its authorized client.",
      },
      {
        question: "Does Vapor Browser work with OpenCode?",
        answer:
          "Yes. Run vapor-browser mcp-config --agent opencode or install the vapor-browser CLI skill so OpenCode shares named macOS WebKit profiles alongside Claude Code, Codex, and Antigravity.",
      },
      {
        question: "When does paying for API calls cost less than a subscription?",
        answer:
          "Price a representative month of model calls. Include cache writes, reads, and output at their own rates. Compare the total with the fee for a plan that would accommodate the same work. A universal turn count would ignore differences in model and context size.",
      },
    ],
    relatedToolSlug: "agent-cost-calculator",
    relatedDocSlug: "coding-agent-pricing-and-quotas",
    relatedBlogSlug: "above-the-harness",
  },
  {
    ...navMeta("vapor-browser-vs-playwright-mcp"),
    eyebrow: "Agent browsers · Technical comparison",
    summary:
      "Use Playwright MCP for Chromium runs on Linux and Chrome DevTools MCP for performance traces. On a Mac, Vapor Browser shares a signed-in WebKit profile across Claude Code, Codex, and Antigravity. Pass --epoch to reject clicks after the page changes.",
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
        browserFootprint,
        "Playwright-managed browser or a configured browser channel",
        "Chrome or Chromium through the DevTools Protocol",
        "CLI with a browser process or remote connection",
      ],
      [
        "How the agent connects",
        "CLI skill or MCP tools over stdio or HTTP",
        "MCP server with Playwright actions",
        "MCP server with Chrome DevTools actions",
        "CLI with commands for page inspection and interaction",
      ],
      [
        "What to compare in a snapshot",
        "Element references and page version",
        "Accessibility snapshot and element references",
        "Page snapshot with identifiers for actions",
        "Snapshot with element references",
      ],
      [
        "Session to inspect",
        "Tabs using the same named WebKit profile",
        "The configured browser profile or an isolated context",
        "The browser selected for debugging",
        "The named agent-browser session",
      ],
      [
        "Identifying a target after navigation",
        "Pass --epoch to reject actions on an older page version",
        "Take another snapshot and use its reference",
        "Read a current page snapshot and use its identifier",
        "Refresh references after the page changes",
      ],
      [
        "Interactive sign-in",
        "Use login or show --wait for the Return to agent control",
        "Use a visible browser window for the sign-in",
        "Check which Chrome profile the agent can access",
        "Start a visible browser session",
      ],
    ],
    sections: [
      {
        id: "token-overhead-math",
        heading: "Measure the context a browser step uses",
        paragraphs: [
          "Pick a representative page, such as a list of 50 issues. Ask each agent to open the same issue. Record the instructions and tool descriptions the client supplied, then save the length of each response the model received.",
          "A list with repeated controls can produce a long accessibility snapshot. A short response can also require extra round trips if it omits the control you need. Compare the whole step, including retries, with one tokenizer.",
        ],
        bullets: [
          "Record the browser version, viewport, and sign-in state.",
          "Separate tool descriptions loaded once from snapshots returned on each step.",
          "Count a run as successful only if it reaches the intended issue.",
          "Run vapor-browser mcp-config --agent cursor to generate an MCP configuration for Cursor. Use --agent windsurf for Windsurf.",
        ],
      },
      {
        id: "wkwebsitedatastore-and-auth-handoff",
        heading: "Share a sign-in between two tabs on a Mac",
        paragraphs: [
          "Chromium locks each --user-data-dir to a single browser process. On a Mac running three concurrent Claude Code or Codex panes, Playwright MCP forces a choice between repeating SSO and 2FA across separate Chromium directories or attaching to personal Chrome via --autoConnect and exposing banking, email, and production cloud cookies to prompt injection.",
          "Vapor Browser gives each named profile a WebKit data store. Use the same profile when two agents need the same sign-in. Give staging and production separate profiles to keep their cookies apart.",
        ],
        bullets: [
          "For a sign-in, use vapor-browser login or show --wait. Complete the prompt in the window and press ⌘↩ to return control to the agent.",
          "Saved passkeys: A passkey stored inside a Vapor Browser profile signs in on the originating page; creating a new passkey or using one cross-origin hands off to the visible window.",
          "If a site requires an authentication method the window cannot complete, finish the sign-in in a supported browser. Check the active profile before resuming.",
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
        heading: "Choose the browser your test requires",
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
          "If the site depends on Chrome DevTools, choose a Chromium tool. To share a WebKit profile across coding agents on an Apple silicon Mac, try Vapor Browser. Test the site’s sign-in flow before choosing.",
      },
      {
        question: "How do I compare token usage for Playwright MCP and Vapor Browser?",
        answer:
          "Record the complete tool exchange for the same action in both clients. Include repeated snapshots and any extra instructions. The page, the model tokenizer, and the client’s tool-loading policy affect the count.",
      },
      {
        question: "What does --epoch prevent during agent browser automation?",
        answer:
          "A second agent may navigate the tab between inspection and click. Pass the page version from your snapshot with --epoch. If the version is stale, inspect the new page and choose the target again.",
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
      "If you disconnect during a build, will the session be there when you return? Compare terminal windows, persistent panes, and the separate job of choosing a subscription.",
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
        "Mac terminal client and persistent server",
        "Yes",
        "Persistent local & forwarded sessions",
        "8-method RexClient trait for Vapor 2x2 dispatch & status badges",
      ],
    ],
    sections: [
      {
        id: "what-agents-stress",
        heading: "What to test before leaving a terminal unattended",
        paragraphs: [
          "Start a long test in a disposable checkout. Resize the pane, disconnect the client, and reconnect. Check for missing output, broken cursor positioning, and a process that exited with the connection.",
        ],
        bullets: [
          "Redraw the terminal while a menu is open. Verify the selected item after a resize.",
          "Switch between programs that use mouse reporting and bracketed paste. Confirm the shell handles your next paste as expected.",
          "For remote work, run the command under a persistent server on the remote host. Closing a laptop can also interrupt work that runs on the laptop itself.",
        ],
      },
      {
        id: "choosing-your-stack",
        heading: "Choose how to open the next session",
        paragraphs: [
          "Vapor deliberately decouples subscription pooling and shadow-PTY rotation from your choice of terminal emulator. Its Rust RexClient trait contains only eight methods and falls back gracefully whenever Superlogical Rex is absent:",
        ],
        bullets: [
          "Ghostty, iTerm2, Kitty, or Alacritty users: Run vapor claude, vapor codex, or vapor agy directly in any tab or split; live in-place quota rotation works identically.",
          "For SSH, start the session on the remote host inside tmux or Zellij and test reattachment.",
          "On a Mac with Rex, press ⌘⇧V to dispatch a prompt. Use ⌘O to return to the session window.",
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
          "No. Run vapor claude or vapor codex in your own terminal. Rex is required when the host needs to open a managed pane, including Mission passes and vapor dispatch.",
      },
      {
        question: "Should I use Ghostty or WezTerm for running multiple coding agents on macOS?",
        answer:
          "Both render TUI frames smoothly with DEC 2026 synchronized output. Choose Ghostty for native macOS SwiftUI tabs/splits and minimal config, WezTerm if you want built-in cross-platform SSH multiplexer domains configured in Lua, or Rex if you want native Vapor ⌘⇧V 2x2 task tiling.",
      },
      {
        question: "Is it safe to run vapor claude inside tmux over SSH?",
        answer:
          "Yes. Start Vapor inside the tmux pane on the machine doing the work. Detach and reattach from a second terminal before relying on that setup for a long run.",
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
      "Put repository instructions in a file the agent reads at launch. Use a project thread for a decision that needs a reply and a checkpoint for the history of a code change.",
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
        heading: "Where a project file stops helping",
        paragraphs: [
          "A project file is a good place for a test command. It is a poor place to ask whether someone else is editing the same file right now. Two sessions can read identical instructions and pick the same bug.",
          "Choose the record by the question you need it to answer. A commit can explain what changed. A claim tells a developer who is working on it. A decision tells the next session why the team chose that approach.",
        ],
      },
      {
        id: "how-vapor-forum-coordinates",
        heading: "Find the person or agent to ask",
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
    relatedBlogSlug: "agent-tracing-tools",
  },
  {
    ...navMeta("vapor-music-vs-strudel-and-sonic-pi"),
    eyebrow: "Live-coding & WebAudio · Technical comparison",
    summary:
      "Choose Strudel to edit patterns in a browser or Sonic Pi to perform with code. Choose Vapor Music when another musician should be able to edit the score from a link.",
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
        heading: "Write patterns in Strudel or Sonic Pi",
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
        heading: "Share an editable score in a URL",
        paragraphs: [
          "A Vapor Music link contains a score. Change the tempo in the address and play it again. Send both versions to someone who wants to hear the difference or try a third tempo.",
          "For a second experiment, change only the drum pattern. Compare the accents against the original chord progression. Save a MIDI file to continue editing the notes in a workstation.",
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
    relatedBlogSlug: "music-sequencer-in-a-url",
  },
  {
    ...navMeta("user-journey-verification-vs-visual-regression"),
    eyebrow: "UI verification · Technical comparison",
    summary:
      "A screenshot comparison shows how a page changed. A rendered layout check can flag a clipped button on the first build. Use a browser walkthrough to verify that the button works.",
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
        "No reference image required after a copy edit",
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
        heading: "When to review a screenshot difference",
        paragraphs: [
          "A screenshot baseline can change when a new font loads or when the test uses another operating system. Reproduce the difference under the same conditions before accepting it.",
          "For a new page, there may be no approved image yet. A layout check can flag a button that falls outside a narrow screen on the first run.",
        ],
      },
      {
        id: "where-chromatic-and-percy-win",
        heading: "When a reference image helps",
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
        heading: "Test a complete visit to the page",
        paragraphs: [
          "A calculator can fit on a wide screen and lose its result on a phone. In the Vapor website checkout, the journey below changes a value, inspects the result, and repeats the visit at 320 pixels. It needs a built site served at the address shown.",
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
          "Use a browser with a layout engine. A DOM test can confirm that a button exists while missing a panel that covers it. Try clicking at the point where a visitor would tap.",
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
      "Start with a week of your own sessions. Compare when you ran into limits, what you paid, and what the same mix of fresh and cached tokens would cost at API rates.",
    matrixHeaders: [
      "Dimension",
      "Claude Pro and Max",
      "ChatGPT Plus and Pro",
      "Google AI Pro and Ultra",
    ],
    matrixRows: [
      [
        "Coding client",
        "Claude Code (claude)",
        "OpenAI Codex CLI (codex)",
        "Google Antigravity (agy)",
      ],
      [
        "Usage to collect",
        "Fresh input, cache writes, cache reads, and output",
        "Total input, the cached portion, and output",
        "Recorded model usage for the agent and its delegated work",
      ],
      [
        "What can interrupt the run?",
        "The active model or plan reaches a limit",
        "The applicable quota runs out before a reset",
        "The selected model reports insufficient quota",
      ],
      [
        "What to check on the next run",
        "Time remaining in the relevant quota window",
        "Reset time and any banked reset",
        "Availability of the model selected for the project",
      ],
      [
        "When to choose another client",
        "If the project requires a different provider",
        "If a needed tool is unavailable in this session",
        "If the project needs a mid-session handoff through Vapor",
      ],
      [
        "How Vapor handles a limit",
        "Can hand off to an eligible subscription",
        "Can try a banked reset before a handoff",
        "Selects an eligible subscription at launch",
      ],
    ],
    sections: [
      {
        id: "twenty-vs-hundred-vs-two-hundred",
        heading: "Decide whether a higher tier would help",
        paragraphs: [
          "Keep a short log for a week. When a session stops, record the model, the message, and the reset time. Separate a plan limit from a service interruption or a tool waiting for approval. Only the first is evidence for changing plans.",
          "For example, if a review stopped twice while compiling tests, look at the terminal output. A prompt waiting for a build permission can cost you an hour without consuming the rest of your quota.",
        ],
        bullets: [
          "Record the plan fee and any usage charges for the same billing period.",
          "Count interruptions that delayed a deliverable. Note whether work could continue on another subscription.",
          "Check the provider’s current limits before upgrading. A larger allowance for one model might leave the one you use unchanged.",
        ],
      },
      {
        id: "pooling-and-trail-calibration",
        heading: "Estimate the cost of the work you completed",
        paragraphs: [
          "Vapor Trail prices recorded model usage. One unit of fuel represents one cent at model rates. Check how many calls it priced and which payer each belongs to before comparing the estimate with your fee. It cannot tell you how many prompts the provider will allow next week.",
        ],
        codeBlock: {
          title: "Compare a sample month with an example fee in US dollars",
          lang: "bash",
          code: TRAIL_FEE_EXAMPLE,
        },
      },
    ],
    faqs: [
      {
        question: "When is Claude Max worth comparing with Claude Pro?",
        answer:
          "If your work repeatedly stops at a plan limit, check whether the higher tier increases that limit. A month of occasional short reviews can give a different answer from a week of long migrations.",
      },
      {
        question: "How should I compare ChatGPT Pro and Claude Max for coding?",
        answer:
          "Pick a representative bug, a code review, and a refactor. Record which changes passed the same tests, how much time you spent reviewing them, and whether a limit interrupted the work.",
      },
      {
        question: "Can I treat two subscriptions as one larger allowance?",
        answer:
          "Each sign-in has its own limits. Vapor can choose among eligible subscriptions on a host. A switch starts a fresh session, and the remaining quota on the two subscriptions stays separate.",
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
      "An API gateway routes model requests. Vapor selects a subscription when it launches a coding agent. Which one fits depends on how you pay and where you want routing to happen.",
    matrixHeaders: [
      "Dimension",
      "Vapor (routing.toml + native CLIs)",
      "claude-code-router (local proxy)",
      "LiteLLM / OpenRouter gateways",
    ],
    matrixRows: [
      [
        "Billing model",
        "Uses subscriptions through the provider’s coding client",
        "Pay-per-token API keys on downstream providers",
        "Pay-per-token API keys (+ gateway markup on hosted tiers)",
      ],
      [
        "Transport mechanism",
        "Launches unmodified claude, codex, and agy binaries per isolated config dir",
        "Routes requests from a client configured to use the router",
        "Routes model requests through a service endpoint",
      ],
      [
        "What to measure for caching",
        "Cache writes and reads reported by the provider’s CLI",
        "Cache usage after the router translates a request",
        "Cache usage on each model, including after failover",
      ],
      [
        "Where tools run",
        "In the selected coding client",
        "Check the tool interface supported by each destination model",
        "The application calling the gateway chooses its tools",
      ],
      [
        "Vendor ToS posture",
        "Uses documented CLAUDE_CONFIG_DIR and CODEX_HOME isolation",
        "Use the sign-in methods supported by your provider",
        "Enterprise API billing compliance & team spend caps",
      ],
    ],
    sections: [
      {
        id: "when-api-gateways-win",
        heading: "Use a gateway for shared API policy",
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
        heading: "Route the client when you need a subscription",
        paragraphs: [
          "A gateway decides where to send a model request. That helps a service spread requests across endpoints. The coding client can have its own file permissions, tool approvals, and sign-in. Changing the endpoint alone does not transfer that state.",
          "Vapor chooses which subscription starts the coding process. A switch at a limit starts a fresh session and passes recent context. The client continues to talk to its own provider.",
        ],
        codeBlock: {
          title: "Route tasks across native OAuth harnesses with Vapor",
          lang: "bash",
          code: `# Launch unmodified vendor CLIs against your healthiest subscription:
vapor claude
vapor codex

# Or inspect your active routing.toml and pool meters:
vapor harness status`,
        },
      },
    ],
    faqs: [
      {
        question: "Does Vapor proxy ANTHROPIC_BASE_URL or spoof OAuth headers?",
        answer:
          "No. The coding client connects directly to its provider. Vapor chooses the subscription and starts the client with its own configuration directory.",
      },
      {
        question: "Can I combine flat-rate OAuth subscriptions with API fallback?",
        answer:
          "You can keep a separate API configuration for work that needs it. A Vapor subscription handoff does not authorize a metered API charge. Check the active client and billing settings before switching.",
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
      "Vercel agent-browser exposes element references on the command line. Browser Use and Stagehand can choose actions with a model. Browserbase hosts browsers remotely. Vapor Browser runs WebKit on your Mac so agents can share a signed-in profile and hand you the tab for two-factor authentication.",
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
        browserFootprint,
        "CLI and local or remote browser",
        "Automation library with a browser session",
        "Hosted browser session",
      ],
      [
        "What drives a step",
        "The coding agent chooses a reference from a snapshot",
        "A script or agent issues a CLI command",
        "A model can plan and execute a series of browser actions",
        "The connected automation client issues commands remotely",
      ],
      [
        "Concurrent profile isolation",
        "WebKit profiles named on the Mac",
        "Named browser sessions",
        "Browser profiles managed by the automation",
        "Hosted contexts with their own retention settings",
      ],
      [
        "Auth, 2FA & passkey handoff",
        "login or show --wait opens a window on the Mac",
        "Use a visible browser window",
        "Have the workflow pause for the person signing in",
        "Inspect the remote browser with Live View",
      ],
      [
        "Stale-DOM safety & diagnostics",
        "Compare the --epoch value with a fresh snapshot",
        "Refresh the page references after navigation",
        "Check the recorded action history and retries",
        "Check connectivity from the remote browser to the application",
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
        heading: "Decide which program chooses the next action",
        paragraphs: [
          "A script that knows the exact fields and selectors can use Playwright directly. A workflow that has to find a changing address on a page might need a model to choose the right link.",
          "A coding agent working on the repository already knows the intended change. For a short check, give it a way to inspect the page and act on a reference. For a longer workflow, decide which program will own retries and when it should return control.",
        ],
        bullets: [
          "Browser Use / Stagehand: best for standalone backend automations that have no outer reasoning agent.",
          "Playwright / agent-browser: best for Linux CI, Windows workstations, and cross-browser E2E suites.",
          "Vapor Browser: best for daily macOS Claude Code, Codex, and Antigravity workflows needing concurrent signed-in profiles and low token overhead.",
        ],
      },
      {
        id: "wkwebsitedatastore-and-handoff",
        heading: "Keep sign-in and page selection separate",
        paragraphs: [
          "Vapor Browser uses a separate WebKit data store for each named profile. Keep personal browsing separate. Give the agent only the sign-in needed for the site under test.",
          "For an interactive sign-in, use vapor-browser login or show --wait. Complete the prompt in the window on your Mac, then press ⌘↩. If the tab has changed, take a new snapshot before asking the agent to click.",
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
        heading: "When you need Chromium or a hosted browser",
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
          "Use Playwright when the expected path is known and you need repeatable assertions. Consider Browser Use when the path changes and you want the automation to decide what to try next. Test how each reports a failed action.",
      },
      {
        question: "How does Vapor Browser differ from Vercel agent-browser?",
        answer:
          "Vapor Browser runs WebKit on a Mac and can share a named sign-in across agents. agent-browser gives a script or agent a CLI for browser automation. Try the same sign-in and navigation in the browser engine your application needs.",
      },
      {
        question: "Why avoid attaching a Claude Code browser to personal Chrome?",
        answer:
          "The agent may be able to act on any site signed in to the selected profile. Give it a dedicated profile with access to the sites required for the work.",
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
      "Use a review bot for repeatable feedback on each pull request. Ask a second agent to reproduce a suspected failure when the reviewer needs to run code or inspect a checkout.",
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
        "Uses capacity on your enrolled subscriptions",
        "Check the seat count and repository plan",
        "Uses more of the author’s quota",
      ],
    ],
    sections: [
      {
        id: "where-pr-bots-help",
        heading: "Review every pull request in the same place",
        paragraphs: [
          "A hosted reviewer can leave a summary alongside the diff before a teammate opens the pull request. This is useful when contributors use different development environments or reviewers rarely work in the repository.",
        ],
        bullets: [
          "Include context for someone opening the project for the first time.",
          "Automated changelog drafting and ticket-link reminders on GitHub webhooks.",
        ],
      },
      {
        id: "adversarial-funnel",
        heading: "Ask for an example that fails",
        paragraphs: [
          "A reviewer who suspects a race can run a test with two competing writes. Ask for the failing interleaving and the observed state so the author can repeat it.",
          "A failing case that survives a fresh checkout is useful evidence. Save it with the fix. If the failure depends on scheduling, save the seed or sequence of steps that reproduces the race.",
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
          "An independent reviewer can question the assumptions behind the patch. Ask for a reproduction and the revision tested. A second model agreeing with the first is weak evidence on its own.",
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
      "Compare where you read the diff and who bills for the work. An editor extension, a dedicated workspace, and a terminal agent can all edit the same repository.",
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
        "Billing to check",
        "Usage windows on the subscriptions you configure",
        "Metered BYOK API billing (OpenRouter, Anthropic, OpenAI)",
        "Included usage and any overage charges",
        "Included premium request allowance per Copilot tier",
      ],
      [
        "Parallelism",
        "One worktree per checkout, with up to four panes per Rex window",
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
        heading: "Choose an assistant for the editor you use",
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
        heading: "Try the same change from a terminal",
        paragraphs: [
          "If you supply an API key, check the rates for the model you select. A long session can reuse cached context, so pricing every input token at the fresh rate overstates the cost.",
          "Running Claude Code, Codex CLI, and Antigravity inside your terminal with Vapor lets you keep your favorite editor (Zed, Neovim, VS Code, JetBrains) purely for reading and editing while pooled flat-rate subscriptions handle parallel background execution.",
        ],
        codeBlock: {
          title: "Run pooled terminal agents alongside any editor",
          lang: "bash",
          code: `# Keep Zed, Neovim, or VS Code open for editing while Vapor pools terminal panes:
vapor harness import
vapor claude
vapor codex`,
        },
      },
    ],
    faqs: [
      {
        question: "Why is Cline or Roo Code often more expensive per month than Claude Code or Codex CLI?",
        answer:
          "Compare the billing method used by your chosen extension with the sign-in used by the vendor CLI. Count cache reads, fresh input, and output separately. The editor where you type the request does not determine the price.",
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
      "Claude Code teams coordinate work among Claude sessions. Cowork handles work with files in a desktop environment. Vapor can choose among subscriptions when you launch coding agents.",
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
        heading: "Split one assignment among several agents",
        paragraphs: [
          "In Cowork, start with a folder and the deliverable you want. In a coding client, point to the repository and name the test that should pass. For a recurring check, give a Vapor Mission the brief, cadence, and fuel allowance.",
        ],
        bullets: [
          "Non-repository office, spreadsheet, and file-organization tasks (Claude Cowork).",
          "Divide a review into independent questions and ask for one report from each reviewer.",
        ],
      },
      {
        id: "why-cross-vendor-swarms-win",
        heading: "Coordinating long-running work across providers and worktrees",
        paragraphs: [
          "Several agents sharing a sign-in draw on the same allowance. Their usage depends on how much context each reads and how many model calls each makes. Four reviewers may have very different costs.",
          "Run agents in separate Git worktrees and tile their sessions in Rex panes. When an agent needs a decision, read its Forum question in the terminal or on Mac. In Vapor for Mac 0.11.2 or later, open Forum on the connected host and select the question. Choose Keep as project decision before you answer if other sessions should use the reply.",
        ],
        codeBlock: {
          title: "Coordinate cross-vendor panes with Vapor Forum and pooled logins",
          lang: "bash",
          code: `vapor harness import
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
      "Start in a hosted builder if you need a working preview. Before moving the project into a repository, check how to reproduce its build, data, and deployment.",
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
        "Usage against the selected coding subscription",
        "Check which actions consume plan credits",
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
        heading: "Test a design before choosing its implementation",
        paragraphs: [
          "A browser prototype can settle a question about a form before you choose a storage layer. Ask a colleague to submit the form twice and explain what they expect to happen.",
        ],
        bullets: [
          "Send the proposed flow to someone without a local development environment.",
          "Instant hosted preview URLs for standard React + Tailwind + Supabase templates.",
        ],
      },
      {
        id: "graduating-to-verified-agentic-engineering",
        heading: "Check the exported project locally",
        paragraphs: [
          "Before exporting a project, check whether a new checkout can build without the hosted preview. Identify the environment variables, database migrations, and deployment steps it relies on.",
          "Ask the agent to make one small change and run the project’s tests from that checkout. Review the diff before transferring deployment responsibilities.",
        ],
        codeBlock: {
          title: "Clone an exported prototype and run verified local agents",
          lang: "bash",
          code: `git clone git@github.com:org/exported-app.git && cd exported-app
printf '@AGENTS.md\\n' > CLAUDE.md
vapor harness import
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
      "Choose a personal assistant by how you reach it and what it remembers. For recurring repository work, compare how a Vapor Mission keeps a brief and limits spending.",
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
        "Vapor Browser (macOS WebKit, --epoch checks, and sign-in handoff)",
      ],
      [
        "Budget & human Q&A",
        "Provider API spend alerts + chat replies in Telegram/Slack",
        "Token usage tracking + Telegram/Discord/Slack/CLI gateway",
        "Daily fuel allowances and replies in Vapor Forum",
      ],
    ],
    sections: [
      {
        id: "where-openclaw-and-hermes-differ",
        heading: "Choose how a recurring request arrives",
        paragraphs: [
          "OpenClaw can connect a persistent assistant to messaging channels such as WhatsApp and Telegram. Start there if the question usually arrives in a conversation away from the repository.",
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
        heading: "Set a budget for a recurring repository check",
        paragraphs: [
          "For recurring work, compare the cost of one pass with the budget you can sustain over a week. Measure both busy and quiet runs.",
          "Give a Vapor Mission a brief and a fuel allowance. Ask it to inspect a project at a chosen interval and bring a question to Forum if a decision needs your input. A pass also needs a working host, Rex, and an eligible subscription.",
        ],
        codeBlock: {
          title: "mac-mini-stack.sh",
          lang: "bash",
          code: `# Share isolated WebKit profiles with OpenClaw/Hermes via ClawHub
npx clawhub@latest install vapor-browser

# Set the daily allowance and pass estimate in your project directory.
vapor harness import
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
        question: "What happens when a Mission spends more fuel than estimated?",
        answer:
          "The active pass can finish. Vapor waits to start the next pass until its estimate fits the available fuel. Vapor Trail measures usage at reference API rates (1 fuel = $0.01), so the allowance controls when work can start. Your provider sets the bill.",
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
      "OpenClaw can receive requests through messaging channels. Claude Code works from a project directory. Decide where requests should arrive and which files the agent may change.",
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
        "API charges depend on provider, model, and usage",
        "Plan fees and any extra usage charges",
        "Routes all three clients at launch. Can switch Claude Code or Codex at a limit.",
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
        heading: "Compare the cost of a recurring check",
        paragraphs: [
          "Suppose an assistant checks a queue hourly. Measure the cost of finding an empty queue as well as the cost of handling an item. Those quiet runs can account for most of the calls.",
          "For Claude Code on a subscription, check which runs use the same quota as your interactive work. For a metered model, price the input and output of the same checks.",
        ],
      },
      {
        id: "closing-the-always-on-gap-with-vapor",
        heading: "Give a recurring check a stopping condition",
        paragraphs: [
          "A repository check needs a place to run, a trigger, and a condition that ends the work. For a dependency update, that condition could be a published release containing the fix.",
          "A Vapor Mission keeps the brief and the fuel budget on the host. A pass can wait for the next scheduled check or a response from the project owner. The host must remain available to do the work.",
        ],
        codeBlock: {
          title: "pooled-claude-mission.sh",
          lang: "bash",
          code: `vapor harness import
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
    source: { label: "Grok Build’s guide to legacy Cursor subscriptions", href: "https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans" },
    eyebrow: "IDE vs. terminal · Workflow comparison",
    summary:
      "Use Cursor to refine a change while you type. Use Codex CLI to give an agent a change to make and review the resulting diff in your preferred editor.",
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
        "Where to check the cost",
        "The subscription or API billing configured for Codex",
        "The selected editor plan and usage charges",
        "The subscription chosen for the coding client",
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
        "Managed panes, Forum claims, and Claude Code or Codex handoffs",
      ],
    ],
    sections: [
      {
        id: "when-cursor-wins",
        heading: "Use Cursor to inspect an edit in place",
        paragraphs: [
          "When you are actively typing code by hand, sculpting UI styling line by line, or stepping through an unfamiliar codebase with Visual Studio Code debuggers and LSP hovers, Cursor's low-latency tab completion and inline hunk accept/reject UI provide tighter visual feedback than any terminal loop.",
          "Cursor also lets you switch models mid-thread inside one GUI without managing separate provider accounts, up until your monthly included credit pool shifts to usage-based billing.",
        ],
      },
      {
        id: "when-codex-and-vapor-win",
        heading: "Run Codex from the repository",
        paragraphs: [
          "For a failing integration test, start Codex in the checkout where the failure occurs. Give it a command to reproduce the result and review the diff before running the test again.",
          "Vapor can choose a subscription for Codex or Claude Code when either starts. If a Codex session hits a limit, Vapor tries an available banked reset before preparing a replacement.",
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
          "Sign in with ChatGPT to use the allowance on your plan. An API key can put the work on a separate bill. Check the active sign-in and any extra usage settings before comparing costs.",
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
    source: { label: "Grok Build’s guide to legacy Cursor subscriptions", href: "https://docs.grok.com/build/agents-window/account/pricing/legacy-cursor-plans" },
    eyebrow: "IDE vs. terminal · Multi-agent comparison",
    summary:
      "Compare a change that needs both an edit and a browser check. Watch how Cursor and Antigravity let you intervene and inspect the result before accepting it.",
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
        "Check the Google plan used by Antigravity",
        "Check included editor usage and any overage rules",
        "Shows available quota on enrolled subscriptions",
      ],
      [
        "Browser verification",
        "Built-in browser subagent (Chrome-based) or Vapor Browser skill",
        "MCP browser servers or simple embedded preview",
        "Shared WebKit profiles on macOS for Antigravity, Claude Code, and Codex",
      ],
      [
        "Cost & transcript audit",
        "JSONL transcripts in ~/.gemini/antigravity-cli/brain/",
        "Opaque credit burn dashboard in account settings",
        "Vapor Trail estimates API costs from local usage records",
      ],
    ],
    sections: [
      {
        id: "antigravity-artifacts-vs-cursor-inline",
        heading: "Compare an implementation plan with an inline edit",
        paragraphs: [
          "For an edit you can describe by pointing at a few lines, try Cursor’s inline suggestions. Inspect how the change fits the surrounding function.",
          "For a change that crosses files, ask Antigravity to propose a plan and identify the verification steps. Try the same change with Cursor and compare the evidence each returns.",
        ],
      },
      {
        id: "pooling-agy-with-vapor",
        heading: "Running agy CLI alongside Claude Code and Codex in Vapor",
        paragraphs: [
          "Use separate worktrees if the agents will make changes at the same time. Vapor can select a subscription for each client at launch. Mid-session handoffs apply to Claude Code and Codex.",
          "Vapor Trail indexes usage from Antigravity, Claude Code, and Codex on your machine. The default sync leaves out prompt text. Run vapor trail status to see how many metered calls it could price.",
        ],
        codeBlock: {
          title: "pool-antigravity-vapor.sh",
          lang: "bash",
          code: `vapor harness import
vapor agy
vapor trail sync && vapor trail status`,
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
          "Yes. Put shared build commands and review rules in the project’s AGENTS.md. Check which files the selected client loads before relying on them for an important instruction.",
      },
    ],
    relatedToolSlug: "context-window-and-compaction-simulator",
    relatedDocSlug: "install-and-update-claude-code-codex-and-antigravity",
    relatedBlogSlug: "measuring-ai-subscription-subsidies",
  },
  {
    ...navMeta("aws-kiro-spec-driven-ide-vs-vapor"),
    source: { label: "Kiro’s guide to specs", href: "https://kiro.dev/docs/specs/" },
    eyebrow: "Verification & review · Spec-driven engineering",
    summary:
      "Kiro helps turn a feature request into a design and implementation steps. A shared spec can keep the requirement connected to tests after the feature ships.",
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
        "CI can check citations. A test must check the behavior.",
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
        heading: "Decide what a duplicate means",
        paragraphs: [
          "Consider an importer that receives the same record twice. Writing down the expected outcome before implementation forces a choice between rejecting the second copy and updating the first.",
          "Kiro's IDE hooks also automate routine chores when files change, such as refreshing documentation stubs or running unit tests on save.",
        ],
      },
      {
        id: "why-prose-specs-are-not-verification",
        heading: "Connect a requirement to a test",
        paragraphs: [
          "A design can specify how to handle a duplicate. A test can send the same record twice and count how many records remain. Keep both when the choice affects other clients.",
          "Vapor gives shared requirements stable identifiers in vapor-spec. A reference connects a requirement to a test. To verify that the test catches a duplicate, run it against a version that accepts both copies.",
        ],
        codeBlock: {
          title: "verify-site.sh",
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
    relatedBlogSlug: "spec-driven-development-tools",
  },
  {
    ...navMeta("claude-code-ui-wrappers-vs-vapor"),
    eyebrow: "IDE vs. terminal · Desktop & GUI orchestration",
    summary:
      "Start with where the code lives. A chat window, a remote client for Claude Code, and a local terminal give you different ways to inspect files and approve changes.",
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
        "Apple silicon menu bar app with a session window",
      ],
    ],
    sections: [
      {
        id: "claude-vs-claude-code",
        heading: "Choose between a conversation and a repository session",
        paragraphs: [
          "Standard Claude (claude.ai and the chat tab of Claude Desktop) runs in Anthropic's cloud without direct access to your local compiler toolchain, Git worktrees, SSH keys, or localhost dev servers. Claude Code runs locally on your workstation inside your repository, reading files, executing tests, and committing verified diffs against the same Pro or Max subscription.",
          "Community 'Claude Code UI' projects wrap that CLI in a localhost React dashboard so developers can browse sessions in a browser or on a phone over Tailscale. The trade-off is losing raw PTY responsiveness, interactive diff/permission prompts, and cross-vendor resilience.",
        ],
      },
      {
        id: "native-mac-dispatch-with-vapor",
        heading: "Return to a running session on a Mac",
        paragraphs: [
          "On a Mac with Rex, press ⌘⇧V to dispatch a prompt. Open the session window with ⌘O to see which session needs input and how much quota remains.",
          "When you step away from your desk, Vapor Pro's outbound-only Cloud Relay lets a paired iPhone check Mission fuel balances and answer blocking Forum questions without opening inbound ports on your workstation.",
        ],
        codeBlock: {
          title: "vapor-mac-and-tui.sh",
          lang: "bash",
          code: `# On a fresh Mac, sign in to your clients before importing them.
${MAC_HOST_SETUP}
vapor`,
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
    relatedBlogSlug: "above-the-harness",
  },
  {
    ...navMeta("playwright-tohavescreenshot-vs-visual-linting"),
    eyebrow: "UI verification · Playwright visual testing",
    summary:
      "Use a screenshot assertion when the intended appearance is known. Run a layout check when you need to catch overflow or unreadable text before approving a baseline.",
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
        heading: "Reproduce a screenshot difference in CI",
        paragraphs: [
          "Playwright's expect(page).toHaveScreenshot() is fast to drop into an existing test suite, but its golden PNGs encode OS-specific subpixel font hinting, scrollbar chrome, and GPU compositing. Snapshots generated on an Apple silicon Mac routinely fail inside Linux Docker CI with 1% to 3% pixel diffs, forcing teams to either run Docker locally just to update snapshots or raise maxDiffPixelRatio until real regressions slip through.",
          "Even more importantly, pixel diffing only detects change from a prior approved image. When a coding agent builds a new pricing card, responsive drawer, or footer bar from scratch, there is no baseline to compare against, so clipped buttons, 20px non-collapsing doubled gutters, and faint text are written straight into the new golden file.",
        ],
      },
      {
        id: "why-axe-core-alone-misses-layout",
        heading: "Combine accessibility and layout checks",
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
        heading: "Add a layout check to a Playwright suite",
        paragraphs: [
          "Run the application locally with the same fixtures Playwright uses. Check the page at the widths your visitors use and keep the resulting screenshot with the finding.",
        ],
        codeBlock: {
          title: "Inspect a local preview with vlint",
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
          "No. Use Playwright to verify what happens when a visitor submits a form. Use vlint to inspect the result for clipping, overlap, and contrast problems.",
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
      "A hosted visual review service helps a team approve intended changes. A local check can catch an overlap before the first screenshot goes up for review.",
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
        "MIT-licensed CLI for local use and CI",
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
          "If a component library has multiple themes, start with a change that should be visible in only one of them. Compare how the tools group the results for review.",
        ],
      },
      {
        id: "visual-linting-vs-screenshot-platforms",
        heading: "Choosing between deterministic visual linting and screenshot diff platforms",
        paragraphs: [
          "A layout check can detect a button outside the viewport without needing a reference image. A screenshot comparison can show that a designer’s intended icon changed even when its size stayed the same.",
        ],
        bullets: [
          "Use both for an important flow. Inspect the first version for layout problems and save an approved screenshot for changes that need visual review.",
          "Use Chromatic or Percy if you maintain a multi-team Storybook design system that specifically requires human designer sign-off on cross-engine Safari/Firefox/Chrome aesthetics.",
          "Use Argos CI or Lost Pixel if you want open-core hosted screenshot history alongside Playwright or Storybook without enterprise Applitools seat pricing.",
        ],
      },
      {
        id: "ci-migration-quickstart",
        heading: "Check a preview in GitHub Actions",
        paragraphs: [
          "Start the preview server in CI, load the same example data as in development, and run vlint at desktop and phone widths. Save the report with the build so a reviewer can open the finding.",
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
          "Yes. The MIT-licensed CLI runs locally or in your own CI. Choose where to store screenshots and reports. A page under test may itself load external resources.",
      },
      {
        question: "How is vlint different from Applitools Visual AI?",
        answer:
          "A screenshot comparison answers what changed relative to an approved image. A layout check asks whether a control is clipped, covered, or hard to read on the current page. A change can pass one check and fail the other.",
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
    source: { label: "Google’s Gemini CLI access changes", href: "https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/" },
    eyebrow: "Coding harnesses · Gemini CLI vs. Antigravity vs. Claude & Codex",
    summary:
      "Check how you sign in before choosing a Google CLI. Personal subscriptions and organization licenses have different access rules. Vapor launches Antigravity through agy.",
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
        "Check organization license or API billing",
        "Google AI Pro and Ultra, subject to regional availability",
        "Choose an eligible subscription at launch",
      ],
      [
        "Instruction files",
        "GEMINI.md or configured AGENTS.md",
        "AGENTS.md + .gemini/skills/*/SKILL.md",
        "One root AGENTS.md + @AGENTS.md bridge",
      ],
      [
        "Quota limit recovery",
        "Depends on authentication and billing",
        "Per-login AI Pro / AI Ultra rolling quota",
        "Live in-place rotation in the same terminal pane",
      ],
    ],
    sections: [
      {
        id: "gemini-cli-vs-antigravity",
        heading: "How Gemini CLI differs from Google Antigravity",
        paragraphs: [
          "Google ended personal Gemini CLI access through Gemini Code Assist for individuals and Google AI Pro and Ultra on June 18, 2026. Its announcement distinguishes organization licenses.",
          "For personal use, Google directs developers to Antigravity CLI. Verify that agy opens from the terminal before importing the subscription into Vapor.",
        ],
      },
      {
        id: "1m-context-reconnaissance-and-pooling",
        heading: "Pass a review between coding agents",
        paragraphs: [
          "A review can begin in one client and finish in another. Save the files under review, the test command, and the decision you want checked in the project.",
          "Vapor can start Antigravity, Claude Code, and Codex. Use vapor agy for Antigravity. That command does not launch Gemini CLI.",
        ],
        codeBlock: {
          title: "bridge-gemini-claude-codex.sh",
          lang: "bash",
          code: `# Check instruction files for edits before changing them.
printf '@AGENTS.md\\n' > CLAUDE.md
git status --short -- AGENTS.md CLAUDE.md GEMINI.md

# Pool Claude, Codex, and Antigravity logins locally:
vapor harness import
vapor agy`,
        },
      },
    ],
    faqs: [
      {
        question: "Is Google Gemini CLI free to use in the terminal?",
        answer:
          "The personal Google sign-in allowance ended on June 18, 2026. Check your organization’s Gemini Code Assist license or use Antigravity CLI for personal access.",
      },
      {
        question: "Can Gemini CLI, Claude Code, and Codex CLI share one instruction file?",
        answer:
          "Yes. Author your build, test, and repository rules once in AGENTS.md (read natively by Codex CLI and Antigravity), write @AGENTS.md inside CLAUDE.md for Claude Code, and either symlink GEMINI.md -> AGENTS.md or set contextFileName to AGENTS.md in .gemini/settings.json.",
      },
      {
        question: "Which terminal coding harness has the lowest cache-read cost?",
        answer:
          "Compare the exact models and context tier. The rate table in the agent cost calculator shows $0.10 per million tokens read from cache for GPT-6.2 Sol at its base rate. Fresh input, cache writes, and output can outweigh that difference.",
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
      "Compare who maintains each forge, which license applies, and whether your workflows run on the target installation. Test a pull request before moving a repository.",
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
        "Read commit statuses and request a squash for the expected head",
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
          "Vapor uses one adapter for Forgejo, Gitea, and Codeberg. Give it the review URL to track a change. The landing path checks the head commit and can request a squash with that commit ID. Repository rules and permissions decide whether it succeeds.",
        ],
        codeBlock: {
          title: "Check which forges your installation supports",
          lang: "bash",
          code: `vapor prs forges
vapor land --list`,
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
    source: { label: "AWS CodeCommit availability history", href: "https://docs.aws.amazon.com/codecommit/latest/userguide/history.html" },
    eyebrow: "Git forges · Migration & multi-forge comparison",
    summary:
      "AWS accepts new CodeCommit customers. If you’re comparing alternatives, start with your review process and how you’ll move open pull requests alongside Git history.",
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
        "Available to new and returning customers",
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
          "AWS reopened CodeCommit to new customers in November 2025. Teams evaluating it can decide on the merits of its review workflow and integration with AWS Identity and Access Management.",
          "A Git mirror carries commits and refs. Review conversations, branch policies, and approval rules need their own migration plan. Test one repository and compare permissions before switching the default remote.",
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
        heading: "Track reviews during a migration",
        paragraphs: [
          "Choose a repository with open reviews. Decide which reviews will finish on CodeCommit and which will reopen on the destination. Keep links between the two records.",
          "Vapor's multi-forge engine supports AWS CodeCommit directly via the local aws CLI (using your active AWS_PROFILE or IAM role credentials) alongside GitHub, GitLab, Forgejo, Gerrit, and SourceHut. Coding agents run the exact same vapor prs track and vapor land commands on both legacy CodeCommit URLs and target-forge URLs, pinning --source-commit-id on CodeCommit squash merges and evaluating CodeCommit approval rules automatically.",
        ],
        codeBlock: {
          title: "Inspect remote branches and tags before choosing a destination",
          lang: "bash",
          code: `# In a clone with the CodeCommit repository configured as origin
git ls-remote --heads --tags origin
vapor land --forges`,
        },
      },
    ],
    faqs: [
      {
        question: "Is AWS CodeCommit shut down for existing customers?",
        answer:
          "AWS supports CodeCommit for new and returning customers. Check service availability in your target region before planning a migration.",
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
    ...(page.source ? ["", `[${page.source.label}](${page.source.href})`] : []),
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
