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

/* Fixed: semantic --vb-* tokens resolve through light-dark() across all 10 modes */
<svg viewBox="0 0 760 220" role="img" aria-label="State machine diagram">
  <rect x="0" y="0" width="760" height="220" fill="var(--paper)" />
  <text x="20" y="34" fill="var(--vb-ink)" fontSize="12">
    WaitForExit (WCAG 13.60:1 and APCA -93.7 Lc on Paper dark)
  </text>
</svg>`;

const CODE_BARE_SCREENSHOT_TRAP = `/* Why a bare-screenshot text-hiding stylesheet misses SVG <text> */
/* Incomplete: hides HTML text, leaves SVG <text fill="#141414"> painted */
* {
  color: transparent !important;
  -webkit-text-fill-color: transparent !important;
}

/* Complete: also clears SVG text fill and stroke without erasing container rects */
svg text, svg tspan {
  fill: transparent !important;
  stroke: transparent !important;
}`;

const CODE_TOKEN_GATE = `/* CSS tokens evaluated across 5 palettes x 2 polarities in ~2 ms */
:root[data-theme][data-palette="catppuccin"] {
  --paper: light-dark(#eff1f5, #242538);
  --ok: light-dark(#267217, #a6e3a1);
}

.vb-page {
  --vb-teal-ink: var(--ok);
  /* 13% mix drops Catppuccin light --ok to 4.44:1 WCAG and +59.9 Lc APCA (fail) */
  /* 10% mix restores 4.63:1 WCAG AA and +62.5 Lc APCA (pass) */
  --vb-tint-teal: color-mix(in srgb, var(--ok) 10%, var(--paper));
}`;

const CODE_RUN_GATE = `# Run the zero-browser 10-mode token and hardcoded-literal gate (~2 ms)
node --import tsx --test tests/pbt/theme-contrast-pbt.test.ts

# Pair it with Chromium rendered geometry and painted contrast verification
npm run build
npx ra check --url http://127.0.0.1:4173`;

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
    catchesInvisibleSvg: "Yes: evaluates light-dark(), color-mix(), and bans raw hex/rgba literals",
    betterThanTokenGateAt: "Baseline",
  },
  {
    approach: "Two-picture painted contrast (ra)",
    runtime: "3 to 15 s in Chromium",
    multiPaletteCoverage: "Configured views (desktop, phone, phone.dark)",
    catchesInvisibleSvg: "Only with computed-style fallback when dRGB < 12 and SVG fill hiding",
    betterThanTokenGateAt: "Gradients, photos, WebGL canvases, translucent overlays, and cascade bugs",
  },
  {
    approach: "DOM-only accessibility audit (axe-core)",
    runtime: "1 to 4 s in browser",
    multiPaletteCoverage: "Single active theme unless re-run per palette",
    catchesInvisibleSvg: "Partial: often marks SVG graphics and complex backgrounds incomplete",
    betterThanTokenGateAt: "ARIA semantics, landmark hierarchy, form labels, and keyboard focus order",
  },
  {
    approach: "Screenshot diffing (Playwright, Percy)",
    runtime: "10 to 45 s per suite",
    multiPaletteCoverage: "Requires approved baseline PNGs per palette and polarity",
    catchesInvisibleSvg: "No: approves broken dark text if it enters the initial baseline",
    betterThanTokenGateAt: "Catching unintended visual drift in locked component libraries",
  },
];

const FAQS: readonly BlogFaqItem[] = [
  {
    question: "Why did #141414 text on #191916 pass a painted contrast linter?",
    answer:
      "Two-picture painted contrast scanners isolate text pixels by comparing a normal screenshot against a transparent-text screenshot and discarding pixels whose Euclidean RGB distance falls below 12 to ignore anti-aliasing noise. Because #141414 on #191916 has a Euclidean RGB delta of 7.3 (1.05:1 WCAG and 0.0 Lc APCA), the scanner detects zero glyph pixels and skips the element.",
  },
  {
    question: "Why is WCAG 2.1 insufficient for dark-mode contrast checks?",
    answer:
      "WCAG 2.1 computes a symmetric ratio (L1 + 0.05) / (L2 + 0.05) that treats light-on-dark and dark-on-light identically. In dark mode it systematically over-scores dim mid-tones: #888888 on #000000 passes WCAG AA at 5.92:1 while scoring -38.6 Lc in APCA W3 0.0.98G-4g, well below the 60 Lc threshold for content text.",
  },
  {
    question: "How fast is static light-dark() and color-mix() token evaluation in CI?",
    answer:
      "Evaluating all 110 token pairs across Vapor's five palettes and two polarities with both WCAG 2.1 and APCA W3 0.0.98G-4g takes about 2 milliseconds in Node with zero browser startup, plus 1 millisecond to scan blog figures and tool components for hardcoded hex or rgba literals.",
  },
];

