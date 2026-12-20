// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// One page per Direct mode site at /browser/<site>. The action tables come from
// browser-site-actions.json, which scripts/browser-site-actions.mjs copies from
// a Vapor Browser commit. The HTML page and the Markdown download share this text.

import ACTIONS from "./browser-site-actions.json";
import { BROWSER_SITE_NAV, type BrowserSiteNavItem } from "./browser-site-nav";
import { BROWSER_SITES_TRADEMARKS } from "./browser-sites";

export interface BrowserSiteAction {
  readonly id: string;
  readonly site: string;
  readonly kind: "read" | "write";
  readonly summary: string;
  readonly params: readonly {
    readonly name: string;
    readonly type: string;
    readonly required: boolean;
    readonly summary: string;
    readonly allowedValues?: readonly string[];
    readonly defaultValue?: unknown;
  }[];
}

export const BROWSER_SITE_ACTIONS = ACTIONS.actions as readonly BrowserSiteAction[];
export const BROWSER_SITE_ACTIONS_SOURCE = ACTIONS.source;

interface SiteCopy {
  /** Profile name used in the examples. */
  readonly profile: string;
  readonly signIn: string;
  readonly read: { readonly id: string; readonly params: Record<string, unknown> };
  readonly write?: { readonly id: string; readonly params: Record<string, unknown> };
  /** The site's own developer route, described from its documentation. */
  readonly api: { readonly heading: string; readonly text: string; readonly links: readonly (readonly [string, string])[] };
  /** Known traces from the Vapor Browser site action catalog. */
  readonly traces?: string;
}

