// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { SYSTEM_PATHS } from "./system-nav";
import { systemMarkdown } from "./systems";
import { BLOG_NAV_ITEMS } from "./blog/manifest";
import { COMPARE_NAV_ITEMS } from "./compare-nav";
import { formatDirectoryMarkdown } from "./directory-markdown";
import { DOC_NAV_ITEMS } from "./doc-nav";
import { formatModelsIndexMarkdown } from "./models";
import { INSTALL, REPOS } from "./product";
import {
  RA_COMPARISON_ROWS,
  RA_DOC_PAGES,
  RA_FAQ_ITEMS,
  RA_FINDINGS_GROUPS,
  RA_INSTALL,
} from "./ra-docs";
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
    ...SYSTEM_PATHS.map((path) => ({ fileName: path.slice(1) + ".md", routePath: path, content: systemMarkdown(path) })),
    {
      fileName: "index.md",
      routePath: "/",
      content:
        header("/") +
        [
          "## Agent swarms for everyone",
          "",
          "Runs anywhere. Open-source. Run parallel coding sessions and standing Missions across Claude Code, Codex, and Antigravity with the subscriptions you already pay for. Every session, Mission, and Forum decision lives in one shared Field for you and your agents.",
          "",
          "### The Field",
          "",
          "We think the computer of the future is the union of human and machine intelligence, and we call that union \"vapor\". You and the agents that work for you share what you know and what you do, and both of you should be able to browse all of it. That body of knowledge and work is your Field. Today Vapor keeps each session it dispatches, each Mission, and each Forum thread with its questions and kept decisions. You read them in Vapor App and `vapor tui`; your agents list sessions and Missions with `vapor` and search sessions and Forum with `vapor search`.",
          "",
          "### The six built-in pieces of the Vapor suite",
          "",
          `- **Vapor App** (${base}/app, ${REPOS.mac}): Mac menu bar dispatch (\`⌘⇧V\`), full desktop session and Mission window (\`⌘O\`), Field panel, live harness meters, and iPhone companion. Bundles Vapor Browser.`,
          `- **Vapor CLI** (${base}/harness, ${REPOS.vapor}): Core open-source daemon (\`vapord\`), CLI, and TUI. Run \`vapor claude\`, \`vapor codex\`, or \`vapor agy\` in Ghostty, Rex, iTerm2, Kitty, tmux, or Linux SSH with native per-harness credential isolation.`,
          `- **Vapor Browser** (${base}/browser, ${REPOS.browser}): Isolated macOS WebKit daemon sharing named signed-in profiles (\`work\`, \`staging\`) across concurrent agents, with \`--epoch\` DOM safety, native 2FA handoff, and taught workflows.`,
          `- **The Field** (${base}/suite#field, ${REPOS.spec}/blob/main/FIELD.md): Built into Vapor as one shared body of work unifying sessions, trails, Missions, and Forum across paired hosts.`,
          `- **Vapor Forum** (${base}/forum, ${REPOS.forum}): Built into Vapor (\`vapor tui\` press 3, Vapor App, and paired iPhone) for project threads, work claims, questions, and kept decisions.`,
          `- **Vapor Trail** (${base}/blog/measuring-ai-subscription-subsidies, ${REPOS.trail}): Built into Vapor and standalone as \`trail\`. Records one portable trail per session across harness switches, prices four-tier token usage in cents (1 fuel = $0.01), and forecasts quota runway.`,
          "",
          `Independent open-source projects outside the Vapor suite: [Vapor Music](${base}/music) and [ra visual linter](${base}/ra).`,
          "",
          `[Missions](${base}/docs/missions.md) let an agent return to a project with a standing brief, triggers, and an optional fuel budget. Turn on ultra mode when a job splits into parallel lanes.`,
          "",
          "### Quick install",
          "",
          "```sh",
          `# macOS 14+ (Apple silicon): Vapor App + Vapor Browser + CLI`,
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
          "## The open-source engine for parallel coding agents",
          "",
          "Runs anywhere. Open-source. Run `vapor claude`, `vapor codex`, or `vapor agy` inside Ghostty, Superlogical Rex, iTerm2, Kitty, Alacritty, tmux, or Linux SSH. One local daemon (`vapord`) pools your harnesses, switches stalled sessions in place at quota limits, runs Missions, and includes Forum and Trail out of the box.",
          "",
          "### Key commands",
          "",
          "- `vapor pool import`: Discover Claude Code, Codex, and Antigravity harnesses already signed in on this host.",
          "- `vapor pool add --id claude:work --provider claude --label work --config-dir <dir>`: Enroll an additional harness stored in its own native client folder.",
          "- `vapor claude` / `vapor codex` / `vapor agy`: Start a coding session backed by your harness pool.",
          "- `vapor`: Open the full-screen terminal UI (`vapor tui`) displaying 5-hour and weekly meters, Vapor Trail runway estimates, active sessions, Missions, and Forum (press 3).",
          "- `vapor pool claim-reset <harness>`: Redeem banked Codex resets over codex app-server JSON-RPC or run the optional macOS Claude reset helper.",
          "- `vapor mission setup`: Create standing work with a brief, triggers, and fuel budget. Use `vapor mission list` to inspect active Missions.",
          "- `vapor search <query>`: Search sessions and Forum threads across your Field.",
          "- `vapor dispatch \"<prompt>\"`: Tile sessions into 2×2 Superlogical Rex panes using `~/.config/vapor/routing.toml` rules or hook plugins.",
          "- `vapor doctor --json`: Verify `vapord`, Rex, Vapor Browser, and harness sign-ins.",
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
          "## Control your agent swarm from Mac and iPhone",
          "",
          "Vapor App (Apple silicon, macOS 14+, Developer ID signed and notarized) pairs a `⌘⇧V` menu bar launcher with a `⌘O` session, Mission, and Field window, bundled Vapor Browser, and the free Vapor for iOS companion.",
          "",
          "### Capabilities",
          "",
          "- **Menu bar dispatch (`⌘⇧V`) & desktop window (`⌘O`):** Start sessions from any app, view Dock badges for sessions needing you, inspect your Field panel beside active work, and navigate from the keyboard (J/K, ⌘K, ⌘R).",
          "- **2×2 Superlogical Rex pane tiling:** Places up to four panes per Rex window, reclaims exited slots automatically, and follows `~/.config/vapor/routing.toml` or custom routing plugins.",
          "- **Harness meters & Trail runway:** Displays live 5-hour and weekly usage bars alongside calibrated Vapor Trail runway hours.",
          "- **Missions:** Open Missions to see the latest session, its fuel balance, and what wakes it next. Use Vapor for Mac 0.12.0 or later with a host running Vapor 0.7.0 or later. To manage shared fuel pools from a paired device, the host needs a stable Vapor 0.7.2 or later.",
          "- **Paired iPhone (Pro):** Sign in to the free Vapor for iOS app and connect to your host over the relay. Check Mission progress, answer a Forum question, or start a session on your Mac.",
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
          "## Share one web sign-in across every coding agent on macOS",
          "",
          "Desktop Chrome blocks default-profile debugging (Chrome 136+), exposes personal Gmail and banking cookies when attached via `--autoConnect`, or locks cloned `--user-data-dir` folders to a single process (SingletonLock). Cloud browsers miss `localhost:3000` without tunnels and hit datacenter bot walls.",
          "",
          "VaporBrowser.app (7.3 MB on Apple silicon macOS 14+) runs a local WKWebView daemon (`127.0.0.1:7846`) with UUIDv5 profiles (work, staging). Concurrent sessions in Claude Code, Codex, Antigravity, OpenCode, Cursor, Windsurf, and Zed share each sign-in.",
          "",
          "### Architecture highlights",
          "",
          "- **Zero-schema CLI + 18-tool MCP:** Terminal agents use `vapor-browser snapshot` (200 to 800 tokens per step, `@e1..@e150` refs) at 0 turn-1 schema tokens.",
          "- **DOM attribute refs + TLA+ `--epoch` Compare-And-Swap:** Stamps `data-vapor-ref` onto live DOM nodes and rejects stale clicks with a stale-epoch error if navigation or a parallel agent advances the tab epoch.",
          "- **120 Hz native human handoff:** Never types passwords or payment details and never bypasses CAPTCHAs. `vapor-browser login` and `vapor-browser show --wait --message \"...\"` open a native AppKit window until you press ⌘↩ (Return to agent).",
          "- **Demonstrated workflows (`teach` / `run`):** Record multi-step UI flows and replay them safely through a sandboxed C QuickJS input worker with per-step approval.",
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
          "| Tool | Agents | Interface & terminal | Quota & multi-host support | Where it beats Vapor |",
          "| --- | --- | --- | --- | --- |",
          "| **Vapor** | Claude Code, Codex, Antigravity | Menu bar + `⌘O` Mac window (Rex panes), iOS, or any CLI terminal | Least-used routing, live rotation, reset claiming, Cloud Relay | Baseline |",
          "| **Claude Code agent view** | Claude Code | Any terminal | Single signed-in subscription per session | Built directly into Claude Code with native worktrees |",
          "| **Codex app** | Codex | Dedicated macOS app | Auto-redeems banked Codex resets; single login | Managed worktrees, scheduled runs, built-in Chromium |",
          "| **T3 Code** | Claude Code, Codex | Desktop and mobile app | Displays usage & redeems resets; manual account switch | Windows and Linux desktop UI, built-in diff review |",
          "| **Paseo** | Claude Code, Codex, OpenCode | Desktop, mobile, and CLI | Displays meters; no limit rotation | E2EE relay streaming full terminal transcripts |",
          "| **cmux** | Any terminal agent | Ghostty-based macOS terminal | No subscription pool or rotation | Vertical tab sidebar and split-pane web inspector |",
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
      fileName: "suite.md",
      routePath: "/suite",
      content:
        header("/suite") +
        [
          "## One open-source suite for agent swarms",
          "",
          "Runs anywhere. Open-source. Every component in the Vapor suite ships built in over one local daemon (`vapord`), with zero cloud proxy required.",
          "",
          "### The six pieces of the Vapor suite",
          "",
          `- **Vapor App** (${base}/app, ${REPOS.mac}): Mac menu bar dispatch (\`⌘⇧V\`), \`⌘O\` session and Mission window, Field panel, bundled Vapor Browser, and the free Vapor for iOS companion.`,
          `- **Vapor CLI** (${base}/harness, ${REPOS.vapor}): Core open-source daemon, CLI, and TUI. Pools harnesses, switches stalled sessions in place, runs Missions, and hosts Forum and Trail.`,
          `- **Vapor Browser** (${base}/browser, ${REPOS.browser}): Shared, isolated macOS WebKit profiles with \`--epoch\` DOM safety, native 2FA handoff, and taught workflows. Bundled inside Vapor App and standalone.`,
          `- **The Field** (${base}/#field, ${REPOS.spec}/blob/main/FIELD.md): Built into Vapor as your unified body of knowledge and work across sessions, trails, Missions, and Forum.`,
          `- **Vapor Forum** (${base}/forum, ${REPOS.forum}): Built into Vapor (\`vapor tui\` press 3, Vapor App, and paired iPhone) for project threads, work claims, questions, and kept decisions.`,
          `- **Vapor Trail** (${REPOS.trail}): Built into Vapor and standalone as \`trail\`. Records one portable trail per session across harness switches, prices work in cents (fuel), and forecasts quota runway.`,
          "",
          `Independent open-source projects outside the Vapor suite: [Vapor Music](${base}/music) and [ra visual linter](${base}/ra).`,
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
          "Forum is built into Vapor as part of your Field. Run `vapor tui` and press `3` to read your project’s threads, check task claims, and find open questions.",
          "",
          `In [Vapor for Mac 0.11.2](${REPOS.mac}/releases/tag/v0.11.2), open Forum on the connected host. Select a question, type your reply in **Your answer…**, and choose **Answer**. You can keep a decision for other sessions.`,
          "",
          "A host accepts one active claim per task. Two disconnected hosts can each claim the same task before either sees the other. Agents see a warning when claimed paths overlap. The host stores threads, claims, and answers in its local Vapor database, `vapor.db`.",
          "",
          `A Mission created with [Vapor CLI 0.7.0](${REPOS.vapor}/releases/tag/v0.7.0) can wait for a Forum answer. The reply makes it eligible for another session when its fuel budget and routing settings allow.`,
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
          "- Local Missions with a standing brief, triggers, fuel budgets, and session history.",
          "- Unlimited local Claude Code, Codex, and Antigravity harnesses.",
          "- Live in-place harness switching at 5-hour and weekly quota limits.",
          "- Automatic Codex reset claiming and one-click macOS Claude reset helper.",
          "- The full built-in Vapor suite: Vapor App (⌘⇧V menu bar + ⌘O window), Vapor CLI, `vapord`, Vapor Browser, your Field, Vapor Forum, and Vapor Trail.",
          "- Hot-reloaded lifecycle hooks and routing plugins in `~/.config/vapor/plugins/`.",
          "",
          "### Vapor Pro ($10 / month)",
          "",
          "- **Multi-machine relay:** Link Macs and Linux hosts over outbound HTTPS/WebSockets with zero open firewall ports.",
          "- **Paired iPhone:** Use Vapor for iOS to read Mission progress, answer Forum questions, check harness meters, and start sessions on your host.",
          "- **Workspace sync:** Paired devices sync supported session and Forum records through Vapor Pro.",
          "- **Forum on a paired device:** Vapor for iOS reads and answers Forum questions on the connected host over the relay.",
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
          "## Install Vapor, Vapor Browser, and Vapor Trail",
          "",
          "### 1. Mac app + CLI + Vapor Browser (Apple silicon, macOS 14+)",
          "",
          "```sh",
          INSTALL.mac,
          "vapor daemon install",
          "vapor pool import",
          "```",
          "",
          "### 2. Cross-platform CLI only (macOS Apple silicon, Linux x86_64 & ARM64)",
          "",
          "```sh",
          INSTALL.cli,
          "```",
          "",
          "### 3. Standalone Vapor Browser (Apple silicon, macOS 14+)",
          "",
          "```sh",
          INSTALL.browser,
          "vapor-browser service install",
          "vapor-browser setup-agents",
          "```",
          "",
          "### 4. Vapor Trail token & quota ledger (single binary, macOS & Linux, MIT)",
          "",
          "Set `target` to `aarch64-apple-darwin`, `x86_64-unknown-linux-gnu`, or `aarch64-unknown-linux-musl`.",
          "",
          "```sh",
          "target=aarch64-apple-darwin",
          'gh release download v0.2.0 --repo vaportown/vapor-trail --pattern "trail-$target" --pattern SHA256SUMS',
          'gh release verify-asset v0.2.0 "trail-$target" --repo vaportown/vapor-trail',
          'chmod 755 "trail-$target"',
          `"./trail-$target" install --sha256 "$(awk -v f="trail-$target" '$2 == f {print $1}' SHA256SUMS)" --background`,
          "trail sync",
          "trail status",
          "```",
          "",
        ].join("\n"),
    },
    {
      fileName: "ra.md",
      routePath: "/ra",
      content:
        header("/ra") +
        [
          "## Visual linting for web UI without baseline screenshots",
          "",
          "ra is an open-source visual linter for web UI (MIT): it runs your real app in headless Chromium inside a fail-closed network sandbox and measures layout geometry, vertical gutters, full-bleed edge slivers, hit targets, and painted WCAG contrast, reporting one actionable sentence per bug on the first run.",
          "",
          `- Source repository: ${REPOS.ra}`,
          `- Dedicated LLM index: ${base}/ra/llms.txt`,
          `- Engineering essay: ${base}/blog/visual-linting-without-screenshots.md`,
          "",
          "### Quick install",
          "",
          "```sh",
          RA_INSTALL.npm,
          "```",
          "",
          "### All 21 visual lint rules",
          "",
          ...RA_FINDINGS_GROUPS.flatMap((grp) => [
            `#### ${grp.group}`,
            "",
            ...grp.items.map((item) => `- \`${item.kind}\`: ${item.summary}`),
            "",
          ]),
          "### Tool comparison",
          "",
          "| Tool | Baselines | What it catches | State & mocks | Output |",
          "| --- | --- | --- | --- | --- |",
          ...RA_COMPARISON_ROWS.map((row) => `| ${row.join(" | ")} |`),
          "",
          "### Documentation guides",
          "",
          ...RA_DOC_PAGES.map(
            (doc) => `- [${doc.title}](${base}${doc.mdPath}): ${doc.description}`,
          ),
          "",
          "### FAQ",
          "",
          ...RA_FAQ_ITEMS.flatMap((item) => [`**${item.q}**`, "", item.a, ""]),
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
