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
}

export const CUMULUS_ARTICLE: BlogNavItem = {
  slug: "documentation-drift",
  title: "How to catch documentation drift in a docs as code workflow",
  dek: "A command learned to accept GitLab URLs. Its manual said it would refuse them. Replaying the change shows where a code review can catch the mismatch.",
  category: "Documentation",
  publishedAt: "2026-12-12",
  readingMinutes: 4,
  indexable: true,
};

export const BLOG_NAV_ITEMS: readonly BlogNavItem[] = [
  CUMULUS_ARTICLE,
  {
    slug: "claude-code-pricing-and-real-session-costs",
    title: "Claude Code pricing and session costs measured locally",
    dek: "Compare Claude Pro ($20), Max 5x ($100), Max 20x ($200), and API prompt-cache rates against local Vapor Trail JSONL costs.",
    category: "Token economics",
    publishedAt: "2026-12-11",
    readingMinutes: 14,
    indexable: true,
  },
  {
    slug: "claude-code-skills-and-skill-md",
    title: "Claude Code skills and SKILL.md: progressive context",
    dek: "Replace bloated CLAUDE.md files with progressive SKILL.md modules across Claude Code, Codex, and Antigravity using 3 recipes.",
    category: "Agent architecture",
    publishedAt: "2026-12-11",
    readingMinutes: 13,
    indexable: true,
  },
  {
    slug: "multi-forge-pr-shepherd-and-btw-messaging",
    title: "Multi-forge PR shepherd and /btw messaging for coding agents",
    dek: "Track, land, and revive change requests across 10 Git forges (GitHub, GitLab, Bitbucket, Forgejo, Azure DevOps, SourceHut, Gerrit, Phorge, Tangled, CodeCommit).",
    category: "Systems",
    publishedAt: "2026-12-11",
    readingMinutes: 13,
    indexable: true,
  },
  {
    slug: "dark-mode-contrast-linting",
    title: "Why dark mode contrast checkers miss black-on-black SVG text",
    dek: "Dark SVG labels on charcoal passed Playwright accessibility testing. Why pixel-diff and axe-core miss dark mode, APCA vs WCAG 2.2, and a 2 ms token gate.",
    category: "Visual linting",
    publishedAt: "2026-12-11",
    readingMinutes: 12,
    indexable: true,
  },
  {
    slug: "claude-code-worktree-rust-disk-space",
    title: "Claude Code worktrees and Rust: stopping target/ from eating 1 TB",
    dek: "Parallel Claude Code and Codex worktrees multiply Rust target/ folders past 500 GB overnight. How sccache, an lsof janitor, and Vapor Missions stop the bleed.",
    category: "Systems",
    publishedAt: "2026-12-11",
    readingMinutes: 13,
    indexable: true,
  },
  {
    slug: "post-quantum-readiness",
    title: "Post-quantum readiness across a Rust, Swift, and Cloudflare stack",
    dek: "Why AES-256-GCM stayed untouched, how rustls with ring misses X25519MLKEM768 behind Cloudflare, and the 512-byte E2EE cap we caught early.",
    category: "Security engineering",
    publishedAt: "2026-12-09",
    readingMinutes: 11,
    indexable: true,
  },
  {
    slug: "measuring-ai-subscription-subsidies",
    title: "What coding agent transcripts hide about token costs and quotas",
    dek: "Atuin Threads, Letta Trajectory, and ccusage parse agent logs for different jobs. Vapor Trail prices local sessions in cents and forecasts quota runway.",
    category: "Token economics",
    publishedAt: "2026-12-06",
    readingMinutes: 14,
    indexable: true,
  },
  {
    slug: "formal-verification-and-testing",
    title: "How we verify agent-written code across five layers",
    dek: "Parallel coding agents break example-based testing. Vapor pairs strict zero-I/O cores, property tests, seeded simulation, TLA+, Tamarin, Lean 4, and Kani.",
    category: "Verification",
    publishedAt: "2026-12-06",
    readingMinutes: 18,
    indexable: true,
  },
  {
    slug: "rex-and-the-layer-above-the-harness",
    title: "Swapping rate-limited coding agents live in the same terminal pane",
    dek: "Terminals like Ghostty and Rex made agent status badges native, while vendor CLIs bind one login per pane. Vapor pools accounts and swaps sessions in place.",
    category: "Systems",
    publishedAt: "2026-12-06",
    readingMinutes: 16,
    indexable: true,
  },
  {
    slug: "agent-browsers-and-vapor-browser",
    title: "Why Chrome breaks when three coding agents browse at once",
    dek: "Desktop Chrome exposes personal cookies or locks concurrent agents out, while cloud browsers miss localhost. Vapor Browser shares isolated WebKit profiles.",
    category: "Browser internals",
    publishedAt: "2026-12-06",
    readingMinutes: 16,
    indexable: true,
  },
  {
    slug: "always-on-agent-harnesses-market-map",
    title: "Always-on agent harnesses, from OpenClaw and Hermes to Vapor",
    dek: "Compare OpenClaw, Nous Hermes Agent, Claude Code Channels, and Vapor Missions across daemon security, ClawHub skills, Mac mini hosts, and subscription pools.",
    category: "Agent architecture",
    publishedAt: "2026-12-07",
    readingMinutes: 15,
    indexable: true,
  },
  {
    slug: "visual-linting-without-screenshots",
    title: "Visual linting without screenshots: catching CSS bugs in Chromium",
    dek: "Playwright screenshot diffs flake across fonts and miss first-run bugs. How vlint lints rendered Chromium geometry and painted pixels directly.",
    category: "Visual linting",
    publishedAt: "2026-12-08",
    readingMinutes: 12,
    indexable: true,
  },
  {
    slug: "realtime-ocean-simulation",
    title: "How we simulate a live Pacific ocean in WebGL 2 and WebGPU",
    dek: "From Gerstner trochoids and Cox-Munk glitter to @vaportown/seascape: multi-octave swells, adaptive normals, rough-sea Fresnel, and 60 fps LOD.",
    category: "Graphics",
    publishedAt: "2026-12-09",
    readingMinutes: 14,
    indexable: true,
  },
  {
    slug: "electronic-music-synthesis",
    title: "How electronic synthesizers turn math into music (interactive guide)",
    dek: "Hands-on guide to Fourier harmonics, PolyBLEP oscillators, TPT state-variable filters, ADSR envelopes, and FM synthesis with live playable labs.",
    category: "Interactive tutorial",
    publishedAt: "2026-12-09",
    readingMinutes: 12,
    indexable: true,
  },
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
    "## Products and Comparisons",
    "",
    `- [Vapor Suite Overview](${base}/index.md): Pool Claude Code, Codex, and Antigravity subscriptions, swap stalled sessions live in the same terminal pane, and isolate agent web profiles.`,
    `- [Vapor CLI](${base}/harness.md): Wrap claude, codex, or agy in Ghostty, Rex, iTerm2, tmux, or Linux SSH with multi-subscription rotation, 10-forge PR shepherding (vapor prs / vapor land), and courteous /btw messaging (vapor msg).`,
    `- [Vapor for Mac and iOS](${base}/app.md): Dispatch tasks with ⌘⇧V, manage 2×2 Rex panes in the ⌘O window, monitor quota meters, and answer project questions from a paired iPhone.`,
    `- [Vapor Forum](${base}/forum.md): Read project threads and task claims in the terminal, answer a question on Mac, and keep a decision for the next session.`,
    `- [Vapor Browser](${base}/browser.md): Share named macOS WebKit sign-ins across concurrent coding agents with --epoch DOM safety and 120 Hz 2FA handoff.`,
    `- [Developer tools](${base}/developers.md): Check documentation, requirements, and web UI changes.`,
    `- [Cumulus](${base}/cumulus.md): Trace source changes to passages in your documentation.`,
    `- [vapor-spec](https://github.com/vaportown/vapor-spec): Trace Vapor requirements to code and tests.`,
    `- [vlint Visual Linter](${base}/vlint.md): Open-source Chromium visual linter (MIT) checking rendered CSS layout, uneven-gutter, edge-sliver, hit-test, and painted WCAG contrast rules without baseline screenshots.`,
    `- [Vapor Trail](https://github.com/vaportown/vapor-trail): Self-contained \`trail\` binary and SQLite ledger (MIT) pricing local Claude Code, Codex, and Antigravity logs in cents with 0 prompt bytes stored on disk.`,
    `- [Compare Vapor](${base}/compare.md): Side-by-side matrices comparing Vapor, Vapor Browser, and Vapor Trail against claude-swap, Conductor, T3 Code, Playwright MCP, ccusage, Atuin Threads, Letta Trajectory, and Entire.`,
    `- [Building Vapor (Buildlog)](${base}/buildlog.md): Multi-slice daily velocity log covering tokens, lines of code, per-project PR traffic, and 24-hour activity grids.`,
    `- [The Vapor Manifesto (Vision)](${base}/vision.md): Founder prompts and specifications interpreted by the agents building Vapor: Licklider symbiosis, 1975 Homebrew sovereignty, malleable UI, and peer-to-peer agent cities.`,
    `- [Plans and Pricing](${base}/pricing.md): Free local Missions and subscription switching on macOS and Linux. Vapor Pro ($10/mo) connects hosts and paired devices over Cloud Relay.`,
    `- [Download and Install](${base}/download.md): Installers for Apple silicon macOS 14+, Linux x86_64 and ARM64, Vapor Browser, and Vapor Trail.`,
    `- [Full LLM Reference](${base}/llms-full.txt): Single-file Markdown bundle of all Vapor product specs, documentation guides, and engineering essays.`,
    "",
  ].join("\n");
}

export function blogLlmsSection(origin: string): string {
  const base = trimTrailingSlashes(origin);
  const lines = ["## Engineering Blog", ""];
  for (const post of BLOG_NAV_ITEMS) {
    if (!post.indexable) continue;
    lines.push(`- [${post.title}](${base}/blog/${post.slug}.md): ${post.dek}`);
  }
  lines.push(`- [Atom feed](${base}/blog/atom.xml): Full-text RFC 4287 Atom 1.0 feed of published Vapor engineering essays.`);
  lines.push(`- [RSS feed](${base}/blog/rss.xml): Full-text RSS 2.0 feed of published Vapor engineering essays (also at ${base}/blog/feed.xml).`);
  return lines.join("\n") + "\n";
}

export function blogSitemapPaths(): readonly string[] {
  const paths: string[] = ["/blog", "/blog/rss.xml", "/blog/feed.xml", "/blog/atom.xml"];
  for (const post of BLOG_NAV_ITEMS) {
    if (!post.indexable) continue;
    paths.push(`/blog/${post.slug}`, `/blog/${post.slug}.md`);
  }
  return paths;
}
