// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: MIT

// What vapor.town answers at each address, including links to the older site.
// `keep` leaves the request to the rest of the Worker, so an address with no file there still gets 404.
// A redirect goes only to a page that answers the same question. Nothing here copies the request into an answer.

import { trimSlashes } from "@vaportown/contracts";

import { macAppcast } from "../../../site/mac-release.mjs";
import { posts } from "../../../site/blog/posts.mjs";

const BLOG = new Set(["/blog", ...posts.map(({ slug }) => "/blog/" + slug)]);

export type Answer =
  | { readonly kind: "keep" }
  | { readonly kind: "redirect"; readonly status: 302 | 308; readonly to: string }
  | { readonly kind: "gone"; readonly status: 404 | 410; readonly page: string };

const KEEP: Answer = { kind: "keep" };
const to = (address: string, status: 302 | 308 = 308): Answer => ({ kind: "redirect", status, to: address });
const gone = (page = "/removed"): Answer => ({ kind: "gone", status: 410, page });
const MISSING: Answer = { kind: "gone", status: 404, page: "/404" };

/** Keep the download used by the older app independent from the desktop channel. */
const MAC_DMG = "https://github.com/vaportown/vapor-mac/releases/download/v0.14.114/Vapor-0.14.114-macos.dmg";
const GITHUB = "https://github.com/vaportown";
/** The home of the subscription benchmarks. */
const SUBSCRIPTIONS = "https://aicharts.io/subscriptions";

/** Pages that another spelling or a trailing slash leads back to. */
const PAGES = new Set(["/", "/changelog", "/docs", "/docs/mac-app", "/docs/git-worktrees-for-coding-agents", "/field", "/trail", "/grid", "/docs/vapor-browser", "/docs/field", "/docs/grid", "/docs/trail", "/pricing", "/privacy", "/browser", "/account", "/device"]);
/** Kept pages with no Markdown copy. */
const NO_COPY: Readonly<Record<string, string>> = { "/pricing.md": "/pricing" };

// First match wins.
const RULES: readonly (readonly [RegExp, Answer])[] = [
  // Moved out of a folder that stays.
  [/^\/examples\/(harness-windows|subscription-usage)\.json$/, to("https://aicharts.io/api/subscriptions")],
  // Kept. These match the exact spelling.
  [/^\/(docs(\/(mac-app|git-worktrees-for-coding-agents|vapor-browser|grid|trail|field)(\.html)?)?|grid|field|trail|pricing|privacy|browser)?$/, KEEP],
  [/^\/(llms|llms-full)\.txt$/, KEEP],
  [/^\/(robots\.txt|sitemap\.xml|favicon\.svg|c4b9e7a1f82d46e0b3519d7c2e6a804f\.txt)$/, KEEP],
  [/^\/(account|device|auth)(\/.*)?$/, KEEP], // until the last paid period ends
  [/^\/spaces\/?$/, KEEP],
  [/^\/blog\/(rss|feed|atom)\.xml$/, KEEP],
  [/^\/news$/i, to("/blog")],
  [/^\/news(\.(json|html)|\/.*)$/i, gone()],
  [/^\/music(\/.*)?$/, KEEP],
  [/^\/music-(updates\.json|assets\/.*)$/, KEEP],
  [/^\/models\/terminal-bench\.json$/, KEEP], // the CLI reads it
  [/^\/(api|t)\/.*$/, KEEP],
  [/^\/(studio-icons|examples|og|brand)\/.*$/, KEEP], // other repositories embed these
  [/^\/(styles|fonts)\/.*$/, KEEP], // the Music pages load these
  [/^\/(theme\.js|music-loader\.mjs)$/, KEEP],
  // Moved. From here on, capital letters and a trailing slash don't matter.
  [/^\/install\.sh$/i, to("https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh", 302)],
  [/^\/download\/mac\.dmg$/i, to(MAC_DMG, 302)],
  [/^\/mac\/appcast\.xml$/, to(macAppcast, 302)],
  [/^\/tokenmaxxing$/i, to("https://docs.google.com/presentation/d/15IfU0Yo7C-wUXgIh9WW4IImTUCrpU2bywcH2fizRC0k/edit?usp=sharing", 302)],
  [/^\/app(\/index\.html)?$/i, to("/docs/mac-app", 302)], // These addresses belonged to the 0.7 Mac app.
  [/^\/(harness|router|dispatch|town)$/i, to("/")],
  [/^\/download$/i, to("/#install")],
  [/^\/(developers|studio(\/.*)?)$/i, to("/docs")], // a browser keeps #trail through this
  [/^\/docs\/(getting-started|install-and-update-claude-code-codex-and-antigravity)$/i, to("/docs#install")],
  [/^\/docs\/openai-codex-cli-install-config-and-pooling$/i, to("/docs#logins")],
  [/^\/docs\/opencode-and-oh-my-opencode-setup-with-vapor$/i, to("/docs#opencode")],
  [/^\/docs\/(rex-task-dispatch|pool-and-rex)$/i, to("/docs#sessions")],
  [/^\/docs\/missions$/i, to("/docs#missions")],
  [/^\/docs\/(coding-agent-pricing-and-quotas|in-place-rotation|reset-claiming|quota-errors-and-limit-troubleshooting)$/i, to("/docs#usage")],
  [/^\/forum\/claude-code-429-rate-limit-and-5-hour-window-recovery$/i, to("/docs#usage")],
  [/^\/docs\/updates$/i, to("/docs#update")],
  [/^\/docs\/clean-uninstall-and-reset-claude-code-codex-antigravity$/i, to("/docs#remove")],
  [/^\/docs\/faq$/i, to("/docs")],
  [/^\/docs\/telemetry$/i, to("/privacy")],
  [/^\/docs\/(vapor-browser-cli-and-mcp|authenticated-browser-workflows-and-human-handoff|clawhub-and-agent-skills-browser-automation)$/i, to("/browser")],
  [/^\/(vapor-browser|browser\/.+|compare\/vapor-browser-vs-.+)$/i, to("/browser")],
  [/^\/updates$/i, to(`${GITHUB}/vapor/releases`)],
  [/^\/tools\/agent-cost-calculator$/i, to(`${GITHUB}/vapor-trail`)],
  [/^\/blog\/subscription-yield-measured-locally(\/index\.html)?$/i, to(SUBSCRIPTIONS)],
  [/^\/models\/claude-code-usage-limits-max-and-ultra(\/index\.html)?$/i, to(`${SUBSCRIPTIONS}/claude`)],
  [/^\/models\/codex-usage-limits-chatgpt-pro(\/index\.html)?$/i, to(`${SUBSCRIPTIONS}/codex`)],
  [/^\/models\/antigravity-quota-google-ai-ultra(\/index\.html)?$/i, to(`${SUBSCRIPTIONS}/antigravity`)],
  [/^\/cumulus$/i, to(`${GITHUB}/cumulus`)],
  [/^\/vapor-spec$/i, to(`${GITHUB}/vapor-spec`)],
  [/^\/(vlint|ra)(\/.*)?$/i, to(`${GITHUB}/vlint`)], // not its Pages site, which sends visitors back here
  [/^\/forum$/i, to(`${GITHUB}/vapor-forum`)],
  [/^\/world$/i, to("https://npc.ing/earth")],
  [/^\/(npc|world)(\/.*)?$/i, to("https://npc.ing")],
  // Removed.
  [/^\/workflows(\/.*)?$/i, gone("/workflows-ended")],
  [/^\/(vision|buildlog|prompts)\.json$/i, gone()],
  [/^\/(vocab|buildlog|prompts|vision|templates|directory|forum|tools|models|compare|blog|docs|lab|systems)(\/.*)?$/i, gone()],
  // The pages that say so, asked for by name.
  [/^\/(removed|workflows-ended)(\.html)?$/, gone()],
  [/^\/404(\.html)?$/, MISSING],
];

