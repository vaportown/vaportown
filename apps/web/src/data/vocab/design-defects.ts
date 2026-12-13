// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";
import { references } from "./references";

export const DESIGN_DEFECT_TERMS: readonly VocabTerm[] = [
  {
    slug: "horizontal-overflow",
    term: "Horizontal page overflow",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "Horizontal page overflow makes the document wider than the window. If a 340px-wide receipt begins 16px from the left of a 320px screen, the right edge lands 36px outside it. The total can disappear until someone scrolls sideways.",
    whenToUse: ["Compare the document’s scrollWidth with its clientWidth. Locate the rightmost protruding box and inspect how its width, margins, and padding add up."],
    whenNotToUse: ["A large data table can have its own horizontal scroller. Confirm that the surrounding instructions and controls fit the page before deciding which width to change."],
    anatomy: [
      { id: "window", label: "Window", role: "Measure the available layout viewport in CSS pixels." },
      {
        id: "offending-box",
        label: "Offending box",
        role: "Find its left and right edges with getBoundingClientRect(). Compare the border box with the parent’s content width.",
      },
      {
        id: "constraint",
        label: "Constraint",
        role: "Let the receipt keep its preferred size on a wide screen and cap it at the width of its parent.",
      },
    ],
    confusedWith: [
      {
        slug: "flex-blowout",
        difference: "A flex item’s minimum is one cause of page overflow. A fixed width, long word, or margin can cause it too.",
      },
      {
        slug: "text-clipping",
        difference: "Clipping can hide protruding text without widening the document.",
      },
    ],
    manualCheck: "Read the total at 320px without moving sideways. Measure a 288px receipt, then widen the screen to 390px and check that the receipt returns to 340px.",
    vlintRules: [
      {
        finding: "page-scroll",
        defectLabel: "The document is wider than its layout viewport",
        status: "enforced",
        expectedSignal: "Check the whole page. The finding can name up to three elements past the right edge. A look restricted to one element skips this page-level check.",
      },
    ],
    cssPrimitives: ["max-inline-size: 100%", "box-sizing: border-box"],
    agentPrompts: {
      vague: "Get rid of the horizontal scrollbar.",
      precise: "Reproduce the 340px receipt in a 320px window with 16px side margins. Keep the receipt at most 100% of the parent using border-box sizing. Verify the total and the preferred width at 390px.",
    },
    faq: [
      {
        q: "Why does the report blame a heading when the parent is too wide?",
        a: "Both can extend over the edge by different amounts. Compare the rectangles, then change the parent width and remeasure the heading. The element named in the report is a place to start.",
      },
      {
        q: "Why avoid overflow-x: hidden as the first fix?",
        a: "It can hide the missing total or a control along with the scrollbar. Make the contents fit, then decide whether anything decorative needs clipping.",
      },
    ],
    primaryKeyword: "horizontal overflow css",
    specimenKind: "defect-page-scroll",
    sources: [
      references["mdn-overflow"],
      references["wcag-1-4-10"],
      references["mdn-scrollwidth"],
      references["mdn-clientwidth"],
      references["mdn-box-sizing"],
    ],
  },
  {
    slug: "element-overlap",
    term: "Overlapping text",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "Two lines overlap when they paint into the same space. A translated product name can wrap below its fixed-height row and cover the price in the next one. Both strings remain present in the document.",
    whenToUse: ["Reproduce the longest label with the actual font, fallback font, and increased spacing. Inspect whether the row grew when the line wrapped."],
    whenNotToUse: ["An overlay intentionally covering another layer is a separate question. Check whether the covered control needs to stay operable and whether dismissing the layer restores it."],
    anatomy: [
      {
        id: "first-rectangle",
        label: "First rectangle",
        role: "Measure the last visible line of the upper text.",
      },
      {
        id: "next-rectangle",
        label: "Next rectangle",
        role: "Check where the following line starts and whether a negative margin or fixed track pulled it upward.",
      },
      {
        id: "flow",
        label: "Flow",
        role: "Restore space in normal layout so the second row moves when the first grows.",
      },
    ],
    confusedWith: [
      {
        slug: "occluded-control",
        difference: "Overlap concerns what the reader can see. An occluded control concerns what receives the input.",
      },
      {
        slug: "text-clipping",
        difference: "A clipped line is cut by its container. An overlapping line can be fully painted over its neighbor.",
      },
    ],
    manualCheck: "Try one and three lines, enlarge text, and apply a longer translation. Check the bottom of the first item and the top of the second with the web font loaded and blocked.",
    vlintRules: [
      {
        finding: "overlap",
        defectLabel: "Two pieces of text share painted space",
        status: "enforced",
        expectedSignal: "The check looks for text crossing other text in the same layer. A floating panel with its own surface can require a different test.",
      },
    ],
    cssPrimitives: ["line-height", "min-block-size", "row-gap"],
    agentPrompts: {
      vague: "Give these lines a higher z-index.",
      precise: "Let the product row grow to fit a wrapped title. Replace its fixed height with a minimum. Keep the quantity and price aligned and put the next item after the tallest cell.",
    },
    faq: [
      {
        q: "Can z-index fix overlapping words?",
        a: "It can decide which text paints last. To make both lines readable, change the layout, wrapping, or available space.",
      },
      {
        q: "Why does it happen only after the font loads?",
        a: "Different glyph widths can add a line. Compare the row height and line count in both fonts before changing line-height.",
      },
    ],
    primaryKeyword: "css overlapping elements",
    specimenKind: "defect-overlap",
    sources: [references["mdn-line-height"], references["wcag-1-4-12"], references["mdn-align-items"]],
  },
  {
    slug: "flex-blowout",
    term: "Flex item overflow",
    aka: ["Flex blowout"],
    discipline: "design",
    pillar: "defects",
    summary: "A flex row can outgrow its parent when a child refuses to shrink below its content. A long branch name can push the Copy button outside the card even with flex-shrink set to one.",
    whenToUse: ["Inspect the automatic minimum on the flex item that contains the long text. Check each wrapper between that item and the actual line."],
    whenNotToUse: ["If a user needs to compare every character of a code sample, a local scroller may be better than breaking the string. Keep the rest of the page within its bounds."],
    anatomy: [
      {
        id: "row",
        label: "Row",
        role: "Measure the width left after the icon, gaps, and action button.",
      },
      {
        id: "item",
        label: "Item",
        role: "Try min-inline-size: 0 on the item that needs to surrender space.",
      },
      {
        id: "content",
        label: "Content",
        role: "Choose a separate text policy such as wrapping, an ellipsis with expansion, or local scrolling.",
      },
    ],
    confusedWith: [
      {
        slug: "flex-truncation",
        difference: "Truncation determines what the reader sees when space runs out. Flex sizing determines whether the box can get that narrow.",
      },
      {
        slug: "horizontal-overflow",
        difference: "A flex item can spill across a neighbor while the document itself stays within the viewport.",
      },
    ],
    manualCheck: "Test a 100-character branch name without spaces. Toggle the minimum size and wrapping separately. Compare the wrapper width, visible characters, and Copy hit area.",
    vlintRules: [
      {
        finding: "spill",
        defectLabel: "Text runs outside its box without clipping",
        status: "enforced",
        expectedSignal: "Inspect the box containing the glyphs. A row can also cause page-scroll if the entire document widens. Clipped content follows a different rule.",
      },
    ],
    cssPrimitives: ["min-inline-size: 0", "overflow-wrap: anywhere", "flex-shrink"],
    agentPrompts: {
      vague: "Make the branch row shrink.",
      precise: "Keep Copy at its natural size. Let the branch-name wrapper shrink with min-inline-size: 0 and wrap unbroken names with overflow-wrap: anywhere. Preserve the full value on copy.",
    },
    faq: [
      {
        q: "Why didn’t flex: 1 solve it?",
        a: "The flex shorthand controls growth, shrinking, and basis. A minimum can constrain the final size. Follow the chain of flex items until you find the minimum that limits the row.",
      },
    ],
    primaryKeyword: "flex item overflowing container",
    specimenKind: "defect-spill",
    sources: [references["mdn-min-width"], references["mdn-flex-shrink"], references["mdn-overflow-wrap"]],
  },
  {
    slug: "stacking-context-bleed",
    term: "A menu trapped behind another layer",
    aka: ["Stacking context bleed"],
    discipline: "design",
    pillar: "defects",
    summary: "A dropdown can sit behind a neighboring card even when its own z-index is 9999. If each card creates a stacking context, their paint order is resolved before the browser considers the open menu inside one card.",
    whenToUse: ["Reproduce the collision with the menu open over the next card. Compare the nearest competing ancestors, including transforms and opacity."],
    whenNotToUse: ["A perfectly straight cut at the scrolling panel’s edge may be clipping. Disable the clipping rule briefly to distinguish the two causes."],
    anatomy: [
      {
        id: "child",
        label: "Child",
        role: "Locate the menu and the element covering it at the same screen coordinate.",
      },
      {
        id: "parents",
        label: "Parents",
        role: "Follow both ancestor paths to the contexts that compete directly.",
      },
      {
        id: "boundary",
        label: "Boundary",
        role: "Decide whether to adjust the parent order, move the popup, or use a browser top-layer API.",
      },
    ],
    confusedWith: [
      {
        slug: "stacking-context",
        difference: "A stacking context is the normal grouping mechanism. This defect occurs when the grouping traps an element that needs to cross the boundary.",
      },
      {
        slug: "occluded-control",
        difference: "A control can lose pointer input even to a transparent overlay with no visible paint conflict.",
      },
    ],
    manualCheck: "Temporarily disable the parent transform and then its overflow rule, one at a time. Restore each before the next test. Activate the last menu item by keyboard and pointer.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "The visible item cannot receive a click",
        status: "enforced",
        expectedSignal: "Check which element takes the center hit. Some intentional overlays are excluded. A successful hit on another control cannot prove that the entire menu is visible.",
      },
    ],
    cssPrimitives: ["z-index", "isolation", "overflow"],
    agentPrompts: {
      vague: "Make the dropdown win.",
      precise: "Open the last row’s menu over the following card. Identify the two competing parent contexts. Give the popup a place where it can paint above both cards while preserving dismissal and keyboard focus.",
    },
    faq: [
      {
        q: "Should I move every popup to the document body?",
        a: "Moving it changes the ancestry used for layout and styling. Check positioning on scroll, focus return, keyboard order, and any native modal that must remain above the popup.",
      },
    ],
    primaryKeyword: "z index not working",
    specimenKind: "defect-covered",
    sources: [
      references["mdn-stacking-contexts"],
      references["mdn-z-index"],
      references["mdn-popover-api"],
      references["mdn-overflow"],
      references["mdn-elementfrompoint"],
    ],
  },
  {
    slug: "text-clipping",
    term: "Text clipping",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "Clipped text loses part of a word or line at the edge of its box. A fixed-height validation message might show “Enter a date after” while hiding the only date that would let someone correct the field.",
    whenToUse: ["Look for a boundary that hides overflow. Compare scrollHeight with clientHeight, inspect line-height, and test the copy after translation and font changes."],
    whenNotToUse: ["An intentional excerpt can stop at a line limit if the full text is available elsewhere. A required instruction needs a way to be read in full where it matters."],
    anatomy: [
      { id: "line", label: "Line", role: "Identify the last readable word or missing part of a glyph." },
      {
        id: "boundary",
        label: "Boundary",
        role: "Inspect the element and its ancestors for a fixed size, a clamp, hidden overflow, or a clipping path.",
      },
      {
        id: "recovery",
        label: "Recovery",
        role: "Let the box grow or give the full text an accessible route into view.",
      },
    ],
    confusedWith: [
      {
        slug: "element-overlap",
        difference: "Text can escape an undersized box and overlap a neighbor. Clipping removes the paint beyond the edge.",
      },
      {
        slug: "line-clamp",
        difference: "A line clamp is an intentional limit. Check whether applying it removed information a reader needs.",
      },
    ],
    manualCheck: "Trigger the longest error and increase text spacing. Read it aloud from the visible screen. Compare the last word with the actual message and check the next field’s position.",
    vlintRules: [
      {
        finding: "cut-off",
        defectLabel: "The last line crosses an edge that hides overflow",
        status: "enforced",
        expectedSignal: "The check looks for hidden text or controls. Deliberate ellipses, line clamps, and content that can be scrolled into view have exceptions.",
      },
    ],
    cssPrimitives: ["overflow", "block-size", "line-height"],
    agentPrompts: {
      vague: "Stop this label getting cut off.",
      precise: "Let the date error wrap and make the row expand. Preserve the full date and year with a translated message at enlarged text size. Move the next field down with the expanded error.",
    },
    faq: [
      {
        q: "Why is the text present in my browser test?",
        a: "A text lookup can find a string inside a box too small to display it. Add a layout check and inspect the last line at the problem width.",
      },
    ],
    primaryKeyword: "text clipping css",
    specimenKind: "defect-cut-off",
    sources: [references["mdn-overflow"], references["wcag-1-4-12"], references["mdn-line-clamp"]],
  },
  {
    slug: "cumulative-layout-shift",
    term: "Cumulative Layout Shift (CLS)",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "Cumulative Layout Shift measures the largest burst of unexpected layout movements during a page visit. An image that loads above a button can move the button away from a waiting finger. A picture taken after loading misses that movement.",
    whenToUse: ["Record a page while delayed data, images, and fonts arrive. Compare a run with reserved space against one with the same resources arriving into an empty slot."],
    whenNotToUse: ["A single shift score is one event. A stable screenshot, the number of pixels moved, and a page’s CLS answer different questions."],
    anatomy: [
      {
        id: "event",
        label: "Event",
        role: "A shift score combines the fraction of the viewport affected with the relative distance moved.",
      },
      {
        id: "window",
        label: "Window",
        role: "Group eligible shifts less than one second apart, for at most five seconds from the first shift.",
      },
      {
        id: "score",
        label: "Score",
        role: "Sum each group and take the largest sum. Scores of 0.03 and 0.04 in one group followed by a separate 0.06 yield 0.07.",
      },
    ],
    confusedWith: [
      {
        slug: "aspect-ratio",
        difference: "An aspect ratio can reserve room for an image. CLS measures the effect of movement across the whole visit.",
      },
      {
        slug: "skeleton-loader",
        difference: "A skeleton can reduce movement if its dimensions match the final result.",
      },
    ],
    manualCheck: "In browser developer tools, record a reload and a scroll through late content. Inspect a layout shift event, find the element that moved, and look immediately before it for the cause. Repeat after the edit.",
    vlintRules: [],
    cssPrimitives: ["aspect-ratio", "min-block-size"],
    agentPrompts: {
      vague: "Fix the page jump.",
      precise: "Delay the cover image above Buy, record a performance trace, then supply the original image dimensions and repeat. Compare the affected elements and largest cluster. Keep the image URL and viewport constant.",
    },
    faq: [
      {
        q: "What is a good CLS score?",
        a: "The Core Web Vitals guidance uses 0.1 or less at the 75th percentile of visits, with mobile and desktop considered separately. A single run on a development machine cannot establish that percentile.",
      },
      {
        q: "Why can production differ from a lab run?",
        a: "A short load trace can end before someone scrolls to an image or opens a panel that fetches data. Field measurements can cover far more of the visit. Some shifts shortly after qualifying input are excluded.",
      },
      {
        q: "Does a vlint look measure CLS?",
        a: "A look inspects a rendered state. Use a performance recording or the web-vitals library to measure stability over time, then inspect the layout at the affected width.",
      },
    ],
    primaryKeyword: "cumulative layout shift",
    specimenKind: "defect-cls",
    sources: [
      references["web-dev-measuring-cls"],
      references["web-dev-reducing-cls"],
      references["mdn-html-images"],
    ],
  },
  {
    slug: "cramped-touch-target",
    term: "Cramped touch targets",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "Touch targets are cramped when tapping one action can activate its neighbor. Two tiny icons for Archive and Delete can look distinct on a large monitor and be difficult to separate with a thumb.",
    whenToUse: ["Measure the active rectangles on a touch screen. Look for a small target, a close neighbor, or a mismatch between the visible label and the clickable area."],
    whenNotToUse: ["A small icon can sit inside a generous button. Avoid changing artwork until you have measured the controls that receive the taps."],
    anatomy: [
      {
        id: "area",
        label: "Area",
        role: "Inspect width and height including the part of the label that activates the action.",
      },
      {
        id: "separation",
        label: "Separation",
        role: "Measure the nearest target, including the row above and below.",
      },
      {
        id: "consequence",
        label: "Consequence",
        role: "Give destructive actions enough separation from common ones, or move them into an action menu.",
      },
    ],
    confusedWith: [
      {
        slug: "touch-target-size",
        difference: "Target size is a measurement. Cramping also depends on where the other targets are.",
      },
      {
        slug: "hit-slop",
        difference: "An expanded hit area can help a small control. Overlapping extensions can create a different error.",
      },
    ],
    manualCheck: "Try the outer corners and the gap between targets with one hand. Repeat with labels enlarged. Measure the receiver, then check whether the next row moved closer.",
    vlintRules: [
      {
        finding: "small-target",
        defectLabel: "A small tap area lies near another control",
        status: "enforced",
        expectedSignal: "Use a touch view. The default check considers nearby controls as well as a size below 24px. Inline links in prose have different treatment.",
      },
    ],
    cssPrimitives: ["padding", "gap"],
    agentPrompts: {
      vague: "Fix the icon spacing.",
      precise: "Keep Archive visible, move Delete into the actions menu, and make both triggers roomy enough for touch. Keep the row label associated with the correct project and test the boundary between rows.",
    },
    faq: [
      {
        q: "Why did an isolated 20px button get no finding?",
        a: "The rule also looks for a close neighbor. Consider the design goal and the WCAG spacing and other exceptions separately. An isolated target can be hard to use even when an automated check stays quiet.",
      },
    ],
    primaryKeyword: "target size minimum",
    specimenKind: "defect-small-target",
    sources: [
      references["wcag-2-5-8"],
      references["wcag-2-5-5"],
      references["web-dev-accessible-tap-targets"],
    ],
  },
  {
    slug: "uneven-gutter",
    term: "Uneven gutters",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "A framed toolbar can appear to belong to the wrong section when the gap above it is twice the gap below. A 10px margin and 10px of grid padding can combine to make the larger gap.",
    whenToUse: ["Measure between visible edges and identify which box contributes each interval. Look for a parent adding space that its child also supplies."],
    whenNotToUse: ["An intentionally wider gap can separate groups. Preserve the distinction when the toolbar belongs with the following section."],
    anatomy: [
      {
        id: "edges",
        label: "Edges",
        role: "Locate the bottom of the upper surface, both toolbar edges, and the top of the next surface.",
      },
      {
        id: "contributors",
        label: "Contributors",
        role: "Inspect child margins, parent padding, and grid or flex gaps separately.",
      },
      {
        id: "owner",
        label: "Owner",
        role: "Give a single layer responsibility for repeated spacing where possible.",
      },
    ],
    confusedWith: [
      {
        slug: "negative-space",
        difference: "Negative space can communicate deliberate groups. An unintended extra gap can communicate the wrong group.",
      },
      {
        slug: "edge-sliver",
        difference: "An edge sliver is leftover space at the end of the document. An uneven gutter lies between surfaces.",
      },
    ],
    manualCheck: "Disable one spacing declaration at a time. Confirm that a 20px gap becomes 10px and the neighboring 10px gap stays unchanged. Repeat at the layout breakpoint.",
    vlintRules: [
      {
        finding: "uneven-gutter",
        defectLabel: "A framed bar has mismatched vertical gaps",
        status: "enforced",
        expectedSignal: "Look for a compact bar between distinct surfaces. The gaps must differ by at least 4px and a factor of 1.35. The check also looks for stacked spacing or an established spacing pattern.",
      },
    ],
    cssPrimitives: ["gap", "margin-block", "padding-block"],
    agentPrompts: {
      vague: "Make all margins 10px.",
      precise: "Measure both gaps around the summary bar. Remove the duplicate margin inside the grid and let the parent supply a 10px gap. Check the same bar when used outside the grid.",
    },
    faq: [
      {
        q: "Why did a grid conversion change the gap?",
        a: "Margins between normal blocks can sometimes collapse. Margins of grid or flex items do not collapse with each other. Compare the contribution from each item and the container’s gap.",
      },
    ],
    primaryKeyword: "css grid gap",
    specimenKind: "defect-uneven-gutter",
    sources: [
      references["mdn-gap"],
      references["gov-uk-spacing"],
      references["mdn-box-sizing"],
      references["mdn-grid-template-columns"],
    ],
  },
  {
    slug: "edge-sliver",
    term: "A strip below a full-width footer",
    aka: ["Edge sliver"],
    discipline: "design",
    pillar: "defects",
    summary: "A strip of page color under a full-width footer can come from bottom padding on the body. On a long page the strip only appears when someone scrolls all the way to the end.",
    whenToUse: ["Compare the document bottom with the lower edge of the last painted surface. Give the body a temporary contrasting color to see where it shows through."],
    whenNotToUse: ["An inset card or a deliberate device safe area may need space below it. Check the intended boundary before removing any spacing."],
    anatomy: [
      {
        id: "surface",
        label: "Surface",
        role: "Find the last full-width band and its bottom coordinate in document space.",
      },
      {
        id: "gap",
        label: "Gap",
        role: "Subtract that coordinate from the document height. Check body padding and the last wrapper’s margin.",
      },
      {
        id: "repair",
        label: "Repair",
        role: "Keep intentional padding inside the colored footer so the background reaches the edge.",
      },
    ],
    confusedWith: [
      {
        slug: "sticky-footer",
        difference: "A sticky footer solves spare height on a short page. A thin strip can occur even on a page several screens long.",
      },
      {
        slug: "uneven-gutter",
        difference: "Gutters separate items. A sliver has no visible neighbor below it.",
      },
    ],
    manualCheck: "Scroll to the document end in light and dark themes. Temporarily switch off the suspected padding and compare the bottom coordinate. Try a short page as well.",
    vlintRules: [
      {
        finding: "edge-sliver",
        defectLabel: "A full-width band stops a few pixels early",
        status: "enforced",
        expectedSignal: "Use a full-page look. The rule checks for a 2px to 32px strip after a band at least 80px tall, with evidence of padding or margin and no visible content below it.",
      },
    ],
    cssPrimitives: ["margin-block-end", "padding-block-end"],
    agentPrompts: {
      vague: "Cover the stripe at the bottom.",
      precise: "The page background shows through for 8px below the footer. Move that padding from the body to the footer. Keep the text the same distance from the bottom edge.",
    },
    faq: [
      {
        q: "Will this catch a one-pixel seam?",
        a: "The rule starts at two CSS pixels. For a finer seam, inspect borders, fractional sizes, transforms, and the screenshot at its original scale.",
      },
    ],
    primaryKeyword: "one pixel line css",
    specimenKind: "defect-edge-sliver",
    sources: [references["mdn-box-sizing"], references["gov-uk-spacing"], references["mdn-sticky-footers"]],
  },
  {
    slug: "occluded-control",
    term: "Occluded control",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "An occluded control is present but covered by something else. You can see a Subscribe button through a transparent panel while the panel receives every tap meant for the button.",
    whenToUse: ["Inspect the point where the input lands. Compare pointer activation with keyboard activation and check the open, closing, and closed states of nearby layers."],
    whenNotToUse: ["A modal should block the page behind it. Diagnose a problem when the obstruction prevents the action that should be available in the current state."],
    anatomy: [
      { id: "target", label: "Target", role: "Find the intended button’s rectangle in the viewport." },
      {
        id: "hit-test",
        label: "Hit test",
        role: "Call document.elementFromPoint(x, y) at its center. A descendant of the button can be a valid result.",
      },
      {
        id: "obstruction",
        label: "Obstruction",
        role: "Inspect the returned element and its ancestors for an invisible layer or a fixed bar.",
      },
    ],
    confusedWith: [
      {
        slug: "stacking-context-bleed",
        difference: "A stacking conflict is one cause. A transparent panel can block input even when the paint order looks right.",
      },
      {
        slug: "element-overlap",
        difference: "Text can overlap without blocking a control, and a control can be blocked with no visible overlap.",
      },
    ],
    manualCheck: "Close the panel with the pointer and immediately press Subscribe. Repeat with Escape and Enter. Inspect the center hit during the exit animation and after it finishes.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "A different layer receives the center hit",
        status: "enforced",
        expectedSignal: "Check the intended state. The test can ignore controls beneath an open dialog, menu, or popover and controls that can be scrolled free of an obstruction.",
      },
    ],
    cssPrimitives: ["pointer-events", "position: fixed"],
    agentPrompts: {
      vague: "Make the button clickable.",
      precise: "After the filter panel closes, remove its backdrop from hit testing and keyboard navigation. Keep it blocking the page while the modal is open. Confirm Subscribe receives a single activation afterward.",
    },
    faq: [
      {
        q: "Can I use pointer-events: none to fix it?",
        a: "That can work for a decorative overlay. It does not remove focusable content from the keyboard order. If a whole panel is closed, make the panel unavailable consistently.",
      },
    ],
    primaryKeyword: "button not clickable",
    specimenKind: "defect-covered",
    sources: [
      references["mdn-elementfrompoint"],
      references["mdn-pointer-events"],
      references["wcag-2-4-11"],
      references["mdn-getboundingclientrect"],
    ],
  },
  {
    slug: "low-contrast-surface",
    term: "Low text contrast",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "Low contrast can hide a label even when the page’s main text is readable. An SVG can inherit a light text color and set its own dark fill. On a dark card the fill is what the reader sees.",
    whenToUse: ["Find the failing state and the two colors that meet at the letters. Inspect the computed fill of SVG text and any opacity on the way to the background."],
    whenNotToUse: ["Making the entire page brighter can leave the troublesome pair unchanged. Avoid treating a passing check against the page background as evidence about a chart on a card."],
    anatomy: [
      {
        id: "ink",
        label: "Ink",
        role: "Read the property the browser paints. SVG text can use fill even when the element inherits a different color.",
      },
      {
        id: "surface",
        label: "Surface",
        role: "Inspect the actual pixels behind the words, including a tinted badge or gradient.",
      },
      {
        id: "limit",
        label: "Limit",
        role: "Choose the relevant text threshold, compare the full ratio, and repeat on every supported background.",
      },
    ],
    confusedWith: [
      {
        slug: "wcag-contrast-ratio",
        difference: "The WCAG ratio describes a particular pair. Finding the pair the reader sees is the first part of this investigation.",
      },
      {
        slug: "dark-mode-inversion",
        difference: "A dark palette can preserve body contrast while a fixed SVG label keeps its original ink.",
      },
    ],
    manualCheck: "Compare #141414 on #191916 with #efede8 on the same surface. Inspect the label after a theme switch. Use the exact pair when a reading is near the limit.",
    vlintRules: [
      {
        finding: "contrast",
        defectLabel: "A label nearly matches the surface under it",
        status: "enforced",
        expectedSignal: "Check the rendered state where the label disappears. The pixel test allows a small margin. A ratio of 4.499:1 can go unflagged and fall short of a 4.5:1 requirement.",
      },
    ],
    cssPrimitives: ["color", "fill: currentColor", "background-color"],
    agentPrompts: {
      vague: "Make the chart brighter.",
      precise: "Inspect the SVG text fill and the card behind it in both themes. Replace the fixed fill with currentColor where the label should inherit text color. Retest after a live switch and on a fresh load.",
    },
    faq: [
      {
        q: "How can a screenshot test accept invisible text?",
        a: "A screenshot comparison looks for change from a reference. If the reference has the same dark label on the same dark surface, the images can match. Check the contrast independently.",
      },
    ],
    primaryKeyword: "low contrast text",
    specimenKind: "defect-contrast",
    sources: [references["wcag-1-4-3"], references["wcag-1-4-11"], references["wcag-1-4-6"]],
  },
  {
    slug: "off-center-alignment",
    term: "Off-center icons and labels",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "An icon can look too high beside its label even with equal top and bottom padding. The image’s box, the letters’ line box, and the painted artwork each have their own center.",
    whenToUse: ["Draw temporary outlines around the icon and text. First compare their boxes, then inspect the visible path within the SVG and the font’s capital letters."],
    whenNotToUse: ["Different text sizes may share a baseline intentionally. A tall, multiline callout might align its icon with the first line instead of the whole block."],
    anatomy: [
      {
        id: "container",
        label: "Container",
        role: "Check the row’s alignment rule and any asymmetric padding.",
      },
      {
        id: "line",
        label: "Line",
        role: "Inspect the line height and the actual fallback font. Baseline alignment can leave space beneath an inline image.",
      },
      {
        id: "ink",
        label: "Ink",
        role: "Inspect whitespace inside the SVG viewBox before moving the entire control.",
      },
    ],
    confusedWith: [
      {
        slug: "optical-alignment",
        difference: "Optical adjustment balances the artwork after you have ruled out an incorrect box position.",
      },
      {
        slug: "baseline-grid",
        difference: "A shared baseline can make mixed sizes line up even when their geometric centers differ.",
      },
    ],
    manualCheck: "Try one line, a wrapped translation, and the fallback font. Compare the icon at the start of the line with the capital letters and confirm the focus ring surrounds the button evenly.",
    vlintRules: [
      {
        finding: "off-center",
        defectLabel: "An icon drifts vertically from nearby text",
        status: "enforced",
        expectedSignal: "Check an icon beside text or text inside a small framed box. A shared baseline between two sizes of ordinary text can be intentional. Check horizontal balance separately.",
      },
    ],
    cssPrimitives: ["align-items: center", "line-height", "vertical-align"],
    agentPrompts: {
      vague: "Nudge the icon down.",
      precise: "Compare the download icon and label bounds. Center the boxes, then inspect the icon’s own path. Keep the first line aligned when the label wraps and preserve the button’s hit area.",
    },
    faq: [
      {
        q: "Why does a one-pixel adjustment fail at a larger size?",
        a: "The source may be a line-height mismatch or extra room in the SVG viewport. Correct that relationship first, then compare the mark at the sizes that actually ship.",
      },
    ],
    primaryKeyword: "css center icon",
    specimenKind: "defect-off-center",
    sources: [
      references["mdn-align-items"],
      references["mdn-line-height"],
      references["mdn-getboundingclientrect"],
    ],
  },
  {
    slug: "missing-accessible-name",
    term: "Missing accessible name",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "A button can display a recognizable trash icon and be announced as “button” with no action. The accessible name tells someone using assistive technology what the control does.",
    whenToUse: ["Inspect the control’s computed name in the accessibility tree. Check the element that receives focus, its associated label, and the text referenced by any naming attributes."],
    whenNotToUse: ["An empty alternative can be appropriate for a decorative image. When that image is the only content in a link, the link needs another way to get its name."],
    anatomy: [
      { id: "control", label: "Control", role: "Identify the interactive element and its role." },
      {
        id: "name-source",
        label: "Name source",
        role: "Prefer visible text or a correctly associated label. For an icon-only control, supply an accessible name on the control.",
      },
      {
        id: "context",
        label: "Context",
        role: "Distinguish repeated actions by naming the item they affect. Preserve the visible label in the name.",
      },
    ],
    confusedWith: [
      {
        slug: "tooltip",
        difference: "A tooltip can supply an additional description. The button needs a usable name even before the hint opens.",
      },
      {
        slug: "signifier",
        difference: "A visible cue can suggest what to click while the accessibility tree contains no corresponding name.",
      },
    ],
    manualCheck: "List the buttons by accessible name without looking at the icons. Match each name to its row, then change the sort order and verify the association survives.",
    vlintRules: [
      {
        finding: "no-name",
        defectLabel: "A control lacks a name or an image lacks an alt attribute",
        status: "enforced",
        expectedSignal: "Inspect unnamed controls and missing image alternatives. A deliberately empty alt can be appropriate for decoration. Names that exist but describe the wrong action require review.",
      },
    ],
    agentPrompts: {
      vague: "Label the icons.",
      precise: "Give the icon-only action beside the May report the name Download May report. Keep the arrow decorative. For a visible Download button, keep Download in its accessible name and include the report month.",
    },
    faq: [
      {
        q: "Why does a duplicate label pass a name check?",
        a: "Two buttons can both be named Delete. Each has a name. Listen to the set out of context and decide whether someone can distinguish which item will be affected.",
      },
      {
        q: "Should I add aria-label to every button?",
        a: "Start with the visible text. An explicit name can override that text and drift away from it. Add context only where the native name needs it.",
      },
    ],
    primaryKeyword: "missing accessible name",
    specimenKind: "defect-no-name",
    sources: [
      references["wcag-4-1-2"],
      references["w3c-labeling-controls"],
      references["w3c-choosing-alternative-text"],
      references["wcag-2-5-3"],
    ],
  },
  {
    slug: "stretched-image",
    term: "Stretched image",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "A stretched image changes the proportions of the subject. Put a 400 × 200 image into a 200 × 200 box with object-fit: fill and a circle becomes a tall oval. A crop would remove pixels at the edges instead.",
    whenToUse: ["Compare the source dimensions with the content box, leaving out borders and padding. Check object-fit and the size rules the image inherits."],
    whenNotToUse: ["A cropped face needs different framing. A broken request needs a source or delivery fix. Neither one is solved by changing the aspect ratio of the subject."],
    anatomy: [
      { id: "source", label: "Source", role: "Divide naturalWidth by naturalHeight for a loaded image." },
      {
        id: "box",
        label: "Box",
        role: "Compare the content width and height after layout with the original proportions.",
      },
      {
        id: "fit",
        label: "Fit",
        role: "Use automatic height when the frame can adapt, contain when every pixel matters, or cover when the frame must be full.",
      },
    ],
    confusedWith: [
      {
        slug: "aspect-ratio",
        difference: "An aspect ratio describes the shape of the frame or source. Stretching distorts one to occupy the other.",
      },
      {
        slug: "avatar",
        difference: "Avatars often crop a wide photo. Check the subject’s position after preserving its proportions.",
      },
    ],
    manualCheck: "Use a diagram with a circle and text at every corner. Try fill, contain, and cover in the same frame. Check roundness, missing labels, and the space left at the sides.",
    vlintRules: [
      {
        finding: "image",
        defectLabel: "The asset did not load or its proportions changed",
        status: "enforced",
        expectedSignal: "With object-fit: fill, vlint flags a change of more than 8% in aspect ratio when both content dimensions exceed 24px. The stretch check skips SVG URLs. A failed load can trigger an image finding at any size.",
      },
    ],
    cssPrimitives: ["object-fit: cover", "object-fit: contain", "block-size: auto"],
    agentPrompts: {
      vague: "Fix the weird image.",
      precise: "Preserve the original proportions of the 400 × 200 diagram inside the square preview. Use contain to keep all four corner labels visible. Reserve the preview area before loading.",
    },
    faq: [
      {
        q: "What happens right at the threshold?",
        a: "Show a square PNG at a height of 100px with object-fit: fill. Widths of 92px and 108px reach the limit. Widths of 91px and 109px cross it and produce a finding.",
      },
      {
        q: "Why is a cropped image missing from the report?",
        a: "Cover preserves proportions by cropping the source. It can remove an important part of the picture without stretching it. Check object-position and inspect the result.",
      },
    ],
    primaryKeyword: "image stretched css",
    specimenKind: "defect-image",
    sources: [
      references["mdn-object-fit"],
      references["mdn-object-position"],
      references["mdn-aspect-ratio"],
      references["mdn-html-images"],
    ],
  },
  {
    slug: "broken-combobox-popup",
    term: "Broken combobox popup",
    aka: [],
    discipline: "design",
    pillar: "defects",
    summary: "A combobox can show the right suggestions and point assistive technology to an option that vanished during filtering. The visible highlight moves to a new airport while the active ID points to the old one.",
    whenToUse: ["Inspect the open popup after typing, moving the highlight, and replacing the results. Check the field, the list, the selected option, and the value the form submits."],
    whenNotToUse: ["A panel hidden behind a card may have all the right IDs. Inspect clipping and stacking separately from the relationships in the accessibility tree."],
    anatomy: [
      {
        id: "field",
        label: "Field",
        role: "For a listbox popup, aria-expanded reflects visibility and aria-controls identifies the actual list.",
      },
      {
        id: "active-option",
        label: "Active option",
        role: "When focus stays on the input, aria-activedescendant refers to an exposed option belonging to the popup, if one is active.",
      },
      {
        id: "results",
        label: "Results",
        role: "Clear or update the active ID when filtering removes its target. Expose an empty state when needed.",
      },
    ],
    confusedWith: [
      {
        slug: "combobox",
        difference: "The combobox entry covers choosing the pattern. This defect appears during changes to an open list.",
      },
      {
        slug: "stacking-context-bleed",
        difference: "A panel trapped behind another layer can have valid accessibility references and remain invisible on the screen.",
      },
    ],
    manualCheck: "Inspect the field after each arrow key. Read the active ID, find that option in the accessibility tree, and compare it with the highlight. Press Enter and inspect the saved airport code.",
    vlintRules: [
      {
        finding: "combobox",
        defectLabel: "The field refers to an unavailable popup or active option",
        status: "enforced",
        expectedSignal: "Inspect a state that ends with the listbox open. A portalled list can work when the relationships are valid. An empty list or a field with no active option can also be valid.",
      },
    ],
    agentPrompts: {
      vague: "Make the dropdown work.",
      precise: "Type Port, highlight Portland, and narrow the query to Porto. Remove the obsolete active reference. When the result list is empty, keep focus on the input and leave no stale ID. Keep the last option reachable in a short window.",
    },
    faq: [
      {
        q: "Why did the first page check miss this?",
        a: "The popup started closed. Leave it open after typing and an arrow press, then repeat after the highlighted result disappears. A keyboard journey can check the value committed after Enter.",
      },
      {
        q: "What if the popup is cut off at the bottom?",
        a: "Find the closest clipping ancestor, measure the space above and below the field, and test the last option with the keyboard. Reposition or constrain the list and let it scroll within that space.",
      },
    ],
    primaryKeyword: "dropdown cut off",
    specimenKind: "defect-combobox",
    sources: [references["apg-combobox"], references["apg-listbox"], references["wcag-2-4-3"]],
  },
];
