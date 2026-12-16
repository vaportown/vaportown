// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { VLINT_ENFORCED_FINDINGS } from "@vaportown/contracts";

export interface VlintNavItem {
  readonly searchTitle: string;
  readonly path: string;
  readonly title: string;
  readonly mdPath: string;
  readonly description: string;
  readonly group: "Overview" | "Guides" | "Reference";
  readonly slug: string;
}

export const VLINT_NAV_ITEMS = [
  {
    slug: "quickstart",
    group: "Overview",
    title: "Catch a page that scrolls sideways",
    searchTitle: "vlint quickstart · Find and fix CSS overflow at 320px",
    description:
      "Run vlint on a sample receipt. See why a 340px box fits one phone and overflows another, fix its CSS, and check both sizes in Chromium.",
    path: "/vlint/docs/quickstart",
    mdPath: "/vlint/docs/quickstart.md",
  },
  {
    slug: "findings",
    group: "Reference",
    title: "Read a vlint finding",
    searchTitle: "vlint rules · Overflow, clipped text, hit targets, and contrast",
    description:
      `Identify what each of the ${VLINT_ENFORCED_FINDINGS.size} vlint findings measures. Trace a selector to its cause, interpret a contrast reading, and record a narrow exception.`,
    path: "/vlint/docs/findings",
    mdPath: "/vlint/docs/findings.md",
  },
  {
    slug: "how-it-works",
    group: "Overview",
    title: "What vlint can see in Chromium",
    searchTitle: "How vlint inspects rendered CSS, hit targets, and pixels",
    description:
      "Follow a browser request through a fixture, then see how vlint measures boxes, clicks, and text contrast, including where the measurements stop.",
    path: "/vlint/docs/how-it-works",
    mdPath: "/vlint/docs/how-it-works.md",
  },
  {
    slug: "how-it-compares",
    group: "Overview",
    title: "Which UI test would catch this?",
    searchTitle: "Visual linting vs. screenshot tests and accessibility checks",
    description:
      "Choose a test for a clipped receipt, a changed logo, or a missing label. Compare vlint, Playwright, Percy, Chromatic, axe-core, and other tools.",
    path: "/vlint/docs/how-it-compares",
    mdPath: "/vlint/docs/how-it-compares.md",
  },
  {
    slug: "setting-up",
    group: "Guides",
    title: "Reproduce a page state in vlint",
    searchTitle: "Configure vlint views, API fixtures, and server requests",
    description:
      "Use vlint.config.mjs to serve a fixture, choose screen sizes, set up an error response, and check the page with and without JavaScript.",
    path: "/vlint/docs/setting-up",
    mdPath: "/vlint/docs/setting-up.md",
  },
  {
    slug: "for-coding-agents",
    group: "Guides",
    title: "Give a coding agent a layout test",
    searchTitle: "How to use vlint with Claude Code, Codex, and other coding agents",
    description:
      "Ask a coding agent to reproduce a layout bug, preserve the wide view, and return a measurement you can repeat. Includes a sample brief.",
    path: "/vlint/docs/for-coding-agents",
    mdPath: "/vlint/docs/for-coding-agents.md",
  },
  {
    slug: "user-journeys",
    group: "Guides",
    title: "Replay a user journey",
    searchTitle: "vlint map and walk · Replay web and native UI tests",
    description:
      "Read a journey before running it. Connect browser and native test commands to the actions, screenshots, and assertions that tell you what passed.",
    path: "/vlint/docs/user-journeys",
    mdPath: "/vlint/docs/user-journeys.md",
  },
  {
    slug: "in-ci",
    group: "Guides",
    title: "Fail a build on a layout bug",
    searchTitle: "Run vlint check in GitHub Actions with Chromium",
    description:
      "Set up a GitHub Actions job for visual linting. Distinguish a CSS failure from an app startup error and keep the evidence for review.",
    path: "/vlint/docs/in-ci",
    mdPath: "/vlint/docs/in-ci.md",
  },
  {
    slug: "recipes",
    group: "Guides",
    title: "Test the states a screenshot misses",
    searchTitle: "vlint recipes · Narrow screens, dark mode, and UI journeys",
    description:
      "Inspect an intermediate width, try a dark theme, replay a journey, and check whether the screenshot in a guide matches the tested screen.",
    path: "/vlint/docs/recipes",
    mdPath: "/vlint/docs/recipes.md",
  },
  {
    slug: "reference",
    group: "Reference",
    title: "vlint commands and exit codes",
    searchTitle: "vlint CLI reference · look, check, snap, diff, map, and walk",
    description:
      "Look up vlint command syntax, view names, flags, and exit codes. Find the difference between inspecting one page and failing a build.",
    path: "/vlint/docs/reference",
    mdPath: "/vlint/docs/reference.md",
  },
] as const satisfies readonly VlintNavItem[];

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
    `- [vlint Visual Linter Overview](${base}/vlint.md): Inspect rendered pages for overflow, clipped labels, covered controls, and text contrast in Chromium.`,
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
    "> Inspect a page in Chromium before you have a screenshot to compare it with. The quickstart reproduces a 36px overflow. For a native app, vlint walk runs the project’s UI tests and keeps their screenshots and logs.",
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
  const paths: string[] = ["/vlint", "/vlint.md", "/vlint/llms.txt"];
  for (const doc of VLINT_NAV_ITEMS) {
    paths.push(doc.path, doc.mdPath);
  }
  return paths;
}
