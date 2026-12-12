// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { VLINT_RELEASE } from "../product";
import { Link } from "@tanstack/react-router";
import { CodeBlock } from "../../components/CodeBlock";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
  TufteScrollTable,
} from "../../components/blog/TuftePrimitives";
import type { BlogPostDocument, BlogPostMeta } from "./types";

const CODE_FIRST_LOOK = `# Install vlint and run a zero-config visual lint against any running URL
npm install -D ${VLINT_RELEASE} playwright-core
npx playwright-core install chromium
npx vlint look http://127.0.0.1:4173/ --at desktop,phone

# Example output (one actionable sentence per bug, zero baseline screenshots):
#   uneven-gutter  div.sl-footer-bar "Vapor · vaportown © 2026" has uneven vertical gutters:
#                  20px below section.panel and 10px above section.home-showcase-stage
#                  (non-collapsing margin and padding add up on the top side).
#   edge-sliver    Full-bleed section.home-showcase-stage stops 10px short of the bottom
#                  of the page, leaving a thin strip of page background below it.`;

const CODE_GUTTER_BUG = `/* Before: why a 10px design token turned into 20px above and 10px below */
.panel { margin: 0 var(--gutter) var(--gutter); }          /* 10px bottom margin */

.sl-footer-wrap[data-world] {
  display: grid;                                            /* grid blocks margin collapse! */
  grid-template: auto clamp(440px, 76vh, 780px) / minmax(0, 1fr);
}
.sl-footer-wrap[data-world] .sl-footer-content {
  padding: var(--gutter);                                   /* +10px top padding = 20px total above! */
}

/* After: exact 10px above (.panel margin-bottom) and 10px below (.sl-footer-content padding-bottom) */
.sl-footer-wrap[data-world] .sl-footer-content {
  padding: 0 var(--gutter) var(--gutter);
}`;

const CODE_VLINT_CONFIG = `import { defineConfig } from "@vaportown/vlint";

export default defineConfig({
  app: { command: "npm run preview -- --port {port}" },
  views: ["desktop", "phone", "phone.dark"],
  states: {
    home: { url: "/" },
    "billing-empty": {
      url: "/account",
      world: { replies: { "GET /api/billing": { json: { plan: null, invoices: [] } } } },
      see: ["No invoices yet"],
    },
    "quota-overflow": {
      url: "/tools/token-pricing",
      world: { clock: "2026-12-08T23:55:00Z" },
    },
  },
});`;

const CODE_AGENT_WORKFLOW = `# 1. Snapshot structural positions & outline before a CSS refactor
npx vlint snap

# 2. Make edits, then inspect exact structural deltas and newly introduced findings
npx vlint diff

# 3. Gate every PR in GitHub Actions without storing or approving PNG baselines
npx vlint check`;

interface ComparisonRow {
  readonly fontFlake: string;
  readonly approach: string;
  readonly baselines: string;
  readonly bestFor: string;
  readonly firstRunBugs: string;
  readonly examples: string;
}

const VISUAL_TESTING_ROWS: readonly ComparisonRow[] = [
  {
    approach: "Deterministic visual linter",
    examples: "vlint (MIT)",
    baselines: "None",
    firstRunBugs: "Yes: checks layout, gutter, sliver, hit-test, and painted WCAG rules",
    fontFlake: "Zero (measures real layout geometry & painted pixels)",
    bestFor: "PR CI gates, coding agent loops, catching overflow, clipping, uneven gutters, and contrast",
  },
  {
    approach: "Screenshot diffing",
    examples: "Playwright toHaveScreenshot, Percy, Chromatic, Applitools, Argos CI, Lost Pixel",
    baselines: "Approved PNG per route & view",
    firstRunBugs: "No: only flags diffs against a prior approved image",
    fontFlake: "High across macOS CoreText vs Linux FreeType rasterizers",
    bestFor: "Design-system component libraries with human review queues and locked visual specs",
  },
  {
    approach: "Multimodal vision LLMs",
    examples: "GPT-4o / Claude / Gemini on full-page screenshots",
    baselines: "None",
    firstRunBugs: "Unreliable (CVPR 2026 UI-Lens: 50.04% overflow, 54.14% overlap)",
    fontFlake: "Non-deterministic across runs; downscales tall pages",
    bestFor: "Subjective design critique, visual hierarchy, illustration polish, and copy tone",
  },
  {
    approach: "Static & DOM a11y linters",
    examples: "axe-core, Stylelint, ESLint jsx-a11y",
    baselines: "None",
    firstRunBugs: "ARIA roles & static CSS only (skips gradients, photos, cascade overflow)",
    fontFlake: "Zero",
    bestFor: "Semantic accessibility rules, form labels, and CSS syntax hygiene",
  },
];