// claim[browser.site-pages]
const COPY: Readonly<Record<string, SiteCopy>> = {
  x: {
    profile: "x",
    signIn: "https://x.com/",
    read: { id: "x.search.read@1", params: { query: "vapor browser", tab: "latest" } },
    write: { id: "x.reply.create@1", params: { tweetId: "1234567890", text: "Thanks, fixed in the next release." } },
    api: {
      heading: "Vapor Browser or the X MCP server?",
      text: "X runs an official MCP server that calls the X API. It signs in through X's OAuth and follows the X API's access rules. Use it when you want the X API's endpoints in your agent. Use Vapor Browser when your agent should work in your own signed-in profile and ask you before each post.",
      links: [["X MCP documentation", "https://docs.x.com/tools/mcp"]],
    },
  },
  linkedin: {
    profile: "linkedin",
    signIn: "https://www.linkedin.com/",
    read: { id: "linkedin.dm.inbox.read@1", params: { unreadOnly: true, maxItems: 20 } },
    write: { id: "linkedin.post.create@1", params: { text: "We shipped site pages for Vapor Browser." } },
    api: {
      heading: "Vapor Browser or the LinkedIn API?",
      text: "LinkedIn publishes no MCP server of its own. Its open API permissions cover sign-in and posting, and none of them reads your feed or messages. Other LinkedIn MCP servers either wrap that API or drive a signed-in browser. Vapor Browser reads and writes in your own profile, and each write waits for your approval.",
      links: [["LinkedIn API documentation", "https://learn.microsoft.com/en-us/linkedin/"]],
    },
  },
  instagram: {
    profile: "instagram",
    signIn: "https://www.instagram.com/",
    read: { id: "instagram.dm.inbox.read@1", params: { tab: "primary", unreadOnly: true } },
    write: { id: "instagram.dm.send@1", params: { recipientHandle: "a.friend", text: "Running late, see you at 7." } },
    api: {
      heading: "Vapor Browser or the Instagram API?",
      text: "Meta's Instagram API works only with business and creator profiles, through an app you register. It does not serve a personal profile. Vapor Browser works with whichever profile you sign in to, and asks you before it sends or comments.",
      links: [["Instagram Platform documentation", "https://developers.facebook.com/docs/instagram-platform"]],
    },
    traces: "Opening an Instagram conversation marks it seen. Opening notifications can clear the badge. Instagram and Threads can share one profile and one rate limit.",
  },
  threads: {
    profile: "instagram",
    signIn: "https://www.threads.com/",
    read: { id: "threads.feed.read@1", params: { handle: "threads", maxItems: 10 } },
    write: { id: "threads.post.create@1", params: { text: "Notes from today's release." } },
    api: {
      heading: "Vapor Browser or the Threads API?",
      text: "Meta's Threads API publishes and reads posts for the person who authorizes your registered app. Use it for a product that many people sign in to. Use Vapor Browser when your agent should read and reply as you, without a developer app, and ask you before each post.",
      links: [["Threads API documentation", "https://developers.facebook.com/docs/threads"]],
    },
    traces: "Opening notifications can clear the badge. Threads can share a profile and a rate limit with Instagram.",
  },
  tiktok: {
    profile: "tiktok",
    signIn: "https://www.tiktok.com/",
    read: { id: "tiktok.search.read@1", params: { query: "coding agents", maxItems: 10 } },
    api: {
      heading: "Vapor Browser or the TikTok API?",
      text: "TikTok's developer APIs need a registered app, and TikTok reviews each permission. Vapor Browser reads TikTok as you see it in your own profile. Direct mode has no TikTok writes, so it never posts, likes, or follows.",
      links: [["TikTok for Developers", "https://developers.tiktok.com/"]],
    },
    traces: "A TikTok feed read plays videos, which TikTok counts as views. A post page can autoplay its video. Opening Activity can mark every notification read.",
  },
  bluesky: {
    profile: "bluesky",
    signIn: "https://bsky.app/",
    read: { id: "bluesky.notifications.read@1", params: { filter: "mentions" } },
    write: { id: "bluesky.post.create@1", params: { text: "Release notes are up." } },
    api: {
      heading: "Vapor Browser or the AT Protocol API?",
      text: "Bluesky's AT Protocol API is open, and an app password lets a script act as you. Choose it for a bot or a feed generator. Choose Vapor Browser when you want the same review step and the same commands across Bluesky and other sites.",
      links: [["Bluesky API documentation", "https://docs.bsky.app/"]],
    },
    traces: "Bluesky message reads leave conversations unread.",
  },
  reddit: {
    profile: "reddit",
    signIn: "https://www.reddit.com/",
    read: { id: "reddit.feed.read@1", params: { subreddit: "rust", sort: "new", maxItems: 10 } },
    write: { id: "reddit.comment.create@1", params: { subreddit: "rust", postId: "abc123", text: "This fixed it for me, thanks." } },
    api: {
      heading: "Vapor Browser or the Reddit API?",
      text: "Reddit asks developers to request access and wait for approval before an app reads Reddit data. Vapor Browser reads the pages you can already see when signed in, and asks you before it posts, comments, or votes.",
      links: [["Reddit Responsible Builder Policy", "https://www.reddit.com/r/redditdev/comments/1oug31u/introducing_the_responsible_builder_policy_new/"]],
    },
    traces: "Reddit message reads leave conversations unread.",
  },
  hn: {
    profile: "hn",
    signIn: "https://news.ycombinator.com/login",
    read: { id: "hn.feed.read@1", params: { tab: "news", maxItems: 30 } },
    write: { id: "hn.comment.create@1", params: { id: "8863", text: "Thanks for the write-up." } },
    api: {
      heading: "Vapor Browser or the Hacker News API?",
      text: "The official Hacker News API is read-only and needs no sign-in, so it suits public stories and comments. It cannot read your notifications or saved items, and it cannot comment, vote, or submit. Vapor Browser does those as you, after you approve.",
      links: [["Hacker News API", "https://github.com/HackerNews/API"]],
    },
  },
  substack: {
    profile: "substack",
    signIn: "https://substack.com/",
    read: { id: "substack.feed.read@1", params: { tab: "for-you", maxItems: 10 } },
    write: { id: "substack.note.create@1", params: { text: "New post is up." } },
    api: {
      heading: "Vapor Browser or a Substack API?",
      text: "Substack offers no general API for reading your inbox or posting Notes. Vapor Browser reads the pages you see when signed in, and posts a Note, a like, or a save after you approve.",
      links: [],
    },
  },
  telegram: {
    profile: "telegram",
    signIn: "https://web.telegram.org/",
    read: { id: "telegram.dm.inbox.read@1", params: { unreadOnly: true, maxItems: 20 } },
    write: { id: "telegram.dm.send@1", params: { threadId: "777000001", text: "On my way." } },
    api: {
      heading: "Vapor Browser or the Telegram API?",
      text: "The Telegram Bot API acts as a bot, not as you. Acting as yourself takes an api_id from my.telegram.org and an MTProto client that holds your session. Vapor Browser uses Telegram Web in your own profile and asks you before it sends.",
      links: [["Telegram APIs", "https://core.telegram.org/api"]],
    },
    traces: "A send opens the chat, which marks its messages read. The thread read uses Quick Preview, so it marks nothing read. Loading Telegram Web can show you online for a moment.",
  },
  whatsapp: {
    profile: "whatsapp",
    signIn: "https://web.whatsapp.com/",
    read: { id: "whatsapp.dm.inbox.read@1", params: { unreadOnly: true, maxItems: 20 } },
    write: { id: "whatsapp.dm.send@1", params: { threadId: "Ada Lovelace", text: "Landed, heading home." } },
    api: {
      heading: "Vapor Browser or the WhatsApp Business Platform?",
      text: "The WhatsApp Business Platform sends from business numbers that you register with Meta. It offers no developer API for a personal number. Vapor Browser uses WhatsApp Web with your own number and asks you before it sends.",
      links: [["WhatsApp Cloud API", "https://developers.facebook.com/docs/whatsapp/cloud-api"]],
    },
    traces: "A send opens the chat, which marks its messages read. The thread read opens only chats with no unread messages.",
  },
  ahrefs: {
    profile: "ahrefs",
    signIn: "https://app.ahrefs.com/",
    read: { id: "ahrefs.keywords.overview@1", params: { keyword: "linkedin mcp", country: "us" } },
    api: {
      heading: "Vapor Browser or the Ahrefs MCP server?",
      text: "Ahrefs runs an official MCP server on paid plans from Lite. Its calls use the API units in your plan, which it shares with the Ahrefs API. Vapor Browser reads the reports your Ahrefs plan already shows in the web app you sign in to, so you need a plan that includes them. Direct mode has no Ahrefs writes.",
      links: [["Ahrefs MCP documentation", "https://docs.ahrefs.com/mcp/docs/introduction"]],
    },
  },
  gsc: {
    profile: "seo",
    signIn: "https://search.google.com/search-console",
    read: { id: "gsc.performance.queries@1", params: { site: "sc-domain:example.com", maxRows: 25 } },
    api: {
      heading: "Vapor Browser or the Search Console API?",
      text: "Google's Search Console API needs a Google Cloud project and an OAuth client, and Google publishes no MCP server for it. Vapor Browser reads the Performance report for the properties you can open when signed in. Direct mode has no Search Console writes.",
      links: [["Search Console API", "https://developers.google.com/webmaster-tools"]],
    },
  },
};

