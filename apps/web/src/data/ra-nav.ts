// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface RaNavItem {
  readonly searchTitle: string;
  readonly path: string;
  readonly title: string;
  readonly mdPath: string;
  readonly description: string;
  readonly group: "Overview" | "Guides" | "Reference";
  readonly slug: string;
}

export const RA_NAV_ITEMS: readonly RaNavItem[] = [
  {
    slug: "quickstart",
    group: "Overview",
    title: "Visual linter quickstart",
    searchTitle: "ra Quickstart · Visual linter for coding agents",
    description:
      "Install ra in one command and lint any live web page in Chromium for CSS layout bugs, uneven gutters, and painted WCAG contrast with zero baselines.",
    path: "/ra/docs/quickstart",
    mdPath: "/ra/docs/quickstart.md",
  },
  {
    slug: "findings",
    group: "Reference",
    title: "All 21 visual lint findings",
    searchTitle: "ra Findings · CSS layout, uneven-gutter, edge-sliver & WCAG contrast rules",
    description:
      "Reference for ra's 21 visual linting rules: cut-off, spill, overlap, off-center, uneven-gutter, edge-sliver, covered, contrast, and network checks.",
    path: "/ra/docs/findings",
    mdPath: "/ra/docs/findings.md",
  },
  {
    slug: "how-it-works",
    group: "Overview",
    title: "How rendered DOM linting & closed-world mocking work",
    searchTitle: "How ra Works · Rendered DOM linting & fail-closed browser mocking",
    description:
      "Inside ra's two halves: a fail-closed Chromium network fixture (the world) and five deterministic browser measurements (the look) with zero AI models.",
    path: "/ra/docs/how-it-works",
    mdPath: "/ra/docs/how-it-works.md",
  },
  {
    slug: "how-it-compares",
    group: "Overview",
    title: "Visual linter vs screenshot testing, vision LLMs & axe-core",
    searchTitle: "Compare ra vs Percy, Chromatic, Playwright toHaveScreenshot, Applitools & axe-core",
    description:
      "Side-by-side comparison of deterministic visual linting (ra) against Playwright screenshot diffs, Percy, Chromatic, Applitools, Argos CI, and axe-core.",
    path: "/ra/docs/how-it-compares",
    mdPath: "/ra/docs/how-it-compares.md",
  },
  {
    slug: "setting-up",
    group: "Guides",
    title: "Configure states, views & network mocks",
    searchTitle: "Configure ra.config.ts · Responsive views, dark mode & closed-world states",
    description:
      "Define named visual-risk states, responsive views, dark mode, network replies, SSR upstreams, storage, cookies, and frozen clocks in ra.config.ts.",
    path: "/ra/docs/setting-up",
    mdPath: "/ra/docs/setting-up.md",
  },
  {
    slug: "for-coding-agents",
    group: "Guides",
    title: "Visual linter skill for Claude Code, Codex & Antigravity",
    searchTitle: "Visual Linting for Coding Agents · Claude Code, Codex & Cursor skill",
    description:
      "Give Claude Code, Codex CLI, Antigravity, and Cursor deterministic visual QA with ra's bundled skill: ra look, ra snap/diff, ra check, and ra walk.",
    path: "/ra/docs/for-coding-agents",
    mdPath: "/ra/docs/for-coding-agents.md",
  },
  {
    slug: "user-journeys",
    group: "Guides",
    title: "Replay web & native user journeys",
    searchTitle: "ra walk & ra map · Replay web and native macOS user journeys",
    description:
      "Map end-to-end user journeys in ra.journeys.json and replay them with ra walk across web apps and native macOS Swift UI tests with checkpoints.",
    path: "/ra/docs/user-journeys",
    mdPath: "/ra/docs/user-journeys.md",
  },
  {
    slug: "in-ci",
    group: "Guides",
    title: "Visual linting in CI without baseline screenshots",
    searchTitle: "Visual Linting in GitHub Actions CI · Zero baseline screenshot flakes",
    description:
      "Run ra check in GitHub Actions to catch CSS overflow, uneven gutters, covered controls, and WCAG contrast regressions on every PR with zero baselines.",
    path: "/ra/docs/in-ci",
    mdPath: "/ra/docs/in-ci.md",
  },
  {
    slug: "recipes",
    group: "Guides",
    title: "Recipes & worked examples",
    searchTitle: "ra Recipes · User journeys, responsive checks, dark mode & native captures",
    description:
      "Copy-paste recipes for mapping and replaying user journeys, mocking SSR upstreams, checking dark mode contrast, and verifying native screenshots.",
    path: "/ra/docs/recipes",
    mdPath: "/ra/docs/recipes.md",
  },
  {
    slug: "reference",
    group: "Reference",
    title: "CLI commands & exit codes reference",
    searchTitle: "ra CLI Reference · look, check, snap, diff, map, walk & doctor",
    description:
      "Complete CLI reference for ra: look, check, snap, diff, map, walk, and doctor commands, viewport and interaction flags, and exit codes (0, 1, 2, 3).",
    path: "/ra/docs/reference",
    mdPath: "/ra/docs/reference.md",
  },
];