const VISUAL_LINTING_MARKDOWN_BODY = `A passing unit test and a green Playwright E2E suite can still ship a broken screen. Yesterday, while polishing the landing page of **vapor.town**, two real layout bugs slipped past TypeScript, Vite, and our existing navigation checks:

1. A stray \`body { padding-bottom: 10px }\` left a **10px light strip** underneath a full-bleed dark 3D ocean canvas at the very bottom of the page.
2. Moving the dark footer bar above that 3D stage introduced a **20px gap above the bar and a 10px gap below it**, because the final \`.panel\` card's \`margin-bottom: 10px\` did not collapse into the \`padding-top: 10px\` inside a \`display: grid\` footer wrapper.

Every human looking at the screenshot spotted both bugs in half a second. Neither bug tripped a unit test, a TypeScript check, or a traditional accessibility audit. And when we shipped a subtle range slider in the same PR, Linux Chrome's default light user-agent colors turned an unreadable grey value (\`2.92:1\` contrast) into a failure that never appeared on macOS.

This is the gap **visual linting** closes. Unlike screenshot-based visual regression testing (Playwright \`toHaveScreenshot\`, Percy, Chromatic, Applitools, Argos CI, or Lost Pixel) and unlike passing screenshots to vision LLMs, **vlint** ([vapor.town/vlint](https://vapor.town/vlint)) renders your real web app in headless Chromium and measures layout geometry, hit targets, vertical gutters, full-bleed edges, and painted pixels deterministically on the very first run, with zero baseline images.

> **Note (vlint):** Open-source (MIT) visual linter now at [vapor.town/vlint](https://vapor.town/vlint), with every guide mirrored as Markdown and indexed at [/vlint/llms.txt](https://vapor.town/vlint/llms.txt).

## Why screenshot diffing and vision models break down for coding agents

When coding agents open multiple UI pull requests an hour, existing visual testing workflows fail in two opposite ways:

- **Pixel-diff visual regression testing tests change, not correctness.** Tools such as Playwright \`toHaveScreenshot\`, Percy, Chromatic, Applitools, Argos CI, and Lost Pixel compare a new PNG against an approved baseline PNG. On a brand-new screen or freshly redesigned layout, there is no prior baseline to diff against, so a clipped button, a 20px doubled gutter, or pale text ships straight into the new baseline. Even on existing pages, differences between macOS CoreText and Linux FreeType font hinting produce noisy 1px diffs that train teams to click "Approve all."
- **Vision LLMs guess poorly at pixel geometry.** In [UI-Lens (CVPR 2026)](https://openaccess.thecvf.com/content/CVPR2026/papers/Xiang_UI-Lens_Assessing_General_MLLMs_Potential_to_Automate_UI_Display_Quality_CVPR_2026_paper.pdf), nine multimodal models evaluated on real commercial app screens averaged **50.04% accuracy on text overflow** (indistinguishable from a coin flip) and **54.14% on container overlap**. Full-page screenshots are also downscaled before vision tokenization, crop sideways scroll overflow past the viewport, and cannot reveal whether a sticky header covers a button halfway down a scrolled page.

## Comparing visual testing approaches

| Approach | Representative tools | Baselines needed | Catches first-run bugs? | Cross-OS font flake | Best for |
| --- | --- | --- | --- | --- | --- |
| Deterministic visual linter | vlint (MIT) | None | Yes: layout, gutter, sliver, hit-test & painted WCAG rules | Zero (measures layout tree & painted pixels) | PR CI gates, coding agent loops, overflow, clipping, uneven gutters, contrast |
| Screenshot diffing | Playwright toHaveScreenshot, Percy, Chromatic, Applitools, Argos CI, Lost Pixel | Approved PNG per route & view | No: only diffs against prior approved image | High across macOS CoreText vs Linux FreeType | Design-system component libraries with human review queues |
| Multimodal vision LLMs | GPT-4o / Claude / Gemini on screenshots | None | Unreliable (UI-Lens CVPR 2026: 50.04% overflow, 54.14% overlap) | Non-deterministic; downscales tall pages | Subjective hierarchy, illustration feel, and copy tone |
| Static & DOM a11y linters | axe-core, Stylelint, eslint-plugin-jsx-a11y | None | ARIA & static CSS only (skips gradients, photos, cascade overflow) | Zero | Semantic accessibility roles and CSS syntax hygiene |

## How vlint lints rendered Chromium output in five readings

\`vlint\` has two halves: **the world** (a fail-closed network sandbox that mocks browser replies, SSR upstreams, storage, cookies, and clocks, flagging any unexpected external request as \`outside\`) and **the look** (a deterministic visual linter that runs zero AI models).

1. **Layout boxes & text runs:** Compares Chromium's real post-cascade rectangles against the layout viewport, clipping ancestors, sibling text runs, icon glyphs, and natural image dimensions (\`page-scroll\`, \`cut-off\`, \`spill\`, \`overlap\`, \`off-center\`, \`uneven-gutter\`, \`edge-sliver\`, \`small-target\`, \`image\`, \`blank\`).
2. **Scroll-stepped hit-testing:** Scrolls down the page in half-screen increments and calls \`elementFromPoint\` at the centre of every interactive control (\`covered\`), while ignoring open popovers, dialogs, and controls that scroll clear of a sticky bar.
3. **Two-picture painted WCAG contrast:** Captures the page normally, then injects a CSP-bypassing stylesheet making every text glyph transparent and captures it a second time. Comparing the true painted RGB pixels directly beneath each line of text computes exact WCAG AA contrast (4.5:1 normal, 3:1 large) over gradients, photos, translucent scrims, and WebGL canvases where CSS-only checkers have to guess.
4. **Accessible outline & document metadata:** Checks focusable names, \`alt\` text, expanded combobox popups, \`<title>\`, mobile viewport meta, HTTP status, and Vite/Next.js/webpack dev error overlays (\`no-name\`, \`combobox\`, \`document\`, \`error-overlay\`).
5. **Console & closed-world network:** Waits until requests settle and reports uncaught errors, unexpected 4xx/5xx responses, and unmocked external origins (\`console\`, \`request\`, \`outside\`, \`load\`, \`busy\`).

## Designing uneven-gutter and edge-sliver with zero false positives

The hardest part of visual linting is not detecting bugs; it is **staying completely quiet on valid designs**. A single false alarm sends a coding agent off to break a page that was right. In \`vlint\`, every rule must pass two tests: it must fire on a planted bug in \`broken.html\` (or a dedicated fixture), and it must stay 100% silent across all deliberate tricky patterns in \`tricky.html\` and across all 18 pages of \`vlint\`'s own documentation site.

### Catching doubled non-collapsing gutters (\`uneven-gutter\`)

In CSS, adjacent block margins normally collapse (\`10px\` + \`10px\` = \`10px\`). The moment you wrap a footer or section in \`display: grid\` or \`display: flex\`, margin collapsing stops: \`margin-bottom: 10px\` on the card above plus \`padding-top: 10px\` on the wrapper inside the grid adds up to **20px above** and **10px below**.

\`\`\`css
${CODE_GUTTER_BUG}
\`\`\`

To catch that bug without flagging intentional asymmetric editorial whitespace, \`uneven-gutter\` enforces five strict guards:

1. **Outermost painted surfaces only:** Descends through transparent wrappers (\`<main>\`, \`<footer>\`) and compares only visually distinct surfaces whose background differs from the page canvas (Euclidean RGB delta >= 12), has a background image, has top+bottom borders, or is a \`<canvas>\`/\`<img>\`/\`<video>\`.
2. **Compact sandwiched bar:** Only inspects framed horizontal bars (\`28px..120px\` tall) sitting directly between a painted surface above and a painted surface below with at least 50% horizontal overlap and zero text/controls inside either gap.
3. **Gutter-sized range:** Both gaps must lie in \`4px..48px\`, leaving flush docking (\`< 4px\`) and wide section breaks (\`> 48px\`) untouched.
4. **Visible asymmetry:** Difference must be at least \`4px\` and the larger-to-smaller ratio at least \`1.35x\`.
5. **Root-cause corroboration:** Fires only when either two distinct CSS sources add spacing across the larger-gap boundary (e.g., \`margin-bottom\` above plus \`padding-top\` or \`row-gap\` below) **or** the smaller gap matches an established stack rhythm of three or more equal gutters on the page.

### Catching stray full-bleed edge slivers (\`edge-sliver\`)

An inset card with \`10px\` side gutters naturally wants \`10px\` of breathing room below it; that is valid design, never a bug. A **full-bleed** surface (\`left <= 1px\` and \`right >= viewportWidth - 1px\`, at least \`80px\` tall) stopping \`2px..32px\` short of the bottom of the document because of \`body { padding-bottom: 10px }\` is almost always an accidental gutter leak. \`edge-sliver\` verifies there is no text or control beneath the full-bleed surface and confirms the trailing sliver comes from padding or margin before reporting it.

## Running vlint locally, in CI, and inside coding agent loops

\`\`\`bash
${CODE_FIRST_LOOK}
\`\`\`

For multi-state coverage across desktop, phone, and dark mode without touching live external APIs, add a \`vlint.config.ts\` file:

\`\`\`ts
${CODE_VLINT_CONFIG}
\`\`\`

During a risky CSS or design-token refactor, pair \`vlint snap\` and \`vlint diff\` to see in plain English which elements moved, resized, appeared, or introduced new findings, then gate the pull request with \`vlint check\`:

\`\`\`bash
${CODE_AGENT_WORKFLOW}
\`\`\`

Read the full documentation, the finding rules, and the coding-agent skill at [vapor.town/vlint](https://vapor.town/vlint) (or fetch the Markdown index at [vapor.town/vlint/llms.txt](https://vapor.town/vlint/llms.txt)). For tool-by-tool breakdowns, see [Playwright toHaveScreenshot vs. visual linting](https://vapor.town/compare/playwright-tohavescreenshot-vs-visual-linting) and [Applitools, Percy, Chromatic, and Argos CI alternatives](https://vapor.town/compare/applitools-percy-chromatic-alternatives).
`;

