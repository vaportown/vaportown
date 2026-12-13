// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { VLINT_RELEASE } from "./product";
import { VLINT_NAV_ITEMS, resolveVlintDocSlug, type VlintNavItem } from "./vlint-nav";

export const VLINT_OVERVIEW = {
  title: "Visual linting for web UI without baseline screenshots",
  description: "Find clipped labels, overlapping controls, and low contrast on a new page. vlint measures the rendered layout and painted pixels in Chromium.",
} as const;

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

export interface VlintDocPage extends VlintNavItem {
  readonly lead: string;
  readonly sections: readonly VlintDocSection[];
}

// Serialize the same data that the release parser reads in the site check.
export const VLINT_SAMPLE_PROJECT = {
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
};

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
      { kind: "image", summary: "An image failed to load, or object-fit: fill stretched it more than 8% from its natural aspect ratio. The stretch check skips SVG URLs and needs both content dimensions to exceed 24px." },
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
    "On balanced single-screen tests in UI-Lens (CVPR 2026), nine models averaged 50.04% accuracy on text overflow and 54.14% on container overlap.",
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
    a: "A screenshot can show the visual hierarchy and miss a button covered halfway through a scroll. On the balanced single-screen tests in UI-Lens (CVPR 2026), nine models averaged 50.04% accuracy on text overflow and 54.14% on container overlap. vlint measures boxes and painted pixels in Chromium and saves screenshots for design review.",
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

