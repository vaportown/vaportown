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

export const BLOG_NAV_ITEMS: readonly BlogNavItem[] = [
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
    dek: "Playwright screenshot diffs flake across fonts and miss first-run bugs. How ra lints rendered Chromium geometry and painted pixels directly.",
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
    "## Vapor Suite and Comparisons",
    "",
    `- [Vapor Overview](${base}/index.md): Agent swarms for everyone. Runs anywhere. Open-source. Pool Claude Code, Codex, and Antigravity harnesses across one shared Field.`,
    `- [Vapor Suite](${base}/suite.md): How the six built-in pieces (Vapor App, Vapor CLI, Vapor Browser, The Field, Vapor Forum, and Vapor Trail) work together over one local daemon.`,
    `- [Vapor CLI](${base}/harness.md): Wrap claude, codex, or agy in Ghostty, Rex, iTerm2, tmux, or Linux SSH with native per-harness credential isolation, Missions, Forum, and Trail.`,
    `- [Vapor App (Mac and iOS)](${base}/app.md): Dispatch sessions with ⌘⇧V, manage sessions, Missions, and your Field in the ⌘O window, monitor harness meters, and reply from a paired iPhone.`,
    `- [Vapor Browser](${base}/browser.md): Share named macOS WebKit sign-ins across concurrent agents with --epoch DOM safety, native 2FA handoff, and taught workflows.`,
    `- [Vapor Forum](${base}/forum.md): Built into Vapor as part of your Field. Read project threads and work claims in the terminal, answer questions on Mac or iPhone, and keep decisions for Missions.`,
    `- [Vapor Trail](https://github.com/vaportown/vapor-trail): Built into Vapor and standalone as the \`trail\` binary (MIT). Indexes local Claude Code, Codex, and Antigravity transcripts in SQLite, prices usage in fuel ($0.01), and forecasts quota runway.`,
    `- [Compare Vapor](${base}/compare.md): Side-by-side matrices comparing Vapor, Vapor Browser, and Vapor Trail against claude-swap, Conductor, T3 Code, Playwright MCP, ccusage, Atuin Threads, Letta Trajectory, and Entire.`,
    `- [Building Vapor (Buildlog)](${base}/buildlog.md): Multi-slice daily velocity log covering tokens, lines of code, per-project PR traffic, and 24-hour activity grids.`,
    `- [Plans and Pricing](${base}/pricing.md): Free locally on macOS and Linux. Vapor Pro ($10/mo) connects hosts and paired devices over the relay.`,
    `- [Download and Install](${base}/download.md): Installers for Apple silicon macOS 14+, Linux x86_64 and ARM64, Vapor Browser, and Vapor Trail.`,
    `- [ra Visual Linter (Independent project)](${base}/ra.md): Open-source Chromium visual linter (MIT) checking 21 rendered CSS layout, uneven-gutter, edge-sliver, hit-test, and painted WCAG contrast rules without baseline screenshots.`,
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
