// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { Link } from "@tanstack/react-router";
import { CodeBlock } from "../../components/CodeBlock";
import { DarkModeContrastFigure } from "../../components/blog/DarkModeContrastFigures";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
  TufteScrollTable,
} from "../../components/blog/TuftePrimitives";
import type { BlogFaqItem, BlogPostDocument, BlogPostMeta } from "./types";

const CODE_BROKEN_SVG = `/* Broken: hardcoded light-mode ink turns invisible on charcoal dark themes */
<svg viewBox="0 0 760 220" role="img" aria-label="State machine diagram">
  <rect x="0" y="0" width="760" height="220" fill="var(--paper)" />
  <text x="20" y="34" fill="#141414" fontSize="12">
    WaitForExit (dRGB 7.3 on #191916 charcoal)
  </text>
</svg>

/* Fixed: semantic --vb-* tokens resolve through CSS light-dark() across all 10 modes */
<svg viewBox="0 0 760 220" role="img" aria-label="State machine diagram">
  <rect x="0" y="0" width="760" height="220" fill="var(--paper)" />
  <text x="20" y="34" fill="var(--vb-ink)" fontSize="12">
    WaitForExit (WCAG 13.60:1 and APCA -93.7 Lc on Paper dark)
  </text>
</svg>`;

const CODE_BARE_SCREENSHOT_TRAP = `/* Why a bare-screenshot text-hiding stylesheet misses dark mode SVG <text> */
/* Incomplete: hides HTML text, leaves SVG <text fill="#141414"> painted */
* {
  color: transparent !important;
  -webkit-text-fill-color: transparent !important;
}

/* Complete: hides SVG text and tspan fills without erasing container rects */
svg text, svg tspan {
  fill: transparent !important;
  stroke: transparent !important;
}`;

const CODE_TOKEN_GATE = `/* Dark mode color palette tokens evaluated across 5 palettes x 2 polarities in ~2 ms */
:root[data-theme][data-palette="catppuccin"] {
  --paper: light-dark(#eff1f5, #242538);
  --ok: light-dark(#267217, #a6e3a1);
}

.vb-page {
  --vb-teal-ink: var(--ok);
  /* 13% CSS color-mix() drops Catppuccin light --ok to 4.44:1 WCAG and +59.9 Lc APCA (fail) */
  /* 10% CSS color-mix() restores 4.63:1 WCAG AA and +62.5 Lc APCA (pass) */
  --vb-tint-teal: color-mix(in srgb, var(--ok) 10%, var(--paper));
}`;

const CODE_RA_THEME_VIEWS = `// vlint.config.ts: built-in scheme + attrs theme views (vaportown/vlint#41)
import { defineConfig } from "@vaportown/vlint";

export default defineConfig({
  views: [
    "desktop",
    {
      name: "desktop.catppuccin-dark",
      width: 1440,
      height: 900,
      scheme: "dark",
      attrs: { "data-theme": "dark", "data-palette": "catppuccin" },
    },
    {
      name: "phone.dark",
      width: 390,
      height: 844,
      scheme: "dark",
      attrs: { "data-theme": "dark", "data-palette": "paper" },
    },
  ],
});`;

const CODE_RUN_GATE = `# 1. Run the zero-browser 10-mode token and hardcoded-literal gate (~2 ms)
node --import tsx --test tests/pbt/theme-contrast-pbt.test.ts

# 2. Pair it with Chromium rendered geometry, SVG fill, and painted contrast checks
npm run build
npx vlint check --url http://127.0.0.1:4173`;

interface ApproachComparisonRow {
  readonly approach: string;
  readonly runtime: string;
  readonly multiPaletteCoverage: string;
  readonly catchesInvisibleSvg: string;
  readonly betterThanTokenGateAt: string;
}

