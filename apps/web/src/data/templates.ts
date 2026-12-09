// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { TEMPLATE_NAV_ITEMS, type TemplateNavItem } from "./template-nav";

export interface TemplateFileBlock {
  readonly filename: string;
  readonly lang: string;
  readonly content: string;
}

export interface TemplateFaq {
  readonly question: string;
  readonly answer: string;
}

export interface TemplatePageSpec extends TemplateNavItem {
  readonly verifiedAt: string;
  readonly summary: string;
  readonly estimatedTokens: number;
  readonly compatibleHarnesses: readonly string[];
  readonly installCommand: string;
  readonly files: readonly TemplateFileBlock[];
  readonly whyItWorks: readonly string[];
  readonly faqs: readonly TemplateFaq[];
  readonly relatedToolSlug: string;
  readonly relatedDocSlug: string;
}

interface TemplateDetail {
  readonly summary: string;
  readonly compatibleHarnesses: readonly string[];
  readonly installCommand: string;
  readonly files: readonly TemplateFileBlock[];
  readonly whyItWorks: readonly string[];
  readonly faqs: readonly TemplateFaq[];
  readonly relatedToolSlug: string;
  readonly relatedDocSlug: string;
}

const VERIFIED_DATE = "2026-12-08";

function estimateTokens(files: readonly TemplateFileBlock[]): number {
  const chars = files.reduce((sum, f) => sum + f.content.length, 0);
  return Math.max(40, Math.ceil(chars / 4));
}

