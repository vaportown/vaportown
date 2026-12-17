// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { GutterExperiment } from "../../components/blog/GutterExperiment";
import { VLINT_RELEASE, VLINT_VERSION } from "../product";
import { essay } from "./essay";
import { VISUAL_LINTING_ARTICLE } from "./manifest";

const opening = `You open a build report on a phone. The release bar has twice as much space above it as below it. Scroll to the end and there’s a thin gray strip under the footer. You’re reviewing the first version of the page. Which picture would you compare it with?

You can check both gaps before approving a screenshot. Ask the browser how far apart the elements are. Then change one CSS declaration and see which distance moves.`;

export const POST_VISUAL_LINTING = essay(VISUAL_LINTING_ARTICLE, "2026-12-13", opening, [
  {
    id: "uneven-gutter-and-edge-sliver",
    label: "Which ten pixels belong to which element?",
    note: {
      term: "Gutter",
      anchor: "A gutter here is the space between two visible panels.",
      text: "A browser can combine adjacent vertical margins in some block layouts. Padding contributes its own space. A margin next to a padded wrapper can add a second gap.",
    },
    body: `In this example, the article has a bottom margin of 10 pixels. The header around the release bar adds 10 pixels of padding on both sides. Below the bar, the padding is the only gap. A separate 10 pixels of body padding sits under the footer.

Turn off **Article margin**. The release bar gets equal gaps while the footer keeps its gray strip. Turn off **Bottom padding** and the strip disappears.`,
    figure: GutterExperiment,
  },
  {
    id: "two-real-bugs",
    label: "Reproduce the report in Chromium",
    note: {
      term: "Baseline",
      anchor: "A screenshot baseline is an image somebody has accepted as a reference.",
      text: "vlint takes pictures while inspecting a page. It can compare elements within this render without an earlier image of the page.",
    },
    body: `Create an empty directory for the exercise. Save the following as \`report.html\` in it.

\`\`\`html
<!doctype html>
<html lang="en">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Build report</title>
<style>
  body { margin: 0; padding-bottom: 10px; background: #ddd; }
  main { padding: 10px; }
  article { min-height: 100vh; padding: 20px; background: white; margin-bottom: 10px; }
  section { display: grid; }
  header { padding: 10px 0; }
  nav { padding: 16px; background: #202034; color: white; }
  aside { padding: 32px; background: white; }
  footer { padding: 52px 16px; background: #182431; color: white; }
</style>
<main>
  <article>Build 42</article>
  <section>
    <header><nav>Release notes</nav></header>
    <aside>Artifacts</aside>
  </section>
</main>
<footer>Build archive</footer>
</html>
\`\`\`

With Python 3 installed, run a local server in that directory. Stop it with Control+C when you finish.

\`\`\`sh
python3 -m http.server 4183 --bind 127.0.0.1
\`\`\`

In a second terminal in the same directory, use Node.js 22.18 or later and npm to install the versions for this example. The browser download is separate.

\`\`\`sh
npm install -D ${VLINT_RELEASE} playwright-core@1.65.1
npx playwright-core install chromium
npx vlint look http://127.0.0.1:4183/report.html --at desktop,phone
\`\`\`

We ran [vlint](/vlint) ${VLINT_VERSION} with Chromium 159 on a Mac. Both views reported **three** findings. The first two matched the problems we set out to reproduce. The third prompted a design decision.

| Finding | Desktop at 1440 × 900 | Phone at 390 × 844 |
| --- | --- | --- |
| \`uneven-gutter\` | 20 px above the bar, 10 px below | 20 px above, 10 px below |
| \`edge-sliver\` | 10 px below the footer | 10 px below the footer |
| \`band-alignment\` | Footer at x = 0, article at x = 10 | Footer at x = 0, article at x = 10 |

The footer is meant to run to both edges. The third observation is correct, and we’d keep the design. A linter can measure alignment without knowing whether the footer belongs on the same grid as a card.`,
  },
  {
    id: "five-readings",
    label: "Check the measurements yourself",
    note: {
      term: "Coordinates",
      anchor: "Subtract the bottom of the article from the top of the bar.",
      text: "The browser reports these edges relative to the viewport. Their difference cancels the scroll position. Document height uses a different origin.",
    },
    body: `On desktop the article starts at y = 10 and is 940 pixels tall. Its bottom is 950. The navigation starts at 970, so the gap is 20. The bar ends at 1020 and the next panel starts at 1030. That gap is 10.

Open the page in a browser and run this in the developer console. The page can be scrolled. All three terms in the last calculation need to use the same coordinate system.

\`\`\`js
const box = name => document.querySelector(name).getBoundingClientRect();
console.table({
  above: box("nav").top - box("article").bottom,
  below: box("aside").top - box("nav").bottom,
  tail: document.documentElement.scrollHeight - (box("footer").bottom + scrollY)
});
\`\`\`

Remove \`margin-bottom: 10px\` from \`article\`. Run the same inspection again. Remove \`padding-bottom: 10px\` from \`body\`, then repeat. Here’s what changed in our four runs at each width.

| CSS change from the original | Above | Below | Tail | Findings per view |
| --- | ---: | ---: | ---: | ---: |
| None | 20 | 10 | 10 | 3 |
| Remove only the margin | 10 | 10 | 10 | 2 |
| Remove only the padding | 20 | 10 | 0 | 2 |
| Remove both | 10 | 10 | 0 | 1 |

Distances are CSS pixels. The last finding in the final row is the full-width footer. Adding a horizontal inset to make that warning disappear would change the design.

[Margin collapsing](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Box_model/Margin_collapsing) is worth checking when margins meet. Here the header padding survives either way. It belongs to the grid item inside the section.`,
  },
  {
    id: "why-screenshots-and-vlms-fail",
    label: "What rectangles miss",
    note: {
      term: "Full-page inspection",
      anchor: "Inspect the entire page before narrowing the search to a component.",
      text: "The edge-sliver rule needs the document edge. A scan scoped to a selector with --in leaves out that comparison.",
    },
    body: `A banner can sit on top of a button without changing its dimensions. A label can occupy the right place and disappear into its background. These require different observations.

| Observation in [vlint](https://github.com/vaportown/vlint/blob/v${VLINT_VERSION}/README.md) | Question to ask |
| --- | --- |
| Element and text rectangles | Has a shorter line wrapped, clipped, or moved off screen? |
| Hit testing at different scroll positions | Which element would receive a click at the center of this button? |
| Images with and without the lettering | What background lies under the words? |
| Roles and accessible names | How would a reader identify the button without its icon? |
| Console and request results | Did a missing response leave a panel blank? |

These observations have limits. A center-point test can miss an obstructed corner. A screenshot can show a misplaced illustration but can’t tell you whether the button behind it receives a click. See the [SVG experiment](/blog/dark-mode-contrast-linting) for a label that remains in the document when it becomes unreadable.`,
  },
  {
    id: "tool-comparison",
    label: "Choose what should fail the build",
    note: {
      term: "Rendering environment",
      anchor: "Keep the browser version, installed fonts, and viewport consistent for comparisons.",
      text: "Font metrics can move a line break. Both pixel comparisons and measurements of the resulting boxes can change across machines.",
    },
    body: `If an image has to match an approved design, keep the image. If a button has to submit an order, exercise it. These checks can run on the same page.

| Approach | Example | Better than a geometry rule at |
| --- | --- | --- |
| Static CSS rules | [Stylelint](https://stylelint.io/) | Catching invalid declarations before the browser runs |
| Automated accessibility checks | [axe-core](https://github.com/dequelabs/axe-core) | Checking programmatic relationships and accessibility rules in the loaded page |
| Screenshot comparison | [Playwright](https://playwright.dev/docs/test-snapshots) | Detecting changes to artwork, shadows, and typography against a reference |
| Component review | [Chromatic](https://www.chromatic.com/docs/visual/) | Reviewing alternate states of a component with other people |
| An interaction test | [Playwright locators](https://playwright.dev/docs/locators) | Verifying that activating a particular button produces the right result |

A reviewer can also look at the picture. For a proposed font change, the harder question may be whether the hierarchy is easier to follow. A pixel count won’t decide it.`,
  },
  {
    id: "agent-and-ci-loop",
    label: "Keep the failure reproducible",
    body: `\`vlint look\` is for inspection. It returned a successful process status on our page with three findings. For a CI job, define the relevant states and views and use \`vlint check\`. It returns a failing status for unaccepted findings. Include the open menu if that’s where the issue lives. A run that stops before opening the menu can’t see it.

A useful review comment on this change would say “Remove the article’s bottom margin. The wrapper supplies 10 pixels already. Keep the footer full width.” The next developer has both a measurement to reproduce and a reason to preserve the part that looked unusual.

For a longer test, follow one action across pages in [user journeys and visual regression](/compare/user-journey-verification-vs-visual-regression).`,
  },
]);
