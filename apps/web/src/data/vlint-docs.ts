// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { VLINT_RELEASE } from "./product";

export interface VlintDocSection {
  readonly bullets?: readonly string[];
  readonly heading: string;
  readonly code?: {
    readonly language: string;
    readonly title?: string;
    readonly body: string;
  };
  readonly id?: string;
  readonly paragraphs: readonly string[];
  readonly table?: {
    readonly headers: readonly string[];
    readonly rows: readonly (readonly string[])[];
  };
}

export interface VlintDocPage {
  readonly lead: string;
  readonly group: "Overview" | "Guides" | "Reference";
  readonly title: string;
  readonly searchTitle: string;
  readonly slug: string;
  readonly description: string;
  readonly mdPath: string;
  readonly sections: readonly VlintDocSection[];
  readonly path: string;
}

export const VLINT_INSTALL = {
  npm: `npm install -D ${VLINT_RELEASE} playwright-core\nnpx playwright-core install chromium\nnpx vlint look http://127.0.0.1:3000/ --at phone`,
  bun: `bun add -d ${VLINT_RELEASE} playwright-core\nbunx playwright-core install chromium\nbunx --no-install vlint look http://127.0.0.1:3000/ --at phone`,
  ci: "- run: npx playwright-core install chromium\n- run: npx vlint check",
} as const;

export const VLINT_FINDINGS_GROUPS = [
  {
    group: "Layout",
    items: [
      { kind: "page-scroll", summary: "The page scrolls sideways past the layout viewport, naming up to three sticking-out elements." },
      { kind: "cut-off", summary: "Text or a control is clipped by overflow: hidden or clip (ignoring deliberate ellipses and line clamps)." },
      { kind: "spill", summary: "Unclipped text overflows past the right, left, or bottom edge of its painted box." },
      { kind: "overlap", summary: "Two pieces of text are painted on top of each other in the same layer." },
      { kind: "off-center", summary: "An icon sits high or low beside its text, or a single-line framed box holds its text off the vertical middle." },
      { kind: "uneven-gutter", summary: "A compact framed bar sits between two painted surfaces with unequal vertical gutters (such as non-collapsing margin + grid padding)." },
      { kind: "edge-sliver", summary: "A full-bleed surface at the bottom of the page stops 2px to 32px short of the document edge, exposing a thin strip of body background." },
      { kind: "band-alignment", summary: "A header or footer breaks the side margins shared by the other page sections." },
      { kind: "floating-footer", summary: "A short page leaves a large gap below its footer." },
      { kind: "detached-heading", summary: "Bottom alignment pushes a heading far below the top of the text beside it." },
      { kind: "sticky-gap", summary: "Scrolling content shows through a gap above a fixed or sticky navigation bar." },
      { kind: "covered", summary: "Something sits over the centre of a control when hit-tested across half-screen scroll steps." },
    ],
  },
  {
    group: "Reading and reaching",
    items: [
      { kind: "contrast", summary: "Text fails WCAG AA contrast (4.5:1 normal, 3:1 large) measured from painted pixels across two page captures." },
      { kind: "small-target", summary: "On touch views, a control is smaller than 24px and another control sits close enough to hit by mistake." },
      { kind: "combobox", summary: "An expanded listbox picker points to a missing, hidden, or inaccessible popup or highlighted option." },
      { kind: "no-name", summary: "A focusable control has no accessible name, or a non-decorative image has no alt attribute." },
    ],
  },
  {
    group: "Content",
    items: [
      { kind: "image", summary: "An image failed to load or is stretched more than 8% off its natural aspect ratio." },
      { kind: "blank", summary: "Nothing is visible on the page: no text, picture, or control." },
      { kind: "document", summary: "Missing title or mobile viewport meta tag, unexpected HTTP status, or HTML served as text/plain." },
      { kind: "error-overlay", summary: "A Vite, Next.js, or webpack dev-server error overlay is visible." },
    ],
  },
  {
    group: "Behaviour",
    items: [
      { kind: "console", summary: "The console logged an error or an uncaught exception fired." },
      { kind: "request", summary: "A request failed or returned 4xx/5xx when the fixture did not ask for that error." },
      { kind: "outside", summary: "A request tried to leave the closed network world with no reply, allow, or block rule." },
      { kind: "load", summary: "The page failed to load due to a network error, timeout, or blocked redirect." },
      { kind: "busy", summary: "Requests stayed open past the settle window or a look exceeded the timeout." },
      { kind: "expect", summary: "An assertion failed or a required selector or text was missing." },
      { kind: "steps", summary: "An interaction or --then script failed or exceeded the timeout." },
    ],
  },
] as const;

