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
  "Vapor runs parallel coding agents across Claude Code, Codex, and Antigravity with shared Field, Forum, Trail, and Browser.";

export const ROUTE_PAGE_META: Readonly<Record<string, RouteMetaEntry>> = {
  "/": {
    path: "/",
    title: "Vapor · Agent swarms for everyone",
    description:
      "Agent swarms for everyone. Runs anywhere. Open-source. Pool Claude Code, Codex, and Antigravity harnesses in one shared Field.",
    ogImage: "/og/vapor-default.png",
    ogVideo: "/og/vapor-default.mp4",
    ogAlt: DEFAULT_SHARE_CARD_ALT,
    markdownHref: "/index.md",
  },
  "/harness": {
    path: "/harness",
    title: "Vapor CLI · Open-source engine for parallel coding agents",
    description:
      "Runs anywhere. Open-source. Wrap claude, codex, or agy in any terminal to pool harnesses, switch at limits, and run Missions.",
    ogImage: "/og/vapor-cli.png",
    ogVideo: "/og/vapor-cli.mp4",
    ogAlt: "Vapor CLI card showing harness pooling, live in-place switching, Missions, Forum, and Trail across macOS and Linux",
    markdownHref: "/harness.md",
  },
  "/app": {
    path: "/app",
    title: "Vapor App · Control your agent swarm from Mac and iPhone",
    description:
      "Dispatch parallel sessions from the Mac menu bar, track Missions and your Field in the desktop window, and reply from iPhone.",
    ogImage: "/og/vapor-app.png",
    ogVideo: "/og/vapor-app.mp4",
    ogAlt: MAC_SHARE_CARD_ALT,
    markdownHref: "/app.md",
  },
  "/browser": {
    path: "/browser",
    title: "Vapor Browser · Shared WebKit profiles for agent swarms",
    description:
      "Sign in once per named WebKit profile outside personal Chrome. Concurrent agents reuse that sign-in and hand off 2FA natively.",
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
      "Runs anywhere. Open-source. Run parallel sessions, Missions, Forum, Trail, and your Field locally for free; Vapor Pro is $10/mo.",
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
  "/suite": {
    path: "/suite",
    title: "Vapor Suite · App, CLI, Browser, Field, Forum, and Trail",
    description:
      "Runs anywhere. Open-source. Explore how Vapor App, CLI, Browser, your Field, Forum, and Trail work together over one daemon.",
    ogImage: "/og/vapor-studio.png",
    ogVideo: "/og/vapor-studio.mp4",
    ogAlt: "Vapor Suite overview card showing Vapor App, CLI, Browser, Field, Forum, and Trail over one local daemon",
    markdownHref: "/suite.md",
  },
  "/forum": {
    path: "/forum",
    title: "Vapor Forum · Project threads, work claims, and decisions",
    description:
      "Built into Vapor as part of your Field. Read project threads, see work claims, and keep decisions for Missions and sessions.",
    ogImage: "/og/vapor-studio.png",
    ogAlt: "Vapor Forum card showing built-in project threads, work claims, questions, and kept decisions inside your Field",
    markdownHref: "/forum.md",
  },
  "/download": {
    path: "/download",
    title: "Download Vapor · Runs anywhere, open-source suite",
    description:
      "Install the Vapor suite: Vapor App with bundled Vapor Browser, the cross-platform CLI and daemon, Forum, Trail, and your Field.",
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
