// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";

export const DESIGN_SURFACE_TERMS: readonly VocabTerm[] = [
  {
    slug: "design-tokens",
    term: "Design Tokens",
    aka: ["CSS custom properties", "semantic style variables", "foundation tokens"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Design tokens are named, platform-agnostic variables storing color, typography, spacing, border radius, and elevation decisions as a single source of truth. Separating primitive values from semantic role tokens such as `--paper`, `--dark`, `--ink-dark`, `--accent`, `--radius`, and `--font-mono` lets entire themes update without editing component CSS.",
    whenToUse: [
      "Defining shared surface, ink, rule, accent, radius, and typography values in one root stylesheet such as `vapor-foundation.css`.",
      "Supporting light, dark, and high-contrast themes by remapping semantic tokens at a container boundary instead of duplicating component rules.",
      "Giving coding agents an explicit allowlist of variables so generated components match existing surfaces instead of inventing arbitrary hex codes.",
    ],
    whenNotToUse: [
      "Encoding layout structure such as grid template columns or one-off SVG path coordinates as global root tokens.",
      "Creating hundreds of unmapped raw palette aliases that bypass semantic intent and still force manual dark-mode overrides.",
    ],
    anatomy: [
      { id: "primitive", label: "Primitive scale", role: "Raw palette values and base measures defined once in a foundation sheet." },
      { id: "semantic", label: "Semantic role", role: "Intent-named tokens like --paper, --ink-dark, --rule-on-light, and --accent." },
      { id: "component", label: "Component alias", role: "Optional local override falling back to semantic tokens via var(--x, fallback)." },
      { id: "scope", label: "Theme scope", role: "Root or data-theme selector switching token mappings for light and dark surfaces." },
    ],
    confusedWith: [
      {
        slug: "color-semantic-roles",
        difference: "Color semantic roles are the color-specific subset of tokens mapping intent like error or surface ink; design tokens encompass spacing, radii, typography, and motion variables too.",
      },
      {
        slug: "surface-hierarchy",
        difference: "Surface hierarchy is the stepped visual layering of canvas, cards, and panels; design tokens are the CSS custom properties that encode those steps.",
      },
      {
        slug: "dark-mode-inversion",
        difference: "Dark-mode inversion is the luminance remapping strategy across themes; design tokens are the mechanism that carries those theme values into components.",
      },
    ],
    agentPrompts: {
      vague: "Use our site colors and fonts on this new panel.",
      precise:
        "Style the panel strictly with foundation tokens from vapor-foundation.css: background var(--paper), ink var(--ink-dark), muted copy var(--ink-dark-muted), border 1px solid var(--rule-on-light), radius var(--radius), and typography var(--font-mono) with zero hardcoded hex colors.",
      verifyCmd: "vlint look http://localhost:5173/vocab/design-tokens --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Hardcoded hex or mismatched token pair drops painted contrast below 4.5:1",
        expectedSignal: "Every semantic ink-on-surface pair passes WCAG AA painted contrast across light and dark views.",
      },
      {
        finding: "document",
        status: "enforced",
        defectLabel: "Missing foundation stylesheet leaves unstyled fallback system values",
        expectedSignal: "Document loads foundation CSS custom properties with zero unresolved layout collapse.",
      },
    ],
    specimenKind: "surface-tokens",
    tokensUsed: ["--paper", "--dark", "--ink-dark", "--ink-light", "--accent", "--rule-on-light", "--radius", "--font-mono"],
    cssPrimitives: [":root", "var(--paper)", "var(--ink-dark)", "@property", "data-theme"],
    faq: [
      {
        q: "How many token tiers does a web design system need?",
        a: "Two tiers suffice for most codebases: a compact foundation sheet of semantic tokens (`--paper`, `--dark`, `--ink-dark`, `--accent`, `--rule-on-light`) plus optional component-scoped custom properties only where an element needs local theming.",
      },
      {
        q: "Why should agents reference tokens instead of hex literals?",
        a: "Hex literals scatter duplicated color decisions across files and break dark themes silently. Semantic tokens enforce theme parity and make contrast audits central.",
      },
    ],
    primaryKeyword: "design tokens CSS custom properties",
    secondaryKeywords: ["semantic design tokens", "CSS variables design system", "vapor-foundation.css tokens"],
  },
  {
    slug: "optical-alignment",
    term: "Optical Alignment",
    aka: ["visual balance", "perceptual centering", "centroid alignment"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Optical alignment adjusts geometric bounding boxes by 1 to 3 pixels so asymmetric shapes, curved letterforms, and icons appear centered to the human eye. Examples include nudging a play triangle right toward its visual centroid, aligning icon baselines with cap height, and overhanging round bowls slightly past flat margins.",
    whenToUse: [
      "Centering right-pointing play triangles or directional chevrons inside circular or square buttons by shifting them 1px to 2px right.",
      "Aligning inline monochrome icons with monospace or sans-serif text cap height rather than raw font em-box midlines.",
      "Compensating for asymmetric padding inside pill buttons that contain text on one side and a compact icon on the other.",
    ],
    whenNotToUse: [
      "Fixing broken flex or grid alignment bugs caused by stray margins, trailing whitespace, or asymmetric padding; repair the layout container first.",
      "Applying arbitrary pixel offsets to symmetric rectangles, checkboxes, or tabular columns that already share centered visual weight.",
    ],
    anatomy: [
      { id: "bbox", label: "Geometric box", role: "Raw CSS bounding rectangle measured by layout engines from outer vertices." },
      { id: "centroid", label: "Visual centroid", role: "Center of mass where the human eye perceives the shape's weight." },
      { id: "nudge", label: "Optical offset", role: "Subtle 1px to 2px translate or asymmetric padding correcting visual drift." },
      { id: "baseline", label: "Cap-height axis", role: "Shared horizontal centerline pairing icons with uppercase or x-height glyphs." },
    ],
    confusedWith: [
      {
        slug: "off-center-alignment",
        difference: "Off-center alignment is an unintentional layout defect caught by vlint; optical alignment is a deliberate 1px to 2px perceptual correction on asymmetric shapes like triangles.",
      },
      {
        slug: "baseline-grid",
        difference: "Baseline grid locks vertical line rhythm across columns; optical alignment corrects per-glyph and per-icon perceptual weight discrepancies.",
      },
      {
        slug: "tracking-and-leading",
        difference: "Tracking and leading adjust character spacing and line height in text blocks; optical alignment balances shapes, icons, and margins relative to containers.",
      },
    ],
    agentPrompts: {
      vague: "The play button icon and label look slightly crooked.",
      precise:
        "Shift the play SVG polygon 1.5px right along the X axis to match its visual centroid inside the 44px circular button, and give the icon-plus-label button 12px leading padding and 16px trailing padding.",
      verifyCmd: "vlint look http://localhost:5173/vocab/optical-alignment --at desktop",
    },
    raRules: [
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Unintentional asymmetric padding pushes symmetric text off container center",
        expectedSignal: "Symmetric controls pass exact centering checks while intentional triangle offsets stay inside the icon SVG viewBox.",
      },
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Negative optical margin causes icon glyph to touch adjacent text",
        expectedSignal: "Icon and label maintain explicit gap spacing with zero bounding-box collision.",
      },
    ],
    specimenKind: "optical-alignment",
    tokensUsed: ["--paper", "--dark", "--ink-dark", "--accent", "--font-mono"],
    cssPrimitives: ["align-items: center", "vertical-align", "transform: translateX()", "viewBox"],
    faq: [
      {
        q: "Why does a mathematically centered play triangle look pushed to the left?",
        a: "An equilateral triangle puts two-thirds of its surface area on the vertical left base and tapers to a thin point on the right. Centering its bounding box leaves visual mass to the left of the circle's center.",
      },
      {
        q: "Should optical nudges go in CSS margins or inside the SVG viewBox?",
        a: "Baking the 1px centroid shift inside the icon's SVG viewBox keeps the DOM bounding box geometrically centered, avoiding false off-center alarms in automated layout linters.",
      },
    ],
    primaryKeyword: "optical alignment UI design engineering",
    secondaryKeywords: ["play button triangle optical centering", "icon text baseline alignment", "visual centroid UI"],
  },
  {
    slug: "tabular-numerals",
    term: "Tabular Numerals",
    aka: ["tabular-nums", "monospaced figures", "lining tabular figures"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Tabular numerals (`font-variant-numeric: tabular-nums`) render every digit from 0 through 9 with identical horizontal advance width so vertically stacked numbers align column-by-column and live counters never jitter sideways when digits change. They are mandatory for timers, prices, telemetry readouts, and numeric data tables.",
    whenToUse: [
      "Any numeric column in a data table, invoice, pricing matrix, or benchmark comparison.",
      "Live-updating counters, timers, progress percentages, and scrubbers where proportional digits cause horizontal layout jitter.",
      "Proportional sans-serif UI surfaces that need crisp numeric alignment without switching the whole sentence to a monospace font.",
    ],
    whenNotToUse: [
      "Running narrative prose containing standalone dates or years where wide figure spacing around the digit 1 creates awkward gaps.",
      "Faces that already inherit fixed-width glyph advances everywhere, though declaring tabular-nums remains a safe defensive rule if fallbacks load.",
    ],
    anatomy: [
      { id: "advance", label: "Fixed advance width", role: "Uniform character cell width shared by narrow digits like 1 and wide digits like 8." },
      { id: "opentype", label: "OpenType tnum tag", role: "Font feature activated by font-variant-numeric: tabular-nums." },
      { id: "alignment", label: "Right alignment", role: "text-align: right pairing decimal points and least-significant digits vertically." },
      { id: "slashed-zero", label: "Slashed zero option", role: "Optional slashed-zero feature distinguishing 0 from capital O in IDs." },
    ],
    confusedWith: [
      {
        slug: "monospace-rhythm",
        difference: "Monospace rhythm applies fixed width to every letter, punctuation mark, and digit across a typeface; tabular numerals fix advance width on digits only inside proportional fonts.",
      },
      {
        slug: "data-table",
        difference: "Data table is the structured grid component; tabular numerals are the typographic OpenType rule required inside its numeric cells.",
      },
      {
        slug: "cumulative-layout-shift",
        difference: "Cumulative Layout Shift measures whole-element layout jumps; proportional digits in ticking timers cause localized horizontal jitter that tabular-nums eliminates.",
      },
    ],
    agentPrompts: {
      vague: "Stop the latency numbers and table columns from jumping around.",
      precise:
        "Apply font-variant-numeric: tabular-nums and text-align: right to every numeric table cell, timer readout, and metric badge, paired with a min-width in ch units so live updates never shift adjacent labels.",
      verifyCmd: "vlint look http://localhost:5173/vocab/tabular-numerals --at desktop",
    },
    raRules: [
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Numeric metric overflows narrow column when digit count grows",
        expectedSignal: "Tabular numeric cells reserve adequate ch width and never clip or spill past column borders.",
      },
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Timer width fluctuates between tick updates",
        expectedSignal: "Bounding box width of a ticking counter stays constant across digit transitions from 1 to 8.",
      },
    ],
    specimenKind: "tabular-numerals",
    tokensUsed: ["--font-mono", "--ink-dark", "--paper", "--rule-on-light"],
    cssPrimitives: ["font-variant-numeric: tabular-nums", "font-feature-settings: 'tnum' 1", "text-align: right", "ch"],
    faq: [
      {
        q: "Why should numeric table cells use both tabular-nums and text-align: right?",
        a: "Tabular numerals make each digit the same width, while right alignment stacks ones, tens, hundreds, and decimal places vertically so readers compare magnitudes at a glance.",
      },
      {
        q: "Does every web font support font-variant-numeric: tabular-nums?",
        a: "No. The font file must include the OpenType `tnum` table. System UI fonts and monospace faces such as OpenMono Nerd guarantee fixed digit width automatically.",
      },
    ],
    primaryKeyword: "font-variant-numeric tabular-nums CSS",
    secondaryKeywords: ["tabular numerals UI tables", "stop counter jitter CSS", "OpenType tnum"],
  },
  {
    slug: "text-wrap-balance",
    term: "text-wrap: balance",
    aka: ["balanced headlines", "rag balancing", "CSS text-wrap: pretty"],
    discipline: "design",
    pillar: "surface",
    summary:
      "The CSS `text-wrap: balance` declaration instructs the browser's line-breaking algorithm to distribute words evenly across lines inside short text blocks, eliminating single-word orphans on headlines, card titles, and dialog prompts. For longer paragraphs, `text-wrap: pretty` avoids orphan words on the final line without equalizing every line.",
    whenToUse: [
      "Page H1 headings, modal titles, empty-state descriptions, and card titles spanning 2 to 4 lines.",
      "Centered marketing headlines and tooltips where a lonely dangling word makes alignment look broken.",
      "Pairing `text-wrap: balance` on headings with `text-wrap: pretty` on body paragraphs.",
    ],
    whenNotToUse: [
      "Long body copy exceeding 6 lines, because Chromium skips `text-wrap: balance` above 6 wrapped lines for performance and equalizing long prose hurts left-edge scanning.",
      "Elements whose layout width depends tightly on shrink-wrapped intrinsic width without an explicit max-width, since balancing does not shrink the box width.",
    ],
    anatomy: [
      { id: "block", label: "Short heading block", role: "Container up to 6 wrapped lines with a constrained inline-size or max-width." },
      { id: "balancer", label: "Line balancer", role: "Browser layout pass minimizing line-length variance across wrapped rows." },
      { id: "pretty", label: "Body pretty rule", role: "Companion text-wrap: pretty rule preventing orphans on longer paragraphs." },
      { id: "fallback", label: "Progressive fallback", role: "Older engines fall back to standard greedy wrapping with zero layout breakage." },
    ],
    confusedWith: [
      {
        slug: "line-clamp",
        difference: "Line clamp truncates overflow text after N lines with an ellipsis; text-wrap: balance keeps every word visible while evening out line widths.",
      },
      {
        slug: "tracking-and-leading",
        difference: "Tracking and leading modify letter spacing and line height; text-wrap: balance changes where soft line breaks occur without altering glyph spacing.",
      },
      {
        slug: "flex-truncation",
        difference: "Flex truncation clips single-line overflow inside flex rows; text-wrap: balance manages multi-line break distribution in headings and captions.",
      },
    ],
    agentPrompts: {
      vague: "Fix the awkward single word dangling on the second line of the heading.",
      precise:
        "Add text-wrap: balance and max-width: 24ch to the hero H1 and card headings, and apply text-wrap: pretty to body paragraphs instead of inserting manual <br> tags.",
      verifyCmd: "vlint look http://localhost:5173/vocab/text-wrap-balance --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Manual <br> tags or fixed heights clip balanced headings on narrow mobile viewports",
        expectedSignal: "Balanced headings wrap across 2 to 4 lines without overflowing container height or horizontal bounds.",
      },
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Unbreakable long token inside balanced heading forces horizontal scroll",
        expectedSignal: "Pair text-wrap: balance with overflow-wrap: break-word so long identifiers never widen the page.",
      },
    ],
    specimenKind: "text-wrap",
    tokensUsed: ["--font-mono", "--ink-dark", "--ink-light", "--paper"],
    cssPrimitives: ["text-wrap: balance", "text-wrap: pretty", "overflow-wrap: break-word", "max-inline-size"],
    faq: [
      {
        q: "Does text-wrap: balance shrink the CSS box width of a heading?",
        a: "No. The element keeps its full computed inline width; only the line breaks inside that box shift so lines carry even character counts. Keep backgrounds and borders aware that trailing empty space remains inside the box.",
      },
      {
        q: "Why replace manual <br> tags with text-wrap: balance?",
        a: "Hardcoded `<br>` breaks look acceptable at one viewport width and create jagged two-word lines at mobile or tablet widths. CSS `text-wrap: balance` adapts automatically across every container width.",
      },
    ],
    primaryKeyword: "CSS text-wrap balance vs pretty",
    secondaryKeywords: ["prevent orphan words CSS", "balanced headlines CSS", "text-wrap balance 6 line limit"],
  },
  {
    slug: "hairline-border",
    term: "Hairline Border",
    aka: ["1px translucent rule", "subtle divider", "alpha stroke"],
    discipline: "design",
    pillar: "surface",
    summary:
      "A hairline border is a crisp 1px (or physical 1-device-pixel) translucent stroke using low-opacity foreground ink such as `--rule-on-light` (`rgba(20, 20, 20, 0.14)`) or `--rule-on-dark` (`rgba(242, 242, 240, 0.14)`) to define edges and grid divisions. Alpha-blended rules adapt across tonal surface tiers without turning chalky or muddy like opaque gray hex borders.",
    whenToUse: [
      "Separating bento tiles, table rows, headers, and inset cards on `--paper`, `--light`, or `--dark` surfaces.",
      "Defining card silhouettes in dark mode where drop shadows vanish against `--black` (`#121212`) backgrounds.",
      "Rendering subtle structural guide lines using `--guide-on-light` (`rgba(20, 20, 20, 0.045)`) or `--guide-on-dark` (`rgba(242, 242, 240, 0.04)`).",
    ],
    whenNotToUse: [
      "Interactive form inputs or focus indicators that must meet WCAG 3:1 non-text UI contrast; hairline alpha rules at 14% opacity are decorative dividers, not accessible control boundaries.",
      "Double-stacking adjacent borders between sibling cards without collapsing them, which creates accidental 2px seams.",
    ],
    anatomy: [
      { id: "stroke", label: "Alpha stroke", role: "1px border drawn with foreground ink at 10% to 18% alpha." },
      { id: "guide", label: "Faint guide", role: "Ultra-subtle 4% alpha rule (--guide-on-light) for technical grid lines." },
      { id: "collapse", label: "Shared seam", role: "Single-sided border or 1px grid gap preventing doubled 2px intersections." },
      { id: "interactive-upgrade", label: "Interactive border", role: "Higher-contrast stroke (>= 3:1) applied on inputs and active states." },
    ],
    confusedWith: [
      {
        slug: "elevation-and-shadow",
        difference: "Elevation uses layered drop shadows to imply vertical Z-height; hairline borders separate adjacent or nested planes crisply without simulating depth.",
      },
      {
        slug: "focus-ring",
        difference: "Hairline borders are low-contrast structural seams; focus rings must stand out at >= 3:1 contrast outside interactive controls.",
      },
      {
        slug: "surface-hierarchy",
        difference: "Surface hierarchy separates regions via background luminance steps; hairline borders reinforce those edges crisply when tonal steps are subtle.",
      },
    ],
    agentPrompts: {
      vague: "Give the cards a subtle border.",
      precise:
        "Use 1px solid var(--rule-on-light) on light surfaces and 1px solid var(--rule-on-dark) on dark surfaces rather than opaque gray hex borders, and upgrade text input borders to meet 3:1 WCAG non-text contrast.",
      verifyCmd: "vlint look http://localhost:5173/vocab/hairline-border --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "14% alpha hairline used as sole boundary of an interactive form input",
        expectedSignal: "Decorative card dividers stay subtle while interactive controls meet 3:1 non-text boundary contrast or tonal fill separation.",
      },
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Mixed 1px and doubled 2px borders create uneven seams between grid cards",
        expectedSignal: "Sibling cards share consistent gutter width and single-stroke border alignment.",
      },
    ],
    specimenKind: "hairline-border",
    tokensUsed: ["--rule-on-light", "--rule-on-dark", "--guide-on-light", "--guide-on-dark", "--paper", "--dark"],
    cssPrimitives: ["border: 1px solid var(--rule-on-light)", "outline", "box-shadow: inset 0 0 0 1px", "background-clip: padding-box"],
    faq: [
      {
        q: "Why use translucent RGBA borders instead of solid gray hex codes?",
        a: "An opaque gray like `#cccccc` looks harsh on dark surfaces and slightly tinted against warm `--paper` (`#ededeb`). An alpha stroke like `rgba(20, 20, 20, 0.14)` blends proportionally with whatever surface sits behind it.",
      },
      {
        q: "Why does a 1px border sometimes break layout sizing by 2 pixels?",
        a: "Unless `box-sizing: border-box` is active or you render the hairline via `box-shadow: inset 0 0 0 1px var(--rule-on-light)`, adding a border increases the element's outer box dimensions by 2px.",
      },
    ],
    primaryKeyword: "hairline border CSS translucent rule",
    secondaryKeywords: ["RGBA border vs hex gray", "1px retina hairline CSS", "dark mode hairline border"],
  },
  {
    slug: "elevation-and-shadow",
    term: "Elevation and Shadow",
    aka: ["z-depth shadows", "layered drop shadows", "tonal elevation"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Elevation communicates vertical layering between base surfaces, sticky bars, popovers, and modal dialogs by combining two-layer shadows (a tight ambient key shadow plus a softer directional penumbra) with surface luminance steps and crisp 1px edge highlights. On dark surfaces, lighter surface fills and top borders carry depth where dark shadows disappear.",
    whenToUse: [
      "Separating floating overlays such as popovers, dropdown menus, toasts, and modal dialogs from scrolling content beneath them.",
      "Signaling a dragged card lifted off its resting grid slot during direct manipulation.",
      "Applying a subtle sticky-header bottom shadow strictly once the page has scrolled past zero offset.",
    ],
    whenNotToUse: [
      "Slapping heavy 40px blur shadows onto every static bento card in a flat editorial layout; use tonal fills (`--paper` on `--light`) and hairline rules instead.",
      "Relying on black drop shadows alone in dark mode (`--dark` on `--black`), where low-luminance shadows become invisible.",
    ],
    anatomy: [
      { id: "key-shadow", label: "Contact shadow", role: "Tight 1px to 3px blur shadow anchoring the element's perimeter." },
      { id: "penumbra", label: "Ambient penumbra", role: "Broader, low-alpha downward offset shadow signaling height above canvas." },
      { id: "ring", label: "Perimeter ring", role: "1px translucent border (--rule-on-light or --rule-on-dark) keeping edges crisp." },
      { id: "tonal-step", label: "Dark-mode luminance", role: "Slightly lighter surface fill (--dark over --black) replacing invisible shadows." },
    ],
    confusedWith: [
      {
        slug: "surface-hierarchy",
        difference: "Surface hierarchy organizes resting layout planes through background luminance steps; elevation adds floating Z-axis shadows for overlays and lifted states.",
      },
      {
        slug: "z-index-scale",
        difference: "A z-index scale controls paint order in CSS stacking contexts; elevation is the visual shadow and luminance treatment that makes that layering legible.",
      },
      {
        slug: "hairline-border",
        difference: "Hairline borders sit flush in the same Z plane; elevation pairs a subtle perimeter stroke with directional shadow to lift an overlay above the plane.",
      },
    ],
    agentPrompts: {
      vague: "Add a nice drop shadow to the dropdown menu.",
      precise:
        "Lift the floating dropdown menu with a 1px solid var(--rule-on-light) border plus a two-layer shadow (0 1px 2px rgba(20, 20, 20, 0.08), 0 10px 28px -6px rgba(20, 20, 20, 0.16)); on dark themes swap to var(--dark) background with 1px solid var(--rule-on-dark).",
      verifyCmd: "vlint look http://localhost:5173/vocab/elevation-and-shadow --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Parent overflow: hidden slices off elevated shadow or floating popover edge",
        expectedSignal: "Elevated overlays portal outside clipped ancestors or reserve shadow clearance.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Dark-mode overlay blends into dark background without edge separation",
        expectedSignal: "Elevated dark surfaces remain visually distinct via tonal step and translucent edge stroke.",
      },
    ],
    specimenKind: "elevation",
    tokensUsed: ["--paper", "--dark", "--black", "--rule-on-light", "--rule-on-dark", "--radius"],
    cssPrimitives: ["box-shadow", "filter: drop-shadow()", "border", "z-index"],
    faq: [
      {
        q: "Why do two-layer CSS box shadows look more natural than a single large blur?",
        a: "Physical objects cast both a crisp occlusion shadow right underneath their edge and a softer diffuse shadow farther away. Pairing a short tight layer with a wider low-opacity layer reproduces that falloff without looking muddy.",
      },
      {
        q: "How do you show elevation on a dark surface like #121212?",
        a: "Shadows cannot darken near-black pixels. Lift dark surfaces visually by stepping the card fill lighter (for example, `#232323` over `#121212`) and adding a 1px `--rule-on-dark` top edge stroke.",
      },
    ],
    primaryKeyword: "UI elevation and layered box-shadow CSS",
    secondaryKeywords: ["dark mode elevation tonal surface", "multi-layer drop shadow CSS", "ambient penumbra shadow"],
  },
  {
    slug: "oklch-color",
    term: "OKLCH Color",
    aka: ["perceptually uniform color space", "oklch() CSS function", "Oklab polar coordinates"],
    discipline: "design",
    pillar: "surface",
    summary:
      "OKLCH (`oklch(L C H / alpha)`) is a perceptually uniform CSS Color 4 space defined by perceived Lightness (0 to 1 or 0% to 100%), Chroma (saturation intensity), and Hue angle (0 to 360 degrees). Unlike HSL, changing hue in OKLCH at constant lightness preserves visual brightness and makes WCAG contrast ratios predictable across accents.",
    whenToUse: [
      "Generating multi-hue status palettes (success, warning, error, info) that share identical perceived brightness and legibility.",
      "Computing hover, active, and muted tints dynamically with CSS relative color syntax (`oklch(from var(--accent) calc(l - 0.08) c h)`).",
      "Interpolating gradients (`linear-gradient(in oklch, ...)`) without muddy gray dead zones in the midpoint.",
    ],
    whenNotToUse: [
      "Specifying ultra-high chroma values (> 0.25) without testing sRGB gamut clipping on standard non-P3 monitors.",
      "Assuming equal OKLCH lightness equals exact WCAG 2.x luminance without verifying painted contrast via `vlint` `contrast`.",
    ],
    anatomy: [
      { id: "lightness", label: "Lightness (L)", role: "Perceived brightness from 0% (black) to 100% (white), stable across hues." },
      { id: "chroma", label: "Chroma (C)", role: "Colorfulness starting at 0 (neutral gray) up to display gamut edge (~0.37)." },
      { id: "hue", label: "Hue angle (H)", role: "Polar angle in degrees from 0 to 360 around the perceptual color wheel." },
      { id: "relative", label: "Relative syntax", role: "CSS oklch(from var(--token) ...) deriving hover and subtle states." },
    ],
    confusedWith: [
      {
        slug: "color-semantic-roles",
        difference: "Color semantic roles name how a color is used (--accent, --ok, --err); OKLCH is the mathematical color space used to author and derive those values.",
      },
      {
        slug: "wcag-contrast-ratio",
        difference: "OKLCH lightness tracks human brightness perception closely, whereas WCAG 2.1 contrast uses a specific sRGB relative luminance formula that must still be verified directly.",
      },
      {
        slug: "design-tokens",
        difference: "Design tokens are the variable layer exposing colors to components; OKLCH is the underlying CSS value notation stored inside those tokens.",
      },
    ],
    agentPrompts: {
      vague: "Generate matching hover and muted shades for our orange accent and status colors.",
      precise:
        "Derive hover states from foundation tokens using CSS relative color syntax in OKLCH (oklch(from var(--accent) calc(l - 0.06) c h)) and keep semantic status colors aligned in perceived lightness with an sRGB fallback.",
      verifyCmd: "vlint look http://localhost:5173/vocab/oklch-color --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Derived OKLCH tint lowers contrast between text and fill below 4.5:1",
        expectedSignal: "Every OKLCH-derived button, badge, and hover state passes painted WCAG AA contrast.",
      },
    ],
    specimenKind: "surface-tokens",
    tokensUsed: ["--accent", "--accent-ink", "--ok", "--warn", "--err", "--paper", "--dark"],
    cssPrimitives: ["oklch()", "oklch(from var(--accent) ...)", "color-mix(in oklch, ...)", "linear-gradient(in oklch, ...)"],
    faq: [
      {
        q: "Why does HSL break contrast predictability compared to OKLCH?",
        a: "In HSL, yellow (`hsl(60 100% 50%)`) looks blindingly bright while blue (`hsl(240 100% 50%)`) looks dark even though both declare 50% lightness. OKLCH corrects lightness to match human vision so equal L values share similar contrast.",
      },
      {
        q: "How does color-mix(in oklch, ...) help with design tokens?",
        a: "You can blend `--accent` with `--paper` or `--dark` directly in CSS (`color-mix(in oklch, var(--accent) 14%, var(--paper))`) to create subtle tinted surfaces without adding dozens of static tint variables.",
      },
    ],
    primaryKeyword: "OKLCH CSS color space design tokens",
    secondaryKeywords: ["OKLCH vs HSL contrast", "CSS relative color syntax oklch", "color-mix in oklch"],
  },
  {
    slug: "wcag-contrast-ratio",
    term: "WCAG Contrast Ratio",
    aka: ["painted contrast", "AA/AAA luminance ratio", "color contrast accessibility"],
    discipline: "design",
    pillar: "surface",
    summary:
      "WCAG contrast ratio measures relative luminance difference `(L1 + 0.05) / (L2 + 0.05)` between foreground and background pixels, from 1:1 to 21:1. WCAG 2.1 Level AA requires at least 4.5:1 for normal text and 3:1 for large text (18pt or 14pt bold) and non-text UI boundaries, verified on actual painted pixels by `vlint` `contrast`.",
    whenToUse: [
      "Auditing every text, icon, placeholder, focus ring, and badge across resting, hover, active, selected, and dark-mode states.",
      "Choosing foreground ink on saturated accents: Vapor pairs `--accent` (`#e85d2a`) with dark `--accent-ink` (`#121212`) instead of white text so contrast passes AA reliably on bright orange.",
      "Checking translucent alpha text such as `--ink-dark-muted` (`rgba(20, 20, 20, 0.68)`) composited over `--paper` (`#ededeb`) and `--light` (`#e2e2df`).",
    ],
    whenNotToUse: [
      "Assuming a CSS declaration passes contrast by inspecting hex strings in isolation when opacity, blend modes, backdrop blur, or underlying gradients alter the painted pixels.",
      "Using disabled-control exemptions as an excuse to hide actionable secondary buttons or readable metadata below 4.5:1.",
    ],
    anatomy: [
      { id: "fg-lum", label: "Foreground luminance", role: "Linearized sRGB relative luminance of painted glyph or icon pixels." },
      { id: "bg-lum", label: "Composited surface", role: "Effective background color after flattening alpha layers and gradients." },
      { id: "aa-floor", label: "4.5:1 / 3:1 floors", role: "WCAG AA thresholds for body text (4.5:1) and large text or UI parts (3:1)." },
      { id: "ra-check", label: "vlint painted check", role: "Deterministic vlint contrast finding measuring rendered pixels across views." },
    ],
    confusedWith: [
      {
        slug: "low-contrast-surface",
        difference: "Low-contrast surface is the visual defect reported by vlint when luminance separation fails; WCAG contrast ratio is the mathematical standard and threshold scale.",
      },
      {
        slug: "oklch-color",
        difference: "OKLCH is a perceptual color space useful for authoring harmonious palettes; WCAG contrast ratio is the normative accessibility compliance metric.",
      },
      {
        slug: "color-semantic-roles",
        difference: "Color semantic roles encode functional meaning; WCAG contrast ratio verifies that every paired role combination stays legible.",
      },
    ],
    agentPrompts: {
      vague: "Make sure the button and muted text are easy to read.",
      precise:
        "Pair --accent (#e85d2a) with --accent-ink (#121212) rather than white text, keep all body and muted text at >= 4.5:1 painted contrast on both --paper and --dark surfaces, and verify zero contrast findings with vlint.",
      verifyCmd: "vlint look http://localhost:5173/vocab/wcag-contrast-ratio --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Rendered foreground text falls below 4.5:1 AA contrast against composited background",
        expectedSignal: "Zero vlint contrast findings across desktop, phone, and dark views including hover and selected states.",
      },
    ],
    specimenKind: "contrast-surface",
    tokensUsed: ["--accent", "--accent-ink", "--ink-dark", "--ink-dark-muted", "--ink-light", "--ink-light-muted", "--paper", "--dark"],
    cssPrimitives: ["color", "background-color", "opacity", "@media (prefers-contrast: more)"],
    faq: [
      {
        q: "Why does Vapor use dark ink (#121212) instead of white on its orange --accent (#e85d2a)?",
        a: "White `#ffffff` on `#e85d2a` yields roughly 3.3:1 contrast, which fails WCAG AA 4.5:1 for normal-sized button labels. Dark `#121212` on `#e85d2a` exceeds 5.5:1, passing AA comfortably at small monospace sizes.",
      },
      {
        q: "Why must contrast be verified on painted pixels instead of static CSS tokens?",
        a: "Translucent surfaces, `opacity: 0.6` wrappers, backdrop blur, and parent backgrounds compound at render time. `vlint` measures the effective painted contrast that reaches the user's eye.",
      },
    ],
    primaryKeyword: "WCAG contrast ratio 4.5:1 painted contrast",
    secondaryKeywords: ["WCAG AA vs AAA contrast", "dark text on orange accent", "vlint contrast visual lint"],
  },
  {
    slug: "surface-hierarchy",
    term: "Surface Hierarchy",
    aka: ["tonal layering", "background ladder", "container luminance tiers"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Surface hierarchy establishes visual grouping and nesting depth through deliberate, small background luminance steps rather than heavy boxes or drop shadows. In `vapor-foundation.css`, light mode steps from `--page` (`#c4c4c1`) through `--light` (`#e2e2df`) to `--paper` (`#ededeb`), while dark mode steps from `--black` (`#121212`) up to `--dark` (`#232323`).",
    whenToUse: [
      "Distinguishing the outer viewport canvas, inset content wells, primary reading cards, and elevated overlays without visual noise.",
      "Grouping sidebar navigation, main workspace panes, and recessed code blocks inside a split-view layout.",
      "Building dark interfaces where lighter surface tiers communicate closer proximity to the user.",
    ],
    whenNotToUse: [
      "Nesting five or more surface steps inside one card until adjacent tones become indistinguishable or push ink contrast below 4.5:1.",
      "Mixing dark-theme cards onto light canvases arbitrarily without explicitly resetting ink and hairline tokens (`--ink-light`, `--rule-on-dark`).",
    ],
    anatomy: [
      { id: "canvas", label: "Base canvas", role: "Lowest backdrop tier (--page #c4c4c1 in light, --black #121212 in dark)." },
      { id: "recessed", label: "Recessed well", role: "Secondary tier (--light #e2e2df) for sidebars, rails, and grouped trays." },
      { id: "primary", label: "Primary card", role: "Foreground reading surface (--paper #ededeb or --dark #232323)." },
      { id: "seam", label: "Surface boundary", role: "Matching hairline rule (--rule-on-light or --rule-on-dark) crisp at tier transitions." },
    ],
    confusedWith: [
      {
        slug: "elevation-and-shadow",
        difference: "Elevation uses Z-axis shadows for floating overlays above the document flow; surface hierarchy organizes coplanar layout regions through tonal background steps.",
      },
      {
        slug: "visual-hierarchy",
        difference: "Visual hierarchy combines typography scale, contrast, spacing, and position to direct reading order; surface hierarchy is specifically the background luminance ladder.",
      },
      {
        slug: "dark-mode-inversion",
        difference: "Dark-mode inversion maps how light tiers transform into dark tiers; surface hierarchy defines the ordered steps within each theme.",
      },
    ],
    agentPrompts: {
      vague: "Give the sidebar, page background, and cards better visual separation.",
      precise:
        "Establish a three-step surface hierarchy using vapor-foundation.css: outer canvas var(--page), secondary rail var(--light), and primary reading cards var(--paper) separated by 1px solid var(--rule-on-light); in dark sections step from var(--black) to var(--dark).",
      verifyCmd: "vlint look http://localhost:5173/vocab/surface-hierarchy --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Recessed surface lowers text contrast when muted ink token is reused unchanged",
        expectedSignal: "Both primary and muted ink tokens maintain >= 4.5:1 contrast on every surface tier they sit on.",
      },
    ],
    specimenKind: "elevation",
    tokensUsed: ["--page", "--light", "--paper", "--dark", "--black", "--rule-on-light", "--rule-on-dark"],
    cssPrimitives: ["background-color", "border", "data-surface", "color-scheme"],
    faq: [
      {
        q: "How many surface tiers should one page use?",
        a: "Three tiers cover almost every interface: canvas, recessed container, and primary card, plus one floating overlay level. Adding more tiers flattens contrast between adjacent steps.",
      },
      {
        q: "Why does elevated surface luminance move upward in dark mode?",
        a: "In a dark theme, objects closer to a conceptual overhead light source catch slightly more light. Moving from `#121212` (`--black`) up to `#232323` (`--dark`) signals depth legibly without harsh gray borders.",
      },
    ],
    primaryKeyword: "surface hierarchy tonal layering UI",
    secondaryKeywords: ["background surface tokens", "dark mode tonal elevation", "canvas vs card surface"],
  },
  {
    slug: "monospace-rhythm",
    term: "Monospace Rhythm",
    aka: ["fixed-width typographic grid", "ch-unit measure", "editorial monospace"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Monospace rhythm sets interface chrome, technical prose, and data tables in a single fixed-advance typeface (`--font-mono`, OpenMono Nerd) where every glyph occupies one horizontal cell (`1ch`). Predictable character columns align numbers, flags, and tables naturally, while subtle wine-tinted inline code (`--code-ink-on-light`, `--code-ink-on-dark`) replaces noisy pill chips.",
    whenToUse: [
      "Developer tools, terminal wrappers, technical documentation, and analytical catalogs where code identifiers mix inline with prose.",
      "Constraining line measure explicitly with `max-width: 66ch` so character counts stay consistent across font sizes.",
      "Differentiating inline commands or flags via quiet color tint (`--code-ink-on-light: #7c2636`) instead of boxed gray chips that break line rhythm.",
    ],
    whenNotToUse: [
      "Long-form literary reading at narrow mobile widths without tightening tracking or line length, because fixed-width glyphs take 15% to 25% more horizontal space than proportional sans-serif.",
      "Stacking more than two highlighted inline code spans in a single sentence, which fractures scannability.",
    ],
    anatomy: [
      { id: "cell", label: "1ch glyph cell", role: "Uniform horizontal advance shared by letters, spaces, and digits." },
      { id: "measure", label: "ch line measure", role: "Readable column width capped around 56ch to 72ch for monospace prose." },
      { id: "code-tint", label: "Quiet code tint", role: "Inline code signaled by --code-ink-on-light (#7c2636) with zero box padding." },
      { id: "inherit", label: "Control inheritance", role: "Form inputs, buttons, and kbd inherit --font-mono so chrome matches copy." },
    ],
    confusedWith: [
      {
        slug: "tabular-numerals",
        difference: "Tabular numerals make only digits fixed-width inside proportional fonts; monospace rhythm locks every glyph in the entire typeface to one cell width.",
      },
      {
        slug: "baseline-grid",
        difference: "Baseline grid governs vertical line intervals; monospace rhythm combines horizontal `ch` cell cadence with vertical line-height rhythm.",
      },
      {
        slug: "tracking-and-leading",
        difference: "Tracking and leading tune spacing within any typeface; monospace rhythm leverages fixed `ch` widths and restraint on inline chrome.",
      },
    ],
    agentPrompts: {
      vague: "Style the technical docs in our monospace font.",
      precise:
        "Inherit var(--font-mono) across body and form controls, cap prose containers at max-width: 66ch with line-height: 1.6, and style inline <code> strictly with color: var(--code-ink-on-light) (var(--code-ink-on-dark) on dark surfaces) with zero background chip or padding.",
      verifyCmd: "vlint look http://localhost:5173/vocab/monospace-rhythm --at desktop,phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Wide monospace string or unbreakable flag overflows narrow phone viewport",
        expectedSignal: "Monospace prose wraps gracefully inside mobile viewports with zero horizontal page scroll.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Inline code wine tint fails 4.5:1 contrast against surface background",
        expectedSignal: "Both --code-ink-on-light on --paper and --code-ink-on-dark on --dark pass WCAG AA contrast.",
      },
    ],
    specimenKind: "tabular-numerals",
    tokensUsed: ["--font-mono", "--code-ink-on-light", "--code-ink-on-dark", "--ink-dark", "--paper", "--dark"],
    cssPrimitives: ["font-family: var(--font-mono)", "ch", "line-height", "overflow-wrap: anywhere"],
    faq: [
      {
        q: "Why does Vapor avoid boxed gray background chips on inline code?",
        a: "When the entire site already renders in monospace (`OpenMono Nerd`), adding background pills and horizontal padding around every inline token creates visual clutter and uneven word spacing. A quiet wine tint distinguishes copied identifiers without breaking line rhythm.",
      },
      {
        q: "What is an ideal line length in ch units for monospace body copy?",
        a: "Aim for 58ch to 68ch on desktop. Because monospace characters are wider than proportional letters, a 75ch monospace paragraph spans significantly more physical pixels and tires the eye.",
      },
    ],
    primaryKeyword: "monospace typography rhythm ch units",
    secondaryKeywords: ["editorial monospace web design", "inline code styling without chip", "ch unit measure CSS"],
  },
  {
    slug: "line-clamp",
    term: "Line Clamp",
    aka: ["multi-line truncation", "-webkit-line-clamp", "clamped excerpt"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Line clamp truncates multi-line text blocks to a fixed maximum line count (such as 2 or 3 lines) and appends an ellipsis at the cutoff using `display: -webkit-box`, `-webkit-line-clamp: N`, `-webkit-box-orient: vertical`, and `overflow: hidden`. It enforces uniform card grid heights without severing characters mid-height.",
    whenToUse: [
      "Summary excerpts inside dense catalog cards, search result snippets, or feed previews where full text opens on click.",
      "Preventing one unusually long description from stretching an entire grid row and breaking card scan rhythm.",
      "Pairing with an explicit affordance to read the full text (such as linking the card to the detail page or offering an expand toggle).",
    ],
    whenNotToUse: [
      "Critical warnings, error messages, pricing terms, or button labels where hidden trailing words reverse meaning.",
      "Combined with fixed pixel `height` instead of letting line-height determine box height, which slices the top of line N+1 into view.",
      "Single-line truncation inside flex rows, where `white-space: nowrap; text-overflow: ellipsis` plus `min-width: 0` is simpler.",
    ],
    anatomy: [
      { id: "line-limit", label: "Line limit (N)", role: "Maximum visible lines declared via -webkit-line-clamp or CSS line-clamp." },
      { id: "overflow-mask", label: "Overflow clip", role: "overflow: hidden suppressing lines past N without vertical scrollbars." },
      { id: "line-height", label: "Integral line box", role: "Explicit line-height with zero conflicting fixed height or bottom padding clip." },
      { id: "full-access", label: "Full-text path", role: "Detail link or expand control ensuring clamped copy stays accessible." },
    ],
    confusedWith: [
      {
        slug: "text-clipping",
        difference: "Text clipping is an accidental cutoff that slices letters or hides text with no ellipsis; line clamp intentionally truncates at a whole line boundary with an ellipsis.",
      },
      {
        slug: "flex-truncation",
        difference: "Flex truncation handles single-line overflow in flex items using min-width: 0; line clamp handles multi-line vertical clamping across 2 or more lines.",
      },
      {
        slug: "text-wrap-balance",
        difference: "Text-wrap: balance redistributes breaks while keeping all text visible; line clamp hides overflow text past N lines.",
      },
    ],
    agentPrompts: {
      vague: "Cut off the card descriptions after three lines.",
      precise:
        "Clamp card descriptions to 3 lines using display: -webkit-box, -webkit-box-orient: vertical, -webkit-line-clamp: 3, and overflow: hidden; do not set a conflicting fixed pixel height or vertical padding on the clamped paragraph itself.",
      verifyCmd: "vlint look http://localhost:5173/vocab/line-clamp --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Bottom padding on clamped node exposes sliced ascenders of line N+1",
        expectedSignal: "Clamped text stops neatly after line N with zero half-sliced descending or ascending glyphs visible.",
      },
    ],
    specimenKind: "text-wrap",
    tokensUsed: ["--font-mono", "--ink-dark", "--ink-dark-muted", "--paper"],
    cssPrimitives: ["-webkit-line-clamp", "display: -webkit-box", "-webkit-box-orient: vertical", "overflow: hidden"],
    faq: [
      {
        q: "Why does the top of the fourth line peek through on a 3-line clamp?",
        a: "Padding on the clamped element sits inside the overflow clip box, so lines past the clamp limit paint inside the bottom padding area. Put padding on the parent container instead of the clamped `<p>` tag.",
      },
      {
        q: "Can screen readers still read text hidden by -webkit-line-clamp?",
        a: "Yes. Visual clamping hides overflow pixels without removing text from the DOM accessibility tree, though sighted keyboard users still need a link or toggle to view the full text.",
      },
    ],
    primaryKeyword: "CSS line-clamp multi-line truncation",
    secondaryKeywords: ["-webkit-line-clamp peeking line fix", "card description truncation CSS", "multi-line ellipsis"],
  },
  {
    slug: "tracking-and-leading",
    term: "Tracking and Leading",
    aka: ["letter-spacing and line-height", "typographic spacing", "vertical rhythm"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Tracking (`letter-spacing`) controls uniform horizontal space between characters, while leading (`line-height`) controls vertical distance between consecutive baselines. Display headings tighten both (for example, `-0.02em` tracking and `1.1` leading), body prose opens leading to `1.5` to `1.65`, and small uppercase eyebrows widen tracking (`0.06em` to `0.1em`) for legibility.",
    whenToUse: [
      "Tightening display H1 and H2 sizes (`>= 28px`) with slight negative tracking (`-0.015em` to `-0.03em`) and compact unitless leading (`1.1` to `1.2`).",
      "Setting unitless `line-height: 1.5` to `1.65` on body paragraphs so line spacing scales proportionally when users zoom text to 200%.",
      "Adding positive tracking (`0.06em` to `0.1em`) to small 11px to 13px uppercase labels and metadata eyebrows.",
    ],
    whenNotToUse: [
      "Hardcoding pixel `line-height` values (such as `20px`) on scalable body text, which causes lines to overlap when inherited by larger headings or user font-size overrides.",
      "Applying positive tracking to lowercase body copy or cursive scripts where broken word shapes slow reading speed.",
    ],
    anatomy: [
      { id: "tracking", label: "Tracking (em)", role: "Font-size-relative letter-spacing scaling proportionally with glyph size." },
      { id: "leading", label: "Unitless leading", role: "Multiplier (1.15 display, 1.55 body) preventing inherited overlap bugs." },
      { id: "eyebrow-track", label: "Uppercase tracking", role: "Wider positive letter-spacing separating dense all-caps metadata glyphs." },
      { id: "measure-link", label: "Measure coupling", role: "Wider lines require slightly taller leading so eyes track back to the next row." },
    ],
    confusedWith: [
      {
        slug: "baseline-grid",
        difference: "Baseline grid aligns vertical rhythm across sibling columns on a shared step; tracking and leading tune intra-block character and line spacing.",
      },
      {
        slug: "text-wrap-balance",
        difference: "Text-wrap: balance chooses where lines break; tracking and leading adjust the micro-spacing between characters and baselines.",
      },
      {
        slug: "monospace-rhythm",
        difference: "Monospace rhythm relies on fixed glyph cell widths (`ch`); tracking and leading apply across both proportional and monospace typography.",
      },
    ],
    agentPrompts: {
      vague: "Improve the spacing on the headings, labels, and body paragraphs.",
      precise:
        "Use unitless line-height everywhere: 1.15 with letter-spacing: -0.02em on H1 headings, 1.55 with 0 tracking on body copy, and 1.2 with letter-spacing: 0.08em on 12px uppercase eyebrow labels.",
      verifyCmd: "vlint look http://localhost:5173/vocab/tracking-and-leading --at desktop",
    },
    raRules: [
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Fixed pixel line-height causes wrapped lines or headings to collide vertically",
        expectedSignal: "Wrapped display and body text lines maintain non-overlapping line boxes across all viewport widths.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Line-height below 1.0 clips ascenders and descenders inside overflow containers",
        expectedSignal: "Every glyph's ascender and descender fits inside its line box without vertical clipping.",
      },
    ],
    specimenKind: "text-wrap",
    tokensUsed: ["--font-mono", "--ink-dark", "--ink-dark-muted", "--paper"],
    cssPrimitives: ["letter-spacing", "line-height", "em", "font-size"],
    faq: [
      {
        q: "Why should CSS line-height always be unitless on body text?",
        a: "A unitless multiplier like `1.5` inherits as a ratio, so a nested 32px heading computes 48px line height. A fixed value like `24px` or `1.5em` inherits the computed pixel length and crushes larger child headings onto overlapping lines.",
      },
      {
        q: "Why do small uppercase labels need positive letter-spacing?",
        a: "Capital letters are rectangular blocks that pack tightly together at 11px to 12px. Adding `0.06em` to `0.08em` tracking restores legible gaps between vertical stems so words parse rapidly.",
      },
    ],
    primaryKeyword: "tracking and leading CSS typography",
    secondaryKeywords: ["unitless line-height CSS", "display heading letter-spacing", "uppercase eyebrow tracking"],
  },
  {
    slug: "glassmorphism",
    term: "Glassmorphism",
    aka: ["frosted glass surface", "translucent backdrop blur", "vibrancy material"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Glassmorphism layers a semi-transparent tinted fill (`rgba` or `color-mix`) over `backdrop-filter: blur(12px to 20px) saturate(140%)` framed by a 1px luminous edge stroke so underlying canvas context bleeds softly through floating chrome. Because busy or high-contrast backdrops break text legibility, frosted surfaces require strict minimum fill opacity and solid fallbacks.",
    whenToUse: [
      "Floating toolbars, media scrubbers, sticky navigation headers, or map overlays sitting over photography or canvas graphics.",
      "Native-style macOS and iOS panels where spatial awareness of scrolling content underneath aids orientation.",
      "Paired with `@supports (backdrop-filter: blur(12px))` and `@media (prefers-reduced-transparency: reduce)` opaque fallbacks.",
    ],
    whenNotToUse: [
      "Primary long-form reading surfaces, forms, or dense data tables where background texture reduces reading speed and contrast.",
      "Low-opacity glass (`alpha < 0.72`) over high-contrast black-and-white text scrolling directly behind it, which triggers WCAG contrast failures.",
      "Stacking multiple nested `backdrop-filter` elements, which multiplies GPU compositing cost and causes frame drops on mobile.",
    ],
    anatomy: [
      { id: "tint", label: "Translucent fill", role: "High-opacity tinted surface (75% to 88% alpha) anchoring text contrast." },
      { id: "blur", label: "Backdrop filter", role: "backdrop-filter: blur(16px) saturate(150%) softening scrolling pixels behind." },
      { id: "rim", label: "Specular edge", role: "1px translucent border (--rule-on-dark or --rule-on-light) catching the perimeter." },
      { id: "fallback", label: "Opaque fallback", role: "Solid --paper or --dark fill for prefers-reduced-transparency or unsupported engines." },
    ],
    confusedWith: [
      {
        slug: "elevation-and-shadow",
        difference: "Elevation relies on opaque surfaces and layered shadows to indicate depth; glassmorphism filters pixels beneath a translucent surface to show depth through blur.",
      },
      {
        slug: "wcag-contrast-ratio",
        difference: "Glassmorphism is a frequent cause of contrast violations because the effective background color changes dynamically as bright or dark content scrolls underneath.",
      },
      {
        slug: "surface-hierarchy",
        difference: "Surface hierarchy uses solid stepped tones across layout panes; glassmorphism is reserved strictly for floating chrome above a visual canvas.",
      },
    ],
    agentPrompts: {
      vague: "Give the sticky top bar a frosted glass effect.",
      precise:
        "Apply backdrop-filter: blur(16px) saturate(140%) with background: color-mix(in srgb, var(--paper) 82%, transparent) and a 1px solid var(--rule-on-light) bottom border, falling back to opaque var(--paper) when backdrop-filter is unsupported or prefers-reduced-transparency: reduce matches.",
      verifyCmd: "vlint look http://localhost:5173/vocab/glassmorphism --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Overly transparent glass header fails 4.5:1 text contrast over scrolled content",
        expectedSignal: "Painted link text on the frosted bar stays >= 4.5:1 contrast over both empty and busy scrolled backdrops.",
      },
    ],
    specimenKind: "elevation",
    tokensUsed: ["--paper", "--dark", "--rule-on-light", "--rule-on-dark", "--ink-dark", "--ink-light"],
    cssPrimitives: ["backdrop-filter: blur()", "color-mix()", "@supports (backdrop-filter: blur(1px))", "@media (prefers-reduced-transparency: reduce)"],
    faq: [
      {
        q: "What fill opacity keeps glassmorphism readable over arbitrary scrolling content?",
        a: "Keep the tinted fill between 78% and 88% alpha (combined with a 12px to 20px blur). Below 65% alpha, high-contrast images or headings scrolling underneath break the 4.5:1 contrast floor.",
      },
      {
        q: "Does backdrop-filter create a new CSS stacking context?",
        a: "Yes. Any element with a non-`none` `backdrop-filter` establishes a stacking context and a containing block for fixed descendants, which can trap child modals unless they portal to document.body.",
      },
    ],
    primaryKeyword: "glassmorphism CSS backdrop-filter accessibility",
    secondaryKeywords: ["frosted glass CSS contrast", "prefers-reduced-transparency fallback", "backdrop-filter stacking context"],
  },
  {
    slug: "focus-ring",
    term: "Focus Ring",
    aka: ["keyboard focus indicator", ":focus-visible outline", "focus halo"],
    discipline: "design",
    pillar: "surface",
    summary:
      "A focus ring is a high-contrast visual indicator (`>= 3:1` contrast, at least 2px thick) drawn around the active interactive control when a user navigates by keyboard or assistive technology. Styling `:focus-visible` with `outline` and `outline-offset` avoids shifting layout, survives Windows Forced Colors mode, and suppresses distracting rings on mouse clicks.",
    whenToUse: [
      "Every interactive button, link, input, tab, switch, checkbox, radio, and custom ARIA widget in the document.",
      "Using a dual-tone outer ring (dark inner gap plus `--accent` `#e85d2a` outer stroke, or `outline-offset: 2px`) so focus stays legible over both `--paper` and `--dark` backgrounds.",
      "Replacing default browser rings exclusively with an equally visible or stronger `:focus-visible` rule.",
    ],
    whenNotToUse: [
      "Writing `outline: none` without a custom `:focus-visible` indicator, which hides keyboard focus location from every non-pointer user.",
      "Relying strictly on `box-shadow` for focus without a transparent `outline: 2px solid transparent`, because Windows High Contrast (Forced Colors) strips box shadows.",
    ],
    anatomy: [
      { id: "selector", label: ":focus-visible guard", role: "Shows the indicator on keyboard focus while keeping pointer clicks quiet." },
      { id: "stroke", label: "2px outer stroke", role: "High-contrast 2px outline using --accent or surface-inverted ink (>= 3:1)." },
      { id: "offset", label: "outline-offset", role: "2px breathing gap preventing the ring from colliding with button borders." },
      { id: "forced-colors", label: "Forced-colors safe", role: "Native CSS outline stays visible when OS Forced Colors disables shadows." },
    ],
    confusedWith: [
      {
        slug: "focus-visible",
        difference: "focus-visible is the CSS pseudo-class heuristic deciding when to reveal keyboard focus; focus ring is the visual stroke geometry and contrast specification rendered on match.",
      },
      {
        slug: "hairline-border",
        difference: "Hairline borders are subtle 1px structural dividers; focus rings are bold 2px+ high-contrast active state indicators.",
      },
      {
        slug: "focus-trap",
        difference: "Focus trap confines Tab order inside an open modal; focus ring renders the visible highlight on whichever control currently holds focus.",
      },
    ],
    agentPrompts: {
      vague: "Remove the ugly default browser outline on buttons.",
      precise:
        "Never write bare outline: none; style :focus-visible with outline: 2px solid var(--accent) and outline-offset: 2px (plus an inset 1px contrast gap on accent-filled buttons) so every focusable control stays visible inside overflow containers and Forced Colors mode.",
      verifyCmd: "vlint look http://localhost:5173/vocab/focus-ring --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "focus-ring",
        status: "planned",
        defectLabel: "Focusable interactive control suppresses outline without replacement indicator",
        expectedSignal: "Focused controls render a >= 2px, >= 3:1 contrast ring that is not clipped by parent overflow: hidden.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Parent overflow: hidden clips the outer 2px outline-offset ring",
        expectedSignal: "Scrollable rails and cards reserve at least 4px inner padding or use negative outline-offset on clipped rows.",
      },
    ],
    specimenKind: "focus-ring",
    tokensUsed: ["--accent", "--accent-ink", "--paper", "--dark", "--ink-light"],
    cssPrimitives: [":focus-visible", "outline", "outline-offset", "@media (forced-colors: active)"],
    faq: [
      {
        q: "Why is CSS outline better than border or box-shadow for focus rings?",
        a: "Unlike `border`, `outline` does not alter box layout or cause surrounding elements to jump. Unlike `box-shadow`, `outline` remains visible in Windows Forced Colors high-contrast mode.",
      },
      {
        q: "How do you keep a focus ring visible on an --accent orange primary button?",
        a: "Use `outline: 2px solid var(--ink-dark); outline-offset: 2px` on light surfaces (or `var(--ink-light)` on dark surfaces) so the ring contrasts against both the orange button fill and the surrounding surface.",
      },
    ],
    primaryKeyword: "accessible CSS focus ring :focus-visible",
    secondaryKeywords: ["outline vs box-shadow focus", "WCAG 2.4.11 focus appearance", "dual-ring focus indicator"],
  },
  {
    slug: "color-semantic-roles",
    term: "Color Semantic Roles",
    aka: ["functional color tokens", "intent-based palette", "status color system"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Color semantic roles map palette hues to explicit interface jobs rather than literal color names: surface ground (`--paper`, `--dark`), primary and muted ink (`--ink-dark`, `--ink-dark-muted`), brand action (`--accent`, `--accent-ink`), inline code (`--code-ink-on-light`), and status signals (`--ok`, `--warn`, `--err`). Always pair status colors with icons or text labels so meaning never depends on hue alone.",
    whenToUse: [
      "Naming every token in a foundation stylesheet by purpose (`--err`, `--ok`, `--warn`, `--accent`) instead of raw hue (`--red-500`, `--orange-400`).",
      "Pairing status color tokens with an explicit text word or distinct glyph so color-vision-deficient readers parse state immediately.",
      "Separating interactive brand accent (`--accent: #e85d2a`) from destructive red (`--err: #d94b3d`) so users never confuse primary buttons with delete actions.",
    ],
    whenNotToUse: [
      "Using `--err` red decoratively on marketing badges or non-error highlights, which trains users to ignore error states.",
      "Encoding binary pass/fail or chart series strictly through green vs red dots without direct labels or shape differences.",
    ],
    anatomy: [
      { id: "neutral-ground", label: "Surface & ink roles", role: "Neutral backdrop and text tokens (--paper, --dark, --ink-dark, --ink-light)." },
      { id: "action", label: "Accent role", role: "Primary interactive emphasis (--accent #e85d2a paired with --accent-ink #121212)." },
      { id: "status", label: "Status roles", role: "Reserved feedback hues (--ok #2fa36b, --warn #d49b27, --err #d94b3d)." },
      { id: "redundant-cue", label: "Non-color cue", role: "Text label, symbol, or border weight reinforcing semantic hue for accessibility." },
    ],
    confusedWith: [
      {
        slug: "design-tokens",
        difference: "Design tokens are the broader system of variables across spacing, type, radii, and color; color semantic roles are the naming architecture specifically for color intent.",
      },
      {
        slug: "oklch-color",
        difference: "OKLCH is the mathematical color format; color semantic roles define which functional UI slot each color fills.",
      },
      {
        slug: "wcag-contrast-ratio",
        difference: "Color semantic roles organize intent; WCAG contrast ratio ensures every foreground-background role pairing meets 4.5:1 or 3:1 legibility.",
      },
    ],
    agentPrompts: {
      vague: "Color the status badges green, yellow, and red.",
      precise:
        "Map status badges strictly to semantic tokens (--ok, --warn, --err) paired with an explicit status word and icon glyph so color is never the sole signifier, and keep --accent reserved for primary actions rather than errors.",
      verifyCmd: "vlint look http://localhost:5173/vocab/color-semantic-roles --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Bright status hue (--warn or --ok) used directly as text on light --paper fails 4.5:1",
        expectedSignal: "Status badges use dark ink on tinted fills or verified high-contrast ink tokens passing 4.5:1 AA.",
      },
    ],
    specimenKind: "surface-tokens",
    tokensUsed: ["--accent", "--accent-ink", "--ok", "--warn", "--err", "--code-ink-on-light", "--code-ink-on-dark"],
    cssPrimitives: ["var(--ok)", "var(--warn)", "var(--err)", "var(--accent)", "color-mix()"],
    faq: [
      {
        q: "Why should --warn amber or --ok green rarely be used directly as small text on light paper?",
        a: "Mid-luminance greens (`#2fa36b`) and yellows (`#d49b27`) often fall below 4.5:1 contrast against light `#ededeb` paper. Use them as a 3:1 indicator dot, border accent, or soft tinted pill carrying `--ink-dark` text.",
      },
      {
        q: "What makes a semantic color role different from a primitive palette token?",
        a: "A primitive token like `--orange-500` describes what the color looks like. A semantic role like `--accent` describes why it is applied, allowing themes or brand updates to swap values in one place.",
      },
    ],
    primaryKeyword: "color semantic roles design system",
    secondaryKeywords: ["semantic color tokens CSS", "WCAG 1.4.1 use of color", "status color accessibility"],
  },
  {
    slug: "dark-mode-inversion",
    term: "Dark-Mode Inversion",
    aka: ["dark theme remapping", "luminance polarity flip", "color-scheme light dark"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Dark-mode inversion remaps light-theme surface, ink, hairline, and elevation tokens onto dark canvases rather than applying a naive CSS `filter: invert(1)`. Effective dark themes use deep charcoal grounds (`--black: #121212`, `--dark: #232323`), soft off-white ink (`--ink-light: #f2f2f0`) to curb halation, lighter elevated cards, and `color-scheme: dark` for native scrollbars and form controls.",
    whenToUse: [
      "Building dual-theme web apps with `color-scheme: light dark`, `prefers-color-scheme: dark`, and CSS `light-dark()` token pairs.",
      "Preventing glowing text halation by pairing off-white `--ink-light` (`#f2f2f0`) with charcoal `--dark` (`#232323`) instead of pure `#ffffff` on `#000000`.",
      "Swapping inline code tint (`--code-ink-on-light: #7c2636` -> `--code-ink-on-dark: #d39aa4`) and hairline strokes (`--rule-on-light` -> `--rule-on-dark`) together.",
    ],
    whenNotToUse: [
      "Applying `filter: invert(1)` to the root element, which corrupts photographs, brand hues, and semantic status colors.",
      "Leaving native browser scrollbars, date pickers, or `<select>` popups bright white by omitting `color-scheme: dark`.",
    ],
    anatomy: [
      { id: "ground", label: "Charcoal canvas", role: "Low-glare dark surfaces (--black #121212 and --dark #232323)." },
      { id: "ink", label: "Soft light ink", role: "Off-white --ink-light (#f2f2f0) and --ink-light-muted (72% alpha) curbing halation." },
      { id: "elevation", label: "Upward elevation", role: "Cards step lighter than canvas with 1px --rule-on-dark strokes." },
      { id: "ua-chrome", label: "color-scheme: dark", role: "Signals the browser to theme native scrollbars, inputs, and form popups." },
    ],
    confusedWith: [
      {
        slug: "surface-hierarchy",
        difference: "Surface hierarchy defines tonal steps within one theme; dark-mode inversion reverses the elevation direction (darker canvas, lighter cards) and adjusts ink saturation.",
      },
      {
        slug: "wcag-contrast-ratio",
        difference: "Dark-mode inversion often breaks contrast silently on tinted code spans, muted copy, or badges; every dark pair must pass WCAG contrast independently.",
      },
      {
        slug: "low-contrast-surface",
        difference: "Low-contrast surface is the failure mode when dark-mode remapping forgets to swap dark ink or low-luminance wine code tint.",
      },
    ],
    agentPrompts: {
      vague: "Add dark mode to this page.",
      precise:
        "Declare color-scheme: dark on dark containers, remap backgrounds to var(--black) and var(--dark), ink to var(--ink-light) and var(--ink-light-muted), borders to var(--rule-on-dark), and inline code to var(--code-ink-on-dark), then verify zero contrast regressions in vlint --view dark.",
      verifyCmd: "vlint look http://localhost:5173/vocab/dark-mode-inversion --at desktop,desktop.dark",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Unconverted light-mode ink or code tint renders dark-on-dark in dark view",
        expectedSignal: "Running vlint with --view dark reports zero contrast failures across prose, code spans, and controls.",
      },
    ],
    specimenKind: "contrast-surface",
    tokensUsed: ["--black", "--dark", "--ink-light", "--ink-light-muted", "--rule-on-dark", "--code-ink-on-dark"],
    cssPrimitives: ["color-scheme: light dark", "light-dark()", "@media (prefers-color-scheme: dark)", "var(--ink-light)"],
    faq: [
      {
        q: "Why does pure white (#ffffff) on pure black (#000000) feel harder to read in dark mode?",
        a: "Extreme 21:1 contrast on emissive displays causes astigmatic halation, where bright strokes bleed into surrounding dark pixels and blur letter edges. Pairing `#f2f2f0` on `#232323` (~14:1) keeps AAA contrast without glare.",
      },
      {
        q: "Why did `--code-ink-on-light` (`#7c2636`) need a separate `--code-ink-on-dark` (`#d39aa4`) token?",
        a: "Deep wine `#7c2636` passes AA contrast on light `--paper` (`#ededeb`) but becomes unreadable (~1.8:1) on `#232323` dark surfaces. Lifting lightness and lowering chroma to `#d39aa4` preserves the same hue family at AA contrast.",
      },
    ],
    primaryKeyword: "dark mode inversion design tokens CSS",
    secondaryKeywords: ["color-scheme light dark CSS", "dark mode halation off-white", "light-dark() CSS function"],
  },
  {
    slug: "border-radius-nesting",
    term: "Border-Radius Nesting",
    aka: ["concentric corners", "nested radius math", "inner outer border-radius"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Border-radius nesting keeps curved corners visually concentric whenever a rounded child sits inside a padded rounded container by enforcing `innerRadius = max(0px, outerRadius - padding)` (or `outerRadius = innerRadius + padding`). Matching identical radii on both parent and child pinches the diagonal gap and makes corners look misaligned.",
    whenToUse: [
      "Placing rounded buttons, thumbnails, banners, or code blocks inside a padded card with `--radius: 12px`.",
      "Styling segmented controls where an active thumb pill sits 3px or 4px inside an outer rounded track.",
      "Calculating nested radii directly in CSS via `border-radius: calc(var(--radius) - var(--pad))` so spacing edits stay concentric automatically.",
    ],
    whenNotToUse: [
      "Children separated from the outer frame by padding larger than `outerRadius`: clamp the inner radius to `0px` or a deliberate small value (2px to 4px) instead of negative numbers.",
      "Full circular pill buttons (`9999px`) inside large square cards where concentricity does not apply because the shapes sit far from the outer corner.",
    ],
    anatomy: [
      { id: "outer", label: "Outer radius (R)", role: "Container corner radius such as --radius (12px) on a card or track." },
      { id: "padding", label: "Inset padding (P)", role: "Gap between outer container edge and nested child edge (e.g. 4px or 8px)." },
      { id: "inner", label: "Inner radius (R - P)", role: "Computed child radius sharing the exact geometric center point as outer R." },
      { id: "clamp", label: "Zero floor clamp", role: "max(0px, R - P) guard when padding exceeds the outer corner radius." },
    ],
    confusedWith: [
      {
        slug: "optical-alignment",
        difference: "Optical alignment nudges asymmetric glyphs by perceptual weight; border-radius nesting is exact Euclidean concentric-circle geometry (`r_in = r_out - pad`).",
      },
      {
        slug: "layout-projection",
        difference: "Layout projection corrects border-radius distortion dynamically during non-uniform scale animations; border-radius nesting sets static concentric radii across parent-child padding.",
      },
      {
        slug: "edge-sliver",
        difference: "Edge sliver is a tiny leftover visual gap or misalignment at container boundaries; incorrect nested radii create uneven diagonal corner wedges.",
      },
    ],
    agentPrompts: {
      vague: "The rounded image inside the rounded card looks off at the corners.",
      precise:
        "Enforce concentric border-radius nesting: set the outer card to border-radius: var(--radius) (12px) with padding: 6px, and compute the inner media box radius with border-radius: calc(var(--radius) - 6px) (6px).",
      verifyCmd: "vlint look http://localhost:5173/vocab/border-radius-nesting --at desktop",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Oversized child corner clips content or bleeds past outer rounded border",
        expectedSignal: "Concentric inner radius matches outer radius minus padding with zero corner bleed or clipped controls.",
      },
    ],
    specimenKind: "radius-nesting",
    tokensUsed: ["--radius", "--gutter", "--paper", "--dark", "--rule-on-light"],
    cssPrimitives: ["border-radius", "calc(var(--radius) - var(--pad))", "overflow: clip", "max()"],
    faq: [
      {
        q: "Why does using the same 12px border-radius on both a card and its padded child look wrong?",
        a: "Two arcs with equal radius separated by horizontal and vertical padding have different center points, so the diagonal gap between their corners widens visibly compared to the straight edges.",
      },
      {
        q: "What if padding is 16px and outer --radius is 12px?",
        a: "Since `12px - 16px` is negative, the child corner sits inside the straight region of the card. Either enlarge the outer radius to `inner + 16px` (for small chrome like tracks) or clamp the inner element to a modest 4px to 6px radius.",
      },
    ],
    primaryKeyword: "concentric border-radius nesting CSS formula",
    secondaryKeywords: ["innerRadius outerRadius minus padding", "nested card border-radius", "CSS calc border-radius"],
  },
  {
    slug: "visual-density",
    term: "Visual Density",
    aka: ["information density", "compact vs comfortable scale", "spacing density tokens"],
    discipline: "design",
    pillar: "surface",
    summary:
      "Visual density measures how much actionable information and whitespace occupy a given viewport area, controlled by parameterized padding, row height, font scale, and `--gutter` spacing tokens. High-density developer consoles pack more rows per screen on desktop pointers while preserving minimum 44px touch targets on coarse mobile screens.",
    whenToUse: [
      "Engineering dashboards, log viewers, data tables, and catalog grids where scanning many rows side by side cuts scrolling and context switching.",
      "Offering compact and comfortable density presets by swapping row-height and padding custom properties rather than rewriting layout CSS.",
      "Tightening desktop chrome under `@media (pointer: fine)` while expanding interactive controls to >= 44px under `@media (pointer: coarse)`.",
    ],
    whenNotToUse: [
      "Shrinking touch targets below 44x44px or body text below 14px on phones in the name of density, which triggers `vlint` `small-target` failures.",
      "Removing structural negative space between unrelated groups so headers, labels, and adjacent cards blur into one undifferentiated wall of text.",
    ],
    anatomy: [
      { id: "row-unit", label: "Row rhythm token", role: "Parameterized row height (32px compact, 40px default, 48px touch)." },
      { id: "gutter", label: "Grid gutter", role: "Consistent inter-card spacing (--gutter: 10px) separating distinct groups." },
      { id: "pointer-gate", label: "Pointer media gate", role: "@media (pointer: coarse) expanding hit areas without crowding touch screens." },
      { id: "group-gap", label: "Proximity ratio", role: "Outer section spacing >= 2x inner item spacing to keep hierarchy legible." },
    ],
    confusedWith: [
      {
        slug: "negative-space",
        difference: "Negative space is the deliberate empty area separating groups; visual density is the overall ratio of active data ink to negative space across a view.",
      },
      {
        slug: "touch-target-size",
        difference: "Touch target size sets the hard 44x44px accessibility floor for interactive controls; visual density must stay above that floor on touch devices.",
      },
      {
        slug: "cramped-touch-target",
        difference: "Cramped touch target is the defect introduced when aggressive visual density packs clickable controls too close together.",
      },
    ],
    agentPrompts: {
      vague: "Make the dashboard more compact so more rows fit on screen.",
      precise:
        "Tighten table row padding to 6px 10px and card gaps to var(--gutter) (10px) under @media (pointer: fine), keeping inner item gaps smaller than outer section gaps and preserving >= 44px tap targets on @media (pointer: coarse) mobile viewports.",
      verifyCmd: "vlint look http://localhost:5173/vocab/visual-density --at desktop,phone",
    },
    raRules: [
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Compact density mode shrinks mobile buttons below minimum touch size",
        expectedSignal: "Every interactive control meets minimum target geometry on phone viewports without cramped overlaps.",
      },
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Inconsistent ad-hoc spacing tokens break visual alignment across dense cards",
        expectedSignal: "Sibling columns and rows maintain uniform gutters derived from var(--gutter).",
      },
    ],
    specimenKind: "surface-tokens",
    tokensUsed: ["--gutter", "--paper", "--light", "--rule-on-light", "--font-mono"],
    cssPrimitives: ["gap: var(--gutter)", "@media (pointer: fine)", "@media (pointer: coarse)", "padding-block"],
    faq: [
      {
        q: "How can an interface have high information density without looking cluttered?",
        a: "Strip decorative borders, gradients, and redundant labels (high data-ink ratio), align values with monospace or tabular figures, and maintain strict proximity ratios where section gaps are at least double internal item gaps.",
      },
      {
        q: "How should visual density adapt between desktop and mobile?",
        a: "Use `@media (pointer: fine)` for compact 32px to 36px desktop rows and `@media (pointer: coarse)` to expand clickable row and button heights to at least 44px on touch screens.",
      },
    ],
    primaryKeyword: "visual density UI design engineering",
    secondaryKeywords: ["compact vs comfortable UI density", "pointer coarse touch target density", "data-ink ratio UI"],
  },
];
