// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface BlogNavItem {
  readonly readingMinutes: number;
  readonly indexable: boolean;
  readonly category: string;
  readonly dek: string;
  readonly slug: string;
  readonly publishedAt: string;
  readonly title: string;
  /** Listed first on /blog regardless of date. */
  readonly pinned?: boolean;
}

export const SUBSCRIPTION_YIELDS_ARTICLE: BlogNavItem = {
  slug: "subscription-yield-measured-locally",
  title: "Measuring Claude Code, Codex, and Antigravity usage limits",
  dek: "How much API-priced work each of our Claude Code, Codex, and Antigravity harnesses did before its usage meter reset, refreshed with each buildlog run.",
  category: "Token economics",
  publishedAt: "2026-12-13",
  readingMinutes: 13,
  indexable: true,
  pinned: true,
};

export const ABOVE_ARTICLE: BlogNavItem = {
  slug: "above-the-harness",
  title: "Above the harness",
  dek: "A checkout bug needs two reviewers. See which tools keep the files, conversation, and test results when one reviewer hits a usage limit.",
  category: "Agent architecture",
  publishedAt: "2026-12-12",
  readingMinutes: 10,
  indexable: true,
};

export const PLATFORMS_ARTICLE: BlogNavItem = {
  slug: "cross-platform-rust",
  title: "How Vapor shares Rust code across platforms",
  dek: "A Mac and a Linux host can choose a subscription the same way. Following one session shows what belongs in Rust, in the operating system, and in each client.",
  category: "Systems",
  publishedAt: "2026-12-12",
  readingMinutes: 6,
  indexable: true,
};

export const SPECS_ARTICLE: BlogNavItem = {
  slug: "spec-driven-development-tools",
  title: "Spec-driven development tools and the tests behind a requirement",
  dek: "Compare Spec Kit, OpenSpec, Kiro, Tracey, and vapor-spec. Run a short SQLite example to see how a passing test can miss half a requirement.",
  category: "Developer tools",
  publishedAt: "2026-12-12",
  readingMinutes: 7,
  indexable: true,
};

export const TRACES_ARTICLE: BlogNavItem = {
  slug: "agent-tracing-tools",
  title: "Agent tracing tools for coding sessions and AI applications",
  dek: "Measure the cost of a retry in a sample coding session, then use a request ID to find the operations behind an eight-second delay.",
  category: "Developer tools",
  publishedAt: "2026-12-12",
  readingMinutes: 7,
  indexable: true,
};

export const SCORE_ARTICLE: BlogNavItem = {
  slug: "music-sequencer-in-a-url",
  title: "How Vapor Music fits a sequencer score in a URL",
  dek: "Play four bars in a browser, change the tempo in the link, and hear the difference. Vapor Music turns chord symbols and rhythm patterns into notes.",
  category: "Music",
  publishedAt: "2026-12-12",
  readingMinutes: 4,
  indexable: true,
};

export const AUDIO_ARTICLE: BlogNavItem = {
  slug: "web-audio-sequencer",
  title: "How a Web Audio sequencer keeps time",
  dek: "A browser can miss a frame while the music keeps playing. Follow a four-bar score through a worker, stereo buffers, and the Web Audio clock.",
  category: "Music",
  publishedAt: "2026-12-12",
  readingMinutes: 4,
  indexable: true,
};

export const CUMULUS_ARTICLE: BlogNavItem = {
  slug: "documentation-drift",
  title: "How to catch documentation drift during code review",
  dek: "Remove Linux from a sample build and find two guides that need review. Then write a test that fails when one of those guides drops out of the check.",
  category: "Documentation",
  publishedAt: "2026-12-12",
  readingMinutes: 8,
  indexable: true,
};