const TEMPLATE_DETAILS: Record<string, TemplateDetail> = {
  "karpathy-minimal-claude-md-and-agents-md": {
    summary:
      "Bloated 4,000-token CLAUDE.md files burn prompt-cache budget on every turn and cause coding models to ignore critical build gates buried in prose. Keep a single razor-lean AGENTS.md under 500 tokens stating only non-obvious invariants, surgical diff discipline, and exact verification commands, then point CLAUDE.md at @AGENTS.md.",
    compatibleHarnesses: ["Claude Code", "Codex CLI", "Antigravity", "Cursor", "OpenCode"],
    installCommand: `curl -fsSL https://vapor.town/templates/karpathy-minimal-claude-md-and-agents-md.md -o .vapor-template.md
printf '@AGENTS.md\\n' > CLAUDE.md`,
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Repository Agent Instructions

## Core Engineering Discipline
- State assumptions explicitly before editing when requirements are ambiguous.
- Touch only the files required by the prompt; do not reformat unrelated modules or invent speculative abstractions.
- Every bug fix starts with a failing reproduction test and ends with the full verification suite green.

## Commands
- Typecheck: \`npm run typecheck\`
- Unit & property tests: \`npm test\`
- Build & bundle budgets: \`npm run build && npm run budgets\`

## Progressive Skills
- Browser verification & sign-in flows: read \`.agents/skills/vapor-browser/SKILL.md\`
- Token cost & session ledger: run \`trail status --days 7\``,
      },
      {
        filename: "CLAUDE.md",
        lang: "markdown",
        content: `@AGENTS.md`,
      },
    ],
    whyItWorks: [
      "One file of truth: OpenAI Codex CLI, Google Antigravity, OpenCode, and Cursor read AGENTS.md natively, while Claude Code resolves the 1-line @AGENTS.md import.",
      "Zero redundant style lectures: linters and typecheckers enforce formatting deterministically, freeing your 500-token primer for architecture invariants.",
      "Domain playbooks live inside .agents/skills/<name>/SKILL.md so they enter context only on the turns that actually need them.",
    ],
    faqs: [
      {
        question: "Why use @AGENTS.md inside CLAUDE.md instead of a symlink?",
        answer:
          "Windows checkouts without developer-mode symlink privileges turn Git symlinks into plain-text path strings, whereas Claude Code's native @AGENTS.md import directive works identically across macOS, Linux, and Windows.",
      },
      {
        question: "What is the ideal token ceiling for a root AGENTS.md file?",
        answer:
          "Aim for 300 to 750 tokens. Anything over 1,000 tokens usually mixes universal repo commands with specialized runbooks (database migrations, release tagging, UI testing) that belong in on-demand SKILL.md files.",
      },
    ],
    relatedToolSlug: "agents-md-token-auditor",
    relatedDocSlug: "portable-agents-md-and-claude-md",
  },
  "best-claude-code-skills-and-mcp-servers": {
    summary:
      "Loading five large MCP servers globally can inject 20,000 to 45,000 tokens of JSON tool schemas into Turn 1 before you type a word. Replacing chatty global MCP servers with progressive-disclosure SKILL.md CLI playbooks (plus one scoped per-repo .mcp.json where stateful binary IPC genuinely helps) cuts per-session overhead by 85%+.",
    compatibleHarnesses: ["Claude Code", "Codex CLI", "Antigravity", "OpenClaw"],
    installCommand: `npx skills add vaportown/vaportown
npx skills add vaportown/vapor-browser
npx skills add vaportown/vapor-trail`,
    files: [
      {
        filename: ".agents/skills/repo-ops/SKILL.md",
        lang: "markdown",
        content: `---
name: repo-ops
description: GitHub PR checks, isolated WebKit verification, and local token spend checks via CLI.
---

# Repository Operations Skill

1. **GitHub PRs & CI:** Prefer \`gh pr create\`, \`gh pr checks <num> --watch\`, and \`gh run view --log-failed\` over the 40-tool GitHub MCP schema.
2. **Authenticated Web Verification:** Run \`vapor-browser open <url> --profile staging\`, \`vapor-browser snapshot <tab>\`, and \`vapor-browser close <tab>\`.
3. **Token Spend Check:** Run \`trail sync && trail status --days 7\` to inspect four-bucket prompt-cache hit rates.`,
      },
      {
        filename: ".mcp.json",
        lang: "json",
        content: `{
  "mcpServers": {}
}`,
      },
    ],
    whyItWorks: [
      "Progressive disclosure: an idle SKILL.md costs ~28 tokens for its YAML name and description until the agent opens it.",
      "Composable Unix stdout: agents can pipe gh, git, jq, rg, trail, and vapor-browser output cleanly without 50 KB raw JSON MCP responses flooding context.",
      "Works identically across Claude Code, Codex CLI, Antigravity, and ClawHub agents.",
    ],
    faqs: [
      {
        question: "When is an MCP server still better than a CLI skill?",
        answer:
          "Use a project-scoped MCP server when an integration holds an expensive in-memory index or stateful remote OAuth connection that has no fast local CLI binary, and disable it globally in projects that do not use it.",
      },
      {
        question: "Where can I install verified open-source SKILL.md packages?",
        answer:
          "Install directly from GitHub via skills.sh (npx skills add <org>/<repo>) or from ClawHub (npx clawhub@latest install <slug>).",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "cli-skills-and-mcp-setup",
  },
  "claude-code-hooks-and-guardrails": {
    summary:
      "Claude Code lifecycle hooks (.claude/settings.json) run deterministic shell checks before dangerous tool calls (PreToolUse), format edited files automatically (PostToolUse), and verify test gates before an agent finishes its turn (Stop) without burning LLM tokens on reminders.",
    compatibleHarnesses: ["Claude Code", "Vapor Plugins (Cross-Harness)"],
    installCommand: `mkdir -p .claude
curl -fsSL https://vapor.town/templates/claude-code-hooks-and-guardrails.md -o .claude/HOOKS_REFERENCE.md`,
    files: [
      {
        filename: ".claude/settings.json",
        lang: "json",
        content: `{
  "permissions": {
    "allow": [
      "Bash(npm test*)",
      "Bash(npm run typecheck*)",
      "Bash(git status*)",
      "Bash(git diff*)"
    ],
    "deny": [
      "Read(.env*)",
      "Bash(rm -rf /*)",
      "Bash(git push --force*)"
    ]
  },
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash",
        "hooks": [
          {
            "type": "command",
            "command": "jq -r '.tool_input.command // empty' | grep -Eqv '(git reset --hard|DROP TABLE)'"
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "npm run typecheck"
          }
        ]
      }
    ]
  }
}`,
      },
    ],
    whyItWorks: [
      "Deterministic exit-code enforcement: a non-zero PreToolUse hook blocks destructive shell commands even if a prompt injection slips past model judgment.",
      "Scoped permissions.allow rules eliminate repetitive approval prompts without resorting to --dangerously-skip-permissions.",
      "Pair with ~/.config/vapor/plugins/ lifecycle JSON hooks when you want session rotation and completion events unified across Claude Code, Codex, and Antigravity.",
    ],
    faqs: [
      {
        question: "What exit code blocks a tool call in a Claude Code PreToolUse hook?",
        answer:
          "Exit code 2 blocks the tool execution and feeds stderr back to Claude Code so the model can adjust its command safely without crashing the session.",
      },
      {
        question: "Do .claude/settings.json hooks also apply to Codex CLI?",
        answer:
          "No, .claude/settings.json is specific to Claude Code. For Codex CLI, enforce kernel filesystem and network boundaries via macOS Seatbelt / Linux Landlock flags in ~/.codex/config.toml, and unify cross-provider events with Vapor plugins.",
      },
    ],
    relatedToolSlug: "agent-sandbox-policy-builder",
    relatedDocSlug: "hooks-and-cross-agent-lifecycle",
  },
  "typescript-nextjs-and-react": {
    summary:
      "A production TypeScript and React (Vite, TanStack Router, or Next.js App Router) AGENTS.md blueprint enforcing strict noUncheckedIndexedAccess typing, zero-dependency WAI-ARIA accessibility, fast-check property tests, and gzip bundle ratchets.",
    compatibleHarnesses: ["Claude Code", "Codex CLI", "Antigravity", "Cursor"],
    installCommand: `curl -fsSL https://vapor.town/templates/typescript-nextjs-and-react.md -o .vapor-ts-template.md`,
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# TypeScript & React Agent Blueprint

## Type & Runtime Invariants
- Compile cleanly under \`strict: true\` and \`noUncheckedIndexedAccess: true\`; never introduce \`any\` or unsafe \`as unknown as\` casts without a runtime validator.
- Keep route shells small: put static navigation metadata in slim \`*-nav.ts\` modules and lazy-load heavy route payloads.
- All interactive controls require keyboard navigation, visible \`:focus-visible\` rings, and WCAG AA contrast (>= 4.5:1).

## Verification Gates
1. \`npm run typecheck\`
2. \`npm run test:unit && npm run test:pbt\` (use \`fast-check\` for parsers, routers, and state machines)
3. \`npm run build\` (verify SSR prerendered HTML and bundle size budgets)`,
      },
      {
        filename: "CLAUDE.md",
        lang: "markdown",
        content: `@AGENTS.md`,
      },
    ],
    whyItWorks: [
      "Explicitly prevents the #1 React bundle regression caused by coding agents: importing multi-hundred-kilobyte data catalogs directly into the root layout shell.",
      "Directs agents toward fast-check property tests on pure domain modules instead of brittle DOM snapshot tests.",
      "Stays under 180 tokens so 99.9% of your context window remains free for real code.",
    ],
    faqs: [
      {
        question: "Should I still keep .cursor/rules/*.mdc alongside AGENTS.md?",
        answer:
          "Modern Cursor versions read root AGENTS.md directly. Keep .cursor/rules/*.mdc only when you need path-globbed overrides for a specific subdirectory (for example packages/db/*.sql).",
      },
      {
        question: "Why require fast-check property tests in TypeScript repos?",
        answer:
          "Agents frequently pass three hand-picked example assertions while missing Unicode, empty-string, or boundary-integer edge cases; a 100-run fast-check property catches counterexamples in milliseconds.",
      },
    ],
    relatedToolSlug: "agents-md-token-auditor",
    relatedDocSlug: "structured-agent-skills-and-tdd-workflows",
  },
  "rust-cargo-and-workspace": {
    summary:
      "A compact Rust and Cargo workspace AGENTS.md blueprint built for multi-crate CLIs, daemons, and SQLite/Tokio services enforcing zero clippy warnings, proptest invariants, safe error propagation, and fast incremental check loops.",
    compatibleHarnesses: ["Claude Code", "Codex CLI", "Antigravity", "Cursor"],
    installCommand: `curl -fsSL https://vapor.town/templates/rust-cargo-and-workspace.md -o .vapor-rust-template.md`,
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Rust Cargo Workspace Instructions

## Architecture & Safety Rules
- Forbid \`.unwrap()\` and \`.expect()\` in library and daemon crates; return typed \`thiserror\` / \`Result\` errors and reserve panics for test assertions.
- No \`unsafe\` blocks unless explicitly justified by a \`// SAFETY:\` invariant comment and covered by Miri or property tests.
- Keep SQLite queries bounded and parameterized; enable WAL mode and busy timeouts on concurrent readers/writers.

## Fast Iteration & Merge Gates
- Fast loop while editing: \`cargo check --workspace --all-targets\`
- Pre-PR gate: \`cargo fmt --all -- --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace\``,
      },
      {
        filename: "CLAUDE.md",
        lang: "markdown",
        content: `@AGENTS.md`,
      },
    ],
    whyItWorks: [
      "Separates the sub-second edit check (cargo check) from the full pre-PR gate so agents do not re-link release binaries on every intermediate step.",
      "Eliminates daemon crashes from casual .unwrap() calls that LLMs habitually copy from documentation snippets.",
      "Pairs cleanly with Codex CLI's adversarial review pass on ownership, lock ordering, and cancellation safety.",
    ],
    faqs: [
      {
        question: "How do parallel coding agents avoid fighting over Cargo's target/ lock?",
        answer:
          "Run each agent in its own Git worktree (vapor launch claude --worktree feat/a), where each checkout owns an independent target/ directory while sharing ~/.cargo/registry and sccache.",
      },
      {
        question: "Which coding agent performs best on Rust borrow-checker and concurrency reviews?",
        answer:
          "Many teams implement features with Claude Code (Opus/Sonnet) for rapid multi-crate refactoring and run an independent Codex CLI review pass on the resulting diff to catch subtle Drop, cancellation, and integer-boundary edge cases.",
      },
    ],
    relatedToolSlug: "routing-toml-simulator",
    relatedDocSlug: "git-worktrees-for-coding-agents",
  },
  "swift-macos-and-appkit": {
    summary:
      "A portable AGENTS.md blueprint for native Apple silicon macOS applications using Swift 6 strict concurrency, layer-backed 120 Hz AppKit / Metal rendering, Sparkle auto-updates, and non-intrusive headless testing.",
    compatibleHarnesses: ["Claude Code", "Codex CLI", "Antigravity"],
    installCommand: `curl -fsSL https://vapor.town/templates/swift-macos-and-appkit.md -o .vapor-swift-template.md`,
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Native macOS Swift & AppKit Instructions

## UI & Performance Standard
- Maintain Swift 6 strict concurrency (\`@MainActor\` isolation on all AppKit view mutations; zero unstructured data races).
- Use layer-backed GPU compositing (\`wantsLayer = true\`, \`layerContentsRedrawPolicy = .onSetNeedsDisplay\`) for 120 Hz ProMotion responsiveness.
- Never steal window focus on the developer's active desktop during automated UI tests; run headless unit suites first.

## Build & Verification
- Headless build & unit tests: \`swift test\` (or \`xcodebuild test -scheme AppUnitTests -destination 'platform=macOS'\`)
- Verify code signing & bundle Info.plist keys (\`CFBundleShortVersionString\`, \`CFBundleVersion\`, \`LSMinimumSystemVersion\`) before tagging releases.`,
      },
    ],
    whyItWorks: [
      "Prevents Swift 6 MainActor isolation warnings before they cascade across dozens of view controllers.",
      "Stops agents from running focus-stealing XCUITest loops on an active workstation without isolation.",
      "Requires Apple silicon Mac hardware (such as a local MacBook or headless Mac mini agent host) because cloud Linux VMs cannot compile Xcode/AppKit targets.",
    ],
    faqs: [
      {
        question: "Can cloud-only coding sandboxes build and test macOS AppKit apps?",
        answer:
          "Linux container sandboxes lack the macOS SDK, AppKit, WebKit, Keychain, and Metal frameworks. Running Vapor locally on a MacBook or an always-on Apple silicon Mac mini gives agents direct native swift build and xcodebuild execution.",
      },
      {
        question: "How do I distribute macOS builds to Homebrew and Sparkle simultaneously?",
        answer:
          "Notarize the signed .app zip on tag push, publish appcast.xml to GitHub Releases for Sparkle auto-updates, and update your Homebrew Cask sha256 from the verified release digest.",
      },
    ],
    relatedToolSlug: "coding-agent-workstation-bootstrap",
    relatedDocSlug: "mac-mini-always-on-coding-agent-host",
  },
  "python-uv-and-fastapi": {
    summary:
      "A zero-bloat Python AGENTS.md blueprint standardizing on uv (never bare pip or global system Python), ruff lint/format, pyright/mypy strict typing, Pydantic v2 boundaries, and Hypothesis property-based tests.",
    compatibleHarnesses: ["Claude Code", "Codex CLI", "Antigravity", "Cursor", "OpenCode"],
    installCommand: `curl -fsSL https://vapor.town/templates/python-uv-and-fastapi.md -o .vapor-python-template.md`,
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Python (uv + ruff + FastAPI) Instructions

## Toolchain & Typing Rules
- Always run Python and dependencies through \`uv run ...\` and \`uv add ...\`; never invoke global \`pip install\` or mutate system site-packages.
- Annotate all public function signatures and validate external JSON/HTTP payloads with Pydantic v2 models.
- Keep async FastAPI routes non-blocking: never call synchronous disk/network I/O on the event loop without \`asyncio.to_thread\` or async drivers.

## Verification Gates
1. \`uv run ruff check . && uv run ruff format --check .\`
2. \`uv run pyright\`
3. \`uv run pytest\` (include Hypothesis \`@given\` tests for parsers and serialization)`,
      },
      {
        filename: "CLAUDE.md",
        lang: "markdown",
        content: `@AGENTS.md`,
      },
    ],
    whyItWorks: [
      "Stops coding agents from polluting global Python environments or generating requirements.txt drift when uv.lock is authoritative.",
      "Catches event-loop blocking bugs (like calling requests.get inside async def) that pass unit tests yet stall production concurrency.",
      "Compact 155-token footprint works identically across every CLI and IDE agent.",
    ],
    faqs: [
      {
        question: "Why explicitly ban bare pip install in AGENTS.md?",
        answer:
          "Without an explicit rule, models frequently default to pip install or python -m pytest from pre-2025 training corpora, bypassing the project's locked .venv managed by uv.",
      },
      {
        question: "How does uv help multi-worktree agent workflows?",
        answer:
          "uv hardlinks wheels from a global content-addressed cache (~/.cache/uv), allowing 4 parallel Git worktrees to create isolated virtualenvs in milliseconds with near-zero extra disk usage.",
      },
    ],
    relatedToolSlug: "agents-md-token-auditor",
    relatedDocSlug: "git-worktrees-for-coding-agents",
  },
  "cloudflare-workers-d1-and-r2": {
    summary:
      "An edge-native AGENTS.md blueprint for Cloudflare Workers, D1 SQLite, R2 object storage, and Durable Objects enforcing Node compat boundaries, D1 100-bound-parameter chunking, static asset routing, and bundle-size budgets.",
    compatibleHarnesses: ["Claude Code", "Codex CLI", "Antigravity"],
    installCommand: `curl -fsSL https://vapor.town/templates/cloudflare-workers-d1-and-r2.md -o .vapor-workers-template.md`,
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Cloudflare Workers, D1 & Durable Objects Instructions

## Edge Runtime Invariants
- Chunk multi-row D1 \`INSERT\` / \`IN (...)\` statements so bound parameters never exceed Cloudflare D1's 100-parameter ceiling per query.
- Keep dev \`wrangler.jsonc\` free of live production secrets or remote email/payment bindings; overlay production bindings only in ephemeral deploy configs.
- Add new SSR or content-negotiated paths to \`assets.run_worker_first\` so static-asset folder redirects (307 trailing slashes) never bypass Worker headers.
- Serve hashed \`/assets/*\` misses as uncached 404s, never HTML SPA fallbacks.

## Verification Gates
- \`npm run typecheck && npm run test:unit && npm run test:integration\`
- \`npm run build && npm run budgets\` (enforce Worker bundle size ceiling)`,
      },
      {
        filename: "CLAUDE.md",
        lang: "markdown",
        content: `@AGENTS.md`,
      },
    ],
    whyItWorks: [
      "Encodes four real-world Cloudflare Workers production pitfalls (D1 100-param limit, 307 static folder redirects, stale chunk HTML fallbacks, and Worker bundle bloat) in 165 tokens.",
      "Keeps local wrangler dev 100% offline-safe while production deploys verify /api/health SHA readback.",
      "Extracted directly from the architecture powering vapor.town.",
    ],
    faqs: [
      {
        question: "Why do prerendered routes sometimes 307-redirect on Cloudflare Workers Static Assets?",
        answer:
          "When dist/client/<route>/index.html exists as a folder and <route> is omitted from assets.run_worker_first, the static asset layer redirects /<route> to /<route>/ before your Worker runs. Listing /<route> and /<route>/* in run_worker_first lets your Worker serve the folder index directly with HTTP 200.",
      },
      {
        question: "Why return 404 instead of SPA index.html on missing /assets/* files?",
        answer:
          "After a rolling deploy, a browser tab requesting an evicted chunk hash that receives text/html with HTTP 200 throws a cryptic MIME-type syntax error instead of triggering clean chunk-reload recovery.",
      },
    ],
    relatedToolSlug: "llms-txt-and-ai-crawler-validator",
    relatedDocSlug: "cloud-relay",
  },
  "playwright-and-vapor-browser-testing": {
    summary:
      "A drop-in SKILL.md playbook teaching coding agents how to verify live UI layouts, WCAG contrast, console/network errors, and authenticated web flows using isolated macOS WebKit profiles in Vapor Browser without touching personal Chrome cookies.",
    compatibleHarnesses: ["Claude Code", "Codex CLI", "Antigravity", "OpenClaw", "Hermes Agent"],
    installCommand: `npx skills add vaportown/vapor-browser
# or via ClawHub:
npx clawhub@latest install vapor-browser`,
    files: [
      {
        filename: ".agents/skills/browser-verify/SKILL.md",
        lang: "markdown",
        content: `---
name: browser-verify
description: Verify live web UI, console errors, and authenticated flows in isolated Vapor Browser WebKit profiles.
---

# Browser Verification Skill

1. **Open & Wait:** \`vapor-browser open <url> --profile dev-verify && vapor-browser wait <tabId>\`
2. **Inspect Compact Accessibility Tree:** \`vapor-browser snapshot <tabId>\` (act using \`@eN --epoch <N>\` refs so stale-DOM clicks fail closed).
3. **Check Console & Network Health:** \`vapor-browser logs <tabId>\` (zero uncaught page errors or unexpected 4xx/5xx responses).
4. **Human Sign-In / 2FA Handoff:** Never type passwords or bypass CAPTCHAs; run \`vapor-browser show <tabId> --message "Complete sign-in, then press Cmd+Return" --wait\`.
5. **Cleanup:** Always close owned tabs when finished (\`vapor-browser close <tabId>\`).`,
      },
    ],
    whyItWorks: [
      "Compact @eN accessibility snapshots use ~10x fewer tokens than raw HTML dumps or multi-megabyte base64 screenshots.",
      "Monotonic --epoch guards eliminate race-condition clicks after client-side SPA re-renders.",
      "Isolates cookies in UUIDv5 macOS WKWebsiteDataStore containers away from your personal browser.",
    ],
    faqs: [
      {
        question: "How does --epoch prevent mis-clicks in dynamic React or Next.js apps?",
        answer:
          "Every DOM mutation or navigation increments the tab's epoch counter. If the page re-renders between snapshot and click, vapor-browser rejects the stale --epoch rather than clicking whatever element shifted under the old selector.",
      },
      {
        question: "What if a corporate SSO login requires hardware WebAuthn vs. TOTP/passcode?",
        answer:
          "TOTP, magic links, SMS, and push 2FA complete smoothly in the native handoff window; macOS WKWebView rejects raw hardware FIDO2 navigator.credentials.get() calls with NotAllowedError.",
      },
    ],
    relatedToolSlug: "mcp-vs-cli-token-estimator",
    relatedDocSlug: "authenticated-browser-workflows-and-human-handoff",
  },
  "monorepo-git-worktrees-and-swarms": {
    summary:
      "An AGENTS.md coordination blueprint for running 2 to 6 concurrent coding agents across isolated Git worktrees, preventing branch clobbering, port collisions, uncommitted file overwrites, and unreviewed force-merges.",
    compatibleHarnesses: ["Claude Code", "Codex CLI", "Antigravity", "Vapor Missions"],
    installCommand: `curl -fsSL https://vapor.town/templates/monorepo-git-worktrees-and-swarms.md -o .vapor-worktrees-template.md`,
    files: [
      {
        filename: "AGENTS.md",
        lang: "markdown",
        content: `# Parallel Worktree & Multi-Agent Rules

## Worktree Isolation
- Never switch branches or run \`git reset --hard\` in a shared primary checkout; perform every feature or fix in its own Git worktree (\`../work/<repo>-<topic>\`).
- Bind ephemeral or worktree-specific local dev ports (\`PORT=0\` or worktree hash offset) rather than killing processes on port 3000/5173 owned by sibling sessions.
- Record cross-session architecture choices in Vapor Forum (\`vapor tui\` -> Forum) so parallel agents share kept decisions without re-asking.

## Delivery & Review
- Rebase or merge cleanly against \`origin/main\`, open a PR with verification receipts, and wait for all required CI and CodeQL checks on the exact head SHA.`,
      },
      {
        filename: "CLAUDE.md",
        lang: "markdown",
        content: `@AGENTS.md`,
      },
    ],
    whyItWorks: [
      "Prevents the classic multi-agent failure where Agent B runs killall node or git checkout -f inside the directory Agent A is actively testing.",
      "Establishes a clear contract for cross-agent adversarial PR review before squash-merging to main.",
      "Pairs directly with Superlogical Rex 2x2 GPU terminal panes and Vapor subscription rotation.",
    ],
    faqs: [
      {
        question: "How many parallel agent worktrees work best on a single developer Mac?",
        answer:
          "Four concurrent worktrees arranged in a 2x2 terminal grid (for example, two feature lanes, one adversarial review lane, and one test/verification lane) maximize throughput while keeping human review cognitive load manageable.",
      },
      {
        question: "How do Git worktrees share node_modules or build caches efficiently?",
        answer:
          "Use pnpm or uv content-addressed stores, Cargo sccache, and shared Turborepo/Nx remote or local disk caches so creating a fresh worktree takes seconds rather than gigabytes of duplicate downloads.",
      },
    ],
    relatedToolSlug: "routing-toml-simulator",
    relatedDocSlug: "git-worktrees-for-coding-agents",
  },
};