const GUIDES: readonly Pick<VlintDocPage, "slug" | "lead" | "sections">[] = [
  {
    slug: "quickstart",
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
          "vlint look prints findings, an outline, a layout sketch, and paths to the screenshots. When more than ten contrast findings share the same color pair and threshold, the text report counts the rest. Use --json for the full list. Pictures and contrast checks cover the first 12,000 pixels of a tall page.",
          "Once you want repeatable coverage across empty, error, overflow, and dark-mode states, add a vlint.config.ts file and run vlint check in CI.",
        ],
      },
    ],
  },
  {
    slug: "findings",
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
          "vlint compares two pictures of the page, one with text and one with transparent glyphs. It samples the painted background under the text and checks the contrast ratio against 4.5:1 for normal text and 3:1 for large text. This check covers the first 12,000 pixels.",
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
    lead: "Set up the responses for a page, then inspect its layout, painted pixels, and click targets in Chromium.",
    sections: [
      {
        id: "world",
        heading: "How vlint routes requests",
        paragraphs: [
          "For a local run, vlint checks an HTTP request it routes against your replies first, then block rules, the app origin, and allow rules, in that order. If no rule matches an external request, vlint reports an outside finding.",
          "On a deployment, the app answers its own requests unless a block rule matches. A local reply for the app cannot stand in for that response. Run vlint doctor to test the browser and request rules on your machine.",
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
            ["Two pictures", "Compare a normal capture with a capture that hides text to sample its background in the first 12,000 pixels.", "contrast"],
            ["Roles & document", "Accessible roles, names, combobox popups, page title, viewport meta, HTTP status, and dev error overlays.", "no-name, combobox, document, error-overlay"],
            ["Console & network", "Every console error, uncaught exception, failed request, and unanswered external host until quiet.", "console, request, outside, load, busy"],
          ],
        },
      },
    ],
  },
  {
    slug: "how-it-compares",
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
          "On the balanced single-screen tests in UI-Lens (CVPR 2026), nine models averaged 50.04% accuracy on text overflow and 54.14% on container overlap. For a layout bug, compare the text bounds to the edges of its container in Chromium. A screenshot can crop the overflow.",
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
    lead: "Name your app's high-risk visual states once in vlint.config.ts so developers and coding agents can reach empty, overflowing, failed, and dark-mode states in one command.",
    sections: [
      {
        id: "config",
        heading: "Minimal vlint.config.ts",
        paragraphs: [
          "This example expects npm run preview to accept --port. Build the app first. Replace the routes, requests, and expected labels with values from your app.",
        ],
        code: {
          language: "ts",
          title: "vlint.config.ts",
          body: `import { defineConfig } from "@vaportown/vlint";

export default defineConfig(${JSON.stringify(VLINT_SAMPLE_PROJECT, null, 2)});`,
        },
      },
    ],
  },
  {
    slug: "for-coding-agents",
    lead: "Ask your coding agent to compare a page before and after a CSS edit. vlint reports layout changes and new findings for each named state.",
    sections: [
      {
        id: "agent-loop",
        heading: "The agent verification loop",
        paragraphs: [
          "The package includes an agent skill at skills/vlint/SKILL.md. Read it from the installed package before editing the page.",
          "Start with the named states in the setup guide. Run vlint states to check that projects-empty is listed. Build the app before each measurement if your preview serves a build directory.",
        ],
        code: {
          language: "bash",
          title: "Agent UI edit loop",
          body: `# 1. Confirm the states and take a snapshot before editing CSS
npx vlint states
npx vlint snap

# 2. Edit CSS/components, then inspect exact structural deltas and new findings
npx vlint diff

# 3. Inspect one state closely across phone + desktop
npx vlint look projects-empty --at phone,desktop

# 4. Fail CI on unaccepted findings
npx vlint check`,
        },
      },
    ],
  },
  {
    slug: "user-journeys",
    lead: "Passing assertions can still produce a screen that is hard to use. vlint.journeys.json gives agents a map of key user flows and one command to replay each flow and inspect its checkpoint images.",
    sections: [
      {
        id: "map-and-walk",
        heading: "Mapping and replaying a journey",
        paragraphs: [
          "Put vlint.journeys.json in your repository root. Each journey records the user's goal, starting fixture, ordered actions, expected results, checkpoint image names, and source file paths.",
          "Use the checkout-recovery example in Recipes, or substitute a journey from your own vlint.journeys.json. Run the map command and read the program it names before you replay it.",
          "Use vlint map --summary to find journeys that share a command and steps without a screenshot. A cancellation can have a testable outcome even when the screen stays the same.",
          "In a trusted checkout, run vlint walk --all to replay every journey. Journeys with the same command and working directory can share a run. Check the result and expected images for each journey.",
          "The walk command runs the program listed in the map. Your test runner controls the browser or native app and writes the screenshots to VLINT_WALK_DIR. vlint checks the exit status and looks for nonempty files at the declared paths. It saves walk.json and replay.log.",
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
    lead: "Run deterministic visual linting in GitHub Actions without storing, syncing, or re-approving baseline screenshots across operating systems.",
    sections: [
      {
        id: "github-actions",
        heading: "GitHub Actions step",
        paragraphs: [
          "Name the states and views in vlint.config.ts. With the preview command from the setup guide, vlint check starts the app on a loopback port and exits 1 for unaccepted findings. When you supply a deployment with --url, check the report for skipped local fixtures.",
        ],
        code: {
          language: "yaml",
          title: ".github/workflows/visual-lint.yml",
          body: `on: [pull_request]
jobs:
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
    lead: "Check a failed checkout and the path back to a receipt with three screenshots.",
    sections: [
      {
        id: "map-and-replay-a-user-journey",
        heading: "Map and replay a user journey",
        paragraphs: [
          "Save this example as vlint.journeys.json at the project root. Use a test checkout with a declined payment and a backup card. Replace the three source paths with files in your repository and point run at your test script. That script must write each named image into VLINT_WALK_DIR.",
        ],
        code: {
          language: "json",
          title: "vlint.journeys.json",
          body: `{
  "version": 1,
  "journeys": {
    "checkout-recovery": {
      "title": "Recover from a declined card",
      "start": "checkout-declined",
      "steps": [
        { "action": "Submit the test card", "expect": "The decline banner appears", "image": "01-declined.png" },
        { "action": "Choose the backup card", "expect": "The selection changes", "image": "02-backup.png" },
        { "action": "Pay with the backup card", "expect": "The receipt appears", "image": "03-receipt.png" }
      ],
      "run": ["node", "scripts/checkout-journey.mjs"],
      "sources": ["src/routes/CheckoutPage.tsx", "src/styles/checkout.css", "scripts/checkout-journey.mjs"]
    }
  }
}`,
        },
      },
      {
        id: "product-examples-in-a-guide-or-tour",
        heading: "Check the map before replay",
        paragraphs: [
          "Run npx vlint map checkout-recovery --summary first. Expect one journey, three steps, and three distinct images. This reads the map without running your script. Inspect the command and test data before using npx vlint walk checkout-recovery. Open the files in the reported evidence directory and compare each screen with its expected result.",
        ],
      },
    ],
  },
  {
    slug: "reference",
    lead: "Use vlint look to investigate a page and vlint check to fail CI on unaccepted findings.",
    sections: [
      {
        id: "commands",
        heading: "Commands",
        paragraphs: ["Run npx vlint --help for the full flag list. Use --url for a running app, --config for a project file, --jobs to choose concurrency, and --json for machine-readable results. Use --allow only for an external host you intend to reach."],
        table: {
          headers: ["Command", "Purpose"],
          rows: [
            ["vlint look <url|state> [--at phone,desktop] [--in selector]", "Inspect an address, path, or named state. Use --full for the full outline and --then to run trusted Playwright code."],
            ["vlint states", "List the states and views defined in the project."],
            ["vlint check [state…]", "Check the selected states or all named states across their views."],
            ["vlint snap [state…]", "Record the layout and findings for named states before an edit."],
            ["vlint diff [state…]", "Compare the edited page with the saved snapshot."],
            ["vlint map [journey…] [--summary]", "Read the journey map or count its steps and images without starting a replay."],
            ["vlint walk <journey…> | --all", "Run selected journeys or the whole map once per distinct command and directory."],
            ["vlint doctor", "Check the browser launch and network policy tests."],
          ],
        },
      },
      {
        id: "exit-codes",
        heading: "Exit codes",
        paragraphs: [
          "A completed vlint look exits 0 even when it finds problems. For a CI gate, use vlint check. It exits 1 for unaccepted findings. A failed replay or a missing or empty checkpoint makes vlint walk exit 1. Invalid arguments or configuration give exit 2. An app or browser startup error gives exit 3.",
        ],
      },
    ],
  },
];

export const VLINT_DOC_PAGES: readonly VlintDocPage[] = GUIDES.map((guide) => {
  const nav = VLINT_NAV_ITEMS.find((item) => item.slug === guide.slug);
  if (!nav) throw new Error("Missing vlint navigation for " + guide.slug);
  return { ...nav, ...guide };
});

export function getVlintDocBySlug(slug: string): VlintDocPage | undefined {
  const resolved = resolveVlintDocSlug(slug);
  return VLINT_DOC_PAGES.find((doc) => doc.slug === resolved);
}

export function vlintHeadingIds(doc: VlintDocPage) {
  return new Map(doc.sections.flatMap(({ heading, id }) => id ? [[heading, id] as const] : []));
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
  return [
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
    renderVlintDocSections(doc),
  ].join("\n");
}

export function renderVlintDocSections(doc: VlintDocPage): string {
  const lines: string[] = [];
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
        const cells = row.map((text, column) => {
          const value = text.replaceAll("|", "\\|");
          return section.id === "commands" && column === 0 ? "`" + value + "`" : value;
        });
        lines.push(`| ${cells.join(" | ")} |`);
      }
      lines.push("");
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}

export { vlintLlmsSection, vlintSitemapPaths, renderVlintStandaloneLlmsTxt } from "./vlint-nav";
