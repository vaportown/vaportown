// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SYSTEM_PATHS } from "./system-nav";
import { BOOKING_PATH, BOOKING_REQUIREMENT, COMMERCIAL_LICENSING, PORTAL_PATH, ENTERPRISE_BEN, ENTERPRISE_PRICE, ENTERPRISE_STEPS } from "./enterprise";
import { systemMarkdown } from "./systems";
import { BLOG_NAV_ITEMS } from "./blog/manifest";
import { COMPARE_NAV_ITEMS } from "./compare-nav";
import { formatDirectoryMarkdown } from "./directory-markdown";
import { cumulusMarkdown, developerMarkdown } from "./developer-tools";
import { DOC_NAV_ITEMS } from "./doc-nav";
import { formatModelsIndexMarkdown } from "./models";
import { FORGE_COVERAGE } from "./forges";
import { HOME, CLI, BROWSER, BROWSER_COMMANDS, DOWNLOAD, INSTALL, MAC_HOST_SETUP, REPOS, TRAIL_CHECK, TRAIL_COMPATIBILITY } from "./product";
import {
  VLINT_COMPARISON_ROWS,
  VLINT_DOC_PAGES,
  VLINT_FAQ_ITEMS,
  VLINT_FINDINGS_GROUPS,
  VLINT_INSTALL,
} from "./vlint-docs";
import { renderPrivacyMarkdown } from "./privacy";
import { ROUTE_PAGE_META } from "./route-meta";
import { formatTemplatesIndexMarkdown } from "./templates";
import { renderToolsIndexMarkdown } from "./tools/catalog";

export interface MarketingMarkdownDoc {
  readonly fileName: string;
  readonly routePath: string;
  readonly content: string;
}

