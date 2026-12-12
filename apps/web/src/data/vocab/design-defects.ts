// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";

export const DESIGN_DEFECT_TERMS: readonly VocabTerm[] = [
  {
    slug: "horizontal-overflow",
    term: "Horizontal Overflow",
    aka: ["page-scroll defect", "sideways scroll bug", "viewport blowout"],
    discipline: "design",
    pillar: "defects",
    summary:
      "Horizontal overflow happens when one or more elements extend past the right edge of the layout viewport, forcing unwanted sideways page scrolling on mobile or narrow desktop screens. Common triggers include fixed pixel widths, unshrinking flex or grid tracks, wide tables without scroll wrappers, and 100vw elements inside padded containers.",
    whenToUse: [
      "Audit every new page layout at phone width (390px) and narrow desktop width to confirm document.documentElement.scrollWidth never exceeds viewport width.",
      "Wrap wide data tables, code blocks, and horizontal strips in dedicated overflow-x: auto containers so only the widget scrolls.",
      "Replace fixed widths with max-width: 100%, minmax(0, 1fr), and responsive grid tracks so content adapts inside the viewport.",
    ],
    whenNotToUse: [
      "Do not mask horizontal overflow by slapping overflow-x: hidden on html or body, which breaks position: sticky descendants and hides clipped content.",
      "Do not confuse an intentional horizontal carousel or scrollable table wrapper with document-level page-scroll.",
    ],
    anatomy: [
      { id: "culprit", label: "Overflowing Element", role: "Box protruding past the viewport right edge" },
      { id: "viewport", label: "Layout Viewport", role: "Reference width measured before touch zoom-out" },
      { id: "overhang", label: "Pixel Overhang", role: "Exact horizontal protrusion reported by vlint" },
      { id: "containment", label: "Bounded Track", role: "minmax(0, 1fr) or inner overflow-x scroller fix" },
    ],
    confusedWith: [
      {
        slug: "flex-blowout",
        difference: "Flex blowout is a specific flexbox child failure where missing min-width: 0 spills text or widens a track; horizontal overflow is the resulting document-level sideways scroll.",
      },
      {
        slug: "text-clipping",
        difference: "Text clipping hides content inside an overflow: hidden box, whereas horizontal overflow lets elements escape and widen the scrollable page.",
      },
      {
        slug: "viewport-units",
        difference: "Misusing 100vw on a page with a vertical scrollbar is a common root cause of horizontal overflow.",
      },
    ],
    agentPrompts: {
      vague: "Fix the sideways scrolling on mobile.",
      precise:
        "Eliminate horizontal overflow at 390px phone width by replacing fixed widths with max-width: 100%, setting minmax(0, 1fr) on CSS Grid columns, and wrapping wide tables or code blocks in overflow-x: auto without adding overflow-x: hidden to body.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Document scrolls sideways past the layout viewport right edge",
        expectedSignal: "Zero page-scroll findings; vlint measures against the layout viewport so zoomed-out touch views are caught and names up to three protruding elements with pixel overhang.",
      },
    ],
    specimenKind: "defect-page-scroll",
    tokensUsed: ["--page", "--gutter", "--pad-x", "--err"],
    cssPrimitives: ["max-width: 100%", "minmax(0, 1fr)", "overflow-x: auto", "overflow-x: clip"],
    faq: [
      {
        q: "How does vlint detect horizontal overflow on mobile viewports?",
        a: "vlint checks the rendered document against the layout viewport rather than the zoomed visual viewport, catching pages that mobile browsers silently zoom out to fit. Its page-scroll finding names up to three elements protruding past the right edge and reports the overhang in pixels while excluding fixed-position elements.",
      },
      {
        q: "Why is body { overflow-x: hidden } a bad fix for horizontal overflow?",
        a: "Setting overflow-x: hidden on body or html turns the page root into a scroll container, which breaks position: sticky headers and silently slices off overflowing controls instead of fixing the oversized track. Fix the offending element or use overflow-x: clip only where clipping is intentional.",
      },
    ],
    primaryKeyword: "horizontal overflow css",
    secondaryKeywords: ["page-scroll visual lint", "mobile horizontal scroll bug", "visual testing", "automated ui testing"],
  },
  {
    slug: "element-overlap",
    term: "Element Overlap",
    aka: ["text collision", "overlapping text bug", "layout collision"],
    discipline: "design",
    pillar: "defects",
    summary:
      "Element overlap is a rendering defect where two pieces of text or adjacent layout boxes paint directly on top of each other within the same surface layer, making copy unreadable. It typically stems from fixed container heights, negative margins, hard-coded absolute coordinates, or zero-line-height collapses during narrow viewport reflow.",
    whenToUse: [
      "Audit dense cards, pricing rows, stat badges, and responsive headers across desktop and phone views to catch line-box collisions after text wraps.",
      "Replace absolute positioning inside text cards with CSS Grid or Flexbox tracks so multi-line strings push neighboring elements apart automatically.",
      "Verify localized or 80-character fixture names in vlint to expose collisions that short placeholder copy hides.",
    ],
    whenNotToUse: [
      "Do not treat intentional layered surfaces such as floating popovers, fixed headers with opaque backgrounds, or avatar stacks as same-layer text overlap.",
      "Do not fix text overlap by shrinking font size below legible limits instead of switching to a wrapping or stacked layout.",
    ],
    anatomy: [
      { id: "line-a", label: "First Text Box", role: "Rendered line rectangle painted in the shared layer" },
      { id: "line-b", label: "Colliding Text Box", role: "Second line rectangle intersecting the first box" },
      { id: "shared-layer", label: "Shared Surface", role: "Common stacking layer without separating background" },
      { id: "flow-fix", label: "Flow Separation", role: "Flex or grid gap replacing fixed heights or offsets" },
    ],
    confusedWith: [
      {
        slug: "occluded-control",
        difference: "Element overlap flags two text lines painted over each other in the same layer, whereas occluded-control flags any layer blocking the center hit target of an interactive control.",
      },
      {
        slug: "stacking-context-bleed",
        difference: "Stacking context bleed happens across separate z-index layers, while element overlap happens between co-planar text in the same surface layer.",
      },
      {
        slug: "flex-blowout",
        difference: "Flex blowout lets a child spill past its own box edge; element overlap occurs when that spilled text collides with sibling text.",
      },
    ],
    agentPrompts: {
      vague: "The labels in the card header are colliding on small screens.",
      precise:
        "Prevent element overlap in the card header by removing absolute positioning and fixed heights, using a flex-wrap row with 8px gap and min-width: 0 on the title so wrapped lines push metadata badges onto the next track.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Two pieces of text are painted on top of each other in the same layer",
        expectedSignal: "Zero overlap findings; vlint compares visible line boxes in the same layer, ignores separate backgrounds, transforms, or clipped ellipsis tails, and reports up to five pairs per look.",
      },
    ],
    specimenKind: "defect-overlap",
    tokensUsed: ["--paper", "--ink-dark", "--err", "--gutter"],
    cssPrimitives: ["display: flex", "flex-wrap: wrap", "gap", "min-height"],
    faq: [
      {
        q: "How does vlint distinguish element overlap from intentional overlays?",
        a: "vlint's overlap check compares visible text line boxes painted in the same surface layer. It deliberately excludes text inside an absolutely positioned, fixed, or transformed box, text on its own background surface, nested text, and hidden ellipsis tails.",
      },
      {
        q: "Why do vision models often miss subtle text overlap in screenshots?",
        a: "Downscaled full-page screenshots blur 2px to 6px line-box collisions and miss overlap inside scrollable regions. Measuring the browser layout engine's line rectangles directly detects every same-layer intersection deterministically.",
      },
    ],
    primaryKeyword: "overlapping text css bug",
    secondaryKeywords: ["element overlap visual testing", "visual regression testing", "vlint overlap finding"],
  },
  {
    slug: "flex-blowout",
    term: "Flex Blowout",
    aka: ["text spill", "min-width auto blowout", "flex child overflow"],
    discipline: "design",
    pillar: "defects",
    summary:
      "Flex blowout is a CSS layout defect where a flex or grid child refuses to shrink below its minimum intrinsic content size, causing long words, URLs, or inline code spans to spill past the right or bottom edge of their container without clipping. Adding min-width: 0 and overflow-wrap: anywhere restores shrinkage.",
    whenToUse: [
      "Set min-width: 0 on every flex item and minmax(0, 1fr) on every grid column that holds dynamic text, URLs, commit SHAs, or file paths.",
      "Pair min-width: 0 with overflow-wrap: anywhere (or word-break: break-word) when text should wrap, or text-overflow: ellipsis with overflow: hidden when single-line truncation is intended.",
      "Test narrow 320px to 390px viewports with unbroken 40-character tokens so flex blowout surfaces before release.",
    ],
    whenNotToUse: [
      "Do not add min-width: 0 to fixed icon buttons or badges that must keep their intrinsic width; put flex-shrink: 0 on icons and min-width: 0 on the adjacent text slot.",
      "Do not apply overflow: hidden without text-overflow: ellipsis or wrapping, which converts a visible spill into a silent cut-off defect.",
    ],
    anatomy: [
      { id: "flex-item", label: "Unshrinking Child", role: "Flex item defaulting to min-width: auto" },
      { id: "long-token", label: "Unbroken Token", role: "Long URL, identifier, or fixed-height block spilling out" },
      { id: "spill-delta", label: "Spill Distance", role: "Pixels of text drawn past the container boundary" },
      { id: "shrink-rule", label: "Min-Width Zero", role: "min-width: 0 plus overflow-wrap enabling safe wrap" },
    ],
    confusedWith: [
      {
        slug: "flex-truncation",
        difference: "Flex truncation is the deliberate technique that shrinks and ellipsizes a flex child; flex blowout is the unclipped spill defect when min-width: 0 is omitted.",
      },
      {
        slug: "text-clipping",
        difference: "Flex blowout spills text outside an unclipped box (vlint spill), whereas text clipping slices text inside an overflow: hidden box (vlint cut-off).",
      },
      {
        slug: "horizontal-overflow",
        difference: "A flex blowout inside a full-width section can trigger horizontal overflow across the whole page, or spill locally inside a card.",
      },
    ],
    agentPrompts: {
      vague: "This long URL is breaking out of the card.",
      precise:
        "Fix flex blowout on the metadata row by setting min-width: 0 on the flex text container, flex-shrink: 0 on the leading icon, and overflow-wrap: anywhere on the URL span so zero text spills outside its box.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Text runs past the right, left, or bottom edge of its box without being clipped",
        expectedSignal: "Zero spill findings; vlint flags unclipped text extending outside its container while leaving scrolling or hidden-overflow boxes to cut-off and ignoring trailing pre-wrap spaces.",
      },
    ],
    specimenKind: "defect-spill",
    tokensUsed: ["--paper", "--code-ink", "--err", "--rule-on-light"],
    cssPrimitives: ["min-width: 0", "minmax(0, 1fr)", "overflow-wrap: anywhere", "flex-shrink: 0"],
    faq: [
      {
        q: "Why do flex items ignore width: 100% and overflow their parent?",
        a: "By CSS specification, flex items default to min-width: auto, which floors their minimum size at their intrinsic content width. Setting min-width: 0 overrides that floor so the browser can wrap or ellipsize long content inside the flex track.",
      },
      {
        q: "What is the difference between vlint's spill and cut-off findings?",
        a: "vlint reports spill when text paints outside its container box without being clipped, such as a flex child missing min-width: 0 or a fixed-height card. It reports cut-off when an overflow: hidden or overflow: clip box slices the text or control.",
      },
    ],
    primaryKeyword: "flexbox overflow blowout",
    secondaryKeywords: ["min-width 0 flex bug", "text spill layout defect", "automated ui testing"],
  },
  {
    slug: "stacking-context-bleed",
    term: "Stacking Context Bleed",
    aka: ["z-index bleed", "layering leak", "overlay bleed-through"],
    discipline: "design",
    pillar: "defects",
    summary:
      "Stacking context bleed occurs when an unexpected CSS stacking context or uncoordinated z-index value lets a sticky bar, tooltip, badge, or sibling card paint on top of a higher-priority overlay or interactive control. Transforms, filters, opacity below 1, and container isolation commonly trap child z-index values inside a lower layer.",
    whenToUse: [
      "Audit every sticky header, dropdown menu, popover, and modal against a centralized z-index scale or move overlays to the browser top layer via dialog.showModal() and the Popover API.",
      "Portal floating menus and tooltips to document.body when an ancestor uses transform, opacity, or overflow: hidden.",
      "Run vlint check on states where dropdowns, drawers, and sticky bars coexist so accidental bleed over interactive triggers fails immediately.",
    ],
    whenNotToUse: [
      "Do not escalate z-index to arbitrary values like 999999 to fight stacking context bleed; inspect which ancestor created an isolated stacking context instead.",
      "Do not remove isolation: isolate when a component intentionally scopes internal decorative layers away from the global z-index scale.",
    ],
    anatomy: [
      { id: "trapped-root", label: "Trapped Ancestor", role: "Element with transform or opacity capping child z-index" },
      { id: "bleed-layer", label: "Bleeding Layer", role: "Sticky header or sibling painted above the overlay" },
      { id: "top-layer", label: "Portal / Top Layer", role: "Escape hatch lifting dialogs and menus above page chrome" },
      { id: "scale", label: "Z-Index Scale", role: "Ordered token tiers for sticky, dropdown, modal, and toast" },
    ],
    confusedWith: [
      {
        slug: "stacking-context",
        difference: "Stacking context is the CSS rendering mechanism; stacking context bleed is the visual defect caused when an unintended stacking context breaks expected overlay order.",
      },
      {
        slug: "occluded-control",
        difference: "Occluded control is the symptom where a clickable element's center is blocked by another layer; stacking context bleed is the z-index architecture failure causing that occlusion.",
      },
      {
        slug: "z-index-scale",
        difference: "A z-index scale is the preventive token system that eliminates stacking context bleed across components.",
      },
    ],
    agentPrompts: {
      vague: "The dropdown menu is going behind the sticky header and cards.",
      precise:
        "Fix stacking context bleed by portalling the DropdownMenu popup outside the transformed card container (or using the native Popover API top layer) and assigning explicit z-index tiers: sticky header 40, dropdown 50, modal 60, toast 70.",
      verifyCmd: "vlint check dropdown-open",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Higher stacking context paints over an active menu item or control center",
        expectedSignal: "Hit-testing every interactive control inside an open dropdown, bar, or card lands on the control rather than a bleeding sibling or header.",
      },
    ],
    specimenKind: "defect-covered",
    tokensUsed: ["--dark", "--black", "--accent", "--err"],
    cssPrimitives: ["isolation: isolate", "z-index", "position: sticky", "popover"],
    faq: [
      {
        q: "Why does z-index: 9999 still paint behind a sibling element with z-index: 10?",
        a: "z-index values only compare within the same stacking context. If an ancestor sets transform, filter, opacity less than 1, will-change, or z-index with position, every descendant is locked inside that ancestor's layer and cannot rise above a higher sibling stacking context.",
      },
      {
        q: "How do native dialog.showModal() and Popover API prevent stacking context bleed?",
        a: "Both promote the element into the browser's top layer outside normal CSS stacking contexts, so no ancestor transform, overflow clip, or page z-index can paint above them.",
      },
    ],
    primaryKeyword: "z-index stacking context bug",
    secondaryKeywords: ["stacking context bleed", "visual regression testing", "covered control defect"],
  },
  {
    slug: "text-clipping",
    term: "Text Clipping",
    aka: ["cut-off defect", "hidden overflow clipping", "truncated control bug"],
    discipline: "design",
    pillar: "defects",
    summary:
      "Text clipping occurs when a box with overflow: hidden or overflow: clip slices off letters, numbers, or interactive buttons without an intentional ellipsis or scroll path, making content unreadable or unreachable. It commonly breaks buttons with fixed widths, localized labels, scaled containers, and compact dashboard cards.",
    whenToUse: [
      "Remove fixed widths and fixed heights from buttons, pills, and cards so wrapped or longer copy expands naturally instead of clipping.",
      "If single-line or multi-line truncation is intentional, declare text-overflow: ellipsis or -webkit-line-clamp explicitly and expose the full text via expansion or detail view.",
      "Test narrow phone views and long strings with vlint look to catch accidental clipping before shipping.",
    ],
    whenNotToUse: [
      "Do not flag deliberate text-overflow: ellipsis, -webkit-line-clamp, or visually hidden screen-reader-only utilities (.ui-sr-only) as defects.",
      "Do not hide clipped controls by reducing font size below readable minimums when wrapping or horizontal scrolling is the right layout.",
    ],
    anatomy: [
      { id: "clip-box", label: "Clipping Ancestor", role: "Parent with overflow: hidden or clip slicing descendants" },
      { id: "hidden-px", label: "Hidden Pixels", role: "Width or height of text or control cut off by the edge" },
      { id: "intent-flag", label: "Explicit Truncation", role: "text-overflow: ellipsis or line-clamp signaling intent" },
      { id: "fluid-fix", label: "Fluid Sizing", role: "min-height and wrapping replacing rigid box bounds" },
    ],
    confusedWith: [
      {
        slug: "overflow-clipping",
        difference: "Overflow clipping is the intentional CSS property behavior (overflow: clip / hidden); text clipping is the unintended defect where readable text or controls get sliced off.",
      },
      {
        slug: "line-clamp",
        difference: "Line clamp intentionally caps copy at N lines with a visible ellipsis, whereas text clipping abruptly chops characters mid-glyph.",
      },
      {
        slug: "flex-blowout",
        difference: "Flex blowout spills unclipped text past a box edge (vlint spill), whereas text clipping hides overflowing text inside an overflow: hidden box (vlint cut-off).",
      },
    ],
    agentPrompts: {
      vague: "The button label is getting cut off on the right.",
      precise:
        "Fix text clipping on the action button by removing the fixed width and overflow: hidden, allowing padding-inline and wrapping (or applying text-overflow: ellipsis only on non-action metadata rows) so vlint reports zero cut-off findings.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Text or a control is clipped by an overflow: hidden or clip ancestor",
        expectedSignal: "Zero cut-off findings; vlint measures drawn coordinates including CSS transforms while intentionally leaving alone ellipses, -webkit-line-clamp, scrollable edges, trailing pre-wrap spaces, and sr-only text.",
      },
    ],
    specimenKind: "defect-cut-off",
    tokensUsed: ["--paper", "--ink-dark", "--err", "--rule-on-light"],
    cssPrimitives: ["overflow: visible", "text-overflow: ellipsis", "-webkit-line-clamp", "min-height"],
    faq: [
      {
        q: "Does vlint report false alarms on intentional ellipses or skip links?",
        a: "No. vlint's cut-off check deliberately leaves alone elements with text-overflow other than clip, -webkit-line-clamp, items past a scrollable edge, trailing pre-wrap spaces, screen-reader-only clipped nodes like unfocused skip links, and text inside non-tabbable role=\"img\" graphics.",
      },
      {
        q: "How does vlint handle a button pushed mostly off a non-scrolling edge?",
        a: "A control pushed past a non-scrolling edge is reported as cut-off however few pixels still show, such as an icon button with only its trailing border left inside the box.",
      },
    ],
    primaryKeyword: "text clipping overflow hidden",
    secondaryKeywords: ["cut off text css bug", "ui audit", "visual testing"],
  },
  {
    slug: "cumulative-layout-shift",
    term: "Cumulative Layout Shift",
    aka: ["CLS", "layout shift", "content jump", "janky reflow"],
    discipline: "design",
    pillar: "defects",
    summary:
      "Cumulative Layout Shift (CLS) measures unexpected movement of visible page elements after initial paint, quantified as the product of impact fraction and distance fraction across session windows. Unsized images, late web fonts without fallback metrics, async banners, and unreserved skeletons cause users to lose their reading line or tap the wrong control.",
    whenToUse: [
      "Declare explicit width, height, or CSS aspect-ratio on every img, video, iframe, and embedded canvas so the browser reserves exact space before bytes arrive.",
      "Preload critical self-hosted WOFF2 fonts with font-display: swap and matched size-adjust fallback metrics to prevent heading reflow.",
      "Reserve fixed height for async banners, cookie notices, or skeleton loaders and animate state changes with compositor-only transform properties.",
    ],
    whenNotToUse: [
      "Do not count intentional user-initiated expansions within 500ms of a click or keypress (such as opening an accordion) as unexpected layout shift.",
      "Do not hide layout shifts with full-page blank splash screens that delay First Contentful Paint.",
    ],
    anatomy: [
      { id: "unsized-media", label: "Unsized Slot", role: "Image, embed, or async banner lacking reserved dimensions" },
      { id: "impact", label: "Impact Fraction", role: "Share of viewport area affected by shifted elements" },
      { id: "distance", label: "Distance Fraction", role: "Largest shift distance relative to viewport size" },
      { id: "reservation", label: "Reserved Geometry", role: "aspect-ratio, skeleton height, and font metric lock" },
    ],
    confusedWith: [
      {
        slug: "aspect-ratio",
        difference: "Aspect ratio is the CSS property used to reserve box proportions and prevent cumulative layout shift.",
      },
      {
        slug: "skeleton-loader",
        difference: "A skeleton loader prevents cumulative layout shift only when its placeholder dimensions match the final hydrated content.",
      },
      {
        slug: "compositor-properties",
        difference: "Animating layout properties like height or top triggers reflow, whereas compositor properties like transform move visuals without shifting document geometry.",
      },
    ],
    agentPrompts: {
      vague: "Stop the page from jumping around while it loads.",
      precise:
        "Eliminate cumulative layout shift (target CLS <= 0.1) by adding explicit width/height and CSS aspect-ratio to all images and embeds, preloading OpenMono Nerd WOFF2 with matched fallback metrics, and reserving fixed heights for async banners and skeleton slots.",
      verifyCmd: "vlint check hydrated-layout",
    },
    raRules: [
      {
        finding: "layout-shift",
        status: "planned",
        defectLabel: "Visible elements shift position after first paint during hydration or media load",
        expectedSignal: "Measured CLS stays at or below 0.1 across load and hydration states.",
      },
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Post-load bounding box check or vlint diff reports unexpected geometry jump",
        expectedSignal: "Primary headings and CTAs maintain identical y-coordinates before and after async data settles.",
      },
    ],
    specimenKind: "defect-cls",
    tokensUsed: ["--page", "--paper", "--warn", "--err"],
    cssPrimitives: ["aspect-ratio", "min-height", "font-display: swap", "contain-intrinsic-size"],
    faq: [
      {
        q: "What is a good Cumulative Layout Shift score?",
        a: "Core Web Vitals defines a good CLS score as 0.1 or less at the 75th percentile of page loads. Scores between 0.1 and 0.25 need improvement, and scores above 0.25 represent disruptive visual jumping.",
      },
      {
        q: "How can coding agents detect layout shifts during local UI refactors?",
        a: "Use explicit bounding-box assertions in vlint state expectations or compare pre- and post-hydration renders with vlint snap and vlint diff, which report in words which elements moved or resized.",
      },
    ],
    primaryKeyword: "layout shift",
    secondaryKeywords: ["cumulative layout shift cls", "core web vitals cls", "visual regression testing", "layout stability"],
  },
  {
    slug: "cramped-touch-target",
    term: "Cramped Touch Target",
    aka: ["small-target defect", "crowded tap targets", "tiny mobile button"],
    discipline: "design",
    pillar: "defects",
    summary:
      "A cramped touch target defect occurs on touch viewports when an interactive button, icon, or link is smaller than 24x24 CSS pixels and sits close enough to a neighboring control that a finger tap can trigger the wrong action. Dense icon toolbars, compact pagination, and inline tag close buttons are frequent offenders.",
    whenToUse: [
      "Increase button dimensions to at least 44x44px on coarse-pointer viewports, or expand clickable area with padding or hit-slop while maintaining at least 8px gap between neighbors.",
      "Wrap or collapse dense desktop action clusters into a DropdownMenu on phone breakpoints instead of shrinking buttons below 24px.",
      "Verify rendered touch target boxes and neighbor clearance with vlint look --at phone.",
    ],
    whenNotToUse: [
      "Do not inflate inline sentence links inside prose paragraphs; WCAG 2.5.8 and vlint both exempt inline text links inside running copy.",
      "Do not expand a button's hit box so aggressively that its invisible area overlaps a neighboring control's center.",
    ],
    anatomy: [
      { id: "small-box", label: "Undersized Control", role: "Interactive target measuring under 24x24px on touch view" },
      { id: "neighbor", label: "Crowded Neighbor", role: "Adjacent control within mis-tap proximity" },
      { id: "clearance", label: "Clearance Ring", role: "Minimum separation preventing accidental activation" },
      { id: "touch-fix", label: "Touch Sizing Fix", role: "44px touch box or overflow menu on phone widths" },
    ],
    confusedWith: [
      {
        slug: "touch-target-size",
        difference: "Touch target size is the accessibility sizing standard; cramped touch target is the defect when controls violate both minimum size and neighbor spacing.",
      },
      {
        slug: "hit-slop",
        difference: "Hit slop is a CSS technique for expanding a compact visual control's hit area to resolve a cramped touch target.",
      },
      {
        slug: "occluded-control",
        difference: "An occluded control is covered by another layer on top of it, whereas a cramped touch target is exposed but too small and close to a sibling.",
      },
    ],
    agentPrompts: {
      vague: "The toolbar icons on mobile are too tiny and close together.",
      precise:
        "Resolve cramped touch targets on phone viewports by sizing toolbar icon buttons to 44x44px (or at least 24x24px with >= 8px gap) under @media (pointer: coarse) and moving secondary actions into a DropdownMenu so vlint reports zero small-target findings.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Control on a touch view is smaller than 24px and another control sits close enough to hit by mistake",
        expectedSignal: "Zero small-target findings on touch views; vlint leaves alone isolated small controls with room around them and inline links inside a sentence.",
      },
    ],
    specimenKind: "defect-small-target",
    tokensUsed: ["--gutter", "--accent", "--err", "--rule-on-light"],
    cssPrimitives: ["min-width: 44px", "min-height: 44px", "gap: 8px", "@media (pointer: coarse)"],
    faq: [
      {
        q: "When does vlint leave a small control alone without firing small-target?",
        a: "vlint leaves alone any small control that has ample empty room around it, inline links inside running text, and off-screen controls on fixed layers (like hidden skip links) unless a scroller on that layer can bring them on screen.",
      },
      {
        q: "How does vlint measure a custom checkbox or label-wrapped input for small-target?",
        a: "A control's measured area includes what it holds, such as a transparent input laid over a larger label, while excluding screen-reader-only text, regions clipped by an inner box, and floating tooltips.",
      },
    ],
    primaryKeyword: "small touch target audit",
    secondaryKeywords: ["cramped tap targets mobile", "wcag target size defect", "ui audit"],
  },
  {
    slug: "uneven-gutter",
    term: "Uneven Gutter",
    aka: ["asymmetric vertical gutter", "doubled spacing bug", "lopsided band gap"],
    discipline: "design",
    pillar: "defects",
    summary:
      "An uneven gutter defect occurs when a compact framed bar such as a navigation strip, banner, or footer bar sits between two painted surfaces with noticeably unequal vertical gaps above and below it. It usually happens when a section's bottom margin fails to collapse against a flex or grid wrapper's top margin or padding.",
    whenToUse: [
      "Audit stacked bands, sticky bars, and framed footer strips so top and bottom gutters follow one spacing owner (typically parent flex or grid gap).",
      "Eliminate double-counted vertical spacing where an upper section adds margin-bottom while a lower flex or grid container also adds margin-top or padding-top.",
      "Verify stacked editorial sections with vlint look across desktop and phone views.",
    ],
    whenNotToUse: [
      "Do not force equal gutters where a bar intentionally sits flush (< 4px) against one edge or separates major chapters with wide (> 48px) section breaks.",
      "Do not adjust uneven gutters with arbitrary negative margins instead of removing the duplicate spacing rule.",
    ],
    anatomy: [
      { id: "framed-bar", label: "Framed Bar", role: "Compact horizontal bar 28px to 120px tall" },
      { id: "top-gap", label: "Upper Gutter", role: "Vertical gap between upper painted surface and bar" },
      { id: "bottom-gap", label: "Lower Gutter", role: "Vertical gap between bar and lower painted surface" },
      { id: "single-owner", label: "Single Gap Owner", role: "Parent gap: var(--gutter) replacing stacked margins" },
    ],
    confusedWith: [
      {
        slug: "edge-sliver",
        difference: "Uneven gutter flags unequal vertical gaps above and below a sandwiched bar, whereas edge sliver flags a thin stray gap below a full-bleed surface at the very bottom of the document.",
      },
      {
        slug: "fluid-spacing",
        difference: "Fluid spacing scales gutters proportionally across viewports; uneven gutter is the bug when two opposing gutters around the same bar become lopsided.",
      },
      {
        slug: "negative-space",
        difference: "Negative space is deliberate visual breathing room; uneven gutter is accidental spacing asymmetry caused by non-collapsing margins.",
      },
    ],
    agentPrompts: {
      vague: "The spacing above and below the footer bar looks lopsided.",
      precise:
        "Fix the uneven gutter around the framed bar by removing duplicate bottom margin on the upper section and top padding on the flex wrapper, letting the parent stack control vertical spacing with a single gap: var(--gutter) rule.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at desktop",
    },
    raRules: [
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Compact framed bar (28px to 120px tall) sits between painted surfaces with asymmetric vertical gutters",
        expectedSignal: "Zero uneven-gutter findings; vlint fires when gaps are 4px to 48px, differ by >= 4px and >= 1.35x ratio, and either stack spacing across a non-collapsing boundary or break an established rhythm of three or more gutters.",
      },
    ],
    specimenKind: "defect-uneven-gutter",
    tokensUsed: ["--gutter", "--page", "--dark", "--paper", "--err"],
    cssPrimitives: ["display: flex", "flex-direction: column", "gap: var(--gutter)", "margin-block: 0"],
    faq: [
      {
        q: "Why do vertical margins suddenly double inside Flexbox and CSS Grid layouts?",
        a: "In standard block flow, adjacent vertical margins collapse into the larger of the two. Inside Flexbox and CSS Grid containers, child margins never collapse with each other or with parent padding, so margin-bottom plus margin-top stack additively and create an uneven gutter.",
      },
      {
        q: "What thresholds keep vlint's uneven-gutter check from firing false alarms?",
        a: "vlint checks only compact framed bars (28px to 120px tall) between two painted surfaces with 4px to 48px gaps and no text inside either gap. It requires at least a 4px difference and 1.35x ratio plus evidence of dual-source spacing or a broken three-gutter stack rhythm.",
      },
    ],
    primaryKeyword: "uneven vertical spacing css",
    secondaryKeywords: ["margin collapse uneven gutter", "visual testing", "ui audit"],
  },
  {
    slug: "edge-sliver",
    term: "Edge Sliver",
    aka: ["bottom gap sliver", "body padding strip", "full-bleed trailing gap"],
    discipline: "design",
    pillar: "defects",
    summary:
      "An edge sliver defect occurs when a full-bleed surface at the bottom of a web page stops 2px to 32px short of the bottom document edge, exposing a thin unintended strip of body background underneath. It is most often caused by global body padding-bottom or trailing margin below a full-bleed footer stage.",
    whenToUse: [
      "Zero out body padding-bottom (for example with body:has(.full-bleed-stage) { padding-bottom: 0; }) whenever a page ends with a full-bleed dark or tinted canvas.",
      "Remove trailing margin-bottom on the final child inside a full-bleed section so the painted band meets the document bottom flush at 0px.",
      "Verify full-page renders with vlint look (without --in) so bottom edge slivers are caught across desktop and phone views.",
    ],
    whenNotToUse: [
      "Do not flag inset cards with intentional side gutters or pages that display visible footer text and wide breathing room beneath the last card.",
      "Do not hide an edge sliver by painting body the same dark color as one landing page if other routes expect a light --page canvas.",
    ],
    anatomy: [
      { id: "full-bleed", label: "Full-Bleed Band", role: "Bottom surface spanning 100% viewport width (>= 80px tall)" },
      { id: "sliver-gap", label: "Exposed Sliver", role: "2px to 32px strip of body background below the band" },
      { id: "stray-pad", label: "Stray Padding", role: "Global body padding-bottom or child margin-bottom" },
      { id: "flush-edge", label: "Flush Bottom Edge", role: "0px gap between full-bleed band and document edge" },
    ],
    confusedWith: [
      {
        slug: "uneven-gutter",
        difference: "Uneven gutter compares two gaps above and below a mid-page bar, whereas edge sliver detects a thin trailing strip beneath the final full-bleed surface at the document edge.",
      },
      {
        slug: "sticky-footer",
        difference: "Sticky footer layout pins footer chrome to the viewport bottom on short pages; edge sliver occurs when a bottom full-bleed footer stops a few pixels shy of the edge.",
      },
      {
        slug: "safe-area-inset",
        difference: "Safe area inset deliberately pads content above mobile home indicators inside the dark surface, rather than exposing bare body background outside it.",
      },
    ],
    agentPrompts: {
      vague: "There is a thin grey stripe showing under the bottom dark section.",
      precise:
        "Eliminate the bottom edge sliver by resetting body { padding-bottom: 0 } when the full-bleed footer stage is present (via body:has(...)) and zeroing trailing margins so the bottom band sits flush at 0px against the document edge.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at desktop",
    },
    raRules: [
      {
        finding: "edge-sliver",
        status: "enforced",
        defectLabel: "Full-bleed bottom surface stops 2px to 32px short of the document edge, exposing body background",
        expectedSignal: "Zero edge-sliver findings on full-page looks; vlint checks full-width bottom bands >= 80px tall with no text beneath them and ignores inset cards or flush bands.",
      },
    ],
    specimenKind: "defect-edge-sliver",
    tokensUsed: ["--page", "--black", "--gutter", "--err"],
    cssPrimitives: ["body:has(...)", "padding-bottom: 0", "margin-bottom: 0", "min-height: 100vh"],
    faq: [
      {
        q: "Why does vlint's edge-sliver check run only on full-page looks?",
        a: "edge-sliver measures the gap between the bottom-most full-bleed painted surface and the end of the document. Narrowing the look with vlint look --in inspects a subtree where document bottom edges do not apply.",
      },
      {
        q: "How does Vapor prevent edge slivers on full-bleed footer stages?",
        a: "Vapor's stylesheet pairs global body padding (--gutter) with a targeted body:has(.sl-footer-wrap[data-world]) { padding-bottom: 0; } rule so standard card pages keep a framed perimeter while full-bleed stages sit flush at the bottom edge.",
      },
    ],
    primaryKeyword: "bottom page gap css bug",
    secondaryKeywords: ["full-bleed edge sliver", "body padding-bottom strip", "visual regression testing"],
  },
  {
    slug: "occluded-control",
    term: "Occluded Control",
    aka: ["covered control defect", "blocked button bug", "intercepted click target"],
    discipline: "design",
    pillar: "defects",
    summary:
      "An occluded control defect occurs when another DOM element sits on top of a button, link, or input's center point, causing clicks or taps to land on the covering layer instead of the control. Common culprits include sticky headers, fixed cookie or chat bars, stray pointer-events overlays, and mis-layered decorative pseudo-elements.",
    whenToUse: [
      "Set pointer-events: none on purely decorative overlays, scanline veils, gradient fades, and non-interactive corner badges.",
      "Add scroll-margin-top (such as --anchor-offset) and bottom padding equal to any fixed bar height so scrolled controls stay unobstructed by sticky headers and fixed dock bars.",
      "Hit-test every interactive control across scroll positions using vlint look and vlint check.",
    ],
    whenNotToUse: [
      "Do not flag controls underneath an intentionally open modal dialog, floating popover, or expanded dropdown menu that exists specifically to cover the page.",
      "Do not work around an occluded control by forcing pointer-events: none on an interactive header; adjust layout spacing or z-index tiers instead.",
    ],
    anatomy: [
      { id: "target", label: "Target Control", role: "Interactive button, link, or input failing hit-test" },
      { id: "center-pt", label: "Center Hit Point", role: "Coordinates queried with document.elementFromPoint" },
      { id: "cover", label: "Covering Layer", role: "Fixed bar, decorative veil, or sibling intercepting clicks" },
      { id: "clearance", label: "Pointer Clearance", role: "pointer-events: none or scroll padding clearing the target" },
    ],
    confusedWith: [
      {
        slug: "stacking-context-bleed",
        difference: "Stacking context bleed is specifically a z-index layering leak; an occluded control can also be caused by a decorative overlay missing pointer-events: none or a fixed cookie bar overlapping a fixed chat button.",
      },
      {
        slug: "element-overlap",
        difference: "Element overlap flags same-layer text painting over text, whereas occluded control hit-tests interactive controls across all layers.",
      },
      {
        slug: "scroll-margin",
        difference: "Scroll margin is the CSS offset that stops sticky headers from occluding anchored controls after hash navigation.",
      },
    ],
    agentPrompts: {
      vague: "Users cannot click the submit button at the bottom of the page.",
      precise:
        "Fix the occluded control by setting pointer-events: none on decorative gradient overlays, adding bottom padding equal to the fixed dock height, and confirming a fixed chat trigger never collides with the cookie bar so vlint reports zero covered findings.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Another element sits over the center of a control so clicks land on that element instead",
        expectedSignal: "Zero covered findings; vlint scrolls in half-screen steps (up to 40 screens), hit-tests each control center, names the covering overlay as a whole, and leaves alone open modals, popovers, labels over inputs, and custom form inputs.",
      },
    ],
    specimenKind: "defect-covered",
    tokensUsed: ["--anchor-offset", "--err", "--dark", "--accent"],
    cssPrimitives: ["pointer-events: none", "scroll-margin-top", "padding-bottom", "z-index"],
    faq: [
      {
        q: "How does vlint detect a covered button mid-scroll without false positives?",
        a: "vlint scrolls through the page in half-screen steps up to 40 screens and checks which element the browser reports on top at the center of each visible control. It deliberately excludes labels over their own inputs, custom checkbox/radio/file/range inputs, nearly transparent controls, controls beneath open floating popups, and scrolled items that normal scrolling brings into view.",
      },
      {
        q: "Why does vlint still report a fixed button sitting behind a fixed cookie bar?",
        a: "Because both layers stay fixed during scrolling, scrolling the page can never move the fixed button away from the cookie bar. vlint detects that permanently blocked state and reports the covering bar as a whole.",
      },
    ],
    primaryKeyword: "button covered by sticky header",
    secondaryKeywords: ["occluded control hit test", "automated ui testing", "visual testing"],
  },
  {
    slug: "low-contrast-surface",
    term: "Low-Contrast Surface",
    aka: ["contrast defect", "WCAG AA contrast failure", "illegible text surface"],
    discipline: "design",
    pillar: "defects",
    summary:
      "A low-contrast surface defect happens when rendered foreground text fails WCAG 2.1 Level AA luminance contrast against the true painted pixels behind it: below 4.5:1 for normal text or below 3:1 for large text (24px regular or 18.66px bold). Gradients, translucent glass overlays, and muted tokens on dark or light surfaces frequently fail.",
    whenToUse: [
      "Pair semantic foreground and background tokens deliberately (--ink-dark on --paper or --page; --ink-light on --dark or --black; --accent-ink on --accent) and verify rendered ratios in both light and dark modes.",
      "Place an opaque scrim or dark gradient backdrop behind text laid over photography or animated canvases.",
      "Verify contrast from painted pixels with vlint look across default, dark, hover, and disabled-exempt states.",
    ],
    whenNotToUse: [
      "Do not assume white text passes contrast on an orange or amber brand accent; Vapor sets --accent-ink to #121212 on --accent (#e85d2a) specifically for AA legibility.",
      "Do not rely solely on static CSS color checkers, which cannot compute contrast over background images, CSS gradients, or alpha-blended overlays.",
    ],
    anatomy: [
      { id: "glyph-ink", label: "Foreground Ink", role: "Rendered glyph color sampled from the live page" },
      { id: "true-bg", label: "Painted Background", role: "Pixel backdrop revealed when glyphs are made transparent" },
      { id: "aa-floor", label: "WCAG AA Threshold", role: "4.5:1 normal text; 3:1 for 24px or 18.66px bold" },
      { id: "token-pair", label: "Verified Token Pair", role: "High-contrast surface and ink token combination" },
    ],
    confusedWith: [
      {
        slug: "wcag-contrast-ratio",
        difference: "WCAG contrast ratio is the mathematical luminance standard; low-contrast surface is the visual defect when painted pixels fall below that threshold.",
      },
      {
        slug: "dark-mode-inversion",
        difference: "Incomplete dark mode inversion is a common cause of low-contrast surfaces when dark ink remains on a newly darkened card.",
      },
      {
        slug: "glassmorphism",
        difference: "Translucent glassmorphism panels frequently create low-contrast surfaces when bright or busy imagery scrolls behind blurred text.",
      },
    ],
    agentPrompts: {
      vague: "The muted grey text on the card is hard to read.",
      precise:
        "Fix low-contrast text by switching secondary copy to --ink-dark-muted on --paper and --ink-light-muted on --dark, adding a dark scrim behind hero photo captions, and verifying every text line meets >= 4.5:1 painted WCAG AA contrast in vlint.",
      verifyCmd: "vlint check",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Text falls below WCAG AA ratio (4.5:1 normal, 3:1 large) against true painted background pixels",
        expectedSignal: "Zero contrast findings; vlint photographs the page twice (normal and with glyphs made transparent via a CSP-safe stylesheet) to measure exact pixel contrast over gradients, photos, overlays, and blends.",
      },
    ],
    specimenKind: "defect-contrast",
    tokensUsed: ["--ink-dark", "--ink-dark-muted", "--ink-light", "--ink-light-muted", "--accent", "--accent-ink"],
    cssPrimitives: ["color", "background-color", "backdrop-filter", "linear-gradient"],
    faq: [
      {
        q: "How does vlint measure contrast over gradients, photos, and translucent veils?",
        a: "vlint captures two screenshots of the rendered page: one normal and one with every text glyph made transparent by a stylesheet that bypasses Content-Security-Policy restrictions. Comparing the glyph color against the second image reveals the exact painted background pixels under every line of text.",
      },
      {
        q: "How does vlint report a single faint token reused across 40 elements?",
        a: "Each failing text element is counted in the exit status and --json output, while the printed terminal summary lists the first ten elements sharing the same color pair and counts the rest so one bad muted token never buries other findings.",
      },
    ],
    primaryKeyword: "wcag contrast ratio",
    secondaryKeywords: ["low contrast text audit", "painted pixel contrast", "ui audit"],
  },
  {
    slug: "off-center-alignment",
    term: "Off-Center Alignment",
    aka: ["off-center defect", "misaligned icon", "lopsided pill text"],
    discipline: "design",
    pillar: "defects",
    summary:
      "Off-center alignment is a vertical geometry defect where an inline icon sits visibly higher or lower than the middle of its companion text line, or where a compact single-line pill, badge, or button holds its text closer to the top or bottom border than the vertical center. Asymmetric line-height, mismatched font metrics, and baseline-aligned SVGs cause it.",
    whenToUse: [
      "Center icon-and-label rows using inline-flex with align-items: center and explicit icon line-height: 1 rather than default inline baseline alignment.",
      "Use symmetrical vertical padding on compact single-line pills, badges, and buttons, checking both font layout box and cap-height visual centering.",
      "Verify icon alignment and pill centering automatically with vlint look.",
    ],
    whenNotToUse: [
      "Do not force middle alignment on an icon intentionally pinned to the top line of a multi-line callout box.",
      "Do not override natural baseline sharing between two spans of ordinary prose at different font sizes, superscripts, or subscripts.",
    ],
    anatomy: [
      { id: "icon-box", label: "Icon / Glyph Box", role: "SVG or Nerd Font glyph positioned beside text" },
      { id: "text-mid", label: "Line Vertical Mid", role: "Font layout middle or cap-height optical center" },
      { id: "delta-px", label: "Vertical Drift", role: "Pixel offset between icon or text and box center" },
      { id: "flex-center", label: "Flex Centering", role: "inline-flex + align-items: center + symmetric padding" },
    ],
    confusedWith: [
      {
        slug: "optical-alignment",
        difference: "Optical alignment intentionally nudges glyphs by 1px to match cap height; off-center alignment is unintentional drift outside both layout-box and cap-height centering tolerances.",
      },
      {
        slug: "baseline-grid",
        difference: "Baseline grid aligns multi-line vertical text rhythm across columns, whereas off-center alignment concerns vertical centering inside a single inline row or compact badge.",
      },
      {
        slug: "uneven-gutter",
        difference: "Uneven gutter measures vertical gaps outside a bar between sections, while off-center alignment measures text or icon centering inside a single line or compact framed box.",
      },
    ],
    agentPrompts: {
      vague: "The icons next to the button labels look slightly shifted up.",
      precise:
        "Fix off-center alignment on buttons and badges by using display: inline-flex with align-items: center, setting icon display: block and line-height: 1, and balancing top and bottom padding so vlint reports zero off-center findings.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at desktop",
    },
    raRules: [
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Icon sits high or low beside text, or single-line framed box holds text off vertical center",
        expectedSignal: "Zero off-center findings; vlint accepts both font-box and cap-height optical centering, measures painted icon-font glyphs, and leaves alone wrapped multi-line rows, shared baselines, superscripts, and deliberate vertical-align.",
      },
    ],
    specimenKind: "defect-off-center",
    tokensUsed: ["--font-mono", "--radius", "--accent", "--err"],
    cssPrimitives: ["display: inline-flex", "align-items: center", "line-height: 1", "padding-block"],
    faq: [
      {
        q: "Does vlint's off-center rule accept optical alignment as well as flex centering?",
        a: "Yes. vlint accepts both the font's layout box middle and the capital letters' optical middle above the baseline, so both standard flex centering and cap-height optical nudges pass without false alarms.",
      },
      {
        q: "Which boxes does vlint evaluate for single-line vertical centering?",
        a: "Single-line box centering applies strictly to compact closed boxes (elements with a painted background or both top and bottom borders) holding one horizontal line of text. Underlined headings, tables, lists, and multi-line cards are left alone.",
      },
    ],
    primaryKeyword: "icon vertical alignment css",
    secondaryKeywords: ["off-center icon text bug", "optical alignment defect", "visual testing"],
  },
  {
    slug: "missing-accessible-name",
    term: "Missing Accessible Name",
    aka: ["no-name defect", "unlabeled icon button", "missing alt attribute"],
    discipline: "design",
    pillar: "defects",
    summary:
      "A missing accessible name defect occurs when an interactive button, link, or form input exposes no readable label to assistive technology, or when a content image lacks an alt attribute. Screen readers announce unlabeled controls merely as button or link, leaving keyboard and non-visual users guessing what activation will do.",
    whenToUse: [
      "Give every icon-only button an explicit aria-label, aria-labelledby, or .ui-sr-only text span describing its action (for example Close dialog or Copy command).",
      "Give every content img an informative alt description, and mark purely decorative icons or illustrations with alt=\"\" or aria-hidden=\"true\".",
      "Remove hidden or decorative controls inside aria-hidden=\"true\" from the Tab order using tabindex=\"-1\" so keyboard users never land on silent controls.",
    ],
    whenNotToUse: [
      "Do not stuff redundant alt text onto decorative dividers, background patterns, or icons paired beside visible button text; use alt=\"\" or aria-hidden=\"true\" instead.",
      "Do not rely on the HTML title attribute as the sole accessible name, because touch devices and many screen readers ignore or delay title tooltips.",
    ],
    anatomy: [
      { id: "control", label: "Unlabeled Control", role: "Icon button, link, input, or content img missing name" },
      { id: "acc-tree", label: "Accessibility Tree", role: "Computed name string exposed to screen readers" },
      { id: "label-src", label: "Name Source", role: "Visible text, <label>, aria-label, or alt attribute" },
      { id: "decor-flag", label: "Decorative Exemption", role: "alt=\"\", role=presentation, or aria-hidden + tabindex=-1" },
    ],
    confusedWith: [
      {
        slug: "affordance",
        difference: "Affordance is the interactive capability of a control; missing accessible name means that capability is invisible in the accessibility tree.",
      },
      {
        slug: "signifier",
        difference: "An icon glyph may act as a visual signifier for sighted users while still failing as a missing accessible name for screen-reader users.",
      },
      {
        slug: "keyboard-navigation",
        difference: "Keyboard navigation makes a control reachable via Tab; accessible naming announces what the focused control does.",
      },
    ],
    agentPrompts: {
      vague: "Fix the accessibility labels on the header icon buttons and images.",
      precise:
        "Eliminate every missing accessible name by adding descriptive aria-label attributes to icon-only buttons, pairing all form inputs with <label>, setting alt=\"\" on decorative graphics, and adding tabindex=-1 to any focusable child inside aria-hidden=true.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at desktop",
    },
    raRules: [
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Interactive control has no accessible name, or an image has no alt attribute",
        expectedSignal: "Zero no-name findings; vlint exempts decorative images (alt=\"\", role=presentation, aria-hidden), untabbable hidden controls, and shadow-root controls while flagging tabbable controls inside aria-hidden=true.",
      },
    ],
    specimenKind: "defect-no-name",
    tokensUsed: ["--err", "--ink-dark", "--ink-light", "--accent"],
    cssPrimitives: [".ui-sr-only", "[aria-label]", "[aria-labelledby]", "[alt]"],
    faq: [
      {
        q: "How should decorative images and icons be marked so vlint's no-name rule stays quiet?",
        a: "Set alt=\"\" on decorative img elements and aria-hidden=\"true\" (or role=\"presentation\") on decorative inline SVGs or icon glyphs paired with visible button text. vlint recognizes all three as intentional decoration.",
      },
      {
        q: "Why does vlint flag a link inside aria-hidden=\"true\" if it is still tabbable?",
        a: "aria-hidden=\"true\" hides the node from the accessibility tree without removing it from keyboard Tab order. A keyboard screen-reader user still lands on it and hears nothing. Adding tabindex=\"-1\" or using inert fixes both.",
      },
    ],
    primaryKeyword: "missing accessible name",
    secondaryKeywords: ["icon button aria-label bug", "missing alt text audit", "automated ui testing"],
  },
  {
    slug: "stretched-image",
    term: "Stretched Image",
    aka: ["image distortion defect", "aspect-ratio warp", "broken image finding"],
    discipline: "design",
    pillar: "defects",
    summary:
      "A stretched image defect occurs when a raster image is forced into a rendered box whose aspect ratio differs noticeably from its intrinsic naturalWidth/naturalHeight under default object-fit: fill, distorting faces, screenshots, or product marks, or when an img fails to load entirely and renders with zero natural dimensions.",
    whenToUse: [
      "Pair explicit container aspect-ratio or fixed dimensions with object-fit: cover (for photos and avatars) or object-fit: contain (for diagrams and screenshots).",
      "Match img width and height attributes to the source image's intrinsic aspect ratio and set height: auto when width scales fluidly.",
      "Verify every image loads and maintains its natural aspect ratio across desktop and mobile breakpoints with vlint check.",
    ],
    whenNotToUse: [
      "Do not use object-fit: cover on technical diagrams, UI screenshots, or logos where cropping edges destroys labels; use object-fit: contain instead.",
      "Do not test tiny decorative spacers or SVGs under the raster stretching rule; vlint intentionally exempts SVGs and images under 24px.",
    ],
    anatomy: [
      { id: "intrinsic", label: "Intrinsic Ratio", role: "Source naturalWidth divided by naturalHeight" },
      { id: "rendered", label: "Rendered Ratio", role: "Layout box width divided by height on screen" },
      { id: "drift", label: "8% Distortion Gate", role: "Threshold where object-fit: fill triggers vlint image" },
      { id: "fit-rule", label: "Object-Fit Fix", role: "object-fit: cover or contain preserving proportions" },
    ],
    confusedWith: [
      {
        slug: "aspect-ratio",
        difference: "Aspect ratio is the CSS property that locks container geometry; stretched image happens when an image fills a mismatched aspect-ratio box without object-fit: cover or contain.",
      },
      {
        slug: "cumulative-layout-shift",
        difference: "Omitting dimensions causes cumulative layout shift during load, whereas forcing mismatched dimensions with object-fit: fill causes a stretched image.",
      },
      {
        slug: "avatar",
        difference: "Avatar components crop user portraits into squares or circles and must set object-fit: cover to avoid stretched images.",
      },
    ],
    agentPrompts: {
      vague: "The avatar and preview photos look squished on mobile.",
      precise:
        "Fix stretched images by applying object-fit: cover on avatar and hero thumbnails, object-fit: contain on product screenshots, and matching container aspect-ratio to natural dimensions so vlint reports zero image findings.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "image",
        status: "enforced",
        defectLabel: "Image failed to load or renders > 8% off its natural aspect ratio with object-fit: fill",
        expectedSignal: "Zero image findings; vlint catches broken image loads and raster stretching over 8% under object-fit: fill while exempting SVGs and images smaller than 24px.",
      },
    ],
    specimenKind: "defect-image",
    tokensUsed: ["--radius", "--rule-on-light", "--err"],
    cssPrimitives: ["object-fit: cover", "object-fit: contain", "aspect-ratio", "height: auto"],
    faq: [
      {
        q: "How much aspect-ratio distortion triggers vlint's image finding?",
        a: "vlint reports an image finding when an image fails to load or when a raster image at least 24px wide renders with an aspect ratio more than 8% off from its natural dimensions while using object-fit: fill.",
      },
      {
        q: "When should you pick object-fit: cover versus object-fit: contain?",
        a: "Use object-fit: cover for portraits, avatars, and editorial photography where uniform grid framing matters and slight edge cropping is acceptable. Use object-fit: contain for screenshots, charts, and logos where cropping loses meaning.",
      },
    ],
    primaryKeyword: "stretched image aspect ratio",
    secondaryKeywords: ["object-fit fill distortion", "broken image visual audit", "visual regression testing"],
  },
  {
    slug: "broken-combobox-popup",
    term: "Broken Combobox Popup",
    aka: ["combobox defect", "detached listbox popup", "stale aria-activedescendant"],
    discipline: "design",
    pillar: "defects",
    summary:
      "A broken combobox popup defect happens when an expanded combobox (aria-expanded=\"true\") references a missing or inaccessible listbox via aria-controls or aria-owns, or points aria-activedescendant to an option outside the popup or hidden from assistive technology. Portalled menus and filtered lists frequently break this linkage after typing.",
    whenToUse: [
      "Keep aria-controls pointing to the mounted listbox ID whenever aria-expanded=\"true\", including when the popup renders through a React portal.",
      "Recompute or remove aria-activedescendant on every filter keystroke so it never points to an unmounted or aria-hidden option.",
      "Add a vlint state that types a query and presses ArrowDown so keyboard selection after filtering is verified on every build.",
    ],
    whenNotToUse: [
      "Do not force a fake highlighted option when filter results are empty; an expanded combobox with zero matching rows or no highlighted option is valid when the popup itself stays accessible.",
      "Do not hide the portalled listbox container under an inert or aria-hidden ancestor while the input remains open.",
    ],
    anatomy: [
      { id: "input", label: "Combobox Input", role: "role=combobox with aria-expanded and aria-controls" },
      { id: "popup", label: "Linked Listbox", role: "Accessible role=listbox reached via aria-controls or aria-owns" },
      { id: "active-opt", label: "Active Option", role: "role=option matching aria-activedescendant inside popup" },
      { id: "filter-sync", label: "Filter Sync", role: "Updates active option ID immediately as queries filter rows" },
    ],
    confusedWith: [
      {
        slug: "combobox",
        difference: "Combobox is the interactive autocomplete widget pattern; broken combobox popup is the accessibility and keyboard defect caught by vlint's combobox finding.",
      },
      {
        slug: "command-palette",
        difference: "Command palettes embed a combobox pattern inside a modal and fail the exact same popup and active-option invariants if filtering leaves a stale option ID.",
      },
      {
        slug: "dropdown-menu",
        difference: "A dropdown menu opens an action menu with roving focus rather than a text-filtered listbox wired with aria-activedescendant.",
      },
    ],
    agentPrompts: {
      vague: "The autocomplete dropdown breaks keyboard selection after typing.",
      precise:
        "Fix the broken combobox popup by wiring aria-controls to the portalled role=listbox ID whenever aria-expanded=true, keeping the popup outside aria-hidden containers, and resetting aria-activedescendant to a visible matching option (or removing it on empty results) on every filter update.",
      verifyCmd: "vlint check combobox-filtered",
    },
    raRules: [
      {
        finding: "combobox",
        status: "enforced",
        defectLabel: "Expanded listbox picker references a missing popup or an active option outside the accessible popup",
        expectedSignal: "Zero combobox findings; vlint follows portalled lists and aria-owns groups, permits empty results or no active option, and validates highlighted option membership after typing and ArrowDown.",
      },
    ],
    specimenKind: "defect-combobox",
    uiComponent: "CommandMenu",
    tokensUsed: ["--dark", "--ink-light", "--accent", "--err", "--rule-on-dark"],
    cssPrimitives: ["role=\"combobox\"", "role=\"listbox\"", "aria-controls", "aria-activedescendant"],
    faq: [
      {
        q: "How should you test a combobox popup in vlint after filtering?",
        a: "Define a named state in vlint.config.ts with steps that focus the combobox, type a filter string, and press ArrowDown while leaving the list open. vlint checks that the expanded picker resolves to an accessible popup and that the highlighted option belongs to it.",
      },
      {
        q: "Does vlint support portalled combobox popups rendered at document.body?",
        a: "Yes. vlint's combobox check follows portalled lists and option groups linked through aria-controls or aria-owns, flagging a finding only when the popup is missing, hidden from assistive tech, or disconnected from the highlighted option.",
      },
    ],
    primaryKeyword: "broken combobox aria-controls",
    secondaryKeywords: ["aria-activedescendant bug", "combobox popup accessibility", "automated ui testing"],
  },
];
