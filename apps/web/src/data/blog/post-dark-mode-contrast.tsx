// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { DarkModeContrastFigure } from "../../components/blog/DarkModeContrastFigures";
import { VLINT_VERSION } from "../product";
import { essay } from "./essay";
import { DARK_MODE_CONTRAST_ARTICLE } from "./manifest";

const opening = `A build report has two lines. The heading says “Latest build.” Below it, an SVG label says “Build 42 passed.” Choose dark mode and you can read only the heading. The build result is on the page, and the test that looks for its text passes.

The heading uses the page’s text color. The SVG sets its own \`fill\`. A theme switch changes the first color and leaves the second alone.`;

export const POST_DARK_MODE_CONTRAST = essay(DARK_MODE_CONTRAST_ARTICLE, "2026-12-13", opening, [
  {
    id: "invisible-svg-bug",
    label: "Change the theme, then change the fill",
    note: {
      term: "Inline SVG",
      anchor: "The example uses an SVG embedded in the HTML.",
      text: "An SVG loaded as a separate image has its own document. A color inherited from the surrounding page in this example won’t automatically cross that boundary.",
    },
    body: `Start with **Light, fixed fill**. Switch to **Dark, fixed fill**. The label keeps the dark ink it used on paper. Try **Dark, inherited color** to make it follow the heading.`,
    figure: DarkModeContrastFigure,
  },
  {
    id: "three-blind-spots",
    label: "Inspect what the browser paints",
    note: {
      term: "Background",
      anchor: "This example has a transparent SVG over a solid body color.",
      text: "A rectangle drawn behind the label, an image, or a translucent overlay can change the effective background. Check the surface directly under the text.",
    },
    body: `Save this as \`label.html\` and open it in a browser. The document deliberately gives the body a dark background. You don’t need to change a system setting.

\`\`\`html
<!doctype html>
<html lang="en">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Build status</title>
<style>
  body { background: #191916; color: #efede8; }
</style>
<p>Latest build</p>
<svg width="240" height="60" role="img" aria-label="Build 42 passed">
  <text x="16" y="35" font-size="16" fill="#141414">Build 42 passed</text>
</svg>
</html>
\`\`\`

Use the console on this page to inspect all three properties.

\`\`\`js
const label = document.querySelector("svg text");
console.log(getComputedStyle(label).color);
console.log(getComputedStyle(label).fill);
console.log(getComputedStyle(document.body).backgroundColor);
\`\`\`

In Chromium the first value corresponds to \`#efede8\`, the second to \`#141414\`, and the third to \`#191916\`. Comparing the first and third would give an excellent ratio of 15.06:1. The label uses the second color. Its ratio is **1.05:1**.

Change \`fill="#141414"\` to \`fill="currentColor"\` and reload. The label uses the inherited color and reaches 15.06:1. If the computed fill doesn’t change, look for an overriding [CSS fill rule](https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Attribute/fill).

Three tests can give reassuring results on the broken page.

- A query for the label or its accessible name finds the expected words.
- A check of the body’s foreground and background finds a readable pair.
- A [screenshot comparison](https://playwright.dev/docs/test-snapshots) finds no change if the approved image also has the invisible label.

A fourth test can fail for a subtler reason. Some pixel comparisons ignore small color differences to reduce noise. The two dark colors here are about 7.35 units apart in RGB space. A filter that discards differences below 12 can discard the evidence that anyone drew a label at all. That threshold is an example of a filter, separate from the WCAG calculation.`,
  },
  {
    id: "wcag-vs-apca",
    label: "Which number answers the accessibility question?",
    note: {
      term: "Rounding",
      anchor: "Use the full value when comparing a ratio with a threshold.",
      text: "A measured ratio of 4.499:1 falls short, even if the readout displays 4.50:1.",
    },
    body: `[WCAG 2.2 criterion 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) calls for at least 4.5:1 for ordinary text and 3:1 for large text, with exceptions such as logotypes. The label conveys the build result. The ordinary text threshold applies here.

In the [color contrast checker](/tools/theme-contrast-checker), select **Teal on white**. The text color \`#01819b\` gives 4.55:1. Select **One step lighter**. The green channel goes from 129 to 130, and the ratio drops to 4.499:1. Rounding to two decimal places would hide the failure.

The ratio compares the relative luminance of the lighter and darker colors. Swap the text and background and the ratio stays the same. The [Accessible Perceptual Contrast Algorithm](https://github.com/Myndex/SAPC-APCA), or APCA, also considers which color belongs to the text. Choose **Gray on black**, then **Swap colors**.

| Text | Background | WCAG ratio | APCA lightness contrast |
| --- | --- | ---: | ---: |
| \`#888888\` | \`#000000\` | 5.92:1 | −38.6 Lc |
| \`#000000\` | \`#888888\` | 5.92:1 | +41.0 Lc |

A negative sign means the text is lighter than its background. Both pairs meet the WCAG minimum for ordinary text. A team using an additional target of 45 absolute Lc would investigate both. Record which threshold prompted a change so somebody reviewing the palette can repeat the decision.`,
  },
  {
    id: "catppuccin-boundary",
    label: "When a three-point tint change matters",
    note: {
      term: "Tint",
      anchor: "The example changes one declaration in a sample palette.",
      text: "The calculator uses unrounded color components for the ratio. A hex swatch rounds to whole channel values.",
    },
    body: `Choose **Catppuccin 13% vs 10% tint boundary** in the checker. In this sample, light mode uses \`#267217\` for status text. The surface behind the message mixes the same green with \`#eff1f5\`.

\`\`\`css
:root {
  --ok: #267217;
  --paper: #eff1f5;
  --status: color-mix(in srgb, var(--ok) 13%, var(--paper));
}
\`\`\`

The checker gets 4.44:1 with 13% green. Reduce the green to 10% and the surface gets lighter. The ratio rises to 4.63:1. The text color stayed fixed. Run the other theme as well. A darker surface may move toward its foreground when you make the same change.

To repeat the checks outside the browser, open **Export a Node test**. Save the preset CSS as \`tokens.css\` and the generated test as \`theme-contrast.test.mjs\` in one directory.

\`\`\`sh
node --test theme-contrast.test.mjs
\`\`\`

The 13% example should fail on the light pair. The generated test runs both measures against your chosen targets and stops on the first failure. Its inputs are CSS declarations. It can’t tell you whether a specific element used those declarations.`,
  },
  {
    id: "two-ms-token-gate",
    label: "Check a rendered label in both themes",
    body: `We ran [vlint](/vlint) ${VLINT_VERSION} on the file above in Chromium 159 at 1440 × 900 and 390 × 844. Both views reported a contrast finding for “Build 42 passed.” The same views reported none after the \`currentColor\` edit. A light control with the original fill on \`#efede8\` also produced no finding.

Use the [local server setup](/blog/visual-linting-without-screenshots#two-real-bugs) with \`label.html\` in the example directory. From a second terminal in that directory, run the following before and after the edit.

\`\`\`sh
npx vlint look http://127.0.0.1:4183/label.html --at desktop,phone
\`\`\`

The command rounds this low ratio to 1:1. The useful output is the element name, the two colors, and the failed threshold. The distinction matters close to the cutoff. In a [three-label test](/vlint/docs/findings#contrast), vlint flagged the label at 4.40:1 and left the one at 4.499:1 unflagged. Its pixel check allows a small margin. Both fall short of 4.5:1.

For a page with a theme switch, also change it while the page is open. A fresh load in dark mode can miss a chart that only chooses its colors on first render.`,
  },
  {
    id: "faq",
    label: "What should block a release?",
    body: `Block a change that makes a required label unreadable. If the automated tool can’t establish the background, inspect the page and document what you measured. [Playwright’s accessibility guidance](https://playwright.dev/docs/accessibility-testing) explains how automated checks and human review work together.

Keep a screenshot if appearance matters. Keep the contrast assertion even after approving the picture. If a future redesign changes both the heading and the label, you’ll want to know whether a visitor can read the result before choosing a new reference image.`,
  },
]);