export interface BrowserSitePage extends BrowserSiteNavItem {
  readonly reads: readonly BrowserSiteAction[];
  readonly writes: readonly BrowserSiteAction[];
  readonly copy: SiteCopy;
}

export const BROWSER_SITE_PAGES: readonly BrowserSitePage[] = BROWSER_SITE_NAV.map((nav) => {
  const copy = COPY[nav.id];
  if (!copy) throw new Error(`Missing page copy for ${nav.id}`);
  const actions = BROWSER_SITE_ACTIONS.filter((action) => action.site === nav.id);
  for (const example of [copy.read, copy.write]) {
    if (example && !actions.some((action) => action.id === example.id)) {
      throw new Error(`${nav.id} example uses unknown action ${example.id}`);
    }
  }
  return {
    ...nav,
    copy,
    reads: actions.filter((action) => action.kind === "read"),
    writes: actions.filter((action) => action.kind === "write"),
  };
});

export function getBrowserSitePage(slug: string): BrowserSitePage | undefined {
  return BROWSER_SITE_PAGES.find((page) => page.slug === slug);
}

const SITES_LIST = (exclude: string) =>
  BROWSER_SITE_PAGES.filter((page) => page.slug !== exclude).map((page) => `[${page.name}](/browser/${page.slug})`).join(", ");

