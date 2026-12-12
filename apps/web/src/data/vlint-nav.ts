// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

export interface VlintNavItem {
  readonly searchTitle: string;
  readonly path: string;
  readonly title: string;
  readonly mdPath: string;
  readonly description: string;
  readonly group: "Overview" | "Guides" | "Reference";
  readonly slug: string;
}

export const VLINT_NAV_ITEMS: readonly VlintNavItem[] = [
  {
    slug: "quickstart",
    group: "Overview",
    title: "Visual linter quickstart",
    searchTitle: "vlint Quickstart · Visual linter for coding agents",
    description:
      "Install vlint in one command and lint any live web page in Chromium for CSS layout bugs, uneven gutters, and painted WCAG contrast with zero baselines.",
    path: "/vlint/docs/quickstart",
    mdPath: "/vlint/docs/quickstart.md",
  },
  {
    slug: "findings",
    group: "Reference",
    title: "Visual lint findings",
    searchTitle: "vlint Findings · CSS layout, uneven-gutter, edge-sliver & WCAG contrast rules",
    description:
      "Reference for vlint's visual linting rules: cut-off, spill, overlap, off-center, uneven-gutter, edge-sliver, covered, contrast, and network checks.",
    path: "/vlint/docs/findings",
    mdPath: "/vlint/docs/findings.md",
  },
  {
    slug: "how-it-works",
    group: "Overview",
    title: "How rendered DOM linting & closed-world mocking work",
    searchTitle: "How vlint Works · Rendered DOM linting & fail-closed browser mocking",
    description:
      "Inside vlint's two halves: a fail-closed Chromium network fixture (the world) and five deterministic browser measurements (the look) with zero AI models.",
    path: "/vlint/docs/how-it-works",
    mdPath: "/vlint/docs/how-it-works.md",
  },
  {
    slug: "how-it-compares",
    group: "Overview",
    title: "Visual linter vs screenshot testing, vision LLMs & axe-core",
    searchTitle: "Compare vlint vs Percy, Chromatic, Playwright toHaveScreenshot, Applitools & axe-core",
    description:
      "Side-by-side comparison of deterministic visual linting (vlint) against Playwright screenshot diffs, Percy, Chromatic, Applitools, Argos CI, and axe-core.",
    path: "/vlint/docs/how-it-compares",
    mdPath: "/vlint/docs/how-it-compares.md",
  },
  {
    slug: "setting-up",
    group: "Guides",
    title: "Configure states, views & network mocks",
    searchTitle: "Configure vlint.config.ts · Responsive views, dark mode & closed-world states",
    description:
      "Define named visual-risk states, responsive views, dark mode, network replies, SSR upstreams, storage, cookies, and frozen clocks in vlint.config.ts.",
    path: "/vlint/docs/setting-up",
    mdPath: "/vlint/docs/setting-up.md",
  },
  {
    slug: "for-coding-agents",
    group: "Guides",
    title: "Visual linter skill for Claude Code, Codex & Antigravity",
    searchTitle: "Visual Linting for Coding Agents · Claude Code, Codex & Cursor skill",
    description:
      "Use the vlint skill with Claude Code, Codex, Antigravity, or Cursor to inspect a page, compare layout changes, and replay UI tests.",
    path: "/vlint/docs/for-coding-agents",
    mdPath: "/vlint/docs/for-coding-agents.md",
  },
  {
    slug: "user-journeys",
    group: "Guides",
    title: "Replay web & native user journeys",
    searchTitle: "vlint walk & vlint map · Replay web and native macOS user journeys",
    description:
      "Map end-to-end user journeys in vlint.journeys.json and replay them with vlint walk across web apps and native macOS Swift UI tests with checkpoints.",
    path: "/vlint/docs/user-journeys",
    mdPath: "/vlint/docs/user-journeys.md",
  },
  {
    slug: "in-ci",
    group: "Guides",
    title: "Visual linting in CI without baseline screenshots",
    searchTitle: "Visual Linting in GitHub Actions CI · Zero baseline screenshot flakes",
    description:
      "Run vlint check in GitHub Actions to catch CSS overflow, uneven gutters, covered controls, and WCAG contrast regressions on every PR with zero baselines.",
    path: "/vlint/docs/in-ci",
    mdPath: "/vlint/docs/in-ci.md",
  },
  {
    slug: "recipes",
    group: "Guides",
    title: "Recipes & worked examples",
    searchTitle: "vlint Recipes · User journeys, responsive checks, dark mode & native captures",
    description:
      "Copy-paste recipes for mapping and replaying user journeys, mocking SSR upstreams, checking dark mode contrast, and verifying native screenshots.",
    path: "/vlint/docs/recipes",
    mdPath: "/vlint/docs/recipes.md",
  },
  {
    slug: "reference",
    group: "Reference",
    title: "CLI commands & exit codes reference",
    searchTitle: "vlint CLI Reference · look, check, snap, diff, map, walk & doctor",
    description:
      "Complete CLI reference for vlint: look, check, snap, diff, map, walk, and doctor commands, viewport and interaction flags, and exit codes (0, 1, 2, 3).",
    path: "/vlint/docs/reference",
    mdPath: "/vlint/docs/reference.md",
  },
];

