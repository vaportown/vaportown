// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CLI_TERMS, FREE_FEATURES, PAIRING_ACCESS, PRO_FEATURES, TRIAL_SUMMARY } from "./plan-features";
import { WORK } from "./work";
import { SYSTEM_PATHS } from "./system-nav";
import { BOOKING_PATH, BOOKING_REQUIREMENT, COMMERCIAL_LICENSING, PORTAL_PATH, ENTERPRISE_BEN, ENTERPRISE_PRICE, ENTERPRISE_STEPS } from "./enterprise";
import { systemMarkdown } from "./systems";
import { BLOG_NAV_ITEMS } from "./blog/manifest";
import { comparisonTablesMarkdown } from "./compare-groups";
import { FORUM_NAV_ITEMS } from "./forum-nav";
import { COMPARE_NAV_ITEMS } from "./compare-nav";
import { formatDirectoryMarkdown } from "./directory-markdown";
import { cumulusMarkdown, developerMarkdown } from "./developer-tools";
import { DOC_NAV_ITEMS } from "./doc-nav";
import { formatModelsIndexMarkdown } from "./models";
import { FORGE_COVERAGE } from "./forges";
import {
  BROWSER_EXAMPLES,
  CLI_FIRST_SESSION,
  CLI_LAUNCH_NOTE,
  CLI_STATUS_COMMANDS,
  CLI_VERSION_NOTE,
  HOST_STATUS_EXAMPLES,
  HOST_STATUS_NOTE,
  LAND_MERGE,
  LAND_WATCH,
  REX_DISPATCH,
} from "./terminal-examples";
import { CONTINUATION_NOTE, HOME, CLI, BROWSER, BROWSER_COMMANDS, DOWNLOAD, BROWSER_INSTALL_NOTE, BROWSER_SETUP, CLI_HOST_SETUP, MAC_HOST_SETUP, REPOS, TRAIL_CHECK, TRAIL_COMPATIBILITY, ROTATION_CHECK, HANDOFF_SUMMARY } from "./product";
import {
  VLINT_COMPARISON_ROWS,
  VLINT_DOC_PAGES,
  VLINT_FAQ_ITEMS,
  VLINT_FINDINGS_GROUPS,
  VLINT_INSTALL,
  VLINT_OVERVIEW,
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

export function renderForumOverviewBody(base: string, markdown = false) {
  return [
    "## Open the project’s Forum",
    "",
    WORK.field,
    "",
    "Run `vapor tui` and press `3` to read your project’s threads, check task claims, and find open questions.",
    "",
    `In [Vapor for Mac 0.11.2](${REPOS.mac}/releases/tag/v0.11.2), open Forum on the connected host. Select a question, type your reply in **Your answer…**, and choose **Answer**. You can keep a decision for other sessions.`,
    "",
    "For example, a musician chooses the Lantern preset for the opening exercise in a synth guide. Keep the answer in the project thread. Run `vapor search Lantern` on that host to find it again.",
    "",
    "A host accepts one active claim per task. Two disconnected hosts can each claim the same task before either sees the other. Agents see a warning when claimed paths overlap. The host stores threads, claims, and answers in its local Vapor database, `vapor.db`.",
    "",
    `A Mission created with [Vapor CLI 0.7.0](${REPOS.vapor}/releases/tag/v0.7.0) can wait for a Forum answer. The reply makes it eligible for another pass when its fuel and routing settings allow.`,
    "",
    `The [Missions guide](${base}/docs/missions.md) walks through a project’s first pass. The [Forum design notes](${REPOS.forum}) cover the proposed standalone CLI, SDK, and MCP server. The questions on [Vapor’s public site](${base}/forum) are published examples. To see your own threads, open Forum on your host.`,
    "",
    "## Troubleshooting examples",
    "",
    ...FORUM_NAV_ITEMS.map((thread) => `- [${thread.title}](${base}${markdown ? thread.mdPath : thread.path})`),
    "",
  ].join("\n");
}

export function renderVlintOverviewBody(base: string) {
  return [
    `- [Developer tools](${base}/developers) · [Quickstart](${base}/vlint/docs/quickstart)`,
    `- Source repository: ${REPOS.vlint}`,
    `- Dedicated LLM index: ${base}/vlint/llms.txt`,
    `- Engineering essay: ${base}/blog/visual-linting-without-screenshots.md`,
    "",
    "## Inspect a local page",
    "",
    "Start your preview on port 3000. Use Node 22.18 or later on macOS or Linux.",
    "",
    "```sh",
    VLINT_INSTALL.npm,
    "```",
    "",
    "## Visual lint rules",
    "",
    ...VLINT_FINDINGS_GROUPS.flatMap((grp) => [
      `### ${grp.group}`,
      "",
      ...grp.items.map((item) => `- \`${item.kind}\`: ${item.summary}`),
      "",
    ]),
    "## Tool comparison",
    "",
    "| Tool | Baselines | What it catches | State & mocks | Output |",
    "| --- | --- | --- | --- | --- |",
    ...VLINT_COMPARISON_ROWS.map((row) => `| ${row.join(" | ")} |`),
    "",
    "## Documentation guides",
    "",
    ...VLINT_DOC_PAGES.map(
      (doc) => `- [${doc.title}](${base}${doc.mdPath}): ${doc.description}`,
    ),
    "",
    "## FAQ",
    "",
    ...VLINT_FAQ_ITEMS.flatMap((item) => [`**${item.q}**`, "", item.a, ""]),
  ].join("\n");
}

function terminalExample({ title, note, command }: { title: string; note: string; command: string }) {
  return [`**${title}.** ${note}`, "", "```sh", command, "```", ""];
}

export function buildMarketingMarkdownDocs(origin: string): readonly MarketingMarkdownDoc[] {
  const base = origin.replace(/\/+$/, "");

  const header = (routePath: string, intro?: { title: string; description: string }) => {
    const meta = ROUTE_PAGE_META[routePath]!;
    const { title, description } = intro ?? meta;
    const h1 = routePath === "/" ? "Vapor" : title.replace(/ · Vapor$/, "");
    return [
      `# ${h1}`,
      "",
      `> ${description}`,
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
          "### Start with one prompt",
          "",
          WORK.mission,
          "",
          WORK.session,
          "",
          WORK.workflow,
          "",
          "### The Field",
          "",
          WORK.field,
          "",
          "When the musician chooses the Lantern preset, keep the answer in the project thread. Open Forum in Vapor for Mac or press `3` in `vapor tui`. Find the answer on the host with `vapor search Lantern`.",
          "",
          `Read [The Vapor Manifesto](${base}/vision.md) for the six theses, computing lineage (1945 to 2026+), verbatim founder prompts, and standing Mission synthesis behind Vapor, alongside the [Velocity Buildlog](${base}/buildlog.md).`,
          "",
          "### Core products in the Vapor suite",
          "",
          `- **Vapor for Mac** (${base}/app, ${REPOS.mac}): macOS menu bar dispatch (\`⌘⇧V\`), full desktop session window (\`⌘O\`), and live quota meters. Local dispatch uses Rex on macOS 15 or later.`,
          `- **Vapor CLI** (${base}/harness, ${REPOS.vapor}): Run \`vapor claude\`, \`vapor codex\`, or \`vapor agy\` in your terminal. ${HANDOFF_SUMMARY}`,
          `- **Vapor Browser** (${base}/browser, ${REPOS.browser}): Share a signed-in WebKit profile across coding agents on macOS. Use \`--epoch\` to reject stale clicks and open a native window for sign-in.`,
          `- **Vapor Trail** (${base}/blog/measuring-ai-subscription-subsidies, ${REPOS.trail}): Run \`vapor trail sync\` on macOS or Linux to index Claude Code, Codex, and Antigravity usage in SQLite. The default sync omits prompt text. Trail prices fresh input, cache reads, cache writes, and output at reference rates (1 fuel = $0.01).`,
          `- **Vapor Music** (${base}/music, ${REPOS.music}): Live WebGL 2 generative score desk and URL-encoded synthesizer scores.`,
          `- **[Forum](${base}/forum.md)** in your Field. Read project threads, answer questions, and keep decisions.`,
          `- [Developer tools](${base}/developers): Trace requirements with [vapor-spec](${REPOS.spec}) and check documentation changes with [Cumulus](${base}/cumulus).`,
          `- **vlint Visual Linter** (${base}/vlint, ${REPOS.vlint}): Open-source Chromium visual linter (MIT) checking rendered CSS layout, uneven-gutter, edge-sliver, hit-test, and two-picture painted WCAG contrast rules with zero baseline screenshots.`,
          "",
          "### Follow a review after the session ends",
          "",
          "Track upstream changes with `vapor prs`. After pushing, run `vapor land --no-merge` from your Vapor session to watch checks without authorizing a merge. Ask another session a question with `vapor msg`.",
          "",
          `[Check forge support](${base}/blog/multi-forge-pr-shepherd-and-btw-messaging.md) · [Above the harness](${base}/blog/above-the-harness.md)`,
          "",
          `[Set a standing brief](${base}/docs/missions.md) to have an agent return to a project. A pass can wait for fuel, a time you choose, or a reply in Forum.`,
          "",
          "### Quick install",
          "",
          "Choose one setup for a new host. For the Mac app and CLI on Apple silicon, use macOS 14 or later.",
          "",
          "```sh",
          MAC_HOST_SETUP,
          "```",
          "",
          "For the CLI alone, use an Apple silicon Mac or Linux on x86-64 or ARM64 with a systemd user session.",
          "",
          "```sh",
          CLI_HOST_SETUP,
          "```",
          "",
          "### Documentation and engineering blog",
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
          ROTATION_CHECK,
          "",
          `${HANDOFF_SUMMARY} [Read what carries over between providers](${base}/docs/in-place-rotation.md).`,
          "",
          "### Check your CLI and host",
          "",
          CLI_VERSION_NOTE,
          "",
          "```sh",
          ...CLI_STATUS_COMMANDS,
          "vapor harness ls",
          "vapor harness status",
          "```",
          "",
          "### Key commands",
          "",
          "- `vapor harness import` finds sign-ins for Claude Code, Codex, and Antigravity on this machine.",
          "- `vapor harness add --id claude:work --provider claude --label work --config-dir <dir>` registers an additional sign-in from its own directory.",
          "- `vapor claude` / `vapor codex` / `vapor agy`. " + CLI_LAUNCH_NOTE,
          "- `vapor`: Open the full-screen terminal UI (`vapor tui`) displaying 5-hour and weekly meters, Vapor Trail runway estimates, and active sessions.",
          "- `vapor harness claim-reset <id>` redeems a banked Codex reset or claims a confirmed Claude offer. Claude can use Vapor Browser or the optional helper.",
          "- `vapor dispatch \"<prompt>\"` opens a Rex pane for a session. Choose a client in `~/.config/vapor/routing.toml` or use a routing plugin.",
          `- \`${REX_DISPATCH}\` starts Codex in a Rex pane. Rules and plugins can suggest where to put the pane.`,
          "- " + CONTINUATION_NOTE + " Use `--no-auto-continue` to skip retries.",
          "- `vapor sessions` lists sessions you started in the app or from a terminal.",
          "- `vapor mission setup`: Discuss a project’s scope, set its pace, and choose what brings it back. Use `vapor mission list` to find it again.",
          `- ${LAND_WATCH} Run \`vapor land --no-merge\` to follow checks without authorizing a merge. ${LAND_MERGE} To do so, run \`vapor land --merge\`. Add \`--method\` to that command to choose squash (default), merge, or rebase where supported. Check \`vapor land --forges\` for forge support.`,
          "- `vapor prs track <url>` follows a review across restarts. Use `vapor prs revivals` to find pending follow-ups.",
          "- `vapor msg send <session-id> <message> --mode btw --expect-reply` / `vapor msg reply <correlation-id> <answer>`: Send non-interrupting `/btw` side-chat alerts and correlated replies between live sessions.",
          "- `vapor doctor --json`: Verify `vapord`, Rex, Vapor Browser, and client sign-ins.",
          "",
          "### Multi-forge coverage matrix (`vapor prs` and `vapor land`)",
          "",
          "| Forge | Item | Auth / CLI | PR Shepherd (`vapor prs`) | Landing (`vapor land`) | Self-hosted |",
          "| --- | --- | --- | --- | --- | --- |",
          ...FORGE_COVERAGE.map(r => `| ${r.forge} | ${r.term} | ${r.auth} | ${r.prs} | ${r.land} | ${r.selfHosted} |`),
          "",
          `[How Vapor watches code reviews across 10 Git forges](${base}/blog/multi-forge-pr-shepherd-and-btw-messaging.md).`,
          "",
          "### Install the CLI on macOS or Linux with systemd",
          "",
          "Sign in to Claude Code first. If Vapor runs on this host, skip the installer.",
          "",
          "```sh",
          CLI_HOST_SETUP,
          ...CLI_STATUS_COMMANDS,
          "```",
          "",
          `Start Claude Code with manual approvals. [Check the launch settings](${base}/docs/getting-started#quickstart).`,
          "",
          "```sh",
          CLI_FIRST_SESSION,
          "```",
          "",
          "### Inspect a second host over SSH",
          "",
          ...HOST_STATUS_EXAMPLES.flatMap(terminalExample),
          HOST_STATUS_NOTE,
          "",
          `[Read how to check the second host](${base}/docs/pool-and-rex#two-machines).`,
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
          "On an Apple silicon Mac with macOS 14 or later, press `⌘⇧V` to open the menu bar panel. Press `⌘O` to find a session. To dispatch locally, use Rex on macOS 15 or later.",
          "",
          "### Capabilities",
          "",
          "- **Start a session.** Open the menu from another app, enter your request, and pick a project. The Dock badge shows when a session needs a decision.",
          "- **Sessions** open in Vapor when you click a row in the menu bar panel. In the full window, press `⌘K` to filter sessions or `⌘N` to start one. If the selected session has a Rex pane, press `⌘⇧R` to open it in Rex.",
          `- **[Forum](${base}/forum.md)** is the discussion view in your Field. In the full window, press \`⌘3\` to answer a project question or keep a decision.`,
          "- **Rex** requires macOS 15 or later. By default, a Rex tab holds up to four panes. Vapor fills open slots before it reuses an exited pane. Set the limit in `~/.config/vapor/routing.toml`.",
          "- Open **Harnesses** in Settings to see the usage windows each provider reports. Choose **Sync harnesses** to find local sign-ins or **Add harness** for another Claude or Codex subscription. Antigravity keeps one login per Mac.",
          "- **Missions:** Open Missions to see the latest pass, its fuel balance, and the reason it will return. Use Vapor for Mac 0.12.0 or later with a host running Vapor 0.7.0 or later. To manage shared fuel pools from a paired device, the host needs a stable Vapor 0.7.2 or later.",
          "- If you have access to the iOS test build, sign in, approve the code at `vapor.town/device`, and connect to your host over Vapor Pro Cloud Relay. In **Sessions**, review the **Needs you** section. Choose **Forum** to answer a question or **Pool** to check quota.",
          "- " + PAIRING_ACCESS,
          "",
          "### Install on a new Apple silicon Mac with macOS 14 or later",
          "",
          "```sh",
          MAC_HOST_SETUP,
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
          "### Open a tab and sign in",
          "",
          ...BROWSER_EXAMPLES.flatMap(terminalExample),
          "Enter passwords and complete verification challenges yourself. Use **Open link** for a sign-in link from your email. Choose **Return to agent** to finish or **Cancel** to stop.",
          "",
          "Use the control reference and page version from the latest snapshot. Pass the version with `--epoch` so the browser can reject stale clicks.",
          "",
          "### Record and review a workflow",
          "",
          "Choose **Start teaching** on one HTTPS or localhost page in a persistent profile. Actions take effect as you demonstrate them. Choose **Return to agent** to save or **Cancel** to discard the recording.",
          "",
          `Wait for \`learned\`. Check the saved name, site, and profile and confirm that \`matchesPage\` is true. Review each step during replay. [Check the recording before replay](${base}/docs/vapor-browser#workflows).`,
          "",
          "### Install the standalone app and start the background service",
          "",
          BROWSER_INSTALL_NOTE,
          "",
          "```sh",
          BROWSER_SETUP,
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
          comparisonTablesMarkdown(base),
          "",
          "### Compare tools by use case",
          "",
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
          `- **Vapor for Mac & iOS** (${base}/app): \`⌘⇧V\` menu bar dispatch, \`⌘O\` session browser, and a companion for iPhone. Connecting to your host from iPhone requires Vapor Pro and access to the iOS test build.`,
          `- **Vapor CLI** (${base}/harness): Choose a subscription on macOS or Linux. Claude Code and Codex can hand work to a replacement in the same terminal pane.`,
          `- **Vapor Browser** (${base}/browser): Use a named WebKit profile on macOS. Take over a sign-in, then return the tab to the agent.`,
          `- **Vapor Trail** (${REPOS.trail}): Self-contained \`trail\` binary and SQLite usage ledger pricing Claude Code, Codex, and Antigravity sessions in cents (fuel) and forecasting quota runway.`,
          `- **Vapor Music** (${base}/music): Live WebGL 2 3D piano roll, URL-shareable text scores, and zero-dependency synthesizer.`,
          `- **[Forum](${base}/forum.md)** is the discussion view in your Field. Answer project questions and keep decisions for the next session.`,
          "",
        ].join("\n"),
    },
    {
      fileName: "forum.md",
      routePath: "/forum",
      content:
        header("/forum") +
        "## Keep project decisions where agents can find them\n\n" +
        renderForumOverviewBody(base, true),
    },
    {
      fileName: "pricing.md",
      routePath: "/pricing",
      content:
        header("/pricing") +
        [
          "## Plans and pricing",
          "",
          "### Local ($0)",
          "",
          "Run Vapor on one machine with your own subscriptions. " + CLI_TERMS,
          "",
          ...FREE_FEATURES.map((detail) => "- " + detail),
          "",
          "### Vapor Pro",
          "",
          TRIAL_SUMMARY,
          "",
          `[Compare monthly and yearly prices](${base}/pricing) or [manage billing](${base}${PORTAL_PATH}).`,
          "",
          ...PRO_FEATURES.map(({ title, detail }) => `- **${title}.** ${detail}`),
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
          "On a new host, sign in to a coding agent first. This setup starts the service from the signed app.",
          "",
          "```sh",
          MAC_HOST_SETUP,
          "```",
          "",
          "### 2. CLI on an Apple silicon Mac or Linux on x86-64 or ARM64",
          "",
          "On a new Linux host without a systemd user session, run `vapord --state ~/.config/vapor/pool.json` in another terminal in place of the service install.",
          "",
          "```sh",
          CLI_HOST_SETUP,
          "```",
          "",
          "### 3. Standalone Vapor Browser (Apple silicon, macOS 14+)",
          "",
          BROWSER_INSTALL_NOTE,
          "",
          "```sh",
          BROWSER_SETUP,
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
      content: header("/vlint", VLINT_OVERVIEW) + renderVlintOverviewBody(base),
    },
    {
      fileName: "blog.md",
      routePath: "/blog",
      content:
        header("/blog") +
        [
          "## How Vapor works",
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