const META: BlogPostMeta = {
  slug: "visual-linting-without-screenshots",
  title: "Visual linting without screenshots: catching CSS bugs in Chromium",
  dek: "Playwright screenshot diffs flake across fonts and miss first-run bugs. How vlint lints rendered Chromium geometry and painted pixels directly.",
  category: "Visual linting",
  publishedAt: "2026-12-08",
  readingMinutes: 12,
  indexable: true,
  headings: [
    { id: "two-real-bugs", label: "Two real bugs that slipped past tests" },
    { id: "why-screenshots-and-vlms-fail", label: "Why screenshot diffs and vision models fall short" },
    { id: "tool-comparison", label: "Comparing visual testing approaches" },
    { id: "five-readings", label: "Inside vlint's five deterministic Chromium readings" },
    { id: "uneven-gutter-and-edge-sliver", label: "Designing uneven-gutter & edge-sliver with zero false positives" },
    { id: "agent-and-ci-loop", label: "Running vlint in local dev, CI, and coding agent loops" },
  ],
  highlights: [
    "Why non-collapsing margin + grid padding doubled our footer gutter from 10px to 20px, and how vlint's uneven-gutter and edge-sliver rules catch both automatically.",
    "Why pixel-diff tools (toHaveScreenshot, Percy, Chromatic, Applitools) cannot verify first-run screens and why vision LLMs averaged 50.04% on text overflow in CVPR 2026 UI-Lens.",
    "How vlint combines a fail-closed Chromium network sandbox with zero-baseline layout, hit-test, and two-picture painted WCAG contrast checks.",
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "AI editorial review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-08",
  },
};