export const MULTI_FORGE_PR_SHEPHERD_ARTICLE: BlogNavItem = {
  slug: "multi-forge-pr-shepherd-and-btw-messaging",
  title: "How Vapor watches code reviews across 10 Git forges",
  dek: "Which commit passed? Who authorized a merge? Follow Vapor’s adapters from a GitHub merge queue to a Gerrit revision and an emailed patch.",
  category: "Systems",
  publishedAt: "2026-12-11",
  readingMinutes: 10,
  indexable: true,
};

export const REX_ARTICLE: BlogNavItem = {
  slug: "rex-and-the-layer-above-the-harness",
  title: "How Vapor changes subscriptions in one terminal pane",
  dek: "Follow a Claude Code or Codex handoff from the first quota message to a fresh session. See what happens to the terminal and the transcript.",
  category: "Systems",
  publishedAt: "2026-12-06",
  readingMinutes: 8,
  indexable: true,
};

export const PRICING_ARTICLE: BlogNavItem = {
  slug: "claude-code-pricing-and-real-session-costs",
  title: "Claude Code pricing and session costs measured locally",
  dek: "Claude Code subscriptions and API billing count usage differently. Price a sample session with fresh input, cache reads, and output.",
  category: "Token economics",
  publishedAt: "2026-12-11",
  readingMinutes: 6,
  indexable: true,
};

export const BROWSER_ARTICLE: BlogNavItem = {
  slug: "agent-browsers-and-vapor-browser",
  title: "How three coding agents can share a browser sign-in",
  dek: "Two agents need a staging sign-in. A third needs to test a public link. See when to share a WebKit profile and when to start fresh.",
  category: "Browser internals",
  publishedAt: "2026-12-06",
  readingMinutes: 7,
  indexable: true,
};

export const ALWAYS_ARTICLE: BlogNavItem = {
  slug: "always-on-agent-harnesses-market-map",
  title: "Always-on agent harnesses, from OpenClaw and Hermes to Vapor",
  dek: "A remote agent can keep running after you disconnect. Compare how OpenClaw, Hermes Agent, Claude Code Channels, and Vapor Missions get your reply.",
  category: "Agent architecture",
  publishedAt: "2026-12-07",
  readingMinutes: 8,
  indexable: true,
};

export const CLAUDE_CODE_SKILLS_ARTICLE: BlogNavItem = {
  slug: "claude-code-skills-and-skill-md",
  title: "How to write and test a Claude Code skill with SKILL.md",
  dek: "Keep shared project instructions short. Move a release procedure into SKILL.md and check when Claude Code, Codex, and Antigravity load it.",
  category: "Agent architecture",
  publishedAt: "2026-12-11",
  readingMinutes: 7,
  indexable: true,
};

export const DARK_MODE_CONTRAST_ARTICLE: BlogNavItem = {
  slug: "dark-mode-contrast-linting",
  title: "Why dark mode contrast checkers miss black-on-black SVG text",
  dek: "An SVG can keep its dark lettering when the page changes color. Measure the label against the background the browser paints.",
  category: "Visual linting",
  publishedAt: "2026-12-11",
  readingMinutes: 5,
  indexable: true,
};

export const WORKTREE_RUST_DISK_SPACE_ARTICLE: BlogNavItem = {
  slug: "claude-code-worktree-rust-disk-space",
  title: "Why Rust builds fill the disk in Claude Code worktrees",
  dek: "Separate Git checkouts can each build the same Rust dependencies. Measure where the space goes before choosing what to share or remove.",
  category: "Systems",
  publishedAt: "2026-12-11",
  readingMinutes: 7,
  indexable: true,
};

export const POST_QUANTUM_READINESS_ARTICLE: BlogNavItem = {
  slug: "post-quantum-readiness",
  title: "Post-quantum readiness across a Rust, Swift, and Cloudflare stack",
  dek: "Measure the cost of a hybrid TLS handshake, a device key exchange, and two update signatures. Follow the bytes through each message.",
  category: "Security engineering",
  publishedAt: "2026-12-09",
  readingMinutes: 6,
  indexable: true,
};

