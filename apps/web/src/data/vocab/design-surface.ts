// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";
import { references } from "./references";

export const DESIGN_SURFACE_TERMS: readonly VocabTerm[] = [
  {
    slug: "design-tokens",
    term: "Design tokens",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "A design token gives a design decision a reusable name and value. A caption and an invoice date can both use the secondary text color. Change its value once for dark mode and both can follow.",
    whenToUse: ["Share an intentional relationship between components or platforms. A token name can tell someone why two values should change together."],
    whenNotToUse: ["Avoid joining values because they happen to be equal in one theme. A border and a disabled label may need different contrast in another."],
    anatomy: [
      { id: "value", label: "Value", role: "Store the underlying color, measure, or other typed value." },
      {
        id: "role",
        label: "Role",
        role: "Give the decision a name that describes where to use it, such as text.secondary.",
      },
      {
        id: "output",
        label: "Output",
        role: "Translate that decision into a CSS custom property or a platform-specific value. Check that consumers reference the intended role.",
      },
    ],
    confusedWith: [
      {
        slug: "color-semantic-roles",
        difference: "A semantic color is one kind of design token. A spacing or duration token can use the same naming and distribution system.",
      },
    ],
    manualCheck: "Give the secondary text role a conspicuous temporary value and list everything that changes. Restore the palette and measure both backgrounds in each theme.",
    vlintRules: [
      {
        finding: "contrast",
        defectLabel: "One color works on paper but disappears on a card",
        status: "enforced",
        expectedSignal: "Check each rendered foreground and surface combination. A token name carries no contrast guarantee.",
      },
    ],
    cssPrimitives: ["var(--text-secondary)"],
    agentPrompts: {
      vague: "Use our design system.",
      precise: "Give invoice dates and captions a shared secondary text token. Resolve it separately in light and dark themes. Keep the border on its own role. Show both components before and after a token change.",
    },
    faq: [
      {
        q: "Is a CSS variable a design token?",
        a: "A CSS custom property can carry one. It can also be a local implementation detail such as the current drag distance. The token describes a decision that consumers agree to share.",
      },
      {
        q: "Do tokens need a file format?",
        a: "A single site can start with named values in its styles. A shared format helps when design tools and multiple codebases need to exchange typed values and references.",
      },
    ],
    primaryKeyword: "design tokens",
    specimenKind: "surface-tokens",
    sources: [
      references["tokens-design-tokens-format-2025-10"],
      references["adobe-spectrum-design-tokens"],
      references["web-dev-color-roles"],
    ],
  },
  {
    slug: "optical-alignment",
    term: "Optical alignment in UI design",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "Optical alignment adjusts the visible mark after its box is aligned. A play triangle can look too far left inside a centered button because most of its ink sits on the left side of the triangle.",
    whenToUse: ["Compare a mark with the shapes beside it when a shared center line looks uneven. Inspect the artwork’s own padding before applying a local offset."],
    whenNotToUse: ["Keep the hit target and focus outline in their intended place. An offset chosen for a triangle rarely suits the pause bars beside it."],
    anatomy: [
      {
        id: "box",
        label: "Box",
        role: "Measure the button and the SVG viewport. Center those boxes first.",
      },
      {
        id: "ink",
        label: "Ink",
        role: "Compare the visible shape with a symmetric reference, such as a square.",
      },
      {
        id: "correction",
        label: "Correction",
        role: "Try a small offset on the mark and compare at the sizes the interface uses.",
      },
    ],
    confusedWith: [
      {
        slug: "baseline-grid",
        difference: "A baseline grid aligns repeated lines. Optical alignment considers the shape of the individual mark.",
      },
      {
        slug: "off-center-alignment",
        difference: "An off-center button can be a layout error. Resolve that error before tuning the position of the artwork.",
      },
    ],
    manualCheck: "Overlay the geometric centers, then hide the guides. Compare both versions at 16px and 32px beside Pause. Click close to each edge to confirm the target stayed put.",
    vlintRules: [
      {
        finding: "off-center",
        defectLabel: "An icon sits high or low beside a label",
        status: "enforced",
        expectedSignal: "This finding can flag vertical misalignment. The horizontal balance of a play triangle needs a visual judgment.",
      },
    ],
    cssPrimitives: ["align-items: center", "transform: translateX()"],
    agentPrompts: {
      vague: "Center this play button properly.",
      precise: "Center the button and its SVG viewport. Compare the triangle with a square, then move only the triangle one pixel toward its tip. Keep the button bounds, focus outline, and pause icon unchanged.",
    },
    faq: [
      {
        q: "Should every play icon move one pixel?",
        a: "Inspect the source artwork first. The designer may already have adjusted the path within its viewBox. A second correction would move it too far.",
      },
    ],
    primaryKeyword: "optical alignment",
    specimenKind: "optical-alignment",
    sources: [
      references["mdn-align-items"],
      references["mdn-getboundingclientrect"],
      references["nng-five-principles-of-visual-design"],
    ],
  },
  {
    slug: "tabular-numerals",
    term: "Tabular numerals",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "Tabular numerals give every digit the same advance width. When 11:11 changes to 12:08, the colon can stay in place even though the digits have different shapes.",
    whenToUse: ["Use them in clocks, counters, prices, and columns of numbers that update frequently. Keep the surrounding labels in their usual typeface."],
    whenNotToUse: ["A sentence in running text can keep proportional figures. For money with different decimal precision, align the decimal separator as well."],
    anatomy: [
      {
        id: "font",
        label: "Font",
        role: "Select a face that includes tabular figures and check the actual font used to render the digits.",
      },
      { id: "style", label: "Style", role: "Apply tabular-nums to the numeric run." },
      {
        id: "column",
        label: "Column",
        role: "Align numbers to the appropriate edge and reserve space for the longest units and signs.",
      },
    ],
    confusedWith: [
      {
        slug: "monospace-rhythm",
        difference: "A monospaced font fixes the advance of letters too. Tabular numerals can keep the letters proportional.",
      },
    ],
    manualCheck: "Alternate 11:11 with 88:88 and compare the width of the text itself. Disable the web font, then try 99:59 followed by 100:00.",
    vlintRules: [],
    cssPrimitives: ["font-variant-numeric: tabular-nums"],
    agentPrompts: {
      vague: "Stop the timer moving around.",
      precise: "Apply tabular numerals to the elapsed time only. Give minutes and seconds two digits. Reserve enough space for 59:59 and keep the adjacent Pause button stationary.",
    },
    faq: [
      {
        q: "Why does the number change width anyway?",
        a: "Confirm that the active font supports the feature. Tabular digits cannot reserve space for a new digit, thousands separator, currency symbol, or minus sign.",
      },
    ],
    primaryKeyword: "tabular numbers",
    specimenKind: "tabular-numerals",
    sources: [references["mdn-font-variant-numeric"], references["mdn-font-variant"]],
  },
  {
    slug: "text-wrap-balance",
    term: "Balanced text wrapping",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "Balanced wrapping asks the browser to distribute a short heading across lines of similar length. A heading that ends with one stranded word can gain a fuller second line without editing the words.",
    whenToUse: ["Use it for headings and short captions that wrap differently across screen sizes. Keep a readable line length too."],
    whenNotToUse: ["Long passages benefit from regular paragraph wrapping. Avoid depending on an exact break in a translation or treating a browser’s balancing strategy as a fixed layout."],
    anatomy: [
      {
        id: "measure",
        label: "Measure",
        role: "The available width sets the space in which the browser chooses breaks.",
      },
      {
        id: "breaks",
        label: "Breaks",
        role: "The browser works with the opportunities the text and language allow.",
      },
      {
        id: "box",
        label: "Box",
        role: "The text can occupy less of the last line’s available width without shrinking the element’s box.",
      },
    ],
    confusedWith: [
      {
        slug: "line-clamp",
        difference: "Balancing redistributes the words. Clamping hides content after a line limit.",
      },
      {
        slug: "tracking-and-leading",
        difference: "Tracking changes the distance between letters. Balancing chooses where lines break.",
      },
    ],
    manualCheck: "Resize until the heading first wraps. Compare both versions, then try the longest supported translation with wider letter spacing. Make sure a line has room to grow.",
    vlintRules: [],
    cssPrimitives: ["text-wrap: balance"],
    agentPrompts: {
      vague: "Fix the last word on the heading.",
      precise: "Apply text-wrap: balance to the article heading. Keep the words, font size, and column width unchanged. Remove manual line breaks that only fit the desktop version.",
    },
    faq: [
      {
        q: "Why do I see no change?",
        a: "A one-line heading already fits. A long unbreakable word may leave few choices, and engines can limit the number of lines they balance. Check the same heading at several widths.",
      },
    ],
    primaryKeyword: "text wrap balance",
    specimenKind: "text-wrap",
    sources: [references["mdn-text-wrap"], references["wcag-1-4-12"]],
  },
  {
    slug: "hairline-border",
    term: "Hairline border",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "A hairline is a thin rule that separates nearby areas. A one-CSS-pixel line can occupy several device pixels. Its apparent weight also depends on contrast and zoom.",
    whenToUse: ["Separate dense rows where extra shadow or padding would make comparison harder. Check the rule against the backgrounds on both sides."],
    whenNotToUse: ["When a border is the only visual cue that a field exists, give it enough contrast to identify the field. A barely visible decorative rule may be unsuitable."],
    anatomy: [
      {
        id: "width",
        label: "Width",
        role: "Start with one CSS pixel and inspect the result on the target display.",
      },
      {
        id: "color",
        label: "Color",
        role: "Choose a role appropriate to the job. A field boundary may need more contrast than a decorative divider.",
      },
      {
        id: "ownership",
        label: "Ownership",
        role: "Put the common edge on one neighbor so adjacent rules do not double up.",
      },
    ],
    confusedWith: [
      {
        slug: "elevation-and-shadow",
        difference: "A shadow can suggest that a panel floats above another. A border can mark a boundary on the same plane.",
      },
    ],
    manualCheck: "Inspect at normal and enlarged zoom on two displays. Remove the divider temporarily and check whether the adjacent input is recognizable without it.",
    vlintRules: [],
    cssPrimitives: ["border-width", "box-sizing: border-box"],
    agentPrompts: {
      vague: "Use thinner separators.",
      precise: "Give each invoice row except the last a single bottom border. Keep a separate, stronger boundary for the editable quantity. Preserve the row width at zoom.",
    },
    faq: [
      {
        q: "Does every border need 3:1 contrast?",
        a: "WCAG’s non-text contrast criterion applies to visual information needed to identify a control or its state, subject to exceptions. Decorative separators do not all have the same requirement. Identify what the line communicates.",
      },
    ],
    primaryKeyword: "hairline border css",
    specimenKind: "hairline-border",
    sources: [references["mdn-border-width"], references["wcag-1-4-11"], references["mdn-box-sizing"]],
  },
  {
    slug: "elevation-and-shadow",
    term: "Elevation and shadow",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "Elevation is the impression that one surface sits above another. A shadow can make a floating menu look separate from the table beneath it. The shadow cannot change which element gets a click.",
    whenToUse: ["Make a temporary layer recognizable over varied content. Combine the shadow with a distinct fill or edge that remains visible on a dark surface."],
    whenNotToUse: ["Use a divider for repeated rows that share one surface. A separate shadow under every row can obscure which item is floating."],
    anatomy: [
      {
        id: "surface",
        label: "Surface",
        role: "Choose an opaque enough fill to keep the underlying text from competing.",
      },
      {
        id: "shadow",
        label: "Shadow",
        role: "Vary the offset, blur, spread, and opacity to compare depth cues.",
      },
      {
        id: "boundary",
        label: "Boundary",
        role: "Check the edge independently. Forced color schemes can remove shadows.",
      },
    ],
    confusedWith: [
      {
        slug: "hairline-border",
        difference: "A thin border can show the edge of a field without implying that it floats.",
      },
      {
        slug: "stacking-context",
        difference: "The stacking context governs actual painting order. Shadow describes the appearance of depth.",
      },
    ],
    manualCheck: "Move the menu over text and blank cells, then remove the shadow. Check where the surface ends in light, dark, and forced colors. Test the first and last commands.",
    vlintRules: [],
    cssPrimitives: ["box-shadow", "outline"],
    agentPrompts: {
      vague: "Make the popup pop.",
      precise: "Give the floating menu an opaque surface, a border, and one shadow. Keep the table rows flat. In forced colors, retain a visible edge even if the shadow disappears.",
    },
    faq: [
      {
        q: "Does a larger shadow put the menu above a neighboring card?",
        a: "No. Inspect the competing stacking contexts. A shadow can also be clipped by an ancestor even when the menu body fits.",
      },
    ],
    primaryKeyword: "elevation ui",
    specimenKind: "elevation",
    sources: [
      references["mdn-box-shadow"],
      references["web-dev-elevation"],
      references["wcag-1-4-11"],
      references["mdn-forced-colors"],
    ],
  },
  {
    slug: "oklch-color",
    term: "OKLCH color",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "OKLCH describes a color by lightness, chroma, and hue. To try a more muted blue, keep the lightness and hue steady and reduce the middle number. You can change the intensity without guessing which RGB channel to move.",
    whenToUse: ["Build a palette where you want to compare one visual dimension at a time. Keep the resulting text and background together while you adjust them."],
    whenNotToUse: ["A lightness difference alone cannot establish the WCAG contrast ratio. Check the resulting colors on the intended display and surface."],
    anatomy: [
      {
        id: "lightness",
        label: "Lightness",
        role: "In oklch(62% 0.15 250), 62% sets the lightness in this color model.",
      },
      {
        id: "chroma",
        label: "Chroma",
        role: "The second value is the distance from neutral. A display may be unable to show the requested chroma.",
      },
      {
        id: "hue",
        label: "Hue",
        role: "The final number is an angle in degrees. At zero chroma there is no visible hue to rotate.",
      },
    ],
    confusedWith: [
      {
        slug: "wcag-contrast-ratio",
        difference: "OKLCH describes one color. A contrast ratio compares a foreground and background using relative luminance.",
      },
      {
        slug: "color-semantic-roles",
        difference: "A role such as warning decides where the color belongs. OKLCH is one way to specify its value.",
      },
    ],
    manualCheck: "Inspect both swatches in a color picker. Look for a gamut warning. Compare the text on the actual card and record the foreground and background values used for the measurement.",
    vlintRules: [],
    cssPrimitives: ["oklch(62% 0.15 250)", "color-mix(in oklch, ...)"],
    agentPrompts: {
      vague: "Tone down the blue.",
      precise: "Compare oklch(62% 0.15 250) with oklch(62% 0.08 250) on the same card. Hold type and background fixed. Check the displayed result and report text contrast in both themes.",
    },
    faq: [
      {
        q: "Why do two colors with the same lightness have different contrast?",
        a: "OKLCH lightness and WCAG relative luminance are different quantities. Chroma, hue, and gamut mapping can affect the RGB values that go into the contrast calculation.",
      },
    ],
    primaryKeyword: "oklch",
    specimenKind: "surface-tokens",
    sources: [references["mdn-oklch"], references["mdn-css-color-values"], references["wcag-1-4-3"]],
  },
  {
    slug: "wcag-contrast-ratio",
    term: "WCAG contrast ratio",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "A WCAG contrast ratio compares the relative luminance of two colors. On white, #01819b text reaches about 4.55:1. A one-unit increase in green to #01829b gives about 4.499:1, below the AA threshold for normal text.",
    whenToUse: ["Check text against the color directly behind it in each state, including a highlighted row, a hover treatment, and both color schemes."],
    whenNotToUse: ["A pair of palette values cannot describe every pixel behind translucent text on a photo. Inspect the rendered combination. A contrast result alone cannot certify a page."],
    anatomy: [
      {
        id: "colors",
        label: "Colors",
        role: "Use the foreground and the background where the text is painted. Resolve transparency first.",
      },
      {
        id: "ratio",
        label: "Ratio",
        role: "Add 0.05 to the lighter and darker relative luminances and divide the lighter adjusted value by the darker one.",
      },
      {
        id: "threshold",
        label: "Threshold",
        role: "Use the unrounded result. AA generally calls for 4.5:1 for normal text and 3:1 for large text.",
      },
    ],
    confusedWith: [
      {
        slug: "low-contrast-surface",
        difference: "A low-contrast label is a visible problem to investigate. The ratio measures one pair that can explain it.",
      },
      {
        slug: "oklch-color",
        difference: "Picking two OKLCH lightness values does not give you the ratio between their rendered colors.",
      },
    ],
    manualCheck: "Enter the two teal values on white. Compare the outcomes before rounding. Swap one pair and confirm its WCAG ratio stays constant. Repeat on the rendered button.",
    vlintRules: [
      {
        finding: "contrast",
        defectLabel: "The label falls short on one background",
        status: "enforced",
        expectedSignal: "Test the actual state. A pixel check can catch text over a tinted region that a check of the page background would miss.",
      },
    ],
    agentPrompts: {
      vague: "Improve accessibility.",
      precise: "Check the label on the button in its default and hover states. Use the full ratio against the normal-text AA minimum. Include the colors, the limiting state, and a screenshot showing the surface behind the text.",
    },
    faq: [
      {
        q: "What counts as large text?",
        a: "For these WCAG criteria, large text starts at 18 points or 14 points in bold, roughly 24 or 18.67 CSS pixels respectively. Check the relevant exceptions, including logotypes.",
      },
      {
        q: "What changes at AAA?",
        a: "The enhanced text criterion generally requires 7:1 for normal text and 4.5:1 for large text. Non-text controls and graphics have a separate criterion.",
      },
    ],
    primaryKeyword: "wcag contrast ratio",
    specimenKind: "contrast-surface",
    sources: [references["wcag-1-4-3"], references["wcag-1-4-6"], references["wcag-1-4-11"]],
  },
  {
    slug: "surface-hierarchy",
    term: "Surface hierarchy",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "A surface hierarchy assigns visual roles to the areas behind content. A document, its toolbar, and an open font menu can use three related backgrounds so a reader can tell which layer is active.",
    whenToUse: ["Distinguish the workspace from a temporary panel that covers it. Name the roles so each theme can choose values that work together."],
    whenNotToUse: ["Avoid separating every piece of content with a new tint. Spacing and headings may explain the grouping without adding more backgrounds to check."],
    anatomy: [
      { id: "base", label: "Base", role: "The stable area where the main content lives." },
      {
        id: "container",
        label: "Container",
        role: "A related group such as a toolbar with its own background or boundary.",
      },
      {
        id: "overlay",
        label: "Overlay",
        role: "A temporary panel that needs a readable edge and a suitable foreground wherever it opens.",
      },
    ],
    confusedWith: [
      {
        slug: "elevation-and-shadow",
        difference: "A shadow is one cue that a surface is elevated. The hierarchy can also use fill, contrast, or a boundary.",
      },
      {
        slug: "visual-hierarchy",
        difference: "Visual hierarchy orders information. Surface hierarchy distinguishes the areas holding it.",
      },
    ],
    manualCheck: "Open the menu above a blank area, a paragraph, and a selected word. Compare its edge and every text color in both themes. Turn off shadows and repeat.",
    vlintRules: [
      {
        finding: "contrast",
        defectLabel: "A shared caption color fails on an inner surface",
        status: "enforced",
        expectedSignal: "Render the same caption on each supported background. Measure the label where the surface actually appears.",
      },
    ],
    agentPrompts: {
      vague: "Separate the layers.",
      precise: "Give the editor, formatting bar, and open type menu distinct surface roles. Pair each with a text color. Keep the active menu edge visible over both the bar and the page in dark mode.",
    },
    faq: [
      {
        q: "Should a higher surface always be lighter?",
        a: "No. The relationship depends on the theme and the surrounding content. Keep the roles stable and choose the actual fills, borders, and shadows in context.",
      },
    ],
    primaryKeyword: "surface color",
    specimenKind: "elevation",
    sources: [references["web-dev-color-roles"], references["web-dev-elevation"], references["wcag-1-4-11"]],
  },
  {
    slug: "monospace-rhythm",
    term: "Monospaced text in a UI",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "A monospaced typeface gives its ordinary characters a common advance width. That makes a column of short commit IDs easier to scan. It does not make every Unicode sequence occupy one screen cell.",
    whenToUse: ["Align source fragments, hashes, and fixed-format values. Compare similar characters such as zero and capital O in the chosen face."],
    whenNotToUse: ["If only the digits in a price need to align, try tabular figures in the surrounding font. For a table, keep the relationships in markup instead of padding cells with spaces."],
    anatomy: [
      {
        id: "advance",
        label: "Advance",
        role: "Measure how far the next glyph starts from the previous one. The painted strokes can occupy less space.",
      },
      {
        id: "fallback",
        label: "Fallback",
        role: "A missing character can come from another font with different metrics.",
      },
      {
        id: "line-box",
        label: "Line box",
        role: "Allow enough height for the scripts and marks the interface accepts.",
      },
    ],
    confusedWith: [
      {
        slug: "tabular-numerals",
        difference: "Tabular figures affect digits. Monospacing also changes how letters line up.",
      },
      {
        slug: "baseline-grid",
        difference: "A baseline grid controls the repeated vertical interval. Character advances govern horizontal spacing.",
      },
    ],
    manualCheck: "Compare III, WWW, and 000. Disable the preferred font and try an accented name, an emoji, and a wide character. Check the copied identifier against the source.",
    vlintRules: [
      {
        finding: "spill",
        defectLabel: "An identifier crosses into the next field",
        status: "enforced",
        expectedSignal: "Use an unbroken string at the maximum supported length. Check the copy action separately from the visual result.",
      },
    ],
    cssPrimitives: ["font-family: ui-monospace, monospace", "font-variant-numeric"],
    agentPrompts: {
      vague: "Give the IDs a terminal look.",
      precise: "Use a monospaced face for the commit ID column and a proportional face for descriptions. Let long branch names wrap. Copy the full ID, including any characters hidden by the narrow layout.",
    },
    faq: [
      {
        q: "Does 20ch fit any twenty characters?",
        a: "The ch unit normally uses the advance of the zero glyph. Proportional letters, font fallback, combining marks, and wide characters can all change the result.",
      },
    ],
    primaryKeyword: "monospace font css",
    specimenKind: "tabular-numerals",
    sources: [
      references["mdn-font-family"],
      references["mdn-font-variant-numeric"],
      references["mdn-text-wrap"],
      references["mdn-css-lengths-and-viewport-units"],
    ],
  },
  {
    slug: "line-clamp",
    term: "Line clamp",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "A line clamp limits a block of text to a chosen number of lines. A three-line preview on a laptop may contain many more words than a three-line preview on a phone.",
    whenToUse: ["Keep a list of optional summaries easy to scan when a link opens the complete entry. Give readers enough context to choose the right link."],
    whenNotToUse: ["Keep warnings, required instructions, and the only distinguishing words of similar results in view. Avoid leaving interactive links inside a clipped portion."],
    anatomy: [
      {
        id: "line-limit",
        label: "Line limit",
        role: "Choose the number of visible lines after trying the narrow layout.",
      },
      {
        id: "clipping",
        label: "Clipping",
        role: "Check the supported CSS combination. A common fallback combines the prefixed line clamp with a vertical WebKit box and hidden overflow.",
      },
      {
        id: "full-version",
        label: "Full version",
        role: "Offer a destination or expansion control that exposes the complete copy.",
      },
    ],
    confusedWith: [
      {
        slug: "flex-truncation",
        difference: "Text-overflow handles the end of one line. A clamp counts lines in a block.",
      },
      {
        slug: "text-wrap-balance",
        difference: "Balancing redistributes text. A clamp can conceal some of it.",
      },
    ],
    manualCheck: "Try a two-line entry and a ten-line translation. Enlarge the font, follow each keyboard stop, and compare the expanded text with the original.",
    vlintRules: [],
    cssPrimitives: [
      "line-clamp: 3",
      "display: -webkit-box",
      "-webkit-box-orient: vertical",
      "-webkit-line-clamp: 3",
    ],
    agentPrompts: {
      vague: "Make every summary the same size.",
      precise: "Limit the optional excerpt to three lines. Keep the title link and publication date outside the clipped block. Expand the full content when the reader chooses Show more.",
    },
    faq: [
      {
        q: "Why does the clamp show no ellipsis?",
        a: "Check the browser’s support for the syntax and inspect the display and box orientation on the element that contains the text. Confirm the content actually needs more than the allowed number of lines.",
      },
      {
        q: "Will a clipping test warn me?",
        a: "An intentional line clamp is usually treated as deliberate. Check which words were lost and whether a reader can reach the full version.",
      },
    ],
    primaryKeyword: "line clamp css",
    specimenKind: "text-wrap",
    sources: [references["mdn-line-clamp"], references["mdn-text-overflow"], references["wcag-1-4-10"]],
  },
  {
    slug: "tracking-and-leading",
    term: "Tracking and leading",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "Tracking changes the spacing across a run of letters. Leading describes the vertical space between lines of type. In CSS, letter-spacing and line-height let you adjust those two directions separately.",
    whenToUse: ["Compare a compact heading with a paragraph at reading size. A small change across every letter can affect the number of lines in both."],
    whenNotToUse: ["If the paragraph is hard to follow because it spans the whole screen, try a narrower measure before increasing either spacing value."],
    anatomy: [
      {
        id: "horizontal-rhythm",
        label: "Horizontal rhythm",
        role: "Use letter-spacing on a run of text. Kerning concerns the adjustment of specific pairs.",
      },
      {
        id: "vertical-rhythm",
        label: "Vertical rhythm",
        role: "A unitless line-height scales with the element’s font size. The line box also depends on the inline content.",
      },
      {
        id: "reflow",
        label: "Reflow",
        role: "Wider tracking can create another line. Make room for that change in the surrounding layout.",
      },
    ],
    confusedWith: [
      {
        slug: "baseline-grid",
        difference: "Leading affects the distance between lines. A baseline grid can coordinate that distance between blocks.",
      },
      {
        slug: "text-wrap-balance",
        difference: "Balanced wrapping changes break positions without asking for a new gap between letters.",
      },
    ],
    manualCheck: "Apply the WCAG text spacing test values together, including word and paragraph spacing. Look for clipped buttons, missing words, or overlapping rows. Repeat with a long translation.",
    vlintRules: [
      {
        finding: "cut-off",
        defectLabel: "A fixed card hides the final line",
        status: "enforced",
        expectedSignal: "Look at the actual text after changing the spacing. Run a second check on any part that uses intentional truncation.",
      },
    ],
    cssPrimitives: ["letter-spacing", "line-height"],
    agentPrompts: {
      vague: "Give the text more space.",
      precise: "Compare line heights of 1.4 and 1.6 on the help paragraphs with a fixed measure. Then change the heading’s letter spacing separately. Let the card grow with its contents.",
    },
    faq: [
      {
        q: "Does WCAG require me to set a default line height of 1.5?",
        a: "The text spacing criterion tests whether content survives specified user spacing changes without loss. A line height of 1.5 times the font size is one of those changes. It does not prescribe every default.",
      },
    ],
    primaryKeyword: "tracking vs leading",
    specimenKind: "text-wrap",
    sources: [
      references["mdn-letter-spacing"],
      references["mdn-line-height"],
      references["typography-for-lawyers-letterspacing"],
      references["wcag-1-4-12"],
      references["mdn-font-kerning"],
    ],
  },
  {
    slug: "glassmorphism",
    term: "Glassmorphism",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "Glassmorphism makes a panel look translucent by letting a softened view of the background show through it. Move a dark photograph under white lettering, then move a patch of sky under the same words. The second position can make them disappear.",
    whenToUse: ["Use a translucent layer when some context behind it helps orientation, such as a small map control. Give the text an independent source of contrast."],
    whenNotToUse: ["Choose a solid fill for detailed reading over unpredictable imagery. A blur can hide the shape of a cloud while leaving it bright enough to wash out the label."],
    anatomy: [
      {
        id: "backdrop",
        label: "Backdrop",
        role: "Place a patterned image or a light and dark surface behind the panel.",
      },
      {
        id: "filter",
        label: "Filter",
        role: "Backdrop-filter blurs the pixels behind the element. Filter on the panel itself can blur the lettering too.",
      },
      {
        id: "fill",
        label: "Fill",
        role: "Start with an opaque fallback. Adjust a translucent background separately from the opacity of the entire card.",
      },
    ],
    confusedWith: [
      {
        slug: "surface-hierarchy",
        difference: "A surface hierarchy describes which area belongs to which layer. Glass is one treatment for a layer.",
      },
      {
        slug: "low-contrast-surface",
        difference: "A low-contrast surface can look fine over a dark sample and fail when the underlying content changes.",
      },
    ],
    manualCheck: "Move the toolbar over the lightest and darkest patches. Disable blur, leave the fill in place, and check the words. Then turn off transparency altogether and compare the two fallbacks.",
    vlintRules: [
      {
        finding: "contrast",
        defectLabel: "A moving background reveals a low-contrast patch",
        status: "enforced",
        expectedSignal: "Test each extreme as a separate rendered state. A single pair of hex colors cannot describe all positions.",
      },
    ],
    cssPrimitives: ["backdrop-filter: blur(12px)", "background-color: rgb(255 255 255 / 85%)"],
    agentPrompts: {
      vague: "Give it a glass effect.",
      precise: "Make the map toolbar readable with a solid fill first. Introduce translucent fill and backdrop blur only where supported. Provide an opaque option and preserve the labels over both water and light streets.",
    },
    faq: [
      {
        q: "Why can’t I see the blur?",
        a: "A completely opaque fill hides the backdrop and a uniform background has little to blur. Try a pattern behind the card. Check support and inspect ancestor filters and opacity.",
      },
      {
        q: "Should I lower the opacity of the whole panel?",
        a: "That also fades the text and controls. Adjust the alpha of the background color independently so the text can retain its intended color.",
      },
    ],
    primaryKeyword: "glassmorphism",
    specimenKind: "elevation",
    sources: [
      references["nng-glassmorphism"],
      references["mdn-backdrop-filter"],
      references["mdn-prefers-reduced-transparency"],
      references["wcag-1-4-3"],
      references["mdn-filter"],
    ],
  },
  {
    slug: "focus-ring",
    term: "Focus ring",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "A focus ring shows where the next keyboard action will go. Press Tab through two identical Download buttons. The ring tells you which file Enter will open.",
    whenToUse: ["Make the active control visible on each surface it can occupy, including a selected row, a toolbar, or a dialog."],
    whenNotToUse: ["Keep the selected state distinct from keyboard focus. In a list, selection may stay on one item while focus moves to another."],
    anatomy: [
      {
        id: "shape",
        label: "Shape",
        role: "Follow the control closely enough to identify one target among its neighbors.",
      },
      {
        id: "offset",
        label: "Offset",
        role: "Leave room for the outline at the edge of a scrolling box.",
      },
      {
        id: "contrast",
        label: "Contrast",
        role: "Try the ring against the control, surrounding surface, and any selected background.",
      },
    ],
    confusedWith: [
      {
        slug: "focus-visible",
        difference: "The ring is the visible cue. The :focus-visible selector determines when a rule applies.",
      },
      {
        slug: "focus-trap",
        difference: "A focus trap controls where the next Tab can go. It cannot make the current location visible.",
      },
    ],
    manualCheck: "Use Tab and Shift+Tab without a pointer. Try the first and last actions at high zoom and in forced colors. Check whether a sticky toolbar hides all or part of the focused button.",
    vlintRules: [],
    cssPrimitives: ["outline: 2px solid currentColor", "outline-offset: 3px"],
    agentPrompts: {
      vague: "Make keyboard navigation visible.",
      precise: "Give each file action a distinct focus outline. Try a two-pixel outline with a three-pixel offset, then adjust for the backgrounds. Keep the ring visible at both ends of the scrolling row.",
    },
    faq: [
      {
        q: "Does a two-pixel outline automatically meet WCAG?",
        a: "No. Check visibility, contrast, and obstruction in context. The level AAA focus appearance criterion has specific area and contrast-change requirements. A width alone cannot settle them.",
      },
    ],
    primaryKeyword: "focus ring css",
    specimenKind: "focus-ring",
    sources: [
      references["wcag-2-4-7"],
      references["mdn-outline"],
      references["mdn-outline-offset"],
      references["wcag-2-4-13"],
      references["wcag-2-4-11"],
      references["mdn-forced-colors"],
    ],
  },
  {
    slug: "color-semantic-roles",
    term: "Semantic color roles",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "A semantic color role names the job a color does. Warning text and a warning surface may belong to the same family but need different values so a reader can see one against the other.",
    whenToUse: ["Name roles when several components must convey the same meaning across themes. Give foregrounds and backgrounds distinct names."],
    whenNotToUse: ["Keep a raw value for a color sample whose precise appearance is the content. Avoid making one role serve unrelated meanings because the colors happen to match."],
    anatomy: [
      {
        id: "meaning",
        label: "Meaning",
        role: "Decide what the reader should learn, such as a deadline is near.",
      },
      {
        id: "pair",
        label: "Pair",
        role: "Define a foreground and the backgrounds on which it can appear.",
      },
      {
        id: "theme",
        label: "Theme",
        role: "Resolve the roles in each palette and test each pairing after rendering.",
      },
    ],
    confusedWith: [
      {
        slug: "design-tokens",
        difference: "A token is the named value the system distributes. A semantic role explains the intended use.",
      },
      {
        slug: "surface-hierarchy",
        difference: "Surface roles describe containers. Color roles also apply to text, icons, and states.",
      },
    ],
    manualCheck: "Read the messages in grayscale. Change themes and inspect every foreground on its supported background. Confirm the text alone distinguishes a warning from a failure.",
    vlintRules: [
      {
        finding: "contrast",
        defectLabel: "The warning role fails on a tinted row",
        status: "enforced",
        expectedSignal: "Check the actual tinted surface, then test the selected and hover variants. Meaning conveyed by color alone needs a separate check.",
      },
    ],
    cssPrimitives: ["var(--text-warning)", "var(--surface-warning)"],
    agentPrompts: {
      vague: "Use orange for problems.",
      precise: "Add a warning text and surface pair to each theme. Write “Renews tomorrow” beside the icon. Keep a different label for failed payments so the distinction survives without color.",
    },
    faq: [
      {
        q: "Can two roles point to the same value?",
        a: "Yes. Keep the roles separate if the meanings can diverge in another palette. Link both to the shared value until a design requires the difference.",
      },
    ],
    primaryKeyword: "semantic colors",
    specimenKind: "surface-tokens",
    sources: [
      references["web-dev-color-roles"],
      references["adobe-spectrum-design-tokens"],
      references["wcag-1-4-1"],
    ],
  },
  {
    slug: "dark-mode-inversion",
    term: "Dark mode colors",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "A dark theme gives the important surfaces dark backgrounds and assigns foregrounds that work on them. Inverting every pixel can turn a photograph into a negative and a successful result into an unfamiliar color.",
    whenToUse: ["Choose background, text, link, and state roles for each palette. Inspect graphics and browser controls alongside the page."],
    whenNotToUse: ["Avoid assuming that changing the body text color updates a chart’s SVG fill, a canvas drawing, or an image with a baked-in background."],
    anatomy: [
      {
        id: "preference",
        label: "Preference",
        role: "Choose how a site setting interacts with the system color preference.",
      },
      {
        id: "palette",
        label: "Palette",
        role: "Set the colors of text, surfaces, icons, and selected states. Tell the browser which color schemes the page supports.",
      },
      {
        id: "drawing",
        label: "Drawing",
        role: "Update drawings and graphics when the theme changes while the page is open.",
      },
    ],
    confusedWith: [
      {
        slug: "color-semantic-roles",
        difference: "Semantic roles let the same component ask for warning text in either theme.",
      },
      {
        slug: "wcag-contrast-ratio",
        difference: "A contrast ratio tests a specific pairing. A theme also has to preserve identity and hierarchy.",
      },
    ],
    manualCheck: "Load in dark mode, then switch from light to dark without reloading. Compare the computed color and fill of a chart label and check its background. Try the original light theme again.",
    vlintRules: [
      {
        finding: "contrast",
        defectLabel: "A dark SVG label disappears when the surface changes",
        status: "enforced",
        expectedSignal: "Check the painted chart text after a live theme switch as well as after a fresh load. Inspect image and canvas content separately.",
      },
    ],
    cssPrimitives: ["color-scheme: light dark", "@media (prefers-color-scheme: dark)"],
    agentPrompts: {
      vague: "Invert this page for night mode.",
      precise: "Provide a dark palette for the page and chart. Use currentColor for SVG text meant to follow its parent. Preserve photo colors and repaint the chart when the site setting changes.",
    },
    faq: [
      {
        q: "Does color-scheme recolor my whole page?",
        a: "It lets the browser adapt its own UI and default colors. Your authored colors, images, and drawings need their own treatment.",
      },
    ],
    primaryKeyword: "dark mode css",
    specimenKind: "contrast-surface",
    sources: [
      references["mdn-prefers-color-scheme"],
      references["mdn-color-scheme"],
      references["wcag-1-4-3"],
      references["mdn-color-mix"],
    ],
  },
  {
    slug: "border-radius-nesting",
    term: "Nested border radii",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "Nested rounded corners look concentric when their centers coincide. With a 20px outer radius and an inner panel inset evenly by 6px, a 14px inner radius starts both curves from the same center.",
    whenToUse: ["Use this starting point for an image inside a rounded frame or a button inside a tray with even padding."],
    whenNotToUse: ["If the inner element is separate from the frame, match its own purpose. Unequal offsets, pill shapes, and elliptical corners need their own geometry."],
    anatomy: [
      {
        id: "outer-curve",
        label: "Outer curve",
        role: "Measure the frame’s outer radius at the corner in question.",
      },
      {
        id: "inset",
        label: "Inset",
        role: "Include both the border and padding between the two visible edges.",
      },
      {
        id: "inner-curve",
        label: "Inner curve",
        role: "Subtract the inset for a circular corner. Keep the result at least zero, then check the rendered size.",
      },
    ],
    confusedWith: [
      {
        slug: "optical-alignment",
        difference: "Optical adjustment can refine a curve after the underlying centers line up.",
      },
      {
        slug: "hairline-border",
        difference: "A border adds to the inset even if it looks like a hairline.",
      },
    ],
    manualCheck: "Magnify one corner. Compare the thickness of the gap along the diagonal and at each straight edge. Try a frame so short that the browser must reduce the radii.",
    vlintRules: [],
    cssPrimitives: ["border-radius", "padding", "box-sizing"],
    agentPrompts: {
      vague: "Fix these rounded corners.",
      precise: "Give the frame a 20px outer radius, a 2px border, and 4px padding. Start its inset image at a 14px radius. Keep the border and padding in the calculation when the frame changes.",
    },
    faq: [
      {
        q: "Why does the formula break on thin pills?",
        a: "The browser can reduce overlapping radii to fit the box. Inspect the used geometry and compare the visible curves. The numbers in the stylesheet may exceed what fits.",
      },
    ],
    primaryKeyword: "nested border radius",
    specimenKind: "radius-nesting",
    sources: [references["mdn-border-radius"], references["mdn-box-sizing"]],
  },
  {
    slug: "visual-density",
    term: "Visual density",
    aka: [],
    discipline: "design",
    pillar: "surface",
    summary: "Visual density describes how much information fits in a given area. Reducing the vertical padding on a list can show more rows without shrinking a single letter. It can also bring neighboring actions too close together.",
    whenToUse: ["Offer a compact view when frequent readers scan many comparable rows. Preserve the information and actions available in the roomier view."],
    whenNotToUse: ["Avoid shrinking text as the first way to fit another column. Consider which fields a reader needs for the decision and move secondary detail on demand."],
    anatomy: [
      {
        id: "content",
        label: "Content",
        role: "Count complete rows at a stated viewport size using the same data in both versions.",
      },
      {
        id: "space",
        label: "Space",
        role: "Change the space between and within rows while holding type constant.",
      },
      {
        id: "targets",
        label: "Targets",
        role: "Check the size and separation of the actual clickable areas, including icons and their labels.",
      },
    ],
    confusedWith: [
      {
        slug: "negative-space",
        difference: "Negative space describes the gaps that group items. Density concerns the amount of information people see across the whole area.",
      },
      {
        slug: "touch-target-size",
        difference: "A compact arrangement can retain usable targets by changing the placement of actions.",
      },
    ],
    manualCheck: "Compare how quickly someone can locate a known row in both views. Then use touch, zoom the text, and check whether selecting the correct action became harder.",
    vlintRules: [
      {
        finding: "small-target",
        defectLabel: "Dense rows put adjacent actions too close together",
        status: "enforced",
        expectedSignal: "Use a touch view and inspect both the size of each action and the available space beside it.",
      },
    ],
    cssPrimitives: ["gap", "padding-block", "line-height"],
    agentPrompts: {
      vague: "Make the table denser.",
      precise: "Compare 8px and 4px vertical cell padding with the same type, rows, and viewport. Count complete rows and preserve a usable action area beside every project name. Keep a roomier mode.",
    },
    faq: [
      {
        q: "How many rows should fit?",
        a: "Pick a comparison people make repeatedly. Record the viewport, text settings, and number of complete rows that help that comparison. A target count without those conditions gives little guidance.",
      },
    ],
    primaryKeyword: "visual density",
    specimenKind: "surface-tokens",
    sources: [references["gov-uk-spacing"], references["wcag-2-5-8"], references["wcag-1-4-10"]],
  },
];