/**
 * The entries of `run_worker_first` in wrangler.jsonc that these rules need, so that no file left in the
 * assets answers in their place. The Worker's own routes, such as /api/*, need their entries as well.
 */
export const WORKER_FIRST: readonly string[] = [
  "/*.md", "/404*", "/removed*", "/workflows*", "/install.sh", "/download*", "/mac/appcast.xml", "/tokenmaxxing*", "/app", "/app/", "/app/index.html",
  "/harness*", "/router*", "/dispatch*", "/town*", "/developers*", "/studio", "/studio/*", "/docs/*", "/forum*",
  "/browser/*", "/vapor-browser*", "/compare*", "/blog*", "/buildlog*", "/updates*", "/changelog*", "/tools*",
  "/cumulus*", "/vapor-spec*", "/vlint*", "/ra", "/ra/*", "/world*", "/npc*", "/vocab*", "/news*", "/prompts*",
  "/vision*", "/templates*", "/directory*", "/models", "/models/*", "/lab*", "/systems*",
  "/examples/harness-windows.json", "/examples/subscription-usage.json",
];

/** Answers a URL's pathname. A Markdown copy follows the rule of its page. */
export function retiredAnswer(pathname: string): Answer {
  // Two slashes at the start, or a backslash, can be read as another host.
  if (pathname.startsWith("//") || pathname.includes("\\")) return MISSING;
  const copyless = NO_COPY[pathname];
  if (copyless) return to(copyless);
  if (/^\/news\.md$/i.test(pathname)) return to("/blog.md");
  const page = pathname.replace(/\.md$/i, "");
  const trimmed = trimSlashes(page) || "/";
  const lower = trimmed.toLowerCase();
  // An old folder link and its Markdown twin each lead to the current edition in one step.
  const blog = lower.replace(/\/index\.html$/, "");
  const markdown = /\.md$/i.test(pathname);
  if (lower === "/docs/session-layout" || lower === "/docs/session-layout.html") {
    return to(markdown ? "/docs.md" : "/docs#sessions");
  }
  if (blog === "/blog/above-the-harness") {
    return to("/blog/rex-and-the-layer-above-the-harness" + (markdown ? ".md" : ""));
  }
  if (blog === "/blog/agent-browsers-and-vapor-browser") return to(markdown ? "/browser.md" : "/browser#profile");
  if (blog === "/blog/multi-forge-pr-shepherd-and-btw-messaging") return to("/docs#sessions");
  if (blog === "/blog/documentation-drift") return to(`${GITHUB}/cumulus`);
  if (BLOG.has(blog)) {
    const canonical = blog + (markdown ? ".md" : "");
    return canonical === pathname ? KEEP : to(canonical);
  }
  if (lower.endsWith(".html") && BLOG.has(lower.slice(0, -5))) return KEEP;
  if (PAGES.has(lower) && lower !== page) return to(lower);
  return RULES.find(([pattern]) => pattern.test(pattern.ignoreCase ? trimmed : page))?.[1] ?? KEEP;
}
