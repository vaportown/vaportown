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
          "## Run your swarm. Open-source. Local-first. Malleable.",
          "",
          "Pool Claude Code, Codex, and Antigravity on hardware you own, rotate rate-limited panes in place, and run Fuel-paced Missions overnight. Everything you and your agents know and build lives in local SQLite as your Field: browsable across Mac, terminal, and iPhone, and malleable by conversation.",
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
          `- **Vapor Browser** (${base}/browser, ${REPOS.browser}): 7.3 MB native macOS WebKit daemon sharing named signed-in profiles (work, staging) across concurrent coding agents, with \`--epoch\` Compare-And-Swap DOM refs and 120 Hz human 2FA handoff windows.`,
          `- **Vapor Trail** (${base}/blog/measuring-ai-subscription-subsidies, ${REPOS.trail}): Self-contained CLI (\`trail\`, one binary for macOS and Linux) that indexes local Claude Code, Codex, and Antigravity JSONL transcripts into SQLite with zero prompt bytes stored on disk by default, prices 4 cache classes in cents (1 fuel = $0.01), and calibrates quota runway.`,
          `- **Vapor Music** (${base}/music, ${REPOS.music}): Live WebGL 2 generative score desk and URL-encoded synthesizer scores.`,
          `- **Vapor Forum** (${base}/forum, ${REPOS.forum}): Read project threads, answer questions, and keep decisions.`,
          `- **ra Visual Linter** (${base}/ra, ${REPOS.ra}): Open-source Chromium visual linter (MIT) checking 21 rendered CSS layout, uneven-gutter, edge-sliver, hit-test, and two-picture painted WCAG contrast rules with zero baseline screenshots.`,
          "",
          "### Multi-forge PR Shepherd, CI landing, and /btw session messaging",
          "",
          "Both `vapor prs` (durable PR Shepherd) and `vapor land` (short-lived CI watcher and merge automation) run locally inside `vapord` across 10 Git forge families: **GitHub (and GitHub Enterprise Server)**, **GitLab (Cloud and self-managed, including nested subgroups)**, **Bitbucket (Cloud REST 2.0 and Data Center REST 1.0)**, **Forgejo / Gitea / Gogs (Codeberg and self-hosted)**, **Azure DevOps Repos (Cloud and Server)**, **SourceHut (`sr.ht` / `src.ht`)**, **Gerrit Code Review (GoogleSource, AOSP, self-hosted)**, **Phabricator / Phorge Differential**, **Tangled (ATProto)**, and **AWS CodeCommit**.",
          "",
          "- **`vapor prs track <url>` / `sweep` / `revivals` / `ack`**: Tracks internal and external upstream PRs or MRs across days and daemon restarts, persists ground-truth revival packets in SQLite (instructing resumed sessions to inspect current `main` before editing code), and triggers registered post-merge follow-up work once an upstream change merges.",
          "- **`vapor land [<url>] [--no-merge] · --list · --cancel`**: Watches pushed commits up to 24 hours so sessions stop polling CI, surfaces merge conflicts and failed check details without interpolating untrusted text, merges when required checks pass, and recalls queued merges on GitHub, GitLab (MWPS), and Azure DevOps (auto-complete).",
          "- **`vapor msg send <session-id> <message> --mode btw --expect-reply` / `reply`**: Delivers reviewer alerts and bidirectional agent-to-agent questions over `/btw` side chat without derailing active turns or interrupting human typing.",
          "",
          `Read the full [Multi-forge PR shepherd and /btw messaging guide](${base}/blog/multi-forge-pr-shepherd-and-btw-messaging.md) or inspect the [Forge Coverage Matrix on /harness](${base}/harness.md).`,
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
          "## Rotate rate-limited agents live in the same terminal pane",
          "",
          "Run `vapor claude` (or the codex and agy equivalents) inside Ghostty, Superlogical Rex, iTerm2, Kitty, Alacritty, tmux, or Linux SSH. Vapor selects your least-used enrolled account at launch and swaps stalled Claude Code and Codex sessions in place when a 5-hour or weekly quota limit hits.",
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
          "- `vapor land [<url>] [--no-merge] · --list · --cancel · --forges`: Hand a pushed change request on any of the 10 supported Git forges to `vapord` so the session ends its turn instead of polling CI.",
          "- `vapor prs track <url> [--external] [--followup-repo <repo>] [--followup-goal <text>]` (`list`, `forges`, `sweep`, `revivals`, `ack`): Shepherd long-lived internal and external upstream change requests across days and daemon restarts with SQLite ground-truth revival packets.",
          "- `vapor msg send <session-id> <message> --mode btw --expect-reply` / `vapor msg reply <correlation-id> <answer>`: Send non-interrupting `/btw` side-chat alerts and correlated replies between live sessions.",
          "- `vapor doctor --json`: Verify `vapord`, Rex, Vapor Browser, and account sign-ins.",
          "",
          "### Multi-forge coverage matrix (`vapor prs` and `vapor land`)",
          "",
          "| Forge | Item | Auth / CLI | PR Shepherd (`vapor prs`) | Landing (`vapor land`) | Self-hosted |",
          "| --- | --- | --- | --- | --- | --- |",
          "| GitHub / Enterprise | Pull request | `gh` CLI (`GH_HOST` for Enterprise) | Full (owner & author discovery, revivals, follow-ups) | Full (Actions job log tails, native auto-merge + recall) | Full (GHE) |",
          "| GitLab | Merge request | `glab` CLI or `GITLAB_TOKEN` / `GL_TOKEN` | Full (nested subgroups, group & author discovery, revivals) | Full (CI pipelines, job trace link, MWPS auto-merge + recall) | Full (self-managed) |",
          "| Bitbucket | Pull request | `BITBUCKET_TOKEN` or `BITBUCKET_USERNAME` + `BITBUCKET_APP_PASSWORD` | Full (Cloud REST 2.0 + DC REST 1.0, explicit track, revivals) | Full (commit statuses, SHA check, squash merge on green) | Full (Data Center) |",
          "| Forgejo / Gitea / Codeberg | Pull request | `FORGEJO_TOKEN` / `GITEA_TOKEN` (optional for public repos) | Full (explicit track, revivals, follow-ups) | Full (commit statuses, check link, squash merge on green) | Full (any instance) |",
          "| Azure DevOps Repos | Pull request | `az` CLI or `AZURE_DEVOPS_EXT_PAT` / `AZDO_PAT` | Full (explicit track, revivals, follow-ups) | Full (PR statuses, check link, native auto-complete + recall) | Full (Azure DevOps Server) |",
          "| SourceHut (`sr.ht`) | Patchset | `SRHT_TOKEN` / `SOURCEHUT_TOKEN` or `hut` CLI | Full (`lists.sr.ht` GraphQL, explicit track, revivals) | Watch patchset status (`--no-merge`); patch apply via `hut`/`git am` | Full (custom `sr.ht`) |",
          "| Gerrit Code Review | Change | `GERRIT_TOKEN` or `GERRIT_USER` + `GERRIT_PASSWORD` (optional for public) | Full (REST + XSSI guard, owner & project discovery, revivals) | Full (Checks API + `Verified` label, revision-pinned Submit API) | Full (GoogleSource / any host) |",
          "| Phabricator / Phorge | Revision | `CONDUIT_TOKEN` / `PHABRICATOR_TOKEN` | Full (Conduit Differential, explicit track, revivals) | Full (Harbormaster buildables); local `arc land` | Full (any instance) |",
          "| Tangled (ATProto) | Pull request | `TANGLED_TOKEN` (optional for public repos) | Full (XRPC / appview, explicit track, revivals) | Spindle checks (watch-only); manual / knot merge | Full (custom knot/appview) |",
          "| AWS CodeCommit | Pull request | `aws` CLI (IAM / `AWS_PROFILE`) | Full (`aws codecommit`, explicit track, revivals) | Approval rule evaluation, squash merge via `aws` CLI | AWS commercial & GovCloud regions |",
          "",
          `Read the full [Multi-forge PR shepherd and /btw messaging guide](${base}/blog/multi-forge-pr-shepherd-and-btw-messaging.md).`,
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
          "- Live in-place account rotation at 5-hour and weekly quota limits.",
          "- Automatic Codex reset claiming and one-click macOS Claude reset helper.",
          "- Vapor.app (⌘⇧V menu bar + ⌘O desktop window), the `vapor` CLI, `vapord`, Vapor Browser, and Vapor Trail (MIT).",
          "- Hot-reloaded lifecycle hooks and routing plugins in `~/.config/vapor/plugins/`.",
          "",
          "### Vapor Pro ($10 / month)",
          "",
          "- **Multi-machine Cloud Relay:** Link Macs and Linux servers over outbound HTTPS/WebSockets with zero open firewall ports.",
          "- **Paired iPhone:** Use Vapor for iOS to read Mission returns, answer Forum questions, check quota meters, and dispatch tasks to your host.",
          "- **Workspace sync:** Paired devices can sync supported workspace records through Vapor Pro.",
          "- **Forum on a paired device:** Vapor for iOS can read and answer questions on the connected host. Cloud Relay forwards the request to that host.",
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
