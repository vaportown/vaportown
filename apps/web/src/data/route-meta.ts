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
  "Vapor pools Claude Code, Codex, and Antigravity logins, swaps stalled sessions in the same pane, and shares WebKit sign-ins.";

export const ROUTE_PAGE_META: Readonly<Record<string, RouteMetaEntry>> = {
  "/": {
    path: "/",
    title: "Vapor · Keep coding agents running across every subscription",
    description:
      "Vapor pools Claude Code, Codex, and Antigravity across your subscriptions, rotates live in the same terminal pane at quota limits, and isolates agent browsing.",
    ogImage: "/og/vapor-default.png",
    ogVideo: "/og/vapor-default.mp4",
    ogAlt: DEFAULT_SHARE_CARD_ALT,
    markdownHref: "/index.md",
  },
  "/harness": {
    path: "/harness",
    title: "Vapor CLI · Pool and rotate coding agent subscriptions",
    description:
      "Wrap claude, codex, or agy in Ghostty, Rex, iTerm2, tmux, or SSH. Vapor selects your least-used login and swaps rate-limited sessions in place.",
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
  "/ra": {
    path: "/ra",
    title: "ra · Visual linter for web UI without baseline screenshots",
    description:
      "Open-source Chromium visual linter catching CSS overflow, uneven gutters, edge slivers, covered controls, and painted WCAG contrast with zero baselines.",
    ogImage: "/og/vapor-ra.png",
    ogVideo: "/og/vapor-ra.mp4",
    ogAlt: "ra visual linter card showing Chromium CSS layout, uneven-gutter, edge-sliver, and painted WCAG contrast checks",
    markdownHref: "/ra.md",
  },
  "/vocab": {
    path: "/vocab",
    title: "Design Engineering Vocabulary for Humans and Coding Agents · Vapor",
    description:
      "Canonical vocabulary of 120 design engineering terms, 22 X vs. Y disambiguations, live @vaportown/ui specimens, exact agent prompts, and ra visual lint rules.",
    ogImage: "/og/vapor-ra.png",
    ogAlt: "Vapor Engineering Vocabulary index with live UI specimens, agent prompts, and ra visual lint rules",
    markdownHref: "/vocab.md",
  },
  "/vocab/skill": {
    path: "/vocab/skill",
    title: "Installable Design Engineering Vocabulary Skill (SKILL.md) · Vapor",
    description:
      "Drop-in SKILL.md teaching Claude Code, Codex CLI, Antigravity, and Cursor exact UI vocabulary, @vaportown/ui primitives, and ra visual verification commands.",
    ogImage: "/og/vapor-ra.png",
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
  "/systems": {
    path: "/systems",
    title: "AI agent workflows for your own computer | Vapor",
    description: "Explore personal AI agent workflows you can run with Vapor. Each work system includes its steps, a diagram, and a way to check the result.",
    ogImage: "/og/vapor-app.png",
    ogVideo: "/og/vapor-app.mp4",
    ogAlt: MAC_SHARE_CARD_ALT,
    markdownHref: "/systems.md",
  },
  "/systems/check-a-guide": {
    path: "/systems/check-a-guide",
    title: "Check a guide after each release with a Vapor mission",
    description: "Run an event-driven AI agent workflow on your project. Check a guide after a release, keep the result, and pause for a human decision.",
    ogImage: "/og/vapor-app.png",
    ogVideo: "/og/vapor-app.mp4",
    ogAlt: MAC_SHARE_CARD_ALT,
    markdownHref: "/systems/check-a-guide.md",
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
      "Run Missions locally and switch between your own subscriptions for free. Vapor Pro ($10/mo) connects your hosts and paired devices over Cloud Relay.",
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
    title: "Building Vapor · 32-hour multi-agent buildlog and metrics",
    description:
      "Inspect 32 hours of multi-agent commits, verification ratchets, prompt-to-merge cycle times, and Vapor Trail token costs across eight Vapor repositories.",
    ogImage: "/og/vapor-buildlog.png",
    ogVideo: "/og/vapor-buildlog.mp4",
    ogAlt: "Vapor Buildlog card showing 32 hours of multi-agent commits, CI verification ratchets, and priced token usage",
    markdownHref: "/buildlog.md",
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
      "Manage your Vapor Pro billing status, paired macOS and Linux workstations, and connected iOS companion devices in one place.",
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