function paramList(action: BrowserSiteAction): string {
  if (!action.params.length) return "None";
  return action.params.map((param) => "`" + param.name + "`" + (param.required ? " (required)" : "")).join(", ");
}

// A list keeps long action ids whole on a phone, where a table column would break them.
function actionList(actions: readonly BrowserSiteAction[]): string[] {
  const sentence = (text: string) => (/[.!?]$/.test(text) ? text : text + ".");
  return actions.map((action) => `- \`${action.id}\`: ${sentence(action.summary)} Parameters: ${paramList(action)}.`);
}

function command(verb: "run" | "prepare", example: { id: string; params: Record<string, unknown> }, profile: string): string {
  return `vapor-browser op ${verb} ${example.id} --profile ${profile} --params '${JSON.stringify(example.params)}'`;
}

export interface BrowserSiteQuestion {
  readonly question: string;
  readonly answer: string;
}

// claim[browser.site-pages]
export function browserSiteQuestions(page: BrowserSitePage): BrowserSiteQuestion[] {
  const { name, writes } = page;
  return [
    {
      question: `Do I need an API key or developer app for ${name}?`,
      answer: `No. Each site action runs in the Vapor Browser profile you signed in to, with that profile's cookies. It needs no API key, OAuth app, or third-party server.`,
    },
    writes.length
      ? {
        question: `Will my agent post or send on ${name} without asking?`,
        answer: `A write takes two steps. op prepare returns a plan that names the signed-in user, the target, and the text. By default, op confirm shows that plan in the Browser window and writes only after you approve. If you approve in chat instead, your agent confirms with --no-prompt, so that path relies on your agent asking you first.`,
      }
      : {
        question: `Can my agent change anything on ${name}?`,
        answer: `Not through Direct mode, which has only ${name} reads. Your agent can click and type on ${name} pages, the way it works on any site.`,
      },
    {
      question: `What if I'm signed out of ${name}?`,
      answer: `A read that reaches a sign-in page returns needs_sign_in. Your agent hands you the tab with vapor-browser login, you sign in yourself in the Browser window, and the agent continues.`,
    },
    {
      question: "Which computers does it run on?",
      answer: "Vapor Browser runs on Apple silicon Macs with macOS 14 or later. An agent on Linux or a cloud machine can reach it over a private network such as Tailscale.",
    },
  ];
}