const RA_SLUG_ALIASES: Readonly<Record<string, string>> = {
  "what-it-finds": "findings",
  "when-to-use-it": "how-it-compares",
  "design-decisions": "how-it-works",
  "verification": "findings",
  "skill": "for-coding-agents",
  "from-direct": "setting-up",
};

export function resolveRaDocSlug(rawSlug: string): string {
  const clean = rawSlug.replace(/^\/+|\/+$/g, "");
  if (!clean) return "quickstart";
  return RA_SLUG_ALIASES[clean] ?? clean;
}

export function getRaNavItemBySlug(rawSlug: string): RaNavItem | undefined {
  const resolved = resolveRaDocSlug(rawSlug);
  return RA_NAV_ITEMS.find((item) => item.slug === resolved);
}

export function raLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = [
    "## ra Visual Linter",
    "",
    `- [ra Visual Linter Overview](${base}/ra.md): Open-source visual linter for web UI in Chromium (21 layout, uneven-gutter, edge-sliver, alignment, hit-test, and painted WCAG contrast rules) with zero baseline screenshots.`,
  ];
  for (const doc of RA_NAV_ITEMS) {
    lines.push(`- [ra · ${doc.title}](${base}${doc.mdPath}): ${doc.description}`);
  }
  lines.push(`- [ra dedicated llms.txt](${base}/ra/llms.txt): Direct index of all ra Markdown documentation pages.`);
  return lines.join("\n") + "\n";
}

export function renderRaStandaloneLlmsTxt(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  return [
    "# ra: Visual linter for coding agents",
    "",
    "> ra is an open-source visual linter for web UI: it measures rendered layout geometry, vertical gutters, full-bleed edge slivers, hit targets, and painted WCAG contrast in Chromium without baseline screenshots. For native apps, ra walk runs your project's UI tests and keeps their screenshots and logs.",
    "",
    `- Canonical site: ${base}/ra`,
    `- Full Markdown overview: ${base}/ra.md`,
    `- GitHub repository: https://github.com/vaportown/ra`,
    `- Engineering essay: ${base}/blog/visual-linting-without-screenshots.md`,
    "",
    "## Documentation",
    "",
    ...RA_NAV_ITEMS.map((doc) => `- [${doc.title}](${base}${doc.mdPath}): ${doc.description}`),
    "",
  ].join("\n");
}

export function raSitemapPaths(): readonly string[] {
  const paths: string[] = ["/ra", "/ra.md", "/ra/docs", "/ra/llms.txt"];
  for (const doc of RA_NAV_ITEMS) {
    paths.push(doc.path, doc.mdPath);
  }
  return paths;
}