export function buildMarketingMarkdownDocs(origin: string): readonly MarketingMarkdownDoc[] {
  const base = origin.replace(/\/+$/, "");

  const header = (routePath: string) => {
    const meta = ROUTE_PAGE_META[routePath]!;
    const h1 = routePath === "/" ? "Vapor" : meta.title.replace(/ · Vapor$/, "");
    return [
      `# ${h1}`,
      "",
      `> ${meta.description}`,
      "",
      `- Canonical URL: ${base}${routePath}`,
      `- Markdown URL: ${base}${meta.markdownHref}`,
      `- LLM Index: ${base}/llms.txt`,
      "",
      "---",
      "",
    ].join("\n");
  };

  return [
    { fileName: "developers.md", routePath: "/developers", content: header("/developers") + developerMarkdown(base) },
    { fileName: "cumulus.md", routePath: "/cumulus", content: header("/cumulus") + cumulusMarkdown(base) },
    ...SYSTEM_PATHS.map((path) => ({ fileName: path.slice(1) + ".md", routePath: path, content: systemMarkdown(path) })),
    {
      fileName: "index.md",
      routePath: "/",
      content:
        header("/") +
        [
          `## ${HOME.title}`,
          "",
          HOME.summary,
          "",
          HOME.terms,
          "",
          "### The Field",
          "",
          "We think the computer of the future is the union of human and machine intelligence, and we call that union \"vapor\". You and the agents that work for you share what you know and what you do, and both of you should be able to browse all of it. That body of knowledge and work is your Field. Today Vapor keeps each session it dispatches, each Mission, and each Forum thread with its questions and kept decisions. You read them in Vapor for Mac and `vapor tui`. Your agents list sessions and Missions with the `vapor` command and search sessions and Forum threads with `vapor search`.",
          "",
          `Read [The Vapor Manifesto](${base}/vision.md) for the six theses, computing lineage (1945 to 2026+), verbatim founder prompts, and standing Mission synthesis behind Vapor, alongside the [Velocity Buildlog](${base}/buildlog.md).`,
          "",
          "### Core products in the Vapor suite",
          "",
          `- **Vapor for Mac** (${base}/app, ${REPOS.mac}): macOS menu bar task dispatch (\`⌘⇧V\`), full desktop session window (\`⌘O\`), 2×2 Superlogical Rex pane tiling, and live quota meters.`,
          `- **Vapor CLI** (${base}/harness, ${REPOS.vapor}): Run \`vapor claude\` (or the codex and agy equivalents) in Ghostty, Rex, iTerm2, Kitty, tmux, or Linux SSH with zero HTTP proxying and credentials kept in native vendor directories.`,
          `- **Vapor Browser** (${base}/browser, ${REPOS.browser}): Share a signed-in WebKit profile across coding agents on macOS. Use \`--epoch\` to reject stale clicks and open a native window for sign-in.`,
          `- **Vapor Trail** (${base}/blog/measuring-ai-subscription-subsidies, ${REPOS.trail}): Self-contained CLI (\`trail\`, one binary for macOS and Linux) that indexes local Claude Code, Codex, and Antigravity JSONL transcripts into SQLite with zero prompt bytes stored on disk by default, prices 4 cache classes in cents (1 fuel = $0.01), and calibrates quota runway.`,
          `- **Vapor Music** (${base}/music, ${REPOS.music}): Live WebGL 2 generative score desk and URL-encoded synthesizer scores.`,
          `- **Vapor Forum** (${base}/forum, ${REPOS.forum}): Read project threads, answer questions, and keep decisions.`,
          `- [Developer tools](${base}/developers): Trace requirements with [vapor-spec](${REPOS.spec}) and check documentation changes with [Cumulus](${base}/cumulus).`,
          `- **vlint Visual Linter** (${base}/vlint, ${REPOS.vlint}): Open-source Chromium visual linter (MIT) checking rendered CSS layout, uneven-gutter, edge-sliver, hit-test, and two-picture painted WCAG contrast rules with zero baseline screenshots.`,
          "",
          "### Follow a review after the session ends",
          "",
          "Track upstream changes with `vapor prs`. To watch checks without authorizing a merge, use `vapor land --no-merge` inside a Vapor session. Ask another session a question with `vapor msg`.",
          "",
          `[Check forge support](${base}/blog/multi-forge-pr-shepherd-and-btw-messaging.md) · [Above the harness](${base}/blog/above-the-harness.md)`,
          "",
          `[Missions](${base}/docs/missions.md) let an agent return to a project with a standing brief and a fuel allowance. A pass can wait for fuel, a time you choose, or a reply in Forum.`,
          "",
          "### Quick install",
          "",
          "```sh",
          `# macOS 14+ (Apple silicon): Vapor.app + Vapor Browser + CLI`,
          INSTALL.mac,
          "vapor daemon install",
          "vapor pool import",
          "",
          "# macOS or Linux (x86_64, ARM64): CLI + vapord only",
          INSTALL.cli,
          "```",
          "",
          "### Documentation & Engineering Blog",
          "",
          ...DOC_NAV_ITEMS.map(
            (doc) => `- [${doc.title}](${base}${doc.mdPath}): ${doc.description}`,
          ),
          ...BLOG_NAV_ITEMS.map(
            (post) =>
              `- [${post.title}](${base}/blog/${post.slug}.md): ${post.dek}`,
          ),
          "",
        ].join("\n"),
    },
    {
      fileName: "harness.md",
      routePath: "/harness",
      content:
        header("/harness") +
        [
          `## ${CLI.title}`,
          "",
          CLI.summary,
          "",
          "### Key commands",
          "",
          "- `vapor pool import`: Discover Claude Code, Codex, and Antigravity logins already signed in on this workstation.",
          "- `vapor pool add --id claude:work --provider claude --label work --config-dir <dir>`: Enroll an additional subscription stored in its own native CLI directory.",
          "- `vapor claude` / `vapor codex` / `vapor agy`: Start an interactive coding session backed by your subscription pool.",
          "- `vapor`: Open the full-screen terminal UI (`vapor tui`) displaying 5-hour and weekly meters, Vapor Trail runway estimates, and active sessions.",
          "- `vapor pool claim-reset <account>`: Redeem banked Codex resets over codex app-server JSON-RPC or run the optional macOS Claude reset helper.",
          "- `vapor dispatch \"<prompt>\"`: Tile tasks into 2×2 Superlogical Rex panes using `~/.config/vapor/routing.toml` rules or hook plugins.",
          "- `vapor mission setup`: Discuss a project’s scope, set its pace, and choose what brings it back. Use `vapor mission list` to find it again.",
          "- `vapor land --no-merge` watches without authorizing a merge. Check `vapor land --forges` for service-specific behavior.",
          "- `vapor prs track <url>` follows a review across restarts. Use `vapor prs revivals` to find pending follow-ups.",
          "- `vapor msg send <session-id> <message> --mode btw --expect-reply` / `vapor msg reply <correlation-id> <answer>`: Send non-interrupting `/btw` side-chat alerts and correlated replies between live sessions.",
          "- `vapor doctor --json`: Verify `vapord`, Rex, Vapor Browser, and account sign-ins.",
          "",
          "### Multi-forge coverage matrix (`vapor prs` and `vapor land`)",
          "",
          "| Forge | Item | Auth / CLI | PR Shepherd (`vapor prs`) | Landing (`vapor land`) | Self-hosted |",
          "| --- | --- | --- | --- | --- | --- |",
          ...FORGE_COVERAGE.map(r => `| ${r.forge} | ${r.term} | ${r.auth} | ${r.prs} | ${r.land} | ${r.selfHosted} |`),
          "",
          `[How Vapor watches code reviews across 10 Git forges](${base}/blog/multi-forge-pr-shepherd-and-btw-messaging.md).`,
          "",
          "### Install",
          "",
          "```sh",
          INSTALL.cli,
          "vapor pool import",
          "vapor claude",
          "```",
          "",
        ].join("\n"),
    },
    {
      fileName: "app.md",
      routePath: "/app",
      content:
        header("/app") +
        [
          "## Dispatch and unblock coding agents from Mac and iPhone",
          "",
          "Vapor.app (Apple silicon, macOS 14+, Developer ID signed and notarized) pairs a `⌘⇧V` menu bar launcher with a `⌘O` session window and the optional Vapor for iOS app.",
          "",
          "### Capabilities",
          "",
          "- **Menu bar dispatch (`⌘⇧V`) & desktop window (`⌘O`):** Launch tasks from any app, view Dock badges for blocked sessions, and navigate from the keyboard (J/K, ⌘K, ⌘R).",
          "- **2×2 Superlogical Rex pane tiling:** Places up to four panes per Rex window, reclaims exited slots automatically, and follows `~/.config/vapor/routing.toml` or custom routing plugins.",
          "- **Subscription meters & Trail runway:** Displays live 5-hour and weekly usage bars alongside calibrated Vapor Trail runway hours (“1–4.5h left” or “resets before exhaustion”).",
          "- **Missions:** Open Missions to see the latest pass, its fuel balance, and the reason it will return. Use Vapor for Mac 0.12.0 or later with a host running Vapor 0.7.0 or later. To manage shared fuel pools from a paired device, the host needs a stable Vapor 0.7.2 or later.",
          "- **Paired iPhone (Pro):** Sign in to the free Vapor for iOS app and connect to your host over Cloud Relay. Check Mission progress, answer a Forum question, or send a task to your Mac.",
          "",
          "### Install on macOS 14+ (Apple silicon)",
          "",
          "```sh",
          INSTALL.mac,
          "vapor daemon install",
          "vapor pool import",
          "```",
          "",
        ].join("\n"),
    },
    {
      fileName: "browser.md",
      routePath: "/browser",
      content:
        header("/browser") +
        [
          `## ${BROWSER.title}`,
          "",
          BROWSER.summary,
          "",
          "Vapor Browser runs a local WebKit service on an Apple silicon Mac with macOS 14 or later. Pick separate profile names for work and staging to keep their cookies apart.",
          "",
          BROWSER_COMMANDS,
          "",
          "Run `vapor-browser snapshot` to get the element references and page version. Pass `--epoch` with the next click so the browser can reject it if another agent changes the page.",
          "",
          "### Install",
          "",
          "```sh",
          INSTALL.browser,
          "vapor-browser service install",
          "vapor-browser setup-agents",
          "```",
          "",
        ].join("\n"),
    },
    {
      fileName: "compare.md",
      routePath: "/compare",
      content:
        header("/compare") +
        [
          "## Where Vapor fits in your coding agent stack",
          "",
          "### 1. Subscription pooling and quota rotation",
          "",
          "| Tool | Agents | At a quota limit | Credential storage | Where it beats Vapor |",
          "| --- | --- | --- | --- | --- |",
          "| **Vapor** | Claude Code, Codex, Antigravity | Rotates live in the same terminal pane (Claude & Codex) | Native per-account vendor CLI folders & Keychain | Baseline |",
          "| **claude-swap** | Claude Code | Switches accounts in auto mode | Rewrites default slot or session folders | Windows support; swaps under running PID |",
          "| **cux** | Claude Code | Swaps stored credentials & resumes | Overwrites active macOS Keychain entry | Resumes exact Claude session ID |",
          "| **AgentsRoom** | Claude, Codex, Grok | Hands off via configured switch rule | Isolated per-account folders | Windows, Linux desktop, and Android apps |",
          "| **Auto** | Multi-vendor plans | Routes next API turn across connected plans | Proxies requests & credentials on hosted servers | Per-turn model routing in one chat |",
          "| **CodexBar** | Claude, Codex, Cursor, Gemini | Displays menu bar meters; manual switch | Reads local CLI state | Wider IDE meter coverage (Cursor, Copilot) |",
          "| **Conductor** | Claude Code, Codex | Optional wait-and-resume on same account | Local CLI state (cloud sandboxes take token) | Managed Git worktrees, PR diff UI, cloud sandboxes |",
          "",
          "### 2. Multi-agent workspaces and dispatch",
          "",
          "| Tool | Agents | Interface & terminal | Session management | Where it beats Vapor |",
          "| --- | --- | --- | --- | --- |",
          "| **Vapor** | Claude Code, Codex, Antigravity | Menu bar + `⌘O` Mac window (Rex panes), iOS, or any CLI terminal | Select by available quota and hand off Claude Code or Codex work | Baseline |",
          "| **Claude Code agent view** | Claude Code | Any terminal | Single signed-in subscription per session | Built directly into Claude Code with native worktrees |",
          "| **Codex app** | Codex | Dedicated macOS app | Auto-redeems banked Codex resets; single login | Managed worktrees, scheduled runs, built-in Chromium |",
          "| **T3 Code** | Includes Claude Code, Codex, and OpenCode | Desktop, web, iOS, and Android | Switch agents in a shared thread | Review worktree diffs across devices |",
          "| **Paseo** | Includes Claude Code, Codex, OpenCode, and Antigravity | Desktop, web, mobile, and CLI | Host daemon with optional encrypted relay | Coordinate OpenCode with other agents on Android |",
          "| **cmux** | Any terminal agent | Ghostty-based macOS terminal | No subscription pool or rotation | Vertical tab sidebar and split-pane web inspector |",
          "",
          `[Above the harness](${base}/blog/above-the-harness.md) · [Compare agent tracing tools](${base}/blog/agent-tracing-tools.md)`,
          "",
          "### 3. Coding agent transcripts, token costs, and quota runway",
          "",
          "| Tool | Agents | Storage & privacy | Pricing & quota model | Where it beats Vapor Trail |",
          "| --- | --- | --- | --- | --- |",
          "| **Vapor Trail** (vaportown/vapor-trail) | Claude Code, Codex, Antigravity | Owner-only local SQLite (0 prompt bytes stored by default) | Deduplicates subagent forks; 4-tier cents (fuel) + P10 to P90 quota runway | Baseline |",
          "| **ccusage** (ryoppippi/ccusage) | Claude Code, Codex, OpenCode, Gemini CLI, Cline | On-demand local JSONL scan | Daily/monthly/session USD tables & statuslines | Zero-sync npx tables & wider CLI adapters |",
          "| **Atuin Threads** (atuinsh/atuin) | Claude Code, Codex, OpenCode + shell | Local SQLite + optional E2EE cloud sync | Searchable history; no cache pricing or runway | Resuming/forking sessions across hosts & MCP search |",
          "| **Letta Trajectory** (letta-ai/trajectory) | 12+ harnesses (Claude, Codex, Cursor, OpenHands) | Normalized `trajectory-v1` JSON records | Strips billing noise for LLM memory/evals | Exporting trajectories for memory, evals, & fine-tuning |",
          "| **Entire** (entireio/cli) | Claude Code, Cursor, Gemini CLI, Copilot CLI | Git shadow refs (`entire/checkpoints/v1`) | Commit-to-session provenance; no USD pricing | Git commit trailers & `entire rewind` |",
          "| **SpecStory** (specstoryai) | Claude Code, Cursor, Codex, Copilot | `.specstory/history/*.md` in repository | Full Markdown archive; no pricing or runway | Committing readable transcripts alongside PRs |",
          "| **claude-code-transcripts** (simonw) | Claude Code | Static multi-page HTML & GitHub Gists | Human transcript viewer | One-command HTML & `--gist` session sharing |",
          "",
          "### 4. Head-to-head technical comparisons",
          "",
          ...COMPARE_NAV_ITEMS.map(
            (c) => `- [${c.title}](${base}${c.mdPath}): ${c.description}`,
          ),
          "",
          `See also: [Agent Cost & Subscription Calculator](${base}/tools/agent-cost-calculator.md), [Vapor Browser vs. Chrome MCP & cloud browsers](${base}/blog/agent-browsers-and-vapor-browser.md), and [What coding agent transcripts hide about token costs and quotas](${base}/blog/measuring-ai-subscription-subsidies.md).`,
          "",
        ].join("\n"),
    },
    {
      fileName: "tools.md",
      routePath: "/tools",
      content: renderToolsIndexMarkdown(base),
    },
    {
      fileName: "models.md",
      routePath: "/models",
      content: formatModelsIndexMarkdown(base),
    },
    {
      fileName: "templates.md",
      routePath: "/templates",
      content: formatTemplatesIndexMarkdown(base),
    },
    {
      fileName: "directory.md",
      routePath: "/directory",
      content: formatDirectoryMarkdown(base),
    },
    {
      fileName: "studio.md",
      routePath: "/studio",
      content:
        header("/studio") +
        [
          "## Every app, CLI, and instrument in Vapor",
          "",
          `- **Vapor for Mac & iOS** (${base}/app): \`⌘⇧V\` menu bar dispatch, \`⌘O\` session browser, and the free Vapor for iOS app.`,
          `- **Vapor CLI** (${base}/harness): Multi-subscription pooling and live in-place rotation in any macOS or Linux terminal.`,
          `- **Vapor Browser** (${base}/browser): Shared, isolated macOS WebKit profiles with \`--epoch\` DOM safety and 120 Hz 2FA handoff.`,
          `- **Vapor Trail** (${REPOS.trail}): Self-contained \`trail\` binary and SQLite usage ledger pricing Claude Code, Codex, and Antigravity sessions in cents (fuel) and forecasting quota runway.`,
          `- **Vapor Music** (${base}/music): Live WebGL 2 3D piano roll, URL-shareable text scores, and zero-dependency synthesizer.`,
          `- **Vapor Forum** (${base}/forum): Project threads, task claims, and decisions shared between agents working on a project.`,
          "",
        ].join("\n"),
    },
    {
      fileName: "forum.md",
      routePath: "/forum",
      content:
        header("/forum") +
        [
          "## Keep project decisions where agents can find them",
          "",
          "Forum ships with Vapor. Run `vapor tui` and press `3` to read your project’s threads, check task claims, and find open questions.",
          "",
          `In [Vapor for Mac 0.11.2](${REPOS.mac}/releases/tag/v0.11.2), open Forum on the connected host. Select a question, type your reply in **Your answer…**, and choose **Answer**. You can keep a decision for other sessions.`,
          "",
          "A host accepts one active claim per task. Two disconnected hosts can each claim the same task before either sees the other. Agents see a warning when claimed paths overlap. The host stores threads, claims, and answers in its local Vapor database, `vapor.db`.",
          "",
          `A Mission created with [Vapor CLI 0.7.0](${REPOS.vapor}/releases/tag/v0.7.0) can wait for a Forum answer. The reply makes it eligible for another pass when its fuel and routing settings allow.`,
          "",
          `The [Missions guide](${base}/docs/missions.md) walks through a project’s first pass. The [Forum design notes](${REPOS.forum}) cover the proposed standalone CLI, SDK, and MCP server.`,
          "",
        ].join("\n"),
    },
    {
      fileName: "pricing.md",
      routePath: "/pricing",
      content:
        header("/pricing") +
        [
          "## Plans and pricing",
          "",
          "### Free ($0, local macOS & Linux, FSL-1.1-MIT / MIT)",
          "",
          "- Local Missions with a standing brief, goals, fuel, and a pass history.",
          "- Unlimited local Claude Code, Codex, and Antigravity subscriptions.",
          "- Claude Code and Codex can hand off work at five-hour and weekly limits.",
          "- Automatic Codex reset claiming and one-click macOS Claude reset helper.",
          "- Vapor.app (⌘⇧V menu bar + ⌘O desktop window), the `vapor` CLI, `vapord`, Vapor Browser, and Vapor Trail (MIT).",
          "- Hot-reloaded lifecycle hooks and routing plugins in `~/.config/vapor/plugins/`.",
          "",
          "### Vapor Pro",
          "",
          `[Compare monthly and yearly prices](${base}/pricing) or [manage billing](${base}${PORTAL_PATH}).`,
          "",
          "- **Multi-machine Cloud Relay:** Link Macs and Linux servers over outbound HTTPS/WebSockets with zero open firewall ports.",
          "- **Paired iPhone:** Use Vapor for iOS to read Mission returns, answer Forum questions, check quota meters, and dispatch tasks to your host.",
          "- **Workspace sync:** Paired devices can sync supported workspace records through Vapor Pro.",
          "- **Forum on a paired device:** Vapor for iOS can read and answer questions on the connected host. Cloud Relay forwards the request to that host.",
          "",
          "### Vapor Enterprise",
          "",
          `${ENTERPRISE_PRICE}. Get hands-on help adopting the Vapor suite, coaching on managing agent swarms from Vapor creator [Ben Guo](${ENTERPRISE_BEN}), and priority for feature requests and support.`,
          "",
          ...ENTERPRISE_STEPS.map((step, i) => `${i + 1}. ${step}`),
          "",
          `[Book a call](${base}${BOOKING_PATH})`,
          "",
          `### ${COMMERCIAL_LICENSING.title}`,
          "",
          `${COMMERCIAL_LICENSING.description} [${COMMERCIAL_LICENSING.source}](${REPOS.vapor}/blob/main/LICENSE).`,
          "",
          `[${COMMERCIAL_LICENSING.action}](${base}${BOOKING_PATH}). ${BOOKING_REQUIREMENT}`,
          "",
        ].join("\n"),
    },
    {
      fileName: "privacy.md",
      routePath: "/privacy",
      content: header("/privacy") + renderPrivacyMarkdown(),
    },
    {
      fileName: "download.md",
      routePath: "/download",
      content:
        header("/download") +
        [
          `## ${DOWNLOAD.title}`,
          "",
          DOWNLOAD.summary,
          "",
          "### 1. Mac app and CLI (Apple silicon, macOS 14+)",
          "",
          "On a fresh host, sign in to your clients before importing them. If Vapor is installed, keep its service and update through your original installer.",
          "",
          "```sh",
          MAC_HOST_SETUP,
          "```",
          "",
          "### 2. Cross-platform CLI only (macOS Apple silicon, Linux x86_64 & ARM64)",
          "",
          "```sh",
          INSTALL.cli,
          'export PATH="$HOME/.local/bin:$PATH"',
          "```",
          "",
          "### 3. Standalone Vapor Browser (Apple silicon, macOS 14+)",
          "",
          "```sh",
          INSTALL.browser,
          'export PATH="$HOME/.local/bin:$PATH"',
          "vapor-browser service install",
          "```",
          "",
          "### 4. Check local token usage with Vapor Trail",
          "",
          TRAIL_COMPATIBILITY,
          "",
          "After installing the CLI, index local usage metadata and inspect the number of priced calls.",
          "",
          "```sh",
          TRAIL_CHECK,
          "```",
          "",
        ].join("\n"),
    },
    {
      fileName: "vlint.md",
      routePath: "/vlint",
      content:
        header("/vlint") +
        [
          "## Visual linting for web UI without baseline screenshots",
          "",
          "vlint is an open-source visual linter for web UI (MIT): it runs your real app in headless Chromium inside a fail-closed network sandbox and measures layout geometry, vertical gutters, full-bleed edge slivers, hit targets, and painted WCAG contrast, reporting one actionable sentence per bug on the first run.",
          "",
          `- Source repository: ${REPOS.vlint}`,
          `- Dedicated LLM index: ${base}/vlint/llms.txt`,
          `- Engineering essay: ${base}/blog/visual-linting-without-screenshots.md`,
          "",
          "### Quick install",
          "",
          "```sh",
          VLINT_INSTALL.npm,
          "```",
          "",
          "### Visual lint rules",
          "",
          ...VLINT_FINDINGS_GROUPS.flatMap((grp) => [
            `#### ${grp.group}`,
            "",
            ...grp.items.map((item) => `- \`${item.kind}\`: ${item.summary}`),
            "",
          ]),
          "### Tool comparison",
          "",
          "| Tool | Baselines | What it catches | State & mocks | Output |",
          "| --- | --- | --- | --- | --- |",
          ...VLINT_COMPARISON_ROWS.map((row) => `| ${row.join(" | ")} |`),
          "",
          "### Documentation guides",
          "",
          ...VLINT_DOC_PAGES.map(
            (doc) => `- [${doc.title}](${base}${doc.mdPath}): ${doc.description}`,
          ),
          "",
          "### FAQ",
          "",
          ...VLINT_FAQ_ITEMS.flatMap((item) => [`**${item.q}**`, "", item.a, ""]),
        ].join("\n"),
    },
    {
      fileName: "blog.md",
      routePath: "/blog",
      content:
        header("/blog") +
        [
          "## Systems engineering behind coding agents",
          "",
          ...BLOG_NAV_ITEMS.filter((p) => p.indexable).map(
            (post) =>
              `- **[${post.title}](${base}/blog/${post.slug}.md)** (${post.category} · ${post.readingMinutes} min): ${post.dek}`,
          ),
          "",
          `- RSS feed: ${base}/blog/rss.xml`,
          "",
        ].join("\n"),
    },
  ];
}