export const VLINT_COMPARISON_ROWS: readonly (readonly string[])[] = [
  [
    "vlint (Visual Linter)",
    "No baselines required",
    "DOM geometry, hit-testing, two-picture painted contrast, uneven gutters, full-bleed edge slivers",
    "Closed-world replies, SSR upstreams, storage, cookies, clock",
    "One plain-English sentence per bug + exact px/ratio",
  ],
  [
    "Playwright toHaveScreenshot / Percy / Chromatic / Applitools",
    "Requires approved baseline images",
    "Pixel diffs against previous approved renders",
    "Separate test setup; often flakes across macOS/Linux fonts",
    "Diff image highlighting changed pixels (cannot judge a brand-new page)",
  ],
  [
    "Argos CI / Lost Pixel",
    "Requires baseline snapshots per story/route",
    "CI screenshot diff hosting and review queues",
    "Runs on Storybook or Playwright captures",
    "PR status check with visual diff UI for human approval",
  ],
  [
    "Vision LLMs on screenshots",
    "No baselines",
    "Broad aesthetic feel & hierarchy; CVPR 2026 UI-Lens: 50.04% overflow, 54.14% overlap",
    "None built in; downscales tall pages & misses mid-scroll occlusion",
    "Non-deterministic prose; misses exact WCAG ratios and sub-10px drift",
  ],
  [
    "axe-core",
    "No baselines",
    "ARIA roles, labels, form semantics, CSS-calculable contrast",
    "None; skips gradients, photos, and canvas backgrounds",
    "Accessibility rule violations (does not check layout overflow or alignment)",
  ],
  [
    "renderlint",
    "No baselines",
    "Rendered DOM layout, contrast, width sweeps, copy-length stress",
    "Live URLs without fail-closed network/upstream mocking",
    "Structured rendered-DOM layout findings",
  ],
];

export const VLINT_FAQ_ITEMS = [
  {
    q: "What is a visual linter, and how is it different from visual regression testing?",
    a: "A visual linter measures rendered browser geometry, hit targets, and painted pixel contrast against objective layout and WCAG rules on the very first run without storing baseline screenshots. Traditional visual regression testing (Playwright toHaveScreenshot, Percy, Chromatic, Applitools) only diffs pixels against an approved past screenshot, so it cannot tell whether a brand-new screen is broken and frequently flakes across macOS and Linux font rendering.",
  },
  {
    q: "Why not just pass screenshots to a multimodal vision LLM?",
    a: "Vision models are useful for aesthetic feel and hierarchy, but unreliable for pixel geometry. In UI-Lens (CVPR 2026), nine multimodal models averaged 50.04% accuracy on text overflow (coin-flip odds) and 54.14% on container overlap. Screenshots also crop sideways overflow, downscale tall pages before tokenization, and miss sticky bars covering buttons mid-scroll. vlint measures Chromium's layout tree and painted pixels deterministically, then saves screenshots for human design review.",
  },
  {
    q: "How does vlint avoid false positives on deliberate CSS patterns?",
    a: "Every rule in vlint prefers silence over a guess. vlint ships a twin fixture (tricky.html) covering intentional ellipses, -webkit-line-clamp, horizontal card strips, off-screen drawers, screen-reader-only text, transparent overlays over inputs, wide section breaks, and inset bottom cards. vlint's test suite fails if any rule fires on tricky.html across desktop, phone, dark mode, or scripts-off views.",
  },
  {
    q: "Can vlint catch subtle spacing bugs like doubled gutters or stray bottom body padding?",
    a: "Yes. uneven-gutter flags compact framed bars (such as headers or footer bars) sitting between two painted surfaces with unequal vertical gutters caused by non-collapsing margin and padding across grid or flex boundaries, while edge-sliver flags full-bleed bottom stages that stop 2px to 32px short of the page edge because of stray body padding.",
  },
  {
    q: "How does vlint work with coding agents like Claude Code, Codex, and Antigravity?",
    a: "Install the bundled vlint skill (skills/vlint/SKILL.md). Agents run vlint look <state> --at phone to read one actionable sentence per bug (naming the element, selector, and exact pixels), vlint snap / vlint diff before and after CSS refactors, vlint check in CI, and vlint map / vlint walk to replay full web or native macOS user journeys.",
  },
] as const;