const VLINT_SLUG_ALIASES: Readonly<Record<string, string>> = {
  "what-it-finds": "findings",
  "when-to-use-it": "how-it-compares",
  "design-decisions": "how-it-works",
  "verification": "findings",
  "skill": "for-coding-agents",
  "from-direct": "setting-up",
};

export function resolveVlintDocSlug(rawSlug: string): string {
  const clean = rawSlug.replace(/^\/+|\/+$/g, "");
  if (!clean) return "quickstart";
  return VLINT_SLUG_ALIASES[clean] ?? clean;
}

export function getVlintNavItemBySlug(rawSlug: string): VlintNavItem | undefined {
  const resolved = resolveVlintDocSlug(rawSlug);
  return VLINT_NAV_ITEMS.find((item) => item.slug === resolved);
}

export function vlintLlmsSection(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines = [
    "## vlint Visual Linter",
    "",
    `- [vlint Visual Linter Overview](${base}/vlint.md): Open-source visual linter for web UI in Chromium (layout, uneven-gutter, edge-sliver, alignment, hit-test, and painted WCAG contrast rules) with zero baseline screenshots.`,
  ];
  for (const doc of VLINT_NAV_ITEMS) {
    lines.push(`- [vlint · ${doc.title}](${base}${doc.mdPath}): ${doc.description}`);
  }
  lines.push(`- [vlint dedicated llms.txt](${base}/vlint/llms.txt): Direct index of all vlint Markdown documentation pages.`);
  return lines.join("\n") + "\n";
}

export function renderVlintStandaloneLlmsTxt(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  return [
    "# vlint: Visual linter for coding agents",
    "",
    "> vlint is an open-source visual linter for web UI: it measures rendered layout geometry, vertical gutters, full-bleed edge slivers, hit targets, and painted WCAG contrast in Chromium without baseline screenshots. For native apps, vlint walk runs your project's UI tests and keeps their screenshots and logs.",
    "",
    `- Canonical site: ${base}/vlint`,
    `- Full Markdown overview: ${base}/vlint.md`,
    `- GitHub repository: https://github.com/vaportown/vlint`,
    `- Engineering essay: ${base}/blog/visual-linting-without-screenshots.md`,
    "",
    "## Documentation",
    "",
    ...VLINT_NAV_ITEMS.map((doc) => `- [${doc.title}](${base}${doc.mdPath}): ${doc.description}`),
    "",
  ].join("\n");
}

export function vlintSitemapPaths(): readonly string[] {
  const paths: string[] = ["/vlint", "/vlint.md", "/vlint/docs", "/vlint/llms.txt"];
  for (const doc of VLINT_NAV_ITEMS) {
    paths.push(doc.path, doc.mdPath);
  }
  return paths;
}
