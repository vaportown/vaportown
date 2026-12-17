// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import { VLINT_ENFORCED_FINDINGS, type VlintFindingId } from "@vaportown/contracts";
import { REPOS, VLINT_VERSION } from "./product";
import { agentMarkdown, fenced, GUIDE_START, setupMarkdown, vlint, VLINT_SETUP } from "./guide-setup";
import { VLINT_NAV_ITEMS, resolveVlintDocSlug, type VlintNavItem } from "./vlint-nav";

interface VlintGuide {
  readonly lead: string;
  readonly sections: readonly {
    readonly heading: string;
    readonly id: string;
    readonly body: string;
  }[];
}

export type VlintDocPage = VlintNavItem & VlintGuide;

// The offline recipe uses the first two commands and supplies its own local fixture.
const install = vlint.command.split(" &&\n").slice(0, 2).map(line => line.trim()).join("\n");
const release = `${REPOS.vlint}/blob/v${VLINT_VERSION}`;

export const VLINT_TITLE = vlint.title;
export const VLINT_OVERVIEW = { title: VLINT_TITLE, description: vlint.lead } as const;
export const VLINT_INSTALL = { npm: vlint.command, bun: vlint.bun } as const;
export const RECEIPT_FINDING = vlint.output;
// watch[tools.vlint.exit]
export const VLINT_STATUS = "A completed `vlint look` exits 0 even when it reports a problem. Open the PNGs listed in the report. To fail a build on unaccepted findings, name the pages in your config and run `vlint check`.";

export const VLINT_SECTIONS = {
  example: GUIDE_START,
  "first-look": "Read the first result",
  ...Object.fromEntries(VLINT_SETUP.map(({ id, heading }) => [id, heading])),
  receipt: "Where did the cents go?",
  // watch[tools.vlint.findings]
  findings: `What the ${VLINT_ENFORCED_FINDINGS.size} findings mean`,
  compare: "Which test would catch the mistake?",
  docs: "Guides, recipes, and CLI reference",
  faq: "Visual linting FAQ",
} as const;

export const VLINT_FINDINGS_GROUPS = [
  {
    group: "Layout and spacing",
    items: [
      { kind: "page-scroll", summary: "The page scrolls sideways. Up to three elements can help you locate the extra width." },
      { kind: "cut-off", summary: "An ancestor or the element itself clips text or a control. Ellipses and line clamps have exceptions." },
      { kind: "spill", summary: "Text extends past the left, right, or bottom of its painted box." },
      { kind: "overlap", summary: "Two pieces of text are painted on top of each other in the same layer." },
      { kind: "off-center", summary: "An icon sits high or low beside its text, or a single-line framed box holds its text off the vertical middle." },
      { kind: "uneven-gutter", summary: "A framed bar has an unusually large gap on one side. Look for a margin next to grid padding." },
      { kind: "edge-sliver", summary: "A full-width section ends 2 to 32 pixels above the bottom of the page, exposing the background." },
      { kind: "band-alignment", summary: "A header, footer, or compact framed bar breaks the side margins shared by the other page sections." },
      { kind: "floating-footer", summary: "A short page leaves a large gap below its footer." },
      { kind: "detached-heading", summary: "Bottom alignment pushes a heading far below the top of the text beside it." },
      { kind: "sticky-gap", summary: "Scrolling content shows through a gap above a fixed or sticky header or navigation bar." },
      { kind: "covered", summary: "A different element receives the click at the center of a control." },
    ],
  },
  {
    group: "Reading and reaching",
    items: [
      { kind: "contrast", summary: "Two captures suggest text falls below the contrast threshold of 4.5:1 for ordinary text or 3:1 for large text." },
      { kind: "small-target", summary: "A touch target falls below the configured size (24px by default) with another target close by." },
      { kind: "combobox", summary: "An expanded picker points to a missing or inaccessible list, or its highlighted option is inaccessible or outside that list." },
      { kind: "panel", summary: "An expanded button or selected tab names one panel in aria-controls, but that panel is missing or hidden from assistive technology." },
      { kind: "no-name", summary: "A control has no accessible name, or an image lacks an alt attribute." },
    ],
  },
  {
    group: "Content",
    items: [
      { kind: "image", summary: "An image failed to load, or object-fit: fill stretched it more than 8% from its natural aspect ratio. The stretch check skips SVG URLs and needs both content dimensions to exceed 24px." },
      { kind: "blank", summary: "The page shows no text, picture, or control." },
      { kind: "document", summary: "Check the page title, touch viewport tag, response status, and content type." },
      { kind: "error-overlay", summary: "vlint found a Vite, Next.js, or webpack dev-server error overlay in the document." },
    ],
  },
  {
    group: "Behavior",
    items: [
      { kind: "console", summary: "The console logged an error or the page threw an uncaught exception. Repeated messages share a count." },
      { kind: "request", summary: "A request failed or a resource returned an unexpected 4xx or 5xx response. Check the document status separately." },
      { kind: "outside", summary: "An outside finding can point to an unexpected browser request, a redirect, or a call to a local upstream with no matching reply." },
      { kind: "load", summary: "The page failed to load due to a network error, timeout, or blocked redirect." },
      { kind: "busy", summary: "Requests stayed open too long, a check timed out, or vlint could not verify the page size. If the size changes during both measurements, vlint skips the contrast check." },
      { kind: "expect", summary: "The expected selector, text, or condition did not hold." },
      { kind: "steps", summary: "An interaction or --then script failed or exceeded the timeout." },
    ],
  },
] as const;