const DARK_MODE_CONTRAST_MARKDOWN = `Switching a developer site to dark mode should not turn technical diagrams into blank charcoal rectangles. Yet after shipping five adaptive syntax-highlighting palettes on **vapor.town**, a dark-mode audit turned up an embarrassing defect inside our engineering figures: SVG labels set to \`fill="#141414"\` sitting on a \`#191916\` dark surface.

To a reader in dark mode, the text was invisible. The WCAG 2.1 contrast ratio was **1.05:1**, the APCA W3 0.0.98G-4g perceptual score was **0.0 Lc**, and the Euclidean sRGB distance between ink and surface was **7.3**. Yet our automated checks stayed green.

That miss exposed three structural blind spots in browser pixel-diff contrast linters and one flaw in relying on WCAG 2.1 alone for dark themes. Fixing the defect led us to pair rendered Chromium linting in [ra](https://vapor.town/ra) with a **2 ms zero-browser CSS token evaluator** and our interactive [Multi-Theme CSS light-dark() and APCA Contrast Checker](https://vapor.town/tools/theme-contrast-checker).

## The production bug: invisible dark SVG labels on charcoal

When our editorial figures were written for the original warm-paper theme, SVG text nodes used literal charcoal ink (\`#141414\`) and translucent black rules (\`rgba(20, 20, 20, 0.14)\`). On the light \`#f3f2ee\` paper ground, \`#141414\` delivers **16.45:1** WCAG contrast and **+97.3 Lc** APCA contrast.

Once \`vapor-foundation.css\` introduced \`color-scheme: light dark\` and five selectable palettes (Paper, Catppuccin, Gruvbox, Rose Pine, and Tokyo Night), the panel surface switched to \`#191916\` and \`#23221f\` in dark mode while the hardcoded SVG attributes stayed at \`#141414\`.

\`\`\`tsx
${CODE_BROKEN_SVG}
\`\`\`

Why did a visual linter running headless Chromium miss a 1.05:1 contrast failure? Three independent failure modes lined up at once.

## Three blind spots in pixel-diff contrast linters

### 1. The \`delta < 12\` invisible-text bailout

Two-picture painted contrast checkers photograph a page twice: once normally, and a second time after hiding text so the background pixels underneath each character become visible. To separate glyph pixels from subpixel anti-aliasing jitter, the pixel differ ignores any coordinate whose Euclidean RGB distance between the two screenshots is below a threshold, commonly **12** in 8-bit sRGB channels.

That noise guard creates a perverse failure mode: **the worse a contrast bug gets, the more likely it disappears from the diff**. For \`#141414\` (RGB \`20, 20, 20\`) over \`#191916\` (RGB \`25, 25, 22\`), the Euclidean pixel delta is \`sqrt(5^2 + 5^2 + 2^2) = 7.35\`. Because \`7.35 < 12\`, every single pixel of the glyph falls below the noise floor. The scanner concludes that no text painted inside that bounding box and exits with zero findings.

Fixing a two-picture scanner requires a **computed-style fallback**: when a visible text run yields zero differing pixels above the noise threshold, fall back to compositing its computed text color over the sampled bare-screenshot background and flag the 1.05:1 contrast failure directly.

### 2. SVG \`fill\` versus HTML \`color\` in bare screenshots

Even when a dark literal sits on a slightly lighter dark panel (such as \`#141414\` on Paper dark \`#23221f\`, where \`dRGB = 23.3\`), a painted scanner still misses it if the text-hiding stylesheet only sets \`color: transparent !important\`.

HTML elements paint glyphs using CSS \`color\`. Inline SVG \`<text>\` and \`<tspan>\` elements paint glyphs using SVG \`fill\` and \`stroke\`. If the bare-screenshot pass leaves \`svg text { fill }\` intact, the second screenshot still contains the dark SVG characters, the pixel delta drops to **0.0**, and the scanner skips the entire diagram.

\`\`\`css
${CODE_BARE_SCREENSHOT_TRAP}
\`\`\`

### 3. Single-polarity CI coverage across ten theme modes

Running Chromium visual lint in default light mode checks one of ten shipped theme states. Even adding \`phone.dark\` covers two of ten states across five palettes (Paper, Catppuccin, Gruvbox, Rose Pine, and Tokyo Night). Spinning up headless Chromium across all ten modes on every route would push pull-request CI past its 60-second wall-clock budget.

## Why WCAG 2.1 mis-scores dark mode compared to APCA

Catching invisible text is only half the problem. Even when a scanner measures exact foreground and background RGB values, **WCAG 2.1 contrast ratios systematically over-score dark mode**.

WCAG 2.1 defines contrast as \`(L1 + 0.05) / (L2 + 0.05)\`, where \`L1\` and \`L2\` are relative sRGB luminances. Because the formula is symmetric, swapping foreground and background produces the exact same number, and the fixed \`0.05\` flare constant inflates ratios near black.

Human vision does not work symmetrically across polarities. **APCA (Accessible Perceptual Contrast Algorithm, W3 0.0.98G-4g)** models dark-on-light (positive \`+Lc\`) and light-on-dark (negative \`-Lc\`) with distinct power exponents (\`0.56/0.57\` versus \`0.65/0.62\`) and a dark-end soft clamp (\`blkThrs = 0.022\`).

Consider three concrete pairs:

- **Mid-grey \`#888888\` on \`#ffffff\` (light):** WCAG 2.1 scores **3.54:1** (fails AA normal), while APCA scores **+63.1 Lc** (passes 60 Lc content text).
- **Mid-grey \`#888888\` on \`#000000\` (dark):** WCAG 2.1 scores **5.92:1** (passes AA normal), while APCA scores **-38.6 Lc** (fails both 60 Lc body text and 45 Lc large UI labels).
- **Vapor's own 10-mode token audit (110 pairs across 5 palettes x 2 polarities):** Every single pair passes WCAG 2.1 AA (\`>= 4.5:1\`, tightest pair **4.63:1** on Catppuccin light \`--ok\` over 10% tint). When scored with APCA W3 0.0.98G-4g, **19 of 110 pairs fall below 60 Lc, and all 19 are in dark mode** (0 in light mode). For example, Paper dark \`--vb-muted\` on \`--paper\` scores **7.52:1** (WCAG AAA) yet lands at **-58.3 Lc**, while Paper dark \`--vb-rust-ink\` on 10% rust tint scores **4.94:1** WCAG AA yet **-44.3 Lc** in APCA.

## The Catppuccin 13% versus 10% tint boundary

Design-system bugs rarely look like \`#000\` on \`#000\`. More often they happen at the margin of a \`color-mix(in srgb, ...)\` tint token in one secondary palette.

On **vapor.town**, editorial callout chips tint \`--paper\` with a percentage of the semantic accent (\`--vb-tint-teal\`). At a **13%** mix, Catppuccin light \`--ok\` (\`#267217\`) over \`color-mix(in srgb, var(--ok) 13%, var(--paper))\` drops to **4.44:1** WCAG and **+59.9 Lc** APCA, failing both standards by a sliver while Paper, Gruvbox, Rose Pine, and Tokyo Night stay above 4.8:1. Lowering the mix from 13% to **10%** restores Catppuccin light to **4.63:1** WCAG AA and **+62.5 Lc** APCA across every palette.

\`\`\`css
${CODE_TOKEN_GATE}
\`\`\`

## Closing the gap in 2 ms before Chromium boots

Browser visual linting and build-time CSS token evaluation solve complementary layers of the problem:

| Approach | Runtime | Multi-palette coverage | Catches invisible dark SVG? | Better than build-time token gating at |
| --- | --- | --- | --- | --- |
| **Build-time CSS token evaluator** | ~2 ms (zero browser) | All 5 palettes x 2 polarities (110 pairs per PR) | Yes: evaluates \`light-dark()\`, \`color-mix()\`, and bans raw hex/rgba literals | Baseline |
| **Two-picture painted contrast (ra)** | 3 to 15 s in Chromium | Configured views (\`desktop\`, \`phone\`, \`phone.dark\`) | Only with computed-style fallback when \`dRGB < 12\` and SVG \`fill\` hiding | Gradients, photos, WebGL canvases, translucent overlays, and cascade bugs |
| **DOM-only accessibility audit (axe-core)** | 1 to 4 s in browser | Single active theme unless re-run per palette | Partial: often marks SVG graphics and complex backgrounds incomplete | ARIA semantics, landmark hierarchy, form labels, and keyboard focus order |
| **Screenshot diffing (Playwright, Percy)** | 10 to 45 s per suite | Requires approved baseline PNGs per palette and polarity | No: approves broken dark text if it enters the initial baseline | Catching unintended visual drift in locked component libraries |

In our repository, the zero-browser gate runs two checks inside \`node --test\` in under 4 milliseconds total:

1. **Resolve every \`light-dark()\` and \`color-mix(in srgb, ...)\` token across all 10 theme modes**, compositing semi-transparent fills over \`--paper\` and asserting WCAG 2.1 AA (\`>= 4.5:1\`) and APCA floors across every semantic ink-on-surface pair.
2. **Forbid hardcoded light-mode hex and dark-rgba literals** inside themed figure and tool components so nobody can reintroduce \`fill="#141414"\` or \`rgba(20, 20, 20, ...)\` in a future pull request.

\`\`\`bash
${CODE_RUN_GATE}
\`\`\`

Paste your own \`:root\`, \`[data-theme]\`, and \`[data-palette]\` CSS into the interactive [Multi-Theme CSS light-dark() and APCA Contrast Checker](/tools/theme-contrast-checker) to audit every palette and polarity live in your browser and export a standalone \`node --test\` file for your CI pipeline. Pair it with [ra](/ra) for rendered Chromium layout and painted pixel verification.

## Frequently asked questions

${FAQS.map((f) => `### ${f.question}\n\n${f.answer}`).join("\n\n")}
`;

const META: BlogPostMeta = {
  slug: "dark-mode-contrast-linting",
  title: "Why contrast checkers miss black-on-black text in dark mode",
  dek: "Dark SVG labels on charcoal slipped past visual lint. Why painted scanners skip invisible text, where WCAG mis-scores dark mode, and a 2 ms token gate.",
  category: "Visual linting",
  publishedAt: "2026-12-11",
  readingMinutes: 11,
  indexable: true,
  headings: [
    { id: "invisible-svg-bug", label: "The #141414 on #191916 bug" },
    { id: "three-blind-spots", label: "Three pixel-diff blind spots" },
    { id: "wcag-vs-apca", label: "Why WCAG 2.1 mis-scores dark mode" },
    { id: "catppuccin-boundary", label: "The Catppuccin 13% vs. 10% tint boundary" },
    { id: "two-ms-token-gate", label: "The 2 ms zero-browser CI gate" },
    { id: "faq", label: "Common questions" },
  ],
  highlights: [
    "Why #141414 SVG labels on #191916 charcoal (1.05:1 WCAG, 0.0 Lc APCA, dRGB 7.3) fall inside the delta < 12 noise floor and trigger a silent false pass.",
    "Why all 19 pairs in Vapor's 110-pair audit that pass WCAG 2.1 AA while scoring below 60 Lc APCA appear exclusively in dark mode.",
    "How a 2 ms zero-browser light-dark() and color-mix() token evaluator plus literal ban closes the gap across 5 palettes x 2 polarities before Chromium boots.",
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
          <MarginNote id="note-contrast-tool" term="Interactive checker" number={1}>
            Test your own <code>light-dark()</code> and <code>color-mix()</code>{" "}
            tokens live in the{" "}
            <Link to="/tools/$slug" params={{ slug: "theme-contrast-checker" }}>
              Multi-Theme Contrast Checker
            </Link>{" "}
            and export a standalone <code>node --test</code> CI file.
          </MarginNote>
        }
      >
        <p>
          Switching a developer site to dark mode should not turn technical
          diagrams into blank charcoal rectangles. After shipping five adaptive
          syntax-highlighting palettes on <strong>vapor.town</strong>, a dark-mode
          inspection caught an invisible defect inside our editorial SVG figures:
          labels pinned to <code>fill=&quot;#141414&quot;</code> sitting on a{" "}
          <code>#191916</code> dark background.
        </p>
      </ProseWithNote>

      <p>
        In dark mode, the text vanished. The WCAG 2.1 contrast ratio
        was <strong>1.05:1</strong>, the APCA W3 0.0.98G-4g score was{" "}
        <strong>0.0 Lc</strong>, and the Euclidean sRGB pixel distance between ink
        and ground was <strong>7.3</strong>. Yet our browser visual checks passed
        with zero findings. Diagnosing that miss uncovered three blind spots in
        pixel-diff contrast scanners and led us to build a 2 ms zero-browser token
        evaluator alongside our{" "}
        <MarginTerm noteId="note-contrast-tool" number={1}>
          interactive token contrast checker
        </MarginTerm>
        .
      </p>

      <TakeawayCard title="Core finding: invisible text looks identical to empty background">
        Painted two-picture contrast linters isolate text by diffing a normal
        screenshot against a transparent-text screenshot. When dark ink sits on a
        dark panel, the pixel delta drops below the noise floor (<code>dRGB &lt; 12</code>)
        and the scanner assumes no text was drawn. Pairing{" "}
        <Link to="/ra">ra</Link> in Chromium with a 2 ms build-time{" "}
        <code>light-dark()</code> and <code>color-mix()</code> token gate plus a
        hardcoded literal ban stops dark-mode regressions across every palette
        before a browser starts.
      </TakeawayCard>

      <SectionHeading id="invisible-svg-bug">
        1. The #141414 on #191916 bug
      </SectionHeading>

      <p>
        Our early Tufte diagrams targeted a single warm-paper surface
        (<code>#f3f2ee</code>), where literal charcoal ink (<code>#141414</code>)
        produces <strong>16.45:1</strong> WCAG contrast and{" "}
        <strong>+97.3 Lc</strong> APCA contrast. Once our stylesheet adopted{" "}
        <code>color-scheme: light dark</code> and five selectable palettes (Paper,
        Catppuccin, Gruvbox, Rose Pine, and Tokyo Night), card grounds switched to
        charcoal while hardcoded SVG attributes stayed dark.
      </p>

      <CodeBlock
        code={CODE_BROKEN_SVG}
        lang="tsx"
        title="Replacing hardcoded #141414 SVG fills with semantic --vb-ink tokens"
      />

      <SectionHeading id="three-blind-spots">
        2. Three blind spots in pixel-diff contrast linters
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
          A 1.05:1 failure slipped past rendered Chromium linting because three
          independent blind spots compounded:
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
          <strong>SVG <code>fill</code> versus HTML <code>color</code>:</strong>{" "}
          Even on a lighter dark card such as Paper dark (<code>#23221f</code>,
          where <code>dRGB = 23.3</code>), a bare-screenshot stylesheet that only
          sets <code>color: transparent !important</code> leaves SVG{" "}
          <code>&lt;text fill=&quot;#141414&quot;&gt;</code> fully painted. Both
          screenshots contain the dark text, producing a 0.0 pixel diff.
        </li>
        <li>
          <strong>Single-polarity CI coverage:</strong> Running headless Chromium
          in default light mode tests one of ten shipped theme states. Even adding
          one dark viewport leaves four palettes untested unless CI renders ten
          full passes per route.
        </li>
      </ol>

      <CodeBlock
        code={CODE_BARE_SCREENSHOT_TRAP}
        lang="css"
        title="Hiding both HTML color and SVG text fill during bare-screenshot capture"
      />

      <SectionHeading id="wcag-vs-apca">
        3. Why WCAG 2.1 mis-scores dark mode compared to APCA
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote id="note-apca-polarity" term="APCA W3 0.0.98G-4g" number={3}>
            APCA returns signed perceptual lightness contrast (Lc): positive +Lc
            for dark text on light grounds (BoW), and negative -Lc for light text
            on dark grounds (WoB), using asymmetric exponents (0.56/0.57 vs
            0.65/0.62).
          </MarginNote>
        }
      >
        <p>
          Measuring exact foreground and background RGB pixels still leaves a
          dark-mode distortion if you score only with WCAG 2.1. The WCAG formula{" "}
          <code>(L1 + 0.05) / (L2 + 0.05)</code> is symmetric across polarities,
          and its fixed 0.05 offset inflates contrast scores near black.
        </p>
      </ProseWithNote>

      <p>
        Mid-grey <code>#888888</code> shows the inversion immediately. On white
        (<code>#ffffff</code>), WCAG 2.1 reports <strong>3.54:1</strong> (fails AA
        normal) while{" "}
        <MarginTerm noteId="note-apca-polarity" number={3}>
          APCA W3 0.0.98G-4g
        </MarginTerm>{" "}
        reports <strong>+63.1 Lc</strong> (passes 60 Lc content text). On black
        (<code>#000000</code>), WCAG 2.1 jumps to <strong>5.92:1</strong> (passes
        AA normal) while APCA drops to <strong>-38.6 Lc</strong>, failing both
        body copy (60 Lc) and large UI labels (45 Lc).
      </p>

      <p>
        Auditing our own 110 token pairs across five palettes and two polarities
        confirmed the same skew: all 110 pairs pass WCAG 2.1 AA (4.5:1 or higher),
        yet <strong>19 pairs score below 60 Lc in APCA, and all 19 are in dark
        mode</strong> (zero in light mode). Paper dark muted ink on paper scores
        7.52:1 (WCAG AAA) while measuring -58.3 Lc, and Paper dark rust accent on
        its 10% tint scores 4.94:1 WCAG AA while measuring -44.3 Lc.
      </p>

      <DarkModeContrastFigure />

      <SectionHeading id="catppuccin-boundary">
        4. The Catppuccin 13% versus 10% tint boundary
      </SectionHeading>

      <p>
        Multi-palette bugs rarely show up as pure black on black. They appear when
        a shared <code>color-mix(in srgb, ...)</code> ratio crosses a threshold in
        one secondary theme. In our blog callout tokens, mixing 13% of{" "}
        <code>--ok</code> into <code>--paper</code> kept Paper, Gruvbox, Rose
        Pine, and Tokyo Night above 4.8:1, while pushing Catppuccin light{" "}
        <code>--ok</code> (<code>#267217</code>) down to{" "}
        <strong>4.44:1</strong> WCAG and <strong>+59.9 Lc</strong> APCA.
      </p>

      <p>
        Tightening the tint ratio from 13% to 10% moved Catppuccin light to{" "}
        <strong>4.63:1</strong> WCAG AA and <strong>+62.5 Lc</strong> APCA without
        breaking visual hierarchy in any other palette. You can toggle between 13%
        and 10% live inside the{" "}
        <Link to="/tools/$slug" params={{ slug: "theme-contrast-checker" }}>
          Multi-Theme Contrast Checker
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
        Static token evaluation and rendered browser visual linting cover
        orthogonal failure modes. The table below compares four approaches across
        runtime, multi-palette reach, and what each method catches better than a
        build-time token evaluator.
      </p>

      <TufteScrollTable>
        <table className="vb-table">
          <caption>
            Comparison of dark-mode contrast verification strategies across
            runtime, palette reach, invisible SVG detection, and trade-offs.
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
        every <code>light-dark()</code> and <code>color-mix(in srgb, ...)</code>{" "}
        pair across all 10 theme modes, and scans every themed figure and tool
        component file to reject hardcoded hex or dark-rgba literals before a
        pull request merges.
      </p>

      <CodeBlock
        code={CODE_RUN_GATE}
        lang="bash"
        title="Run the 2 ms token gate alongside ra Chromium visual checks"
      />

      <p>
        Paste your own CSS custom properties into the{" "}
        <Link to="/tools/$slug" params={{ slug: "theme-contrast-checker" }}>
          Multi-Theme CSS light-dark() and APCA Contrast Checker
        </Link>{" "}
        to inspect every palette and polarity in your browser and copy a
        zero-dependency <code>node --test</code> gate for your repository. For
        rendered Chromium geometry, gradients, and painted contrast checks without
        PNG baselines, read the <Link to="/ra">ra visual linter guide</Link>.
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