// claim[browser.site-pages]
export function renderBrowserSiteMarkdown(page: BrowserSitePage, origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const { name, copy, reads, writes, id } = page;
  const source = BROWSER_SITE_ACTIONS_SOURCE;
  const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  const plural = (n: number, word: string) => `${WORDS[n] ?? n} ${word}${n === 1 ? "" : "s"}`;
  const counts = writes.length
    ? `${plural(reads.length, "read")} and ${plural(writes.length, "write")}`
    : plural(reads.length, "read");
  const lines: string[] = [
    `# ${page.title}`,
    "",
    `> ${page.description}`,
    "",
    `- Canonical URL: ${base}${page.path}`,
    `- Markdown URL: ${base}${page.mdPath}`,
    `- Actions from: Vapor Browser ${source.version} ([${source.commit.slice(0, 7)}](${source.repository}/blob/${source.commit}/docs/site-actions.md))`,
    "",
    "---",
    "",
    `[Vapor Browser](/browser) is a separate browser for coding agents on your Mac. It works on any site: your agent reads the page, then clicks and types the way you would. ${name} also has Direct mode, with ${counts} built in as site actions.`,
    "",
    writes.length
      ? `A read returns ${name} data as JSON in one step. A write waits until you approve the exact change. Your agent runs reads and prepares writes from the command line or over MCP, in Claude Code, Codex, Cursor, or any other MCP client. Confirming a write uses the command line.`
      : `A read returns ${name} data as JSON in one step, and none of them post, like, follow, or send. Your agent uses them from the command line or over MCP, in Claude Code, Codex, Cursor, or any other MCP client.`,
    "",
    `## What your agent can read on ${name}`,
    "",
    ...actionList(reads),
    "",
  ];
  if (writes.length) {
    lines.push(
      `## What your agent can change on ${name}`,
      "",
      "A write takes two steps. `op prepare` checks the signed-in user and the target and returns a plan. `op confirm` shows that plan in the Browser window. After you approve, Browser checks again, writes once, and reads the result back as `applied`, `absent`, or `unknown`. It never retries a write on its own.",
      "",
      ...actionList(writes),
      "",
    );
  }
  lines.push(
    "## Set it up",
    "",
    "1. Install Vapor Browser on an Apple silicon Mac with macOS 14 or later. The installer adds a skill for the coding agents it finds, which tells them how to find and run site actions.",
    "",
    "   ```bash",
    "   curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-browser/main/scripts/install.sh | sh",
    "   ```",
    "",
    `2. Sign in to ${name} yourself in a named profile. The Browser window opens for you, and you type the password there.`,
    "",
    "   ```bash",
    `   vapor-browser login ${copy.profile} ${copy.signIn}`,
    "   ```",
    "",
    "3. To use MCP instead of the command line, print the setup for your client and follow it. The tools are `browser_op_list`, `browser_op_run`, and `browser_op_prepare`. Writes finish with `vapor-browser op confirm <planId>` on the command line.",
    "",
    "   ```bash",
    "   vapor-browser mcp-config --agent claude",
    "   ```",
    "",
    `   Replace \`claude\` with \`codex\`, \`antigravity\`, \`cursor\`, \`opencode\`, \`windsurf\`, \`zed\`, or \`goose\`.`,
    "",
    `4. List the ${name} actions and try a read.`,
    "",
    "   ```bash",
    `   vapor-browser op list --domain ${id}`,
    `   ${command("run", copy.read, copy.profile)}`,
    "   ```",
    "",
  );
  if (copy.write) {
    lines.push(
      `To make a change, prepare a plan, then confirm it. The values below are placeholders.`,
      "",
      "```bash",
      command("prepare", copy.write, copy.profile),
      "vapor-browser op confirm <planId>",
      "```",
      "",
    );
  }
  lines.push(
    "### Ask your agent",
    "",
    "```text",
    `Install Vapor Browser from https://github.com/vaportown/vapor-browser. Then open a sign-in window for ${name} in a profile named ${copy.profile} and wait for me to sign in. List the ${name} site actions with vapor-browser op list --domain ${id}, and show me what each one does before you run anything that writes.`,
    "```",
    "",
    `## ${copy.api.heading}`,
    "",
    copy.api.text,
    "",
  );
  if (copy.api.links.length) {
    lines.push(copy.api.links.map(([label, href]) => `[${label}](${href})`).join(" · "), "");
  }
  lines.push(
    `## What ${name} sees`,
    "",
    `Site actions use ${name}'s own pages, so ${name} sees the same activity as you browsing.${copy.traces ? " " + copy.traces : ""} Browser runs one action at a time per site and profile, waits at least two seconds between actions, and backs off after errors or a rate limit. ${name}'s terms of service apply to automated use of your sign-in.`,
    "",
    "## Questions",
    "",
  );
  for (const { question, answer } of browserSiteQuestions(page)) {
    lines.push(`### ${question}`, "", answer, "", );
  }
  lines.push(
    "## Other sites with Direct mode",
    "",
    `${SITES_LIST(page.slug)}. On any other site, your agent works through the page. Read the [Direct mode guide](/docs/vapor-browser#direct-mode) or the full [site action catalog](${source.repository}/blob/main/docs/site-actions.md).`,
    "",
    BROWSER_SITES_TRADEMARKS,
    "",
  );
  return lines.join("\n");
}
