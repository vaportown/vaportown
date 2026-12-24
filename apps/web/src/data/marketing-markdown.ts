// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { renderSetupPrompt } from "@vaportown/domain";
import { SETUP } from "./guide-setup";
import { OPENCODE_GUIDE } from "./doc-nav";
import { IPHONE_BETA_PATH } from "../lib/auth-return";
import { CLI_TERMS, FREE_FEATURES, PRICING, PRO_FEATURES, TRIAL_SUMMARY } from "./plan-features";
import { MAC_SECTIONS, MAC_SUMMARY, MAC_TITLE } from "./mac";
import { comparisonMarkdown } from "./product-comparisons";
import { HARNESS_META } from "./harnesses";
import { TOUR } from "./tour";
import { BROWSER_SITES, BROWSER_SITES_TRADEMARKS, BROWSER_SITES_VERSION, BROWSER_SITE_TOTALS, siteCountLabel } from "./browser-sites";
import { WORK } from "./work";
import { SYSTEM_PATHS } from "./system-nav";
import { BOOKING_PATH, BOOKING_REQUIREMENT, COMMERCIAL_LICENSING, PORTAL_PATH, ENTERPRISE_BEN, ENTERPRISE_PRICE, ENTERPRISE_STEPS, ENTERPRISE_SUPPORT } from "./enterprise";
import { systemMarkdown } from "./systems";
import { BLOG_NAV_ITEMS } from "./blog/manifest";
import { COMPARE_INDEX_TITLE, comparisonTablesMarkdown } from "./compare-groups";
import { FORUM_NAV_ITEMS } from "./forum-nav";
import { COMPARE_NAV_ITEMS } from "./compare-nav";
import { formatDirectoryMarkdown } from "./directory-markdown";
import { SPEC_TITLE, SPEC_LEAD, specMarkdown } from "./vapor-spec";
import { CUMULUS_TITLE, CUMULUS_LEAD, TOOLS_TITLE, TOOLS_LEAD, cumulusMarkdown, developerMarkdown } from "./developer-tools";
import { formatModelsIndexMarkdown } from "./models";
import { FORGE_ACCESS, FORGE_COLUMNS, FORGE_COVERAGE } from "./forges";
import { BROWSER_EXAMPLES, CLI_FIRST_SESSION, CLI_LAUNCH_NOTE } from "./terminal-examples";
import {
  BROWSER, BROWSER_COMMANDS, BROWSER_INSTALL_NOTE, BROWSER_SETUP, CLI, CLI_QUICK_HOSTS,
  CLI_QUICK_SETUP, CLI_VERSION, DOWNLOAD, FORUM_CLAIM_NOTE, HANDOFF_SUMMARY, HOME, MAC_DMG_URL,
  MAC_BROWSER_VERSION, MAC_VERSION, OPENCODE, REPOS, ROTATION_CHECK,
} from "./product";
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
    `In [Vapor for Mac ${MAC_VERSION}](${REPOS.mac}/releases/tag/v${MAC_VERSION}), open Forum on the connected host. Select the question and type in **Your answer**. To save the reply for other sessions, select **Keep as project decision** before you choose **Answer**.`,
    "",
    "For example, a musician chooses the Lantern preset for the opening exercise in a synth guide. Keep the answer in the project thread. Run `vapor search Lantern` on that host to find it again.",
    "",
    FORUM_CLAIM_NOTE + " The host stores threads, claims, and answers in its local Vapor database, `vapor.db`.",
    "",
    `A Mission created with [Vapor CLI ${CLI_VERSION}](${REPOS.vapor}/releases/tag/v${CLI_VERSION}) can wait for a Forum answer. The reply makes it eligible for another pass when its fuel and routing settings allow.`,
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

  const mac = `[Download Vapor for Mac](${MAC_DMG_URL}) · Apple silicon, macOS 14+ · v${MAC_VERSION}`;
  const betaRequest = [
    DOWNLOAD.beta,
    "",
    `[${DOWNLOAD.betaLabel}](${base}${IPHONE_BETA_PATH})`,
    "",
  ];
  const cli = [`### CLI only · ${CLI_QUICK_HOSTS}`, "", "```sh", CLI_QUICK_SETUP, "```", "", ...renderSetupPrompt(SETUP.vapor)];
  const start = `[Getting started](${base}/docs/getting-started.md)`;
  const browser = `[Vapor Browser](${base}/browser)`;
  const opencode = `[${OPENCODE.title}](${base}${OPENCODE_GUIDE.mdPath})`;
  const plans = `[Plans and pricing](${base}/pricing)`;
  const relayPricing = `[Cloud Relay pricing](${base}/pricing#cloud-relay)`;

  return [
    { fileName: "developers.md", routePath: "/developers", content: header("/developers", { title: TOOLS_TITLE, description: TOOLS_LEAD }) + developerMarkdown(base) },
    { fileName: "vapor-spec.md", routePath: "/vapor-spec", content: header("/vapor-spec", { title: SPEC_TITLE, description: SPEC_LEAD }) + specMarkdown(base) },
    { fileName: "cumulus.md", routePath: "/cumulus", content: header("/cumulus", { title: CUMULUS_TITLE, description: CUMULUS_LEAD }) + cumulusMarkdown(base) },
    ...SYSTEM_PATHS.map((path) => ({ fileName: path.slice(1) + ".md", routePath: path, content: systemMarkdown(path) })),
    {
      fileName: "index.md",
      routePath: "/",
      content:
        header("/", { title: HOME.title, description: HOME.summary }) +
        [
          `## ${HOME.title}`,
          "",
          `**${HOME.preview.label}** · ${HOME.preview.summary} [${HOME.preview.action}](${HOME.preview.url})`,
          "",
          `## ${HOME.preview.stable}`,
          "",
          HOME.terms + " " + HOME.planned,
          "",
          mac,
          "",
          ...renderSetupPrompt(SETUP.mac),
          ...cli,
          `## ${TOUR.title}`,
          "",
          `“${TOUR.prompt}”`,
          "",
          `- [Mac app and menu bar](${base}/app) · ${TOUR.dispatch} ${TOUR.sessions}`,
          `- [Terminal](${base}/harness) · ${TOUR.terminal} ${TOUR.rotation} ${TOUR.retry}`,
          `- [iPhone](${base}/app#ios) · ${TOUR.phone} ${TOUR.answer}`,
          `- ${opencode} · ${OPENCODE.summary}`,
          "",
          `## ${BROWSER.title}`,
          "",
          BROWSER.summary + " " + TOUR.browserDemo,
          "",
          TOUR.browserPhone,
          "",
          TOUR.sharedTab + " [Pair your iPhone](" + base + "/docs/vapor-browser#iphone-tab)",
          "",
          browser,
          "",
          "## Start for free on your computer",
          "",
          `Use the Mac app, CLI, and Vapor Browser with your own subscriptions. ${plans} · [Source on GitHub](${REPOS.vapor}) · FSL-1.1-MIT`,
          "",
          "## More ways to work",
          "",
          `- [Check again after a release](${base}/docs/missions.md)`,
          `- [Keep a project decision](${base}/forum)`,
          `- [Follow a pull request](${base}/harness#forges)`,
          "",
          `${start} · [Workflows](${base}/workflows) · [Compare tools](${base}/compare) · [Compare models](${base}/models) · [Site directory](${base}/directory)`,
          "",
        ].join("\n"),
    },
    {
      fileName: "harness.md",
      routePath: "/harness",
      content:
        header("/harness", { title: "Vapor CLI · " + CLI.title, description: CLI.summary }) +
        [
          ...cli,
          "## Start your first session",
          "",
          CLI.start + " " + CLI.switching + " " + TOUR.terminal,
          "",
          ...Object.values(HARNESS_META).map(({ label, binary }) => `- ${label} · \`vapor ${binary}\``),
          "",
          CLI_LAUNCH_NOTE,
          "",
          "To answer Claude Code’s permission prompts yourself, run the following command.",
          "",
          "```sh", CLI_FIRST_SESSION, "```",
          "",
          `### ${opencode}`,
          "",
          OPENCODE.summary,
          "",
          "```sh", OPENCODE.status, "```",
          "",
          "## When the work pauses",
          "",
          TOUR.rotation + " " + ROTATION_CHECK,
          "",
          `${HANDOFF_SUMMARY} [What carries over](${base}/docs/in-place-rotation.md) · [When to use a reset](${base}/docs/reset-claiming.md)`,
          "",
          TOUR.retry,
          "",
          "## Follow a pull request",
          "",
          "After pushing, run `vapor land --no-merge` from your Vapor session to follow checks without authorizing a merge.",
          "",
          FORGE_ACCESS,
          "",
          `| ${FORGE_COLUMNS.map(([, title]) => title).join(" | ")} |`,
          `| ${FORGE_COLUMNS.map(() => "---").join(" | ")} |`,
          ...FORGE_COVERAGE.map(row => `| ${FORGE_COLUMNS.map(([key]) => row[key]).join(" | ")} |`),
          "",
          "```sh", "vapor land --forges", "vapor land --list", "```",
          "",
          `${start} · [Use a second computer](${base}/docs/pool-and-rex#two-machines) · [Build a plugin](${base}/docs/plugins.md)`,
          "",
          ...comparisonMarkdown("/harness", base),
        ].join("\n"),
    },
    {
      fileName: "app.md",
      routePath: "/app",
      content:
        header("/app", { title: MAC_TITLE, description: MAC_SUMMARY }) +
        [
          mac,
          "",
          ...renderSetupPrompt(SETUP.mac),
          `## ${MAC_SECTIONS.tour}`,
          "",
          `“${TOUR.prompt}”`,
          "",
          TOUR.dispatch + " " + TOUR.sessions,
          "",
          TOUR.usage,
          "",
          `## ${MAC_SECTIONS.install}`,
          "",
          "Sign in to Claude Code, Codex, or Antigravity. Vapor can find your sign-ins on this Mac.",
          "",
          `[Send a prompt](${base}/docs/mac-app#check-launch) · [Continue a session](${base}/docs/mac-app#reply)`,
          "",
          `## ${MAC_SECTIONS.routing}`,
          "",
          `Choose a Mac with your project files. Give each project its own [Rex tab](${base}/docs/rex-task-dispatch.md).`,
          "",
          `## ${MAC_SECTIONS.ios}`,
          "",
          ...betaRequest,
          TOUR.phone,
          "",
          TOUR.answer,
          "",
          `[Pair an iPhone](${base}/docs/remote-and-mobile-coding-agents.md) · ${relayPricing}`,
          "",
          ...comparisonMarkdown("/app", base),
        ].join("\n"),
    },
    {
      fileName: "browser.md",
      routePath: "/browser",
      content:
        header("/browser", { title: "Vapor Browser · " + BROWSER.title, description: BROWSER.summary }) +
        [
          mac,
          "",
          "## Sign in and return the tab",
          "",
          TOUR.browserDemo,
          "",
          TOUR.browserPhone,
          "",
          TOUR.sharedTab + " [Pair your iPhone](" + base + "/docs/vapor-browser#iphone-tab)",
          "",
          "Agents using one profile share its sign-ins. Give separate profiles to agents that use different logins.",
          "",
          "If the site emails you a sign-in link, choose **Open link** in the agent’s window. Check the site and account before you choose **Return to agent**.",
          "",
          `## Any site works. These ${BROWSER_SITES.length} also get Direct mode.`,
          "",
          `Your agent can use any site through the page, the way you would. These ${BROWSER_SITES.length} also have Direct mode: built-in actions that read feeds, inboxes, and analytics in one step. Posts and messages wait for your approval in the Browser window.`,
          "",
          ...BROWSER_SITES.map(site => `- ${site.name}: ${siteCountLabel(site.id)}`),
          "",
          `Direct mode runs ${BROWSER_SITE_TOTALS.reads + BROWSER_SITE_TOTALS.writes} site actions in standalone Vapor Browser ${BROWSER_SITES_VERSION}. The Browser ${MAC_BROWSER_VERSION} bundled with Vapor for Mac has fewer. [See every action](${base}/docs/vapor-browser#direct-mode). ${BROWSER_SITES_TRADEMARKS}`,
          "",
          "## Show your agent where to look",
          "",
          BROWSER.point + " [How to select an element](" + base + "/docs/vapor-browser#point-to-an-element)",
          "",
          `In the [interactive example](${base}/browser#teach), show your agent how to find Deployment #184 in Staging. You decide whether to save the steps. [Learn how replay works](${base}/docs/vapor-browser#workflows).`,
          "",
          "## Install Vapor Browser on its own",
          "",
          "Vapor for Mac includes Vapor Browser. For a separate install, run this command in Terminal. " + BROWSER_INSTALL_NOTE,
          "",
          "```sh", BROWSER_SETUP, "```",
          "",
          ...renderSetupPrompt(SETUP.browser),
          "## Try the CLI or connect an MCP client",
          "",
          BROWSER_COMMANDS,
          "",
          ...BROWSER_EXAMPLES.flatMap(terminalExample),
          `[Vapor Browser guide](${base}/docs/vapor-browser.md) · [Source on GitHub](${REPOS.browser})`,
          "",
          ...comparisonMarkdown("/browser", base),
        ].join("\n"),
    },
    {
      fileName: "compare.md",
      routePath: "/compare",
      content:
        header("/compare") +
        [
          "## " + COMPARE_INDEX_TITLE,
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
          "## Free and Pro",
          "",
          PRICING.provider,
          "",
          "### Free on one computer",
          "",
          "$0 · No Vapor sign-in",
          "",
          PRICING.local + " " + CLI_TERMS,
          "",
          `[Download Vapor](${base}/download)`,
          "",
          ...FREE_FEATURES.map((detail) => "- " + detail),
          "",
          "### Vapor Pro",
          "",
          PRICING.remote,
          "",
          `${PRICING.hosting} [${PRICING.guide}](${base}/docs/cloud-relay).`,
          "",
          TRIAL_SUMMARY,
          "",
          `[Compare monthly and yearly prices](${base}/pricing) or [manage billing](${base}${PORTAL_PATH}).`,
          "",
          ...PRO_FEATURES.map(({ title, parts }) => {
            const text = parts.map((part) => typeof part === "string"
              ? part : `[${part.label}](${base}${part.href})`).join("");
            return `- **${title}.** ${text}`;
          }),
          "",
          "### Vapor Enterprise",
          "",
          `${ENTERPRISE_PRICE}. Vapor creator [Ben Guo](${ENTERPRISE_BEN}) ${ENTERPRISE_SUPPORT}`,
          "",
          ...ENTERPRISE_STEPS.map((step, i) => `${i + 1}. ${step}`),
          "",
          `[Book a call](${base}${BOOKING_PATH}). ${BOOKING_REQUIREMENT}`,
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
        header("/download", { title: DOWNLOAD.title, description: DOWNLOAD.summary }) +
        [
          DOWNLOAD.local,
          "",
          "## Vapor for Mac",
          "",
          mac,
          "",
          DOWNLOAD.mac,
          "",
          DOWNLOAD.macRex,
          "",
          ...renderSetupPrompt(SETUP.mac),
          "## Vapor CLI",
          "",
          DOWNLOAD.cliHosts,
          "",
          "```sh",
          CLI_QUICK_SETUP,
          "```",
          "",
          DOWNLOAD.cli,
          "",
          ...renderSetupPrompt(SETUP.vapor),
          `${DOWNLOAD.hosting} ${relayPricing}`,
          "",
          "## iPhone beta",
          "",
          ...betaRequest,
          DOWNLOAD.phone,
          "",
          `[Try the iPhone demo](${base}/app#ios)`,
          "",
          "## Windows",
          "",
          `${DOWNLOAD.windows} [Connect over SSH](${base}/docs/remote-and-mobile-coding-agents#ssh-and-tmux).`,
          "",
          HOME.planned,
          "",
          "## Included tools",
          "",
          "### Vapor Browser",
          "",
          "Give your agents a browser of their own on your Mac.",
          "",
          `[Install Vapor Browser on its own](${base}/browser#install)`,
          "",
          ...renderSetupPrompt(SETUP.browser),
          "### Vapor Trail",
          "",
          DOWNLOAD.trail,
          "",
          `[Review usage](${base}/docs/coding-agent-pricing-and-quotas#local-audit-and-pooling) · [Use Trail without the CLI](${REPOS.trail}#install)`,
          "",
          ...renderSetupPrompt(SETUP.trail),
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