export const VLINT_DOC_PAGES: readonly VlintDocPage[] = [
  {
    slug: "quickstart",
    group: "Overview",
    title: "Visual linter quickstart",
    searchTitle: "vlint Quickstart · Visual linter for coding agents",
    description:
      "Install vlint in one command and lint any live web page in Chromium for CSS layout bugs, uneven gutters, and painted WCAG contrast with zero baselines.",
    path: "/vlint/docs/quickstart",
    mdPath: "/vlint/docs/quickstart.md",
    lead: "Lint a live page of your running web app in headless Chromium with zero configuration and zero baseline screenshots.",
    sections: [
      {
        id: "install",
        heading: "Install and run your first look",
        paragraphs: [
          "Use Node 22.18 or later on macOS or Linux. Start your app on port 3000, or change the address in the last command.",
          "If you installed @hraness/ra, remove it before installing @vaportown/vlint so only one package provides the ra command. Update imports to @vaportown/vlint. You can keep ra.config.ts and ra.journeys.json.",
        ],
        code: {
          language: "bash",
          title: "Zero-config first look",
          body: VLINT_INSTALL.npm,
        },
      },
      {
        id: "what-prints",
        heading: "What vlint look prints",
        paragraphs: [
          "That first command prints every finding as one plain-English sentence naming the element and exact pixel or contrast delta, followed by an accessibility outline, a compact layout sketch, and paths to two saved screenshots (first screen and whole page).",
          "Once you want repeatable coverage across empty, error, overflow, and dark-mode states, add a vlint.config.ts file and run vlint check in CI.",
        ],
      },
    ],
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
    lead: "Every finding is one actionable sentence naming what is wrong, which element, and by how much. Every check prefers silence to a guess.",
    sections: [
      {
        id: "layout",
        heading: "Layout rules",
        paragraphs: [
          "Layout checks inspect Chromium's real post-cascade rectangles, text line boxes, stacking layers, and scroll-stepped hit-testing, catching responsive and CSS cascade failures that unit tests and static CSS linters never see.",
        ],
        bullets: VLINT_FINDINGS_GROUPS[0].items.map(({ kind, summary }) => `${kind}: ${summary}`),
      },
      ...VLINT_FINDINGS_GROUPS.slice(1).map(({ group, items }) => ({
        heading: group,
        paragraphs: [],
        bullets: items.map(({ kind, summary }) => `${kind}: ${summary}`),
      })),
      {
        id: "layout-example",
        heading: "Examples of spacing bugs",
        paragraphs: ["A rule can fire even when every CSS declaration is valid. Check the spacing between rendered boxes."],
      },
      {
        id: "uneven-gutter",
        heading: "How uneven-gutter avoids false alarms",
        paragraphs: [
          "Non-collapsing margins across display: grid, display: flex, or BFC boundaries are one of the most common CSS spacing bugs: a section card sets margin-bottom: 10px, a grid wrapper adds padding-top: 10px, and a footer bar ends up with 20px above and 10px below.",
          "uneven-gutter inspects only outermost visually distinct painted surfaces (ignoring transparent DOM wrappers), skips wide section breaks (> 48px), ignores flush bars (< 4px), ignores gaps containing text or controls, and fires only when a non-collapsing double-source spacing boundary or a 3+ band stack rhythm confirms the asymmetry is unintentional.",
        ],
        code: {
          language: "text",
          title: "Example uneven-gutter and edge-sliver output",
          body: `uneven-gutter  div.sl-footer-bar "Vapor · vaportown © 2026" has uneven vertical gutters: 20px below section.panel and 10px above section.home-showcase-stage (non-collapsing margin and padding add up on the top side).
edge-sliver    Full-bleed section.home-showcase-stage stops 10px short of the bottom of the page, leaving a thin strip of page background below it.`,
        },
      },
      {
        id: "edge-sliver",
        heading: "How edge-sliver works",
        paragraphs: [
          "On full-page looks (not --in), vlint checks whether the bottom-most painted surface spans the full viewport width (left <= 1px and right >= viewportWidth - 1px), is at least 80px tall, has no visible text or controls below it, and leaves a 2px to 32px trailing strip produced by body/root padding or trailing margin. Inset cards with side gutters are untouched.",
        ],
      },
      {
        id: "contrast",
        heading: "Two-picture painted WCAG contrast",
        paragraphs: [
          "CSS-only contrast checkers guess or skip gradients, photos, translucent overlays, and WebGL canvases. vlint captures the page twice (once normally, and once with every text glyph made transparent via an injected stylesheet outside the page's CSP), then computes WCAG AA ratios (4.5:1 normal, 3:1 large) from the actual painted background pixels directly beneath each line of text.",
        ],
      },
      {
        id: "accepting",
        heading: "Accepting deliberate exceptions",
        paragraphs: [
          "When a real finding is an intentional design choice or third-party widget you cannot edit, accept it in vlint.config.ts with a written reason. vlint prints stale accept entries that matched nothing so exceptions never outlive the bug.",
        ],
        code: {
          language: "ts",
          title: "vlint.config.ts accept list",
          body: `accept: [
  { finding: "contrast", match: "hero", why: "Decorative photo hero checked by hand per release." },
  { finding: "console", match: /ResizeObserver loop/u, why: "Third-party chart resize noise." },
]`,
        },
      },
    ],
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
    lead: "vlint combines two halves: a fail-closed network sandbox that makes hard UI states one command away, and a deterministic visual linter that reads Chromium's real render.",
    sections: [
      {
        id: "world",
        heading: "The world: fail-closed network mocking",
        paragraphs: [
          "Every request your page makes is decided in strict priority order: (1) a reply you wrote in replies, (2) a host listed in block, (3) your app's own origin, (4) a host explicitly listed in allow (such as a font CDN), and (5) everything else is stopped and reported as an outside finding.",
          "Even requests that Playwright routing never sees (redirect hops, raw IPs, or WebRTC leaks) are stopped at the Chromium switch level. Run vlint doctor to prove all four escape trials stay blocked.",
        ],
      },
      {
        id: "look",
        heading: "The look: five deterministic browser readings",
        paragraphs: [
          "No vision model participates in vlint check. Every finding comes from Chromium itself:",
        ],
        table: {
          headers: ["Reading", "How vlint measures it", "Finding kinds"],
          rows: [
            ["Boxes", "Layout rectangles for elements, text runs, surfaces, and images against viewport, clips, gutters, and natural dimensions.", "page-scroll, cut-off, spill, overlap, off-center, uneven-gutter, edge-sliver, small-target, image, blank"],
            ["Hit-testing", "elementFromPoint at each control's centre while scrolling in half-screen steps up to 40 screens.", "covered"],
            ["Two pictures", "Normal capture vs transparent-glyph capture to read true painted background RGB behind every line of text.", "contrast"],
            ["Roles & document", "Accessible roles, names, combobox popups, page title, viewport meta, HTTP status, and dev error overlays.", "no-name, combobox, document, error-overlay"],
            ["Console & network", "Every console error, uncaught exception, failed request, and unanswered external host until quiet.", "console, request, outside, load, busy"],
          ],
        },
      },
    ],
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
    lead: "Visual regression tools diff pixels against past baselines. Vision models guess from downscaled pictures. vlint lints rendered geometry and painted contrast on the first run.",
    sections: [
      {
        id: "matrix",
        heading: "Side-by-side comparison",
        paragraphs: [
          "Different UI quality tools solve different problems. Use this matrix to see where deterministic visual linting replaces flaky baselines and where it complements Playwright, axe-core, or human screenshot review.",
        ],
        table: {
          headers: ["Tool", "Baselines", "What it catches", "State & network control", "Output"],
          rows: VLINT_COMPARISON_ROWS,
        },
      },
      {
        id: "vision-models",
        heading: "Why not send screenshots to a vision LLM?",
        paragraphs: [
          "In UI-Lens (CVPR 2026), nine multimodal vision models evaluated on real app screens averaged 50.04% accuracy on text overflow (coin-flip odds) and 54.14% on container overlap. Full-page screenshots are also downscaled before tokenization, hide sideways overflow, and cannot see sticky headers covering buttons mid-scroll.",
          "Use vlint for exact deterministic geometry and contrast findings, and open the saved checkpoint screenshots for aesthetic taste and hierarchy.",
        ],
      },
      {
        id: "baselines",
        heading: "Replacing Playwright toHaveScreenshot, Percy, and Chromatic in CI",
        paragraphs: [
          "Baseline screenshot suites fail whenever Linux CI renders fonts slightly differently from macOS, whenever a copy edit shifts a block by 2px, or whenever a brand-new page ships without a prior approved image. vlint check requires zero stored baselines and exits 0 on clean renders, while vlint snap and vlint diff give you structural diffs in plain English during risky CSS refactors.",
          "See also our deep-dive comparisons on vapor.town: Playwright toHaveScreenshot vs. deterministic visual linting (/compare/playwright-tohavescreenshot-vs-visual-linting) and Applitools, Percy, Chromatic, and Argos CI alternatives (/compare/applitools-percy-chromatic-alternatives).",
        ],
      },
    ],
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
    lead: "Name your app's high-risk visual states once in vlint.config.ts so developers and coding agents can reach empty, overflowing, failed, and dark-mode states in one command.",
    sections: [
      {
        id: "config",
        heading: "Minimal vlint.config.ts",
        paragraphs: [
          "Name states after visual risk (typical, empty, overflowing, failed payment, 80-character username) rather than mirroring every route.",
        ],
        code: {
          language: "ts",
          title: "vlint.config.ts",
          body: `import { defineConfig } from "@vaportown/vlint";

export default defineConfig({
  app: { command: "npm run preview -- --port {port}" },
  views: ["desktop", "phone", "phone.dark"],
  states: {
    home: { url: "/" },
    "projects-empty": {
      url: "/projects",
      world: { replies: { "GET /api/projects": { json: [] } } },
      see: ["No projects yet"],
    },
    "billing-failed": {
      url: "/billing",
      world: { replies: { "GET /api/billing": { status: 503, json: { error: "unavailable" } } } },
      see: ["Billing temporarily unavailable"],
    },
  },
});`,
        },
      },
    ],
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
    lead: "Coding agents can ship seven UI commits an hour, but they cannot feel a broken layout from JSX alone. vlint turns rendered browser geometry into exact sentences an agent can fix in one pass.",
    sections: [
      {
        id: "agent-loop",
        heading: "The agent verification loop",
        paragraphs: [
          "Every finding names the element, selector, and exact measurement so an agent never wastes tokens guessing from a fuzzy full-page PNG.",
        ],
        code: {
          language: "bash",
          title: "Agent UI edit loop",
          body: `# 1. Capture structural baseline before a risky CSS refactor
npx vlint snap

# 2. Edit CSS/components, then inspect exact structural deltas and new findings
npx vlint diff

# 3. Inspect one state closely across phone + desktop
npx vlint look checkout --at phone,desktop

# 4. Gate before opening a PR (exit 0 = clean across every state and view)
npx vlint check`,
        },
      },
    ],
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
    lead: "Passing assertions can still produce a screen that is hard to use. vlint.journeys.json gives agents a map of key user flows and one command to replay each flow and inspect its checkpoint images.",
    sections: [
      {
        id: "map-and-walk",
        heading: "Mapping and replaying a journey",
        paragraphs: [
          "Put vlint.journeys.json in your repository root. Each journey records the user's goal, starting fixture, ordered actions, expected results, checkpoint image names, and source file paths.",
          "Use vlint map --summary to find journeys that share a command and steps without a screenshot. A cancellation can have a testable outcome even when the screen stays the same.",
          "In a trusted checkout, run vlint walk --all to replay every journey. Journeys with the same command and working directory can share a run. Check the result and expected images for each journey.",
          "For web journeys, vlint walk runs vlint check or a Playwright journey script. For native macOS apps, vlint walk invokes your Swift UI test runner, verifies exit status and declared checkpoint PNGs, and saves walk.json and replay.log.",
        ],
        code: {
          language: "bash",
          title: "Discover and replay a journey",
          body: `npx vlint map --summary
npx vlint walk checkout-recovery
# Run the whole map in a trusted checkout
npx vlint walk --all`,
        },
      },
    ],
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
    lead: "Run deterministic visual linting in GitHub Actions without storing, syncing, or re-approving baseline screenshots across operating systems.",
    sections: [
      {
        id: "github-actions",
        heading: "GitHub Actions step",
        paragraphs: [
          "vlint check starts your built app on an ephemeral loopback port, runs every state across every configured view in a fail-closed Chromium instance, prints a compact report grouped by state, and exits 1 if any unaccepted finding occurs.",
        ],
        code: {
          language: "yaml",
          title: ".github/workflows/visual-lint.yml",
          body: `jobs:
  visual-lint:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm run build
      - run: npx playwright-core install chromium
      - run: npx vlint check`,
        },
      },
    ],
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
    lead: "Worked recipes for the highest-leverage visual linting and user-journey patterns.",
    sections: [
      {
        id: "map-and-replay-a-user-journey",
        heading: "Map and replay a user journey",
        paragraphs: [
          "Add a root vlint.journeys.json that names each key flow, its synthetic starting fixture, a common path plus a meaningful recovery step, its replay command, and the checkpoint screenshots an agent should inspect in order.",
        ],
        code: {
          language: "json",
          title: "vlint.journeys.json",
          body: `{
  "journeys": {
    "checkout-recovery": {
      "goal": "Recover cleanly when a card declines and complete checkout with a backup card.",
      "fixture": "checkout-declined",
      "command": "node scripts/checkout-journey.mjs",
      "checkpoints": ["01-declined-banner.png", "02-backup-card.png", "03-receipt.png"],
      "sources": ["src/routes/CheckoutPage.tsx", "src/styles/checkout.css"]
    }
  }
}`,
        },
      },
      {
        id: "product-examples-in-a-guide-or-tour",
        heading: "Verify published guide screenshots against captures",
        paragraphs: [
          "When a product guide embeds a screenshot captured from a native app or live preview, keep the capture metadata alongside the asset so CI confirms the published PNG bytes match the latest verified capture and never drift out of date.",
        ],
      },
    ],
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
    lead: "Every CLI command, flag, and exit code supported by vlint.",
    sections: [
      {
        id: "commands",
        heading: "Commands",
        paragraphs: ["Run vlint through your project package runner (npx vlint or bunx --no-install vlint)."],
        table: {
          headers: ["Command", "Purpose"],
          rows: [
            ["vlint look <url|state> [--at phone,desktop] [--in selector] [--then code] [--json]", "Inspect one page or named state, printing findings, outline, layout sketch, and saved PNG paths."],
            ["vlint check [--json]", "Run every named state across every configured view; exit 0 when clean, 1 on findings."],
            ["vlint snap / vlint diff", "Record structural element positions, sizes, outline, and findings before an edit, then diff after."],
            ["vlint states", "List named states and views defined in vlint.config.ts."],
            ["vlint map [journey] [--json]", "Print the user journey map from vlint.journeys.json without launching a browser."],
            ["vlint walk <journey> [--json]", "Replay a web or native user journey and keep its checkpoint screenshots and logs."],
            ["vlint doctor", "Verify Chromium launch policy and prove all four closed-world escape trials stay blocked."],
          ],
        },
      },
      {
        id: "exit-codes",
        heading: "Exit codes",
        paragraphs: [
          "Exit 0: clean look or check. Exit 1: one or more unaccepted findings. Exit 2: invalid CLI arguments or config. Exit 3: app failed to start or browser could not run.",
        ],
      },
    ],
  },
];