export const VAPOR_TRAIL_ARTICLE: BlogNavItem = {
  slug: "measuring-ai-subscription-subsidies",
  title: "What coding agent transcripts hide about token costs and quotas",
  dek: "A token count can include cached input. Follow one exchange through Vapor Trail to estimate its API cost and compare it with remaining quota.",
  category: "Token economics",
  publishedAt: "2026-12-06",
  readingMinutes: 8,
  indexable: true,
};

export const VERIFICATION_ARTICLE: BlogNavItem = {
  slug: "formal-verification-and-testing",
  title: "How we verify agent-written code across five layers",
  dek: "Split a terminal character across two reads, replay a failed handoff, and see which kinds of testing catch each failure.",
  category: "Verification",
  publishedAt: "2026-12-06",
  readingMinutes: 10,
  indexable: true,
};

export const VISUAL_LINTING_ARTICLE: BlogNavItem = {
  slug: "visual-linting-without-screenshots",
  title: "Visual linting without screenshot baselines in Chromium",
  dek: "Find a gap below a footer on the first build. See how vlint measures the rendered page and where screenshot comparisons help.",
  category: "Visual linting",
  publishedAt: "2026-12-08",
  readingMinutes: 6,
  indexable: true,
};

export const REALTIME_OCEAN_SIMULATION_ARTICLE: BlogNavItem = {
  slug: "realtime-ocean-simulation",
  title: "How to render sunlight on ocean waves in WebGL 2 and WebGPU",
  dek: "Change the wind and watch sunlight scatter across a simulated ocean. Follow the calculation from wave height to the color of one pixel.",
  category: "Graphics",
  publishedAt: "2026-12-09",
  readingMinutes: 7,
  indexable: true,
};

export const ELECTRONIC_MUSIC_SYNTHESIS_ARTICLE: BlogNavItem = {
  slug: "electronic-music-synthesis",
  title: "How a synthesizer changes the sound of one note",
  dek: "Play the same A at 220 Hz and hear how a sawtooth wave, a filter, and a second oscillator change its tone in four browser experiments.",
  category: "Interactive tutorial",
  publishedAt: "2026-12-09",
  readingMinutes: 5,
  indexable: true,
};

export const BLOG_NAV_ITEMS: readonly BlogNavItem[] = [
  SUBSCRIPTION_YIELDS_ARTICLE,
  ABOVE_ARTICLE,
  PLATFORMS_ARTICLE,
  SPECS_ARTICLE,
  TRACES_ARTICLE,
  SCORE_ARTICLE,
  AUDIO_ARTICLE,
  CUMULUS_ARTICLE,
  PRICING_ARTICLE,
  CLAUDE_CODE_SKILLS_ARTICLE,
  MULTI_FORGE_PR_SHEPHERD_ARTICLE,
  DARK_MODE_CONTRAST_ARTICLE,
  WORKTREE_RUST_DISK_SPACE_ARTICLE,
  POST_QUANTUM_READINESS_ARTICLE,
  VAPOR_TRAIL_ARTICLE,
  VERIFICATION_ARTICLE,
  REX_ARTICLE,
  BROWSER_ARTICLE,
  ALWAYS_ARTICLE,
  VISUAL_LINTING_ARTICLE,
  REALTIME_OCEAN_SIMULATION_ARTICLE,
  ELECTRONIC_MUSIC_SYNTHESIS_ARTICLE,
];

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return end === value.length ? value : value.slice(0, end);
}