const APPROACH_ROWS: readonly ApproachComparisonRow[] = [
  {
    approach: "Build-time CSS token evaluator",
    runtime: "~2 ms (zero browser)",
    multiPaletteCoverage: "All 5 palettes x 2 polarities (110 pairs per PR)",
    catchesInvisibleSvg:
      "Yes: evaluates CSS light-dark(), color-mix(), and bans raw hex/rgba literals",
    betterThanTokenGateAt: "Baseline",
  },
  {
    approach: "Deterministic Chromium linter (vlint)",
    runtime: "3 to 15 s in Chromium",
    multiPaletteCoverage: "Built-in scheme + attrs views (data-theme, data-palette)",
    catchesInvisibleSvg:
      "Yes (vaportown/vlint#41): handles dRGB < 12 fallback and SVG text/tspan fills",
    betterThanTokenGateAt:
      "Gradients, photos, WebGL canvases, translucent overlays, and cascade bugs",
  },
  {
    approach: "Playwright accessibility testing (axe-core)",
    runtime: "1 to 4 s in browser",
    multiPaletteCoverage: "Single active theme unless looped per palette and scheme",
    catchesInvisibleSvg:
      "Partial: marks SVG graphics and layered color-mix() backgrounds incomplete",
    betterThanTokenGateAt:
      "ARIA semantics, landmark hierarchy, form labels, and keyboard focus order",
  },
  {
    approach: "Playwright visual regression testing (toHaveScreenshot, Percy)",
    runtime: "10 to 45 s per suite",
    multiPaletteCoverage: "Requires approved baseline PNGs per palette and polarity",
    catchesInvisibleSvg:
      "No: approves broken dark text whenever it enters the initial baseline",
    betterThanTokenGateAt:
      "Catching unintended visual drift in locked component libraries",
  },
];

const FAQS: readonly BlogFaqItem[] = [
  {
    question: "How do you check and test color contrast for accessibility in dark mode?",
    answer:
      "Pair two complementary checks: run a build-time CSS token evaluator in Node (~2 ms) that resolves CSS light-dark() and color-mix() across every palette and polarity against WCAG 2.1 and 2.2 (4.5:1 normal text) plus APCA Lc, and run a rendered Chromium visual linter such as vlint across dark scheme and data-palette views to verify painted pixels over gradients, translucent layers, and SVG elements.",
  },
  {
    question: "What is the minimum WCAG 2.1 and 2.2 contrast ratio for normal text?",
    answer:
      "WCAG 2.1 and WCAG 2.2 Success Criterion 1.4.3 require a minimum contrast ratio of 4.5:1 for normal text and 3:1 for large text (18 pt regular or 14 pt bold), while AAA requires 7:1 for normal text and 4.5:1 for large text. These ratios apply identically to light and dark themes, though dark mode UI design benefits from pairing 4.5:1 with APCA Lc because WCAG over-scores dim mid-tones on dark backgrounds.",
  },
  {
    question: "What is the APCA contrast algorithm, and how does APCA compare to WCAG?",
    answer:
      "APCA (Accessible Perceptual Contrast Algorithm, W3 0.0.98G-4g, developed by Andrew Somers for the W3C WCAG 3 working draft) computes polarity-aware lightness contrast (Lc) using distinct curves for dark-on-light (+Lc) and light-on-dark (-Lc). Unlike WCAG 2.1 and 2.2, which treat both polarities symmetrically, APCA catches dim dark-mode pairs that pass WCAG AA: #888888 on #000000 scores 5.92:1 in WCAG AA yet drops to -38.6 Lc in APCA, below the 60 Lc content text target.",
  },
  {
    question: "Why does axe-core miss dark mode contrast bugs in Playwright accessibility testing?",
    answer:
      "axe-core evaluates computed HTML color against ancestor backgrounds in the DOM. It does not measure inline SVG <text fill> contrast against painted shapes, often returns incomplete results over CSS color-mix() blends or stacked translucent cards, and only inspects whichever color scheme is active when the Playwright test runs. Hardcoded dark SVG fills slip through unless you add explicit dark-mode SVG and token checks.",
  },
  {
    question: "How do you build a dark mode color palette with CSS light-dark() and color-mix()?",
    answer:
      "Set color-scheme: light dark on :root[data-theme], declare each surface and ink token once with light-dark(lightHex, darkHex), and derive soft tinted fills with color-mix(in srgb, var(--accent) 10%, var(--paper)). Keep tint mix percentages low enough (10% rather than 13% on Catppuccin light) so semantic ink tokens stay above 4.5:1 WCAG and 60 Lc APCA across every palette.",
  },
  {
    question: "How do you fix dark mode SVG text contrast issues?",
    answer:
      "Replace literal fill='#141414' and rgba(20, 20, 20, ...) attributes on SVG <text>, <tspan>, and <line> nodes with semantic CSS custom properties such as fill='var(--vb-ink)', fill='var(--vb-muted)', and stroke='var(--vb-hairline)'. Then add a unit test that scans SVG and component files to reject hardcoded light-mode hex and dark-rgba literals in CI.",
  },
];