const moreChecks = [
  ["Is the CSS valid under our rules?", "[Stylelint](https://stylelint.io/)", "A declaration and the rule it violates. A fixed width can be valid CSS and push a total off screen."],
  ["Which component variants changed?", "[Chromatic](https://www.chromatic.com/docs/visual/)", "Compare snapshots of the stories or tests that exercise those variants."],
  ["Who should approve a changed receipt?", "[Percy](https://www.browserstack.com/docs/percy/overview/visual-testing-basics) or [Argos](https://argos-ci.com/docs/overview)", "Review the visual changes in a build before accepting a new baseline."],
  ["Can the amount vary while the layout stays fixed?", "[Applitools Eyes](https://applitools.com/docs/eyes/concepts/working-with-eyes/match-levels)", "Set a match level for the amount region. Keep a separate assertion for the value."],
  ["Does the panel expose the right structure?", "[Playwright ARIA snapshots](https://playwright.dev/docs/aria-snapshots)", "Compare roles and names with an expected tree. Check the order in which a person can reach them too."],
  ["Can I open and close Shipping?", "[A browser test and vlint walk](/vlint/docs/user-journeys)", "The test operates the disclosure and checks the amount. The journey pairs each step with its screenshot."],
  ["Can a buyer tell what they paid?", "A reader trying the receipt", "Ask them to find shipping and the final amount without hints. Record where they hesitate."],
] as const;

function table(headers: readonly string[], rows: readonly (readonly string[])[]) {
  return [headers, headers.map(() => "---"), ...rows].map((row) => "| " + row.join(" | ") + " |").join("\n");
}

export const VLINT_COMPARISON = vlint.comparison;

export const VLINT_FAQ_ITEMS = [
  {
    q: "Can I test a page before I have a screenshot?",
    a: "Yes. vlint measures the page in Chromium. It can report horizontal scrolling on the first run. It also saves pictures so you can judge the result and see which content is hard to reach.",
  },
  {
    q: "Does a successful look mean the page passed?",
    a: "A look can find a problem and exit successfully. Use vlint check in a build. It returns 1 when a finding needs attention.",
  },
  {
    q: "How much of the page does it inspect?",
    a: "Screenshots and contrast checks cover up to the first 12,000 pixels. In a panel with its own scrollbar, the picture shows the portion in view. Add a state that scrolls the panel to its last row.",
  },
  {
    q: "Will it catch every accessibility problem?",
    a: "No. It can flag a missing control name, a covered button, or text that looks too faint. A named button can have the wrong name. Try the flow by keyboard and with a screen reader.",
  },
  {
    q: "What runs on a native app?",
    a: "The project’s own test runner operates the app. A journey tells vlint which command to run and which pictures to expect. Browser layout rules apply to web pages in Chromium.",
  },
] as const;

// Some findings apply to several examples. Pick one per finding without
// loading the full vocabulary on the guide. The page tests check both directions.
export const VLINT_EXAMPLES: Partial<Record<VlintFindingId, string>> = {
  "page-scroll": "/vocab/defects/horizontal-overflow",
  "cut-off": "/vocab/defects/text-clipping",
  spill: "/vocab/defects/flex-blowout",
  overlap: "/vocab/defects/element-overlap",
  "off-center": "/vocab/defects/off-center-alignment",
  "uneven-gutter": "/vocab/defects/uneven-gutter",
  "edge-sliver": "/vocab/defects/edge-sliver",
  "floating-footer": "/vocab/sticky-footer",
  covered: "/vocab/defects/occluded-control",
  contrast: "/vocab/defects/low-contrast-surface",
  "small-target": "/vocab/defects/cramped-touch-target",
  combobox: "/vocab/defects/broken-combobox-popup",
  panel: "/vocab/accordion",
  "no-name": "/vocab/defects/missing-accessible-name",
  image: "/vocab/defects/stretched-image",
};

export const VLINT_EXAMPLE_HINT = "Open a linked finding to see the problem and try a fix.";

export const VLINT_RULES = [
  VLINT_EXAMPLE_HINT,
  ...VLINT_FINDINGS_GROUPS.map(({ group, items }) =>
    "### " + group + "\n\n" + table(["Finding", "What to check"], items.map(({ kind, summary }) => {
      const example = VLINT_EXAMPLES[kind];
      const name = "`" + kind + "`";
      return [example ? `[${name}](${example})` : name, summary];
    })),
  ),
].join("\n\n");