export function suiteLlmsSection(origin: string): string {
  const base = trimTrailingSlashes(origin);
  return [
    "## Products and comparisons",
    "",
    `- [Vapor Suite Overview](${base}/index.md): Choose a subscription for each session and hand off Claude Code or Codex work when a limit interrupts it.`,
    `- [Vapor CLI](${base}/harness.md): Run coding agents in your terminal. Track reviews across 10 forge families and check which ones support automatic merging.`,
    `- [Vapor for Mac and iOS](${base}/app.md): Dispatch work to Rex from the Mac menu bar. Answer Forum questions on iPhone with Vapor Pro and access to the iOS test build.`,
    `- [Vapor Forum](${base}/forum.md): Read project threads in your Field, answer a question on Mac, and keep a decision for the next session.`,
    `- [Vapor Browser](${base}/browser.md): Use a named WebKit profile on macOS. Take over the tab to sign in and return it to your agent.`,
    `- [Developer tools](${base}/developers.md): Check documentation, requirements, and web UI changes.`,
    `- [Cumulus](${base}/cumulus.md): Trace source changes to passages in your documentation.`,
    `- [vapor-spec](${base}/vapor-spec.md): Trace a requirement to its test and fix a stale citation in one checkout.`,
    `- [vlint Visual Linter](${base}/vlint.md): Open-source Chromium visual linter (MIT) checking rendered CSS layout, uneven-gutter, edge-sliver, hit-test, and painted WCAG contrast rules without baseline screenshots.`,
    `- [Vapor Trail](https://github.com/vaportown/vapor-trail): Self-contained \`trail\` binary and SQLite ledger (MIT) pricing local Claude Code, Codex, and Antigravity logs in cents with prompt text excluded from the index by default.`,
    `- [Compare Vapor](${base}/compare.md): Choose a tool for handling limits, routing API calls, managing worktrees, working remotely, or reviewing a session.`,
    `- [Building Vapor (Buildlog)](${base}/buildlog.md): Find the commits, pull requests, prompts, and token counts behind a day’s work.`,
    `- [The prompts that built Vapor](${base}/prompts.md): Read excerpts from the first ten days of prompts and follow the links to related commits.`,
    `- [Plans and Pricing](${base}/pricing.md): Free local Missions and subscription switching on macOS and Linux. Vapor Pro ($10/mo) connects hosts and paired devices over Cloud Relay.`,
    `- [Download and Install](${base}/download.md): Installers for Apple silicon macOS 14+, Linux x86_64 and ARM64, Vapor Browser, and Vapor Trail.`,
    `- [Full LLM Reference](${base}/llms-full.txt): Single-file Markdown bundle of all Vapor product specs, documentation guides, and engineering essays.`,
    "",
  ].join("\n");
}

export function blogLlmsSection(origin: string): string {
  const base = trimTrailingSlashes(origin);
  const lines = ["## Engineering blog", ""];
  for (const post of BLOG_NAV_ITEMS) {
    if (!post.indexable) continue;
    lines.push(`- [${post.title}](${base}/blog/${post.slug}.md): ${post.dek}`);
  }
  lines.push(`- [Atom feed](${base}/blog/atom.xml): Full-text RFC 4287 Atom 1.0 feed of published Vapor engineering essays.`);
  lines.push(`- [RSS feed](${base}/blog/rss.xml): Full-text RSS 2.0 feed of published Vapor engineering essays (also at ${base}/blog/feed.xml).`);
  return lines.join("\n") + "\n";
}

/**
 * The sitemap date for an article and its Markdown edition: the last data or
 * source check when the article has one, otherwise the publication date.
 */
export function blogLastModified(
  posts: readonly { readonly slug: string; readonly publishedAt: string; readonly updatedAt?: string }[],
): (path: string) => string | undefined {
  const dates = new Map<string, string>();
  for (const post of posts) {
    const date = post.updatedAt ?? post.publishedAt;
    dates.set(`/blog/${post.slug}`, date);
    dates.set(`/blog/${post.slug}.md`, date);
  }
  return path => dates.get(path);
}

export function blogSitemapPaths(): readonly string[] {
  const paths: string[] = ["/blog", "/blog/rss.xml", "/blog/feed.xml", "/blog/atom.xml"];
  for (const post of BLOG_NAV_ITEMS) {
    if (!post.indexable) continue;
    paths.push(`/blog/${post.slug}`, `/blog/${post.slug}.md`);
  }
  return paths;
}