function GutterGeometryDiagram() {
  return (
    <figure
      style={{
        margin: "24px 0",
        padding: "18px 20px",
        borderRadius: "var(--radius)",
        border: "1px solid var(--rule)",
        background: "var(--surface-sub)",
      }}
    >
      <svg
        viewBox="0 0 760 218"
        width="100%"
        role="img"
        aria-label="Diagram comparing a doubled 20px top gutter against a 10px bottom gutter around a dark footer bar, versus balanced 10px gutters after removing redundant top padding."
        style={{ display: "block", height: "auto" }}
      >
        {/* Left: Bug (20px above / 10px below) */}
        <text x="16" y="20" fill="currentColor" fontSize="12" fontWeight="700" fontFamily="var(--font-mono)">
          BEFORE · uneven-gutter (20px vs 10px)
        </text>
        <rect x="16" y="32" width="340" height="170" rx="10" fill="#c7c7c5" />
        <rect x="28" y="42" width="316" height="44" rx="8" fill="#ececeb" stroke="#b2b2ae" />
        <text x="42" y="68" fill="#181818" fontSize="11.5" fontFamily="var(--font-mono)">
          section.panel (margin-bottom: 10px)
        </text>
        {/* 20px red callout */}
        <rect x="28" y="86" width="316" height="20" fill="rgba(232, 93, 42, 0.24)" />
        <text x="186" y="100" textAnchor="middle" fill="#9c2f0c" fontSize="10.5" fontWeight="700" fontFamily="var(--font-mono)">
          10px margin + 10px grid padding = 20px
        </text>
        <rect x="28" y="106" width="316" height="34" rx="8" fill="#141414" />
        <text x="42" y="127" fill="#f2f2f0" fontSize="11.5" fontFamily="var(--font-mono)">
          .sl-footer-bar
        </text>
        {/* 10px bottom gap */}
        <rect x="28" y="140" width="316" height="10" fill="rgba(56, 189, 248, 0.28)" />
        <text x="336" y="149" textAnchor="end" fill="#0b4f6c" fontSize="9.5" fontWeight="700" fontFamily="var(--font-mono)">
          10px
        </text>
        <rect x="16" y="150" width="340" height="52" rx="4" fill="#0c1624" />
        <text x="32" y="180" fill="#cbd5e1" fontSize="11.5" fontFamily="var(--font-mono)">
          section.home-showcase-stage (full-bleed)
        </text>

        {/* Right: Fixed (10px above / 10px below) */}
        <text x="404" y="20" fill="currentColor" fontSize="12" fontWeight="700" fontFamily="var(--font-mono)">
          AFTER · balanced (10px / 10px)
        </text>
        <rect x="404" y="32" width="340" height="170" rx="10" fill="#c7c7c5" />
        <rect x="416" y="42" width="316" height="44" rx="8" fill="#ececeb" stroke="#b2b2ae" />
        <text x="430" y="68" fill="#181818" fontSize="11.5" fontFamily="var(--font-mono)">
          section.panel (margin-bottom: 10px)
        </text>
        <rect x="416" y="86" width="316" height="10" fill="rgba(16, 185, 129, 0.28)" />
        <text x="724" y="95" textAnchor="end" fill="#065f46" fontSize="9.5" fontWeight="700" fontFamily="var(--font-mono)">
          10px
        </text>
        <rect x="416" y="96" width="316" height="34" rx="8" fill="#141414" />
        <text x="430" y="117" fill="#f2f2f0" fontSize="11.5" fontFamily="var(--font-mono)">
          .sl-footer-bar (padding-top: 0)
        </text>
        <rect x="416" y="130" width="316" height="10" fill="rgba(16, 185, 129, 0.28)" />
        <text x="724" y="139" textAnchor="end" fill="#065f46" fontSize="9.5" fontWeight="700" fontFamily="var(--font-mono)">
          10px
        </text>
        <rect x="404" y="140" width="340" height="62" rx="4" fill="#0c1624" />
        <text x="420" y="176" fill="#cbd5e1" fontSize="11.5" fontFamily="var(--font-mono)">
          section.home-showcase-stage (flush bottom)
        </text>
      </svg>
      <figcaption style={{ marginTop: 10, fontSize: 12.5, color: "var(--muted)" }}>
        CSS grid containers establish a new formatting context, preventing the final{" "}
        <code>.panel</code> bottom margin (10px) from collapsing into{" "}
        <code>.sl-footer-content</code> top padding (10px). <code>vlint</code>&apos;s{" "}
        <code>uneven-gutter</code> rule detects the resulting 20px vs 10px asymmetry and
        identifies the double-source boundary.
      </figcaption>
    </figure>
  );
}