export const TEMPLATE_PAGES: readonly TemplatePageSpec[] = TEMPLATE_NAV_ITEMS.map(
  (nav) => {
    const detail = TEMPLATE_DETAILS[nav.slug];
    if (!detail) {
      throw new Error(`Missing TEMPLATE_DETAILS entry for ${nav.slug}`);
    }
    return {
      ...nav,
      ...detail,
      verifiedAt: VERIFIED_DATE,
      estimatedTokens: estimateTokens(detail.files),
    };
  },
);

const TEMPLATE_BY_SLUG = new Map<string, TemplatePageSpec>(
  TEMPLATE_PAGES.map((t) => [t.slug, t]),
);

export function getTemplatePageBySlug(slug: string): TemplatePageSpec | undefined {
  return TEMPLATE_BY_SLUG.get(slug);
}

export function formatTemplatesIndexMarkdown(origin = "https://vapor.town"): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    "# Portable AGENTS.md, CLAUDE.md, & SKILL.md Stack Blueprints",
    "",
    "> Copy-pasteable <800-token repository instruction templates, Claude Code hook recipes, and on-demand CLI skills across TypeScript, Rust, Swift, Python, and Cloudflare Workers.",
    "",
    `- Canonical URL: ${base}/templates`,
    `- Markdown URL: ${base}/templates.md`,
    `- Verified: ${VERIFIED_DATE}`,
    "",
    "---",
    "",
    "## Blueprints",
    "",
  ];
  for (const page of TEMPLATE_PAGES) {
    lines.push(`### [${page.title}](${base}${page.path})`);
    lines.push(`- **Category:** ${page.category} · **Token footprint:** ~${page.estimatedTokens} tokens`);
    lines.push(`- **Raw Markdown:** ${base}${page.mdPath}`);
    lines.push(`- **Summary:** ${page.description}`);
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export function formatTemplatePageMarkdown(
  page: TemplatePageSpec,
  origin = "https://vapor.town",
): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `- **Category:** ${page.category}`,
    `- **Estimated token footprint:** ~${page.estimatedTokens} tokens`,
    `- **Compatible harnesses:** ${page.compatibleHarnesses.join(", ")}`,
    `- **Verified:** ${page.verifiedAt}`,
    `- **Canonical URL:** ${base}${page.path}`,
    `- **Markdown URL:** ${base}${page.mdPath}`,
    "",
    "---",
    "",
    page.summary,
    "",
    "## Quick Install",
    "",
    "```bash",
    page.installCommand,
    "```",
    "",
    "## Blueprint Files",
    "",
  ];
  for (const file of page.files) {
    lines.push(`### \`${file.filename}\``);
    lines.push("");
    lines.push(`\`\`\`${file.lang}`);
    lines.push(file.content);
    lines.push("```");
    lines.push("");
  }
  lines.push("## Why This Structure Works", "");
  for (const bullet of page.whyItWorks) {
    lines.push(`- ${bullet}`);
  }
  lines.push("", "## Frequently Asked Questions", "");
  for (const faq of page.faqs) {
    lines.push(`### ${faq.question}`, "", faq.answer, "");
  }
  lines.push(
    "## Related Vapor Tools & Docs",
    "",
    `- [Audit Your Own AGENTS.md](${base}/tools/${page.relatedToolSlug})`,
    `- [Documentation Guide](${base}/docs/${page.relatedDocSlug})`,
    `- [All Stack Blueprints](${base}/templates)`,
    "",
  );
  return `${lines.join("\n").trimEnd()}\n`;
}
