// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";
import { references } from "./references";

export const DESIGN_LAYOUT_TERMS: readonly VocabTerm[] = [
  {
    slug: "bento-grid",
    term: "Bento grid",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A bento grid gives related blocks different amounts of space in a shared grid. A large sales chart can sit beside two smaller totals, with their outer edges lined up.",
    whenToUse: ["Use deliberate spans to show which question comes first. Give the trend room to breathe when the supporting figures take one line each."],
    whenNotToUse: ["Let unpredictable photos or notes choose their own height when their content matters more than a particular arrangement. Equal cards may suit items of equal importance."],
    anatomy: [
      { id: "tracks", label: "Tracks", role: "Start with a small number of shared columns and gaps." },
      {
        id: "span",
        label: "Span",
        role: "Let the main chart occupy two rows while the totals each occupy one.",
      },
      {
        id: "reading-order",
        label: "Reading order",
        role: "Put the question, chart, and totals in a useful document order before assigning their wide positions.",
      },
    ],
    confusedWith: [
      {
        slug: "masonry-layout",
        difference: "Masonry fills space left beneath items of different heights. A bento layout gives chosen items specific spans.",
      },
      {
        slug: "responsive-grid",
        difference: "A responsive grid can give every item the same width. A bento layout introduces differences in emphasis.",
      },
    ],
    manualCheck: "Replace a two-digit figure with a ten-digit one. Narrow the view until the grid becomes one column. Follow the links in order and compare the focus path with the intended reading order.",
    vlintRules: [
      {
        finding: "spill",
        defectLabel: "A total escapes its assigned tile",
        status: "enforced",
        expectedSignal: "Test a long currency value and the longest translated label. A grid that fits its container can have text beyond a tile.",
      },
    ],
    cssPrimitives: ["grid-template-areas", "grid-column", "grid-row"],
    agentPrompts: {
      vague: "Make a dashboard like a bento box.",
      precise: "Show the weekly sales chart on the left across two rows, with Orders and Returns stacked on the right. On a phone put the chart first, followed by both totals. Preserve that order for keyboard users.",
    },
    faq: [
      {
        q: "How many columns should I start with?",
        a: "Sketch the narrow order first. A chart beside two stacked totals needs two columns and two rows. Add a track when two edges actually need to line up.",
      },
      {
        q: "Can I fill gaps with dense placement?",
        a: "Dense auto-placement may bring a later item into an earlier hole while keyboard order follows the document. Try a keyboard pass before using it for controls.",
      },
    ],
    primaryKeyword: "bento grid layout",
    specimenKind: "bento-grid",
    sources: [
      references["mdn-grid-template-columns"],
      references["mdn-grid-template-areas"],
      references["nng-visual-hierarchy"],
    ],
  },
  {
    slug: "holy-grail-layout",
    term: "Holy grail layout",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "The holy grail layout puts a main column between two sidebars, with a header above and a footer below. A manual might show chapters on the left, the article in the middle, and section links on the right.",
    whenToUse: ["Keep both kinds of navigation nearby when readers routinely change chapters and jump within a page."],
    whenNotToUse: ["If the right column holds only a short note, put it beside the paragraph it explains. Three columns take space away from the article."],
    anatomy: [
      {
        id: "rows",
        label: "Rows",
        role: "Let the header and footer take their natural height. Let the middle row fill any remaining space.",
      },
      {
        id: "columns",
        label: "Columns",
        role: "The article uses min-width: 0 so the center column can shrink. The code block scrolls inside it. You can also use minmax(0, 1fr) for the middle track.",
      },
      {
        id: "narrow-order",
        label: "Narrow order",
        role: "Choose where the two navigation regions belong when the article needs the full width.",
      },
    ],
    confusedWith: [
      {
        slug: "sticky-footer",
        difference: "A sticky footer concerns the bottom of a short page. The three-column layout can include one.",
      },
      {
        slug: "split-view",
        difference: "A split view gives two related panes room to work. Sidebars in a page shell often provide navigation.",
      },
    ],
    manualCheck: "Add the long line of code. Scroll to Sunday and keep an eye on the chapter links. They should stay in place. Switch to Variation, add the same line, and see which links move. Try both at phone width.",
    vlintRules: [
      {
        finding: "page-scroll",
        defectLabel: "A code line expands the center track",
        status: "enforced",
        expectedSignal: "Look for a long unbroken line near the right edge, then inspect the minimum size of the center track.",
      },
    ],
    cssPrimitives: ["grid-template-areas", "minmax(0, 1fr)", "min-height"],
    agentPrompts: {
      vague: "Add sidebars on both sides.",
      precise: "Use a grid with a full-width header and footer. Place Chapters, Article, and On this page in the middle row. At narrow widths put the navigation in named disclosures and keep code scrollers local.",
    },
    faq: [
      {
        q: "Does the center need a fixed width?",
        a: "Let the track grow. Limit the line length of prose inside it, leaving wider examples room to use the rest of the column.",
      },
    ],
    primaryKeyword: "holy grail layout css",
    specimenKind: "holy-grail",
    sources: [
      references["mdn-grid-template-areas"],
      references["mdn-grid-template-columns"],
      references["web-dev-ten-css-layouts"],
    ],
  },
  {
    slug: "masonry-layout",
    term: "Masonry layout",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A masonry layout packs items of different heights into columns without waiting for the tallest item in a row. On a photo board, a short caption can leave room for the next image to start early.",
    whenToUse: ["Use it for loosely ordered items when seeing more of the collection matters more than comparing neighbors across a row."],
    whenNotToUse: ["Choose shared rows for a schedule or an ordered set of instructions. Staggered positions can obscure which item comes next."],
    anatomy: [
      { id: "columns", label: "Columns", role: "Set a useful minimum width for each image or note." },
      {
        id: "placement",
        label: "Placement",
        role: "One strategy places the next item in the shortest column that fits it.",
      },
      {
        id: "arrival",
        label: "Arrival",
        role: "Reserve image proportions before download so a late image disturbs fewer items.",
      },
    ],
    confusedWith: [
      {
        slug: "bento-grid",
        difference: "A bento grid assigns spans to emphasize particular cards. Masonry responds to their natural heights.",
      },
      {
        slug: "responsive-grid",
        difference: "A conventional grid gives items in a row a shared boundary even when their content heights differ.",
      },
    ],
    manualCheck: "Number the cards in document order. Tab through them, then make the screen narrower and repeat. Delay one tall image and watch which targets move as it loads.",
    vlintRules: [
      {
        finding: "image",
        defectLabel: "A photo stretches as the column narrows",
        status: "enforced",
        expectedSignal: "With object-fit: fill, look for a stretch of more than 8% from the natural aspect ratio. The check applies when both content dimensions exceed 24px and skips SVG URLs. Load failures get a separate message.",
      },
    ],
    cssPrimitives: ["grid-auto-flow", "break-inside"],
    agentPrompts: {
      vague: "Make the photos fit without gaps.",
      precise: "Lay out photos at a consistent column width and preserve each image’s aspect ratio. Place the next photo in the shortest available column. Provide a single-column fallback and preserve the original link order.",
    },
    faq: [
      {
        q: "Is CSS multi-column layout equivalent?",
        a: "Multi-column layout normally flows down a column before moving across. A shortest-column layout can distribute the first few items across the top. Test the order with numbered cards.",
      },
      {
        q: "Can I rely on one CSS masonry syntax?",
        a: "Check the CSS Grid Level 3 draft and test the exact declaration in your supported browsers. Keep a usable fallback and compare reading order in both versions.",
      },
    ],
    primaryKeyword: "css masonry layout",
    specimenKind: "masonry",
    sources: [
      references["webkit-masonry-and-reading-order"],
      references["w3c-css-grid-level-3-draft"],
      references["mdn-grid-auto-flow"],
    ],
  },
  {
    slug: "sticky-positioning",
    term: "Sticky positioning",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A sticky heading starts in the flow of a document. Once it reaches its inset, it holds that position until its containing block pulls it away. Think of a month label that gives way to the next month.",
    whenToUse: ["Keep the current group in view while someone scrolls through its entries. Each label should leave with its own group."],
    whenNotToUse: ["For a control that belongs to the entire screen, use a persistent toolbar with space reserved for it. A sticky label can travel only as far as its container allows."],
    anatomy: [
      {
        id: "inset",
        label: "Inset",
        role: "Set top or inset-block-start for vertical sticking. With both vertical insets set to auto the heading has no vertical threshold.",
      },
      {
        id: "scroller",
        label: "Scroller",
        role: "Follow the ancestors to the nearest scroll container. A wrapper with overflow hidden can capture sticky positioning even if you cannot scroll it by hand.",
      },
      {
        id: "runway",
        label: "Runway",
        role: "The containing block must extend far enough beyond the label for it to move.",
      },
    ],
    confusedWith: [
      {
        slug: "fixed-positioning",
        difference: "A fixed element normally stays relative to the viewport. A sticky header can be pushed away by its own section.",
      },
      {
        slug: "scroll-margin",
        difference: "Scroll margin provides room when a link brings a target into view under a sticky bar.",
      },
    ],
    manualCheck: "Scroll the list and then the page. Check which one moves the heading. Inspect computed overflow on each ancestor, disable one suspect declaration, and scroll past the section’s end again.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "The sticky heading covers a row action",
        status: "enforced",
        expectedSignal: "Test an affected row at the top of the list. A control that can scroll out from under the header may need an explicit focus check.",
      },
    ],
    cssPrimitives: ["position: sticky", "inset-block-start: 0", "overflow: auto"],
    agentPrompts: {
      vague: "Keep this header visible.",
      precise: "Make each month heading sticky inside the transaction list. Set inset-block-start to zero, give the heading an opaque background, and let the next month replace it. Keep keyboard focus visible below it.",
    },
    faq: [
      {
        q: "Why is position sticky not working inside a grid?",
        a: "Check for a missing inset and an unexpected scroll container first. A stretched grid item may already be as tall as its track. Try align-self: start on the heading and measure its available travel.",
      },
      {
        q: "Why did hiding horizontal overflow change vertical sticking?",
        a: "Setting one overflow axis to hidden can make the other axis compute to auto. Inspect both computed values. If you only need clipping, evaluate overflow: clip and test that every control remains reachable.",
      },
    ],
    primaryKeyword: "position sticky not working",
    specimenKind: "sticky-fixed",
    sources: [
      references["mdn-position"],
      references["mdn-overflow"],
      references["polypane-debugging-sticky-positioning"],
      references["mdn-overflow-x"],
    ],
  },
  {
    slug: "fixed-positioning",
    term: "Fixed positioning",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A fixed control usually keeps its place in the viewport as the page scrolls. A transformed ancestor can give it a different reference box, so a “fixed” action can travel with a card.",
    whenToUse: ["Keep a small action available across a long document. Reserve space wherever it could cover text, a link, or the last form field."],
    whenNotToUse: ["If the action belongs to only one section, let it leave with that section. A sticky element can do that within the normal flow."],
    anatomy: [
      {
        id: "reference-box",
        label: "Reference box",
        role: "Find the ancestor that establishes the fixed positioning containing block. Without one, the viewport supplies it.",
      },
      {
        id: "inset",
        label: "Inset",
        role: "Set the distance to the appropriate edge, including any needed space for device controls.",
      },
      {
        id: "clearance",
        label: "Clearance",
        role: "A fixed box reserves no room in normal flow. Give the content enough space to scroll past it.",
      },
    ],
    confusedWith: [
      {
        slug: "sticky-positioning",
        difference: "Sticky content has a starting place in the flow and a stopping point within a containing block.",
      },
      {
        slug: "sticky-footer",
        difference: "A sticky footer on a short page can use grid rows and stay in the document flow.",
      },
    ],
    manualCheck: "Scroll to the last line, zoom in, and open the on-screen keyboard. If Save travels with a panel, disable transforms on its ancestors one at a time and identify the reference box.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "The bar intercepts a tap on a field",
        status: "enforced",
        expectedSignal: "Check the final field and its label at multiple scroll positions. Test focus visibility even if the center is clickable.",
      },
    ],
    cssPrimitives: ["position: fixed", "inset-block-end", "transform"],
    agentPrompts: {
      vague: "Keep the save button at the bottom.",
      precise: "Fix the Save bar to the bottom of the editor viewport. Reserve room for its wrapped height, including device insets. Let the last input scroll fully into view when focused.",
    },
    faq: [
      {
        q: "Why does a high z-index fail to pin a toolbar?",
        a: "Stacking order decides which box paints in front. Positioning decides what the box moves with. Check the containing block before changing the painting order.",
      },
    ],
    primaryKeyword: "position fixed css",
    specimenKind: "sticky-fixed",
    sources: [
      references["mdn-position"],
      references["mdn-transform"],
      references["wcag-2-4-11"],
      references["webkit-device-safe-areas"],
    ],
  },
  {
    slug: "stacking-context",
    term: "Stacking context",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A stacking context groups elements for painting. A menu with z-index: 999 inside a card at level 1 can sit behind a neighboring card at level 2. The two cards settle the order before the menu’s own number matters.",
    whenToUse: ["Isolate layers that should travel as a group, such as a chart, its labels, and a selection highlight."],
    whenNotToUse: ["A menu that must cross several independent panels may need a different parent or the browser’s top layer. Raising the child’s number cannot change its parent’s place."],
    anatomy: [
      {
        id: "boundary",
        label: "Boundary",
        role: "Identify the nearest stacking context on each path. Transforms, isolation, and opacity below one are common triggers.",
      },
      {
        id: "siblings",
        label: "Siblings",
        role: "Walk up both paths until you find the contexts that compete under a common parent.",
      },
      {
        id: "paint-order",
        label: "Paint order",
        role: "Compare those siblings first. Resolve the order within each group afterward.",
      },
    ],
    confusedWith: [
      {
        slug: "z-index-scale",
        difference: "A z-index scale gives names to layer values. The stacking context defines where those values compete.",
      },
      {
        slug: "stacking-context-bleed",
        difference: "A trapped menu is one visible symptom. Contexts also keep unrelated decorations from interfering.",
      },
    ],
    manualCheck: "Temporarily change the parent card’s stacking level instead of the menu’s. If the menu remains sliced at the exact card edge, inspect overflow and clipping separately.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "A neighboring card intercepts the trigger",
        status: "enforced",
        expectedSignal: "Inspect the control that loses the click. A hit test can reveal the covering element. Trace its parents to explain the order.",
      },
    ],
    cssPrimitives: ["isolation: isolate", "z-index", "transform"],
    agentPrompts: {
      vague: "Put the menu on top.",
      precise: "Reproduce the overlap between the menu in the first card and the next card. Identify which ancestors compete. Let the open menu paint above both cards without raising every control on the page.",
    },
    faq: [
      {
        q: "Why is z-index not working on my flex item?",
        a: "A flex or grid item can use z-index even without positioning. Check whether an ancestor established another stacking context and whether the competing element is in the top layer.",
      },
      {
        q: "Will a bigger number fix clipping?",
        a: "A clipping ancestor can hide part of an element regardless of its local paint order. Toggle the clipping rule before relocating the popup.",
      },
    ],
    primaryKeyword: "css stacking context",
    specimenKind: "stacking-context",
    sources: [references["mdn-stacking-contexts"], references["mdn-z-index"], references["mdn-transform"]],
  },
  {
    slug: "css-subgrid",
    term: "CSS subgrid",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A subgrid uses the row or column tracks of a parent grid. In a row of plan cards, one long heading can increase the shared title row and keep all the prices aligned.",
    whenToUse: ["Share a track when content in one card should affect the position of content in its neighbors."],
    whenNotToUse: ["Keep a nested grid independent if its rows have no relationship to the surrounding ones. An unusually tall detail should rarely push unrelated controls away."],
    anatomy: [
      { id: "parent", label: "Parent", role: "Create the tracks the cards need to share." },
      {
        id: "span",
        label: "Span",
        role: "Let a card occupy three parent rows for the name, price, and action.",
      },
      {
        id: "child",
        label: "Child",
        role: "Set display: grid and grid-template-rows: subgrid on that card. Its children fill the shared rows.",
      },
    ],
    confusedWith: [
      {
        slug: "baseline-grid",
        difference: "A baseline grid is a typographic rhythm. Subgrid is a CSS mechanism for sharing tracks.",
      },
      {
        slug: "responsive-grid",
        difference: "A responsive grid decides how many cards fit. A subgrid can align what each card contains.",
      },
    ],
    manualCheck: "Double the length of one heading. Check both rows of cards. Only cards sharing the affected tracks should acquire the extra space.",
    vlintRules: [],
    cssPrimitives: ["display: grid", "grid-template-rows: subgrid", "grid-row: span 3"],
    agentPrompts: {
      vague: "Make the plan prices line up.",
      precise: "Use three shared rows per group of plan cards. Put the name, monthly price, and Choose action on separate rows. Allow names to wrap and return to natural heights when the cards stack.",
    },
    faq: [
      {
        q: "Does a subgrid need both axes?",
        a: "No. A card can inherit rows and define its own columns. Choose the axis on which the children must line up.",
      },
      {
        q: "Why is only one row available?",
        a: "A subgrid can use the parent tracks its item spans. Check the span on the card itself before adding another row to a child.",
      },
    ],
    primaryKeyword: "css subgrid",
    specimenKind: "subgrid",
    sources: [
      references["mdn-subgrid"],
      references["mdn-grid-template-columns"],
      references["mdn-grid-template-rows"],
    ],
  },
  {
    slug: "container-queries",
    term: "CSS container queries",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A container query lets a component change layout according to its available space. A project summary can show two columns on the main page and one in the sidebar of the same window.",
    whenToUse: ["Use a size query when a component appears in several places and the window width cannot predict the space it receives."],
    whenNotToUse: ["A site-wide navigation change can depend on the viewport. Keep a media query for that decision."],
    anatomy: [
      {
        id: "container",
        label: "Container",
        role: "Set container-type: inline-size on a wrapper whose width comes from its surroundings.",
      },
      {
        id: "condition",
        label: "Condition",
        role: "Use a condition such as @container (width >= 28rem) when the contents have room for a second column.",
      },
      {
        id: "descendant",
        label: "Descendant",
        role: "Apply the layout change to the summary inside the wrapper.",
      },
    ],
    confusedWith: [
      {
        slug: "responsive-grid",
        difference: "A grid can add columns as its tracks fit. A container query can also move a caption or change a control’s layout.",
      },
      {
        slug: "viewport-units",
        difference: "Viewport units describe the window. A sidebar can shrink while the viewport stays put.",
      },
    ],
    manualCheck: "Hold the window width constant and resize one panel. Watch which summary changes. Test a translated action label on both sides of the threshold.",
    vlintRules: [
      {
        finding: "spill",
        defectLabel: "The action outgrows its narrow container",
        status: "enforced",
        expectedSignal: "Render the summary in the sidebar as well as the main column. Resizing the entire browser may miss the narrow instance.",
      },
    ],
    cssPrimitives: ["container-type: inline-size", "container-name", "@container"],
    agentPrompts: {
      vague: "Make the panel responsive.",
      precise: "Put the same project summary in a wide column and in a resizable sidebar. Stack its action below the title until the wrapper reaches 28rem. Keep the action present at both sizes.",
    },
    faq: [
      {
        q: "Can I query the size of the element I want to restyle?",
        a: "For a size query, put the boundary on an ancestor. Style a descendant based on that boundary. Naming the container helps when several wrappers qualify.",
      },
    ],
    primaryKeyword: "css container queries",
    specimenKind: "container-query",
    sources: [references["mdn-container-queries"], references["wcag-1-4-10"]],
  },
  {
    slug: "flex-truncation",
    term: "Flex truncation",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A long filename can push Download out of a flex row even with text-overflow: ellipsis on the label. The flex item around the label may have a minimum width that prevents the text from ever overflowing its own box.",
    whenToUse: ["Use one-line truncation when the neighboring control must stay reachable and there is another way to read the full value."],
    whenNotToUse: ["Let critical instructions wrap. If filenames differ only at the end, keep their distinguishing suffix visible or provide a way to expand the name."],
    anatomy: [
      {
        id: "parent",
        label: "Parent",
        role: "Give the row a bounded width. The ellipsis needs a finite space to run out of.",
      },
      {
        id: "flex-item",
        label: "Flex item",
        role: "Set min-inline-size: 0 on the item that has to shrink, including an intervening flex item if needed.",
      },
      {
        id: "text-box",
        label: "Text box",
        role: "On the line itself, combine white-space: nowrap, overflow: hidden, and text-overflow: ellipsis.",
      },
    ],
    confusedWith: [
      {
        slug: "line-clamp",
        difference: "Line clamp limits a block to several lines. Text overflow controls the end of a line.",
      },
      {
        slug: "flex-blowout",
        difference: "A flex blowout is the space problem. Truncation is one possible response after the item can shrink.",
      },
    ],
    manualCheck: "Try a 100-character name with no spaces. Toggle min-inline-size: 0 on the flex item while leaving the ellipsis on its child. Check the Download hit area and the full-name action.",
    vlintRules: [
      {
        finding: "page-scroll",
        defectLabel: "The name pushes the row outside the page",
        status: "enforced",
        expectedSignal: "A document that scrolls sideways is one symptom. An intentional ellipsis can hide information without producing a finding.",
      },
    ],
    cssPrimitives: ["min-inline-size: 0", "overflow: hidden", "text-overflow: ellipsis", "white-space: nowrap"],
    agentPrompts: {
      vague: "Cut long names off.",
      precise: "Keep Download at its natural width. Let the filename wrapper shrink below its content width and ellipsize the name on one line. Offer a keyboard-accessible way to reveal the entire filename.",
    },
    faq: [
      {
        q: "Why is text-overflow: ellipsis not working?",
        a: "Compare scrollWidth and clientWidth on the element that paints the text. If it keeps growing with its content, inspect the minimum size of the flex item above it. If it wraps, check white-space.",
      },
      {
        q: "Can I wrap the filename instead?",
        a: "Yes. Try overflow-wrap: anywhere when line breaks are acceptable. Test two names whose last characters differ.",
      },
    ],
    primaryKeyword: "text overflow ellipsis not working",
    specimenKind: "flex-truncation",
    sources: [
      references["mdn-text-overflow"],
      references["mdn-min-width"],
      references["mdn-flex-shrink"],
      references["mdn-scrollwidth"],
      references["mdn-clientwidth"],
    ],
  },
  {
    slug: "safe-area-inset",
    term: "Safe area insets",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A safe area inset describes the distance from a viewport edge to an area where content can sit clear of an obstruction. A bottom bar can extend its color to the edge while keeping Save above a home indicator.",
    whenToUse: ["Apply insets to edge-to-edge controls that could meet a cutout or a system gesture area. Check both orientations."],
    whenNotToUse: ["Give the control ordinary spacing as well. An inset may be zero. It also cannot tell you how much room an on-screen keyboard will leave."],
    anatomy: [
      {
        id: "environment-value",
        label: "Environment value",
        role: "Read the relevant physical edge with env(), for example safe-area-inset-bottom.",
      },
      {
        id: "base-space",
        label: "Base space",
        role: "Use max(1rem, env(safe-area-inset-bottom, 0px)) when one rem is the minimum total gap.",
      },
      {
        id: "owner",
        label: "Owner",
        role: "Let one layer apply the inset. Padding both the page and its toolbar can double the space.",
      },
    ],
    confusedWith: [
      {
        slug: "viewport-units",
        difference: "Viewport units measure the size of the available frame. An inset describes space at one of its edges.",
      },
      {
        slug: "fixed-positioning",
        difference: "A fixed control can stay pinned to the correct edge and land underneath a device obstruction.",
      },
    ],
    manualCheck: "Try portrait and landscape on a device with an inset. Check the last action, the last line of the form, and the keyboard-open state. Repeat with a zero inset.",
    vlintRules: [],
    cssPrimitives: ["env(safe-area-inset-bottom, 0px)", "padding-bottom"],
    agentPrompts: {
      vague: "Fix the bottom padding.",
      precise: "Extend the checkout bar to the bottom of the screen. Give Pay at least one rem of clearance and respect a larger bottom safe area. Account for the resulting bar height in the scrollable content.",
    },
    faq: [
      {
        q: "When should the inset be added instead of taking the maximum?",
        a: "Use addition if the design needs one rem beyond the entire protected area. With max(), a two-rem inset yields two rem of total space. With addition it yields three.",
      },
      {
        q: "Why does the value stay at zero?",
        a: "Check the device and viewport configuration. A browser that already confines the page to a safe area may have no additional inset to report.",
      },
    ],
    primaryKeyword: "safe-area-inset-bottom",
    specimenKind: "safe-area",
    sources: [
      references["mdn-env"],
      references["mdn-css-lengths-and-viewport-units"],
      references["wcag-2-4-11"],
      references["webkit-device-safe-areas"],
    ],
  },
  {
    slug: "negative-space",
    term: "Negative space",
    aka: ["White space"],
    discipline: "design",
    pillar: "layout",
    summary: "Negative space is the area between and around the parts of a design. In a form, the shorter gap between a label and its field helps you see which field the label belongs to. The space can be any color.",
    whenToUse: ["Use differences in distance to group related controls before adding another outline or divider."],
    whenNotToUse: ["Space alone cannot tell someone what a set of radio buttons means. Give the group a label as well."],
    anatomy: [
      {
        id: "inner-gap",
        label: "Inner gap",
        role: "Keep the label, field, and hint close enough to read as one unit.",
      },
      { id: "outer-gap", label: "Outer gap", role: "Leave a larger interval between fields or groups." },
      {
        id: "page-margin",
        label: "Page margin",
        role: "Leave a boundary between content and the edge of the screen.",
      },
    ],
    confusedWith: [
      {
        slug: "visual-hierarchy",
        difference: "Negative space is one cue to hierarchy. A heading can also stand out through size, weight, or position.",
      },
      {
        slug: "uneven-gutter",
        difference: "An uneven gutter can make spacing suggest a relationship the author never intended.",
      },
    ],
    manualCheck: "Use a long hint followed by a short label. Cover the inputs and see which label the hint appears to explain. Restore the fields and try enlarged text.",
    vlintRules: [],
    cssPrimitives: ["gap", "padding"],
    agentPrompts: {
      vague: "Make this page less crowded.",
      precise: "Group each address label, input, and hint. Try 4px inside a group and 16px between groups. Keep labels visible above their fields when a hint wraps.",
    },
    faq: [
      {
        q: "Is more space always better?",
        a: "Excess distance can separate a hint from its field or hide an important action below the fold. Compare two gap sizes with the same content and screen width.",
      },
    ],
    primaryKeyword: "negative space in design",
    specimenKind: "negative-space",
    sources: [
      references["nng-five-principles-of-visual-design"],
      references["nng-visual-hierarchy"],
      references["mdn-gap"],
      references["gov-uk-spacing"],
    ],
  },
  {
    slug: "visual-hierarchy",
    term: "Visual hierarchy",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "Visual hierarchy is the order in which information draws attention. On a failed deployment page the result should be easier to find than the time of the last refresh.",
    whenToUse: ["Decide what a returning reader needs to notice first, what explains it, and what they can do next. Give those parts different levels of emphasis."],
    whenNotToUse: ["If everything looks urgent, changing the color of every heading will do little. Decide which details belong together and which can wait."],
    anatomy: [
      { id: "opening-cue", label: "Opening cue", role: "Use the main heading to state the outcome." },
      {
        id: "evidence",
        label: "Evidence",
        role: "Put the failed step and relevant project beside that heading.",
      },
      {
        id: "action",
        label: "Action",
        role: "Give the next useful action a distinct label and position. Let secondary links carry less weight.",
      },
    ],
    confusedWith: [
      {
        slug: "negative-space",
        difference: "Spacing groups related content. Hierarchy orders those groups by importance.",
      },
      {
        slug: "surface-hierarchy",
        difference: "Surfaces can separate the active layer from its background. Hierarchy also works on a single flat page.",
      },
    ],
    manualCheck: "Show the screen briefly to someone unfamiliar with it. Ask what happened, which project it affects, and where they would go next. Then follow the headings with a screen reader.",
    vlintRules: [],
    agentPrompts: {
      vague: "Give this screen some hierarchy.",
      precise: "Lead with Deployment failed and the project name. Put the failed check and View log next. Group the build ID, timestamp, and refresh controls below the result.",
    },
    faq: [
      {
        q: "How many heading sizes do I need?",
        a: "Start with the number of distinctions a reader needs. Heading levels describe the outline. You can style two levels alike when indentation or position already explains their relationship.",
      },
    ],
    primaryKeyword: "visual hierarchy",
    specimenKind: "negative-space",
    sources: [
      references["nng-visual-hierarchy"],
      references["nng-five-principles-of-visual-design"],
      references["wcag-1-4-1"],
    ],
  },
  {
    slug: "aspect-ratio",
    term: "Aspect ratio",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "An aspect ratio relates width to height. A 16:9 frame that is 320 CSS pixels wide needs 180 pixels of height. A square photo inside it needs a decision about cropping or unused space.",
    whenToUse: ["Reserve a predictable shape for an image, video, or chart before the data arrives. Let one dimension adapt to the available space."],
    whenNotToUse: ["Avoid forcing a block of translated text into a fixed ratio. Its required height depends on the words and font size."],
    anatomy: [
      {
        id: "frame",
        label: "Frame",
        role: "An aspect-ratio declaration supplies a preferred proportion when at least one size is automatic.",
      },
      {
        id: "content",
        label: "Content",
        role: "Use the original image dimensions to describe its own shape.",
      },
      {
        id: "fit",
        label: "Fit",
        role: "Contain preserves the entire image with spare space. Cover fills the frame by cropping excess.",
      },
    ],
    confusedWith: [
      {
        slug: "stretched-image",
        difference: "Stretching changes the subject’s proportions. A crop changes how much of the subject you see.",
      },
      {
        slug: "cumulative-layout-shift",
        difference: "Reserving the right frame can prevent later content from shifting when an image loads.",
      },
    ],
    manualCheck: "Load a square diagram, a portrait, and a wide photograph. Compare the frame before and after download. Check that a circle remains circular and every required label survives.",
    vlintRules: [
      {
        finding: "image",
        defectLabel: "The image is stretched to match the frame",
        status: "enforced",
        expectedSignal: "With object-fit: fill, vlint compares the content box with the natural aspect ratio. A stretch of more than 8% can trigger a finding when both content dimensions exceed 24px. The stretch check skips SVG URLs. Look for lost labels yourself when using cover.",
      },
    ],
    cssPrimitives: ["aspect-ratio: 16 / 9", "object-fit: contain", "object-fit: cover"],
    agentPrompts: {
      vague: "Normalize all the thumbnails.",
      precise: "Reserve a 16:9 frame for each preview. Use cover for scenery and contain for diagrams with labels at the edges. Preserve the source dimensions on the image.",
    },
    faq: [
      {
        q: "Why does aspect-ratio appear to be ignored?",
        a: "Check whether both width and height are definite. A preferred ratio needs a dimension it can influence. Minimum sizes and the content itself can also change the final result.",
      },
    ],
    primaryKeyword: "css aspect ratio",
    specimenKind: "aspect-ratio",
    sources: [references["mdn-aspect-ratio"], references["mdn-html-images"], references["mdn-object-fit"]],
  },
  {
    slug: "scroll-snap",
    term: "Scroll snap",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "Scroll snap helps a scrolling area settle at chosen positions. A gallery can stop with the next photograph aligned to its left padding after you release a swipe.",
    whenToUse: ["Give a strip of distinct items useful stopping places. Try proximity when readers also need to stop between them."],
    whenNotToUse: ["Avoid forcing every paragraph to snap to the top. Readers need to pause halfway through long content and keep their place as they move."],
    anatomy: [
      {
        id: "scroller",
        label: "Scroller",
        role: "Choose the axis and strictness with scroll-snap-type.",
      },
      {
        id: "target",
        label: "Target",
        role: "Choose which edge or center should align with scroll-snap-align on each child.",
      },
      {
        id: "inset",
        label: "Inset",
        role: "Use scroll-padding to leave room inside the visible area for a fixed control.",
      },
    ],
    confusedWith: [
      {
        slug: "scroll-chaining",
        difference: "Snapping affects where a scroll settles. Chaining affects which area moves after the current one reaches an edge.",
      },
      {
        slug: "scroll-margin",
        difference: "Scroll margin adjusts a target’s alignment area and can also help ordinary anchor navigation.",
      },
    ],
    manualCheck: "Try a slow drag, a quick flick, and the Next button. Enlarge the text until one caption is taller than the visible area and verify you can reach all of it.",
    vlintRules: [],
    cssPrimitives: ["scroll-snap-type: x proximity", "scroll-snap-align: start", "scroll-padding-inline"],
    agentPrompts: {
      vague: "Make the gallery snap.",
      precise: "Use horizontal proximity snapping on the photo strip. Align the start of each photo with the strip padding. Keep Previous and Next buttons usable for someone who cannot swipe.",
    },
    faq: [
      {
        q: "What is the difference between mandatory and proximity?",
        a: "Mandatory asks the browser to finish at a snap position when one is available. Proximity lets it settle elsewhere. Try the longer content before choosing the stricter mode.",
      },
    ],
    primaryKeyword: "css scroll snap",
    specimenKind: "scroll-snap",
    sources: [
      references["mdn-scroll-snap-type"],
      references["mdn-scroll-snap-align"],
      references["mdn-scroll-snap-stop"],
      references["mdn-scroll-padding"],
    ],
  },
  {
    slug: "scroll-chaining",
    term: "Scroll chaining",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "Scroll chaining is the transfer of scrolling from one area to another at a boundary. At the end of a long comments panel, the next wheel movement can move the article underneath it.",
    whenToUse: ["Keep the handoff when the panel is part of the reading path. Contain it when finishing a scroll through a floating panel should leave the article in place."],
    whenNotToUse: ["A modal needs separate handling for focus and background interaction. Changing scroll behavior alone cannot supply either."],
    anatomy: [
      {
        id: "inner-scroller",
        label: "Inner scroller",
        role: "Make sure the panel actually scrolls and has a boundary to reach.",
      },
      { id: "ancestor", label: "Ancestor", role: "Identify the page or outer panel that moves next." },
      {
        id: "boundary-policy",
        label: "Boundary policy",
        role: "Apply overscroll-behavior-y: contain to the scroll container when you want vertical movement to stop there.",
      },
    ],
    confusedWith: [
      {
        slug: "scroll-snap",
        difference: "Scroll snap can align a comment inside a panel. Scroll chaining can move the page beyond that panel.",
      },
      {
        slug: "inert-background",
        difference: "Inert affects interaction with the background. Scroll chaining concerns movement at scroll boundaries.",
      },
    ],
    manualCheck: "Record the page position. Use a trackpad to reach the last comment and continue the gesture. Compare the page position. Repeat on a phone and with a panel that has only one comment.",
    vlintRules: [],
    cssPrimitives: ["overscroll-behavior-y: contain", "overflow-y: auto"],
    agentPrompts: {
      vague: "Stop the page jumping.",
      precise: "Give the comment panel a bounded height and its own vertical scrolling. Contain vertical scrolling at either end. Keep the rest of the page scrollable when the pointer is outside the panel.",
    },
    faq: [
      {
        q: "How do contain and none differ?",
        a: "Both can prevent chaining. Contain permits local overscroll feedback such as a bounce. None also requests that this feedback be suppressed. Check the behavior on the device you support.",
      },
    ],
    primaryKeyword: "scroll chaining",
    specimenKind: "scroll-snap",
    sources: [
      references["mdn-overscroll-behavior"],
      references["mdn-overflow"],
      references["mdn-touch-action"],
    ],
  },
  {
    slug: "z-index-scale",
    term: "Z-index scale",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A z-index scale names a small set of paint levels for elements that share a stacking context. A product can reserve one level for a sticky heading and a higher one for a floating editor.",
    whenToUse: ["Use named levels when several components must agree about which one can cover another. Document which parent each value assumes."],
    whenNotToUse: ["A tooltip inside a lower stacking context cannot escape by taking the largest value in the file. Identify the competing parents first."],
    anatomy: [
      {
        id: "scope",
        label: "Scope",
        role: "Identify the common context, such as the document or an isolated canvas.",
      },
      {
        id: "levels",
        label: "Levels",
        role: "Give the numbers names tied to roles such as annotation, toolbar, and panel.",
      },
      {
        id: "exceptions",
        label: "Exceptions",
        role: "Document which components use the browser’s top layer and follow its ordering.",
      },
    ],
    confusedWith: [
      {
        slug: "stacking-context",
        difference: "The context is the boundary. The scale is a convention for ordering elements that compete inside it.",
      },
    ],
    manualCheck: "Open all three layers. Inspect the containing contexts and click each exposed action. Then open a native modal and confirm that editor panels remain underneath it.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "A higher sibling catches clicks on the toolbar",
        status: "enforced",
        expectedSignal: "Inspect the center of each control. An intentional menu over the page can be exempt from the automated obstruction check.",
      },
    ],
    cssPrimitives: ["z-index", "isolation: isolate"],
    agentPrompts: {
      vague: "Make the menu z-index huge.",
      precise: "Inside the editor define levels for annotations, toolbar, and open panel. Reproduce a toolbar crossing an annotation and a panel crossing both. Leave the site header outside the editor’s scale.",
    },
    faq: [
      {
        q: "How far apart should the numbers be?",
        a: "Choose gaps that make a future insertion readable. A gap of ten has no special rendering behavior. Order and scope are what change the result.",
      },
    ],
    primaryKeyword: "z index css",
    specimenKind: "stacking-context",
    sources: [references["mdn-stacking-contexts"], references["mdn-z-index"], references["mdn-popover-api"]],
  },
  {
    slug: "baseline-grid",
    term: "Baseline grid",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A baseline grid is a set of horizontal guides for aligning successive lines of type. A caption with a 20px line height and body text with a 24px line height can share a 4px rhythm if their starting baselines also line up.",
    whenToUse: ["Use a shared rhythm when readers move between adjacent columns, such as amounts and the notes that explain them."],
    whenNotToUse: ["Let long translations, enlarged text, and user spacing settings take the room they need. A fixed row height can cut off descenders."],
    anatomy: [
      {
        id: "baseline",
        label: "Baseline",
        role: "Find the line the letters sit on. The bottom of the box includes extra space.",
      },
      {
        id: "interval",
        label: "Interval",
        role: "Choose a step that fits the line heights in the layout.",
      },
      {
        id: "starting-point",
        label: "Starting point",
        role: "Align the first baselines before comparing the interval. Font metrics can shift the first line.",
      },
    ],
    confusedWith: [
      {
        slug: "optical-alignment",
        difference: "Optical alignment considers what looks balanced in one mark. A baseline grid coordinates repeated lines.",
      },
      {
        slug: "css-subgrid",
        difference: "CSS subgrid shares grid tracks. It has no built-in rule for where the letters sit inside those tracks.",
      },
    ],
    manualCheck: "Overlay horizontal guides, then switch to the fallback font. Compare the first line and the fifth. Increase line spacing and check letters with tails, such as g and y.",
    vlintRules: [
      {
        finding: "cut-off",
        defectLabel: "Fixed rows clip tall glyphs",
        status: "enforced",
        expectedSignal: "Check the actual font and a fallback at increased spacing. A baseline mismatch by itself calls for visual inspection.",
      },
    ],
    cssPrimitives: ["line-height", "align-items: baseline"],
    agentPrompts: {
      vague: "Line all the text up.",
      precise: "Align the first baseline of each price with its description. Start with line heights that follow a four-pixel step at the default size. Let rows grow when text wraps or a reader changes spacing.",
    },
    faq: [
      {
        q: "Does setting the same line height guarantee alignment?",
        a: "Two fonts can have different ascenders and descenders within the same line box. Compare the first baseline, and try baseline alignment on the containing row.",
      },
    ],
    primaryKeyword: "baseline grid",
    specimenKind: "baseline-grid",
    sources: [
      references["mdn-line-height"],
      references["mdn-align-items"],
      references["wcag-1-4-12"],
      references["adobe-spectrum-typography"],
    ],
  },
  {
    slug: "responsive-grid",
    term: "Responsive grid",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A responsive grid changes how many columns fit as space changes. With 16rem cards and a 1rem gap, two cards need at least 33rem of content width before any outer padding.",
    whenToUse: ["Let a gallery or project list adapt to the space it receives. Choose the minimum from the longest useful label and the controls that must stay together."],
    whenNotToUse: ["Use a single column for a sequence whose order matters more than density. Use shared table columns for values that must align across all rows."],
    anatomy: [
      {
        id: "minimum",
        label: "Minimum",
        role: "Let a track shrink to the container width if the container itself is narrower than one card.",
      },
      {
        id: "repetition",
        label: "Repetition",
        role: "With auto-fit, unused tracks collapse and occupied ones can grow.",
      },
      {
        id: "gap",
        label: "Gap",
        role: "Include the space between cards when predicting where another one will fit.",
      },
    ],
    confusedWith: [
      {
        slug: "bento-grid",
        difference: "A bento grid deliberately gives selected cards larger spans. Responsive repetition can give each the same space.",
      },
      {
        slug: "container-queries",
        difference: "A grid can change the number of cards per row. A container query can change the contents inside one card.",
      },
    ],
    manualCheck: "Resize the container through 33rem and 50rem. Confirm two and then three columns fit. Put one very long name in the first card and check the whole page for sideways scrolling.",
    vlintRules: [
      {
        finding: "page-scroll",
        defectLabel: "The minimum exceeds the width of a single column",
        status: "enforced",
        expectedSignal: "Check a container narrower than the chosen minimum. An outer wrapper may also add padding or margins.",
      },
    ],
    cssPrimitives: ["display: grid", "repeat(auto-fit, minmax(min(100%, 16rem), 1fr))", "gap"],
    agentPrompts: {
      vague: "Make it three columns on desktop.",
      precise: "Fit as many cards as the container allows, with a 16rem preferred minimum and a 1rem gap. Keep a single card within the container below 16rem. Test with one, two, and seven cards.",
    },
    faq: [
      {
        q: "When would I choose auto-fill?",
        a: "Use auto-fill to retain empty tracks. With room for three cards and only two present, auto-fill can keep the width of the third slot. Auto-fit can let the two occupied tracks expand.",
      },
      {
        q: "How does this differ from wrapping flex items?",
        a: "Grid shares column tracks across rows. Flexbox distributes free space on each line independently, which can give the last row different widths.",
      },
    ],
    primaryKeyword: "responsive grid css",
    specimenKind: "bento-grid",
    sources: [
      references["mdn-grid-template-columns"],
      references["web-dev-ten-css-layouts"],
      references["mdn-min-content"],
    ],
  },
  {
    slug: "fluid-spacing",
    term: "Fluid spacing with CSS clamp()",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "Fluid spacing changes continuously between two bounds. With clamp(12px, 3vw, 32px), a 320px viewport gives a 12px gap, an 800px viewport gives 24px, and a 1200px viewport gives 32px.",
    whenToUse: ["Use a fluid gap when a wide layout has room to breathe and a compact one needs a lower limit. Express the bounds in units that suit the content."],
    whenNotToUse: ["Change the layout when the controls cannot fit at the smallest useful gap. Reducing the gap further can make the targets hard to distinguish."],
    anatomy: [
      {
        id: "minimum",
        label: "Minimum",
        role: "The first argument is the floor. Three percent of 320px would be 9.6px, so 12px wins.",
      },
      {
        id: "preferred-value",
        label: "Preferred value",
        role: "The middle argument supplies the changing value. At 800px it is inside the bounds.",
      },
      {
        id: "maximum",
        label: "Maximum",
        role: "The last argument caps the growth. At 1200px it replaces the computed 36px with 32px.",
      },
    ],
    confusedWith: [
      {
        slug: "viewport-units",
        difference: "Viewport units supply one possible input. The clamp function adds the upper and lower limits.",
      },
      {
        slug: "container-queries",
        difference: "A sidebar can be narrow on a large display. A container-relative unit may fit its needs better than vw.",
      },
    ],
    manualCheck: "Inspect the computed gap at 320px, 800px, and 1200px. Resize the sidebar without changing the browser width. The vw term should stay the same.",
    vlintRules: [],
    cssPrimitives: ["gap: clamp(12px, 3vw, 32px)"],
    agentPrompts: {
      vague: "Make the whitespace scale.",
      precise: "Set the gap between preview cards to clamp(12px, 3vw, 32px). Keep the space inside each label fixed. Test the two bounds as well as a width between them.",
    },
    faq: [
      {
        q: "Can the middle argument use rem and vw together?",
        a: "Yes. Compatible lengths can participate in an expression such as clamp(0.75rem, 0.5rem + 1vw, 2rem). Try changing the root font size as well as the window.",
      },
      {
        q: "What if the minimum is larger than the maximum?",
        a: "The minimum wins. Test inputs in which a relative lower bound can grow larger than a fixed upper bound.",
      },
    ],
    primaryKeyword: "css clamp",
    specimenKind: "negative-space",
    sources: [
      references["mdn-clamp"],
      references["mdn-css-lengths-and-viewport-units"],
      references["mdn-container-queries"],
    ],
  },
  {
    slug: "sticky-footer",
    term: "Sticky footer",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A sticky footer sits at the bottom of a short page and follows the content of a long one. Load an empty cart, then add twenty items. You should have to scroll to reach the footer in the second case.",
    whenToUse: ["Use this pattern when the page needs a natural ending even with little content, such as a search with no matches."],
    whenNotToUse: ["For a purchase action that must stay visible while someone scrolls, design a persistent action bar and account for what it covers."],
    anatomy: [
      {
        id: "page-shell",
        label: "Page shell",
        role: "Give the grid a minimum height that can fill the viewport. A minimum leaves room to grow.",
      },
      {
        id: "main-row",
        label: "Main row",
        role: "Use the flexible middle row to take the spare height between header and footer.",
      },
      { id: "footer", label: "Footer", role: "Leave it in the flow so more content pushes it down." },
    ],
    confusedWith: [
      {
        slug: "fixed-positioning",
        difference: "A fixed bar can stay in sight over the content. A sticky footer reaches the view’s lower edge only when the page is short.",
      },
      { slug: "sticky-positioning", difference: "This layout can use a grid without position: sticky." },
    ],
    manualCheck: "Load zero results and enough results to scroll. Double the footer copy and expand the mobile browser controls. Check the final item for overlap and the footer for spare space below it.",
    vlintRules: [
      {
        finding: "floating-footer",
        defectLabel: "The footer stops high on a short page",
        status: "enforced",
        expectedSignal: "Check a short, non-scrolling document with a page footer. The empty space beneath it must reach both 140px and 18% of viewport height. Inspect the content above and below the footer too.",
      },
    ],
    cssPrimitives: ["min-height: 100dvh", "grid-template-rows: auto 1fr auto"],
    agentPrompts: {
      vague: "Stick the footer to the bottom.",
      precise: "Give the page a grid with auto 1fr auto rows and a minimum height of 100dvh. Keep the footer after the main region. A long result list must push it below the fold.",
    },
    faq: [
      {
        q: "Should I give the page a fixed viewport height?",
        a: "A fixed height can force long content into an inner scroll area. Start with a minimum height if the document should do the scrolling.",
      },
    ],
    primaryKeyword: "css sticky footer",
    specimenKind: "holy-grail",
    sources: [
      references["mdn-sticky-footers"],
      references["mdn-grid-template-rows"],
      references["mdn-css-lengths-and-viewport-units"],
    ],
  },
  {
    slug: "overflow-clipping",
    term: "Overflow clipping",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "Clipping cuts off paint beyond a boundary. With overflow: hidden the box can scroll under script or when focus moves. With overflow: clip it cannot scroll to reveal what you hid.",
    whenToUse: ["Clip decorative artwork that extends beyond its frame. Keep controls and essential text out of the clipped area."],
    whenNotToUse: ["Avoid applying overflow: hidden to the entire page to silence a horizontal scrollbar. Find the element that is wider than its container first."],
    anatomy: [
      {
        id: "edge",
        label: "Edge",
        role: "Locate the box that clips the content. Its bounds may differ from the window.",
      },
      {
        id: "scroll-behavior",
        label: "Scroll behavior",
        role: "Choose whether the clipped area must remain reachable by scrolling.",
      },
      {
        id: "layout",
        label: "Layout",
        role: "Unlike hidden, clip alone does not create a new block formatting context. Use flow-root if you need one.",
      },
    ],
    confusedWith: [
      {
        slug: "text-clipping",
        difference: "Text clipping is one symptom of a boundary. The same boundary might deliberately crop a background.",
      },
      {
        slug: "flex-truncation",
        difference: "An ellipsis gives a visible clue that text continues. Bare clipping can leave half a letter.",
      },
    ],
    manualCheck: "Tab to the last link, inspect the outline, and use the console to change the container’s scrollLeft. Compare hidden with clip on both axes.",
    vlintRules: [
      {
        finding: "cut-off",
        defectLabel: "An action is only partially visible",
        status: "enforced",
        expectedSignal: "Check controls and text beyond a non-scrolling edge. An ellipsis or line clamp can be treated as intentional.",
      },
    ],
    cssPrimitives: ["overflow: clip", "overflow: hidden", "display: flow-root"],
    agentPrompts: {
      vague: "Hide the overflow.",
      precise: "Clip the background graphic at the card edge. Keep the heading, links, and focus outlines in a separate layer with room to wrap. Leave the document scrollable.",
    },
    faq: [
      {
        q: "Why did my sticky heading change when I hid overflow?",
        a: "Hidden can establish a scroll container that changes the reference for sticky positioning. Inspect the computed overflow on both axes before switching to clip.",
      },
      {
        q: "Can I mix clip with auto?",
        a: "If one axis has a scrollable overflow value, clip on the other can compute to hidden. Inspect the computed pair instead of relying on one declaration.",
      },
    ],
    primaryKeyword: "overflow clip",
    specimenKind: "flex-truncation",
    sources: [references["mdn-overflow"], references["mdn-overflow-x"], references["mdn-overflow-y"]],
  },
  {
    slug: "scroll-margin",
    term: "Scroll margin",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "Scroll margin adds space around a target when the browser brings it into view. An 80px scroll margin above a heading can leave room for a 64px sticky bar and a 16px gap.",
    whenToUse: ["Apply it to particular targets that need extra breathing room when a reader follows an anchor link or uses scrollIntoView()."],
    whenNotToUse: ["If one toolbar covers every destination in a scroll area, consider scroll padding on that area. Applying both can add more space than intended."],
    anatomy: [
      {
        id: "target",
        label: "Target",
        role: "Put the ID and scroll margin on the element the browser scrolls to.",
      },
      {
        id: "obstruction",
        label: "Obstruction",
        role: "Measure how much of the scroll area the header covers after it wraps.",
      },
      {
        id: "boundary",
        label: "Boundary",
        role: "Near the start or end of a document, there may be too little travel to achieve the requested gap.",
      },
    ],
    confusedWith: [
      {
        slug: "sticky-positioning",
        difference: "Sticky positioning keeps a bar in view. Scroll margin gives a destination room to appear beside it.",
      },
      {
        slug: "scroll-snap",
        difference: "Scroll snap chooses stopping positions. Scroll margin changes the area the browser uses for a given target.",
      },
    ],
    manualCheck: "Open a deep link in a new tab, then follow it from the contents list. Try the first, middle, and last headings. Repeat after zoom makes the header wrap.",
    vlintRules: [],
    cssPrimitives: ["scroll-margin-block-start", "scroll-padding-block-start"],
    agentPrompts: {
      vague: "Fix the anchor links.",
      precise: "Leave a 16px gap below the 64px sticky header when someone follows a section link. Share the header height with the target’s scroll margin and update it when the header wraps.",
    },
    faq: [
      {
        q: "Does scroll margin change the space between headings?",
        a: "It changes the target area used for scrolling. The normal gap in the page layout stays the same.",
      },
      {
        q: "Why can a heading remain hidden?",
        a: "Check which element has the ID, which element actually scrolls, and whether a script sets a numeric scroll position after the browser aligns the target.",
      },
    ],
    primaryKeyword: "scroll margin top",
    specimenKind: "sticky-fixed",
    sources: [
      references["mdn-scroll-margin"],
      references["mdn-scroll-padding"],
      references["wcag-2-4-11"],
      references["mdn-scrollintoview"],
    ],
  },
  {
    slug: "viewport-units",
    term: "Viewport units",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "A viewport unit measures a fraction of the browser’s available frame. On a phone the address bar can appear and disappear. A panel sized to 100vh can extend under the controls even though it fits when they retract.",
    whenToUse: ["Choose a small viewport height for a stable welcome panel that should fit with the browser controls open. Use dynamic height for a panel that should follow the changing space."],
    whenNotToUse: ["A long article needs room to grow beyond one screen. A panel inside a small card should usually take its size from the card."],
    anatomy: [
      {
        id: "small",
        label: "Small",
        role: "100svh uses the small viewport with dynamic browser controls expanded.",
      },
      {
        id: "large",
        label: "Large",
        role: "100lvh uses the large viewport. The default vh unit corresponds to lvh.",
      },
      {
        id: "dynamic",
        label: "Dynamic",
        role: "100dvh follows the current viewport between those bounds. The browser can update it in steps.",
      },
    ],
    confusedWith: [
      {
        slug: "safe-area-inset",
        difference: "Safe area insets account for obstructions at an edge. Choosing a height unit cannot protect a button from every cutout.",
      },
      {
        slug: "fluid-spacing",
        difference: "Clamp can constrain a viewport-based value between a minimum and a maximum.",
      },
    ],
    manualCheck: "Show the address bar, hide it by scrolling, and rotate the phone. Compare the lower edge of Continue with the visible area. Open the keyboard in a nearby field and check again.",
    vlintRules: [],
    cssPrimitives: ["min-height: 100svh", "min-height: 100dvh", "min-height: 100lvh"],
    agentPrompts: {
      vague: "Make the introduction full screen.",
      precise: "Give the introduction a minimum height of 100svh so Continue fits with browser controls visible. Let the page grow for long copy. Use the space inside the panel for layout instead of measuring every child against the window.",
    },
    faq: [
      {
        q: "Does 100dvh always subtract the on-screen keyboard?",
        a: "No. A keyboard can overlay content or resize a different viewport. Test the focused field on each supported browser and let the page scroll as needed.",
      },
      {
        q: "Why can 100vw cause horizontal scrolling?",
        a: "A viewport-wide element can include room used by a scrollbar, and its parent can add padding. Try the width of the containing block before sizing a normal row to the whole viewport.",
      },
    ],
    primaryKeyword: "dvh vs vh",
    specimenKind: "safe-area",
    sources: [
      references["mdn-css-lengths-and-viewport-units"],
      references["webkit-device-safe-areas"],
      references["mdn-env"],
    ],
  },
  {
    slug: "intrinsic-sizing",
    term: "Intrinsic sizing",
    aka: [],
    discipline: "design",
    pillar: "layout",
    summary: "Intrinsic sizing lets the content help decide the size of a box. “New York City” can fit on one line, break at spaces, or choose a width between those extremes.",
    whenToUse: ["Let a button follow its label or a sidebar follow the longest short heading while making room for wrapping."],
    whenNotToUse: ["A long identifier with no spaces can make even a minimum width too wide. Give it a break opportunity or put it in a local scroller."],
    anatomy: [
      {
        id: "minimum",
        label: "Minimum",
        role: "For ordinary text, min-content measures the width with soft wrapping opportunities taken.",
      },
      {
        id: "maximum",
        label: "Maximum",
        role: "Max-content measures the width without soft line breaks.",
      },
      {
        id: "fit",
        label: "Fit",
        role: "Fit-content can grow with the available space between the intrinsic limits.",
      },
    ],
    confusedWith: [
      {
        slug: "flex-truncation",
        difference: "A flex item’s automatic minimum can reflect its contents. Reducing that minimum lets a narrower child use an ellipsis.",
      },
      {
        slug: "css-subgrid",
        difference: "A subgrid can make a child contribute to sizing tracks it shares with its parent.",
      },
    ],
    manualCheck: "Try New York City with normal spaces, then nonbreaking spaces. Shrink the parent. Compare the minimum width of each label and the effect of overflow-wrap: anywhere.",
    vlintRules: [
      {
        finding: "spill",
        defectLabel: "A label keeps a wider minimum than its parent",
        status: "enforced",
        expectedSignal: "Check a long identifier and the narrowest container. Inspect the parent’s minimum size if the child itself appears to fit.",
      },
    ],
    cssPrimitives: ["min-content", "max-content", "fit-content"],
    agentPrompts: {
      vague: "Make the labels fit.",
      precise: "Compare min-content, max-content, and fit-content on the same place name. Give the label a border so the width is visible. Let an unbroken place code wrap before it widens the card.",
    },
    faq: [
      {
        q: "Is min-content always the longest word?",
        a: "It depends on the allowed breaks. Hyphenation, writing system, white-space, and overflow-wrap can change where the browser may wrap.",
      },
    ],
    primaryKeyword: "intrinsic sizing css",
    specimenKind: "container-query",
    sources: [
      references["mdn-min-content"],
      references["mdn-max-content"],
      references["mdn-fit-content"],
      references["mdn-min-width"],
      references["mdn-overflow-wrap"],
    ],
  },
];