export function getVlintDocBySlug(slug: string): VlintDocPage | undefined {
  const clean = slug.replace(/^\/+|\/+$/g, "");
  if (!clean) return VLINT_DOC_PAGES[0];
  // Map legacy README slugs cleanly so old github.io/vlint/docs/* redirects never 404
  const aliases: Record<string, string> = {
    "what-it-finds": "findings",
    "when-to-use-it": "how-it-compares",
    "design-decisions": "how-it-works",
    "verification": "findings",
    "skill": "for-coding-agents",
    "from-direct": "setting-up",
  };
  const resolved = aliases[clean] ?? clean;
  return VLINT_DOC_PAGES.find((doc) => doc.slug === resolved);
}

export function getAdjacentVlintDocs(slug: string): {
  readonly prev: VlintDocPage | undefined;
  readonly next: VlintDocPage | undefined;
} {
  const idx = VLINT_DOC_PAGES.findIndex((doc) => doc.slug === slug);
  return {
    prev: idx > 0 ? VLINT_DOC_PAGES[idx - 1] : undefined,
    next: idx >= 0 && idx < VLINT_DOC_PAGES.length - 1 ? VLINT_DOC_PAGES[idx + 1] : undefined,
  };
}

export function renderVlintDocMarkdown(doc: VlintDocPage, origin: string): string {
  const base = origin.replace(/\/+$/, "");
  const lines: string[] = [
    `# ${doc.title}`,
    "",
    `> ${doc.description}`,
    "",
    `- Canonical URL: ${base}${doc.path}`,
    `- Markdown URL: ${base}${doc.mdPath}`,
    `- vlint Hub: ${base}/vlint`,
    `- vlint LLM Index: ${base}/vlint/llms.txt`,
    "",
    "---",
    "",
    doc.lead,
    "",
  ];

  for (const section of doc.sections) {
    lines.push(`## ${section.heading}`, "");
    for (const p of section.paragraphs) lines.push(p, "");
    if (section.bullets) {
      for (const b of section.bullets) lines.push(`- ${b}`);
      lines.push("");
    }
    if (section.code) {
      lines.push(`\`\`\`${section.code.language}`, section.code.body, "```", "");
    }
    if (section.table) {
      lines.push(`| ${section.table.headers.join(" | ")} |`);
      lines.push(`| ${section.table.headers.map(() => "---").join(" | ")} |`);
      for (const row of section.table.rows) {
        lines.push(`| ${row.join(" | ")} |`);
      }
      lines.push("");
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}

export { vlintLlmsSection, vlintSitemapPaths, renderVlintStandaloneLlmsTxt } from "./vlint-nav";