const guides: Record<(typeof VLINT_NAV_ITEMS)[number]["slug"], VlintGuide> = {
  "quickstart": {
    lead: "A buyer sees $22.00 on one phone and has to scroll sideways to read the total on another. Run the same receipt at both widths and find the CSS rule responsible.",
    sections: [
      {
        id: "install",
        heading: "Run the receipt at two widths",
        body: `Use Node 22.18 or later on macOS or Linux. Start in an empty directory. The [receipt](/examples/receipt.html.txt) and [configuration](/examples/receipt.config.mjs) use local files. Read both before you run them. The configuration starts a static server for the exercise.

\`\`\`bash
npm init -y
${install}
mkdir fixture
curl -fsS https://vapor.town/examples/receipt.html.txt -o fixture/receipt.html
curl -fsS https://vapor.town/examples/receipt.config.mjs -o vlint.config.mjs
npx vlint look receipt --at narrow,phone
\`\`\`

In an app that already uses Playwright, keep its version and use \`npx playwright install chromium\`. You can inspect a running app directly with \`${vlint.app}\`. Substitute its address.`,
      },
      {
        id: "what-prints",
        heading: "Why the report names the heading",
        body: `At 390px the receipt fits. At 320px the page extends 36 pixels beyond the screen. Look at the two different distances in the report.

\`\`\`text
${RECEIPT_FINDING}
\`\`\`

The receipt starts 16 pixels from the left. Its border box is 340 pixels wide, so its right edge lands at 356. Subtract the 320-pixel viewport and you get **36 pixels of extra page width**.

The heading ends 17 pixels inside that border, one pixel for the border and 16 for the padding. That puts its own edge at 339, **19 pixels** beyond the screen. Shrinking the heading would leave the receipt exactly where it was.

Open \`.vlint/look/receipt.narrow.png\` and \`.vlint/look/receipt.phone.png\` to see what a buyer sees. On a long page, screenshots and contrast checks cover the first 12,000 pixels.`,
      },
      {
        id: "fix",
        heading: "Keep the preferred width when it fits",
        body: `Add a maximum to the box that sets the width. The example includes this fix under \`.receipt:target\`. The \`fitted\` state adds \`#fit\` to the address to turn it on.

\`\`\`css
.receipt {
  box-sizing: border-box;
  width: 340px;
  max-width: 100%;
}
\`\`\`

At 320px, two 16px margins leave 288px for the receipt. At 390px, there is room for the full 340px. The total is visible at both sizes.`,
      },
      {
        id: "check",
        heading: "Make the failure count in a build",
        body: `Run these commands separately in the unchanged example. The first should fail.

\`\`\`bash
npx vlint check receipt
npx vlint check fitted
\`\`\`

The first command returns 1. The second returns 0. A successful \`look\` means the inspection ran, even if it found a problem.

For a final test, move \`max-width: 100%\` into the base \`.receipt\` rule and remove the \`:target\` rule. Run \`npx vlint check\`. Both states should pass. [Set up your own page](/vlint/docs/setting-up), or [test the Shipping control](/vlint/docs/user-journeys).`,
      },
    ],
  },
  "findings": {
    lead: "A selector tells you where vlint saw a problem. To find the cause, compare that element with its parent and repeat the check in a second view.",
    sections: [
      {
        id: "layout",
        heading: "Look up the finding",
        body: `For the [sample receipt](/vlint/docs/quickstart), start with the whole document. Scoping the inspection to the heading would skip the page width test.

\`\`\`bash
npx vlint look receipt --at narrow,phone
\`\`\`

${VLINT_RULES}`,
      },
      {
        id: "layout-example",
        heading: "Which box should change?",
        body: `If the whole receipt scrolls sideways, compare the outer box with the viewport. If the amount stops halfway through a digit inside a box that fits, inspect the box that clips it. If the amount extends past a painted border, check which element paints that border.

An ellipsis can hide the only digits that distinguish two orders. The \`cut-off\` rule makes exceptions for intentional ellipses and line clamps. Add an assertion for the information a person needs, such as the last four digits.`,
      },
      {
        id: "uneven-gutter",
        heading: "When a gap counts as uneven",
        body: `Imagine a summary bar with 10px below it. Above it, the preceding card has a 10px bottom margin and the grid adds another 10px. Both gaps look reasonable in their own style rules. Together they leave twice as much space on one side.

The \`uneven-gutter\` rule looks for a framed bar 28 to 120 pixels tall between two painted surfaces. It compares gaps from 4 to 48 pixels. A difference must be at least 4 pixels and the larger gap at least 1.35 times the smaller. The rule also looks for two sources of spacing on one side or a repeated spacing pattern nearby.

Toggle the margin in developer tools. If the gap falls from 20 to 10, check adjacent cards before you remove the margin from a shared component.`,
      },
      {
        id: "edge-sliver",
        heading: "Where a strip below the footer comes from",
        body: `A full-width footer can end a few pixels early when the body adds bottom padding. Inspect the whole page. The \`edge-sliver\` rule looks for a bottom surface at least 80px tall followed by 2 to 32 pixels of empty space from padding or a margin. An inset card, or text below the band, changes the diagnosis.`,
      },
      {
        id: "contrast",
        heading: "Read a contrast result",
        body: `The same white label can pass over the dark area of a photo and fail when a narrower crop puts it over the sky. vlint captures the text and then hides the glyphs to sample the background. Compare both views and inspect the picture at the reported location.

On a long page the check covers the first 12,000 pixels. When more than ten contrast findings share a color pair and threshold, the text report counts the rest. Use \`--json\` for the full list.

The [WCAG contrast criterion](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) sets a minimum of 4.5:1 for ordinary text and 3:1 for large text, with exceptions. Near the cutoff, check the colors directly. Use the [quickstart](/vlint/docs/quickstart#install) project and save this file as \`fixture/labels.html\`.

\`\`\`html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Button labels</title>
<body style="background:white;font:16px/1.5 sans-serif">
  <p style="color:#01819b">First build</p>
  <p style="color:#01829b">Second build</p>
  <p style="color:#01849b">Third build</p>
</body>
\`\`\`

Run \`npx vlint look /labels.html --at desktop,phone\` from the directory containing \`vlint.config.mjs\`. On Chromium 159, vlint ${VLINT_VERSION} reported “Third build” in both views. The [color contrast checker](/tools/theme-contrast-checker) gives 4.55:1, 4.499:1, and 4.40:1 in order. The last two fall short of the minimum.

Why the difference? The [pixel check](${release}/src/contrast.ts) samples the background under the text. It allows a margin of 0.05 before reporting a finding. WCAG uses the full ratio. Use the screenshot to locate a suspect surface and the calculated ratio to decide a close case. Inspect placeholder text separately.`,
      },
      {
        id: "accepting",
        heading: "Record an exception someone can revisit",
        body: `Start with the [rule definitions for this release](${release}/docs/findings.md). If the design deliberately ends a full-width section above a narrow strip of page color, put a specific entry on that state. Inspect the finding first to choose a phrase unique to that strip.

\`\`\`js
accept: [{
  finding: "edge-sliver",
  match: "footer.receipt-end",
  why: "The print preview includes the bottom trim mark. We compare it with the proof."
}]
\`\`\`

Use this fragment only if the report contains that selector. Run \`npx vlint check\` across all states to find exceptions that match nothing. Remove one when the design or markup changes.`,
      },
    ],
  },

  "how-it-works": {
    lead: "A receipt with no total can fit every phone. Tell vlint what should have loaded before you ask whether it fits.",
    sections: [
      {
        id: "world",
        heading: "Give the page an order to show",
        body: `Suppose the browser asks for \`/api/order\`. When that request fails, the page displays a short apology. A layout test could pass on the apology. A state that supplies the order and requires the total will tell you which screen it reached.

For a local run, vlint checks an HTTP request it routes against your replies first, then block rules, the app origin, and allow rules, in that order. If none match, it stops the request and reports an outside finding. A reply can target a method and path. The most specific matching reply takes precedence.

If the server fetches the order before it sends HTML, a browser reply arrives too late. Point the server at a [local stand-in](/vlint/docs/setting-up#server) for the upstream service. A browser rule cannot control a separate server process. When vlint starts the stand-in, its report includes calls to that upstream. A missing reply there can produce an outside finding too.`,
      },
      {
        id: "look",
        heading: "Read five kinds of evidence",
        body: `| If you see | What vlint examined | What to try |
| --- | --- | --- |
| A heading beyond the screen | Element boxes and rectangles for individual lines of text | Compare the heading with its parent before changing the font. |
| A button you can see but cannot press | The element at the center of the control as the page scrolls | Look for the sticky bar or overlay that takes the click. |
| A pale total over a photograph | Two captures of the same line, one with the glyphs hidden | Check where the background changes behind the text. |
| A blank entry in the outline | Roles, names, and document information | Compare the control’s accessible name with its visible label. |
| A short page where the order should be | Requests, responses, console errors, and any expectations you supplied | Fix the missing data or the assertion before tuning the layout. |

**Console and network.** If the order request returns an unexpected 503, look for a \`request\` finding. A fixture that deliberately replies with 503 tests the error screen. The main document’s status has its own \`document\` check.

The report lists up to four distinct request failures and counts the rest. It filters aborted requests, requests blocked by the client, and script refusals Chromium labels as a policy violation with scripts disabled. It groups repeated console errors and skips “Failed to load resource” messages that duplicate network errors.

vlint captures the viewport and outline after the text checks and assertions. If an assertion fails, the screenshot can show the failure. If the assertion times out, vlint skips that capture.`,
      },
      {
        id: "limits",
        heading: "Know where the inspection stops",
        body: `- Pictures and contrast cover at most the first 12,000 pixels. A panel with its own scroll position needs a state that brings its last row into view.
- The check for covered controls starts at the top and samples up to 80 scroll positions. Built-in views advance by half a screen, covering about 40 screens. A report note tells you if this pass stopped before the bottom. With steps or \`--then\`, set \`scroll: true\` on the state to enable the pass.
- A quiet network can precede a delayed render. Use \`ready\` for a visible element and \`see\` for the text you expect.
- Browser checks run in Chromium. Use the browsers and devices your readers rely on to investigate differences in fonts, touch, or platform controls.`,
      },
      {
        id: "network",
        heading: "What changes on a deployment",
        body: `Use the final origin after redirects. On a deployment, the app answers its own requests unless a block rule matches. A local reply for the app cannot replace that response. A state with its own replies or steps can be skipped by \`check\` or refused by \`look\` unless you explicitly mark it safe for live use. Review the skipped states before counting coverage.

A redirect can reach an allowed host beyond the path you intended. An outside finding can describe a redirect that went through. States in a run share the browser’s host permissions for redirects. Keep distinct permissions in separate runs. The [release notes on routing](${release}/README.md#config) describe the boundary.`,
      },
    ],
  },
  "how-it-compares": {
    lead: "A new receipt can be too wide. A redesigned receipt can use the wrong logo. A receipt that looks perfect can show the wrong amount. Each calls for a different test.",
    sections: [
      {
        id: "matrix",
        heading: "Choose the failure you want to catch",
        body: `Start with the cheapest observation that would settle the question. The examples below describe the part of each tool you would use, based on its documentation. Some tools cover more than one row.

${VLINT_COMPARISON}

### More ways to check a receipt

${table(["Question", "Start with", "What to inspect"], moreChecks)}`,
      },
      {
        id: "vision-models",
        heading: "What a picture can tell you",
        body: `Show a reviewer the receipt with Shipping open. Ask which price looks final. A person or a vision model can point to competing headings or weak emphasis. That gives you a hypothesis to try with a buyer.

For the exact distance beyond the screen, inspect the layout. A screenshot ending halfway through a digit contains no pixels from the unseen part. In the [quickstart](/vlint/docs/quickstart#what-prints), the heading extends 19px beyond the viewport while the receipt extends 36px. The choice of box changes the answer.`,
      },
      {
        id: "baselines",
        heading: "When to keep the screenshot test",
        body: `Once a designer approves the receipt, keep a reference image for changes a rule cannot infer, such as a different wordmark. Use an assertion on a known order to verify that $18 plus $4 comes to $22. A picture can match an approved mistake.

If you use [Playwright screenshot assertions](/compare/playwright-tohavescreenshot-vs-visual-linting), hold the operating system, browser, and fonts steady between captures. A changed rendering environment can move text even with identical CSS.

For a decision about review workflow, compare [hosted screenshot services](/compare/applitools-percy-chromatic-alternatives). For an interaction that can fail between two good screenshots, compare [journey tests with visual regression](/compare/user-journey-verification-vs-visual-regression).`,
      },
    ],
  },
  "setting-up": {
    lead: "Name the screen you want and the conditions that put it there. A state chooses what to display. A view chooses the screen size, theme, and input mode.",
    sections: [
      {
        id: "config",
        heading: "Start with two ways to read the same order",
        body: `Use the files from the [quickstart](/vlint/docs/quickstart). Save this as \`open.mjs\` next to \`vlint.config.mjs\` and run \`npx vlint check --config open.mjs\`.

\`\`\`js
export default {
  app: { static: "fixture" },
  views: ["narrow", "phone"],
  states: {
    paper: {
      url: "/receipt.html#fit",
      javascript: false,
      see: ["Order receipt", "$22.00"],
    },
    shipping: {
      url: "/receipt.html#fit",
      ready: "summary",
      async steps(page) {
        await page.locator("summary").click();
      },
      see: ["Standard delivery, 3 to 5 days", "$22.00"],
    },
  },
};
\`\`\`

Expect four inspections. The \`paper\` state checks the server’s HTML without client scripts. The \`shipping\` state waits for the control, opens it, and looks for the estimate. Each runs at 320px and 390px.

For an app that is already running, change \`app\` to \`{ url: "http://127.0.0.1:3000" }\` and use paths the app serves. A TypeScript config can import relative files with explicit extensions. Node reads that file outside your bundler.`,
      },
      {
        id: "browser",
        heading: "Test an unavailable order",
        body: `In an app that calls \`GET /api/order\` from the browser, add this entry under \`states\`. Replace the URL, response shape, and retry text with the ones your app uses.

\`\`\`js
unavailable: {
  url: "/orders/42",
  world: {
    replies: {
      "GET /api/order": { status: 503, json: { retry: true } }
    }
  },
  see: ["Try again"],
}
\`\`\`

The API response is deliberate. If the **document** itself should return 503, put \`status: 503\` on the state as well. Test the success case separately so an error page cannot pass for a receipt.`,
      },
      {
        id: "server",
        heading: "When the server makes the request",
        body: `Browser replies cannot intercept a request the app server makes while it prepares HTML. Use a local upstream and pass its address to the server you start. Here the app reads \`ORDERS_URL\` and requests \`/orders/42\` from it. Adapt the command and response to that contract.

\`\`\`js
export default {
  app: {
    command: "node server.mjs",
    env: { ORDERS_URL: "{upstream.orders}" },
  },
  world: {
    upstreams: {
      orders: { "GET /orders/42": { json: { totalCents: 2200 } } },
    },
  },
  states: { paid: { url: "/orders/42", see: ["$22.00"] } },
};
\`\`\`

The app should listen on the \`PORT\` environment variable that vlint sets. Use synthetic orders so a replay can run without a customer session.`,
      },
      {
        id: "state-data",
        heading: "Keep each difference visible",
        body: `Use \`storage\` for local storage, \`session\` for session storage, and \`cookies\` for test cookies. Set \`clock\` when the wording depends on a date. Change one value at a time. A screenshot of “tomorrow” means little if the reader cannot reproduce which day it was.

For a third screen size, add a view. For a different order or a different stage in checkout, add a state. For a sequence with an expected result at each step, [write a journey](/vlint/docs/user-journeys).`,
      },
    ],
  },
  "for-coding-agents": {
    lead: "Give the agent an example that fails, an example that must keep working, and a way to tell the two apart. You can use this brief with any agent that can run the project’s commands.",
    sections: [
      {
        id: "agent-loop",
        heading: "Ask for a change you can verify",
        body: `Start with the unedited [sample receipt](/vlint/docs/quickstart). Keep the order data and the test definitions out of the change.

\`\`\`text
Make the total readable without horizontal scrolling at 320px.
Keep the receipt 340px wide at 390px. Preserve both 16px margins
when the receipt shrinks. Keep Shipping operable by keyboard.

Run npx vlint look receipt --at narrow,phone first.
Change the receipt CSS in fixture/receipt.html.
Do not hide overflow, shorten the amount, or suppress a finding.
Return the dimensions before and after, the check result, and
the path to each screenshot.
\`\`\`

The narrow receipt should shrink from 340px to 288px. The wide one should stay 340px. If both shrink, the change lost the preferred width. If the page stops scrolling while the cents remain hidden, the change failed the buyer.`,
      },
      {
        id: "evidence",
        heading: "Compare the same views before and after",
        body: `Run the first command before the edit. Run the others after it.

\`\`\`bash
npx vlint snap receipt
npx vlint diff receipt
npx vlint check receipt
npx vlint look receipt --at narrow,phone
\`\`\`

Read the diff for changes outside the amount. Open the narrow screenshot and find the cents. If you have the [delivery journey](/vlint/docs/user-journeys), replay it too. A command log alone cannot show you whether the focus ring is visible.`,
      },
      {
        id: "skill",
        heading: "Reuse the workflow in a project",
        body: `The package includes a [vlint skill](${release}/skills/vlint/SKILL.md). Read the installed copy, then use the skills directory your agent recognizes. For a Claude Code project with no local vlint skill, run the following from the project root.

\`\`\`bash
mkdir -p .claude/skills
cp -R node_modules/@vaportown/vlint/skills/vlint .claude/skills/
\`\`\`

Keep the commands and expected evidence in the project brief for Codex, Antigravity, Cursor, or another agent. If the checkout includes a journey map, start with \`npx vlint map --summary\`. Review the listed commands before asking the agent to run them.`,
      },
    ],
  },
  "user-journeys": {
    lead: "A buyer checks when an order will arrive, closes the estimate, and reads the total. Replay those three steps and inspect what the screen shows after each one.",
    sections: [
      {
        id: "map-and-walk",
        heading: "Read the steps before running them",
        body: `Start in the [receipt project](/vlint/docs/quickstart). Review the [journey map](/examples/receipt.journeys.json) and the [test it runs](/examples/receipt.walk.mjs). Save them beside the configuration.

\`\`\`bash
curl -fsS https://vapor.town/examples/receipt.journeys.json -o vlint.journeys.json
curl -fsS https://vapor.town/examples/receipt.walk.mjs -o receipt.walk.mjs
npx vlint map --summary
npx vlint map delivery
\`\`\`

The map names a starting screen, three actions, their expected results, and three image files. Reading the map validates the listed sources without starting the test. The runner opens the local receipt in Playwright at 320px with the CSS fix enabled.`,
      },
      {
        id: "replay",
        heading: "Replay the disclosure",
        body: `Once you have reviewed the command in a trusted checkout, run the journey.

\`\`\`bash
npx vlint walk delivery
\`\`\`

Open the evidence directory printed at the end and compare the images in order.

| Image | Look for | What the test checks |
| --- | --- | --- |
| \`receipt.png\` | The total, including both decimal places | The estimate is hidden and $22.00 is visible. |
| \`delivery.png\` | The new line below Shipping | Selecting Shipping reveals the 3 to 5 day estimate. |
| \`closed.png\` | Focus on the Shipping control | Pressing Enter hides the estimate again. |

The test also checks the total and the page width at each step. You judge the focus ring from the last picture. A declared image can exist even if its contents look wrong.`,
      },
      {
        id: "failure",
        heading: "Prove the test would catch the wrong amount",
        body: `In a copy of the fixture, change only \`$22.00\` to \`$21.00\`. Run the journey again. The first assertion about the amount should fail. Read \`replay.log\` for the assertion and \`walk.json\` for the outcome. Restore the total and repeat.

If several journeys share a command and working directory, one replay can supply all their pictures. Check \`npx vlint map --summary\` before counting coverage. Missing or empty required images fail the affected journey.`,
      },
      {
        id: "native",
        heading: "Use the same map for a native app",
        body: `Replace the example’s Node command with the project’s native test command. Let the platform runner create the fixture, operate the controls, and assert the result. Write the named images under \`VLINT_WALK_DIR\`. The host needs the platform’s test tools.

A native walk can confirm that its runner passed and produced pictures. It does not apply Chromium’s geometry checks to those pictures. See the [journey and visual regression comparison](/compare/user-journey-verification-vs-visual-regression) for the difference.`,
      },
    ],
  },
  "in-ci": {
    lead: "A build should fail when the total disappears. Start with a receipt that passes, introduce one known error, and confirm that the job stops for the right reason.",
    sections: [
      {
        id: "github-actions",
        heading: "Run a named state in GitHub Actions",
        body: `Commit the [quickstart](/vlint/docs/quickstart) files, \`package.json\`, and \`package-lock.json\`. The sample contains a deliberately oversized receipt and a fitted one. Run \`fitted\` in this job so the teaching example stays useful.

Save this as \`.github/workflows/receipt.yml\`. The sample serves static HTML. If your project serves compiled files, build them before the check.

\`\`\`yaml
name: Receipt layout
on: [pull_request]
permissions:
  contents: read
jobs:
  visual:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7
        with:
          node-version: 24
      - run: npm ci
      - run: npx playwright-core install --with-deps chromium
      - run: npx vlint check fitted
\`\`\`

The lockfile selects the Playwright version. The [browser installation step](https://playwright.dev/docs/ci) installs Chromium and its system dependencies. In a project where every named state should pass, use \`npx vlint check\` to include them all.`,
      },
      {
        id: "failure",
        heading: "Verify the job before relying on it",
        body: `Run \`npx vlint check receipt\` locally against the unedited fixture. Expect \`page-scroll\` in the narrow view and status 1. With \`fitted\` you should see status 0. If you apply the fix to the base rule, both states should pass.

A failing job needs the state name, view, finding, and browser version. Reproduce it with \`npx vlint look receipt --at narrow\` and inspect the picture. Use \`check\` to decide whether to pass the build. A completed \`vlint look\` exits 0 even when it reports a problem. \`vlint check\` exits 1 for unaccepted findings.`,
      },
      {
        id: "evidence",
        heading: "Keep the evidence you will use",
        body: `Save the check log. For a [journey](/vlint/docs/user-journeys), keep the printed run directory with \`walk.json\`, \`replay.log\`, and its pictures. Use synthetic data before uploading images or logs.

For invalid input (2), read the command and configuration. For a startup failure (3), use \`npx vlint doctor\` to check Chromium, then check the app’s start command. See the [exit code table](/vlint/docs/reference#exit-codes).`,
      },
    ],
  },
  "recipes": {
    lead: "A phone and a desktop can both pass while a width in between breaks. Pick a boundary, check both sides, and look at the content that changed.",
    sections: [
      {
        id: "widths",
        heading: "Measure the last pixel of overflow",
        body: `Use the original [receipt](/vlint/docs/quickstart) before moving the fix into the base rule. Ask Chromium for the width of the document in four views.

\`\`\`bash
npx vlint look receipt --at 354x640,355x640,356x640,372x640 --then 'return page.evaluate(() => document.documentElement.scrollWidth)'
\`\`\`

| Viewport | Document | What happened in vlint ${VLINT_VERSION} |
| --- | --- | --- |
| 354px | 356px | The report names 2px of sideways scrolling. |
| 355px | 356px | No finding. The rule tolerates one pixel. |
| 356px | 356px | The receipt touches the right edge. |
| 372px | 372px | Both 16px margins fit. |

The last two pages both pass. Only the last one has the intended spacing. If the right margin matters, measure the receipt’s bounding box or compare a picture with an approved reference. Change \`receipt\` to \`fitted\` in the command to try the fix.`,
      },
      {
        id: "dark",
        heading: "Open the control in a dark view",
        body: `\`\`\`bash
npx vlint look fitted --at phone.dark --then 'await page.locator("summary").click()'
\`\`\`

The fixture specifies a white background. Selecting a dark view changes the browser preference. It cannot invent a dark theme for the page. If your app uses a theme attribute, set it in a custom view and check the resulting screen.

\`\`\`js
views: [{
  name: "midnight",
  width: 390, height: 844, touch: true,
  scheme: "dark", attrs: { "data-theme": "midnight" }
}]
\`\`\`

Inspect text over photographs and chart labels separately. For a chart painted on a canvas, supply assertions on the underlying data and review the captured image. The individual labels are outside the DOM.`,
      },
      {
        id: "map-and-replay-a-user-journey",
        heading: "Connect a command to an expected result",
        body: `The [delivery walk](/vlint/docs/user-journeys) includes a map, images, and a Playwright runner. For a project that already has the \`shipping\` state from [the setup guide](/vlint/docs/setting-up), a shorter map can run the assertion directly. Put the config in \`vlint.config.mjs\` and use this as \`vlint.journeys.json\` in a separate copy.

\`\`\`json
{
  "version": 1,
  "journeys": {
    "estimate": {
      "title": "Check the delivery estimate",
      "start": "The order shows a closed Shipping control.",
      "steps": [
        { "action": "Open Shipping.", "expect": "The estimate and total are visible." }
      ],
      "run": ["vlint", "check", "shipping"],
      "sources": ["vlint.config.mjs", "fixture/receipt.html"]
    }
  }
}
\`\`\`

Run \`npx vlint map --summary\` and \`npx vlint walk estimate\`. This version depends on the state’s assertions. It declares no screenshot, so a passing walk cannot tell you how the open panel looks.`,
      },
      {
        id: "product-examples-in-a-guide-or-tour",
        heading: "Keep a guide’s screenshot tied to its test",
        body: `When the guide shows an open disclosure, use the image from the step that opens it. Record the journey name, step, source revision, and viewport with the chosen image. Compare the copy you intend to publish with that capture.

\`\`\`bash
cmp "$capture/delivery.png" public/guide/delivery.png
\`\`\`

Set \`capture\` to the printed evidence directory and substitute the path of your published image. A successful byte comparison establishes that the files match. Open the page at reading size as well. A crop, an out-of-date caption, or an unreadable amount can survive a byte comparison.`,
      },
    ],
  },
  "reference": {
    lead: "Use look to investigate a page and check to fail a build. Use map to read a journey and walk to run its test.",
    sections: [
      {
        id: "commands",
        heading: "Commands",
        body: `Run these through the project installation, for example \`npx vlint states\`. This reference describes vlint ${VLINT_VERSION}. Check \`npx vlint --version\` before comparing results.

| Command | What it does |
| --- | --- |
| \`vlint states\` | List the states and views in the project. |
| \`vlint look <url\\|state> [--at narrow,phone]\` | Inspect an address, path, or named state. Try \`vlint look receipt\` for the first view of the sample. |
| \`vlint check [state…]\` | Inspect selected states or every configured state across their views. A finding can fail the command. |
| \`vlint snap [state…]\` | Record a local reference before an edit. Keep the state and view names stable. |
| \`vlint diff [state…]\` | Describe changes since that snapshot and mark changed areas when both pictures are available. |
| \`vlint map [journey…]\` | Read a journey map. Add \`--summary\` for command groups, step counts, and image coverage. |
| \`vlint walk <journey…> \\| --all\` | Run named journeys, such as \`vlint walk delivery\`, or the whole map. Review the commands before running them. |
| \`vlint doctor\` | Check which Chromium will start and test browser network restrictions. |
| \`vlint --help\` | Print syntax, options, and built-in views. |`,
      },
      {
        id: "flags",
        heading: "Views and options",
        body: `Built-in sizes in CSS pixels are \`desktop\` (1440 × 900), \`tablet\` (820 × 1180), \`phone\` (390 × 844), and \`narrow\` (320 × 640). The last three use touch. A custom size such as \`355x640\` is useful at a boundary. Add \`.touch\` for touch behavior. Other suffixes include \`.dark\`, \`.light\`, \`.motion\`, and \`.forced-colors\`.

| Option | Where to use it |
| --- | --- |
| \`--at narrow,phone\` or \`--at all\` | Select views. With \`look\` the default is the first view only. |
| \`--in ".receipt"\` | Limit a look to part of the page. Whole-page rules such as \`page-scroll\` need the full document. |
| \`--then '…'\` or \`--then @steps.js\` | Run trusted Playwright code with \`page\` in scope before a look. Use \`page.evaluate\` for code that needs the document. |
| \`--full\` | Print the full outline on a look. |
| \`--url <origin>\` | Use a running app. Review [deployment behavior](/vlint/docs/how-it-works#network) for remote origins. |
| \`--allow <host>\` | Let the browser contact that outside host for this run. Repeat for additional hosts. |
| \`--config <file>\` | Select a config in place of automatic discovery. |
| \`--jobs <n>\` | Set browser concurrency. Defaults to four, or one with upstream fixtures. |
| \`--json\` | Return structured results. Works with journey commands too. |

The journey commands accept names, \`--json\`, and their own \`--summary\` or \`--all\` option. Use \`npx vlint map --summary\` to review the command groups before running them.`,
      },
      {
        id: "exit-codes",
        heading: "Exit codes",
        body: `| Status | Interpretation |
| --- | --- |
| 0 | A completed \`vlint look\` exits 0 even when it reports findings. A diff can show changes. Inspect the output. |
| 1 | \`vlint check\` exits 1 for unaccepted findings. A failed replay or a missing or empty required image makes \`vlint walk\` exit 1. |
| 2 | Invalid commands, arguments, or configuration give exit 2. Check spelling, paths, and names. |
| 3 | An app or browser startup error gives exit 3. The browser diagnostic also uses this status when it fails. |
| 130 or 143 | Interrupted by Ctrl-C or terminated by SIGTERM. |

For a [CI job](/vlint/docs/in-ci), test both a passing and a failing example. The [configuration reference](${release}/README.md#config) covers timeouts, storage, server commands, and accepted findings.`,
      },
    ],
  },
};

