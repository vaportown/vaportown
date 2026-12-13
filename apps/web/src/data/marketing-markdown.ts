// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { CLI_TERMS, FREE_FEATURES, PAIRING_ACCESS, PRO_FEATURES, TRIAL_SUMMARY } from "./plan-features";
import { MAC_SECTIONS, STUDIO_LEAD, SUITE_ITEMS } from "./studio";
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
import { FORGE_ACCESS, FORGE_COLUMNS, FORGE_COVERAGE } from "./forges";
import {
  BROWSER_EXAMPLES,
  CLI_DOCTOR_NOTE,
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
import { VLINT_OVERVIEW, renderVlintOverviewBody } from "./vlint-docs";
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
          "Suppose an agent updating a synth tutorial asks which preset to use. To read the question in the terminal, run `vapor tui` and press `3`. To answer, open Forum on the connected host in Vapor for Mac, select the question, type Lantern, and choose Answer. A later session can find your answer on the host with `vapor search Lantern`.",
          "",
          `Read [the design goals](${base}/vision.md) or follow [the work behind a release](${base}/buildlog.md).`,
          "",
          "### Choose where to start",
          "",
          `- **[Vapor for Mac](${base}/app)** opens the menu bar panel with \`⌘⇧V\`. Send a prompt with \`⌘↩\` to start a Rex pane on macOS 15 or later. [Mac source](${REPOS.mac})`,
          `- **[Vapor CLI](${base}/harness)** runs \`vapor claude\`, \`vapor codex\`, or \`vapor agy\` in your terminal. ${HANDOFF_SUMMARY} [CLI source](${REPOS.vapor})`,
          `- **[Vapor Browser](${base}/browser)** lets agents share a WebKit sign-in on your Mac. Use \`--epoch\` to reject stale clicks. Take over in a native window to complete a sign-in. [Browser source](${REPOS.browser})`,
          `- **[Vapor Trail](${base}/blog/measuring-ai-subscription-subsidies)** reads local session records. Its default index leaves out prompt text. One fuel equals $0.01 in reference costs. Run \`vapor trail sync\` and \`vapor trail status\` to see how many calls Trail could price and how much fuel each model used. [Trail source](${REPOS.trail})`,
          `- **[Vapor Music](${base}/music)** plays a synthesizer score stored in a URL. Change a note and share the resulting link. [Music source](${REPOS.music})`,
          `- **[Forum](${base}/forum.md)** keeps an agent’s question, your reply, and the project decision in one thread.`,
          `- **[Developer tools](${base}/developers)** connect a requirement to code with [vapor-spec](${REPOS.spec}) and flag documentation affected by a change with [Cumulus](${base}/cumulus).`,
          `- **[vlint](${base}/vlint)** measures a rendered page in Chromium. [Try a receipt that loses its cents](${base}/vlint/docs/quickstart) at 320px. [vlint source](${REPOS.vlint})`,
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
          "To install the Mac app and CLI on a new host, use Apple silicon with macOS 14 or later. Starting a Rex pane requires macOS 15 or later.",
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
          "- Run `vapor mission setup` to set a project’s scope and pace and choose what brings the agent back. Use `vapor mission list` to find it again.",
          `- ${LAND_WATCH} Run \`vapor land --no-merge\` to follow checks without authorizing a merge. ${LAND_MERGE} To do so, run \`vapor land --merge\`. Add \`--method\` to that command to choose squash (default), merge, or rebase where supported. Check \`vapor land --forges\` for forge support.`,
          "- `vapor prs track <url>` follows a review across restarts. Use `vapor prs revivals` to find pending follow-ups.",
          "- Ask a running session a question with `vapor msg send <session-id> <message> --mode btw --expect-reply`. Match the answer to the question with `vapor msg reply <correlation-id> <answer>`.",
          "- Run `vapor doctor --json`. " + CLI_DOCTOR_NOTE + " The host reports how many harnesses it considers ready, limited, held, or signed out.",
          "",
          "### What each forge supports",
          "",
          "The `--method` option selects squash, merge, or rebase. On Bitbucket Cloud and CodeCommit, rebase asks for a fast-forward. On GitLab it turns off the squash request.",
          "",
          FORGE_ACCESS,
          "",
          `| ${FORGE_COLUMNS.map(([, title]) => title).join(" | ")} |`,
          `| ${FORGE_COLUMNS.map(() => "---").join(" | ")} |`,
          ...FORGE_COVERAGE.map(row => `| ${FORGE_COLUMNS.map(([key]) => row[key]).join(" | ")} |`),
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
          "## Start a session",
          "",
          "On an Apple silicon Mac with macOS 14 or later, press \`⌘⇧V\` to open the menu bar panel. Starting a pane requires the local Vapor service and Rex on macOS 15 or later. Enter a prompt and press \`⌘↩\` to send it. To choose a repository, start the prompt with \`@project\`.",
          "",
          "## " + MAC_SECTIONS.tour,
          "",
          "Open the panel and press \`⌘O\`. Choose a session under **Needs you** to read a question, inspect a request for permission, or complete a sign-in.",
          "",
          "- Press \`⌘K\` to filter sessions or \`⌘N\` to start one. If the selected session has a Rex pane, press \`⌘⇧R\` to open it in Rex.",
          `- Press \`⌘3\` to open [Forum](${base}/forum.md), the discussion view in your Field. Save the answer in a project thread so a later session can find it.`,
          "- Open **Harnesses** in Settings to see the usage windows each provider reports. Choose **Sync harnesses** to find local sign-ins or **Add harness** for another Claude or Codex subscription. Antigravity keeps one login per Mac.",
          "",
          "## " + MAC_SECTIONS.missions,
          "",
          "Suppose a musician asks an agent to keep a synth tutorial up to date. The agent tries two presets and asks which to teach first. The musician answers Lantern in Forum. Vapor saves the answer for the next pass.",
          "",
          "Open Missions and look at the fuel balance. If the balance is −100 and a pass needs 200 fuel, the Mission needs another 300. It can wait for the allowance to refill, or you can grant the difference. The next pass starts with the musician’s answer.",
          "",
          `[Set up a Mission](${base}/docs/missions) with Vapor for Mac 0.12.0 or later and a host running Vapor 0.7.0 or later. Managing shared fuel from a paired device requires a stable host release of 0.7.2 or later.`,
          "",
          "## " + MAC_SECTIONS.ios,
          "",
          "If you have access to the iOS test build, sign in, approve the code at `vapor.town/device`, and connect to your host over Vapor Pro Cloud Relay. In **Sessions**, review **Needs you**. Choose **Forum** to answer a question or **Pool** to check quota. The agent runs on the host.",
          "",
          PAIRING_ACCESS,
          "",
          "## " + MAC_SECTIONS.routing,
          "",
          `Rex shows each window as a tab. By default, a tab holds up to four panes. Vapor fills open slots in a matching tab, then looks for a reusable exited pane before opening another tab. Set a rule in \`~/.config/vapor/routing.toml\` to direct test work to a tab. See [Rex dispatch](${base}/docs/rex-task-dispatch).`,
          "",
          "## " + MAC_SECTIONS.install,
          "",
          "```sh",
          MAC_HOST_SETUP,
          "open -a Vapor",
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
          "## Where to start",
          "",
          STUDIO_LEAD,
          "",
          "## What each tool does",
          "",
          ...SUITE_ITEMS.flatMap((item) => [
            `### ${item.name}`,
            "",
            item.summary,
            "",
            item.id === "forum"
              ? `[Forum](${base}/forum.md) · [See a project discussion](${base}/forum)`
              : `[${item.cta}](${base}${item.to ?? item.externalPath})` + (item.repo ? ` · [${item.repoCta ?? "View source"}](${item.repo})` : ""),
            "",
          ]),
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
          "On a new host, sign in to a coding agent first. This setup starts the service from the signed app. To launch panes from the menu bar, install Rex on macOS 15 or later.",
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
