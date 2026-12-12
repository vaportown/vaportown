// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabComparison } from "@vaportown/contracts";

export const DESIGN_COMPARISONS: readonly VocabComparison[] = [
  {
    slug: "popover-vs-tooltip",
    title: "Popover vs. Tooltip",
    discipline: "design",
    leftSlug: "popover",
    rightSlug: "tooltip",
    summary:
      "A popover is a click-triggered anchored overlay that holds interactive controls such as links, forms, or filter switches. A tooltip is a hover- and focus-triggered label that explains a single control in non-interactive text. Putting buttons inside a tooltip breaks keyboard tabbing, screen readers, and touch devices where hover does not exist.",
    decisionRule:
      "If the floating surface contains a clickable control, form input, or selectable text, build a popover; reserve tooltips for short read-only hints.",
    matrix: [
      {
        criterion: "Trigger",
        left: "Click, Enter, or Space on a visible trigger button",
        right: "Pointer hover or keyboard focus after a short delay",
      },
      {
        criterion: "Interactivity",
        left: "Holds buttons, links, inputs, and toggle controls",
        right: "Read-only text with zero focusable descendants",
      },
      {
        criterion: "Dismissal",
        left: "Escape key, outside click, or explicit close button",
        right: "Pointer leave, trigger blur, or Escape key",
      },
      {
        criterion: "Viewport risk",
        left: "Clips off-screen without collision flip and max-height",
        right: "Obscures adjacent controls when offset is too tight",
      },
      {
        criterion: "vlint verification",
        left: "Checks open popover for cut-off, contrast, and covered",
        right: "Checks focused trigger for spill, overlap, and contrast",
      },
    ],
    agentPrompt: {
      vague: "Add a hover tooltip on the Filter button with checkboxes and a Reset link.",
      precise:
        "Use a click-triggered Popover anchored to the Filter button with aria-expanded, viewport collision clamping, Escape and outside-click dismissal, checkboxes, and a Reset button.",
      verifyCmd:
        'npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow --then "await page.getByRole(\'button\', { name: \'Filter\' }).click()"',
    },
    faq: [
      {
        q: "Can a tooltip contain a Learn more link?",
        a: "No. Placing a link inside a hover tooltip traps pointer users who try to move onto the text and excludes touch screens. Convert the surface into a click-triggered popover with a button trigger.",
      },
      {
        q: "How should a tooltip expose its text to screen readers?",
        a: "Link the trigger to the tooltip node with aria-describedby when the tooltip supplements a visible label, or use aria-labelledby when an icon-only button relies on the tooltip for its accessible name.",
      },
      {
        q: "Why do popovers fail on 320px viewports?",
        a: "Fixed horizontal widths and unflipped left/right coordinates push popovers past the right edge. Clamp max-width to calc(100vw - 24px) and flip alignment when anchor space runs out.",
      },
    ],
    primaryKeyword: "popover vs tooltip",
  },
  {
    slug: "modal-vs-drawer",
    title: "Modal Dialog vs. Drawer",
    discipline: "design",
    leftSlug: "modal-dialog",
    rightSlug: "drawer",
    summary:
      "A modal dialog centers over a dimmed backdrop and blocks background interaction until the user completes or cancels a focused decision. A drawer slides in from the left or right viewport edge to house navigation, filters, or secondary inspection panels that hold taller scrollable content without losing full-height reading context.",
    decisionRule:
      "Use a modal dialog for short blocking decisions or confirmations; use a side drawer for scrollable navigation, multi-field inspectors, or persistent workspace tools.",
    matrix: [
      {
        criterion: "Geometry",
        left: "Centered box bounded to 420 to 640px max-width",
        right: "Full-height edge panel anchored left or right",
      },
      {
        criterion: "Content depth",
        left: "Short form, confirmation, or single-step workflow",
        right: "Tall scrollable lists, filters, or record inspectors",
      },
      {
        criterion: "Backdrop model",
        left: "Always modal with focus trap and inert background",
        right: "Modal on phones; optional non-modal pane on desktop",
      },
      {
        criterion: "Viewport risk",
        left: "Short heights clip footer buttons unless body scrolls",
        right: "Fixed widths exceed 320px and cause page-scroll",
      },
      {
        criterion: "vlint verification",
        left: "Checks cut-off, contrast, and focus-trap at 901x420",
        right: "Checks page-scroll, cut-off, and small-target at narrow",
      },
    ],
    agentPrompt: {
      vague: "Put the 14 repository filter controls in a popup box over the page.",
      precise:
        "Render the 14 repository filters in a right-anchored Drawer (width: min(380px, 100vw)) with an internal scrolling body, sticky Apply footer, focus trap on mobile, and Escape dismissal.",
      verifyCmd:
        'npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow --then "await page.getByRole(\'button\', { name: \'Filters\' }).click()"',
    },
    faq: [
      {
        q: "When should a drawer trap keyboard focus?",
        a: "Trap focus and mark background content inert whenever the drawer renders over a dimming backdrop, such as mobile navigation menus. Non-modal desktop inspectors beside a canvas should remain reachable via normal tab order.",
      },
      {
        q: "What makes a modal dialog fail on short laptop screens?",
        a: "Modals without max-height: calc(100dvh - 32px) and an internally scrollable body push their submit and cancel buttons below the viewport edge on 420px to 600px browser heights.",
      },
    ],
    primaryKeyword: "modal vs drawer",
  },
  {
    slug: "modal-vs-bottom-sheet",
    title: "Modal Dialog vs. Bottom Sheet",
    discipline: "design",
    leftSlug: "modal-dialog",
    rightSlug: "bottom-sheet",
    summary:
      "A modal dialog floats in the center of the viewport for desktop-first confirmations and focused forms. A bottom sheet rises from the lower screen edge within thumb reach on touch devices, supporting detent heights, drag-to-dismiss gestures, and safe-area bottom padding so home indicators never obscure primary actions.",
    decisionRule:
      "Render centered modal dialogs on desktop viewports and swap to a bottom sheet on phones when controls must stay inside thumb reach.",
    matrix: [
      {
        criterion: "Anchor edge",
        left: "Centered vertically and horizontally in viewport",
        right: "Anchored to bottom edge above the home indicator",
      },
      {
        criterion: "Ergonomics",
        left: "Pointer and keyboard friendly on wide viewports",
        right: "One-handed thumb reach on 320 to 430px screens",
      },
      {
        criterion: "Dismissal",
        left: "Escape key, close button, or backdrop click",
        right: "Downward drag handle, Escape key, or scrim tap",
      },
      {
        criterion: "Viewport risk",
        left: "Mobile virtual keyboard pushes centered box off-screen",
        right: "Home bar covers primary CTA without safe-area inset",
      },
      {
        criterion: "vlint verification",
        left: "Checks cut-off, covered, and contrast at desktop",
        right: "Checks safe-area, small-target, and cut-off at phone",
      },
    ],
    agentPrompt: {
      vague: "Show the mobile sort picker in a centered popup dialog.",
      precise:
        "Use ModalSheet so desktop renders a centered role='dialog' modal and viewports under 640px render a bottom sheet with max-height 85dvh, drag handle, and padding-bottom: env(safe-area-inset-bottom).",
      verifyCmd:
        'npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow --then "await page.getByRole(\'button\', { name: \'Sort\' }).click()"',
    },
    faq: [
      {
        q: "Should a bottom sheet still include an explicit Close button?",
        a: "Yes. Drag gestures are invisible to screen readers and difficult for motor-impaired users. Always provide a labeled Close button and Escape dismissal alongside drag-to-dismiss.",
      },
      {
        q: "How do I prevent iOS home indicators from covering sheet buttons?",
        a: "Add padding-bottom: max(16px, env(safe-area-inset-bottom)) to the bottom sheet footer and ensure viewport-fit=cover is declared when running fullscreen.",
      },
    ],
    primaryKeyword: "modal vs bottom sheet",
  },
  {
    slug: "drawer-vs-bottom-sheet",
    title: "Drawer vs. Bottom Sheet",
    discipline: "design",
    leftSlug: "drawer",
    rightSlug: "bottom-sheet",
    summary:
      "A drawer slides horizontally from the left or right viewport edge and occupies the full screen height, making it effective for navigation trees and detail editors. A bottom sheet rises vertically from the bottom edge with partial or expandable height, keeping the underlying canvas visible above the fold on mobile.",
    decisionRule:
      "Pick a side drawer for full-height navigation or desktop inspection; pick a bottom sheet for transient mobile action lists and pickers that preserve parent context.",
    matrix: [
      {
        criterion: "Slide axis",
        left: "Horizontal slide from left or right edge",
        right: "Vertical rise from the bottom viewport edge",
      },
      {
        criterion: "Height budget",
        left: "Full 100dvh vertical scrolling column",
        right: "Partial detents spanning 40% to 90% of viewport height",
      },
      {
        criterion: "Parent context",
        left: "Covers a full-height vertical slice of the screen",
        right: "Leaves top map, media, or page title visible above",
      },
      {
        criterion: "Viewport risk",
        left: "Hardcoded pixel widths overflow 320px narrow screens",
        right: "Footer buttons collide with env(safe-area-inset-bottom)",
      },
      {
        criterion: "vlint verification",
        left: "Checks page-scroll, cut-off, and contrast at narrow",
        right: "Checks safe-area, cut-off, and small-target at phone",
      },
    ],
    agentPrompt: {
      vague: "Slide in a panel on mobile when the user taps Share.",
      precise:
        "Open a bottom sheet on touch viewports for Share actions (height capped at 60dvh with safe-area padding) and keep the primary site navigation inside a full-height left drawer.",
      verifyCmd:
        'npx vlint look http://127.0.0.1:4173/ --at phone,narrow --then "await page.getByRole(\'button\', { name: \'Share\' }).click()"',
    },
    faq: [
      {
        q: "Can a desktop side drawer transform into a mobile bottom sheet?",
        a: "Yes. Record detail drawers and filter panels often dock on the right at desktop widths and dock at the bottom below 640px so touch users can dismiss them with a thumb swipe.",
      },
      {
        q: "When is a full-height mobile drawer better than a bottom sheet?",
        a: "Use a side drawer for hierarchical site navigation or multi-group settings where users expect full screen height and top-to-bottom scanning without accidental swipe dismissal while scrolling.",
      },
    ],
    primaryKeyword: "drawer vs bottom sheet",
  },
  {
    slug: "badge-vs-chip",
    title: "Badge vs. Chip",
    discipline: "design",
    leftSlug: "badge",
    rightSlug: "chip",
    summary:
      "A badge is a static, non-interactive status or count indicator attached to a row, icon, or heading, such as unread counts or build states. A chip is an interactive compact control that toggles filters, triggers selections, or removes chosen values with a keyboard-focusable dismiss button and explicit accessible name.",
    decisionRule:
      "If clicking or pressing Delete changes state, render a chip with button semantics; if the pill only reports status or a count, render a non-interactive badge.",
    matrix: [
      {
        criterion: "Interactivity",
        left: "Read-only status indicator or numeric counter",
        right: "Clickable toggle, filter choice, or removable value",
      },
      {
        criterion: "Semantics",
        left: "Non-focusable <span> or live status text",
        right: "<button> with aria-pressed or nested remove button",
      },
      {
        criterion: "Target size",
        left: "Compact height (18 to 22px) because it is not tapped",
        right: "At least 24x24px hit area; 36 to 44px on touch views",
      },
      {
        criterion: "Visual risk",
        left: "Faint tinted fills drop text contrast below 4.5:1",
        right: "Tiny close icons inside chips trigger small-target",
      },
      {
        criterion: "vlint verification",
        left: "Checks painted contrast and text spill",
        right: "Checks small-target, no-name, and contrast",
      },
    ],
    agentPrompt: {
      vague: "Render status pills and clickable filter pills with the same Badge component.",
      precise:
        "Use StatusBadge (non-interactive <span>) for build state labels and dedicated <button aria-pressed> filter chips with minimum 32px touch height and explicit aria-label on any dismiss icon.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,phone.dark",
    },
    faq: [
      {
        q: "Why should a non-interactive badge never use a button element?",
        a: "Wrapping a static status badge in a button adds dead Tab stops for keyboard users and creates a false signifier that looks clickable yet performs no action.",
      },
      {
        q: "How do I size the remove icon inside a removable filter chip?",
        a: "Give the remove button at least a 24x24 CSS pixel hit box with spacing from adjacent chips, and set an explicit accessible name such as 'Remove TypeScript filter'.",
      },
    ],
    primaryKeyword: "badge vs chip",
  },
  {
    slug: "chip-vs-tag",
    title: "Chip vs. Tag",
    discipline: "design",
    leftSlug: "chip",
    rightSlug: "tag",
    summary:
      "A chip is an interactive input or filter control that users toggle, select, or dismiss inside toolbars and multi-select fields. A tag is a categorical metadata label attached to an article, issue, or repository to classify content and optionally navigate to a filtered index without mutating the record itself.",
    decisionRule:
      "Use chips for active user controls that toggle filters or edit multi-value inputs; use tags for passive taxonomy labels that categorize content or link to topic archives.",
    matrix: [
      {
        criterion: "Primary role",
        left: "Interactive filter toggle or editable input token",
        right: "Taxonomy label classifying an article or record",
      },
      {
        criterion: "HTML element",
        left: "<button aria-pressed> or removable token control",
        right: "<span> metadata or <a href> topic archive link",
      },
      {
        criterion: "State effect",
        left: "Mutates active filter query or form selection array",
        right: "Describes item; links navigate without mutating data",
      },
      {
        criterion: "Placement",
        left: "Filter bars, search headers, and multi-select inputs",
        right: "Card footers, article headers, and issue metadata rows",
      },
      {
        criterion: "vlint verification",
        left: "Checks small-target, no-name, and contrast",
        right: "Checks contrast, spill, and wrap overlap at narrow",
      },
    ],
    agentPrompt: {
      vague: "Add tags at the top of the catalog to filter results and tags on each card.",
      precise:
        "Render the top filter bar as toggle chips (<button aria-pressed>) with 8px gap and 32px height, and render each card's topic labels as read-only tags (<span>) or archive links (<a>).",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow",
    },
    faq: [
      {
        q: "When does a tag become a chip?",
        a: "A tag becomes a chip as soon as the user can toggle it on or off in place, reorder it, or remove it from a record or active filter state.",
      },
      {
        q: "Should clickable topic tags use buttons or anchor links?",
        a: "Use an anchor (<a href='/vocab?pillar=layout'>) when clicking navigates to a URL the user can bookmark or open in a new tab. Use a button chip when toggling an in-place filter state.",
      },
    ],
    primaryKeyword: "chip vs tag",
  },
  {
    slug: "tabs-vs-segmented-control",
    title: "Tabs vs. Segmented Control",
    discipline: "design",
    leftSlug: "tabs",
    rightSlug: "segmented-control",
    summary:
      "Tabs switch between distinct content panels inside a shared section using the WAI-ARIA tablist pattern and arrow-key roving focus. A segmented control is a compact pill group of two to five mutually exclusive options that switches a view mode, scale, or filter state inside one continuous workspace without replacing page structure.",
    decisionRule:
      "Use tabs when each choice swaps a distinct panel of content; use a segmented control when two to five mutually exclusive options change a mode or setting.",
    matrix: [
      {
        criterion: "WAI-ARIA model",
        left: "role='tablist', role='tab', and role='tabpanel'",
        right: "role='radiogroup' or grouped toggle buttons",
      },
      {
        criterion: "Effect on page",
        left: "Replaces the associated panel below the tab bar",
        right: "Switches view mode, billing cycle, or unit in place",
      },
      {
        criterion: "Option count",
        left: "2 to 7 sections; may scroll horizontally on phones",
        right: "2 to 5 concise labels held inside one bounded track",
      },
      {
        criterion: "Viewport risk",
        left: "Long labels clip or force horizontal page-scroll",
        right: "Too many segments crush hit targets below 24px",
      },
      {
        criterion: "vlint verification",
        left: "Checks cut-off, page-scroll, and active contrast",
        right: "Checks small-target, spill, and off-center labels",
      },
    ],
    agentPrompt: {
      vague: "Add tabs to toggle between Monthly and Annual pricing and tabs for Overview, Spec, and FAQ.",
      precise:
        "Use a two-option segmented control (role='radiogroup') for the Monthly/Annual billing toggle, and use @vaportown/ui Tabs (role='tablist' with arrow-key roving) for Overview, Spec, and FAQ panels.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow",
    },
    faq: [
      {
        q: "How many options fit inside a segmented control?",
        a: "Keep segmented controls to two to five short labels (one or two words each). Once labels wrap or exceed five choices, switch to tabs, a dropdown, or a combobox.",
      },
      {
        q: "Should URL navigation links use role='tab'?",
        a: "No. Page-level navigation that changes the route belongs inside <nav> with <a> links and aria-current='page'. Reserve role='tab' for in-page panels controlled by arrow keys.",
      },
    ],
    primaryKeyword: "tabs vs segmented control",
  },
  {
    slug: "checkbox-vs-switch-toggle",
    title: "Checkbox vs. Switch Toggle",
    discipline: "design",
    leftSlug: "checkbox",
    rightSlug: "switch-toggle",
    summary:
      "A checkbox selects one or more items in a form or list and usually waits for a Save or Submit button before applying changes, supporting an indeterminate mixed state. A switch toggle models a binary on/off system setting that takes effect immediately upon activation without a separate submit step.",
    decisionRule:
      "Use a switch toggle only when flipping the control commits the setting immediately; use a checkbox when the choice waits for form submission or supports mixed parent states.",
    matrix: [
      {
        criterion: "Commit timing",
        left: "Deferred until user clicks Save or Submit",
        right: "Takes effect immediately on click or Space press",
      },
      {
        criterion: "Supported states",
        left: "Checked, unchecked, and indeterminate (mixed)",
        right: "Strictly binary: aria-checked true or false",
      },
      {
        criterion: "Semantics",
        left: "<input type='checkbox'> bound to a visible <label>",
        right: "<button role='switch' aria-checked='true|false'>",
      },
      {
        criterion: "Common usage",
        left: "Multi-select lists, table rows, terms acceptance",
        right: "Independent system preferences in Settings views",
      },
      {
        criterion: "vlint verification",
        left: "Checks no-name, small-target, and label contrast",
        right: "Checks no-name, track contrast, and small-target",
      },
    ],
    agentPrompt: {
      vague: "Use toggle switches for all checkboxes in the signup form and settings panel.",
      precise:
        "Use native <input type='checkbox'> controls inside the deferred signup form, and use <button role='switch' aria-checked> controls only for instant-apply toggles in the Settings drawer.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,phone.dark",
    },
    faq: [
      {
        q: "Can a switch toggle represent a partially selected parent group?",
        a: "No. Switches represent binary on/off hardware states and have no mixed state. Use a checkbox with the indeterminate DOM property (aria-checked='mixed') for select-all parents.",
      },
      {
        q: "Should a switch label change wording when flipped?",
        a: "Keep the label static (for example, 'Desktop notifications') and let the switch thumb position plus aria-checked communicate state. Changing the verb on toggle makes the current state ambiguous.",
      },
    ],
    primaryKeyword: "checkbox vs switch toggle",
  },
  {
    slug: "alert-banner-vs-toast-notification",
    title: "Alert Banner vs. Toast Notification",
    discipline: "design",
    leftSlug: "alert-banner",
    rightSlug: "toast-notification",
    summary:
      "An alert banner sits inline in document flow to communicate persistent system status, billing failures, or form errors that stay visible until resolved or dismissed. A toast notification floats briefly in a viewport corner to confirm a non-blocking background action such as copying a link or saving a draft.",
    decisionRule:
      "Never put critical errors or required recovery instructions in an auto-dismissing toast; render them in a persistent inline alert banner that survives scrolling and reloads.",
    matrix: [
      {
        criterion: "Persistence",
        left: "Remains visible until resolved or dismissed by user",
        right: "Auto-dismisses after 4 to 6 seconds unless hovered",
      },
      {
        criterion: "Layout flow",
        left: "Inline block that pushes page content below it",
        right: "Fixed viewport overlay floating over page corners",
      },
      {
        criterion: "Accessibility",
        left: "role='alert' or region with persistent recovery links",
        right: "role='status' aria-live='polite' without stealing focus",
      },
      {
        criterion: "Viewport risk",
        left: "Long inline errors wrap tightly on 320px viewports",
        right: "Corner stack covers bottom-right buttons on phones",
      },
      {
        criterion: "vlint verification",
        left: "Checks contrast, cut-off, and spill across themes",
        right: "Checks covered controls, overlap, and contrast",
      },
    ],
    agentPrompt: {
      vague: "Show a toast when payment fails and another toast when the user copies an API key.",
      precise:
        "Render the payment failure in a persistent inline AnnouncementBanner (role='alert') with a Retry payment button, and use ToastProvider (role='status', 4s timeout) only for the 'Copied API key' confirmation.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow",
    },
    faq: [
      {
        q: "Why are error messages harmful inside auto-dismissing toasts?",
        a: "Users reading an error code, copying a diagnostic ID, or navigating with a screen reader lose the message before acting on it. Errors require a persistent inline alert banner.",
      },
      {
        q: "How can a toast avoid covering mobile footer actions?",
        a: "Anchor mobile toasts above sticky footers or at the top safe-area edge, limit the visible stack to two items, and verify with vlint that no underlying button reports a covered finding.",
      },
    ],
    primaryKeyword: "alert banner vs toast notification",
  },
  {
    slug: "dropdown-menu-vs-combobox",
    title: "Dropdown Menu vs. Combobox",
    discipline: "design",
    leftSlug: "dropdown-menu",
    rightSlug: "combobox",
    summary:
      "A dropdown menu opens a finite list of commands or navigation links from a button trigger using role='menu' and arrow-key navigation. A combobox pairs a text input with a filterable listbox so users can type to narrow dozens or thousands of options and select a value inside a form or search bar.",
    decisionRule:
      "Use a dropdown menu for 3 to 12 immediate commands or navigation links; use a combobox whenever the user must search, filter, or enter a value from a large set.",
    matrix: [
      {
        criterion: "Trigger control",
        left: "Button opening an anchored command or link list",
        right: "Text input paired with a live-filtered listbox popup",
      },
      {
        criterion: "WAI-ARIA role",
        left: "role='menu' containing role='menuitem' rows",
        right: "role='combobox' with aria-controls='listbox-id'",
      },
      {
        criterion: "Option volume",
        left: "3 to 12 grouped actions or navigation routes",
        right: "15 to 10,000+ searchable records or form values",
      },
      {
        criterion: "Keyboard model",
        left: "Up/Down arrows, Home/End, Enter, and Escape",
        right: "Typing filters live; aria-activedescendant tracks row",
      },
      {
        criterion: "vlint verification",
        left: "Checks cut-off, covered, and contrast on open menu",
        right: "Checks combobox semantics, no-name, and cut-off",
      },
    ],
    agentPrompt: {
      vague: "Build a dropdown for picking among 180 timezones and another dropdown for account actions.",
      precise:
        "Implement the 180-timezone picker as an accessible Combobox (role='combobox' + aria-autocomplete='list' + role='listbox' with empty-state recovery) and implement account actions with @vaportown/ui DropdownMenu.",
      verifyCmd:
        'npx vlint look http://127.0.0.1:4173/ --at desktop,phone --then "await page.getByRole(\'combobox\').click()"',
    },
    faq: [
      {
        q: "Should a form value selector use role='menu'?",
        a: "No. WAI-ARIA reserves role='menu' for action menus like File or Edit. Value pickers in forms should use native <select>, a listbox button, or role='combobox' when filterable.",
      },
      {
        q: "What should a combobox show when a search query matches zero options?",
        a: "Display an explicit zero-match row inside the listbox (for example, 'No matching timezones') and keep the input focused so the user can backspace or press Escape to recover.",
      },
    ],
    primaryKeyword: "dropdown menu vs combobox",
  },
  {
    slug: "sticky-vs-fixed-positioning",
    title: "Sticky vs. Fixed Positioning",
    discipline: "design",
    leftSlug: "sticky-positioning",
    rightSlug: "fixed-positioning",
    summary:
      "Sticky positioning keeps an element in normal document flow until scroll reaches its offset threshold, then pins it inside the bounds of its nearest scrolling ancestor. Fixed positioning removes the element from document flow altogether and locks it to the viewport across the entire page, requiring manual spacing to avoid covering controls.",
    decisionRule:
      "Use position: sticky for section headers, table headers, and scoped sidebars that must stop at their container boundary; use position: fixed only for global chrome pinned to the viewport.",
    matrix: [
      {
        criterion: "Document flow",
        left: "Keeps its natural height in layout before sticking",
        right: "Removed from flow; sibling content shifts underneath",
      },
      {
        criterion: "Pinning boundary",
        left: "Stops scrolling at the end of its containing block",
        right: "Stays locked to viewport across the entire document",
      },
      {
        criterion: "Common pitfall",
        left: "Breaks silently if any ancestor sets overflow: hidden",
        right: "Covers scrolled buttons and keyboard focus targets",
      },
      {
        criterion: "Anchor jump fix",
        left: "Needs scroll-margin-top on anchored headings",
        right: "Needs body padding offset plus scroll-margin-top",
      },
      {
        criterion: "vlint verification",
        left: "Checks covered findings across half-screen scroll steps",
        right: "Checks covered, overlap, and safe-area on phone",
      },
    ],
    agentPrompt: {
      vague: "Make the table of contents sidebar and top navbar stay fixed while scrolling.",
      precise:
        "Use position: sticky with top: var(--header-h) on the table of contents sidebar (verifying no ancestor sets overflow: hidden; use overflow: clip if needed) and reserve position: fixed only for global overlays, adding scroll-margin-top on all section headings.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow",
    },
    faq: [
      {
        q: "Why does position: sticky stop working inside a parent wrapper?",
        a: "Any ancestor with overflow: hidden, auto, or scroll creates a new scroll container that traps the sticky element. Replace overflow: hidden with overflow: clip when you only want visual clipping.",
      },
      {
        q: "How does vlint detect broken fixed headers or cookie bars?",
        a: "vlint scrolls through the document in half-screen steps and hit-tests the center of every interactive control; if a fixed bar intercepts pointer hits, vlint reports a covered finding naming both elements.",
      },
    ],
    primaryKeyword: "sticky vs fixed positioning",
  },
  {
    slug: "bento-grid-vs-masonry-layout",
    title: "Bento Grid vs. Masonry Layout",
    discipline: "design",
    leftSlug: "bento-grid",
    rightSlug: "masonry-layout",
    summary:
      "A bento grid arranges heterogeneous feature tiles on an explicit two-dimensional CSS Grid where cards span integer column and row tracks to form a closed rectangle. A masonry layout packs variable-height items sequentially into vertical columns with staggered row edges, trading predictable horizontal reading order for dense vertical packing of mixed media.",
    decisionRule:
      "Choose a bento grid for intentional editorial hierarchies and dashboards with bounded card spans; choose masonry only for variable-aspect visual feeds where vertical packing outweighs row alignment.",
    matrix: [
      {
        criterion: "Track structure",
        left: "Explicit 2D CSS Grid column and row spans",
        right: "Column tracks with staggered vertical item baselines",
      },
      {
        criterion: "Reading order",
        left: "Predictable row-by-row visual and DOM tab order",
        right: "Column packing can diverge from DOM keyboard sequence",
      },
      {
        criterion: "Content fit",
        left: "Curated feature cards, KPIs, and product diagrams",
        right: "Variable-aspect photography, clips, or note feeds",
      },
      {
        criterion: "Viewport risk",
        left: "Uncollapsed col-span rules overflow 320px viewports",
        right: "Unsized images trigger layout-shift during load",
      },
      {
        criterion: "vlint verification",
        left: "Checks uneven-gutter, page-scroll, and cut-off",
        right: "Checks image aspect ratio, overlap, and layout-shift",
      },
    ],
    agentPrompt: {
      vague: "Arrange the six product overview cards in a cool masonry bento layout.",
      precise:
        "Use a 12-column CSS Bento Grid on desktop with explicit grid-column and grid-row spans that collapse to a single-column stack below 720px, preserving DOM reading order and uniform 16px gaps.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,tablet,phone,narrow",
    },
    faq: [
      {
        q: "Why do CSS columns break keyboard navigation in masonry feeds?",
        a: "CSS multi-column layout (column-count) flows items top-to-bottom down column one before column two, so Tab order jumps vertically down the entire page instead of scanning across the top row.",
      },
      {
        q: "How should a desktop bento grid collapse on phones?",
        a: "Reset all explicit grid-column and grid-row spans to span 1 inside a single-column grid below 640px so no spanned tile forces sideways page scrolling.",
      },
    ],
    primaryKeyword: "bento grid vs masonry layout",
  },
  {
    slug: "flex-truncation-vs-line-clamp",
    title: "Flex Truncation vs. Line Clamp",
    discipline: "design",
    leftSlug: "flex-truncation",
    rightSlug: "line-clamp",
    summary:
      "Flex truncation shortens a single line of text inside a flex row using min-width: 0, white-space: nowrap, overflow: hidden, and text-overflow: ellipsis so sibling icons or counts stay aligned. Line clamp caps multi-line paragraphs to N visible lines via -webkit-line-clamp while letting text wrap naturally across lines before appending an ellipsis.",
    decisionRule:
      "Apply flex truncation with min-width: 0 for single-line titles, breadcrumbs, and table cells; apply line-clamp for multi-line card summaries and descriptions that need two to four lines.",
    matrix: [
      {
        criterion: "Line count",
        left: "Strictly one horizontal line with trailing ellipsis",
        right: "Configurable 2 to N wrapped lines before ellipsis",
      },
      {
        criterion: "Required CSS",
        left: "min-width: 0; white-space: nowrap; text-overflow: ellipsis",
        right: "display: -webkit-box; -webkit-line-clamp: N; overflow: hidden",
      },
      {
        criterion: "Classic bug",
        left: "Missing min-width: 0 lets flex item push past parent",
        right: "Tight line-height clips descenders on the final line",
      },
      {
        criterion: "Content safety",
        left: "Expose full string on detail view or title attribute",
        right: "Never clamp error text or legal disclosures",
      },
      {
        criterion: "vlint verification",
        left: "Checks spill, cut-off, and page-scroll at narrow",
        right: "Checks cut-off and line overlap across viewports",
      },
    ],
    agentPrompt: {
      vague: "Truncate the repo name in the header row and shorten the card description so cards match.",
      precise:
        "Apply flex truncation (min-width: 0, flex: 1, white-space: nowrap, overflow: hidden, text-overflow: ellipsis) to the repo name beside its status badge, and apply a 3-line -webkit-line-clamp with overflow: hidden on card descriptions.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow",
    },
    faq: [
      {
        q: "Why does text-overflow: ellipsis fail inside a flexbox row?",
        a: "Flex items default to min-width: auto, which refuses to shrink below the intrinsic width of unbroken text. Setting min-width: 0 on the truncating flex item and its intermediate flex parents enables shrinking.",
      },
      {
        q: "Does vlint flag intentional ellipsis truncation as a cut-off bug?",
        a: "No. vlint distinguishes deliberate text-overflow: ellipsis and -webkit-line-clamp rules from accidental overflow clipping, so intentional truncation stays quiet while unstyled overflow still fails.",
      },
    ],
    primaryKeyword: "flex truncation vs line clamp",
  },
  {
    slug: "easing-functions-vs-spring-physics",
    title: "Easing Functions vs. Spring Physics",
    discipline: "design",
    leftSlug: "easing-functions",
    rightSlug: "spring-physics",
    summary:
      "Easing functions animate a property over a fixed duration along a cubic-bezier curve, which makes opacity fades, hover color shifts, and choreographed timelines predictable. Spring physics integrates stiffness, damping, and mass from live pointer velocity, keeping dragged sheets, drawers, and gesture-driven transitions continuous when interrupted mid-flight.",
    decisionRule:
      "Use cubic-bezier easing for deterministic CSS transitions like color and opacity; use spring physics when motion inherits pointer velocity or must reverse continuously on mid-flight interruption.",
    matrix: [
      {
        criterion: "Parameters",
        left: "Duration in ms plus cubic-bezier control points",
        right: "Stiffness, damping ratio, mass, and initial velocity",
      },
      {
        criterion: "Interruption",
        left: "Restarts curve and can cause a sharp velocity jump",
        right: "Preserves live momentum and redirects continuously",
      },
      {
        criterion: "Best fit",
        left: "Opacity fades, hover states, indicator slides",
        right: "Drag-to-dismiss sheets, swipe cards, magnetic snaps",
      },
      {
        criterion: "Reduced motion",
        left: "Drop to 0ms or instant opacity dissolve",
        right: "Snap directly to resting coordinates without bounce",
      },
      {
        criterion: "vlint verification",
        left: "Checks settled layout and reduced-motion compliance",
        right: "Checks resting geometry, overlap, and reduced-motion",
      },
    ],
    agentPrompt: {
      vague: "Make the card hover and draggable sheet animations feel bouncier and smoother.",
      precise:
        "Use a 160ms ease-out cubic-bezier(0.2, 0.8, 0.2, 1) CSS transition for hover borders and color shifts, drive the draggable mobile sheet with critically damped spring physics preserving release velocity, and disable spatial motion under prefers-reduced-motion: reduce.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,phone.motion",
    },
    faq: [
      {
        q: "Should opacity or color ever use an underdamped spring?",
        a: "No. Overshooting opacity above 1 or below 0 clamps invisibly and makes colors flicker. Use cubic-bezier easing for opacity and color, and reserve springs for transform translation and scale.",
      },
      {
        q: "What damping ratio avoids distracting oscillation in UI springs?",
        a: "Aim for critical damping (ratio around 0.85 to 1.0) on productivity controls like drawers and tabs so the surface settles quickly without repeated bouncing.",
      },
    ],
    primaryKeyword: "easing functions vs spring physics",
  },
  {
    slug: "affordance-vs-signifier",
    title: "Affordance vs. Signifier",
    discipline: "design",
    leftSlug: "affordance",
    rightSlug: "signifier",
    summary:
      "An affordance is the actual action a control supports based on its DOM behavior and capabilities, such as clicking a button, dragging a handle, or typing into an input. A signifier is the perceptible visual or non-visual cue, such as a border, underline, cursor, or label, that communicates that affordance to the user.",
    decisionRule:
      "Pair every interactive affordance with an unmistakable signifier, and never style static text with button borders or link underlines that promise an action the DOM does not execute.",
    matrix: [
      {
        criterion: "Definition",
        left: "Actual interaction capability wired into the element",
        right: "Perceptible cue signaling where and how to interact",
      },
      {
        criterion: "UI examples",
        left: "Click handler, draggable divider, keyboard shortcut",
        right: "Button border, link underline, drag grip dots, chevron",
      },
      {
        criterion: "Failure mode",
        left: "Hidden gesture or click zone with zero visible cue",
        right: "False signifier: static badge styled like a button",
      },
      {
        criterion: "Accessibility",
        left: "Native role, keyboard support, and reachable hit box",
        right: "Accessible name, contrast ratio, and state indicator",
      },
      {
        criterion: "vlint verification",
        left: "Checks covered controls and small-target reachability",
        right: "Checks contrast, no-name, and focus-ring visibility",
      },
    ],
    agentPrompt: {
      vague: "Improve the affordances on the pricing table and split pane divider.",
      precise:
        "Add a visible drag-grip signifier, 16px hit area, and col-resize cursor to the resizable split-view divider, and remove button-like border hover styles from non-interactive plan badges so they do not act as false signifiers.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,phone.dark",
    },
    faq: [
      {
        q: "What is a false signifier in web interfaces?",
        a: "A false signifier is a visual cue that implies interactivity where none exists, such as underlined headings that are not links or static badges using the same accent fill and hover cursor as primary buttons.",
      },
      {
        q: "Why does relying on hover cursors fail as a primary signifier?",
        a: "Touch devices and keyboard navigation never trigger pointer hover. Signifiers must remain legible in the resting state through typography, borders, icons, and contrast.",
      },
    ],
    primaryKeyword: "affordance vs signifier",
  },
  {
    slug: "elevation-and-shadow-vs-hairline-border",
    title: "Elevation and Shadow vs. Hairline Border",
    discipline: "design",
    leftSlug: "elevation-and-shadow",
    rightSlug: "hairline-border",
    summary:
      "Elevation and shadow lift floating surfaces like popovers, modals, and menus above the base plane using layered blur and tonal step shifts. Hairline borders draw crisp 1px structural rules between sibling panels, cards, and table rows on the same plane, keeping boundaries legible in dark mode where drop shadows disappear into charcoal backgrounds.",
    decisionRule:
      "Use hairline borders to separate co-planar cards, tables, and sidebars; combine a 1px border with layered shadow only for elevated overlays floating above other content.",
    matrix: [
      {
        criterion: "Spatial plane",
        left: "Signals z-axis lift above the underlying canvas",
        right: "Divides sibling regions sitting on the same plane",
      },
      {
        criterion: "Dark mode",
        left: "Dark shadows blend into charcoal #121212 surfaces",
        right: "Low-alpha light 1px rule stays crisp on dark fills",
      },
      {
        criterion: "Best fit",
        left: "Popovers, dropdown menus, modals, dragged cards",
        right: "Cards, data tables, toolbars, split-view panes",
      },
      {
        criterion: "Visual risk",
        left: "Overflow containers clip wide blur radii awkwardly",
        right: "Hardcoded RGBA rules vanish across light/dark flips",
      },
      {
        criterion: "vlint verification",
        left: "Checks contrast and cut-off in light and dark views",
        right: "Checks contrast and uneven-gutter across themes",
      },
    ],
    agentPrompt: {
      vague: "Add heavy drop shadows around every card and sidebar panel so they pop.",
      precise:
        "Separate co-planar cards and sidebars with a 1px var(--rule) hairline border and tonal var(--surface-sub) fill; reserve layered box-shadow plus 1px border strictly for floating popovers, menus, and modals.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,phone.dark",
    },
    faq: [
      {
        q: "Why do floating menus still need a 1px border in dark mode?",
        a: "A dark shadow cast over a #121212 background has almost zero luminance delta. Pairing the shadow with a low-alpha 1px light border token keeps the floating edge legible in both light and dark themes.",
      },
      {
        q: "Should hairline borders use 0.5px CSS values?",
        a: "Avoid 0.5px borders on standard 1x displays where browsers round them unevenly or drop lines altogether. Use 1px solid var(--rule) with calibrated alpha or neutral ink tokens.",
      },
    ],
    primaryKeyword: "elevation shadow vs hairline border",
  },
  {
    slug: "focus-ring-vs-focus-visible",
    title: "Focus Ring vs. :focus-visible",
    discipline: "design",
    leftSlug: "focus-ring",
    rightSlug: "focus-visible",
    summary:
      "A focus ring is the visible outline drawn around the currently focused interactive element so keyboard users know where Tab and Enter will act. The :focus-visible CSS pseudo-class is the browser heuristic that activates that focus ring for keyboard navigation and text inputs while suppressing noisy outlines on mouse clicks.",
    decisionRule:
      "Style an unmistakable high-contrast focus ring with :focus-visible instead of removing outlines globally, keeping keyboard navigation visible without flashing rings on pointer clicks.",
    matrix: [
      {
        criterion: "Role",
        left: "Visible painted outline marking the active control",
        right: "CSS pseudo-class deciding when to show that ring",
      },
      {
        criterion: "Mouse click",
        left: "Flashes on every click if bound directly to :focus",
        right: "Suppressed on clicked buttons; kept on text inputs",
      },
      {
        criterion: "Keyboard Tab",
        left: "Must pass 3:1 contrast against adjacent colors",
        right: "Matches deterministically on Tab, Shift+Tab, arrows",
      },
      {
        criterion: "Clipping risk",
        left: "overflow: hidden slices outer box-shadow outlines",
        right: "Global outline: none disables focus visibility",
      },
      {
        criterion: "vlint verification",
        left: "Checks focus-ring visibility and painted contrast",
        right: "Checks keyboard focus states with --then Tab steps",
      },
    ],
    agentPrompt: {
      vague: "Remove the ugly browser outline on buttons when clicked.",
      precise:
        "Never set outline: none globally; instead reset :focus:not(:focus-visible) and paint a 2px solid var(--accent) outline with 2px outline-offset on :focus-visible so keyboard navigation meets WCAG 2.2 contrast.",
      verifyCmd:
        'npx vlint look http://127.0.0.1:4173/ --at desktop,phone.dark --then "await page.keyboard.press(\'Tab\')"',
    },
    faq: [
      {
        q: "Why is outline preferred over box-shadow for focus rings?",
        a: "CSS outline stays visible in Windows Forced Colors and High Contrast modes, whereas box-shadow is stripped by the browser. Outline also avoids shifting box layout geometry.",
      },
      {
        q: "How do I stop overflow: hidden cards from clipping focus rings?",
        a: "Either apply outline-offset: -2px inside full-bleed tiles or avoid overflow: hidden on wrappers that directly hug focusable buttons and links.",
      },
    ],
    primaryKeyword: "focus ring vs focus-visible",
  },
  {
    slug: "optical-alignment-vs-baseline-grid",
    title: "Optical Alignment vs. Baseline Grid",
    discipline: "design",
    leftSlug: "optical-alignment",
    rightSlug: "baseline-grid",
    summary:
      "Optical alignment adjusts an element by one to two pixels away from its geometric bounding box so asymmetric shapes like play triangles, icons, or curved capitals look centered to the human eye. A baseline grid locks line heights and vertical spacing across columns to a repeating vertical rhythm such as 4px or 8px.",
    decisionRule:
      "Set macro layout rhythm and multi-column typography on a shared baseline grid, then apply targeted optical alignment offsets only to asymmetric icons, rounded glyphs, and play buttons.",
    matrix: [
      {
        criterion: "Scope",
        left: "Micro offset on individual icons, glyphs, or shapes",
        right: "Macro vertical cadence across columns and sections",
      },
      {
        criterion: "Mechanism",
        left: "1 to 2px shift based on perceived visual weight",
        right: "Shared line-height and 4px/8px spacing multiples",
      },
      {
        criterion: "Best fit",
        left: "Play triangles, Nerd glyphs beside labels, round caps",
        right: "Multi-column docs, tables, forms, side-by-side copy",
      },
      {
        criterion: "Visual risk",
        left: "Unverified icon shifts break vertical label centering",
        right: "Arbitrary margins drift baselines across columns",
      },
      {
        criterion: "vlint verification",
        left: "Checks off-center on icons and single-line buttons",
        right: "Checks uneven-gutter and vertical alignment rhythm",
      },
    ],
    agentPrompt: {
      vague: "Nudge the icons and card spacing around until the page looks balanced.",
      precise:
        "Lock card padding, vertical margins, and line heights to the 4px spacing scale so adjacent columns share a baseline grid, and apply a +1px optical x-offset only to the triangular Play glyph inside its circular button.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone",
    },
    faq: [
      {
        q: "Why does a mathematically centered play triangle look shifted left?",
        a: "A right-pointing triangle concentrates more pixel area near its left base than its right tip. Shifting it 1 to 2px toward the tip aligns its visual center of mass with a circular button.",
      },
      {
        q: "How does vlint catch misaligned icons beside button labels?",
        a: "vlint compares the vertical midpoint of inline icons against the rendered line box of adjacent text and reports an off-center finding when the offset exceeds tolerance.",
      },
    ],
    primaryKeyword: "optical alignment vs baseline grid",
  },
  {
    slug: "skeleton-loader-vs-progress-bar",
    title: "Skeleton Loader vs. Progress Bar",
    discipline: "design",
    leftSlug: "skeleton-loader",
    rightSlug: "progress-bar",
    summary:
      "A skeleton loader renders muted wireframe blocks matching the exact dimensions of incoming cards, rows, or text so initial page loads hold layout geometry and prevent cumulative layout shift. A progress bar reports measurable completion or active duration for explicit operations like file uploads, builds, or multi-step exports.",
    decisionRule:
      "Show a dimension-matched skeleton loader while hydrating page structure; show a progress bar with numeric status whenever the user waits on a discrete workflow with trackable progress.",
    matrix: [
      {
        criterion: "Signal shown",
        left: "Incoming page layout geometry; unknown exact duration",
        right: "Measurable completion percent or active workflow phase",
      },
      {
        criterion: "Best fit",
        left: "Initial route hydration, feeds, cards, and data rows",
        right: "Uploads, exports, installs, and quota meters",
      },
      {
        criterion: "Layout stability",
        left: "Reserves exact final box height to stop layout shift",
        right: "Compact horizontal track inside bar, card, or modal",
      },
      {
        criterion: "Accessibility",
        left: "aria-busy='true' on region; aria-hidden on bone blocks",
        right: "role='progressbar' with aria-valuenow, min, and max",
      },
      {
        criterion: "vlint verification",
        left: "Checks layout-shift and reduced-motion shimmer",
        right: "Checks no-name, contrast, and cut-off on meter text",
      },
    ],
    agentPrompt: {
      vague: "Show a loading bar while the dashboard cards load and a spinner during CSV export.",
      precise:
        "Render dimension-matched skeleton cards (aria-busy='true', static fill under prefers-reduced-motion) while dashboard rows fetch, and render a determinate role='progressbar' with tabular numerals for the CSV export.",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,phone.dark",
    },
    faq: [
      {
        q: "Why do mismatched skeleton heights make loading feel worse?",
        a: "If skeleton rows are shorter or taller than the hydrated content, the page jumps as soon as data arrives, causing cumulative layout shift and moving buttons under the pointer.",
      },
      {
        q: "Should skeleton shimmer animations run when reduced motion is enabled?",
        a: "No. Replace animated shimmer sweeps with a static low-contrast placeholder fill whenever prefers-reduced-motion: reduce is active.",
      },
    ],
    primaryKeyword: "skeleton loader vs progress bar",
  },
  {
    slug: "accordion-vs-tabs",
    title: "Accordion vs. Tabs",
    discipline: "design",
    leftSlug: "accordion",
    rightSlug: "tabs",
    summary:
      "An accordion stacks collapsible sections vertically so users can inspect headings in sequence and open one or several panels simultaneously on narrow screens. Tabs arrange sibling views horizontally in a single strip and reveal one panel at a time, minimizing vertical page height when users switch back and forth between equal sections.",
    decisionRule:
      "Use tabs when users compare a small set of peer views in place; use an accordion when users need to open multiple sections at once or read long headings on narrow screens.",
    matrix: [
      {
        criterion: "Orientation",
        left: "Vertical stack of collapsible disclosure headers",
        right: "Horizontal tab bar above one shared panel slot",
      },
      {
        criterion: "Multi-open",
        left: "Can keep multiple sections expanded for comparison",
        right: "Displays strictly one active tabpanel at a time",
      },
      {
        criterion: "Mobile fit",
        left: "Wraps long headings vertically without sideways scroll",
        right: "Long tab labels risk cut-off or horizontal overflow",
      },
      {
        criterion: "Semantics",
        left: "Heading button with aria-expanded and aria-controls",
        right: "role='tablist', role='tab', and role='tabpanel'",
      },
      {
        criterion: "vlint verification",
        left: "Checks small-target, contrast, and cut-off on headers",
        right: "Checks page-scroll, cut-off, and spill at 320px",
      },
    ],
    agentPrompt: {
      vague: "Put the 10 FAQ items in tabs and put the three code examples in an accordion.",
      precise:
        "Render the 10 FAQ items with @vaportown/ui Accordion (vertical disclosure buttons with aria-expanded) and render the three short code-language examples with @vaportown/ui Tabs (role='tablist').",
      verifyCmd: "npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow",
    },
    faq: [
      {
        q: "How many tabs are too many before switching to an accordion or sidebar?",
        a: "More than five to seven tabs rarely fit on a single row without wrapping or clipping on narrow screens. Switch to a vertical accordion or left navigation list once section labels grow long or numerous.",
      },
      {
        q: "Can tabs collapse into an accordion on mobile viewports?",
        a: "Yes, for content-heavy sections like product specifications or pricing FAQ where horizontal tab scrolling hides choices. Keep short two- to three-item code tabs horizontal across all widths.",
      },
    ],
    primaryKeyword: "accordion vs tabs",
  },
  {
    slug: "context-menu-vs-dropdown-menu",
    title: "Context Menu vs. Dropdown Menu",
    discipline: "design",
    leftSlug: "context-menu",
    rightSlug: "dropdown-menu",
    summary:
      "A context menu opens at the pointer coordinates on right-click or Shift+F10 to expose shortcuts scoped to the clicked row, canvas object, or text selection. A dropdown menu opens anchored to a visible trigger button, ensuring every action remains discoverable on touch screens and accessible without guessing hidden click targets.",
    decisionRule:
      "Expose every essential action inside a visible dropdown menu or toolbar first; add a context menu only as a power-user accelerator for pointer and keyboard workflows.",
    matrix: [
      {
        criterion: "Trigger",
        left: "Right-click, Shift+F10, or target menu key",
        right: "Click, tap, or Enter on a visible trigger button",
      },
      {
        criterion: "Discoverability",
        left: "Hidden until invoked; invisible to first-time users",
        right: "Always visible via overflow icon or labeled button",
      },
      {
        criterion: "Touch support",
        left: "Poor; long-press collides with OS text selection",
        right: "Direct tap target on phones and tablets",
      },
      {
        criterion: "Positioning",
        left: "Spawns at pointer (x, y) clamped to viewport edges",
        right: "Anchored to trigger rect with flip and collision shift",
      },
      {
        criterion: "vlint verification",
        left: "Checks viewport clamp, contrast, and cut-off on open",
        right: "Checks small-target, no-name, and covered trigger",
      },
    ],
    agentPrompt: {
      vague: "Put Rename, Duplicate, and Delete in a right-click menu on each table row.",
      precise:
        "Add a visible row actions DropdownMenu button (aria-label='Actions for <row>', 32x32px minimum target) exposing Rename, Duplicate, and Delete, and optionally mirror the same menu items on right-click with viewport edge clamping.",
      verifyCmd:
        'npx vlint look http://127.0.0.1:4173/ --at desktop,phone --then "await page.getByRole(\'button\', { name: /Actions/ }).first().click()"',
    },
    faq: [
      {
        q: "Should a web app ever hijack the browser's native right-click menu everywhere?",
        a: "No. Overriding contextmenu globally breaks Copy, Open Link in New Tab, and Inspect Element. Scope custom context menus strictly to specialized canvas items, tree rows, or table rows.",
      },
      {
        q: "How should keyboard users open a custom context menu?",
        a: "Support Shift+F10 and the ContextMenu key on the focused row, and ensure every command inside the context menu is also reachable through a visible dropdown button.",
      },
    ],
    primaryKeyword: "context menu vs dropdown menu",
  },
  {
    slug: "undo-vs-destructive-action-guard",
    title: "Undo vs. Destructive Action Guard",
    discipline: "design",
    leftSlug: "undo-vs-confirm",
    rightSlug: "destructive-action-guard",
    summary:
      "An undo pattern executes a reversible action immediately and provides a persistent or timed Undo control so users keep momentum without repetitive modal interruptions. A destructive action guard blocks irreversible operations such as deleting a production database or revoking credentials with explicit confirmation, impact summary, and typed or secondary verification.",
    decisionRule:
      "Default to instant execution with undo for any reversible action; require a destructive action guard only when deletion, billing, or revocation cannot be rolled back.",
    matrix: [
      {
        criterion: "Reversibility",
        left: "Reversible via soft delete, archive, or command stack",
        right: "Irreversible data destruction, billing, or key revocation",
      },
      {
        criterion: "User friction",
        left: "Zero upfront modal; instant result with Undo button",
        right: "Deliberate confirmation modal stating exact blast radius",
      },
      {
        criterion: "Habit risk",
        left: "Eliminates modal fatigue and reflexive Confirm clicks",
        right: "Mitigates reflex clicks with non-default focus or typing",
      },
      {
        criterion: "Failure mode",
        left: "Undo control disappears before user can react",
        right: "Generic 'Are you sure?' prompt hides what gets deleted",
      },
      {
        criterion: "vlint verification",
        left: "Checks toast covered, contrast, and small-target",
        right: "Checks modal focus-trap, contrast, and cut-off",
      },
    ],
    agentPrompt: {
      vague: "Show an 'Are you sure?' confirm dialog for archiving an item and deleting the workspace.",
      precise:
        "Archive items immediately with an 8-second Undo toast button (pausing timer on hover/focus), and guard irreversible workspace deletion with a destructive modal that names the workspace, lists dependent records, focuses Cancel by default, and requires typing the workspace slug.",
      verifyCmd:
        'npx vlint look http://127.0.0.1:4173/ --at desktop,phone,narrow --then "await page.getByRole(\'button\', { name: \'Delete workspace\' }).click()"',
    },
    faq: [
      {
        q: "Which button should receive initial focus in a destructive confirmation dialog?",
        a: "Focus the safe Cancel button (or the confirmation text input when typed verification is required) so pressing Enter accidentally never triggers irreversible deletion.",
      },
      {
        q: "How long should an Undo toast stay actionable?",
        a: "Keep Undo controls visible for at least 6 to 8 seconds, pause the countdown while hovered or focused, and provide a Trash or Archive view for recovery after the toast closes.",
      },
    ],
    primaryKeyword: "undo vs destructive action guard",
  },
];