export const VLINT_DOC_PAGES: readonly VlintDocPage[] = VLINT_NAV_ITEMS.map((meta) => ({
  ...meta,
  ...guides[meta.slug],
}));

export function getVlintDocBySlug(slug: string): VlintDocPage | undefined {
  const resolved = resolveVlintDocSlug(slug);
  return VLINT_DOC_PAGES.find((doc) => doc.slug === resolved);
}

export function vlintHeadingIds(doc: VlintDocPage) {
  return new Map(doc.sections.map(({ heading, id }) => [heading, id]));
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

export function renderVlintSections(doc: VlintDocPage): string {
  return doc.sections.map(({ heading, body }) => `## ${heading}\n\n${body}`).join("\n\n");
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
    `- vlint: ${base}/vlint`,
    `- Index: ${base}/vlint/llms.txt`,
    "",
    "---",
    "",
    doc.lead,
    "",
    renderVlintSections(doc),
    "",
  ].join("\n");
}

export function renderVlintOverviewBody(origin: string): string {
  const base = origin.replace(/\/+$/, "");
  return [
    ...setupMarkdown(vlint, VLINT_SECTIONS["first-look"]), ...fenced(vlint.fit),
    vlint.fitted.replace("(#setting-up)", "(" + base + "/vlint#setting-up)"), "",
    VLINT_STATUS, "", ...agentMarkdown(vlint.prompt),
    ...VLINT_SETUP.flatMap(({ heading, body, command }) => ["## " + heading, "", body, "", ...fenced(command)]),
    "## " + VLINT_SECTIONS.receipt, "",
    `The [sample receipt](${base}/vlint/docs/quickstart) starts 16 pixels from the left and runs 340 pixels across. Try \`max-width: 100%\` on the receipt. It shrinks to 288px at the narrow width and keeps its full width on the other phone. Use \`vlint look\` to investigate and \`vlint check\` to fail a build.`, "",
    "## " + VLINT_SECTIONS.findings,
    "",
    VLINT_RULES,
    "",
    "## " + VLINT_SECTIONS.compare,
    "",
    VLINT_COMPARISON,
    "",
    "## " + VLINT_SECTIONS.docs,
    "",
    ...VLINT_DOC_PAGES.map((doc) => `- [${doc.title}](${base}${doc.mdPath}) ([HTML](${base}${doc.path})). ${doc.description}`),
    "",
    `[Read the engineering article](${base}/blog/visual-linting-without-screenshots) · [Browse the Markdown index](${base}/vlint/llms.txt) · [View source](${REPOS.vlint})`,
    "",
    "## " + VLINT_SECTIONS.faq,
    "",
    ...VLINT_FAQ_ITEMS.flatMap((item) => [`**${item.q}**`, "", item.a, ""]),
  ].join("\n");
}

export { vlintLlmsSection, vlintSitemapPaths, renderVlintStandaloneLlmsTxt } from "./vlint-nav";
