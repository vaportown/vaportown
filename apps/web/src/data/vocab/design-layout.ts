// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";

export const DESIGN_LAYOUT_TERMS: readonly VocabTerm[] = [
  {
    slug: "bento-grid",
    term: "Bento Grid",
    aka: ["Bento Box Layout", "Modular Tile Grid", "Asymmetric Feature Grid"],
    discipline: "design",
    pillar: "layout",
    summary:
      "A bento grid arranges heterogeneous cards of varying column and row spans inside a strict CSS Grid with uniform gutters and outer edges. Unlike ad-hoc multi-column layouts, every tile snaps to shared track lines so dashboards, feature summaries, and telemetry panels stay aligned across desktop viewports before collapsing to single columns on mobile.",
    whenToUse: [
      "Summarize distinct product capabilities, metrics, or live status previews on one scannable canvas.",
      "Pair one dominant hero tile (spanning two columns or rows) with smaller supporting tiles on shared track lines.",
      "Organize editorial or dashboard surfaces that need uniform gap rhythm across unequal card footprints.",
    ],
    whenNotToUse: [
      "Long sequential reading flows or step-by-step documentation where visual scanning order must be strictly linear.",
      "Uniform lists of identical items such as search results or user directories, where a responsive grid or data table scans faster.",
      "Dense multi-column forms where staggered spans break tab order and field grouping.",
    ],
    anatomy: [
      {
        id: "grid-shell",
        label: "Grid container",
        role: "Defines explicit column tracks and uniform gap tokens",
      },
      {
        id: "hero-tile",
        label: "Hero span tile",
        role: "Spans multiple tracks via grid-column or grid-row",
      },
      {
        id: "module-tile",
        label: "Module tile",
        role: "Self-contained card anchored to a single grid cell",
      },
      {
        id: "gutter",
        label: "Uniform gutter",
        role: "Fixed gap separating adjacent card borders evenly",
      },
    ],
    confusedWith: [
      {
        slug: "masonry-layout",
        difference:
          "Masonry packs variable-height items into columns without horizontal row alignment, whereas a bento grid locks both horizontal and vertical track edges.",
      },
      {
        slug: "responsive-grid",
        difference:
          "A responsive grid repeats equal-sized cells across breakpoints; a bento grid assigns intentional asymmetric spans to establish tile priority.",
      },
      {
        slug: "card",
        difference:
          "A card is an individual surface primitive, while a bento grid is the parent spatial system coordinating multiple cards and spans.",
      },
    ],
    agentPrompts: {
      vague: "Make a modern bento box layout for the feature cards.",
      precise:
        "Build a 12-column CSS Grid bento layout with grid-template-columns: repeat(12, minmax(0, 1fr)), gap: var(--gutter), and explicit grid-column spans (span 7, span 5, span 4). Give every tile min-width: 0, shared border-radius: var(--radius), and collapse all tiles to grid-column: 1 / -1 below 768px.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Unequal vertical or horizontal spacing between bento tiles",
        expectedSignal:
          "vlint flags framed tiles whose adjacent margins and grid gaps produce unequal gutters.",
      },
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Wide tile span or intrinsic content widens the page past viewport width",
        expectedSignal:
          "vlint reports horizontal overflow when a grid track lacks minmax(0, 1fr) on phone viewports.",
      },
    ],
    specimenKind: "bento-grid",
    tokensUsed: ["--gutter", "--radius", "--pad-x", "--paper", "--dark", "--rule-on-light"],
    cssPrimitives: [
      "display: grid",
      "grid-template-columns: repeat(12, minmax(0, 1fr))",
      "grid-column: span 6",
      "grid-auto-flow: dense",
      "gap",
    ],
    faq: [
      {
        q: "Should a bento grid use grid-auto-flow: dense?",
        a: "Use grid-auto-flow: dense with caution on interactive tiles because dense packing reorders visual placement relative to DOM source order, which breaks keyboard Tab focus predictability. Prefer explicit span math that fills every row deterministically.",
      },
      {
        q: "How should a bento grid collapse on mobile viewports?",
        a: "Reset every tile to grid-column: 1 / -1 and grid-row: auto below 768px so cards stack in logical reading order without cramped two-column squeezes or horizontal scrolling.",
      },
      {
        q: "Why do bento tiles sometimes blow past their assigned track width?",
        a: "Using 1fr instead of minmax(0, 1fr) sets an implicit min-width: auto floor on tracks. Long code spans, URLs, or wide SVGs then force the track wider than its fraction, causing horizontal overflow.",
      },
    ],
    primaryKeyword: "bento grid layout css",
    secondaryKeywords: [
      "bento box ui design",
      "asymmetric css grid layout",
      "bento grid responsive collapse",
      "dashboard bento cards",
    ],
  },
  {
    slug: "holy-grail-layout",
    term: "Holy Grail Layout",
    aka: ["App Shell Grid", "Three-Column Shell", "Header Sidebar Main Footer Layout"],
    discipline: "design",
    pillar: "layout",
    summary:
      "A holy grail layout structures an application viewport into a full-width header, a main content column flanked by one or two sidebars, and a full-width footer. Built with CSS Grid template areas and minmax(0, 1fr) on the center track, it keeps side rails predictable while letting the center workspace expand across available viewport space.",
    whenToUse: [
      "Documentation sites with a left navigation tree, center reading column, and right on-page table of contents.",
      "IDE, email, or dashboard workspaces combining top global chrome, a collapsible sidebar, primary canvas, and optional inspector rail.",
      "Pages whose footer must stay pinned to the bottom edge even when center content is shorter than one screen.",
    ],
    whenNotToUse: [
      "Marketing landing pages or single-column essays where side rails steal horizontal measure from editorial copy.",
      "Narrow mobile viewports without a drawer or bottom-sheet collapse strategy for secondary rails.",
    ],
    anatomy: [
      {
        id: "header-bar",
        label: "Header region",
        role: "Full-width top chrome spanning all grid columns",
      },
      {
        id: "nav-rail",
        label: "Primary sidebar",
        role: "Fixed or bounded navigation rail on the inline start",
      },
      {
        id: "main-stage",
        label: "Main track",
        role: "Fluid minmax(0, 1fr) primary workspace and reading pane",
      },
      {
        id: "aside-rail",
        label: "Inspector rail",
        role: "Optional secondary outline or metadata column",
      },
    ],
    confusedWith: [
      {
        slug: "split-view",
        difference:
          "A split view divides an inner pane into two resizable siblings with a draggable divider, whereas a holy grail layout defines the outer document shell.",
      },
      {
        slug: "sticky-footer",
        difference:
          "Sticky footer solves only vertical footer placement on short pages; holy grail coordinates both the vertical header-main-footer stack and horizontal side rails.",
      },
      {
        slug: "drawer",
        difference:
          "A drawer is an off-canvas overlay that replaces the holy grail navigation rail on narrow viewports.",
      },
    ],
    agentPrompts: {
      vague: "Add a header, left sidebar, main area, right sidebar, and footer.",
      precise:
        "Implement the page shell with CSS Grid: min-height: 100dvh, grid-template-rows: auto 1fr auto, and grid-template-columns: 240px minmax(0, 1fr) 220px above 1024px. Collapse the right rail below 1200px and move the left rail into a Drawer below 768px so main always occupies minmax(0, 1fr).",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/docs --at desktop,phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Uncollapsed sidebar or wide main content triggers horizontal scroll",
        expectedSignal:
          "vlint catches horizontal overflow when fixed-width rails exceed narrow viewports.",
      },
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Sidebar text collides with main column text",
        expectedSignal:
          "vlint detects overlapping text boxes when absolute positioning is misused for side rails.",
      },
    ],
    specimenKind: "holy-grail",
    tokensUsed: ["--gutter", "--pad-x", "--pad-y", "--page", "--paper", "--rule-on-light"],
    cssPrimitives: [
      "display: grid",
      "grid-template-areas",
      "grid-template-columns: 240px minmax(0, 1fr) 220px",
      "grid-template-rows: auto 1fr auto",
      "min-height: 100dvh",
    ],
    faq: [
      {
        q: "Why should the center column of a holy grail layout use minmax(0, 1fr) instead of 1fr?",
        a: "A bare 1fr track cannot shrink below its content's min-content width. Code blocks, wide tables, or long unbroken URLs inside main will push the right rail off-screen unless you declare minmax(0, 1fr).",
      },
      {
        q: "Should the sidebars scroll independently from main?",
        a: "Independent scrolling works well when sidebars use position: sticky, top: var(--anchor-offset), max-height: calc(100dvh - var(--anchor-offset)), and overscroll-behavior: contain so wheel input does not jerk the main document.",
      },
    ],
    primaryKeyword: "holy grail layout css grid",
    secondaryKeywords: [
      "three column app shell css",
      "css grid header sidebar main footer",
      "responsive documentation layout",
    ],
  },
  {
    slug: "masonry-layout",
    term: "Masonry Layout",
    aka: ["Waterfall Grid", "Pinterest Grid", "Multi-Column Pack"],
    discipline: "design",
    pillar: "layout",
    summary:
      "A masonry layout packs cards of unequal intrinsic heights into fixed-width vertical columns, removing vertical gaps between rows while sacrificing horizontal row alignment. It suits visual inspiration feeds, photo galleries, and variable-length quote boards where scanning top-to-bottom within columns matters more than strict left-to-right chronology.",
    whenToUse: [
      "Visual media galleries, screenshot walls, or illustration boards with mixed portrait and wide aspect ratios.",
      "Variable-length note or testimonial collections where uniform row heights would create large empty voids.",
      "Discovery feeds where strict chronological left-to-right comparison is not required.",
    ],
    whenNotToUse: [
      "Time-ordered feeds, catalogs, or search results where users compare items row by row across columns.",
      "Keyboard-heavy interactive lists where CSS multi-column flow jumps focus top-to-bottom instead of left-to-right.",
      "Dynamic feeds with frequent async height changes, which trigger jarring layout shifts across neighboring columns.",
    ],
    anatomy: [
      {
        id: "column-tracks",
        label: "Column tracks",
        role: "Fixed number of equal-width vertical lanes",
      },
      {
        id: "brick-item",
        label: "Brick item",
        role: "Variable-height card with break-inside: avoid",
      },
      {
        id: "column-gap",
        label: "Column and row gap",
        role: "Uniform horizontal and vertical spacing between bricks",
      },
    ],
    confusedWith: [
      {
        slug: "bento-grid",
        difference:
          "A bento grid aligns tile edges horizontally and vertically to strict grid tracks; masonry breaks horizontal row lines to eliminate vertical whitespace.",
      },
      {
        slug: "responsive-grid",
        difference:
          "A standard responsive grid stretches every item in a row to match the tallest sibling, while masonry lets each column stack tightly at its own rhythm.",
      },
      {
        slug: "cumulative-layout-shift",
        difference:
          "Masonry images without declared aspect-ratio attributes frequently trigger cumulative layout shift as media decodes.",
      },
    ],
    agentPrompts: {
      vague: "Lay out these variable-height cards like Pinterest.",
      precise:
        "Render a responsive masonry wall using balanced column buckets (1 column below 640px, 2 below 1024px, 3 above 1024px) with gap: var(--gutter). Declare explicit width, height, and aspect-ratio on every media element so column heights never jump during image decode, and preserve left-to-right item distribution.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/gallery --at desktop,phone",
    },
    raRules: [
      {
        finding: "image",
        status: "enforced",
        defectLabel: "Distorted or broken media brick inside masonry column",
        expectedSignal:
          "vlint reports failed loads. For a stretch of more than 8% under object-fit: fill, the stretch check skips SVG URLs and needs both content dimensions to exceed 24px.",
      },
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Miscalculated JS masonry coordinates stack cards on top of each other",
        expectedSignal:
          "vlint flags overlapping text nodes when absolute-positioned masonry items collide after font load.",
      },
    ],
    specimenKind: "masonry",
    tokensUsed: ["--gutter", "--radius", "--paper", "--rule-on-light"],
    cssPrimitives: [
      "columns",
      "column-gap",
      "break-inside: avoid",
      "display: grid",
      "aspect-ratio",
    ],
    faq: [
      {
        q: "Why does CSS multi-column masonry break chronological ordering?",
        a: "CSS columns fills column one from top to bottom before starting column two. For feeds where newest items must appear across the top row, distribute items across explicit flex or grid column buckets in row-major order or use native CSS masonry where supported.",
      },
      {
        q: "How do you prevent card splitting inside CSS columns?",
        a: "Apply break-inside: avoid and display: inline-block with width: 100% on each brick so the browser never slices a single card across two columns.",
      },
    ],
    primaryKeyword: "css masonry layout",
    secondaryKeywords: [
      "waterfall grid css",
      "variable height card grid",
      "css columns break-inside avoid",
    ],
  },
  {
    slug: "sticky-positioning",
    term: "Sticky Positioning",
    aka: ["position: sticky", "Sticky Header", "Pinned Section Rail"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Sticky positioning keeps an element in normal document flow until its scroll ancestor crosses a declared inset threshold such as top: 0, then pins the element within the bounds of its containing block. Once the containing block scrolls out of view, the sticky element releases and scrolls away with its parent.",
    whenToUse: [
      "Pin site navigation headers, table column headers, or alphabetic list section headers while their section remains on screen.",
      "Keep a documentation table of contents or order summary rail visible alongside a tall scrolling article.",
      "Attach section action toolbars that should stay reachable inside one pane without covering unrelated sections below.",
    ],
    whenNotToUse: [
      "Global overlays, floating action buttons, or toast stacks that must stay pinned across the entire viewport regardless of parent boundaries (use fixed positioning).",
      "Tall sticky sidebars without a max-height and internal overflow-y: auto, which trap bottom links off-screen.",
    ],
    anatomy: [
      {
        id: "scroll-port",
        label: "Scroll container",
        role: "Nearest scrolling ancestor whose scroll position triggers sticking",
      },
      {
        id: "containing-block",
        label: "Containing block",
        role: "Parent element bounding how far the sticky box can travel",
      },
      {
        id: "sticky-box",
        label: "Sticky element",
        role: "Element with position: sticky and at least one inset offset",
      },
      {
        id: "offset-threshold",
        label: "Inset threshold",
        role: "top, bottom, left, or right distance where pinning activates",
      },
    ],
    confusedWith: [
      {
        slug: "fixed-positioning",
        difference:
          "Fixed positioning removes the element from document flow and locks it to the viewport permanently; sticky preserves layout space and unpins when its parent exits.",
      },
      {
        slug: "overflow-clipping",
        difference:
          "Setting overflow: hidden on any ancestor between the sticky element and the scrollport silently disables position: sticky; use overflow: clip instead.",
      },
      {
        slug: "scroll-margin",
        difference:
          "Sticky headers occlude #id anchor jumps unless anchor targets also declare scroll-margin-top equal to the sticky bar height.",
      },
    ],
    agentPrompts: {
      vague: "Make the sidebar and table header stay stuck when scrolling.",
      precise:
        "Apply position: sticky, top: var(--anchor-offset), and align-self: start on the grid sidebar so it does not stretch to full row height. Audit every ancestor up to html and replace overflow: hidden with overflow: clip so sticking stays active, and add scroll-margin-top: var(--anchor-offset) to anchored headings.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/docs --at desktop,phone",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Sticky bar covers interactive controls mid-scroll",
        expectedSignal:
          "vlint hit-tests control centers across half-screen scroll steps and flags buttons hidden beneath sticky chrome.",
      },
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Sticky header or bar creates asymmetric vertical spacing",
        expectedSignal:
          "vlint flags unequal top and bottom gutters around a framed sticky bar between painted sections.",
      },
    ],
    specimenKind: "sticky-fixed",
    tokensUsed: ["--gutter", "--anchor-offset", "--black", "--rule-on-dark"],
    cssPrimitives: [
      "position: sticky",
      "top: var(--gutter)",
      "align-self: start",
      "overflow: clip",
      "z-index",
    ],
    faq: [
      {
        q: "Why is position: sticky not working inside my CSS Grid or Flexbox layout?",
        a: "Two causes account for most failures: either an ancestor has overflow: hidden or overflow: auto creating an unintended scroll container (switch to overflow: clip), or the sticky grid/flex child uses the default align-self: stretch so it fills the entire parent height with zero room to travel (set align-self: start).",
      },
      {
        q: "Does position: sticky create a stacking context?",
        a: "Yes. Unlike position: relative without a z-index, position: sticky always creates a new stacking context even when z-index is auto, isolating descendant z-index values inside it.",
      },
    ],
    primaryKeyword: "css position sticky not working",
    secondaryKeywords: [
      "position sticky overflow clip",
      "sticky sidebar css grid align-self start",
      "sticky header css",
    ],
  },
  {
    slug: "fixed-positioning",
    term: "Fixed Positioning",
    aka: ["position: fixed", "Viewport-Locked Element", "Fixed Chrome"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Fixed positioning removes an element from normal document flow and anchors it directly to the layout viewport, keeping it stationary while the page scrolls underneath. Because fixed elements reserve zero layout space, surrounding content requires explicit padding or safe-area insets so controls and copy are never covered.",
    whenToUse: [
      "Modal backdrops, command palettes, toast notification stacks, and global cookie or consent bars that must float above every scroll container.",
      "Persistent mobile bottom tab bars or floating action buttons anchored to the viewport edge with safe-area padding.",
      "Full-viewport lightboxes or loading overlays independent of document scroll position.",
    ],
    whenNotToUse: [
      "Section-scoped headers or rails that should unpin when their section ends (use sticky positioning).",
      "Inline headers where reserving layout height automatically prevents top content from being hidden behind the bar.",
    ],
    anatomy: [
      {
        id: "viewport-frame",
        label: "Viewport frame",
        role: "Layout viewport rectangle anchoring inset coordinates",
      },
      {
        id: "fixed-surface",
        label: "Fixed element",
        role: "Out-of-flow box positioned via inset, top, right, bottom, or left",
      },
      {
        id: "reserved-pad",
        label: "Body compensation",
        role: "Matching padding on scrolling content to prevent occlusion",
      },
    ],
    confusedWith: [
      {
        slug: "sticky-positioning",
        difference:
          "Sticky elements occupy flow space and release at their parent edge, whereas fixed elements leave flow entirely and lock to the viewport.",
      },
      {
        slug: "stacking-context",
        difference:
          "Any ancestor with transform, filter, perspective, or backdrop-filter traps position: fixed inside that ancestor instead of the browser viewport.",
      },
      {
        slug: "occluded-control",
        difference:
          "Uncompensated fixed headers and mobile action bars frequently cover underlying links and buttons during mid-page scrolling.",
      },
    ],
    agentPrompts: {
      vague: "Pin the action bar to the bottom of the screen.",
      precise:
        "Mount the bottom action bar with position: fixed, inset-inline: 0, bottom: 0, z-index: 40, and padding-bottom: max(12px, env(safe-area-inset-bottom)). Add matching padding-bottom on the main scroll container so the last controls scroll above the fixed bar, and ensure no ancestor sets transform or filter.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at phone,desktop",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Fixed header or bottom bar occludes buttons underneath",
        expectedSignal:
          "vlint hit-tests interactive centers across scroll positions and reports any control covered by fixed chrome.",
      },
      {
        finding: "edge-sliver",
        status: "enforced",
        defectLabel: "Fixed bottom surface stops short of the viewport edge",
        expectedSignal:
          "vlint flags stray gaps exposing body background beneath full-bleed bottom chrome.",
      },
    ],
    specimenKind: "sticky-fixed",
    tokensUsed: ["--black", "--gutter", "--pad-x", "--rule-on-dark"],
    cssPrimitives: [
      "position: fixed",
      "inset",
      "z-index",
      "env(safe-area-inset-bottom)",
      "padding-bottom",
    ],
    faq: [
      {
        q: "Why did my position: fixed element stop sticking to the viewport and scroll with a parent?",
        a: "Per the CSS Transforms specification, an ancestor with transform, filter, backdrop-filter, perspective, or will-change: transform becomes the containing block for fixed descendants. Portal the fixed overlay to document.body or remove the transform from the ancestor.",
      },
      {
        q: "How do I keep fixed bottom bars from covering the final button on a page?",
        a: "Measure or tokenize the bar height (for example --bottom-bar-h: 64px) and apply padding-bottom: calc(var(--bottom-bar-h) + env(safe-area-inset-bottom)) on the scrolling main container.",
      },
    ],
    primaryKeyword: "css position fixed vs sticky",
    secondaryKeywords: [
      "position fixed inside transform parent",
      "fixed bottom bar padding mobile",
      "fixed overlay viewport",
    ],
  },
  {
    slug: "stacking-context",
    term: "Stacking Context",
    aka: ["Paint Layer Boundary", "CSS Z-Index Isolation", "isolation: isolate"],
    discipline: "design",
    pillar: "layout",
    summary:
      "A stacking context is a three-dimensional rendering scope in CSS where child elements sort their z-index values strictly against siblings inside that scope. Elements outside the context treat the entire context as one atomic paint layer, so z-index: 9999 inside a lower parent can never paint above a higher sibling context.",
    whenToUse: [
      "Apply isolation: isolate on cards, components, or app shells to contain internal z-index layers without side effects.",
      "Keep negative z-index decorative layers (such as background grids or subtle borders) behind card copy without dropping behind the page background.",
      "Separate application content layers from portaled overlay layers so modals and tooltips always paint predictably.",
    ],
    whenNotToUse: [
      "Do not add accidental stacking triggers (opacity < 1, transform, filter, z-index on positioned wrappers) onto containers that host unportaled popovers or dropdown menus.",
      "Do not escalate arbitrary z-index values like 99999 instead of fixing the parent stacking context boundary.",
    ],
    anatomy: [
      {
        id: "context-root",
        label: "Context root",
        role: "Element creating a paint boundary via isolation or opacity",
      },
      {
        id: "local-layers",
        label: "Local z-layers",
        role: "Children sorted strictly within the root scope",
      },
      {
        id: "sibling-context",
        label: "Sibling context",
        role: "Adjacent paint tree compared only at the shared parent",
      },
    ],
    confusedWith: [
      {
        slug: "z-index-scale",
        difference:
          "A z-index scale defines numeric layer tokens within one root context; a stacking context determines which elements compete in that scale.",
      },
      {
        slug: "stacking-context-bleed",
        difference:
          "Stacking context bleed is the defect where an untrapped z-index leaks over a sibling overlay or a trapped dropdown paints behind a neighboring sticky header.",
      },
      {
        slug: "popover",
        difference:
          "Popovers and dropdowns escape parent stacking contexts by rendering in the HTML Top Layer or a root portal.",
      },
    ],
    agentPrompts: {
      vague: "Fix the dropdown going behind the card next to it.",
      precise:
        "Add isolation: isolate to the application root so internal z-indexes stay scoped, remove accidental transform or opacity stacking contexts on ancestor wrappers around the popover trigger, and portal the menu into a top-level layer above sticky headers (z-index: 50).",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Control or menu option buried behind a higher stacking context",
        expectedSignal:
          "vlint hit-tests control centers and reports the exact overlapping element intercepting pointer events.",
      },
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Two layers paint readable text across the same coordinates",
        expectedSignal:
          "vlint detects overlapping text nodes when z-index isolation fails between sticky bars and popups.",
      },
    ],
    specimenKind: "stacking-context",
    tokensUsed: ["--dark", "--black", "--paper", "--accent", "--rule-on-dark"],
    cssPrimitives: [
      "isolation: isolate",
      "z-index",
      "position: relative",
      "opacity",
      "transform",
      "contain: layout",
    ],
    faq: [
      {
        q: "Why does z-index: 9999 still paint behind a sibling with z-index: 2?",
        a: "An ancestor of the z-index: 9999 element created a stacking context with a lower paint order than the sibling (for instance via z-index: 1, opacity: 0.99, transform, filter, or position: sticky). Raising the child's z-index cannot escape its parent stacking context.",
      },
      {
        q: "Why is isolation: isolate better than position: relative; z-index: 0?",
        a: "isolation: isolate creates a stacking context explicitly without altering element positioning, changing the containing block for absolute children, or forcing a numeric z-index into the parent scope.",
      },
    ],
    primaryKeyword: "css stacking context explained",
    secondaryKeywords: [
      "isolation isolate css",
      "z-index not working stacking context",
      "css paint order layers",
    ],
  },
  {
    slug: "css-subgrid",
    term: "CSS Subgrid",
    aka: ["grid-template-rows: subgrid", "Subgrid Card Alignment", "Nested Grid Inheritance"],
    discipline: "design",
    pillar: "layout",
    summary:
      "CSS Subgrid lets a nested grid item inherit row or column tracks directly from its parent CSS Grid via grid-template-rows: subgrid or grid-template-columns: subgrid. Sibling cards with unequal titles, descriptions, and footers align their internal baselines across the entire row without hardcoded min-heights or JavaScript measurement.",
    whenToUse: [
      "Pricing cards, feature cards, or catalog tiles where headings, descriptions, and action footers must align horizontally across siblings.",
      "Form rows or metadata lists where labels in nested fieldsets need to align on one shared left column track.",
      "Editorial layouts where nested figures or callouts snap to the outer page grid lines.",
    ],
    whenNotToUse: [
      "Single-column stacked layouts where siblings have no horizontal neighbors to align against.",
      "Cards with highly variable slot counts where different siblings omit middle sections unpredictably.",
    ],
    anatomy: [
      {
        id: "parent-grid",
        label: "Parent grid",
        role: "Owns the shared column or row track sizing across siblings",
      },
      {
        id: "spanning-card",
        label: "Subgrid item",
        role: "Spans N parent tracks (grid-row: span 3) and opts into subgrid",
      },
      {
        id: "aligned-slots",
        label: "Aligned slots",
        role: "Title, body, and CTA rows that line up horizontally across cards",
      },
    ],
    confusedWith: [
      {
        slug: "bento-grid",
        difference:
          "A bento grid positions outer tiles on shared tracks; CSS Subgrid reaches inside each tile so internal headings and buttons align across neighboring tiles.",
      },
      {
        slug: "responsive-grid",
        difference:
          "A responsive grid aligns outer card borders only, leaving internal headings and footers ragged when copy lengths differ.",
      },
      {
        slug: "baseline-grid",
        difference:
          "A baseline grid aligns typography to a fixed vertical rhythm unit; subgrid aligns dynamic structural slots based on the tallest sibling in each row.",
      },
    ],
    agentPrompts: {
      vague: "Line up the card titles, bodies, and buttons across all three pricing cards.",
      precise:
        "Make each pricing card span three parent rows with grid-row: span 3, display: grid, and grid-template-rows: subgrid on the 3-column parent grid. Keep gap: var(--gutter) on the parent and override row-gap: 12px inside the card so headings, copy, and footers align horizontally across unequal text lengths.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/pricing --at desktop,phone",
    },
    raRules: [
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Misaligned internal card gaps or mismatched row spacing",
        expectedSignal:
          "vlint catches uneven vertical gutters around framed cards when manual margins replace subgrid tracks.",
      },
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Long heading overflows fixed min-height hack",
        expectedSignal:
          "vlint flags spilled text when brittle fixed row heights are used instead of intrinsic subgrid rows.",
      },
    ],
    specimenKind: "subgrid",
    tokensUsed: ["--gutter", "--pad-x", "--radius", "--paper", "--rule-on-light"],
    cssPrimitives: [
      "display: grid",
      "grid-template-rows: subgrid",
      "grid-template-columns: subgrid",
      "grid-row: span 3",
      "row-gap",
    ],
    faq: [
      {
        q: "Why does grid-template-rows: subgrid collapse my card slots into one row?",
        a: "A subgrid inherits only the tracks it spans. If the card has three direct children (header, body, footer), you must set grid-row: span 3 on the card so it claims three parent row tracks.",
      },
      {
        q: "Can a subgrid override the parent grid's gap?",
        a: "Yes. A subgrid inherits the parent gap by default, and setting row-gap or column-gap on the subgrid element overrides internal spacing while preserving outer alignment.",
      },
    ],
    primaryKeyword: "css subgrid card alignment",
    secondaryKeywords: [
      "grid-template-rows subgrid example",
      "align card footers css grid",
      "css subgrid pricing cards",
    ],
  },
  {
    slug: "container-queries",
    term: "Container Queries",
    aka: ["@container", "Component-Scoped Responsive Design", "Container Size Queries"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Container queries let a component adapt its layout, typography, or density based on the inline size of its own enclosing container rather than the global browser viewport. By declaring container-type: inline-size on a wrapper and matching @container rules, one card or toolbar renders appropriately inside wide heroes, narrow sidebars, and split panes.",
    whenToUse: [
      "Reusable cards, metric tiles, or media objects placed in both full-width main columns and narrow 320px sidebars.",
      "Split-view or resizable panel workspaces where pane widths change independently of window width.",
      "Design-system primitives packaged for unknown host layouts where viewport media queries guess wrong.",
    ],
    whenNotToUse: [
      "Outer page-shell navigation collapse (such as swapping a desktop top bar for a mobile drawer), which depends directly on viewport width.",
      "Wrappers whose own width must shrink-to-fit their children, because container-type: inline-size requires inline size containment.",
    ],
    anatomy: [
      {
        id: "query-host",
        label: "Query container",
        role: "Parent element declaring container-type: inline-size",
      },
      {
        id: "container-name",
        label: "Named scope",
        role: "Optional container-name targeting a specific ancestor",
      },
      {
        id: "at-container",
        label: "@container rule",
        role: "Conditional style block triggered by container width thresholds",
      },
      {
        id: "cqi-units",
        label: "cqi / cqw units",
        role: "Container-relative length units scaling inside the box",
      },
    ],
    confusedWith: [
      {
        slug: "responsive-grid",
        difference:
          "A responsive grid decides how many columns a parent exposes; container queries let each child inside those columns reflow its internal structure.",
      },
      {
        slug: "intrinsic-sizing",
        difference:
          "Intrinsic sizing relies on content min-content and max-content rules without breakpoints, while container queries trigger discrete layout switches at measured container widths.",
      },
      {
        slug: "viewport-units",
        difference:
          "Viewport units scale with window dimensions (vw, dvh), whereas container query units (cqi, cqb) scale with the nearest query container.",
      },
    ],
    agentPrompts: {
      vague: "Make this card switch from vertical to horizontal when it has enough room.",
      precise:
        "Wrap the card in a host with container-type: inline-size and container-name: card-slot. Style the default narrow layout as a vertical flex stack, then add @container card-slot (min-width: 28rem) to switch to a two-column grid (160px minmax(0, 1fr)) so it adapts in both sidebars and wide grids without viewport media queries.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Card stays horizontal inside a narrow sidebar and clips text",
        expectedSignal:
          "vlint detects clipped text or controls when viewport media queries fail to collapse a sidebar-mounted card.",
      },
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Component content spills past narrow container bounds",
        expectedSignal:
          "vlint reports text spilling past its painted container edge on narrow slots.",
      },
    ],
    specimenKind: "container-query",
    tokensUsed: ["--gutter", "--pad-x", "--radius", "--paper", "--rule-on-light"],
    cssPrimitives: [
      "container-type: inline-size",
      "container-name",
      "@container (min-width: 28rem)",
      "cqi",
      "clamp()",
    ],
    faq: [
      {
        q: "Why did adding container-type: inline-size collapse my flex or inline-block element to zero width?",
        a: "Inline size containment tells the browser not to measure children when computing the container's own width. Give the query container an explicit track or flex basis (such as width: 100% or flex: 1 1 0%) rather than relying on shrink-to-fit sizing.",
      },
      {
        q: "Can a container query style the query container element itself?",
        a: "No. An @container rule can only style descendants of the query container, never the container itself, to prevent circular layout dependencies.",
      },
    ],
    primaryKeyword: "css container queries example",
    secondaryKeywords: [
      "container-type inline-size",
      "@container vs @media",
      "cqi css units",
      "component responsive design",
    ],
  },
  {
    slug: "flex-truncation",
    term: "Flex Truncation",
    aka: ["min-width: 0 Truncation", "Flexbox Ellipsis", "Single-Line Flex Clip"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Flex truncation prevents long single-line labels, file paths, or email addresses inside a Flexbox row from pushing sibling buttons off-screen. Because flex items default to min-width: auto, applying text-overflow: ellipsis alone does nothing until the flex item and every intermediate flex ancestor declare min-width: 0.",
    whenToUse: [
      "File trees, breadcrumbs, chat headers, and toolbar rows pairing variable-length titles with fixed action buttons.",
      "Data-table cells or list rows displaying UUIDs, branch names, or long URLs beside status badges.",
      "Compact navigation pills where wrapping to two lines would break row height alignment.",
    ],
    whenNotToUse: [
      "Primary headings, error messages, or legal disclosures where hiding trailing words destroys comprehension.",
      "Multi-line card descriptions where 2-line or 3-line wrapping with line-clamp preserves more context.",
    ],
    anatomy: [
      {
        id: "flex-row",
        label: "Flex row",
        role: "Parent display: flex container with finite inline width",
      },
      {
        id: "shrink-slot",
        label: "Shrinkable item",
        role: "Child with flex: 1 1 auto and min-width: 0",
      },
      {
        id: "ellipsis-text",
        label: "Ellipsis node",
        role: "Text block with overflow: hidden, white-space: nowrap, text-overflow: ellipsis",
      },
      {
        id: "pinned-sibling",
        label: "Fixed sibling",
        role: "Action icon or badge with flex-shrink: 0",
      },
    ],
    confusedWith: [
      {
        slug: "flex-blowout",
        difference:
          "Flex blowout is the exact layout defect caused by omitting min-width: 0 on a flex item or grid track holding long unbreakable text.",
      },
      {
        slug: "line-clamp",
        difference:
          "Flex truncation clips a single line horizontally with text-overflow: ellipsis, while line-clamp truncates across multiple wrapped lines.",
      },
      {
        slug: "text-clipping",
        difference:
          "Accidental text clipping cuts characters mid-glyph without an ellipsis or tooltip fallback; intentional flex truncation pairs ellipsis with full text access.",
      },
    ],
    agentPrompts: {
      vague: "Truncate the long repo name so the copy button stays visible.",
      precise:
        "Put min-width: 0 and flex: 1 1 0% on the text container (and any intermediate flex wrappers), then apply overflow: hidden, white-space: nowrap, and text-overflow: ellipsis on the filename span. Set flex-shrink: 0 on the sibling icon and action button, and expose the full string via title or Tooltip.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at phone,desktop",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Missing min-width: 0 causes flex row to overflow viewport horizontally",
        expectedSignal:
          "vlint reports horizontal page scroll naming the blown-out flex child.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Text clipped abruptly without text-overflow: ellipsis",
        expectedSignal:
          "vlint ignores deliberate ellipses and flags accidental hard clipping on labels or buttons.",
      },
    ],
    specimenKind: "flex-truncation",
    tokensUsed: ["--gutter", "--font-mono", "--ink-dark", "--ink-dark-muted"],
    cssPrimitives: [
      "min-width: 0",
      "flex: 1 1 0%",
      "flex-shrink: 0",
      "overflow: hidden",
      "white-space: nowrap",
      "text-overflow: ellipsis",
    ],
    faq: [
      {
        q: "Why does text-overflow: ellipsis fail inside a Flexbox container?",
        a: "Flex items have an automatic minimum size (min-width: auto) equal to their content's min-content width. The item refuses to shrink narrower than its unwrapped text, so overflow never occurs until you set min-width: 0 on the flex item and any nested flex ancestors.",
      },
      {
        q: "Does CSS Grid have the same truncation trap?",
        a: "Yes. Grid tracks sized with 1fr also enforce an automatic minimum size. Use minmax(0, 1fr) on the grid column track or min-width: 0 on the grid item to allow text truncation.",
      },
    ],
    primaryKeyword: "flexbox text-overflow ellipsis min-width 0",
    secondaryKeywords: [
      "css flex truncate long text",
      "why ellipsis not working in flexbox",
      "flex-shrink 0 sibling button",
    ],
  },
  {
    slug: "safe-area-inset",
    term: "Safe-Area Inset",
    aka: ["env(safe-area-inset-*)", "Notch Padding", "Home Indicator Inset"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Safe-area insets are browser environment variables (env(safe-area-inset-top), right, bottom, and left) that report the pixel margins occupied by rounded display corners, camera cutouts, Dynamic Islands, and mobile home indicators. Pairing viewport-fit=cover with max() padding keeps backgrounds edge-to-edge while keeping buttons and text inside reachable display bounds.",
    whenToUse: [
      "Fixed bottom navigation bars, bottom sheets, and mobile composer bars that sit over the iOS home indicator.",
      "Full-bleed sticky headers, splash heroes, and horizontal-orientation mobile views using viewport-fit=cover.",
      "Installed PWAs and WKWebView hybrid apps running edge-to-edge without standard browser chrome.",
    ],
    whenNotToUse: [
      "Applying raw env(safe-area-inset-*) without a fallback minimum via max(16px, env(safe-area-inset-bottom)), which collapses padding to 0px on desktop browsers.",
      "Double-applying bottom insets on both a fixed container and its inner scrollable list, creating oversized empty gaps.",
    ],
    anatomy: [
      {
        id: "viewport-meta",
        label: "viewport-fit=cover",
        role: "Meta tag instructing WebKit to expose non-zero inset values",
      },
      {
        id: "bleed-surface",
        label: "Full-bleed surface",
        role: "Background extending underneath notch and home bar",
      },
      {
        id: "safe-padding",
        label: "Inset padding",
        role: "Padding using max(token, env(safe-area-inset-*))",
      },
    ],
    confusedWith: [
      {
        slug: "viewport-units",
        difference:
          "Dynamic viewport units (dvh) adapt to expanding browser toolbars, while safe-area insets account for hardware cutouts and OS gesture indicators.",
      },
      {
        slug: "edge-sliver",
        difference:
          "Edge sliver occurs when body padding stops a full-bleed surface short of the viewport edge; safe-area insets pad inner content while letting the surface bleed to 0px.",
      },
      {
        slug: "bottom-sheet",
        difference:
          "A bottom sheet is a mobile overlay component that must apply env(safe-area-inset-bottom) to its footer actions.",
      },
    ],
    agentPrompts: {
      vague: "Make sure the mobile footer does not hit the iPhone home bar.",
      precise:
        "Add viewport-fit=cover to the viewport meta tag. Keep the fixed bottom bar background full-bleed to bottom: 0, and set padding-bottom: calc(12px + env(safe-area-inset-bottom)) and padding-inline: max(var(--pad-x), env(safe-area-inset-left)) so controls clear the home indicator and horizontal side cutouts without collapsing on desktop.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at phone",
    },
    raRules: [
      {
        finding: "safe-area",
        status: "planned",
        defectLabel: "Interactive control overlaps hardware cutout or home indicator zone",
        expectedSignal:
          "Planned vlint check verifying bottom-pinned and edge-pinned controls reserve env(safe-area-inset-*) clearance.",
      },
      {
        finding: "edge-sliver",
        status: "enforced",
        defectLabel: "Bottom bar or full-bleed stage stops short of the bottom document edge",
        expectedSignal:
          "vlint reports full-bleed bottom surfaces exposing 2px to 32px of body background.",
      },
    ],
    specimenKind: "safe-area",
    tokensUsed: ["--pad-x", "--gutter", "--black", "--page"],
    cssPrimitives: [
      "env(safe-area-inset-top)",
      "env(safe-area-inset-bottom)",
      "env(safe-area-inset-left)",
      "env(safe-area-inset-right)",
      "max()",
      "viewport-fit=cover",
    ],
    faq: [
      {
        q: "Why does env(safe-area-inset-bottom) evaluate to 0px on iPhone Safari?",
        a: "iOS Safari only populates non-zero safe-area inset values when the HTML viewport meta tag explicitly includes viewport-fit=cover. Without it, WebKit constrains the layout viewport inside the safe rectangle and returns 0px.",
      },
      {
        q: "Should I use max() or calc() with env(safe-area-inset-bottom)?",
        a: "Use calc(12px + env(safe-area-inset-bottom)) when you always want 12px of visual breathing room above the home indicator, or max(16px, env(safe-area-inset-bottom)) when 16px on desktop should expand only if the hardware inset is larger.",
      },
    ],
    primaryKeyword: "css safe-area-inset-bottom mobile",
    secondaryKeywords: [
      "env safe-area-inset viewport-fit cover",
      "iphone notch css padding",
      "pwa bottom bar safe area",
    ],
  },
  {
    slug: "negative-space",
    term: "Negative Space",
    aka: ["Whitespace", "Breathing Room", "Spatial Grouping"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Negative space is the intentional unmarked area between and around interface elements that establishes grouping, reading order, and priority without adding borders or heavy chrome. Applying the law of proximity through a disciplined spacing scale (where outer section gaps exceed inner group gaps) lets users parse structure immediately.",
    whenToUse: [
      "Separate unrelated page sections with generous outer spacing rather than drawing divider lines between every block.",
      "Increase vertical padding above a heading relative to the margin below it so every heading binds visually to its own paragraph.",
      "Frame primary actions, hero claims, and empty states so the eye lands on one focal point.",
    ],
    whenNotToUse: [
      "High-density operational tables, trading grids, or log viewers where excessive padding hides critical rows below the fold.",
      "Mixing ad-hoc pixel margins across sibling containers, which breaks rhythmic alignment and creates uneven gutters.",
    ],
    anatomy: [
      {
        id: "macro-space",
        label: "Macro spacing",
        role: "Outer margins and section gaps separating major page regions",
      },
      {
        id: "micro-space",
        label: "Micro spacing",
        role: "Tight gaps inside cards, button groups, and label-value pairs",
      },
      {
        id: "proximity-ratio",
        label: "Proximity ratio",
        role: "Outer spacing strictly larger than inner spacing (at least 1.5x)",
      },
    ],
    confusedWith: [
      {
        slug: "visual-hierarchy",
        difference:
          "Negative space is one spatial tool (proximity and isolation), whereas visual hierarchy combines spacing with scale, contrast, weight, and position.",
      },
      {
        slug: "fluid-spacing",
        difference:
          "Fluid spacing describes how negative space scales across viewport widths via clamp(), not the proximity hierarchy between groups.",
      },
      {
        slug: "visual-density",
        difference:
          "Visual density measures the ratio of data and controls to total viewport area; high density still relies on strict micro negative space to stay legible.",
      },
    ],
    agentPrompts: {
      vague: "Give the page more breathing room so it does not look cramped.",
      precise:
        "Enforce proximity spacing using design tokens: set section padding to var(--pad-y) var(--pad-x), inter-card gap to var(--gutter), and heading spacing to margin-top: 2em and margin-bottom: 0.5em so headings sit closer to their own body copy than to the previous section. Remove redundant horizontal rules where spacing separates groups.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Conflicting margins and paddings create asymmetric vertical gutters",
        expectedSignal:
          "vlint detects framed bars with unequal top and bottom spacing between painted sections.",
      },
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Asymmetric internal padding shifts text off vertical center",
        expectedSignal:
          "vlint reports single-line framed boxes whose text sits noticeably off vertical middle.",
      },
    ],
    specimenKind: "negative-space",
    tokensUsed: ["--gutter", "--pad-x", "--pad-y", "--page", "--paper"],
    cssPrimitives: ["gap", "padding", "margin-block", "max-width: 68ch", "clamp()"],
    faq: [
      {
        q: "How much space should sit above a heading compared to below it?",
        a: "Give a section heading at least 2x to 3x more space above it than below it (for example margin-top: 2rem and margin-bottom: 0.65rem). Equal top and bottom margins make a heading float ambiguously between two paragraphs.",
      },
      {
        q: "Why do borders and cards often hurt spatial clarity?",
        a: "Wrapping every group in a bordered box adds visual noise and splits negative space into small trapped strips. Reserve surface borders for distinct interactive containers and let spacing ratios group related text.",
      },
    ],
    primaryKeyword: "negative space ui design proximity",
    secondaryKeywords: [
      "whitespace spacing scale css",
      "law of proximity interface design",
      "heading margin top vs bottom",
    ],
  },
  {
    slug: "visual-hierarchy",
    term: "Visual Hierarchy",
    aka: ["Information Hierarchy", "Typographic Hierarchy", "Focal Order"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Visual hierarchy orders elements by importance so a reader identifies the primary headline, key metric, or required action in the first second without reading every word. It combines spatial position, size contrast, ink luminance, weight, and isolation rather than inflating font sizes or painting every button with accent color.",
    whenToUse: [
      "Structure landing pages, dashboards, and dialogs into three distinct visual tiers: primary focal point, supporting metadata, and secondary utility links.",
      "Limit each viewport or modal footer to one high-contrast primary action so competing buttons never fight for attention.",
      "Pair size jumps with luminance contrast (--ink-dark vs --ink-dark-muted) so compact UI views maintain hierarchy without oversized headings.",
    ],
    whenNotToUse: [
      "Do not encode hierarchy through color alone, which fails for color-blind readers and low-contrast displays.",
      "Do not create more than three competing typographic tiers inside a single small card.",
    ],
    anatomy: [
      {
        id: "primary-anchor",
        label: "Primary anchor",
        role: "Highest contrast, size, or spatial isolation on the view",
      },
      {
        id: "secondary-copy",
        label: "Supporting copy",
        role: "Readable body tier at neutral ink and standard measure",
      },
      {
        id: "tertiary-meta",
        label: "Tertiary metadata",
        role: "Smaller muted labels, timestamps, and eyebrows",
      },
    ],
    confusedWith: [
      {
        slug: "surface-hierarchy",
        difference:
          "Surface hierarchy orders background planes (page, panel, elevated card), while visual hierarchy governs the priority of foreground content and actions.",
      },
      {
        slug: "negative-space",
        difference:
          "Negative space is one input to hierarchy via isolation and proximity; visual hierarchy also relies on scale, weight, and ink contrast.",
      },
      {
        slug: "wcag-contrast-ratio",
        difference:
          "Lowering ink opacity for tertiary metadata creates hierarchy, but muted text must still meet 4.5:1 WCAG AA contrast against its painted surface.",
      },
    ],
    agentPrompts: {
      vague: "Make the page hierarchy stronger so the important stuff pops.",
      precise:
        "Establish three distinct hierarchy tiers inside the panel: an uppercase 11px eyebrow in --ink-dark-muted, a bold 28px headline in --ink-dark with tight -0.02em tracking, and 14px body text at 1.6 line-height. Limit the action row to one --accent primary button and downgrade secondary links to ghost border buttons.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Muted tertiary metadata drops below WCAG AA contrast floor",
        expectedSignal:
          "vlint measures painted pixel luminance and reports muted labels failing 4.5:1 contrast.",
      },
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Oversized display heading collides with adjacent metadata",
        expectedSignal:
          "vlint flags overlapping text rects when tight line-height causes wrapped display lines to collide.",
      },
    ],
    specimenKind: "negative-space",
    tokensUsed: [
      "--ink-dark",
      "--ink-dark-muted",
      "--ink-light",
      "--ink-light-muted",
      "--accent",
      "--pad-y",
    ],
    cssPrimitives: [
      "font-size",
      "font-weight",
      "letter-spacing",
      "line-height",
      "color",
      "margin-block",
    ],
    faq: [
      {
        q: "How do I build hierarchy in a monospace interface with one typeface?",
        a: "Combine size ratios (for example 11px uppercase tracked eyebrows, 14px body, 28px tight-tracked headings), font weight (400 vs 700), ink luminance (--ink-dark vs --ink-dark-muted), and generous vertical spacing above headings.",
      },
      {
        q: "What is the fastest fix when a dashboard feels flat?",
        a: "Reduce the emphasis of secondary items instead of making primary items louder. Strip accent fills from secondary buttons, mute table headers, and increase the spacing gap separating groups.",
      },
    ],
    primaryKeyword: "visual hierarchy ui design",
    secondaryKeywords: [
      "typographic hierarchy web design",
      "interface focal point hierarchy",
      "primary vs secondary button hierarchy",
    ],
  },
  {
    slug: "aspect-ratio",
    term: "Aspect Ratio",
    aka: ["CSS aspect-ratio", "Intrinsic Media Box", "Proportional Frame"],
    discipline: "design",
    pillar: "layout",
    summary:
      "The CSS aspect-ratio property declares a preferred width-to-height ratio (such as 16 / 9 or 1 / 1) on an element so the browser reserves exact box dimensions before media loads. Paired with object-fit: cover or contain on replaced media, it eliminates cumulative layout shift and prevents stretched images across responsive containers.",
    whenToUse: [
      "Reserve exact vertical space for responsive images, videos, embeds, and map canvases before network payloads finish decoding.",
      "Enforce uniform thumbnail proportions (16 / 9, 4 / 3, or 1 / 1) across heterogeneous user-uploaded media cards.",
      "Build square icon buttons, circular avatars, or proportional diagram frames without padding-top percentage hacks.",
    ],
    whenNotToUse: [
      "Text-heavy cards whose content length can expand unpredictably, because fixed aspect ratios cause text clipping or spill on narrow viewports unless min-height is used.",
      "Do not set aspect-ratio on an <img> without object-fit: cover or contain, or the browser will squash or stretch pixels to fit.",
    ],
    anatomy: [
      {
        id: "ratio-box",
        label: "Proportional frame",
        role: "Element declaring width: 100% and aspect-ratio: 16 / 9",
      },
      {
        id: "media-fill",
        label: "Replaced media",
        role: "Image or video using object-fit: cover and object-position",
      },
      {
        id: "html-attrs",
        label: "Intrinsic attributes",
        role: "HTML width and height hints informing initial browser layout",
      },
    ],
    confusedWith: [
      {
        slug: "stretched-image",
        difference:
          "Stretched image is the defect triggered when an image is given a mismatched width and height without object-fit: cover or contain.",
      },
      {
        slug: "cumulative-layout-shift",
        difference:
          "Omitting aspect-ratio and HTML width/height attributes on media is the leading cause of cumulative layout shift during page load.",
      },
      {
        slug: "intrinsic-sizing",
        difference:
          "Intrinsic sizing derives dimensions from content text or natural pixel bounds, while aspect-ratio locks one axis mathematically to the other.",
      },
    ],
    agentPrompts: {
      vague: "Make all the blog thumbnails the same rectangle without distorting photos.",
      precise:
        "Wrap or style each thumbnail image with width: 100%, height: auto, aspect-ratio: 16 / 9, object-fit: cover, and object-position: center. Include explicit width and height HTML attributes on every <img> tag so Chromium reserves space before decode and never stretches the natural ratio.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/blog --at desktop,phone",
    },
    raRules: [
      {
        finding: "image",
        status: "enforced",
        defectLabel: "A stretch of more than 8% under object-fit: fill",
        expectedSignal:
          "vlint compares the content box with the natural aspect ratio. The stretch check skips SVG URLs and needs both content dimensions to exceed 24px.",
      },
      {
        finding: "layout-shift",
        status: "planned",
        defectLabel: "Media frame expands from 0px after image decode",
        expectedSignal:
          "Planned vlint check tracking unexpected vertical box shifts when aspect-ratio is omitted.",
      },
    ],
    specimenKind: "aspect-ratio",
    tokensUsed: ["--radius", "--dark", "--rule-on-dark"],
    cssPrimitives: [
      "aspect-ratio: 16 / 9",
      "object-fit: cover",
      "object-position: center",
      "width: 100%",
      "height: auto",
    ],
    faq: [
      {
        q: "Why does aspect-ratio stop working when both width and height are explicitly set?",
        a: "aspect-ratio only computes an automatic dimension. If both width and height have non-auto values (or if flex align-items: stretch forces height), the explicit dimensions override aspect-ratio.",
      },
      {
        q: "Should I still put width and height attributes on HTML img elements if I use CSS aspect-ratio?",
        a: "Yes. Browser pre-scanners read HTML width and height attributes before CSS arrives to compute an initial aspect ratio, eliminating layout shift even if stylesheets load late.",
      },
    ],
    primaryKeyword: "css aspect-ratio object-fit cover",
    secondaryKeywords: [
      "prevent stretched image css",
      "reserve image space cls aspect-ratio",
      "16 9 responsive container css",
    ],
  },
  {
    slug: "scroll-snap",
    term: "Scroll Snap",
    aka: ["CSS Scroll Snap", "Snap Carousel", "scroll-snap-type"],
    discipline: "design",
    pillar: "layout",
    summary:
      "CSS Scroll Snap locks a scroll container's resting offsets to declared child alignment points using scroll-snap-type and scroll-snap-align. Because snapping runs natively on the browser compositor thread, touch momentum, trackpad inertia, and keyboard scrolling settle accurately onto card boundaries without JavaScript scroll hijacking.",
    whenToUse: [
      "Horizontal media carousels, screenshot strips, and mobile card decks that should rest on full card edges.",
      "Full-viewport onboarding slides or comparison galleries where partial mid-card stops feel broken.",
      "Horizontal calendar or timeline strips that benefit from gentle proximity alignment.",
    ],
    whenNotToUse: [
      "Long-form reading pages or documentation feeds where mandatory vertical snapping traps tall sections or fights fine trackpad scrolling.",
      "Carousels containing items taller or wider than the scrollport without fallback scrolling, which makes clipped portions unreachable.",
    ],
    anatomy: [
      {
        id: "snap-port",
        label: "Snap container",
        role: "Scrollable box setting overflow-x: auto and scroll-snap-type",
      },
      {
        id: "snap-padding",
        label: "Scroll padding",
        role: "scroll-padding-inline aligning snapped cards to outer gutters",
      },
      {
        id: "snap-child",
        label: "Snap target",
        role: "Child card declaring scroll-snap-align: start or center",
      },
    ],
    confusedWith: [
      {
        slug: "scroll-chaining",
        difference:
          "Scroll snap controls where a scroll container rests; scroll chaining controls whether wheel or touch overscroll leaks to the parent page.",
      },
      {
        slug: "scroll-margin",
        difference:
          "scroll-padding offsets the snap container's inner edge, while scroll-margin offsets an individual child's snap or anchor target box.",
      },
      {
        slug: "horizontal-overflow",
        difference:
          "An intentional horizontal snap strip confines scrolling inside its own overflow-x: auto container rather than widening the document viewport.",
      },
    ],
    agentPrompts: {
      vague: "Make the screenshot carousel snap to each card on swipe.",
      precise:
        "Configure the horizontal strip with display: flex, overflow-x: auto, scroll-snap-type: x mandatory, scroll-padding-inline: var(--pad-x), overscroll-behavior-x: contain, and gap: var(--gutter). Give each slide flex: 0 0 min(82%, 420px) and scroll-snap-align: start, plus Previous and Next keyboard buttons for desktop users.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at phone,desktop",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Uncontained horizontal strip widens the entire document viewport",
        expectedSignal:
          "vlint allows intentional overflow-x: auto strips and flags only document-level sideways scroll.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Overflow: hidden replaces overflow-x: auto and traps off-screen cards",
        expectedSignal:
          "vlint detects controls clipped by overflow: hidden instead of a scrollable snap container.",
      },
    ],
    specimenKind: "scroll-snap",
    tokensUsed: ["--gutter", "--pad-x", "--radius", "--dark"],
    cssPrimitives: [
      "scroll-snap-type: x mandatory",
      "scroll-snap-align: start",
      "scroll-snap-stop: always",
      "scroll-padding-inline",
      "overscroll-behavior-x: contain",
    ],
    faq: [
      {
        q: "When should I pick mandatory vs proximity in scroll-snap-type?",
        a: "Use mandatory for horizontal card carousels where stopping halfway between two cards is never helpful. Use proximity for vertical sections so the browser only snaps when the user stops near a boundary and never fights free reading.",
      },
      {
        q: "Why does the first snapped card touch the screen edge instead of matching page padding?",
        a: "Scroll snapping aligns children to the scrollport's edge unless you set scroll-padding-inline equal to the container's horizontal padding token.",
      },
    ],
    primaryKeyword: "css scroll snap carousel",
    secondaryKeywords: [
      "scroll-snap-type x mandatory",
      "scroll-padding-inline css",
      "native horizontal snap strip",
    ],
  },
  {
    slug: "scroll-chaining",
    term: "Scroll Chaining",
    aka: ["Overscroll Bleed", "overscroll-behavior", "Nested Scroll Lock"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Scroll chaining is the default browser behavior where reaching the top or bottom boundary of a nested scroll container passes remaining wheel or touch momentum to its parent scroll container. Setting overscroll-behavior: contain on modals, drawers, chat panes, and sidebars traps scroll inertia inside the active pane without JavaScript listeners.",
    whenToUse: [
      "Modal dialogs, drawers, bottom sheets, and command palettes whose internal list should not scroll the dim backdrop page behind them.",
      "Independent scrollable sidebars, code blocks, and chat transcripts inside an app shell.",
      "Horizontal carousels where swiping past the first card should not trigger browser back-navigation gestures (overscroll-behavior-x: contain).",
    ],
    whenNotToUse: [
      "Short inline content boxes that users expect to scroll past while reading down a page.",
      "Do not rely on overscroll-behavior: contain alone on an empty non-scrolling modal overlay; the backdrop itself needs overflow or inert scroll locking.",
    ],
    anatomy: [
      {
        id: "inner-scroller",
        label: "Nested scroller",
        role: "Scrollable child pane with overflow: auto",
      },
      {
        id: "boundary-lock",
        label: "Overscroll boundary",
        role: "overscroll-behavior: contain blocking momentum handoff",
      },
      {
        id: "outer-doc",
        label: "Parent viewport",
        role: "Underlying page preserved at its current scroll offset",
      },
    ],
    confusedWith: [
      {
        slug: "scroll-snap",
        difference:
          "Scroll snap controls resting positions inside one scroller, whereas scroll chaining controls momentum propagation between nested scrollers.",
      },
      {
        slug: "inert-background",
        difference:
          "Inert background disables keyboard focus and pointer interaction behind a modal; overscroll-behavior: contain stops wheel and touch scroll leakage.",
      },
      {
        slug: "drawer",
        difference:
          "A drawer is an overlay component that requires overscroll-behavior: contain on its scrollable body.",
      },
    ],
    agentPrompts: {
      vague: "Stop the background page from scrolling when I reach the end of the drawer.",
      precise:
        "Add overscroll-behavior: contain to the drawer body, modal scroll container, and sticky sidebar nav. For horizontal code blocks and swipe strips, set overscroll-behavior-x: contain so reaching the left edge never triggers browser history back navigation.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at phone,desktop",
    },
    raRules: [
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Background document scrollY drifts after scrolling inside a modal or drawer",
        expectedSignal:
          "vlint expectation step verifies window.scrollY remains unchanged after wheel scrolling inside an open dialog.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Accidental background scroll shifts controls under fixed overlays",
        expectedSignal:
          "vlint hit-tests interactive targets to confirm controls remain reachable after scroll steps.",
      },
    ],
    specimenKind: "scroll-snap",
    tokensUsed: ["--gutter", "--dark", "--paper", "--rule-on-light"],
    cssPrimitives: [
      "overscroll-behavior: contain",
      "overscroll-behavior-y: contain",
      "overscroll-behavior-x: contain",
      "overflow-y: auto",
    ],
    faq: [
      {
        q: "Does overscroll-behavior: contain stop scrolling if the child container does not overflow?",
        a: "No. In Chromium and WebKit, overscroll-behavior only engages when the element is an active scroll container with scrollable overflow. For non-scrollable modal backdrops, lock body scrolling or use a modal dialog top layer.",
      },
      {
        q: "What is the difference between overscroll-behavior: contain and none?",
        a: "Both prevent scroll chaining to parent containers. contain preserves native local bounce or glow feedback inside the element, while none also disables local bounce and pull-to-refresh.",
      },
    ],
    primaryKeyword: "css overscroll-behavior contain scroll chaining",
    secondaryKeywords: [
      "prevent background scroll inside modal css",
      "stop horizontal swipe browser back css",
      "nested scroll container chaining",
    ],
  },
  {
    slug: "z-index-scale",
    term: "Z-Index Scale",
    aka: ["Elevation Layer Scale", "Z-Index Tokens", "Layering System"],
    discipline: "design",
    pillar: "layout",
    summary:
      "A z-index scale replaces arbitrary numbers like 999 or 99999 with a small, documented ladder of semantic layer tokens shared across an entire application. Mapping sticky headers, dropdowns, drawers, modals, and toasts to explicit tiers prevents layer wars where new overlays silently bury existing menus.",
    whenToUse: [
      "Any web application combining sticky headers, popovers, drawers, modal dialogs, command palettes, and toast notifications.",
      "Design systems shared across multiple teams or coding agents that author independent UI features.",
      "Auditing and refactoring conflicting hardcoded z-index integers across stylesheets.",
    ],
    whenNotToUse: [
      "Do not invent dozens of granular tiers (such as 10, 11, 12, 13); five to seven semantic tiers cover nearly every web interface.",
      "Do not use z-index tokens to fight a broken parent stacking context instead of portaling overlays or using the HTML Top Layer.",
    ],
    anatomy: [
      {
        id: "base-tier",
        label: "Base and raised (0-10)",
        role: "In-flow content and local sticky table headers",
      },
      {
        id: "chrome-tier",
        label: "Sticky chrome (20-40)",
        role: "Site headers, floating toolbars, and sticky rails",
      },
      {
        id: "overlay-tier",
        label: "Overlays (50-60)",
        role: "Popovers, dropdown menus, drawers, and modal backdrops",
      },
      {
        id: "alert-tier",
        label: "Toasts and tooltips (70+)",
        role: "Transient status notifications and cursor tooltips",
      },
    ],
    confusedWith: [
      {
        slug: "stacking-context",
        difference:
          "A z-index scale assigns layer numbers, whereas a stacking context decides whether two elements are compared in the same layer scope at all.",
      },
      {
        slug: "elevation-and-shadow",
        difference:
          "Elevation and shadow communicate visual height through lighting and surface contrast; z-index scale governs actual DOM paint order.",
      },
      {
        slug: "stacking-context-bleed",
        difference:
          "Stacking context bleed happens when unmanaged z-index numbers collide across unrelated components.",
      },
    ],
    agentPrompts: {
      vague: "Give the modal a higher z-index so nothing appears over it.",
      precise:
        "Define semantic z-index custom properties in :root (--z-sticky: 20, --z-header: 40, --z-dropdown: 50, --z-modal: 60, --z-toast: 70, --z-tooltip: 80) and replace every hardcoded z-index literal across the app with those tokens. Isolate the app root with isolation: isolate and portal modal, dropdown, and toast layers above it.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Higher z-index chrome covers active menu or dialog button",
        expectedSignal:
          "vlint hit-tests control centers and names the exact covering layer when z-index tiers collide.",
      },
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Competing overlay tiers paint readable text on top of each other",
        expectedSignal:
          "vlint reports overlapping text nodes across conflicting z-index layers.",
      },
    ],
    specimenKind: "stacking-context",
    tokensUsed: ["--dark", "--black", "--paper", "--accent", "--rule-on-dark"],
    cssPrimitives: [
      "--z-sticky",
      "--z-header",
      "--z-dropdown",
      "--z-modal",
      "--z-toast",
      "isolation: isolate",
    ],
    faq: [
      {
        q: "Does the native HTML Popover API or showModal() still need a z-index scale?",
        a: "Elements opened via dialog.showModal() or the Popover API render in the browser Top Layer above every CSS z-index, which eliminates most modal vs header collisions. A z-index scale still governs sticky headers, table columns, and non-top-layer floating bars.",
      },
      {
        q: "Why should toast notifications sit above modals on the z-index scale?",
        a: "When an action inside a modal triggers a network error or save confirmation, a toast buried behind the modal backdrop becomes invisible to the user.",
      },
    ],
    primaryKeyword: "css z-index scale design tokens",
    secondaryKeywords: [
      "z-index hierarchy modal dropdown toast",
      "stop z-index 9999 wars",
      "layering tokens design system",
    ],
  },
  {
    slug: "baseline-grid",
    term: "Baseline Grid",
    aka: ["Vertical Rhythm", "4px / 8px Spacing Grid", "Typographic Baseline"],
    discipline: "design",
    pillar: "layout",
    summary:
      "A baseline grid aligns text baselines, icon centers, and component heights to regular multiples of a base vertical unit (typically 4px or 8px). Locking line-heights, paddings, and form control heights to that unit keeps adjacent columns, inline badges, and sidebar items aligned horizontally across complex editorial and dashboard layouts.",
    whenToUse: [
      "Multi-column editorial layouts, changelogs, and specification tables where side-by-side text lines must align across columns.",
      "Design-system control heights (32px, 36px, 40px, 44px) so buttons, inputs, and segmented controls line up in one horizontal toolbar.",
      "Monospace or Swiss-grid interfaces where crisp horizontal alignment across cards reinforces structural precision.",
    ],
    whenNotToUse: [
      "Forcing every wrapped body heading into brittle pixel-exact baseline offsets when line-height rounding varies across OS font renderers.",
      "Sacrificing minimum 44px touch targets to fit a tiny spacing increment.",
    ],
    anatomy: [
      {
        id: "base-unit",
        label: "Base rhythm unit",
        role: "4px or 8px atomic vertical step governing heights and gaps",
      },
      {
        id: "line-box",
        label: "Line-height multiple",
        role: "Computed line-height matching an exact multiple of the unit",
      },
      {
        id: "baseline-align",
        label: "align-items: baseline",
        role: "Flex or grid alignment matching text baselines across mixed font sizes",
      },
    ],
    confusedWith: [
      {
        slug: "optical-alignment",
        difference:
          "A baseline grid enforces mathematical vertical alignment; optical alignment adds tiny 1px to 2px nudges for icons or glyphs whose geometric box disagrees with human perception.",
      },
      {
        slug: "css-subgrid",
        difference:
          "Baseline grids establish a global vertical rhythm step, while CSS Subgrid aligns dynamic sibling rows across neighboring cards.",
      },
      {
        slug: "monospace-rhythm",
        difference:
          "Monospace rhythm uses fixed character advance width horizontally (ch units), while a baseline grid governs vertical line and control cadence.",
      },
    ],
    agentPrompts: {
      vague: "Make the sidebar dates, icons, and titles line up neatly.",
      precise:
        "Align the multi-column row with align-items: baseline so differently sized dates, headings, and inline tags share one typographic baseline. Standardize toolbar button and input heights to 36px on a 4px spacing scale, and set vertical-align on inline icons so they sit centered on the x-height.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/changelog --at desktop,phone",
    },
    raRules: [
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Inline icon or framed pill text sits high or low off vertical center",
        expectedSignal:
          "vlint measures icon-to-text vertical midpoints and flags misaligned controls or pills.",
      },
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Ad-hoc vertical margins break rhythmic gutters between adjacent blocks",
        expectedSignal:
          "vlint catches uneven vertical spacing around framed bars between painted surfaces.",
      },
    ],
    specimenKind: "baseline-grid",
    tokensUsed: ["--font-mono", "--gutter", "--pad-y", "--guide-on-light", "--guide-on-dark"],
    cssPrimitives: [
      "align-items: baseline",
      "line-height",
      "text-box-trim",
      "gap",
      "height",
    ],
    faq: [
      {
        q: "Should icons inside buttons align to baseline or center?",
        a: "Align icons inside buttons and pills using display: inline-flex and align-items: center, then verify optically against cap-height. Use align-items: baseline when aligning two text strings of different font sizes side by side.",
      },
      {
        q: "Why do 4px and 8px spacing grids work better than 5px or 10px grids?",
        a: "Standard screen widths, font sizes, and retina device pixel ratios (1x, 1.5x, 2x) divide evenly by 4 and 8 without producing subpixel half-pixel blur on borders and icons.",
      },
    ],
    primaryKeyword: "baseline grid css vertical rhythm",
    secondaryKeywords: [
      "8px grid design system",
      "align-items baseline vs center",
      "vertical rhythm typography css",
    ],
  },
  {
    slug: "responsive-grid",
    term: "Responsive Grid",
    aka: ["Auto-Fit CSS Grid", "Fluid Column Grid", "Breakpoint Grid"],
    discipline: "design",
    pillar: "layout",
    summary:
      "A responsive grid adapts its column count and track widths across viewport sizes so cards, catalogs, and dashboards stay legible from 360px phones to ultrawide monitors. Using repeat(auto-fit, minmax(min(100%, 280px), 1fr)) lets columns reflow automatically without manual breakpoints while preventing single-column overflow on narrow screens.",
    whenToUse: [
      "Uniform collections of cards, blog posts, documentation indexes, or vocabulary tiles that should fill available horizontal space evenly.",
      "Layouts that need predictable minimum readable card widths (such as 280px or 320px) before wrapping to fewer columns.",
      "Interfaces that must never trigger horizontal scroll on 320px to 390px mobile screens.",
    ],
    whenNotToUse: [
      "Asymmetric hero compositions where specific tiles must hold deliberate 2:1 ratios (use a bento grid).",
      "Dense tabular datasets with shared column headers where wrapping cells into cards breaks cross-row scanning (use a data table).",
    ],
    anatomy: [
      {
        id: "grid-parent",
        label: "Grid container",
        role: "Declares display: grid, gap, and repeat(auto-fit, ...)",
      },
      {
        id: "safe-minmax",
        label: "Clamped minmax",
        role: "minmax(min(100%, 280px), 1fr) preventing narrow overflow",
      },
      {
        id: "grid-cell",
        label: "Grid item",
        role: "Card with min-width: 0 so inner text wraps or truncates",
      },
    ],
    confusedWith: [
      {
        slug: "bento-grid",
        difference:
          "A responsive grid distributes equal-width tracks dynamically; a bento grid assigns asymmetric column and row spans for focal emphasis.",
      },
      {
        slug: "container-queries",
        difference:
          "A responsive grid changes outer column count, while container queries change the internal layout inside each individual card.",
      },
      {
        slug: "horizontal-overflow",
        difference:
          "Writing minmax(320px, 1fr) without min(100%, 320px) triggers horizontal overflow on 320px viewports once padding is subtracted.",
      },
    ],
    agentPrompts: {
      vague: "Make the card grid responsive on mobile and desktop.",
      precise:
        "Use display: grid, gap: var(--gutter), and grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)). Give every grid child min-width: 0 so code blocks or long tokens wrap instead of forcing horizontal scroll on 360px phone viewports.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/vocab --at desktop,phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Fixed minmax floor wider than phone content box triggers sideways scroll",
        expectedSignal:
          "vlint reports horizontal overflow on phone viewports when minmax omits min(100%, ...).",
      },
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Mixed margin hacks and grid gaps break uniform cell gutters",
        expectedSignal:
          "vlint flags unequal vertical spacing between framed rows.",
      },
    ],
    specimenKind: "bento-grid",
    tokensUsed: ["--gutter", "--pad-x", "--radius", "--paper"],
    cssPrimitives: [
      "display: grid",
      "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
      "repeat(auto-fill, ...)",
      "gap",
      "min-width: 0",
    ],
    faq: [
      {
        q: "What is the difference between auto-fit and auto-fill in CSS Grid?",
        a: "When fewer items exist than fit on one row, auto-fit collapses empty tracks to 0px and stretches existing cards across the row, whereas auto-fill preserves empty tracks so a two-item row keeps the same card width as a full row.",
      },
      {
        q: "Why wrap the minimum track size in min(100%, 280px)?",
        a: "If the container shrinks below 280px (for example inside a 320px phone with 24px horizontal padding), a bare minmax(280px, 1fr) overflows the container. min(100%, 280px) caps the floor at the parent width.",
      },
    ],
    primaryKeyword: "css grid repeat auto-fit minmax",
    secondaryKeywords: [
      "auto-fit vs auto-fill css grid",
      "responsive grid without media queries",
      "minmax min 100 percent css",
    ],
  },
  {
    slug: "fluid-spacing",
    term: "Fluid Spacing",
    aka: ["clamp() Spacing", "Viewport-Scaled Padding", "Fluid Scale"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Fluid spacing uses CSS clamp(min, preferred, max) to scale padding, section margins, and gutters continuously between explicit mobile floors and desktop ceilings. Rather than jumping abruptly across three media-query breakpoints, surfaces tighten proportionally on narrow phones while capping whitespace on ultrawide monitors.",
    whenToUse: [
      "Outer panel padding (--pad-x: clamp(22px, 4.2vw, 56px), --pad-y: clamp(34px, 4.6vw, 62px)) that needs generous desktop framing without crushing mobile measure.",
      "Section rhythm gaps and hero vertical padding that should interpolate continuously across tablet widths.",
      "Container-scoped padding using cqi units inside clamp() for reusable panels.",
    ],
    whenNotToUse: [
      "Micro spacing inside compact UI controls (icon-to-label gaps, checkbox padding, hairline borders), which should stay fixed on a crisp 4px scale.",
      "Fluid typography that uses pure vw without a rem anchor, which breaks browser text zoom accessibility.",
    ],
    anatomy: [
      {
        id: "min-floor",
        label: "Minimum floor",
        role: "Smallest allowed spacing on narrow phone viewports",
      },
      {
        id: "fluid-slope",
        label: "Preferred slope",
        role: "Viewport or container-relative value (4.2vw or 3cqi)",
      },
      {
        id: "max-ceiling",
        label: "Maximum ceiling",
        role: "Hard upper bound preventing runaway gaps on 4K displays",
      },
    ],
    confusedWith: [
      {
        slug: "negative-space",
        difference:
          "Negative space is the design principle of using empty space for grouping; fluid spacing is the CSS clamp() technique for scaling that space across screen widths.",
      },
      {
        slug: "design-tokens",
        difference:
          "Design tokens name and store fluid spacing variables (--pad-x, --pad-y) once in :root so every section shares identical scaling curves.",
      },
      {
        slug: "viewport-units",
        difference:
          "Raw viewport units scale without bounds and can shrink too small or grow huge; fluid spacing wraps viewport units inside clamp() floors and ceilings.",
      },
    ],
    agentPrompts: {
      vague: "Adjust the section padding so it looks good on both phones and large monitors.",
      precise:
        "Replace breakpoint-specific section padding with root tokens --pad-x: clamp(20px, 4.2vw, 56px) and --pad-y: clamp(32px, 4.6vw, 64px). Keep internal button, badge, and toolbar gaps fixed on 4px/8px steps so interactive hit targets never shrink below 44px on mobile.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Mixing fixed px and fluid clamp() margins creates mismatched gutters",
        expectedSignal:
          "vlint detects unequal vertical gutters when one section uses fluid padding and its neighbor hardcodes pixels.",
      },
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Excessive horizontal padding combined with fixed child widths forces overflow",
        expectedSignal:
          "vlint reports horizontal scroll on phone viewports when padding floors leave too little inner width.",
      },
    ],
    specimenKind: "negative-space",
    tokensUsed: ["--pad-x", "--pad-y", "--gutter", "--page"],
    cssPrimitives: [
      "clamp(22px, 4.2vw, 56px)",
      "clamp(34px, 4.6vw, 62px)",
      "vw",
      "cqi",
      "padding-inline",
    ],
    faq: [
      {
        q: "Should every spacing token in a design system be fluid?",
        a: "No. Keep macro container padding and section gaps fluid with clamp(), and keep micro spacing (button padding, icon gaps, hairline insets) fixed so controls stay crisp and touch targets stay predictable.",
      },
      {
        q: "Can fluid spacing break WCAG 200% text zoom?",
        a: "Spacing rarely blocks zoom, whereas font sizes built solely from vw do. For fluid font sizes, always combine rem with vw inside clamp() (for example clamp(1.5rem, 1rem + 2vw, 2.5rem)) so user zoom still scales text.",
      },
    ],
    primaryKeyword: "css fluid spacing clamp",
    secondaryKeywords: [
      "responsive padding clamp css",
      "fluid layout spacing tokens",
      "clamp vw padding mobile desktop",
    ],
  },
  {
    slug: "sticky-footer",
    term: "Sticky Footer",
    aka: ["Bottom-Pinned Footer", "Short-Page Footer", "Flex/Grid Floor Footer"],
    discipline: "design",
    pillar: "layout",
    summary:
      "A sticky footer rests at the bottom edge of the viewport on short pages with sparse content, while staying below the fold at the end of the document on tall pages. Implemented with min-height: 100dvh and CSS Grid (grid-template-rows: auto 1fr auto), it avoids both floating mid-screen footers and overlapping position: fixed bars.",
    whenToUse: [
      "Empty states, login pages, 404 routes, and short settings screens where body content is shorter than one screen height.",
      "Application shells that share one consistent site footer across both sparse and long-form routes.",
      "Pages with full-bleed footer stages that must meet the bottom edge of the document with zero stray body padding underneath.",
    ],
    whenNotToUse: [
      "Persistent mobile navigation bars or cookie consents that must stay visible over scrolling content at all times (use fixed positioning).",
      "Do not build a sticky footer with position: absolute; bottom: 0, which overlaps content as soon as the page grows past one viewport.",
    ],
    anatomy: [
      {
        id: "shell-root",
        label: "Viewport shell",
        role: "Wrapper declaring min-height: 100dvh and display: grid",
      },
      {
        id: "expanding-main",
        label: "Expanding main",
        role: "Middle 1fr row absorbing unused vertical viewport height",
      },
      {
        id: "footer-row",
        label: "Footer row",
        role: "Final auto row anchored flush to the bottom edge",
      },
    ],
    confusedWith: [
      {
        slug: "fixed-positioning",
        difference:
          "A fixed footer floats permanently on top of scrolling copy; a sticky footer stays in document flow and pushes down naturally on long pages.",
      },
      {
        slug: "holy-grail-layout",
        difference:
          "Sticky footer governs the vertical header-main-footer stack, while holy grail adds flanking horizontal navigation and inspector rails.",
      },
      {
        slug: "edge-sliver",
        difference:
          "Stray body padding-bottom below a full-bleed sticky footer creates an edge-sliver strip of page background.",
      },
    ],
    agentPrompts: {
      vague: "Keep the footer at the bottom of the page when there is not much content.",
      precise:
        "Style the app root container with display: grid, grid-template-rows: auto 1fr auto, and min-height: 100dvh so <main> expands into any unused height and <footer> sits flush at the bottom on short routes while flowing normally on tall routes. Remove stray body padding-bottom beneath full-bleed footer stages.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/404 --at desktop,phone",
    },
    raRules: [
      {
        finding: "edge-sliver",
        status: "enforced",
        defectLabel: "Full-bleed footer stops 2px to 32px short of the document bottom edge",
        expectedSignal:
          "vlint reports an edge-sliver finding when body padding exposes background below a full-bleed footer.",
      },
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Doubled margin and padding above the footer bar",
        expectedSignal:
          "vlint catches uneven vertical gutters between the last page panel and a framed footer bar.",
      },
    ],
    specimenKind: "holy-grail",
    tokensUsed: ["--gutter", "--pad-x", "--radius", "--black", "--page"],
    cssPrimitives: [
      "min-height: 100dvh",
      "display: grid",
      "grid-template-rows: auto 1fr auto",
      "margin-top: auto",
    ],
    faq: [
      {
        q: "Is CSS Grid or Flexbox better for a sticky footer?",
        a: "Both work reliably. CSS Grid (grid-template-rows: auto 1fr auto on a min-height: 100dvh shell) keeps all sizing on the parent container, while Flexbox (flex-direction: column with flex: 1 on main or margin-top: auto on footer) is equally reliable.",
      },
      {
        q: "Why does my sticky footer leave a 10px strip of page background at the bottom?",
        a: "Global body padding-bottom (such as padding: var(--gutter) 0 var(--gutter)) stays underneath a full-bleed footer unless cleared with body:has(.footer[data-full-bleed]) { padding-bottom: 0; }.",
      },
    ],
    primaryKeyword: "css sticky footer grid",
    secondaryKeywords: [
      "footer at bottom of short page css",
      "grid-template-rows auto 1fr auto",
      "min-height 100dvh footer",
    ],
  },
  {
    slug: "overflow-clipping",
    term: "Overflow Clipping",
    aka: ["overflow: clip", "overflow: hidden", "Overflow Containment"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Overflow clipping trims painted content at a container's padding or border edge so rounded corners, animations, or decorative bands stay inside bounds. Choosing overflow: clip over overflow: hidden prevents the browser from creating a programmatic scroll container, preserving descendant position: sticky behavior and supporting per-axis clipping with overflow-clip-margin.",
    whenToUse: [
      "Clip rounded card media, hero illustrations, or diagonal background sweeps to border-radius without breaking sticky headers inside the same wrapper.",
      "Eliminate stray horizontal overflow from decorative full-bleed graphics using overflow-x: clip on a section wrapper.",
      "Allow focus rings or box shadows to breathe slightly past the clip boundary via overflow-clip-margin.",
    ],
    whenNotToUse: [
      "Do not slap overflow: hidden onto body or page wrappers to mask underlying layout bugs like flex blowout; clipped text and off-screen buttons remain inaccessible.",
      "Do not clip containers that host unportaled tooltips, popovers, or focus rings unless overflow-clip-margin leaves room.",
    ],
    anatomy: [
      {
        id: "clip-boundary",
        label: "Clip boundary",
        role: "Padding box (plus optional overflow-clip-margin) trimming paint",
      },
      {
        id: "overflow-mode",
        label: "Clip vs hidden",
        role: "clip avoids creating a scrollport; hidden creates a silent scroller",
      },
      {
        id: "scroll-escape",
        label: "Sticky preservation",
        role: "Descendant sticky elements remain attached to the outer viewport",
      },
    ],
    confusedWith: [
      {
        slug: "sticky-positioning",
        difference:
          "overflow: hidden disables descendant position: sticky by creating a scroll container; overflow: clip trims visuals while leaving sticky positioning intact.",
      },
      {
        slug: "text-clipping",
        difference:
          "Text clipping is the visual defect caused when overflow clipping cuts readable words or controls without an ellipsis or scroll fallback.",
      },
      {
        slug: "horizontal-overflow",
        difference:
          "Hiding horizontal overflow with overflow-x: hidden masks the scrollbar while still cutting off unreadable content.",
      },
    ],
    agentPrompts: {
      vague: "Clip the background graphic inside the rounded section without breaking the sticky nav.",
      precise:
        "Apply overflow: clip (never overflow: hidden) on the decorative section wrapper so the angled background trims to var(--radius) while descendant position: sticky elements still bind to the viewport. Add overflow-clip-margin: 4px where inner controls render 2px focus outlines.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Readable text or button clipped by overflow: hidden or clip",
        expectedSignal:
          "vlint reports cut-off text and controls with exact hidden pixel counts while ignoring deliberate ellipses.",
      },
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Unclipped text overflows past its painted box boundary",
        expectedSignal:
          "vlint flags text nodes extending past their painted surface when wrapping and clipping are both missing.",
      },
    ],
    specimenKind: "flex-truncation",
    tokensUsed: ["--radius", "--dark", "--paper", "--accent"],
    cssPrimitives: [
      "overflow: clip",
      "overflow-x: clip",
      "overflow-clip-margin",
      "overflow: hidden",
      "border-radius",
    ],
    faq: [
      {
        q: "How is overflow: clip different from overflow: hidden?",
        a: "overflow: hidden creates a scroll container that can still be scrolled programmatically (and traps position: sticky descendants). overflow: clip forbids all scrolling, keeps sticky descendants working, and lets you clip one axis while leaving the other visible.",
      },
      {
        q: "Can overflow: hidden clip focus rings on buttons inside a card?",
        a: "Yes. If an interactive button sits flush against an overflow: hidden edge, its 2px focus outline with 2px offset gets sliced off. Add inner padding or use overflow: clip with overflow-clip-margin: 6px.",
      },
    ],
    primaryKeyword: "css overflow clip vs hidden",
    secondaryKeywords: [
      "overflow clip sticky positioning",
      "overflow-clip-margin focus ring",
      "clip rounded corners without breaking sticky",
    ],
  },
  {
    slug: "scroll-margin",
    term: "Scroll Margin",
    aka: ["scroll-margin-top", "Anchor Offset", "Sticky Header Jump Clearance"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Scroll margin adds invisible outer clearance around an element strictly when the browser scrolls that element into view via hash links (#section-id), Element.scrollIntoView(), or scroll snapping. Setting scroll-margin-top on anchored headings equal to the sticky header height keeps jumped-to titles visible below top navigation chrome.",
    whenToUse: [
      "Every heading or section with an id attribute on sites using a sticky or fixed top navigation bar.",
      "Form fields that receive programmatic focus on validation failure, ensuring the scrolled-to input clears sticky headers and footers.",
      "Deep-linked documentation headings, changelog entries, and vocabulary terms.",
    ],
    whenNotToUse: [
      "Do not use negative margin + positive padding hacks on headings to fake anchor offsets; those hacks break background boxes and trigger overlap bugs.",
      "Do not forget to update the --anchor-offset token if the sticky header wraps to a second row on mobile viewports.",
    ],
    anatomy: [
      {
        id: "anchor-target",
        label: "Anchor target",
        role: "Element with an id or focusable input receiving scroll-into-view",
      },
      {
        id: "offset-token",
        label: "Offset token",
        role: "Shared --anchor-offset variable matching sticky bar height plus breathing room",
      },
      {
        id: "sticky-clearance",
        label: "Header clearance",
        role: "Visible gap separating the jumped heading from sticky chrome",
      },
    ],
    confusedWith: [
      {
        slug: "sticky-positioning",
        difference:
          "Sticky positioning keeps the header pinned while scrolling; scroll-margin stops hash jumps from tucking target headings behind that pinned header.",
      },
      {
        slug: "scroll-snap",
        difference:
          "scroll-margin offsets individual targets (hash links or snap items), while scroll-padding sets global clearance on the parent scroll container.",
      },
      {
        slug: "occluded-control",
        difference:
          "Without scroll-margin-top and scroll-margin-bottom, keyboard Tab focus and hash jumps scroll links directly behind fixed bars.",
      },
    ],
    agentPrompts: {
      vague: "When I click a table-of-contents link, the heading gets hidden under the navbar.",
      precise:
        "Define --anchor-offset: 92px in :root (equal to sticky header height plus 20px breathing room) and apply [id] { scroll-margin-top: var(--anchor-offset); } globally. Also set scroll-padding-top: var(--anchor-offset) on html so keyboard Tab focus scrolling clears the sticky header.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/docs#architecture --at desktop,phone",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Anchored link or focusable control hidden beneath sticky header",
        expectedSignal:
          "vlint hit-tests interactive targets after scroll and flags controls covered by sticky navigation.",
      },
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Hash-linked heading top rect sits below sticky header bottom rect",
        expectedSignal:
          "vlint expectation assertion checks target.getBoundingClientRect().top >= header.getBoundingClientRect().bottom.",
      },
    ],
    specimenKind: "sticky-fixed",
    tokensUsed: ["--anchor-offset", "--gutter", "--pad-y"],
    cssPrimitives: [
      "scroll-margin-top: var(--anchor-offset)",
      "scroll-padding-top",
      "scroll-margin-bottom",
      "scroll-behavior: smooth",
    ],
    faq: [
      {
        q: "Should I use scroll-margin-top on headings or scroll-padding-top on html?",
        a: "Use both together or scroll-padding-top on html as a baseline. scroll-padding-top on html covers hash links and keyboard focus scrolling globally, while scroll-margin-top lets individual targets override their clearance.",
      },
      {
        q: "Does scroll-margin-top change the visual spacing of the page before scrolling?",
        a: "No. Unlike margin-top or padding-top, scroll-margin-top has zero effect on normal layout geometry; it applies exclusively to scroll-into-view alignment calculations.",
      },
    ],
    primaryKeyword: "css scroll-margin-top sticky header",
    secondaryKeywords: [
      "anchor link hidden behind fixed navbar",
      "scroll-padding-top html",
      "scroll-margin vs scroll-padding",
    ],
  },
  {
    slug: "viewport-units",
    term: "Viewport Units",
    aka: ["dvh / svh / lvh", "Dynamic Viewport Height", "vw and vh"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Viewport units size boxes relative to browser window dimensions: svh represents the smallest viewport with mobile address bars expanded, lvh represents the largest viewport with bars collapsed, and dvh tracks the dynamic state between them. Replacing 100vh with 100dvh or 100svh stops mobile Safari and Chrome from clipping bottom buttons behind browser chrome.",
    whenToUse: [
      "Use min-height: 100dvh on app shells, sticky-footer layouts, and full-screen modals so bottom actions stay above mobile address bars.",
      "Use 100svh on hero sections that should never jump or repaint as the user scrolls and mobile browser chrome retracts.",
      "Use vi and vb logical viewport units when supporting both horizontal and vertical writing modes.",
    ],
    whenNotToUse: [
      "Do not use width: 100vw on block elements; on operating systems with classic scrollbars, 100vw includes scrollbar width and creates a 15px horizontal overflow.",
      "Do not animate layout heights with 100dvh on long scrolling heroes where continuous address-bar resizing triggers jittery repaints.",
    ],
    anatomy: [
      {
        id: "svh-unit",
        label: "svh (Small)",
        role: "Stable height with mobile toolbars fully expanded",
      },
      {
        id: "lvh-unit",
        label: "lvh (Large)",
        role: "Maximum height with mobile toolbars retracted",
      },
      {
        id: "dvh-unit",
        label: "dvh (Dynamic)",
        role: "Live height updating as mobile chrome expands or collapses",
      },
    ],
    confusedWith: [
      {
        slug: "safe-area-inset",
        difference:
          "Viewport units track browser toolbar visibility (address bar), whereas safe-area insets track hardware cutouts and OS gesture bars.",
      },
      {
        slug: "horizontal-overflow",
        difference:
          "Setting width: 100vw instead of width: 100% is a common cause of horizontal overflow on Windows and Linux browsers with visible scrollbars.",
      },
      {
        slug: "container-queries",
        difference:
          "Viewport units measure the entire browser window, while container query units (cqi, cqb) measure an enclosing component container.",
      },
    ],
    agentPrompts: {
      vague: "Make the login screen fill the full height on mobile without cutting off the submit button.",
      precise:
        "Replace height: 100vh with min-height: 100dvh on the app shell and modal sheet so bottom controls stay visible above iOS Safari's address bar. Replace width: 100vw with width: 100% everywhere to eliminate classic-scrollbar horizontal overflow.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/login --at phone,desktop",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "width: 100vw exceeds layout viewport width when a vertical scrollbar appears",
        expectedSignal:
          "vlint reports horizontal page scroll naming the 100vw element sticking out past the right edge.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Fixed 100vh clips bottom actions when content exceeds mobile height",
        expectedSignal:
          "vlint detects controls cut off at the bottom when height: 100vh prevents scrolling instead of min-height: 100dvh.",
      },
    ],
    specimenKind: "safe-area",
    tokensUsed: ["--page", "--pad-x", "--pad-y"],
    cssPrimitives: [
      "min-height: 100dvh",
      "min-height: 100svh",
      "100lvh",
      "width: 100%",
      "max-height: 100dvh",
    ],
    faq: [
      {
        q: "Should I pick 100svh or 100dvh for a mobile hero section?",
        a: "Pick 100svh for scrolling marketing heroes because it never resizes mid-scroll when the address bar collapses. Pick 100dvh for full-viewport app shells, chat composers, and modals that must track the live bottom edge.",
      },
      {
        q: "Why does width: 100vw cause a horizontal scrollbar on desktop?",
        a: "In CSS, 100vw measures the viewport including any vertical scrollbar gutter. Whenever the page is tall enough to show a classic scrollbar, a 100vw block overflows the available content width by roughly 15px.",
      },
    ],
    primaryKeyword: "css dvh vs svh vs vh",
    secondaryKeywords: [
      "100dvh mobile safari address bar",
      "why 100vw causes horizontal scroll",
      "dynamic viewport units css",
    ],
  },
  {
    slug: "intrinsic-sizing",
    term: "Intrinsic Sizing",
    aka: ["fit-content / min-content / max-content", "Content-Driven Sizing", "Intrinsic Web Design"],
    discipline: "design",
    pillar: "layout",
    summary:
      "Intrinsic sizing lets the browser derive element dimensions from actual content using CSS keywords like min-content, max-content, and fit-content() instead of hardcoded pixel widths. Combining intrinsic sizing with CSS Grid tracks and max-width constraints produces buttons, badges, labels, and sidebars that accommodate translation expansion without clipping or awkward wraps.",
    whenToUse: [
      "Buttons, chips, badges, and table label columns sized via width: fit-content or grid-template-columns: max-content minmax(0, 1fr).",
      "Key-value metadata grids where the left label track hugs its longest key while the value track consumes remaining space.",
      "Localized interfaces where German or French labels expand 30% to 45% longer than English strings.",
    ],
    whenNotToUse: [
      "Unbounded max-content on user-generated text or long URLs inside narrow containers, which triggers horizontal overflow unless capped with fit-content(240px) or minmax().",
      "Media containers whose dimensions must stay fixed before images decode (use aspect-ratio).",
    ],
    anatomy: [
      {
        id: "min-content",
        label: "min-content",
        role: "Narrowest width without overflowing the longest unbreakable word",
      },
      {
        id: "max-content",
        label: "max-content",
        role: "Ideal unwrapped width of the content on one line",
      },
      {
        id: "fit-content",
        label: "fit-content(cap)",
        role: "Hugs content up to an explicit maximum ceiling before wrapping",
      },
    ],
    confusedWith: [
      {
        slug: "container-queries",
        difference:
          "Intrinsic sizing adapts track widths continuously from content bounds without breakpoints, whereas container queries switch CSS rules at explicit container thresholds.",
      },
      {
        slug: "aspect-ratio",
        difference:
          "Intrinsic sizing measures inner content bounds, while aspect-ratio computes box height geometrically from width.",
      },
      {
        slug: "flex-blowout",
        difference:
          "Unbounded min-content floors inside flex or 1fr grid tracks cause flex blowout unless overridden with min-width: 0 or minmax(0, 1fr).",
      },
    ],
    agentPrompts: {
      vague: "Make the label column wide enough for the longest label without wrapping.",
      precise:
        "Size the key-value specification grid with grid-template-columns: minmax(min-content, fit-content(180px)) minmax(0, 1fr) and gap: 12px 20px. Use width: fit-content on standalone badges and pills instead of fixed pixel widths so translated copy never clips.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Hardcoded pixel width clips expanded or translated button label",
        expectedSignal:
          "vlint reports cut-off text when fixed widths replace fit-content on controls.",
      },
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Unbounded max-content track pushes layout wider than phone viewport",
        expectedSignal:
          "vlint flags horizontal overflow when max-content is not bounded by fit-content() or minmax().",
      },
    ],
    specimenKind: "container-query",
    tokensUsed: ["--gutter", "--font-mono", "--pad-x", "--rule-on-light"],
    cssPrimitives: [
      "width: fit-content",
      "min-content",
      "max-content",
      "fit-content(180px)",
      "minmax(0, 1fr)",
    ],
    faq: [
      {
        q: "How does fit-content(200px) behave in a CSS Grid column?",
        a: "The track shrinks to hug short content like max-content, stops growing at 200px, and wraps longer content inside that 200px ceiling rather than overflowing the grid.",
      },
      {
        q: "When is width: fit-content better than display: inline-block?",
        a: "width: fit-content keeps block formatting (so margin-inline: auto centers the box and it starts on its own line) while still hugging its content width.",
      },
    ],
    primaryKeyword: "css intrinsic sizing fit-content min-content max-content",
    secondaryKeywords: [
      "fit-content css grid column",
      "min-content vs max-content css",
      "intrinsic web design sizing",
    ],
  },
];
