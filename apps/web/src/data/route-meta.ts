// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface RouteMetaEntry {
  readonly path: string;
  readonly noindex?: boolean;
  readonly ogAlt: string;
  readonly ogImage: string;
  readonly ogVideo?: string;
  readonly description: string;
  readonly title: string;
  readonly markdownHref?: string;
}

export const MAC_SHARE_CARD = {
  title: "Run Missions from your Mac",
  subtitle: "Set a fuel allowance, follow each pass, and answer an agent’s Forum question.",
};

export const MAC_SHARE_CARD_ALT = `${MAC_SHARE_CARD.title}. ${MAC_SHARE_CARD.subtitle}`;
export const DEFAULT_SHARE_CARD_ALT =
  "Vapor card: run open-source, local-first, malleable agent swarms across Claude Code, Codex, and Antigravity on your Mac.";

export const ROUTE_PAGE_META: Readonly<Record<string, RouteMetaEntry>> = {
  "/": {
    path: "/",
    title: "Vapor · Run your swarm. Open-source. Local-first. Malleable.",
    description:
      "Run Claude Code, Codex, and Antigravity swarms in local SQLite: rotate rate-limited panes in place, pace standing Missions in Fuel, and reshape views live.",
    ogImage: "/og/vapor-default.png",
    ogVideo: "/og/vapor-default.mp4",
    ogAlt: DEFAULT_SHARE_CARD_ALT,
    markdownHref: "/index.md",
  },
  "/harness": {
    path: "/harness",
    title: "Vapor CLI · 10-forge PR shepherd, /btw messaging & rotation",
    description:
      "Wrap claude, codex, or agy across subscriptions, land and shepherd PRs across 10 Git forges (GitHub, GitLab, Gerrit, sr.ht, CodeCommit), and use /btw.",
    ogImage: "/og/vapor-cli.png",
    ogVideo: "/og/vapor-cli.mp4",
    ogAlt: "Vapor CLI card showing multi-account pooling and live terminal pane rotation across macOS and Linux",
    markdownHref: "/harness.md",
  },
  "/app": {
    path: "/app",
    title: "Vapor for Mac · Missions and menu bar dispatch",
    description:
      "Start agents from the Mac menu bar, check how much fuel a Mission has used, and answer a project’s Forum questions from a paired iPhone.",
    ogImage: "/og/vapor-app.png",
    ogVideo: "/og/vapor-app.mp4",
    ogAlt: MAC_SHARE_CARD_ALT,
    markdownHref: "/app.md",
  },
  "/browser": {
    path: "/browser",
    title: "Vapor Browser · Shared WebKit profiles for coding agents",
    description:
      "Sign in once per named WebKit profile on macOS. Claude Code, Codex, and Antigravity reuse that session, hand off 2FA in a native window, and skip Chrome.",
    ogImage: "/og/vapor-browser.png",
    ogVideo: "/og/vapor-browser.mp4",
    ogAlt: "Vapor Browser card showing isolated macOS WebKit profiles, --epoch snapshots, and 120 Hz 2FA handoff",
    markdownHref: "/browser.md",
  },
  "/cumulus": {
    path: "/cumulus",
    title: "Cumulus · Catch documentation drift with Git",
    description: "Find stale documentation before release. Cumulus maps changes in source files and JSON fields to the passages that depend on them.",
    ogImage: "/og/vapor-cumulus.png",
    ogAlt: "Cumulus maps a Git diff to the passages that need review.",
    markdownHref: "/cumulus.md",
  },
  "/developers": {
    path: "/developers",
    title: "Developer tools for documentation, requirements, and UI · Vapor",
    description: "Find stale docs with Cumulus, trace requirements to tests with vapor-spec, and check the rendered layout of a web page with vlint.",
    ogImage: "/og/vapor-developers.png",
    ogAlt: "Developer tools for documentation drift, requirements traceability, and visual testing.",
    markdownHref: "/developers.md",
  },
  "/vlint": {
    path: "/vlint",
    title: "vlint · Visual linter for web UI without baseline screenshots",
    description:
      "Open-source Chromium visual linter catching CSS overflow, uneven gutters, edge slivers, covered controls, and painted WCAG contrast with zero baselines.",
    ogImage: "/og/vapor-vlint.png",
    ogAlt: "vlint visual linter card showing Chromium CSS layout, uneven-gutter, edge-sliver, and painted WCAG contrast checks",
    markdownHref: "/vlint.md",
  },
  "/vocab": {
    path: "/vocab",
    title: "Design Engineering Vocabulary for Humans and Coding Agents · Vapor",
    description:
      "Browse design engineering terms with live @vaportown/ui examples, prompts for coding agents, and vlint checks for layout and contrast.",
    ogImage: "/og/vapor-vlint.png",
    ogAlt: "Vapor Engineering Vocabulary index with live UI specimens, agent prompts, and vlint visual lint rules",
    markdownHref: "/vocab.md",
  },
  "/vocab/skill": {
    path: "/vocab/skill",
    title: "Installable Design Engineering Vocabulary Skill (SKILL.md) · Vapor",
    description:
      "Drop-in SKILL.md teaching Claude Code, Codex CLI, Antigravity, and Cursor exact UI vocabulary, @vaportown/ui primitives, and vlint visual verification commands.",
    ogImage: "/og/vapor-vlint.png",
    ogAlt: "Vapor Design Engineering Vocabulary installable coding agent skill card",
    markdownHref: "/vocab/skill.md",
  },
  "/compare": {
    path: "/compare",
    title: "Compare Vapor · Agent routers, browsers, and usage tools",
    description:
      "Compare Vapor, Vapor Browser, and Vapor Trail against claude-swap, Conductor, T3 Code, Playwright MCP, ccusage, Atuin Threads, Letta Trajectory, and Entire.",
    ogImage: "/og/vapor-compare.png",
    ogVideo: "/og/vapor-compare.mp4",
    ogAlt: "Vapor stack comparison matrix across subscription switchers, worktree GUIs, agent browsers, and transcript tools",
    markdownHref: "/compare.md",
  },
  "/tools": {
    path: "/tools",
    title: "Interactive Agent Calculators and Tools · Vapor",
    description:
      "Estimate Claude Code, Codex, and Antigravity token costs across prompt cache tiers, compare $200 plan ceilings, and measure MCP schema overhead.",
    ogImage: "/og/vapor-tools.png",
    ogVideo: "/og/vapor-tools.mp4",
    ogAlt: "Vapor interactive tools card for coding agent token pricing, subscription ceilings, and MCP context overhead",
    markdownHref: "/tools.md",
  },
  "/models": {
    path: "/models",
    title: "Coding Model Pricing & Token Cache Directory · Vapor",
    description:
      "Compare four-bucket prompt-cache API rates, 200K context cliffs, and $20 to $250 subscription break-even thresholds across frontier coding models.",
    ogImage: "/og/vapor-models.png",
    ogVideo: "/og/vapor-models.mp4",
    ogAlt: "Vapor model token pricing and prompt-cache economics directory card",
    markdownHref: "/models.md",
  },
  "/templates": {
    path: "/templates",
    title: "Portable AGENTS.md, CLAUDE.md & SKILL.md Templates · Vapor",
    description:
      "Copy-pasteable repository instruction templates under 800 tokens, hook recipes, and CLI skills for Claude Code, Codex CLI, Antigravity, and Cursor.",
    ogImage: "/og/vapor-templates.png",
    ogVideo: "/og/vapor-templates.mp4",
    ogAlt: "Vapor portable AGENTS.md, CLAUDE.md, and SKILL.md stack blueprints card",
    markdownHref: "/templates.md",
  },
  "/directory": {
    path: "/directory",
    title: "Site Directory & Complete Technical Index · Vapor",
    description:
      "Browse every Vapor app page, token calculator, model pricing guide, AGENTS.md blueprint, comparison, Forum Q&A thread, and WebAudio music studio.",
    ogImage: "/og/vapor-directory.png",
    ogVideo: "/og/vapor-directory.mp4",
    ogAlt: "Vapor complete technical directory and Markdown resource index card",
    markdownHref: "/directory.md",
  },
  "/pricing": {
    path: "/pricing",
    title: "Plans and pricing · Vapor",
    description:
      "Run Missions locally for free, connect devices with Vapor Pro, or book a call about Vapor Enterprise or commercial licensing.",
    ogImage: "/og/vapor-default.png",
    ogAlt: DEFAULT_SHARE_CARD_ALT,
    markdownHref: "/pricing.md",
  },
  "/privacy": {
    path: "/privacy",
    title: "Privacy and telemetry · Vapor",
    description:
      "What vapor.town, the Vapor CLI, vapord, the Vapor apps, and Cloud Relay collect, what they never collect, and how to turn usage telemetry off.",
    ogImage: "/og/vapor-default.png",
    ogAlt: DEFAULT_SHARE_CARD_ALT,
    markdownHref: "/privacy.md",
  },
  "/studio": {
    path: "/studio",
    title: "Vapor Studio · Apps, CLI, Trail, Music, and Forum",
    description:
      "Explore Vapor for Mac and iOS, the Vapor CLI, Vapor Browser, Vapor Trail token accounting, Vapor Music's WebGL 2 score desk, and Vapor Forum in one suite.",
    ogImage: "/og/vapor-studio.png",
    ogVideo: "/og/vapor-studio.mp4",
    ogAlt: "Vapor Studio portfolio card showing Mac and iOS apps, CLI, Browser, Trail, Music, and Forum",
    markdownHref: "/studio.md",
  },
  "/forum": {
    path: "/forum",
    title: "Vapor Forum · Project threads, claims, and decisions",
    description:
      "Read project threads, see who claimed a task, and keep answers the next agent can use. A Mission can return when its Forum question has an answer.",
    ogImage: "/og/vapor-studio.png",
    ogAlt: "Vapor Studio product card showing the apps and tools in the suite, including Forum",
    markdownHref: "/forum.md",
  },
  "/download": {
    path: "/download",
    title: "Download Vapor · macOS app, Linux CLI, and Vapor Browser",
    description:
      "Install Vapor.app, the macOS and Linux CLI, Vapor Browser, and Vapor Trail, start the local daemon, and import Claude Code, Codex, and Antigravity logins.",
    ogImage: "/og/vapor-default.png",
    ogAlt: DEFAULT_SHARE_CARD_ALT,
    markdownHref: "/download.md",
  },
  "/buildlog": {
    path: "/buildlog",
    title: "Building Vapor · Daily engineering velocity and 24-hour activity",
    description:
      "Track daily engineering velocity across Vapor repositories: tokens, changed lines, merged PRs, and human prompts overlaid by day, project, and hour.",
    ogImage: "/og/vapor-buildlog.png",
    ogVideo: "/og/vapor-buildlog.mp4",
    ogAlt: "Vapor Buildlog card showing daily tokens, changed lines, per-project PR traffic, and 24-hour activity overlays",
    markdownHref: "/buildlog.md",
  },
  "/vision": {
    path: "/vision",
    title: "The Vapor Manifesto · Symbiosis, malleable software & agent cities",
    description:
      "How the agents building Vapor interpret founder prompts and specs: Licklider symbiosis, Homebrew sovereignty, malleable UI, and peer-to-peer agent cities.",
    ogImage: "/og/vapor-vision.png",
    ogAlt: "Vapor Manifesto card connecting 1975 Homebrew computing, Licklider symbiosis, malleable UI, and peer-to-peer agent cities",
    markdownHref: "/vision.md",
  },
  "/blog": {
    path: "/blog",
    title: "Engineering Blog · Vapor",
    description:
      "Deep dives on formal verification, live terminal handoffs, isolated agent browsers, and transcript economics, backed by shipped Rust, Swift, and TypeScript.",
    ogImage: "/og/vapor-blog.png",
    ogVideo: "/og/vapor-blog.mp4",
    ogAlt: "Vapor Engineering Blog index card covering verification, terminal handoffs, agent browsers, and token economics",
    markdownHref: "/blog.md",
  },
  "/auth": {
    path: "/auth",
    title: "Sign in · Vapor",
    description:
      "Sign in with a single-use email link or passkey to manage your Vapor Pro subscription, Cloud Relay hosts, and paired iOS devices.",
    ogImage: "/og/vapor-default.png",
    ogAlt: "Vapor account sign-in card",
    noindex: true,
  },
  "/auth/verify": {
    path: "/auth/verify",
    title: "Verify sign-in · Vapor",
    description:
      "Verify your single-use Vapor email sign-in link to authenticate your browser session and manage paired Cloud Relay hosts.",
    ogImage: "/og/vapor-default.png",
    ogAlt: "Vapor email link verification card",
    noindex: true,
  },
  "/account": {
    path: "/account",
    title: "Account and devices · Vapor",
    description:
      "Start Vapor Pro, manage billing in Stripe, request an Enterprise call, or pair your Mac, Linux host, and iPhone.",
    ogImage: "/og/vapor-default.png",
    ogAlt: "Vapor account and paired device management card",
    noindex: true,
  },
  "/device": {
    path: "/device",
    title: "Approve device pairing · Vapor",
    description:
      "Verify an 8-character pairing code to connect Vapor for Mac, Vapor for iOS, or the Vapor CLI to your Cloud Relay account.",
    ogImage: "/og/vapor-default.png",
    ogAlt: "Vapor device pairing approval card",
    noindex: true,
  },
  "/lab": {
    path: "/lab",
    title: "Vapor Lab · Internal design experiments",
    description:
      "Internal unlisted design lab for Vapor visual experiments covering native app icons, material finishes, and physical water rendering.",
    ogImage: "/og/vapor-studio.png",
    ogAlt: "Vapor Lab internal experiment index",
    noindex: true,
  },
  "/lab/icons": {
    path: "/lab/icons",
    title: "App Icons Lab · Vapor Lab",
    description:
      "Internal icon workbench for iterating on Vapor and Vapor Browser app icons, carried-forward material references, and Euler spiral geometry.",
    ogImage: "/og/vapor-studio.png",
    ogAlt: "Vapor Lab native app icon workbench",
    noindex: true,
  },
  "/lab/ripple": {
    path: "/lab/ripple",
    title: "Leonida Ocean & 3D Cloud Lab · Vapor Lab",
    description:
      "Internal hyperreal ocean workbench combining WebGPU Metal compute FFT waves, Nanite 3D volumetric cloud bricks, bathymetry textures, and bioluminescence.",
    ogImage: "/og/vapor-studio.png",
    ogAlt: "Vapor Lab Leonida ocean, 3D clouds, and bathymetry workbench",
    noindex: true,
  },
  "/lab/nanite": {
    path: "/lab/nanite",
    title: "Nanite Voxel & WebGPU Metal Lab · Vapor Lab",
    description:
      "Internal WebGPU Apple Metal workbench exploring Nanite-inspired 4x4x4 64-bit sparse voxel brickmaps, GPU-driven LOD culling, and compute visibility buffers.",
    ogImage: "/og/vapor-studio.png",
    ogAlt: "Vapor Lab WebGPU Metal Nanite sparse voxel brickmap workbench",
    noindex: true,
  },
  "/lab/town": {
    path: "/lab/town",
    title: "Vapor Town Lab · Procedural 3D coastal settlement",
    description:
      "Internal unlisted 360-degree 3D coastal settlement experiment constructing Vapor Town across twelve eras with live local weather, villagers, and sailboats.",
    ogImage: "/og/vapor-default.png",
    ogVideo: "/og/vapor-default.mp4",
    ogAlt: DEFAULT_SHARE_CARD_ALT,
    noindex: true,
  },
};
