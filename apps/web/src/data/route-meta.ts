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
  "Vapor for Claude Code, Codex, and Antigravity on Mac and Linux.";

export const ROUTE_PAGE_META: Readonly<Record<string, RouteMetaEntry>> = {
  "/": {
    path: "/",
    title: "Vapor · Run your swarm.",
    description:
      "Run Claude Code, Codex, and Antigravity on your Mac or Linux host. Vapor picks an eligible subscription and tracks the work across sessions.",
    ogImage: "/og/vapor-default.png",
    ogVideo: "/og/vapor-default.mp4",
    ogAlt: DEFAULT_SHARE_CARD_ALT,
    markdownHref: "/index.md",
  },
  "/harness": {
    path: "/harness",
    title: "Vapor CLI · Keep working in the same terminal pane",
    description:
      "Run coding agents on macOS or Linux. Vapor can hand off Claude Code and Codex sessions at quota limits and track reviews across 10 Git forge families.",
    ogImage: "/og/vapor-cli.png",
    ogVideo: "/og/vapor-cli.mp4",
    ogAlt: "Vapor CLI can hand work to a fresh Claude Code or Codex session in the same terminal pane.",
    markdownHref: "/harness.md",
  },
  "/app": {
    path: "/app",
    title: "Vapor for Mac · Missions and menu bar dispatch",
    description:
      "Start agents from the Mac menu bar and check a Mission’s fuel. Answer Forum questions on iPhone with Vapor Pro and access to the iOS test build.",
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
    ogAlt: "Vapor Browser shares a staging sign-in across coding agents in a named WebKit profile.",
    markdownHref: "/browser.md",
  },
  "/cumulus": {
    path: "/cumulus",
    title: "Cumulus · Catch documentation drift with Git",
    description: "Catch documentation drift in code review. Link instructions to a file or JSON field and use a Git change to find passages to review across multiple guides.",
    ogImage: "/og/vapor-cumulus.png",
    ogAlt: "Cumulus maps a Git diff to the passages that need review.",
    markdownHref: "/cumulus.md",
  },
  "/vapor-spec": {
    path: "/vapor-spec",
    title: "vapor-spec · Trace a requirement to its test",
    description: "Follow a versioned requirement into Rust, find its test, and fix a stale citation. Try the Cumulus commands in one Vapor checkout.",
    ogImage: "/og/vapor-spec.png",
    // watch[tools.spec.title]
    ogAlt: "A session title rule in vapor-spec links the validator to its Rust test.",
    markdownHref: "/vapor-spec.md",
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
      "Check CSS overflow, covered controls, and text contrast in Chromium. Run a sample receipt at 320px and 390px to see why its total disappears.",
    ogImage: "/og/vapor-vlint.png",
    ogAlt: "vlint checks layout and text contrast in Chromium. Run a sample receipt at two phone widths.",
    markdownHref: "/vlint.md",
  },
  "/vocab": {
    path: "/vocab",
    title: "UI design glossary with examples and tests · Vapor",
    description:
      "Look up a UI pattern, compare two controls, or diagnose a layout problem. Try the example and give a coding agent a test for the change.",
    ogImage: "/og/vapor-vocab.png",
    ogAlt: "UI design glossary with examples of controls and layout problems",
    markdownHref: "/vocab.md",
  },
  "/vocab/skill": {
    path: "/vocab/skill",
    title: "UI design vocabulary for coding agents · Vapor",
    description:
      "Download a SKILL.md for UI work. Give a coding agent a control to build, a behavior to preserve, and a keyboard or layout test to run.",
    ogImage: "/og/vapor-vocab-skill.png",
    ogAlt: "A coding agent skill for specifying how UI controls should work",
    markdownHref: "/vocab/skill.md",
  },
  "/compare": {
    path: "/compare",
    title: "Compare Vapor · Agent routers, browsers, and usage tools",
    description:
      "Compare coding tools by how they switch accounts, route requests, run agents in parallel, handle remote work, and record a session.",
    ogImage: "/og/vapor-compare.png",
    ogVideo: "/og/vapor-compare.mp4",
    ogAlt: "Where Vapor fits in your coding agent stack. Compare what survives an interruption.",
    markdownHref: "/compare.md",
  },
  "/tools": {
    path: "/tools",
    title: "Coding agent cost calculators and tools · Vapor",
    description:
      "Estimate API costs from token counts, plan a busy afternoon across subscriptions, and compare MCP tool schemas with CLI skills.",
    ogImage: "/og/vapor-tools.png",
    ogVideo: "/og/vapor-tools.mp4",
    ogAlt: "Vapor calculators for coding session costs, token mixes, and usage limits.",
    markdownHref: "/tools.md",
  },
  "/models": {
    path: "/models",
    title: "Model prices and prompt caching costs · Vapor",
    description:
      "Compare coding subscriptions and API rates for Claude, Codex, Gemini, and DeepSeek. Estimate the cost of a request from token counts.",
    ogImage: "/og/vapor-models.png",
    ogVideo: "/og/vapor-models.mp4",
    ogAlt: "Compare the price of one request across Claude, GPT, Gemini, and DeepSeek.",
    markdownHref: "/models.md",
  },
  "/templates": {
    path: "/templates",
    title: "AGENTS.md, CLAUDE.md, and SKILL.md templates · Vapor",
    description:
      "Adapt AGENTS.md examples, a Claude Code hook, and test skills to your project. Compare commands for TypeScript, Rust, Swift, Python, and Workers.",
    ogImage: "/og/vapor-templates.png",
    ogVideo: "/og/vapor-templates.mp4",
    ogAlt: "Vapor templates for project instructions and agent skills",
    markdownHref: "/templates.md",
  },
  "/directory": {
    path: "/directory",
    title: "Site directory · Vapor guides, comparisons, and tools",
    description:
      "Find product guides, token calculators, model pricing, project templates, coding tool comparisons, and Vapor Music studios.",
    ogImage: "/og/vapor-directory.png",
    ogVideo: "/og/vapor-directory.mp4",
    ogAlt: "Find a product guide, comparison, or tool in HTML and Markdown.",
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
      "See what Vapor sends with usage events and crash reports, what vapor.town and Cloud Relay store, and how to turn telemetry off.",
    ogImage: "/og/vapor-default.png",
    ogAlt: DEFAULT_SHARE_CARD_ALT,
    markdownHref: "/privacy.md",
  },
  "/studio": {
    path: "/studio",
    title: "Vapor Studio · Apps, CLI, Trail, Music, and Forum",
    description:
      "Choose the Mac app or CLI to run a coding agent. Find the browser, cost estimates, project discussions, and music editor in Vapor Studio.",
    ogImage: "/og/vapor-studio.png",
    ogVideo: "/og/vapor-studio.mp4",
    ogAlt: "Choose a Vapor tool to run a session, inspect its trail, or play a score in the browser.",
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
    title: "Building Vapor · Engineering activity by day and project",
    description:
      "Compare token counts, changed lines, and merged pull requests across Vapor projects. Inspect daily totals and the distribution of work by hour.",
    ogImage: "/og/vapor-buildlog.png",
    ogVideo: "/og/vapor-buildlog.mp4",
    ogAlt: "How we measure the work behind Vapor. Compare token counts, code changes, and pull requests.",
    markdownHref: "/buildlog.md",
  },
  "/vision": {
    path: "/vision",
    title: "The Vapor Manifesto · A computer you can change",
    description:
      "If you run the workshop, you should be able to change the software that runs it. Try a lending rule and explore six proposals for personal computing.",
    ogImage: "/og/vapor-vision.png",
    ogAlt: "The Vapor Manifesto. A computer you can change.",
    markdownHref: "/vision.md",
  },
  "/blog": {
    path: "/blog",
    title: "Engineering blog · Vapor",
    description:
      "Read Vapor engineering articles on coding agent handoffs, cross-platform Rust, and code review, or try a Web Audio example in your browser.",
    ogImage: "/og/vapor-blog.png",
    ogVideo: "/og/vapor-blog.mp4",
    ogAlt: "Ways to try a handoff, trace a test, or change a synthesizer in the Vapor engineering blog.",
    markdownHref: "/blog.md",
  },
  "/news": {
    path: "/news",
    title: "Technical news & primary-source briefs · Vapor",
    description:
      "Read primary-source technical briefs corroborated across TBPN, Hacker News, and builder X feeds, with denominated benchmarks, limits, and Markdown twins.",
    ogImage: "/og/vapor-blog.png",
    ogAlt: "Primary-source technical briefs corroborated across TBPN, Hacker News, and builder X feeds.",
    markdownHref: "/news.md",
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
      "Start Vapor Pro, manage billing, request an Enterprise call, or connect a Mac or Linux host through Cloud Relay.",
    ogImage: "/og/vapor-default.png",
    ogAlt: "Vapor account and paired device management card",
    noindex: true,
  },
  "/device": {
    path: "/device",
    title: "Approve device pairing · Vapor",
    description:
      "Enter the eight characters shown by the Vapor CLI, Vapor for Mac, or the iOS test build to pair your device with Cloud Relay.",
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