const DARK_MODE_CONTRAST_MARKDOWN = `Switching a developer site to dark mode should not turn technical diagrams into blank charcoal rectangles. After shipping five adaptive palettes on **vapor.town**, a dark mode accessibility audit uncovered an invisible defect inside our engineering figures: SVG labels pinned to \`fill="#141414"\` sitting on a \`#191916\` dark surface.

To a reader in dark mode, the text vanished. The WCAG 2.1 and 2.2 contrast ratio was **1.05:1**, the APCA W3 0.0.98G-4g contrast score was **0.0 Lc**, and the Euclidean sRGB distance between ink and surface was **7.3**. Yet our Playwright accessibility testing and browser visual checks stayed green.

That miss exposed three structural blind spots across pixel-diff scanners, DOM-only \`axe-core\` rules, and single-theme visual regression testing, plus a polarity flaw in relying on WCAG 2.1 and 2.2 alone for dark mode UI design. Fixing the defect led us to upgrade [vlint](https://vapor.town/vlint) in [vaportown/vlint#41](https://github.com/vaportown/vlint/pull/41), pair it with a **2 ms zero-browser CSS token evaluator**, and publish our interactive [Dark Mode Color Palette, WCAG 2.2, and APCA Contrast Checker](https://vapor.town/tools/theme-contrast-checker).

## The production bug: invisible dark mode SVG labels on charcoal

Our early Tufte figures targeted a single warm-paper background (\`#f3f2ee\`), where literal charcoal ink (\`#141414\`) delivers **16.45:1** WCAG contrast and **+97.3 Lc** APCA contrast. Once \`vapor-foundation.css\` introduced \`color-scheme: light dark\` and five selectable palettes (Paper, Catppuccin, Gruvbox, Rose Pine, and Tokyo Night), card surfaces switched to \`#191916\` and \`#23221f\` in dark mode while hardcoded dark mode SVG attributes stayed pinned to \`#141414\`.

\`\`\`tsx
${CODE_BROKEN_SVG}
\`\`\`

Why did both DOM accessibility audits and painted Chromium checks miss a 1.05:1 contrast failure? Three failure modes lined up at once.

## Three blind spots in pixel-diff scanners, axe-core, and Playwright suites

### 1. The \`delta < 12\` invisible-text bailout

Two-picture painted contrast scanners photograph a page twice: once normally, and a second time after hiding text so the background pixels underneath each glyph become visible. To separate text strokes from subpixel anti-aliasing jitter, the pixel differ ignores any coordinate whose Euclidean RGB distance between the two screenshots falls below a noise floor, commonly **12** in 8-bit sRGB channels.

That guard creates a perverse failure mode: **the worse a contrast bug gets, the more likely it disappears from the diff**. For \`#141414\` (RGB \`20, 20, 20\`) over \`#191916\` (RGB \`25, 25, 22\`), the Euclidean pixel delta is \`sqrt(5^2 + 5^2 + 2^2) = 7.35\`. Because \`7.35 < 12\`, every pixel of the glyph falls inside the noise floor. The scanner concludes no text painted inside the bounding box and reports zero findings.

Fixing a two-picture scanner requires a **computed-style fallback**: when a visible text run yields zero differing pixels above the noise threshold, composite its computed foreground color against the sampled bare-screenshot background and report the 1.05:1 failure directly.

### 2. SVG \`fill\` versus HTML \`color\` (and why \`axe-core\` skips SVG diagrams)

Even on a lighter charcoal panel such as Paper dark (\`#23221f\`, where \`dRGB = 23.3\`), two common browser tools still miss hardcoded SVG ink:

- **Painted bare-screenshot scanners:** A text-hiding stylesheet that only sets \`color: transparent !important\` hides HTML text while leaving inline SVG \`<text fill="#141414">\` painted. Both captures contain the dark characters, so the pixel diff drops to **0.0**.
- **\`axe-core\` in Playwright accessibility testing:** DOM-only color-contrast rules evaluate HTML \`color\` against ancestor CSS \`background-color\`. They do not score SVG \`<text fill>\` labels against sibling \`<rect>\` fills, and they frequently emit \`incomplete\` status over layered \`CSS color-mix()\` surfaces or translucent cards.
- **Playwright visual regression testing (\`toHaveScreenshot\`):** Screenshot diffing detects change relative to a stored PNG, not readability. When a new dark-mode diagram ships with \`#141414\` on \`#191916\`, the broken dark image becomes the approved baseline.

\`\`\`css
${CODE_BARE_SCREENSHOT_TRAP}
\`\`\`

### 3. Single-polarity CI coverage across ten theme modes

Running Chromium visual lint in default light mode covers one of ten shipped theme states. Even adding \`phone.dark\` tests two of ten states across five palettes (Paper, Catppuccin, Gruvbox, Rose Pine, and Tokyo Night).

In [vaportown/vlint#41](https://github.com/vaportown/vlint/pull/41), \`vlint\` ships all three fixes directly in Chromium: near-zero-contrast \`delta < 12\` computed-style detection, SVG \`<text>\` and \`<tspan>\` \`fill\` measurement during bare-screenshot capture, and built-in \`scheme\` and \`attrs\` theme views so any \`data-theme\` + \`data-palette\` + \`prefers-color-scheme\` combination runs in CI without custom harness glue.

\`\`\`ts
${CODE_RA_THEME_VIEWS}
\`\`\`

## Why WCAG 2.1 and 2.2 mis-score dark mode compared to APCA contrast

Catching invisible text is only half the problem. Even when a color contrast checker measures exact foreground and background RGB values, **WCAG 2.1 and 2.2 contrast ratios systematically over-score dark mode**.

WCAG 2.1 and WCAG 2.2 Success Criterion 1.4.3 require a **4.5:1 contrast ratio for normal text** (3:1 for large text, 7:1 for AAA), computed as \`(L1 + 0.05) / (L2 + 0.05)\`. Because the formula is symmetric, swapping foreground and background returns the exact same ratio, and the fixed \`0.05\` flare offset inflates scores near black.

Human vision does not perceive light-on-dark and dark-on-light symmetrically. **APCA (Accessible Perceptual Contrast Algorithm, W3 0.0.98G-4g)**, developed by Andrew Somers for the W3C WCAG 3 working draft, scores dark text on light backgrounds as positive \`+Lc\` and light text on dark backgrounds as negative \`-Lc\` using distinct power curves (\`0.56/0.57\` versus \`0.65/0.62\`) and a dark-end soft clamp (\`blkThrs = 0.022\`).

Three measured pairs show the gap between APCA vs WCAG:

- **Mid-grey \`#888888\` on \`#ffffff\` (light):** WCAG 2.1 and 2.2 report **3.54:1** (fails 4.5:1 AA normal text), while APCA reports **+63.1 Lc** (passes 60 Lc content text).
- **Mid-grey \`#888888\` on \`#000000\` (dark):** WCAG 2.1 and 2.2 jump to **5.92:1** (passes 4.5:1 AA normal text), while APCA drops to **-38.6 Lc** (fails both 60 Lc body text and 45 Lc large UI labels).
- **Vapor's 10-mode token audit (110 pairs across 5 palettes x 2 polarities):** Every single pair passes WCAG 2.1 and 2.2 AA (\`>= 4.5:1\`, tightest pair **4.63:1** on Catppuccin light \`--ok\` over 10% tint). Scored with APCA W3 0.0.98G-4g, **19 of 110 pairs fall below 60 Lc, and all 19 are in dark mode** (0 in light mode). Paper dark \`--vb-muted\` on \`--paper\` scores **7.52:1** (WCAG AAA) yet measures **-58.3 Lc**, while Paper dark \`--vb-rust-ink\` on 10% rust tint scores **4.94:1** WCAG AA yet **-44.3 Lc** in APCA.

## Designing a dark mode color palette across the Catppuccin 13% versus 10% boundary

Multi-palette bugs rarely look like \`#000\` on \`#000\`. They appear when a shared \`CSS color-mix()\` ratio crosses the 4.5:1 boundary in one secondary palette.

On **vapor.town**, editorial tint surfaces mix a percentage of each semantic accent into \`--paper\` via \`color-mix(in srgb, var(--ok) 10%, var(--paper))\`. At a **13%** mix, Catppuccin light \`--ok\` (\`#267217\`) drops to **4.44:1** WCAG and **+59.9 Lc** APCA, failing both gates while Paper, Gruvbox, Rose Pine, and Tokyo Night stay above 4.8:1. Lowering the mix from 13% to **10%** restores Catppuccin light to **4.63:1** WCAG 2.2 AA and **+62.5 Lc** APCA across every palette.

\`\`\`css
${CODE_TOKEN_GATE}
\`\`\`

## Closing the gap in 2 ms before Chromium boots

Zero-browser CSS token evaluation, rendered Chromium linting in \`vlint\`, DOM-only \`axe-core\` audits, and Playwright visual regression testing solve different layers of dark mode accessibility:

| Approach | Runtime | Multi-palette coverage | Catches invisible dark SVG? | Better than build-time token gating at |
| --- | --- | --- | --- | --- |
| **Build-time CSS token evaluator** | ~2 ms (zero browser) | All 5 palettes x 2 polarities (110 pairs per PR) | Yes: evaluates CSS \`light-dark()\`, \`color-mix()\`, and bans raw hex/rgba literals | Baseline |
| **Deterministic Chromium linter (vlint)** | 3 to 15 s in Chromium | Built-in \`scheme\` + \`attrs\` views (\`data-theme\`, \`data-palette\`) | Yes (\`vaportown/vlint#41\`): handles \`dRGB < 12\` fallback and SVG \`text\`/\`tspan\` fills | Gradients, photos, WebGL canvases, translucent overlays, and cascade bugs |
| **Playwright accessibility testing (axe-core)** | 1 to 4 s in browser | Single active theme unless looped per palette and scheme | Partial: marks SVG graphics and layered \`color-mix()\` backgrounds incomplete | ARIA semantics, landmark hierarchy, form labels, and keyboard focus order |
| **Playwright visual regression testing (toHaveScreenshot, Percy)** | 10 to 45 s per suite | Requires approved baseline PNGs per palette and polarity | No: approves broken dark text whenever it enters the initial baseline | Catching unintended visual drift in locked component libraries |

In our repository, the zero-browser gate runs two checks inside \`node --test\` in under 4 milliseconds total:

1. **Resolve every \`CSS light-dark()\` and \`CSS color-mix(in srgb, ...)\` token across all 10 theme modes**, compositing semi-transparent fills over \`--paper\` and asserting WCAG 2.1 and 2.2 AA (\`>= 4.5:1\`) and APCA floors across every semantic ink-on-surface pair.
2. **Forbid hardcoded light-mode hex and dark-rgba literals** inside themed figure and tool components so no pull request can reintroduce \`fill="#141414"\` or \`rgba(20, 20, 20, ...)\`.

\`\`\`bash
${CODE_RUN_GATE}
\`\`\`

Paste your own \`:root\`, \`[data-theme]\`, and \`[data-palette]\` CSS into the interactive [Dark Mode Color Palette, WCAG 2.2, and APCA Contrast Checker](/tools/theme-contrast-checker) to audit every palette and polarity live in your browser and copy a zero-dependency \`node --test\` file into your CI pipeline. Pair it with [vlint](/vlint) for rendered Chromium geometry, SVG fill, and painted pixel verification.

## Frequently asked questions

${FAQS.map((f) => `### ${f.question}\n\n${f.answer}`).join("\n\n")}
`;

const META: BlogPostMeta = {
  slug: "dark-mode-contrast-linting",
  title: "Why dark mode contrast checkers miss black-on-black SVG text",
  dek: "Dark SVG labels on charcoal passed Playwright accessibility testing. Why pixel-diff and axe-core miss dark mode, APCA vs WCAG 2.2, and a 2 ms token gate.",
  category: "Visual linting",
  publishedAt: "2026-12-11",
  readingMinutes: 12,
  indexable: true,
  headings: [
    { id: "invisible-svg-bug", label: "The #141414 on #191916 dark mode SVG bug" },
    { id: "three-blind-spots", label: "Why pixel-diff, axe-core, and Playwright miss it" },
    { id: "wcag-vs-apca", label: "APCA contrast vs. WCAG 2.1 and 2.2" },
    { id: "catppuccin-boundary", label: "Dark mode color palette tint boundary" },
    { id: "two-ms-token-gate", label: "The 2 ms zero-browser CI gate" },
    { id: "faq", label: "Common questions" },
  ],
  highlights: [
    "Why #141414 dark mode SVG labels on #191916 charcoal (1.05:1 WCAG, 0.0 Lc APCA, dRGB 7.3) pass Playwright accessibility testing (axe-core) and trigger a delta < 12 skip.",
    "Why all 19 pairs in Vapor's 110-pair audit that pass WCAG 2.1 and 2.2 AA (4.5:1) while scoring below 60 Lc APCA appear exclusively in dark mode.",
    "How vlint (vaportown/vlint#41) plus a 2 ms CSS light-dark() and color-mix() token gate verifies 5 palettes x 2 polarities before Chromium boots.",
  ],
  faqs: FAQS,
  review: {
    author: "Vapor Engineering",
    reviewer: "Multi-theme contrast audit across vapor-foundation.css and blog.css",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-11",
  },
};

export const POST_DARK_MODE_CONTRAST: BlogPostDocument = {
  ...META,
  markdownBody: DARK_MODE_CONTRAST_MARKDOWN,
  renderBody: () => (
    <>
      <ProseWithNote
        note={
          <MarginNote id="note-contrast-tool" term="Color palette contrast checker" number={1}>
            Test your own <code>light-dark()</code> and <code>color-mix()</code>{" "}
            tokens live in the{" "}
            <Link to="/tools/$slug" params={{ slug: "theme-contrast-checker" }}>
              Dark Mode Color Palette &amp; APCA Contrast Checker
            </Link>{" "}
            and export a standalone <code>node --test</code> CI file.
          </MarginNote>
        }
      >
        <p>
          Switching a developer site to dark mode should not turn technical
          diagrams into blank charcoal rectangles. After shipping five adaptive
          syntax-highlighting palettes on <strong>vapor.town</strong>, a dark
          mode accessibility audit caught an invisible defect inside our
          editorial SVG figures: labels pinned to{" "}
          <code>fill=&quot;#141414&quot;</code> sitting on a{" "}
          <code>#191916</code> dark background.
        </p>
      </ProseWithNote>

      <p>
        In dark mode, the text vanished. The WCAG 2.1 and 2.2 contrast ratio was{" "}
        <strong>1.05:1</strong>, the APCA W3 0.0.98G-4g score was{" "}
        <strong>0.0 Lc</strong>, and the Euclidean sRGB pixel distance between ink
        and ground was <strong>7.3</strong>. Yet our Playwright accessibility
        testing and painted browser checks passed with zero findings. Diagnosing
        that miss led us to ship all three Chromium fixes in{" "}
        <a
          href="https://github.com/vaportown/vlint/pull/41"
          target="_blank"
          rel="noreferrer"
        >
          vaportown/vlint#41
        </a>{" "}
        and build a 2 ms zero-browser token gate alongside our{" "}
        <MarginTerm noteId="note-contrast-tool" number={1}>
          interactive color palette contrast checker
        </MarginTerm>
        .
      </p>

      <TakeawayCard title="Core finding: invisible text looks identical to empty background">
        Painted two-picture contrast scanners isolate glyphs by diffing a normal
        screenshot against a transparent-text screenshot. When dark ink sits on a
        dark panel, the pixel delta drops below the noise floor (
        <code>dRGB &lt; 12</code>) and the scanner assumes no text was drawn,
        while DOM-only <code>axe-core</code> rules skip inline SVG fills. Pairing{" "}
        <Link to="/vlint">vlint</Link> in Chromium with a 2 ms build-time CSS{" "}
        <code>light-dark()</code> and <code>color-mix()</code> token gate stops
        dark-mode regressions across every palette before a browser starts.
      </TakeawayCard>

      <SectionHeading id="invisible-svg-bug">
        1. The #141414 on #191916 dark mode SVG bug
      </SectionHeading>

      <p>
        Our early Tufte diagrams targeted a single warm-paper surface (
        <code>#f3f2ee</code>), where literal charcoal ink (<code>#141414</code>)
        produces <strong>16.45:1</strong> WCAG contrast and{" "}
        <strong>+97.3 Lc</strong> APCA contrast. Once our stylesheet adopted{" "}
        <code>color-scheme: light dark</code> and five selectable palettes (Paper,
        Catppuccin, Gruvbox, Rose Pine, and Tokyo Night), card grounds switched to
        charcoal while hardcoded dark mode SVG attributes stayed dark.
      </p>

      <CodeBlock
        code={CODE_BROKEN_SVG}
        lang="tsx"
        title="Replacing hardcoded #141414 dark mode SVG fills with semantic --vb-ink tokens"
      />

      <SectionHeading id="three-blind-spots">
        2. Why pixel-diff scanners, axe-core, and Playwright miss dark mode bugs
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-delta-floor" term="Noise floor (dRGB < 12)" number={2}>
            For RGB (20, 20, 20) over (25, 25, 22), the Euclidean pixel delta is
            sqrt(5^2 + 5^2 + 2^2) = 7.35. Any diff threshold at 12 discards every
            pixel of that glyph as rasterization noise.
          </MarginNote>
        }
      >
        <p>
          A 1.05:1 dark-mode failure slipped past standard browser automation
          because three blind spots compounded across pixel-diff linters,{" "}
          <code>axe-core</code>, and Playwright visual regression testing:
        </p>
      </ProseWithNote>

      <ol>
        <li>
          <strong>
            The{" "}
            <MarginTerm noteId="note-delta-floor" number={2}>
              <code>delta &lt; 12</code> invisible-text bailout
            </MarginTerm>
            :
          </strong>{" "}
          Two-picture scanners compare a normal screenshot with a bare screenshot
          whose text is hidden, ignoring pixels whose RGB Euclidean delta is under
          12 to filter anti-aliasing noise. Because <code>#141414</code> on{" "}
          <code>#191916</code> yields a delta of 7.35, zero pixels cross the
          threshold. The scanner concludes no text painted inside the box and
          reports zero errors unless it falls back to computed-style compositing
          against the bare background.
        </li>
        <li>
          <strong>
            SVG <code>fill</code> versus HTML <code>color</code> (and{" "}
            <code>axe-core</code> gaps):
          </strong>{" "}
          Even on a lighter dark card such as Paper dark (<code>#23221f</code>,
          where <code>dRGB = 23.3</code>), a bare-screenshot stylesheet that only
          sets <code>color: transparent !important</code> leaves SVG{" "}
          <code>&lt;text fill=&quot;#141414&quot;&gt;</code> painted, yielding a
          0.0 pixel diff. Likewise, DOM-only <code>axe-core</code> rules in
          Playwright accessibility testing skip inline SVG text fills and mark
          layered <code>color-mix()</code> backgrounds incomplete, while
          Playwright visual regression testing (<code>toHaveScreenshot</code>)
          locks broken dark diagrams into the initial baseline PNG.
        </li>
        <li>
          <strong>Single-polarity CI coverage:</strong> Running headless Chromium
          in default light mode tests one of ten shipped theme states. Even adding
          one dark viewport leaves four palettes untested unless CI drives each{" "}
          <code>data-theme</code>, <code>data-palette</code>, and{" "}
          <code>prefers-color-scheme</code> combination.
        </li>
      </ol>

      <CodeBlock
        code={CODE_BARE_SCREENSHOT_TRAP}
        lang="css"
        title="Hiding both HTML color and SVG text/tspan fill during bare-screenshot capture"
      />

      <p>
        In{" "}
        <a
          href="https://github.com/vaportown/vlint/pull/41"
          target="_blank"
          rel="noreferrer"
        >
          vaportown/vlint#41
        </a>
        , <Link to="/vlint">vlint</Link> ships all three Chromium fixes: near-zero
        contrast <code>delta &lt; 12</code> computed-style detection, inline SVG{" "}
        <code>&lt;text&gt;</code> and <code>&lt;tspan&gt;</code> fill
        measurement, and built-in <code>scheme</code> and <code>attrs</code>{" "}
        theme views:
      </p>

      <CodeBlock
        code={CODE_RA_THEME_VIEWS}
        lang="ts"
        title="Declaring dark scheme and data-palette views in vlint.config.ts (vaportown/vlint#41)"
      />

      <SectionHeading id="wcag-vs-apca">
        3. APCA contrast vs. WCAG 2.1 and 2.2 in dark mode UI design
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-apca-polarity" term="APCA W3 0.0.98G-4g" number={3}>
            Authored by Andrew Somers for the W3C WCAG 3 working draft, APCA
            returns signed lightness contrast (Lc): positive +Lc for dark text on
            light grounds (BoW), and negative -Lc for light text on dark grounds
            (WoB), using asymmetric exponents (0.56/0.57 vs 0.65/0.62).
          </MarginNote>
        }
      >
        <p>
          Measuring exact foreground and background RGB pixels still leaves a
          dark-mode distortion if you score only with WCAG 2.1 and 2.2. Success
          Criterion 1.4.3 requires a <strong>4.5:1 contrast ratio for normal
          text</strong> (3:1 for large text, 7:1 for AAA), using{" "}
          <code>(L1 + 0.05) / (L2 + 0.05)</code>. Because that ratio is symmetric
          across polarities, the fixed 0.05 flare offset inflates contrast scores
          near black.
        </p>
      </ProseWithNote>

      <p>
        Mid-grey <code>#888888</code> shows the APCA vs WCAG inversion
        immediately. On white (<code>#ffffff</code>), WCAG 2.1 and 2.2 report{" "}
        <strong>3.54:1</strong> (fails 4.5:1 AA normal text) while{" "}
        <MarginTerm noteId="note-apca-polarity" number={3}>
          APCA contrast (W3 0.0.98G-4g)
        </MarginTerm>{" "}
        reports <strong>+63.1 Lc</strong> (passes 60 Lc content text). On black (
        <code>#000000</code>), WCAG 2.1 and 2.2 jump to <strong>5.92:1</strong>{" "}
        (passes AA normal text) while APCA drops to <strong>-38.6 Lc</strong>,
        failing both body copy (60 Lc) and large UI labels (45 Lc).
      </p>

      <p>
        Auditing our own 110 token pairs across five palettes and two polarities
        confirmed the same skew: all 110 pairs pass WCAG 2.1 and 2.2 AA (4.5:1 or
        higher), yet <strong>19 pairs score below 60 Lc in APCA, and all 19 are
        in dark mode</strong> (zero in light mode). Paper dark muted ink on paper
        scores 7.52:1 (WCAG AAA) while measuring -58.3 Lc, and Paper dark rust
        accent on its 10% tint scores 4.94:1 WCAG AA while measuring -44.3 Lc.
      </p>

      <DarkModeContrastFigure />

      <SectionHeading id="catppuccin-boundary">
        4. Designing a dark mode color palette across the 13% vs. 10% tint boundary
      </SectionHeading>

      <p>
        Multi-palette regressions rarely show up as black on black. They appear
        when a shared CSS <code>color-mix(in srgb, ...)</code> ratio crosses 4.5:1
        in one secondary theme. In our blog callout tokens, mixing 13% of{" "}
        <code>--ok</code> into <code>--paper</code> kept Paper, Gruvbox, Rose
        Pine, and Tokyo Night above 4.8:1, while pushing Catppuccin light{" "}
        <code>--ok</code> (<code>#267217</code>) down to{" "}
        <strong>4.44:1</strong> WCAG and <strong>+59.9 Lc</strong> APCA.
      </p>

      <p>
        Tightening the tint mix from 13% to 10% moved Catppuccin light to{" "}
        <strong>4.63:1</strong> WCAG 2.2 AA and <strong>+62.5 Lc</strong> APCA
        without weakening hierarchy in any other palette. You can edit 13% to 10%
        live inside the{" "}
        <Link to="/tools/$slug" params={{ slug: "theme-contrast-checker" }}>
          Dark Mode Color Palette &amp; APCA Contrast Checker
        </Link>{" "}
        using the Catppuccin boundary preset.
      </p>

      <CodeBlock
        code={CODE_TOKEN_GATE}
        lang="css"
        title="Catppuccin light --ok flips from 4.44:1 (13%) to 4.63:1 (10%)"
      />

      <SectionHeading id="two-ms-token-gate">
        5. Closing the gap in 2 ms before Chromium boots
      </SectionHeading>

      <p>
        Static token evaluation, rendered Chromium linting, DOM-only{" "}
        <code>axe-core</code> rules in Playwright accessibility testing, and
        Playwright visual regression testing cover different failure modes. The
        table below compares all four approaches across runtime, multi-palette
        reach, and what each method catches better than a build-time token
        evaluator.
      </p>

      <TufteScrollTable>
        <table className="vb-table">
          <caption>
            Comparison of dark mode accessibility and contrast verification tools
            across runtime, palette coverage, invisible SVG detection, and
            trade-offs.
          </caption>
          <thead>
            <tr>
              <th>Approach</th>
              <th>Runtime</th>
              <th>Multi-palette coverage</th>
              <th>Catches invisible SVG</th>
              <th>Better than token gating at</th>
            </tr>
          </thead>
          <tbody>
            {APPROACH_ROWS.map((row) => (
              <tr key={row.approach}>
                <td>
                  <strong>{row.approach}</strong>
                </td>
                <td>{row.runtime}</td>
                <td>{row.multiPaletteCoverage}</td>
                <td>{row.catchesInvisibleSvg}</td>
                <td>{row.betterThanTokenGateAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TufteScrollTable>

      <p>
        Our property-test suite runs two zero-browser checks in under 4
        milliseconds total: it parses our foundation and blog CSS blocks, resolves
        every CSS <code>light-dark()</code> and{" "}
        <code>color-mix(in srgb, ...)</code> pair across all 10 theme modes, and
        scans every themed figure and tool component file to reject hardcoded hex
        or dark-rgba literals before a pull request merges.
      </p>

      <CodeBlock
        code={CODE_RUN_GATE}
        lang="bash"
        title="Run the 2 ms token gate alongside vlint Chromium visual checks"
      />

      <p>
        Paste your own CSS custom properties into the{" "}
        <Link to="/tools/$slug" params={{ slug: "theme-contrast-checker" }}>
          Dark Mode Color Palette, WCAG 2.2, and APCA Contrast Checker
        </Link>{" "}
        to inspect every palette and polarity in your browser and copy a
        zero-dependency <code>node --test</code> gate for your repository. For
        rendered Chromium geometry, SVG fill measurement, and painted contrast
        checks without PNG baselines, read the{" "}
        <Link to="/vlint">vlint visual linter guide</Link>.
      </p>

      <SectionHeading id="faq">6. Common questions</SectionHeading>

      <dl>
        {FAQS.map((item) => (
          <div key={item.question} style={{ marginBottom: 18 }}>
            <dt style={{ fontWeight: 700, marginBottom: 6 }}>{item.question}</dt>
            <dd style={{ margin: 0, color: "var(--vb-muted)" }}>{item.answer}</dd>
          </div>
        ))}
      </dl>
    </>
  ),
};