export const POST_VISUAL_LINTING: BlogPostDocument = {
  ...META,
  markdownBody: VISUAL_LINTING_MARKDOWN_BODY,
  renderBody: () => (
    <>
      <ProseWithNote
        note={
          <MarginNote id="note-ra-home" term="vlint" number={1}>
            Open-source (MIT) visual linter now at{" "}
            <Link to="/vlint">vapor.town/vlint</Link>, with every guide mirrored as Markdown
            and indexed at <a href="/vlint/llms.txt">/vlint/llms.txt</a>.
          </MarginNote>
        }
      >
        <p>
          A passing unit test and a green Playwright E2E suite can still ship a visibly
          broken screen. While polishing the 3D seaside footer on{" "}
          <strong>vapor.town</strong> with{" "}
          <MarginTerm noteId="note-ra-home" number={1}>
            vlint
          </MarginTerm>
          , two subtle CSS layout regressions slipped past TypeScript, Vite, and our
          functional assertions: a stray{" "}
          <code>body &#123; padding-bottom: 10px &#125;</code> left a 10px grey strip
          underneath a full-bleed dark ocean canvas, and moving the footer bar above
          that stage produced a <strong>20px gap above</strong> the bar and a{" "}
          <strong>10px gap below</strong> it.
        </p>
      </ProseWithNote>

      <p>
        Every human looking at the rendered page spotted both defects in half a second.
        Neither defect tripped a unit test, a static CSS linter, or a traditional DOM
        accessibility audit. And in the very same pull request, Linux Chrome&apos;s
        default light user-agent palette on an <code>&lt;input type=&quot;range&quot;&gt;</code>{" "}
        dropped contrast to <code>2.92:1</code> on CI while looking clean on macOS.
      </p>

      <TakeawayCard title="Core idea: lint rendered geometry, not stored PNGs">
        Visual regression testing tools diff pixels against a past approved screenshot,
        so they cannot judge a brand-new UI and flake across OS font rasterizers.{" "}
        <strong>Visual linting</strong> measures Chromium&apos;s actual post-cascade
        boxes, hit targets, vertical gutters, and painted pixels directly against
        objective rules, catching layout and contrast bugs on the very first run with
        zero baselines.
      </TakeawayCard>

      <SectionHeading id="two-real-bugs">
        1. Two real bugs that slipped past tests
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-margin-collapse" term="Margin collapsing & BFC" number={2}>
            Vertical margins collapse between adjacent block siblings, but grid items,
            flex items, and padding boundaries establish independent boxes whose
            spacing adds instead of merging.
          </MarginNote>
        }
      >
        <p>
          Both spacing bugs on our own homepage shared the same root cause: CSS rules
          that look completely reasonable in isolation collide once the cascade runs in a
          real browser. Inside <code>&lt;main&gt;</code>, every <code>.panel</code> card
          sets <code>margin-bottom: var(--gutter)</code> (10px). When we flipped{" "}
          <code>footer.sl-footer-wrap[data-world]</code> to <code>display: grid</code>{" "}
          and gave <code>.sl-footer-content</code> <code>padding: var(--gutter)</code>,
          the grid container stopped{" "}
          <MarginTerm noteId="note-margin-collapse" number={2}>
            margin collapsing
          </MarginTerm>
          , doubling the top gap to 20px while leaving the bottom gap at 10px.
        </p>
      </ProseWithNote>

      <GutterGeometryDiagram />

      <CodeBlock
        code={CODE_GUTTER_BUG}
        lang="css"
        title="Non-collapsing margin + grid padding doubled the gutter above the footer bar"
      />

      <SectionHeading id="why-screenshots-and-vlms-fail">
        2. Why screenshot diffs and vision models fall short
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-ui-lens" term="UI-Lens (CVPR 2026)" number={3}>
            Benchmarked nine multimodal models across real commercial screens: 50.04%
            mean accuracy on text overflow and 54.14% on container overlap.
          </MarginNote>
        }
      >
        <p>
          Teams usually reach for one of two tools when UI regressions slip into
          production: <strong>screenshot-diff visual regression testing</strong>{" "}
          (Playwright <code>toHaveScreenshot</code>, Percy, Chromatic, Applitools,
          Argos CI, Lost Pixel) or <strong>sending screenshots to a vision LLM</strong>{" "}
          (measured in{" "}
          <MarginTerm noteId="note-ui-lens" number={3}>
            UI-Lens
          </MarginTerm>
          ). Both break down fast when coding agents ship multiple UI pull requests an
          hour.
        </p>
      </ProseWithNote>

      <ul>
        <li>
          <strong>Screenshot diffing tests change, not correctness.</strong> On a
          brand-new screen or layout rewrite, there is no prior approved baseline, so a
          clipped button, a 20px doubled gutter, or pale text becomes the new baseline.
          Across existing screens, macOS CoreText vs Linux FreeType anti-aliasing
          produces noisy pixel diffs that train engineers to rubber-stamp approvals.
        </li>
        <li>
          <strong>Vision models are weak at fine-grained pixel geometry.</strong> In{" "}
          <a
            href="https://openaccess.thecvf.com/content/CVPR2026/papers/Xiang_UI-Lens_Assessing_General_MLLMs_Potential_to_Automate_UI_Display_Quality_CVPR_2026_paper.pdf"
            target="_blank"
            rel="noreferrer"
          >
            UI-Lens (CVPR 2026)
          </a>
          , nine multimodal models averaged <strong>50.04% on text overflow</strong>{" "}
          (coin-flip odds) and <strong>54.14% on container overlap</strong>. Vision
          tokenizers downscale tall pages, crop sideways overflow past the viewport,
          and cannot see a sticky bar covering a button mid-scroll.
        </li>
      </ul>

      <SectionHeading id="tool-comparison">
        3. Comparing visual testing approaches
      </SectionHeading>

      <TufteScrollTable>
        <table className="vb-table">
          <caption>
            Visual linting vs screenshot diffing, multimodal vision models, and static
            DOM accessibility linters.
          </caption>
          <thead>
            <tr>
              <th>Approach</th>
              <th>Examples</th>
              <th>Baselines</th>
              <th>First-run bugs</th>
              <th>Cross-OS flake</th>
              <th>Best for</th>
            </tr>
          </thead>
          <tbody>
            {VISUAL_TESTING_ROWS.map((row) => (
              <tr key={row.approach}>
                <td>
                  <strong>{row.approach}</strong>
                </td>
                <td>{row.examples}</td>
                <td>{row.baselines}</td>
                <td>{row.firstRunBugs}</td>
                <td>{row.fontFlake}</td>
                <td>{row.bestFor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TufteScrollTable>

      <SectionHeading id="five-readings">
        4. Inside vlint&apos;s five deterministic Chromium readings
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-two-picture" term="Two-picture contrast" number={4}>
            CSS-only checkers skip gradients, images, and WebGL canvases. Painting the
            page a second time with transparent glyphs recovers the exact background
            RGB behind every character.
          </MarginNote>
        }
      >
        <p>
          <Link to="/vlint">vlint</Link> splits visual QA into two deterministic halves: a{" "}
          <strong>fail-closed network world</strong> (replaying browser replies, SSR
          upstreams, cookies, storage, and frozen clocks per state while flagging any
          leaked host as <code>outside</code>) and a <strong>five-reading visual linter</strong>{" "}
          (including{" "}
          <MarginTerm noteId="note-two-picture" number={4}>
            two-picture contrast
          </MarginTerm>
          ) running inside headless Chromium with zero AI models:
        </p>
      </ProseWithNote>

      <ol>
        <li>
          <strong>Rendered boxes &amp; text runs:</strong> Checks Chromium&apos;s real
          post-cascade rects against viewport edges, clipping containers, sibling line
          boxes, icon glyphs, vertical gutters, and natural image aspect ratios (
          <code>page-scroll</code>, <code>cut-off</code>, <code>spill</code>,{" "}
          <code>overlap</code>, <code>off-center</code>, <code>uneven-gutter</code>,{" "}
          <code>edge-sliver</code>, <code>small-target</code>, <code>image</code>,{" "}
          <code>blank</code>).
        </li>
        <li>
          <strong>Scroll-stepped hit-testing:</strong> Scrolls in half-screen steps up
          to 40 screens and verifies <code>elementFromPoint</code> at each
          control&apos;s centre (<code>covered</code>), ignoring open dialogs/popovers
          and controls that scroll clear of a sticky bar.
        </li>
        <li>
          <strong>Two-picture painted WCAG contrast:</strong> Photographs the page
          once normally and once with every text glyph made transparent via a
          CSP-bypassing stylesheet, then measures WCAG AA ratios (4.5:1 normal, 3:1
          large) against the true painted pixels behind each line, working accurately
          over gradients, photos, translucent overlays, and WebGL canvases.
        </li>
        <li>
          <strong>Accessibility outline &amp; document hygiene:</strong> Verifies
          accessible names, <code>alt</code> attributes, expanded combobox popups,
          page title, mobile viewport meta, HTTP status, and Vite/Next.js/webpack dev
          overlays.
        </li>
        <li>
          <strong>Console &amp; network settle:</strong> Reports uncaught errors,
          unexpected 4xx/5xx responses, and unmocked external hosts until the page goes
          quiet.
        </li>
      </ol>

      <SectionHeading id="uneven-gutter-and-edge-sliver">
        5. Designing uneven-gutter &amp; edge-sliver with zero false positives
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-tricky-fixture" term="Zero-false-positive gate" number={5}>
            Every rule in vlint is tested against both planted regressions in broken.html
            and intentional edge cases in tricky.html plus all 18 pages of vlint&apos;s
            own documentation site.
          </MarginNote>
        }
      >
        <p>
          A visual linter lives or dies on precision. One noisy false alarm sends a
          coding agent to break a page that was right. In <code>vlint</code>, every new rule
          must fire on a planted case in <code>broken.html</code> (or its own fixture)
          and pass our{" "}
          <MarginTerm noteId="note-tricky-fixture" number={5}>
            zero-false-positive gate
          </MarginTerm>{" "}
          on <code>tricky.html</code> (which packs deliberate ellipses, line clamps,
          scrollers, off-screen drawers, wide section breaks, and inset bottom cards),
          plus all 18 pages of <code>vlint</code>&apos;s own documentation site.
        </p>
      </ProseWithNote>

      <ul>
        <li>
          <strong>
            <code>uneven-gutter</code>
          </strong>{" "}
          walks only outermost painted surface bands whose background differs from the
          page canvas (descending through transparent wrappers like{" "}
          <code>&lt;main&gt;</code> and <code>&lt;footer&gt;</code>). It checks only
          compact framed horizontal bars (<code>28px..120px</code> tall) sandwiched
          between two painted surfaces with gutter-sized empty gaps (
          <code>4px..48px</code>), asymmetry <code>&gt;= 4px</code> and{" "}
          <code>&gt;= 1.35×</code>, <em>and</em> corroborates either a non-collapsing
          double-source spacing boundary (margin + padding or grid gap) or an
          established stack rhythm of three or more equal gutters. Wide editorial
          section breaks (<code>&gt; 48px</code>) and intentional single-source margins
          stay silent.
        </li>
        <li>
          <strong>
            <code>edge-sliver</code>
          </strong>{" "}
          inspects only full-page looks where the bottom-most painted surface spans the
          full viewport width (<code>left &lt;= 1px</code> and{" "}
          <code>right &gt;= viewportWidth - 1px</code>, height{" "}
          <code>&gt;= 80px</code>), has no visible text or controls below it, and stops{" "}
          <code>2px..32px</code> short of the document bottom because of stray{" "}
          <code>body</code> padding or trailing margin. Inset cards with side gutters
          are never flagged.
        </li>
      </ul>

      <SectionHeading id="agent-and-ci-loop">
        6. Running vlint in local dev, CI, and coding agent loops
      </SectionHeading>

      <p>
        Start with zero configuration against any running local server, then lock in
        named visual-risk states in <code>vlint.config.ts</code> and run{" "}
        <code>vlint check</code> in GitHub Actions without storing a single baseline PNG:
      </p>

      <CodeBlock
        code={CODE_FIRST_LOOK}
        lang="bash"
        title="Lint any local URL in Chromium with zero baselines"
      />

      <CodeBlock
        code={CODE_VLINT_CONFIG}
        lang="ts"
        title="Name high-risk empty, error, and overflow states in vlint.config.ts"
      />

      <CodeBlock
        code={CODE_AGENT_WORKFLOW}
        lang="bash"
        title="Structural snap/diff for CSS refactors and baseline-free CI"
      />

      <p>
        Explore the lint rules, worked recipes, and the coding-agent skill on the{" "}
        <Link to="/vlint">vlint documentation hub</Link>, or inspect the source on{" "}
        <a href="https://github.com/vaportown/vlint" target="_blank" rel="noreferrer">
          GitHub
        </a>
        .
      </p>
    </>
  ),
};
