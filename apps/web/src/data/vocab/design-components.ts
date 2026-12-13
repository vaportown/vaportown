// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";

/**
 * Design Engineering: Components and Primitives (32 terms).
 * Interactive UI controls, overlays, navigation structures, and feedback surfaces.
 */
export const DESIGN_COMPONENT_TERMS: readonly VocabTerm[] = [
  {
    slug: "popover",
    term: "Popover",
    aka: ["anchored overlay", "floating panel", "disclosure popup", "callout panel"],
    discipline: "design",
    pillar: "components",
    summary:
      "A popover is a non-modal floating container anchored to a trigger element that reveals interactive controls, compact forms, or secondary metadata without blocking the underlying page. Unlike a modal dialog, a popover stays spatially tied to its trigger, repositions on viewport collisions, and closes on outside pointer clicks or Escape.",
    whenToUse: [
      "Expose compact interactive controls such as filter fields, date pickers, or color swatches near the trigger that activated them.",
      "Display rich supplementary details with links or action buttons that require pointer or keyboard interaction inside the floating surface.",
      "Keep the surrounding workspace visible and scrollable while the user edits a localized setting.",
    ],
    whenNotToUse: [
      "Do not use a popover for critical confirmations or multi-step forms that require blocking background interaction; use a modal dialog.",
      "Do not use a popover for passive single-line labels triggered on hover; use a tooltip instead.",
      "Do not render a vertical command list of menu items in a generic popover when menu keyboard navigation is needed; use a dropdown menu.",
    ],
    anatomy: [
      { id: "trigger", label: "Anchor Trigger", role: "Interactive button carrying aria-expanded and aria-controls that opens the floating surface." },
      { id: "surface", label: "Floating Surface", role: "Portaled container rendered in the top layer or document body with fixed viewport coordinates." },
      { id: "arrow", label: "Directional Caret", role: "Optional geometric pointer aligning the panel edge to the center of the trigger." },
      { id: "content", label: "Interactive Body", role: "Scrollable interior housing form controls, links, or structured details with bounded max-height." },
    ],
    confusedWith: [
      { slug: "tooltip", difference: "Tooltips show non-interactive hint text on hover or focus, whereas popovers open on click and hold focusable controls." },
      { slug: "dropdown-menu", difference: "Dropdown menus enforce arrow-key roving focus across discrete actions, while popovers hold arbitrary interactive layouts." },
      { slug: "modal-dialog", difference: "Modal dialogs center over an inert backdrop and trap focus; popovers stay anchored to a trigger and allow light dismissal." },
    ],
    agentPrompts: {
      vague: "Add a little popup box when you click the filter icon.",
      precise:
        "Implement an anchored Popover portaled to document.body with position: fixed, automatic viewport flip when bottom clearance is under 240px, Escape-to-dismiss returning focus to the trigger, and outside-click dismissal without trapping page scroll.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Popover clipped by ancestor overflow",
        expectedSignal: "Portal the floating surface outside overflow: hidden containers so zero controls clip.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Sticky header or sibling layer occludes popover controls",
        expectedSignal: "Assign a dedicated overlay z-index tier above sticky chrome so hit-testing reaches every button.",
      },
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Unclamped popover pushes viewport into horizontal scroll",
        expectedSignal: "Clamp left offset within 8px viewport margins so the floating panel stays inside the layout viewport.",
      },
    ],
    specimenKind: "popover",
    uiComponent: "Popover",
    tokensUsed: ["--page", "--ink-dark", "--rule", "--accent", "--font-mono"],
    cssPrimitives: ["position: fixed", "anchor-name", "position-anchor", "popover", "z-index", "max-height"],
    faq: [
      {
        q: "When should I use a popover instead of a modal dialog?",
        a: "Use a popover when the workflow is scoped to one control and the user benefits from seeing the surrounding page. Switch to a modal dialog when the interaction interrupts the workflow, requires an explicit decision, or holds a complex form.",
      },
      {
        q: "How do I stop a popover from being clipped inside a scrollable card?",
        a: "Render the popover surface through a DOM portal into document.body or use the native HTML Popover API top layer. Positioning it with viewport coordinates prevents ancestor overflow: hidden or transform rules from clipping the panel.",
      },
      {
        q: "Should a popover trap keyboard focus?",
        a: "Non-modal popovers should move focus into the panel on open and return focus to the trigger on Escape, while allowing Tab to exit naturally or close the panel. Strict focus trapping belongs to modal dialogs.",
      },
    ],
    primaryKeyword: "popover ui component",
    secondaryKeywords: ["popover vs tooltip", "popover vs modal", "anchored popover css", "html popover api"],
  },
  {
    slug: "tooltip",
    term: "Tooltip",
    aka: ["hover tip", "hint bubble", "infotip", "shortcut hint"],
    discipline: "design",
    pillar: "components",
    summary:
      "A tooltip is a brief, non-interactive floating label that appears on pointer hover or keyboard focus to clarify an icon button, truncated label, or keyboard shortcut. Tooltips never contain clickable controls, stay out of the tab order, and dismiss immediately when the pointer leaves or Escape is pressed.",
    whenToUse: [
      "Provide a visible text label and keyboard shortcut for an icon-only toolbar button that already carries an accessible name.",
      "Clarify an abbreviated column header, metric unit, or disabled control reason in under twelve words.",
      "Expose keyboard chord hints next to compact controls without cluttering the resting interface.",
    ],
    whenNotToUse: [
      "Do not place links, copy buttons, or multi-sentence instructions inside a tooltip; use a popover.",
      "Do not rely on tooltips to convey essential information on touch devices where hover does not exist.",
      "Do not duplicate the visible text of a button inside a tooltip with identical wording.",
    ],
    anatomy: [
      { id: "trigger", label: "Trigger Element", role: "Focusable button or link referenced via aria-describedby while the tooltip is open." },
      { id: "bubble", label: "Tooltip Surface", role: "High-contrast floating box carrying role='tooltip' with pointer-events: none or hover-safe bridge." },
      { id: "kbd", label: "Shortcut Keycap", role: "Optional monospace keycap badge pairing the label with its keyboard trigger." },
    ],
    confusedWith: [
      { slug: "popover", difference: "Popovers open on click and contain interactive elements; tooltips open on hover or focus and contain plain text only." },
      { slug: "badge", difference: "Badges stay permanently visible inline to communicate status or counts, while tooltips appear transiently on focus or hover." },
    ],
    agentPrompts: {
      vague: "Show a tooltip on hover over the icon buttons.",
      precise:
        "Wrap each icon-only button in Tooltip with role='tooltip', aria-describedby binding, 400ms open delay, instant subsequent warmup across sibling triggers, Escape dismissal, and viewport-clamped fixed positioning.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop",
    },
    raRules: [
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Icon button relies on hover tooltip without accessible name",
        expectedSignal: "Bind aria-label or visible text on the button itself so assistive tools read a name before hover.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Tooltip text fails WCAG AA contrast over dark bubble",
        expectedSignal: "Maintain at least 4.5:1 painted pixel contrast between tooltip ink and background.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Tooltip clipped at viewport edge or table container boundary",
        expectedSignal: "Portal tooltip to document.body and flip placement when top or side space is insufficient.",
      },
    ],
    specimenKind: "tooltip",
    uiComponent: "Tooltip",
    tokensUsed: ["--black", "--ink-light", "--font-mono", "--rule"],
    cssPrimitives: ["position: fixed", "pointer-events: none", "z-index", "transition", "white-space: nowrap"],
    faq: [
      {
        q: "Why should tooltips never contain clickable links or buttons?",
        a: "Tooltips open on hover or focus and sit outside the keyboard tab order. If a user tries to move the pointer onto a link or tab to a button inside a tooltip, the surface collapses or fails WCAG 1.4.13 hoverable and dismissible rules.",
      },
      {
        q: "How should tooltips behave on touch screens?",
        a: "Touch interfaces have no reliable hover state, so tooltips must never hide required labels or critical actions. Use visible labels on touch layouts or move supplementary explanations into an inline caption or click-triggered popover.",
      },
    ],
    primaryKeyword: "tooltip ui design",
    secondaryKeywords: ["tooltip vs popover", "accessible tooltip aria", "tooltip hover delay", "icon button tooltip"],
  },
  {
    slug: "modal-dialog",
    term: "Modal Dialog",
    aka: ["modal", "dialog box", "modal sheet", "lightbox dialog"],
    discipline: "design",
    pillar: "components",
    summary:
      "A modal dialog is a blocking overlay rendered above an inert backdrop that interrupts the current screen to demand a focused decision, form submission, or destructive confirmation. A compliant modal dialog traps keyboard focus inside its container, prevents background scrolling, closes on Escape, and restores focus to its opener.",
    whenToUse: [
      "Require explicit confirmation before an irreversible or destructive action such as deleting a workspace or revoking an API key.",
      "Collect a focused, self-contained input payload that cannot proceed until the user submits or cancels.",
      "Present critical session expiration, authentication, or permission prompts that block further work.",
    ],
    whenNotToUse: [
      "Do not open a modal dialog for routine inspection or quick edits that benefit from viewing underlying data; use a drawer or split view.",
      "Do not stack multiple modal dialogs on top of each other to simulate a multi-step wizard; use a stepper inside one dialog.",
      "Do not use a modal dialog for passive system announcements; use an alert banner or toast notification.",
    ],
    anatomy: [
      { id: "backdrop", label: "Inert Backdrop", role: "Full-viewport scrim dimming the page while marking background content inert." },
      { id: "container", label: "Dialog Surface", role: "Centered element with role='dialog', aria-modal='true', and aria-labelledby." },
      { id: "header", label: "Title and Close Bar", role: "Heading naming the decision alongside a 44px-equivalent dismiss button." },
      { id: "footer", label: "Action Footer", role: "Sticky bottom bar pairing the primary verb action with a cancel button." },
    ],
    confusedWith: [
      { slug: "drawer", difference: "Drawers anchor to a viewport edge for contextual inspection or deep forms, while modal dialogs center to demand an immediate decision." },
      { slug: "popover", difference: "Popovers attach to a trigger and leave the page interactive; modal dialogs block the entire page behind an inert scrim." },
      { slug: "bottom-sheet", difference: "Bottom sheets anchor to the bottom viewport edge with swipe-to-dismiss gestures on touch screens instead of centered desktop framing." },
    ],
    agentPrompts: {
      vague: "Make a confirmation modal when the user clicks Delete.",
      precise:
        "Use ModalSheet with role='dialog', aria-modal='true', aria-labelledby pointing to the title, body scroll lock, Tab/Shift+Tab focus trap, Escape dismissal, focus restoration to the trigger button, and an explicit destructive primary label.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Dialog action buttons covered by fixed footer or backdrop mis-layering",
        expectedSignal: "Layer the dialog container above the scrim and verify primary and cancel buttons pass hit-testing.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Tall modal body overflows short phone viewport without internal scroll",
        expectedSignal: "Constrain dialog max-height to 90dvh with overflow-y: auto on the body region.",
      },
      {
        finding: "focus-trap",
        status: "planned",
        defectLabel: "Keyboard Tab escapes open modal into background links",
        expectedSignal: "Mark background siblings inert and cycle Tab between the first and last focusable controls.",
      },
    ],
    specimenKind: "modal-dialog",
    uiComponent: "ModalSheet",
    tokensUsed: ["--page", "--black", "--ink-dark", "--accent", "--rule"],
    cssPrimitives: ["dialog::backdrop", "position: fixed", "inset: 0", "inert", "max-height: 90dvh", "overscroll-behavior: contain"],
    faq: [
      {
        q: "What makes a modal dialog accessible by keyboard and screen reader?",
        a: "Set role='dialog' and aria-modal='true' (or use native HTML <dialog> with showModal()), connect the title with aria-labelledby, trap Tab navigation inside the dialog, mark background content inert, close on Escape, and return focus to the trigger when closed.",
      },
      {
        q: "Should clicking the backdrop always dismiss a modal dialog?",
        a: "Allow backdrop clicks to dismiss informational or read-only modals. For modals containing unsaved form input or destructive confirmations, disable backdrop dismissal or prompt before discarding entered data.",
      },
    ],
    primaryKeyword: "modal dialog component",
    secondaryKeywords: ["modal vs drawer", "accessible modal dialog", "html dialog element", "modal focus trap"],
  },
  {
    slug: "drawer",
    term: "Drawer",
    aka: ["slide-over", "side sheet", "off-canvas panel", "flyout panel"],
    discipline: "design",
    pillar: "components",
    summary:
      "A drawer is an edge-anchored panel that slides in from the left or right edge of the viewport to reveal navigation menus, detail inspectors, or multi-field editors without leaving the current route. Drawers can be modal over a dimmed scrim or non-modal alongside a live workspace.",
    whenToUse: [
      "Display deep record details, activity logs, or secondary forms while keeping the underlying list or table anchored in context.",
      "House collapsed primary site navigation on narrow mobile viewports where horizontal header links wrap or overflow.",
      "Support multi-field configuration panels that require full viewport height and a sticky save footer.",
    ],
    whenNotToUse: [
      "Do not use a drawer for brief two-button confirmations; a centered modal dialog focuses attention faster.",
      "Do not use a modal drawer when users must continuously compare and edit two panes side by side; use a persistent split view.",
      "Do not trigger a side drawer from the bottom of a mobile phone when thumb reach matters; use a bottom sheet.",
    ],
    anatomy: [
      { id: "scrim", label: "Optional Scrim", role: "Semi-transparent overlay dimming the main canvas for modal drawers." },
      { id: "panel", label: "Edge-Anchored Panel", role: "Full-height surface sliding from inline-start or inline-end with bounded width." },
      { id: "header", label: "Sticky Header", role: "Fixed top region holding the panel title, contextual subtitle, and close button." },
      { id: "body", label: "Scrollable Body", role: "Vertically scrolling content pane with overscroll-behavior: contain." },
    ],
    confusedWith: [
      { slug: "modal-dialog", difference: "Modal dialogs center in the viewport for short interrupting decisions, whereas drawers span full viewport height along an edge for taller content." },
      { slug: "bottom-sheet", difference: "Bottom sheets slide up from the bottom edge with drag detents for mobile thumb reach; drawers slide horizontally from the side." },
      { slug: "split-view", difference: "Split views allocate persistent layout grid columns to both panes, while drawers overlay the page temporarily." },
    ],
    agentPrompts: {
      vague: "Slide in a side panel when someone clicks a row.",
      precise:
        "Render a right-anchored Drawer at max-width 480px (100vw on viewports under 640px), translating along translateX on the compositor, with overscroll-behavior: contain, sticky header and footer, Escape dismissal, and focus restoration to the triggering table row.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Closed off-screen drawer widens document scroll width",
        expectedSignal: "Unmount closed drawers or hide them with inert and visibility: hidden so off-canvas transforms never trigger horizontal scroll.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Drawer close button or footer CTA covered by sticky site header",
        expectedSignal: "Portal the drawer above the header stacking tier so hit-testing reaches every control inside the panel.",
      },
      {
        finding: "safe-area",
        status: "planned",
        defectLabel: "Drawer footer buttons collide with mobile home indicator",
        expectedSignal: "Pad drawer bottom actions with env(safe-area-inset-bottom) on touch viewports.",
      },
    ],
    specimenKind: "drawer",
    uiComponent: "Drawer",
    tokensUsed: ["--page", "--black", "--ink-dark", "--rule", "--pad-x"],
    cssPrimitives: ["position: fixed", "inset-block: 0", "transform: translateX()", "overscroll-behavior: contain", "100dvh"],
    faq: [
      {
        q: "When should a drawer be modal versus non-modal?",
        a: "Use a modal drawer with a scrim on mobile navigation and focused edit forms so background clicks dismiss the panel without activating underlying controls. Use a non-modal drawer on wide desktop screens when users need to click rows in the main table to swap the inspector content.",
      },
      {
        q: "Why do off-canvas drawers sometimes cause horizontal page scroll?",
        a: "Translating a closed drawer past the right viewport edge with transform: translateX(100%) inside a non-clipped container expands document.documentElement.scrollWidth. Unmount the drawer when closed or render it inside a fixed top-layer container.",
      },
    ],
    primaryKeyword: "drawer ui component",
    secondaryKeywords: ["slide over panel", "drawer vs modal", "side sheet ui", "off canvas drawer css"],
  },
  {
    slug: "bottom-sheet",
    term: "Bottom Sheet",
    aka: ["action sheet", "mobile drawer", "pull-up sheet", "tray"],
    discipline: "design",
    pillar: "components",
    summary:
      "A bottom sheet is a mobile-first overlay anchored to the bottom edge of the viewport that surfaces contextual actions, filters, or details within thumb reach. Bottom sheets support vertical drag gestures across snap detents, respect safe-area insets, and adapt into centered modals or popovers on desktop screens.",
    whenToUse: [
      "Present contextual action menus, sort options, or mobile filter controls where bottom-edge thumb reach beats top-corner triggers.",
      "Replace desktop popovers and hover menus on narrow touch viewports under 640px.",
      "Show map locations, media queues, or secondary details that users can peek at half height and expand to full height.",
    ],
    whenNotToUse: [
      "Do not show a full-width bottom sheet on wide desktop monitors where controls sit far from the cursor; switch to a modal dialog or popover.",
      "Do not block critical single-tap error acknowledgments behind drag gestures without an explicit close button.",
    ],
    anatomy: [
      { id: "handle", label: "Drag Grabber", role: "Centered pill indicator signaling vertical drag affordance alongside an accessible close control." },
      { id: "surface", label: "Sheet Surface", role: "Bottom-anchored panel with rounded top corners and safe-area bottom padding." },
      { id: "scroll-area", label: "Scroll Region", role: "Internal scrollable content that coordinates handoff between list scroll and sheet drag." },
      { id: "scrim", label: "Backdrop Scrim", role: "Tappable dark overlay dismissing the sheet on pointer down." },
    ],
    confusedWith: [
      { slug: "drawer", difference: "Drawers anchor to left or right edges at full height, whereas bottom sheets rise from the bottom edge with vertical height detents." },
      { slug: "modal-dialog", difference: "Modal dialogs float centered in the viewport; bottom sheets dock flush against the bottom safe area for one-handed touch ergonomics." },
    ],
    agentPrompts: {
      vague: "Make the filter popup a mobile bottom sheet on phones.",
      precise:
        "Implement BottomSheet below 640px anchored to bottom: 0 with rounded top corners (16px), a visible close button plus 36x4px grabber handle, snap detents at 50% and 90% dvh, overscroll-behavior: contain, and padding-bottom: max(16px, env(safe-area-inset-bottom)).",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at phone",
    },
    raRules: [
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Bottom sheet action rows too narrow or tight for touch taps",
        expectedSignal: "Give every row at least 44px height and clear spacing so adjacent items never trigger small-target.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Sheet content clips beneath mobile browser address bar or home bar",
        expectedSignal: "Size max-height against 100dvh and apply safe-area-inset-bottom inside the scroll container.",
      },
      {
        finding: "safe-area",
        status: "planned",
        defectLabel: "Primary sheet CTA overlaps iOS home indicator gesture strip",
        expectedSignal: "Reserve env(safe-area-inset-bottom) below the sticky footer button.",
      },
    ],
    specimenKind: "bottom-sheet",
    uiComponent: "BottomSheet",
    tokensUsed: ["--page", "--black", "--ink-dark", "--rule", "--gutter"],
    cssPrimitives: ["position: fixed", "inset-inline: 0", "bottom: 0", "env(safe-area-inset-bottom)", "100dvh", "touch-action: none"],
    faq: [
      {
        q: "Does a bottom sheet still need a visible close button if users can swipe it down?",
        a: "Yes. Assistive technologies, keyboard users, and users with motor impairments cannot rely on swipe gestures alone. Always include an accessible dismiss button and Escape handling alongside drag-to-dismiss.",
      },
      {
        q: "How do I prevent page scroll behind an open bottom sheet on iOS Safari?",
        a: "Set overscroll-behavior: contain on the sheet's scroll container, lock body scroll while the modal sheet is open, and use dynamic viewport units (dvh) so the sheet adjusts without jitter when browser toolbars collapse.",
      },
    ],
    primaryKeyword: "bottom sheet ui component",
    secondaryKeywords: ["bottom sheet vs modal", "mobile bottom sheet css", "bottom sheet drag detents", "action sheet ui"],
  },
  {
    slug: "command-palette",
    term: "Command Palette",
    aka: ["command menu", "quick switcher", "cmd+k menu", "action launcher"],
    discipline: "design",
    pillar: "components",
    summary:
      "A command palette is a keyboard-first modal launcher opened via a global shortcut such as Cmd+K or Ctrl+K that filters navigation routes, commands, and workspace entities through a single search input. It uses fuzzy matching, grouped result lists, and arrow-key execution without requiring pointer input.",
    whenToUse: [
      "Give power users instant keyboard access to dozens of routes, actions, and settings across a dense application.",
      "Unify cross-entity search (documents, files, commands, shortcuts) behind one predictable entry point.",
      "Expose secondary actions without crowding the top navigation bar with buttons.",
    ],
    whenNotToUse: [
      "Do not hide primary navigation exclusively inside a command palette for first-time visitors; keep visible links alongside it.",
      "Do not use a command palette to pick a single field value inside a form; use a combobox.",
    ],
    anatomy: [
      { id: "input", label: "Search Combobox Input", role: "Autofocused text field with role='combobox', aria-controls, and aria-activedescendant." },
      { id: "groups", label: "Categorized Result List", role: "Scrollable role='listbox' partitioned into labeled command groups." },
      { id: "item", label: "Command Row", role: "Focusable or active-descendant option showing icon, label, context badge, and shortcut keycaps." },
      { id: "footer", label: "Keyboard Hint Bar", role: "Bottom legend summarizing arrow navigation, Enter to run, and Escape to close." },
    ],
    confusedWith: [
      { slug: "combobox", difference: "A combobox binds a single form field value inline, whereas a command palette launches global navigation and imperative actions in a modal overlay." },
      { slug: "dropdown-menu", difference: "Dropdown menus display a fixed short list anchored to a button; command palettes filter large heterogeneous action sets with live search." },
    ],
    agentPrompts: {
      vague: "Add a Cmd+K search modal for the site.",
      precise:
        "Implement CommandMenu bound to Cmd+K and Ctrl+K (ignoring inputs unless Escape is pressed), backed by role='combobox' and role='listbox', fuzzy filtering across grouped actions, Up/Down cycling with scrollIntoView, Enter execution, and focus restoration on close.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "combobox",
        status: "enforced",
        defectLabel: "Command input aria-controls or aria-activedescendant points to missing option",
        expectedSignal: "Keep aria-activedescendant synchronized with a visible mounted option ID on every query update.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Long command labels or shortcut keycaps clip at narrow widths",
        expectedSignal: "Set min-width: 0 on label flex cells and keep shortcut keycaps flex-shrink: 0.",
      },
      {
        finding: "focus-trap",
        status: "planned",
        defectLabel: "Tab moves focus outside the open command palette",
        expectedSignal: "Trap focus inside the dialog shell and return focus to the previous element on Escape.",
      },
    ],
    specimenKind: "command-palette",
    uiComponent: "CommandMenu",
    tokensUsed: ["--black", "--ink-light", "--accent", "--rule", "--font-mono"],
    cssPrimitives: ["position: fixed", "max-height", "overflow-y: auto", "scroll-margin-block", "display: flex"],
    faq: [
      {
        q: "Should the command palette shortcut work while typing inside a form input?",
        a: "Cmd+K or Ctrl+K can open the palette from most screens, while single-key shortcuts like slash (/) must be suppressed whenever focus sits inside an input, textarea, select, or contenteditable element.",
      },
      {
        q: "What ARIA pattern fits a command palette best?",
        a: "Combine a modal dialog wrapper with an ARIA 1.2 combobox pattern: the text input holds role='combobox', aria-expanded='true', and aria-activedescendant pointing to the highlighted role='option' inside role='listbox'.",
      },
    ],
    primaryKeyword: "command palette ui",
    secondaryKeywords: ["cmd k menu design", "command menu react", "command palette accessibility", "quick switcher ui"],
  },
  {
    slug: "segmented-control",
    term: "Segmented Control",
    aka: ["segmented button", "pill switcher", "inline mode switch", "toggle group"],
    discipline: "design",
    pillar: "components",
    summary:
      "A segmented control is a compact horizontal bar of two to five mutually exclusive options styled as a single unified track with a sliding or highlighted active segment. It switches view modes, density, or local formatting immediately in place without navigating to a new route.",
    whenToUse: [
      "Switch between two to four closely related views of the same dataset such as List, Grid, and Timeline.",
      "Toggle immediate inline formatting or unit modes (such as Monthly vs Annual billing or Light, Dark, and System theme).",
      "Present mutually exclusive filters where every option must stay visible simultaneously in a toolbar.",
    ],
    whenNotToUse: [
      "Do not place more than five options or multi-word labels in a segmented control; use tabs or a combobox.",
      "Do not use a segmented control for page-level route navigation; use links or tabs.",
      "Do not use a segmented control for a single binary on/off setting; use a switch toggle.",
    ],
    anatomy: [
      { id: "track", label: "Segmented Track", role: "Inset container with role='radiogroup' or role='group' framing all options as one control." },
      { id: "segment", label: "Option Segment", role: "Interactive button or radio item with aria-checked or aria-pressed state." },
      { id: "thumb", label: "Active Indicator", role: "Elevated background pill marking the active option with strong contrast." },
    ],
    confusedWith: [
      { slug: "tabs", difference: "Tabs switch between distinct content panels linked by aria-controls, whereas segmented controls act like compact radio buttons changing one view's mode." },
      { slug: "radio-group", difference: "Radio groups stack vertically with full descriptions inside forms that submit later; segmented controls apply view changes immediately in toolbars." },
      { slug: "switch-toggle", difference: "A switch toggle flips one boolean state on or off, while a segmented control picks one named option from two or more peers." },
    ],
    agentPrompts: {
      vague: "Add a toggle between Day, Week, and Month view.",
      precise:
        "Build a SegmentedControl with role='radiogroup' and three role='radio' buttons (Day, Week, Month), roving arrow-key navigation, minimum 36px touch height on mobile, equal flex sizing or min-width constraints without text wrapping, and a 4.5:1 contrast active pill.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Segment label sits off the vertical midline inside its bordered pill",
        expectedSignal: "Use display: inline-flex with align-items: center and symmetric vertical padding so text aligns on the vertical midline.",
      },
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Adjacent compact segments fail touch target spacing on phone",
        expectedSignal: "Ensure segment height is at least 32px to 44px on mobile so adjacent options cannot be mis-tapped.",
      },
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Long translated labels overflow fixed-width segments",
        expectedSignal: "Allow auto-sized segments with white-space: nowrap or collapse into a select on narrow viewports.",
      },
    ],
    specimenKind: "segmented-control",
    uiComponent: "SegmentedControl",
    tokensUsed: ["--page", "--black", "--ink-dark", "--ink-light", "--rule"],
    cssPrimitives: ["display: inline-grid", "grid-auto-flow: column", "border-radius", "white-space: nowrap"],
    faq: [
      {
        q: "Should a segmented control use ARIA tabs or radiogroup semantics?",
        a: "Use role='radiogroup' with role='radio' when the control selects a mode, filter, or value (like Billing Period or View Mode). Use role='tablist' with role='tab' only when each segment owns a separate role='tabpanel' region.",
      },
      {
        q: "How many options fit inside a segmented control?",
        a: "Keep segmented controls to between two and five concise one-word or two-word options. Once options exceed five or require wrapping on a 375px phone screen, replace the bar with a combobox or scrollable tab strip.",
      },
    ],
    primaryKeyword: "segmented control ui",
    secondaryKeywords: ["segmented control vs tabs", "segmented button css", "toggle button group accessibility", "ios segmented control web"],
  },
  {
    slug: "combobox",
    term: "Combobox",
    aka: ["autocomplete", "searchable select", "typeahead", "search select"],
    discipline: "design",
    pillar: "components",
    summary:
      "A combobox pairs a text input with a filterable popup listbox so users can either select from a long list of options or type to narrow matches by keyboard. Properly built comboboxes wire aria-controls and aria-activedescendant to a visible popup that survives scrolling and viewport collisions.",
    whenToUse: [
      "Let users pick one or more values from a collection exceeding roughly twelve options (such as countries, timezones, or repositories).",
      "Support asynchronous server-side search or creatable tags where typing is faster than scrolling.",
      "Keep keyboard-heavy data entry workflows moving without lifting hands to a mouse.",
    ],
    whenNotToUse: [
      "Do not replace a native <select> with a custom combobox when there are fewer than eight static options and no search is required.",
      "Do not use a combobox for executing app-wide navigation commands; use a command palette.",
    ],
    anatomy: [
      { id: "input", label: "Filter Input", role: "Text control carrying role='combobox', aria-expanded, aria-controls, and aria-activedescendant." },
      { id: "trigger", label: "Caret Toggle", role: "Optional button toggling popup visibility without stealing input focus." },
      { id: "listbox", label: "Popup Listbox", role: "Portaled role='listbox' container showing filtered options, loading, or empty state." },
      { id: "option", label: "Selectable Option", role: "Element with role='option', unique ID, and aria-selected state." },
    ],
    confusedWith: [
      { slug: "dropdown-menu", difference: "Dropdown menus trigger immediate commands and hold no form value; comboboxes filter and bind a selected data value." },
      { slug: "command-palette", difference: "Command palettes launch global actions inside a modal dialog; comboboxes live inline inside forms or toolbars." },
      { slug: "broken-combobox-popup", difference: "Broken combobox popup is the specific accessibility and layout defect where aria-controls or aria-activedescendant points to a missing or hidden popup." },
    ],
    agentPrompts: {
      vague: "Build a searchable dropdown for selecting a timezone.",
      precise:
        "Use SearchSelect implementing the ARIA 1.2 combobox pattern: visible label bound via htmlFor, portaled role='listbox' matching trigger width, Up/Down highlight tracked via aria-activedescendant, Enter commit, Escape restore, and an explicit zero-results message.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "combobox",
        status: "enforced",
        defectLabel: "Expanded combobox references missing, hidden, or orphaned listbox popup",
        expectedSignal: "Ensure aria-controls resolves to a visible role='listbox' and aria-activedescendant matches an existing option ID.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Listbox popup clipped inside modal or table overflow container",
        expectedSignal: "Portal the listbox to document.body with fixed viewport positioning and vertical flip.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Combobox input lacks an accessible label beyond placeholder text",
        expectedSignal: "Attach a persistent <label> or aria-label to the input element.",
      },
    ],
    specimenKind: "combobox",
    uiComponent: "SearchSelect",
    tokensUsed: ["--page", "--ink-dark", "--accent", "--rule", "--surface-hover"],
    cssPrimitives: ["position: fixed", "max-height", "overflow-y: auto", "scroll-margin-block", "min-width: 0"],
    faq: [
      {
        q: "Why do custom comboboxes break accessibility more often than native selects?",
        a: "Custom implementations frequently forget to synchronize aria-expanded, point aria-controls to an unmounted ID, move DOM focus away from the input during arrow navigation, or portal the listbox without keeping aria-owns/aria-controls valid.",
      },
      {
        q: "Should a combobox clear invalid text on blur?",
        a: "For strict single-select fields where only listed options are valid, restore the last committed value on blur or Escape. For free-text autocomplete fields (like search bars), preserve the user's typed text.",
      },
    ],
    primaryKeyword: "combobox ui component",
    secondaryKeywords: ["combobox vs select", "aria combobox pattern", "searchable dropdown accessibility", "autocomplete vs combobox"],
  },
  {
    slug: "accordion",
    term: "Accordion",
    aka: ["disclosure group", "collapsible list", "expandable sections", "FAQ drawer"],
    discipline: "design",
    pillar: "components",
    summary:
      "An accordion is a vertically stacked list of interactive headings that expand or collapse associated content panels in place. It applies progressive disclosure to dense reference pages, FAQs, and settings groups so users scan section headers first and open only the details relevant to their workflow.",
    whenToUse: [
      "Organize frequently asked questions, release notes, or grouped settings where readers inspect one or two sections at a time.",
      "Reduce vertical page length on mobile viewports while preserving full in-page text scannability.",
      "Allow users to open multiple panels simultaneously when comparing criteria across groups.",
    ],
    whenNotToUse: [
      "Do not hide short, essential content that almost every reader needs on first load; show it inline.",
      "Do not nest accordions inside accordions, which obscures hierarchy and creates disorienting scroll jumps.",
      "Do not use an accordion when users need horizontal view switching at the top of a workspace; use tabs.",
    ],
    anatomy: [
      { id: "item", label: "Accordion Item", role: "Wrapper grouping one heading trigger with its collapsible region." },
      { id: "trigger", label: "Header Button", role: "Full-width <button> inside a heading element carrying aria-expanded and aria-controls." },
      { id: "chevron", label: "State Indicator", role: "Rotating chevron or plus/minus glyph signaling open versus closed state." },
      { id: "panel", label: "Disclosure Panel", role: "Region with role='region' and aria-labelledby that expands smoothly without clipping." },
    ],
    confusedWith: [
      { slug: "tabs", difference: "Tabs display one panel at a time from a horizontal header bar, whereas accordions stack vertically and can keep multiple panels open at once." },
      { slug: "tree-view", difference: "Tree views model arbitrary recursive parent-child hierarchies with arrow-key traversal; accordions model flat single-level disclosures." },
      { slug: "progressive-disclosure", difference: "Progressive disclosure is the broader interaction principle; an accordion is one concrete UI primitive implementing it." },
    ],
    agentPrompts: {
      vague: "Make the FAQ questions expandable.",
      precise:
        "Use Accordion with semantic <h3><button aria-expanded aria-controls> headers, 44px minimum trigger height, optional allowMultiple mode, CSS grid-template-rows height animation respecting prefers-reduced-motion, and hidden content excluded from tab order when collapsed.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Expanded accordion panel clips dynamic content due to fixed max-height",
        expectedSignal: "Animate via grid-template-rows: 0fr to 1fr (or native <details>) rather than hardcoded pixel max-height.",
      },
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Chevron icon sits above or below single-line header baseline",
        expectedSignal: "Align heading label and icon with align-items: center and flex-shrink: 0 on the chevron.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Panel height transition ignores prefers-reduced-motion",
        expectedSignal: "Disable height and chevron rotation durations under prefers-reduced-motion: reduce.",
      },
    ],
    specimenKind: "accordion",
    uiComponent: "Accordion",
    tokensUsed: ["--rule", "--ink-dark", "--muted", "--accent", "--surface-hover"],
    cssPrimitives: ["display: grid", "grid-template-rows: 0fr", "overflow: hidden", "details", "summary", "transition"],
    faq: [
      {
        q: "Should opening one accordion item automatically close the others?",
        a: "Default to allowing multiple panels open at once unless vertical space is strictly constrained (such as a fixed-height sidebar). Auto-closing panels above the user's cursor shifts scroll position unexpectedly.",
      },
      {
        q: "When is native HTML <details> and <summary> sufficient instead of a custom accordion?",
        a: "Use native <details> when you want zero-JavaScript progressive disclosure and browser find-in-page auto-expansion (hidden='until-found'). Use a custom ARIA accordion when you need custom animations, coordinated keyboard roving, or shared state.",
      },
    ],
    primaryKeyword: "accordion ui component",
    secondaryKeywords: ["accordion vs tabs", "accessible accordion aria", "css grid accordion animation", "html details accordion"],
  },
  {
    slug: "tabs",
    term: "Tabs",
    aka: ["tab bar", "tabbed interface", "tab strip", "panel switcher"],
    discipline: "design",
    pillar: "components",
    summary:
      "Tabs organize sibling content views at the same level of hierarchy under a single row of labeled buttons, showing one active panel at a time. Accessible tabs implement roving arrow-key navigation across the tablist, link each tab to its panel via aria-controls, and avoid hiding required sequential steps.",
    whenToUse: [
      "Partition a detail page into parallel views of the same subject (such as Overview, Metrics, Logs, and Settings).",
      "Switch between alternative code snippets or package managers (npm, bun, pnpm) occupying the same slot.",
      "Keep related views reachable in one click without forcing a full page scroll.",
    ],
    whenNotToUse: [
      "Do not use tabs when the user must compare content from two panels side by side; use a split view or stacked layout.",
      "Do not use tabs for a mandatory step-by-step sequence; use a stepper.",
      "Do not wrap a tab strip onto two stacked rows of tabs; switch to vertical tabs or a select.",
    ],
    anatomy: [
      { id: "tablist", label: "Tablist Bar", role: "Horizontal or vertical container with role='tablist' and aria-label." },
      { id: "tab", label: "Tab Trigger", role: "Button carrying role='tab', aria-selected, and roving tabindex (0 for active, -1 for others)." },
      { id: "indicator", label: "Active Underline", role: "High-contrast bottom border or surface highlight marking the selected tab." },
      { id: "tabpanel", label: "Active Panel", role: "Content container with role='tabpanel' and aria-labelledby pointing to the active tab." },
    ],
    confusedWith: [
      { slug: "segmented-control", difference: "Segmented controls switch view modes or local filters within one surface; tabs swap entire content panels linked via role='tabpanel'." },
      { slug: "accordion", difference: "Accordions stack headings vertically and allow multiple sections open at once; tabs align along one axis and show one panel at a time." },
      { slug: "stepper", difference: "Steppers enforce ordered sequential progress with validation between stages, while tabs allow arbitrary non-linear switching." },
    ],
    agentPrompts: {
      vague: "Put the install commands in tabs for npm and bun.",
      precise:
        "Render Tabs with role='tablist', aria-label='Install commands', roving ArrowLeft/ArrowRight/Home/End focus across role='tab' buttons, aria-controls binding to role='tabpanel', horizontal scroll without wrapping on narrow screens, and 2px focus-visible outlines.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Wide tablist pushes entire page into horizontal overflow on phone",
        expectedSignal: "Give the tablist overflow-x: auto with max-width: 100% so only the strip scrolls, never the document.",
      },
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Wrapped tab buttons collide with adjacent panel text or indicator bars",
        expectedSignal: "Keep tab labels white-space: nowrap inside a scrollable flex container.",
      },
      {
        finding: "focus-ring",
        status: "planned",
        defectLabel: "Active tab focus indicator clipped by overflow-x: auto container",
        expectedSignal: "Pad the tablist container by at least 3px or use inset focus rings so outlines never clip.",
      },
    ],
    specimenKind: "tabs",
    uiComponent: "Tabs",
    tokensUsed: ["--accent", "--ink-dark", "--muted", "--rule", "--font-mono"],
    cssPrimitives: ["display: flex", "overflow-x: auto", "white-space: nowrap", "border-bottom", "scroll-snap-type: x"],
    faq: [
      {
        q: "Should tabs activate automatically on arrow-key focus or manually on Enter?",
        a: "Use automatic activation when switching panels is instantaneous and local (such as code tabs). Use manual activation (arrow moves focus, Enter or Space selects) when switching triggers a network request or heavy render.",
      },
      {
        q: "Should page navigation tabs be buttons or anchor links?",
        a: "If each tab maps to its own URL route and browser history entry, render standard <a> links inside a <nav> with aria-current='page' instead of ARIA tablist buttons.",
      },
    ],
    primaryKeyword: "tabs ui component",
    secondaryKeywords: ["tabs vs segmented control", "aria tablist keyboard navigation", "responsive tabs css", "tabs vs accordion"],
  },
  {
    slug: "toast-notification",
    term: "Toast Notification",
    aka: ["snackbar", "status toast", "ephemeral notice", "floating alert"],
    discipline: "design",
    pillar: "components",
    summary:
      "A toast notification is a brief, non-blocking overlay anchored to a viewport corner that confirms the outcome of a recent action, such as copying a link or archiving a thread. Toasts announce updates through polite ARIA live regions, support optional Undo actions, and never obscure critical controls.",
    whenToUse: [
      "Confirm completion of an asynchronous or background action (saved changes, copied command, sent invite) without interrupting flow.",
      "Offer a timed Undo action immediately after a reversible mutation such as archiving an item.",
      "Surface transient non-blocking connectivity or sync status updates.",
    ],
    whenNotToUse: [
      "Do not display form validation errors inside a toast that disappears before the user fixes the field; show inline errors.",
      "Do not put persistent system outages or billing warnings in a toast; use an alert banner.",
      "Do not auto-dismiss a toast containing a required action before the user can read and reach it.",
    ],
    anatomy: [
      { id: "viewport", label: "Live Region Stack", role: "Fixed corner container holding aria-live='polite' and stacking up to three visible items." },
      { id: "body", label: "Message Text", role: "One-line or two-line outcome statement with high-contrast ink." },
      { id: "action", label: "Optional Action", role: "Inline Undo or View button reachable by keyboard shortcut or focus." },
      { id: "dismiss", label: "Close Control", role: "Accessible dismiss button pausing auto-dismiss timers on hover or focus." },
    ],
    confusedWith: [
      { slug: "alert-banner", difference: "Alert banners sit inline in document flow and persist until resolved or dismissed; toasts float transiently over a corner." },
      { slug: "modal-dialog", difference: "Modal dialogs halt interaction until the user responds; toasts stay non-blocking and allow uninterrupted work." },
    ],
    agentPrompts: {
      vague: "Show a notification when the user saves settings.",
      precise:
        "Use ToastProvider rendering a fixed bottom-right live region (role='status', aria-live='polite'), capping visible toasts at 3, pausing auto-dismiss (5000ms) on hover or focus-within, reserving 44px touch targets on Undo/Close buttons, and respecting safe-area-inset-bottom.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Floating toast stack covers bottom-right chat or submit CTA",
        expectedSignal: "Offset toast viewport away from fixed bottom action bars and set pointer-events: none on the outer stack wrapper.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Muted status text or Undo link fails WCAG AA contrast on dark toast",
        expectedSignal: "Verify both body text and action buttons exceed 4.5:1 painted pixel contrast.",
      },
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Compact dismiss icon fails touch target size on phone",
        expectedSignal: "Size dismiss and Undo controls to at least 24px with clear padding or 44px touch targets.",
      },
    ],
    specimenKind: "toast",
    uiComponent: "ToastProvider",
    tokensUsed: ["--black", "--ink-light", "--accent", "--rule", "--gutter"],
    cssPrimitives: ["position: fixed", "pointer-events: none", "z-index", "env(safe-area-inset-bottom)", "transition"],
    faq: [
      {
        q: "How long should a toast notification stay visible?",
        a: "Show brief confirmations for 4 to 6 seconds, pause the countdown whenever the pointer hovers or keyboard focus enters the toast, and disable auto-dismiss entirely when the toast reports an error or carries a required action.",
      },
      {
        q: "Why must a toast region exist in the DOM before the first toast appears?",
        a: "Screen readers monitor live regions mounted in the accessibility tree. Injecting a new aria-live element with text already inside it often fails to announce; keep the empty live region mounted and inject message nodes into it.",
      },
    ],
    primaryKeyword: "toast notification ui",
    secondaryKeywords: ["toast vs alert banner", "accessible toast aria live", "snackbar ui design", "toast undo pattern"],
  },
  {
    slug: "alert-banner",
    term: "Alert Banner",
    aka: ["announcement banner", "system banner", "inline alert", "callout bar"],
    discipline: "design",
    pillar: "components",
    summary:
      "An alert banner is an in-flow horizontal strip placed at the top of a page or section to communicate persistent system status, degraded service, billing notices, or release announcements. Unlike a toast, an alert banner stays visible in layout flow until the condition clears or the user dismisses it.",
    whenToUse: [
      "Communicate account-wide or workspace-wide conditions such as expired credentials, read-only mode, or scheduled maintenance.",
      "Display persistent section-level warnings or validation summaries above a form.",
      "Announce a major version release with a single direct action link and optional dismiss button.",
    ],
    whenNotToUse: [
      "Do not use an alert banner for routine confirmation of a button click like 'Copied'; use a toast notification.",
      "Do not stack three or more banners above the fold, pushing primary workspace content off screen.",
    ],
    anatomy: [
      { id: "tone-badge", label: "Severity Indicator", role: "Icon or uppercase badge distinguishing info, warning, danger, or release status without relying on color alone." },
      { id: "message", label: "Banner Copy", role: "Single concise sentence stating the condition and its impact." },
      { id: "cta", label: "Remediation Action", role: "Optional link or button taking the user directly to the fix." },
      { id: "dismiss", label: "Dismiss Control", role: "Optional close button with explicit aria-label for non-critical notices." },
    ],
    confusedWith: [
      { slug: "toast-notification", difference: "Toasts float transiently in a corner after user actions; alert banners occupy layout flow and persist for ongoing conditions." },
      { slug: "modal-dialog", difference: "Modal dialogs block every other interaction until acknowledged; alert banners inform without locking the screen." },
    ],
    agentPrompts: {
      vague: "Put a warning bar at the top when the API is degraded.",
      precise:
        "Render AnnouncementBanner in normal document flow above the main container using role='alert' for outages (or role='status' for releases), flex-wrap layout so copy and CTA never overflow on 375px screens, 4.5:1 contrast, and an aria-label on the dismiss button.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "uneven-gutter",
        status: "enforced",
        defectLabel: "Banner margin plus header grid gap creates lopsided vertical gutters",
        expectedSignal: "Own vertical spacing from one parent flex/grid gap so top and bottom gutters match.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Warning yellow or muted banner text fails WCAG AA contrast",
        expectedSignal: "Pair semantic surface tints with dark or light ink that measures at least 4.5:1.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Icon-only banner close button lacks accessible name",
        expectedSignal: "Add aria-label='Dismiss announcement' to the close button.",
      },
    ],
    specimenKind: "alert-banner",
    uiComponent: "AnnouncementBanner",
    tokensUsed: ["--black", "--ink-light", "--accent", "--accent-ink", "--gutter", "--pad-x"],
    cssPrimitives: ["display: flex", "flex-wrap: wrap", "align-items: center", "gap", "border-radius"],
    faq: [
      {
        q: "Should an alert banner use role='alert' or role='status'?",
        a: "Use role='alert' only for urgent conditions requiring immediate attention, such as connectivity loss or payment failure. Use role='status' or a standard landmark for promotional or informational banners so screen readers do not interrupt mid-sentence.",
      },
      {
        q: "Should system error banners be dismissible?",
        a: "Keep blocking or persistent fault banners (like offline mode or read-only storage) non-dismissible until the underlying state resolves. Allow dismissal on informational announcements and store the dismissed ID so it does not reappear on every reload.",
      },
    ],
    primaryKeyword: "alert banner ui",
    secondaryKeywords: ["alert banner vs toast", "announcement banner accessibility", "inline alert design", "status banner css"],
  },
  {
    slug: "skeleton-loader",
    term: "Skeleton Loader",
    aka: ["skeleton screen", "content placeholder", "loading ghost", "shimmer placeholder"],
    discipline: "design",
    pillar: "components",
    summary:
      "A skeleton loader is a low-contrast geometric placeholder that mirrors the exact dimensions and rhythm of incoming content while data loads asynchronously. By reserving the final layout geometry ahead of paint, skeleton loaders prevent cumulative layout shift and signal structure faster than generic spinners.",
    whenToUse: [
      "Reserve fixed space for cards, tables, profiles, or feed items whose layout dimensions are known before network data arrives.",
      "Replace blank white flashes during initial route hydration lasting between 300ms and 3000ms.",
      "Prevent layout shift when images, avatars, or asynchronous metric tiles resolve out of order.",
    ],
    whenNotToUse: [
      "Do not show a skeleton flash for requests that consistently resolve under 150ms; delay presentation or render immediately.",
      "Do not use a skeleton loader for actions with measurable numeric progress such as file uploads; use a progress bar.",
      "Do not mimic an arbitrary fake layout whose heights disagree with the real content, which still triggers CLS.",
    ],
    anatomy: [
      { id: "container", label: "Aria-Busy Region", role: "Wrapper carrying aria-busy='true' and a single screen-reader status announcement." },
      { id: "blocks", label: "Proportional Shapes", role: "Rectangles and circles matching final line heights, aspect ratios, and border radii." },
      { id: "shimmer", label: "Optional Shimmer Sweep", role: "Subtle gradient animation disabled under prefers-reduced-motion." },
    ],
    confusedWith: [
      { slug: "progress-bar", difference: "Progress bars measure determinate completion or elapsed work, whereas skeleton loaders hold spatial layout slots for incoming UI." },
      { slug: "skeleton-shimmer", difference: "Skeleton shimmer refers specifically to the animated gradient sweep; skeleton loader is the structural placeholder component itself." },
      { slug: "cumulative-layout-shift", difference: "Cumulative layout shift is the visual defect caused when async content resizes the page; matching skeleton geometry prevents it." },
    ],
    agentPrompts: {
      vague: "Show a loading state while the cards fetch.",
      precise:
        "Render Skeleton placeholders matching exact card aspect-ratio, heading line-height, and padding, set aria-hidden='true' on decorative bones with aria-busy='true' on the parent container, and fall back to static opacity under prefers-reduced-motion: reduce.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "layout-shift",
        status: "planned",
        defectLabel: "Skeleton height differs from loaded content and shifts page downward",
        expectedSignal: "Match skeleton block heights, line-heights, and aspect ratios to the settled component dimensions.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Shimmer keyframe continues animating under reduced motion preference",
        expectedSignal: "Replace sweep animation with a static low-contrast fill inside @media (prefers-reduced-motion: reduce).",
      },
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Skeleton stays stuck indefinitely after network error",
        expectedSignal: "Transition from skeleton to an error state or empty state when the fetch rejects.",
      },
    ],
    specimenKind: "skeleton",
    uiComponent: "Skeleton",
    tokensUsed: ["--rule", "--surface-hover", "--page", "--muted"],
    cssPrimitives: ["aspect-ratio", "background-size", "linear-gradient", "@keyframes", "prefers-reduced-motion"],
    faq: [
      {
        q: "Why are skeleton loaders better than centered spinners for page loads?",
        a: "A centered spinner collapses the layout to one small area and causes the entire page to jump once data paints. A proportional skeleton reserves exact slot heights, eliminates layout shift, and primes the user's eye for where controls will land.",
      },
      {
        q: "How should screen readers announce a skeleton loader?",
        a: "Mark individual decorative skeleton bars with aria-hidden='true', place aria-busy='true' on the loading container, and expose one polite live-region message such as 'Loading projects' so assistive tech does not read empty placeholders.",
      },
    ],
    primaryKeyword: "skeleton loader ui",
    secondaryKeywords: ["skeleton screen vs spinner", "css skeleton shimmer", "prevent cls skeleton loader", "accessible loading skeleton"],
  },
  {
    slug: "empty-state",
    term: "Empty State",
    aka: ["zero state", "blank slate", "no-results state", "first-run prompt"],
    discipline: "design",
    pillar: "components",
    summary:
      "An empty state is a structured placeholder rendered when a view, table, or search query has zero items to display. Instead of leaving an unexplained void, a useful empty state explains why the container is empty (first run, cleared queue, or unmatched filter) and offers a single concrete next action.",
    whenToUse: [
      "Guide first-time users in a newly created workspace with a direct creation button or sample import action.",
      "Explain why an active search query or filter returned zero records and offer a one-click Reset Filters button.",
      "Confirm a completed queue or cleared inbox so the user knows the screen loaded properly rather than failing.",
    ],
    whenNotToUse: [
      "Do not show an empty state while initial data is still in flight; render a skeleton loader first.",
      "Do not disguise an API failure or permission denial as an empty dataset; show an explicit error state with retry.",
    ],
    anatomy: [
      { id: "visual", label: "Compact Glyph or Mark", role: "Subtle icon or structural schematic anchored optically above the title." },
      { id: "heading", label: "Direct Explanation", role: "Short sentence naming what is absent and why (for example, 'No matching runs')." },
      { id: "guidance", label: "Helper Copy", role: "One concrete line stating how to populate the view or relax active filters." },
      { id: "action", label: "Primary Action", role: "Single button creating the first item, importing fixtures, or clearing filters." },
    ],
    confusedWith: [
      { slug: "skeleton-loader", difference: "Skeleton loaders indicate in-flight network loading, whereas empty states communicate a settled zero-item result." },
      { slug: "alert-banner", difference: "Alert banners announce cross-cutting system status above populated content; empty states occupy the primary content slot itself." },
    ],
    agentPrompts: {
      vague: "Show a message if the list is empty.",
      precise:
        "Render EmptyState distinguishing first-run zero items (CTA: 'Create project') from zero filter matches (CTA: 'Clear filters'), vertically centered inside the content region with max-width 42ch, 4.5:1 contrast copy, and zero dead-end screens.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "blank",
        status: "enforced",
        defectLabel: "Empty collection renders an unlabelled blank canvas",
        expectedSignal: "Render an explicit heading and action inside the container so zero-item routes never look broken.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Overly faint helper copy fails WCAG AA contrast",
        expectedSignal: "Keep explanatory copy at or above 4.5:1 contrast against the card surface.",
      },
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Action button icon and label misalign vertically inside empty-state CTA",
        expectedSignal: "Align CTA icon and text along the center flex cross-axis.",
      },
    ],
    specimenKind: "empty-state",
    uiComponent: "EmptyState",
    tokensUsed: ["--page", "--ink-dark", "--muted", "--rule", "--accent"],
    cssPrimitives: ["display: grid", "place-items: center", "max-width: 42ch", "text-wrap: balance", "gap"],
    faq: [
      {
        q: "What are the three types of empty states every application should handle separately?",
        a: "Separate first-use empty states (create or import something), zero-filter-match states (clear filters or broaden the query), and cleared-queue states (confirm completion). Reusing one generic message confuses users when a filter hides real data.",
      },
      {
        q: "Should an empty state ever show a decorative illustration larger than the primary CTA?",
        a: "Keep visuals compact so the explanation and action button stay visible above the fold on 375px mobile screens without scrolling.",
      },
    ],
    primaryKeyword: "empty state ui design",
    secondaryKeywords: ["zero state ux", "no results empty state", "empty state component", "blank slate ui"],
  },
  {
    slug: "breadcrumb",
    term: "Breadcrumb",
    aka: ["breadcrumb trail", "hierarchy path", "location trail", "path bar"],
    discipline: "design",
    pillar: "components",
    summary:
      "A breadcrumb is a secondary navigation trail rendered as an ordered list of links showing the current page's position inside a multi-level hierarchy. It lets users jump directly to parent categories without hitting Back repeatedly, while marking the active terminal segment with aria-current='page'.",
    whenToUse: [
      "Orient users inside documentation trees, e-commerce categories, or file browsers deeper than two hierarchy levels.",
      "Provide one-click upward navigation when users land directly on a deep page from search or a shared link.",
      "Expose structured hierarchy alongside BreadcrumbList JSON-LD for search engine indexing.",
    ],
    whenNotToUse: [
      "Do not add a breadcrumb trail to flat single-level sites or landing pages with only one level below Home.",
      "Do not replace primary top navigation with breadcrumbs.",
      "Do not use breadcrumbs to represent multi-step linear checkout flows; use a stepper.",
    ],
    anatomy: [
      { id: "nav", label: "Navigation Landmark", role: "Semantic <nav aria-label='Breadcrumb'> wrapping an <ol> list." },
      { id: "link", label: "Ancestor Link", role: "Clickable <a> element navigating to a parent route." },
      { id: "separator", label: "Visual Separator", role: "Slash or chevron rendered with aria-hidden='true' so screen readers skip punctuation." },
      { id: "current", label: "Current Page Item", role: "Terminal text node carrying aria-current='page' and truncation protection." },
    ],
    confusedWith: [
      { slug: "stepper", difference: "Steppers track sequential progress across ordered workflows, whereas breadcrumbs reflect static structural location inside a hierarchy." },
      { slug: "pagination", difference: "Pagination steps across sibling pages of one flat collection; breadcrumbs traverse upward across parent levels." },
    ],
    agentPrompts: {
      vague: "Add breadcrumbs at the top of the docs pages.",
      precise:
        "Render Breadcrumb inside <nav aria-label='Breadcrumb'><ol>, mark decorative '/' separators with aria-hidden='true', apply aria-current='page' on the current item, collapse middle levels into an ellipsis menu above 4 segments on mobile, and prevent horizontal overflow.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Long unwrapping breadcrumb trail widens mobile viewport",
        expectedSignal: "Allow truncation on the terminal segment (min-width: 0, text-overflow: ellipsis) or collapse middle ancestors.",
      },
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Short ancestor links sit too close together for mobile taps",
        expectedSignal: "Give breadcrumb links adequate horizontal hit padding and separator spacing on touch screens.",
      },
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Separator chevron misaligns vertically with monospace link text",
        expectedSignal: "Align list items with inline-flex and align-items: center.",
      },
    ],
    specimenKind: "breadcrumb",
    uiComponent: "Breadcrumb",
    tokensUsed: ["--muted", "--ink-dark", "--accent", "--font-mono"],
    cssPrimitives: ["display: flex", "flex-wrap: nowrap", "min-width: 0", "text-overflow: ellipsis", "gap"],
    faq: [
      {
        q: "Should the current page in a breadcrumb be a clickable link?",
        a: "Render the final current-page item as non-linked text (or a non-navigating span) with aria-current='page'. Making the current page a link adds redundant tab stops that reload the active view.",
      },
      {
        q: "How should deep breadcrumbs behave on a 375px phone screen?",
        a: "Avoid wrapping breadcrumbs into three messy lines. Either collapse intermediate ancestors behind a '...' button or show a single '< Parent' back-link on phone viewports while keeping the full trail on desktop.",
      },
    ],
    primaryKeyword: "breadcrumb navigation ui",
    secondaryKeywords: ["breadcrumb vs stepper", "accessible breadcrumb aria", "mobile breadcrumb design", "breadcrumb html nav"],
  },
  {
    slug: "stepper",
    term: "Stepper",
    aka: ["wizard indicator", "progress stepper", "multi-step indicator", "flow tracker"],
    discipline: "design",
    pillar: "components",
    summary:
      "A stepper divides a linear multi-step workflow into numbered, labeled stages that show completed, current, and remaining steps at a glance. It anchors user orientation across onboarding, checkout, and deployment wizards, marks the active stage with aria-current='step', and enforces validation boundaries between dependent stages.",
    whenToUse: [
      "Break a complex setup, deployment, or checkout workflow into three to six sequential stages where later choices depend on earlier answers.",
      "Show explicit progress and remaining effort in linear flows that span multiple screens or panels.",
      "Allow jumping backward to review or edit completed stages while gating unvalidated future stages.",
    ],
    whenNotToUse: [
      "Do not use a stepper for independent sibling views that can be visited in any order; use tabs.",
      "Do not wrap a two-field form inside a multi-step wizard solely to reduce visible height.",
      "Do not use a stepper to show continuous numeric upload completion; use a progress bar.",
    ],
    anatomy: [
      { id: "list", label: "Ordered Step List", role: "Semantic <ol> listing each stage in sequence with tabular numerals." },
      { id: "marker", label: "Step Badge", role: "Numbered or checkmark indicator distinguishing completed, active (aria-current='step'), and upcoming states." },
      { id: "connector", label: "Connecting Rail", role: "Line linking adjacent markers to visualize progression." },
      { id: "label", label: "Step Title", role: "Concise 1-to-3 word label describing the stage's workflow." },
    ],
    confusedWith: [
      { slug: "tabs", difference: "Tabs allow non-linear switching across independent views; steppers model ordered sequential stages with completion states." },
      { slug: "progress-bar", difference: "Progress bars display continuous percentage completion for automated work; steppers display discrete user-driven stages." },
      { slug: "breadcrumb", difference: "Breadcrumbs show structural containment in a site tree; steppers show sequential progress in a workflow." },
    ],
    agentPrompts: {
      vague: "Add a 4-step indicator at the top of the onboarding flow.",
      precise:
        "Implement Stepper as an <ol> with four steps using tabular-nums indices, aria-current='step' on the active step, clickable buttons only for completed prior steps, icons plus text (never color alone) for completion, and compact 'Step 2 of 4' collapse below 600px.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "overlap",
        status: "enforced",
        defectLabel: "Horizontal step labels collide on narrow mobile viewports",
        expectedSignal: "Switch to a compact vertical or summary step header below 600px so labels never overlap.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Upcoming step labels or numerals drop below 4.5:1 contrast",
        expectedSignal: "Keep inactive step titles legible at WCAG AA contrast rather than washing them out.",
      },
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Connector rail misses vertical center of circular step badges",
        expectedSignal: "Align markers and connector lines on a shared grid row or flex centerline.",
      },
    ],
    specimenKind: "stepper",
    uiComponent: "Stepper",
    tokensUsed: ["--accent", "--accent-ink", "--ink-dark", "--muted", "--rule", "--font-mono"],
    cssPrimitives: ["display: grid", "font-variant-numeric: tabular-nums", "align-items: center", "gap"],
    faq: [
      {
        q: "Should users be able to click ahead to future steps in a stepper?",
        a: "Allow clicking backward to any completed step to review or revise inputs. Disable forward jumps when subsequent steps depend on validation or data from the current step.",
      },
      {
        q: "How do I keep a horizontal 5-step stepper legible on mobile?",
        a: "At narrow widths, collapse the horizontal rail into a compact header showing 'Step 2 of 5: Configure billing' paired with a segmented progress bar, or switch to a vertical stepper layout.",
      },
    ],
    primaryKeyword: "stepper ui component",
    secondaryKeywords: ["stepper vs progress bar", "multi step form indicator", "wizard stepper accessibility", "responsive stepper css"],
  },
  {
    slug: "chip",
    term: "Chip",
    aka: ["filter chip", "input token", "removable pill", "choice chip"],
    discipline: "design",
    pillar: "components",
    summary:
      "A chip is a compact interactive pill representing a selected filter, recipient token, or toggleable attribute that users can click, toggle, or remove inline. Unlike a passive badge or static tag, a chip is a focusable control with explicit pressed or removable keyboard behavior.",
    whenToUse: [
      "Display active search or table filters above results with an inline remove button on each item.",
      "Represent multi-select values inside a combobox or email recipient field that can be deleted with Backspace.",
      "Offer quick toggleable facet filters in a horizontal bar (such as 'Open', 'Assigned to me', 'High priority').",
    ],
    whenNotToUse: [
      "Do not use an interactive chip for a read-only status label or unread count; use a badge.",
      "Do not render dozens of chips that wrap into five tall rows above a table; collapse overflow behind a '+N more' popover.",
    ],
    anatomy: [
      { id: "surface", label: "Pill Container", role: "Compact bordered pill framing the label and optional leading glyph." },
      { id: "label", label: "Value Text", role: "Concise filter or token name truncated with ellipsis if unusually long." },
      { id: "remove", label: "Remove Control", role: "Optional button carrying aria-label='Remove <label>' for removable input chips." },
    ],
    confusedWith: [
      { slug: "badge", difference: "Badges are static read-only status or count indicators; chips are interactive controls users toggle or dismiss." },
      { slug: "tag", difference: "Tags classify content taxonomically and are often static or navigational links, whereas chips represent mutable user selections or filters." },
      { slug: "segmented-control", difference: "Segmented controls enforce single selection inside a shared track; filter chips often allow independent multi-select toggles." },
    ],
    agentPrompts: {
      vague: "Show removable filter pills above the table.",
      precise:
        "Render interactive Chip elements with aria-pressed for toggle chips and separate aria-label='Remove <value>' buttons for active filter chips, 32px minimum height on touch screens, flex-wrap with 8px gap, and no nested interactive buttons inside buttons.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Chip remove 'x' icon is smaller than 24px next to adjacent pills",
        expectedSignal: "Give the remove button at least 24px hit area and 8px spacing between sibling chips.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Icon-only remove button reads only 'x' to screen readers",
        expectedSignal: "Bind aria-label='Remove <chip label>' to every dismiss control.",
      },
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Chip label and dismiss icon sit misaligned inside pill border",
        expectedSignal: "Use inline-flex with align-items: center and matching line-height: 1.",
      },
    ],
    specimenKind: "chip",
    uiComponent: "Chip",
    tokensUsed: ["--rule", "--ink-dark", "--surface-hover", "--accent", "--font-mono"],
    cssPrimitives: ["display: inline-flex", "align-items: center", "border-radius: 999px", "gap", "flex-wrap: wrap"],
    faq: [
      {
        q: "Can I nest a remove <button> inside a clickable chip <button>?",
        a: "No. Nesting interactive elements violates HTML semantics and breaks keyboard and screen-reader behavior. Wrap the chip in a non-interactive container and place the label action and remove button as sibling controls.",
      },
      {
        q: "What is the difference between a chip and a badge?",
        a: "Interactivity defines the split: badges are read-only indicators communicating status or counts, while chips are interactive controls that users toggle, select, or remove.",
      },
    ],
    primaryKeyword: "chip ui component",
    secondaryKeywords: ["chip vs badge vs tag", "filter chips ui", "removable chip accessibility", "input chip design"],
  },
  {
    slug: "badge",
    term: "Badge",
    aka: ["status badge", "status pill", "counter badge", "lozenge"],
    discipline: "design",
    pillar: "components",
    summary:
      "A badge is a compact, non-interactive indicator attached to an object, navigation item, or table cell to communicate status, severity, or a numeric count. Badges rely on legible text or glyphs in addition to color, use tabular numerals for counts, and stay outside the keyboard tab order.",
    whenToUse: [
      "Signal live operational status in a table row or header (such as Running, Degraded, Queued, or Beta).",
      "Display unread notification counts or item totals beside a tab or sidebar label.",
      "Highlight a single high-signal attribute without competing visually with primary buttons.",
    ],
    whenNotToUse: [
      "Do not make a status badge clickable as a filter button; use a chip or button so affordance matches behavior.",
      "Do not place five competing colored badges on every card in a grid, which flattens visual hierarchy.",
    ],
    anatomy: [
      { id: "dot", label: "Status Dot or Glyph", role: "Optional semantic icon reinforcing status independent of color perception." },
      { id: "text", label: "Short Label or Count", role: "One-to-two word uppercase status or tabular numeric count." },
      { id: "container", label: "Tinted Frame", role: "Non-interactive inline span with hairline border and contrast-checked fill." },
    ],
    confusedWith: [
      { slug: "chip", difference: "Chips are interactive controls that users toggle or remove; badges are static read-only status indicators." },
      { slug: "tag", difference: "Tags categorize content by topic or taxonomy (such as 'CSS' or 'Security'), whereas badges report state, tier, or numeric counts." },
    ],
    agentPrompts: {
      vague: "Add colored status badges to the job list.",
      precise:
        "Use StatusBadge as a non-interactive <span> with explicit status text plus leading glyph (not color alone), font-variant-numeric: tabular-nums for counts, 4.5:1 WCAG AA contrast on both light and dark surfaces, and vertical alignment centered against adjacent text.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Pastel status tint with light text fails WCAG AA 4.5:1 ratio",
        expectedSignal: "Verify painted pixel contrast between badge text and tinted background across both themes.",
      },
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Badge text sits high or low inside compact bordered pill",
        expectedSignal: "Use inline-flex, align-items: center, and symmetric vertical padding with line-height: 1.",
      },
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Long status phrase overflows fixed-width table column",
        expectedSignal: "Keep status labels to 1 to 2 words and allow the column to size to max-content.",
      },
    ],
    specimenKind: "badge",
    uiComponent: "StatusBadge",
    tokensUsed: ["--accent", "--accent-ink", "--ink-dark", "--rule", "--font-mono"],
    cssPrimitives: ["display: inline-flex", "align-items: center", "font-variant-numeric: tabular-nums", "letter-spacing", "border-radius"],
    faq: [
      {
        q: "How do I make color-coded status badges accessible to color-blind users?",
        a: "Never convey status through a bare colored dot. Pair every color tint with explicit status text (such as 'Failed' or 'Ready') and optionally a distinct shape glyph (check, triangle, circle).",
      },
      {
        q: "How should numeric count badges format large values?",
        a: "Use tabular numerals so counts align vertically in lists, and cap noisy counts (for example, '99+') when precision beyond two digits adds no decision value.",
      },
    ],
    primaryKeyword: "badge ui component",
    secondaryKeywords: ["badge vs chip", "status badge design", "notification badge css", "badge contrast accessibility"],
  },
  {
    slug: "tag",
    term: "Tag",
    aka: ["taxonomy label", "topic pill", "metadata tag", "category label"],
    discipline: "design",
    pillar: "components",
    summary:
      "A tag is a compact taxonomy label attached to an article, issue, or repository item to classify its topic, language, or category. Unlike a status badge that reflects system state or a filter chip that mutates active query state, a tag describes intrinsic subject metadata and optionally links to a filtered archive.",
    whenToUse: [
      "Label blog posts, issues, or vocabulary entries by domain topic so readers scan subject matter immediately.",
      "Provide navigational archive links grouping related records under a shared taxonomy term.",
      "Attach user-defined keywords to records inside project trackers and documentation indexes.",
    ],
    whenNotToUse: [
      "Do not use taxonomy tags to report live system health or severity; use a status badge.",
      "Do not style non-clickable tags identically to interactive filter chips on the same screen.",
      "Do not attach ten tags to a single card; cap visible tags at three or four and collapse overflow.",
    ],
    anatomy: [
      { id: "frame", label: "Tag Frame", role: "Inline span or anchor with subtle hairline border and muted surface tint." },
      { id: "prefix", label: "Optional Marker", role: "Small color swatch or hash symbol separating categories without relying on hue alone." },
      { id: "label", label: "Taxonomy Term", role: "Short lowercase or title-case noun phrase describing one category." },
    ],
    confusedWith: [
      { slug: "chip", difference: "Chips represent active, removable, or toggleable query selections, whereas tags label intrinsic content topics." },
      { slug: "badge", difference: "Badges communicate operational state or numeric counts; tags classify content by category or subject." },
    ],
    agentPrompts: {
      vague: "Add category tags under each article card.",
      precise:
        "Render up to 3 semantic taxonomy tags per card inside a <ul> with flex-wrap and 6px gap, using <a> elements only when tags navigate to a topic archive (otherwise plain <span>), 4.5:1 contrast, and a '+N' indicator for additional tags.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Low-contrast gray tag label fails WCAG AA over tinted pill",
        expectedSignal: "Ensure tag ink meets at least 4.5:1 painted pixel contrast against its fill.",
      },
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Linked tags crowd beneath 24px touch spacing on mobile cards",
        expectedSignal: "Give clickable tag links at least 24px vertical height and 6px to 8px gaps on touch views.",
      },
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Long multi-word tag overflows narrow grid card width",
        expectedSignal: "Apply max-width: 100% and text-overflow: ellipsis on individual tag labels.",
      },
    ],
    specimenKind: "chip",
    tokensUsed: ["--muted", "--ink-dark", "--rule", "--surface-hover", "--font-mono"],
    cssPrimitives: ["display: inline-flex", "flex-wrap: wrap", "gap", "border", "text-overflow: ellipsis"],
    faq: [
      {
        q: "How do tags differ from chips and badges in a design system?",
        a: "Tags describe content taxonomy (such as 'Layout' or 'Accessibility'), badges show live state or counts ('Online', '12'), and chips are interactive controls for active filters or multi-select inputs ('Status: Open x').",
      },
      {
        q: "Should tags be rendered as links or plain text?",
        a: "Render tags as <a> links only when clicking opens a dedicated topic archive or applies a URL-backed filter. If clicking does nothing, render a plain <span> with no pointer cursor or hover highlight.",
      },
    ],
    primaryKeyword: "tag ui component",
    secondaryKeywords: ["tag vs badge vs chip", "taxonomy tags ux", "metadata tag design", "accessible tag list"],
  },
  {
    slug: "split-view",
    term: "Split View",
    aka: ["master-detail", "dual-pane layout", "resizable panes", "side-by-side workspace"],
    discipline: "design",
    pillar: "components",
    summary:
      "A split view divides a workspace into two or more adjacent panes separated by an optional draggable divider so users inspect a list and detail view or source and preview simultaneously. Well-engineered split views enforce minimum pane widths, isolate per-pane scrolling, and collapse into single-column navigation on phones.",
    whenToUse: [
      "Support rapid triage across lists and inspectors (email clients, diff viewers, log explorers, or documentation editors).",
      "Let users compare two synchronized representations side by side, such as Markdown source beside rendered output.",
      "Preserve scroll position in a primary navigation list while opening dozens of detail records in sequence.",
    ],
    whenNotToUse: [
      "Do not force two cramped side-by-side columns below 768px where each pane shrinks under 320px; collapse into stacked or route-based views.",
      "Do not split pages that have only one focal reading flow, such as marketing articles or simple forms.",
    ],
    anatomy: [
      { id: "primary-pane", label: "Primary Pane", role: "List, navigation tree, or source container with independent vertical scroll and min-width." },
      { id: "separator", label: "Resize Divider", role: "Focusable handle with role='separator', aria-valuenow, aria-valuemin, and arrow-key resizing." },
      { id: "secondary-pane", label: "Detail Pane", role: "Flexible remaining-space container using minmax(0, 1fr) to prevent flex blowout." },
    ],
    confusedWith: [
      { slug: "drawer", difference: "Drawers slide temporarily over the viewport and dismiss after one workflow; split views allocate persistent grid space to both panes." },
      { slug: "holy-grail-layout", difference: "Holy grail layout is a page-level header, footer, and three-column shell; split view is an interactive multi-pane workspace component." },
      { slug: "tabs", difference: "Tabs show one panel at a time to save width, whereas split views expose two panes concurrently for comparison." },
    ],
    agentPrompts: {
      vague: "Make a two-column split pane with a draggable divider.",
      precise:
        "Implement SplitView using CSS grid with minmax(240px, var(--split-width)) 8px minmax(0, 1fr), keyboard-accessible role='separator' supporting Left/Right 24px resize steps and Home/End presets, independent overflow-y: auto per pane, and single-pane collapse below 768px.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Unbounded grid tracks push split panes wider than the viewport",
        expectedSignal: "Use minmax(0, 1fr) on flexible panes and clamp splitter bounds against container width.",
      },
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Pane content clips without scroll when split width narrows",
        expectedSignal: "Enforce minimum pane widths and scroll overflow inside each pane rather than hiding it.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Interactive resize separator lacks an accessible label",
        expectedSignal: "Add aria-label='Resize panes' and aria-orientation='vertical' to the divider handle.",
      },
    ],
    specimenKind: "split-view",
    uiComponent: "SplitView",
    tokensUsed: ["--rule", "--page", "--accent", "--gutter", "--pad-x"],
    cssPrimitives: ["display: grid", "grid-template-columns", "minmax(0, 1fr)", "cursor: col-resize", "overflow-y: auto"],
    faq: [
      {
        q: "How do I make a split-view resize handle accessible by keyboard?",
        a: "Give the divider role='separator', tabIndex={0}, aria-orientation='vertical', aria-valuemin, aria-valuemax, and aria-valuenow, then handle ArrowLeft and ArrowRight to step pane width and Enter to toggle collapsed or default width.",
      },
      {
        q: "How should a desktop split view adapt to a mobile phone screen?",
        a: "Below 768px, replace side-by-side panes with either a list-to-detail route transition, a segmented view switcher, or a slide-over detail sheet so every column stays at least 320px wide.",
      },
    ],
    primaryKeyword: "split view ui component",
    secondaryKeywords: ["resizable split pane react", "master detail layout", "split view accessibility", "css grid split pane"],
  },
  {
    slug: "tree-view",
    term: "Tree View",
    aka: ["hierarchical list", "file tree", "outline tree", "nested navigation"],
    discipline: "design",
    pillar: "components",
    summary:
      "A tree view renders nested parent-child data such as file systems, directory trees, or organizational outlines with expandable branches and consistent indentation guides. Accessible tree views implement single-tab-stop roving focus with Up, Down, Left, and Right arrow keys to traverse and toggle branches.",
    whenToUse: [
      "Browse recursive hierarchies of arbitrary depth such as repository files, DOM nodes, or nested folders.",
      "Let users expand specific branches while keeping sibling context visible in one compact sidebar.",
      "Support keyboard-heavy exploration with type-ahead jump and rapid Left/Right branch collapsing.",
    ],
    whenNotToUse: [
      "Do not use ARIA role='tree' for standard website navigation links; use nested <ul> lists inside <nav> so screen readers expose normal link navigation.",
      "Do not use a tree view for flat one-level collapsible groups; use an accordion.",
    ],
    anatomy: [
      { id: "root", label: "Tree Container", role: "Wrapper carrying role='tree' and managing a single roving tab stop." },
      { id: "node", label: "Tree Item", role: "Row with role='treeitem', aria-expanded for branches, and aria-level or nested role='group'." },
      { id: "indent", label: "Depth Guide", role: "Fixed per-level horizontal indentation paired with hairline vertical rails." },
      { id: "disclosure", label: "Branch Chevron", role: "Compact indicator rotating 90 degrees when a branch expands." },
    ],
    confusedWith: [
      { slug: "accordion", difference: "Accordions hold flat single-level content panels; tree views model recursive parent-child nodes with keyboard branch traversal." },
      { slug: "breadcrumb", difference: "Breadcrumbs show only the single active ancestor path, whereas tree views expose the broader branching hierarchy simultaneously." },
    ],
    agentPrompts: {
      vague: "Build a file explorer tree in the sidebar.",
      precise:
        "Implement a TreeView with role='tree', nested role='group' containers, roving tabindex across role='treeitem' rows, Up/Down linear traversal, Right to expand or move to first child, Left to collapse or jump to parent, 16px depth guides, and middle-truncation or horizontal scroll for deep paths.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Deeply nested filenames overflow narrow sidebar container",
        expectedSignal: "Apply min-width: 0 and text-overflow: ellipsis on tree item labels with full path tooltips.",
      },
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Tight 18px tree rows cause mis-taps on touch viewports",
        expectedSignal: "Give each row at least 32px height on desktop and 40px on touch layouts.",
      },
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Folder chevron and file glyph misalign with item label baseline",
        expectedSignal: "Align chevron, icon, and label in one inline-flex row with align-items: center.",
      },
    ],
    specimenKind: "tree-view",
    tokensUsed: ["--ink-dark", "--muted", "--rule", "--surface-hover", "--font-mono"],
    cssPrimitives: ["padding-inline-start", "display: flex", "min-width: 0", "text-overflow: ellipsis", "border-inline-start"],
    faq: [
      {
        q: "When should a nested sidebar use <nav><ul> instead of ARIA role='tree'?",
        a: "Use <nav> with nested <ul> and disclosure buttons for site or documentation navigation so screen readers announce headings and links normally. Reserve role='tree' for application widgets like file explorers, IDE outlines, or selectable data trees.",
      },
      {
        q: "How should Left and Right arrow keys work inside a tree view?",
        a: "Per WAI-ARIA APG, Right expands a closed parent node or moves to the first child of an open parent. Left collapses an open parent node or moves focus from a leaf or closed node up to its parent.",
      },
    ],
    primaryKeyword: "tree view ui component",
    secondaryKeywords: ["file tree keyboard navigation", "aria treeview pattern", "tree view vs accordion", "nested sidebar tree css"],
  },
  {
    slug: "data-table",
    term: "Data Table",
    aka: ["grid table", "sortable table", "tabular view", "spreadsheet table"],
    discipline: "design",
    pillar: "components",
    summary:
      "A data table arranges structured records across labeled columns and rows so users compare values, sort metrics, and scan distributions rapidly. Production data tables align numeric columns right with tabular numerals, pin headers during vertical scroll, expose aria-sort states, and contain horizontal overflow inside a dedicated scroll wrapper.",
    whenToUse: [
      "Compare multiple structured attributes across ten or more records (billing invoices, CI runs, benchmark matrices, or user directories).",
      "Support column sorting, row selection, inline filtering, or numeric summation across aligned columns.",
      "Present reference specifications where scannable row-and-column alignment outperforms stacked cards.",
    ],
    whenNotToUse: [
      "Do not force multi-column tables onto narrow mobile screens without either a contained horizontal scroll wrapper or responsive card layout.",
      "Do not use HTML <table> elements for general page layout; use CSS Grid.",
    ],
    anatomy: [
      { id: "scroll-wrap", label: "Overflow Container", role: "Region with overflow-x: auto isolating wide tables from causing document-level page scroll." },
      { id: "thead", label: "Sticky Header Row", role: "Semantic <thead> with <th scope='col'>, sort buttons, and aria-sort indicators." },
      { id: "tbody", label: "Data Rows", role: "Rows with hairline dividers, hover highlighting, and right-aligned tabular-nums cells." },
      { id: "toolbar", label: "Filter and Bulk Bar", role: "Optional top strip holding search, column visibility, and batch actions." },
    ],
    confusedWith: [
      { slug: "card", difference: "Cards present heterogeneous media and prose per item; data tables align uniform attributes across rows for direct column comparison." },
      { slug: "pagination", difference: "Pagination slices large collections into navigable pages; data tables render the tabular rows themselves and often pair with pagination." },
    ],
    agentPrompts: {
      vague: "Show the API runs in a sortable table.",
      precise:
        "Build a semantic <table> wrapped in an overflow-x: auto container with sticky <thead>, <th scope='col' aria-sort>, button triggers inside sortable headers, right-aligned font-variant-numeric: tabular-nums on numeric columns, explicit empty/loading states, and zero document horizontal scroll on 375px screens.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Unwrapped wide table stretches body beyond mobile viewport width",
        expectedSignal: "Wrap the table in a container with max-width: 100% and overflow-x: auto.",
      },
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Long unbroken IDs or URLs overflow adjacent table cells",
        expectedSignal: "Set overflow-wrap: anywhere or truncate monospace tokens with max-width inside table cells.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Sticky table header overlaps focused row controls during keyboard scroll",
        expectedSignal: "Apply scroll-margin-top equal to header height on table rows and interactive cells.",
      },
    ],
    specimenKind: "data-table",
    tokensUsed: ["--rule", "--ink-dark", "--muted", "--surface-hover", "--font-mono", "--page"],
    cssPrimitives: ["overflow-x: auto", "position: sticky", "font-variant-numeric: tabular-nums", "border-collapse", "scroll-margin-top"],
    faq: [
      {
        q: "Why should numeric columns in a data table be right-aligned with tabular numerals?",
        a: "Right alignment lines up ones, tens, and decimal points vertically, and font-variant-numeric: tabular-nums gives every digit identical advance width so numbers do not jitter horizontally when values update or sort.",
      },
      {
        q: "How should sortable column headers be marked up for screen readers?",
        a: "Keep the column header inside a <th scope='col' aria-sort='ascending|descending|none'> and place a native <button> inside the <th> to toggle sort direction rather than adding click handlers directly on the <th>.",
      },
    ],
    primaryKeyword: "data table ui design",
    secondaryKeywords: ["responsive data table css", "accessible sortable table", "tabular numerals table", "sticky table header"],
  },
  {
    slug: "context-menu",
    term: "Context Menu",
    aka: ["right-click menu", "contextual menu", "secondary-click menu", "pointer menu"],
    discipline: "design",
    pillar: "components",
    summary:
      "A context menu is a floating command list triggered by right-clicking, Shift+F10, or long-pressing a specific canvas element, appearing directly at the pointer coordinates. Because context menus are invisible until invoked, they must act as a power-user shortcut for actions that also remain discoverable through visible controls.",
    whenToUse: [
      "Accelerate repetitive per-item actions in dense workspaces such as file trees, canvas editors, or table rows (Rename, Duplicate, Copy Path, Delete).",
      "Expose secondary object-scoped commands without cluttering every row with six inline icon buttons.",
      "Keep pointer travel near zero on large desktop canvases where moving to a top toolbar breaks spatial focus.",
    ],
    whenNotToUse: [
      "Do not hide the sole way to perform a critical action inside a right-click menu; always mirror actions in a visible overflow menu or toolbar.",
      "Do not override the native browser context menu on standard prose paragraphs or links where users expect Copy, Open in New Tab, and Inspect.",
    ],
    anatomy: [
      { id: "target", label: "Target Region", role: "Scoped interactive element listening for contextmenu and Shift+F10 events." },
      { id: "surface", label: "Floating Menu", role: "Portaled role='menu' positioned at pointer coordinates and clamped inside viewport edges." },
      { id: "items", label: "Scoped Commands", role: "Grouped role='menuitem' entries with icons, shortcut hints, and destructive bottom grouping." },
      { id: "divider", label: "Group Separator", role: "Hairline role='separator' isolating destructive actions from routine commands." },
    ],
    confusedWith: [
      { slug: "dropdown-menu", difference: "Dropdown menus open from a visible trigger button; context menus open at pointer coordinates on secondary click or Shift+F10." },
      { slug: "popover", difference: "Popovers hold arbitrary forms or content anchored to a button; context menus hold a strict keyboard-roving list of commands." },
    ],
    agentPrompts: {
      vague: "Add a right-click menu to each file row.",
      precise:
        "Implement a scoped ContextMenu triggered via onContextMenu and Shift+F10 on file rows (preserving native context menu elsewhere), portaled with position: fixed clamped 8px inside all viewport edges, role='menu' arrow-key roving, typeahead search, destructive actions grouped at bottom, and a visible '...' DropdownMenu mirroring the same actions.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Menu opened near bottom-right corner clips off viewport",
        expectedSignal: "Flip menu origin horizontally and vertically when remaining viewport clearance is smaller than menu dimensions.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Context menu renders beneath sticky sidebar or modal layer",
        expectedSignal: "Render context menu in the top overlay z-index layer above sticky page chrome.",
      },
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Touch or keyboard users cannot reach right-click-only actions",
        expectedSignal: "Mirror every context menu command in an accessible visible row menu button.",
      },
    ],
    specimenKind: "dropdown-menu",
    tokensUsed: ["--black", "--ink-light", "--rule", "--accent", "--font-mono"],
    cssPrimitives: ["position: fixed", "z-index", "max-height", "overflow-y: auto", "user-select: none"],
    faq: [
      {
        q: "How do keyboard and mobile users access a web context menu?",
        a: "Support Shift+F10 and the ContextMenu key when the target item has focus, and always pair the row with a visible three-dot dropdown menu button so touch users and discoverability-first users have equal access.",
      },
      {
        q: "When is it acceptable to override the browser's default right-click menu?",
        a: "Override contextmenu only on discrete application objects (canvas nodes, file rows, spreadsheet cells) where domain actions add speed. Never block native right-click on body text, standard links, or form inputs.",
      },
    ],
    primaryKeyword: "context menu ui",
    secondaryKeywords: ["context menu vs dropdown menu", "right click menu web accessibility", "custom context menu positioning", "contextual menu ux"],
  },
  {
    slug: "dropdown-menu",
    term: "Dropdown Menu",
    aka: ["action menu", "overflow menu", "pulldown menu", "kebab menu"],
    discipline: "design",
    pillar: "components",
    summary:
      "A dropdown menu is a button-triggered floating list of discrete commands, navigation actions, or grouped toggles anchored beneath its trigger. It follows the ARIA menu button pattern with Up and Down arrow-key roving, Escape dismissal returning focus to the trigger, and strict separation from form select controls.",
    whenToUse: [
      "Group three to ten secondary actions under a visible trigger button such as 'Actions', 'Export', or an overflow icon.",
      "Provide account or workspace menus in a site header where space is constrained.",
      "Isolate rare or destructive commands behind a separator at the bottom of an action group.",
    ],
    whenNotToUse: [
      "Do not use a dropdown menu to select a form field value; use a native <select> or combobox.",
      "Do not bury the single primary action of a screen inside a dropdown menu.",
      "Do not nest multi-level hover submenus on touch devices where hover is unavailable.",
    ],
    anatomy: [
      { id: "trigger", label: "Menu Button", role: "Button with aria-haspopup='menu', aria-expanded, and rotating chevron indicator." },
      { id: "menu", label: "Menu Surface", role: "Portaled role='menu' container positioned relative to trigger with viewport flip." },
      { id: "group", label: "Command Group", role: "Optional labeled section separating related actions with hairline rules." },
      { id: "item", label: "Menu Item", role: "Action row carrying role='menuitem', optional leading icon, and shortcut keycap." },
    ],
    confusedWith: [
      { slug: "combobox", difference: "Comboboxes filter and bind a selected data value inside a form; dropdown menus execute immediate actions." },
      { slug: "context-menu", difference: "Context menus open at cursor coordinates on right-click; dropdown menus open anchored to a visible trigger button." },
      { slug: "popover", difference: "Popovers hold custom interactive layouts like forms or calendars; dropdown menus restrict children to arrow-navigated menu items." },
    ],
    agentPrompts: {
      vague: "Add an actions dropdown on each project card.",
      precise:
        "Use DropdownMenu with aria-haspopup='menu' and aria-expanded on the trigger, portaled floating surface flipping upward near the bottom edge, Up/Down/Home/End roving focus across role='menuitem', typeahead character matching, Escape returning focus to the trigger, and a separator above destructive Delete.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Dropdown menu clipped by overflow: hidden card or table row",
        expectedSignal: "Portal the menu surface to document.body with fixed coordinates so ancestor clipping never cuts off items.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Three-dot overflow trigger button has no accessible name",
        expectedSignal: "Add aria-label='Project actions' to icon-only menu trigger buttons.",
      },
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Compact menu items violate touch target size on phone",
        expectedSignal: "Give each menu item at least 36px to 44px row height on touch viewports.",
      },
    ],
    specimenKind: "dropdown-menu",
    uiComponent: "DropdownMenu",
    tokensUsed: ["--black", "--ink-light", "--rule", "--accent", "--surface-hover", "--font-mono"],
    cssPrimitives: ["position: fixed", "z-index", "min-width", "max-height", "overflow-y: auto"],
    faq: [
      {
        q: "What is the difference between a dropdown menu and a select input?",
        a: "A dropdown menu triggers immediate commands (Edit, Duplicate, Export, Sign Out) using role='menu', whereas a select or combobox lets the user choose a persistent data value (Country, Currency, Role) inside a form.",
      },
      {
        q: "Should a site header navigation dropdown use role='menu'?",
        a: "Usually no. Header navigation panels containing links work best as disclosure popovers (<button aria-expanded> revealing a <ul> of standard <a> links) so screen-reader link navigation and Tab order stay predictable.",
      },
    ],
    primaryKeyword: "dropdown menu ui",
    secondaryKeywords: ["dropdown menu vs select", "aria menu button pattern", "overflow menu design", "accessible dropdown menu"],
  },
  {
    slug: "switch-toggle",
    term: "Switch Toggle",
    aka: ["toggle switch", "boolean switch", "on-off switch", "sliding toggle"],
    discipline: "design",
    pillar: "components",
    summary:
      "A switch toggle is a binary control styled as a sliding thumb inside a track that turns a system setting on or off with immediate effect. Unlike a checkbox in a multi-field form that waits for a Save button, a switch commits its state change on click or Space and announces status via role='switch' and aria-checked.",
    whenToUse: [
      "Enable or disable a single system capability or preference that takes effect immediately (such as Notifications, Auto-Save, or Maintenance Mode).",
      "Present binary settings rows in preferences panels where the current on/off state must read visually at a glance.",
      "Replace ambiguous dual-state buttons whose active state looks identical to an action verb.",
    ],
    whenNotToUse: [
      "Do not use a switch toggle inside a form that requires clicking Submit before changes take effect; use a checkbox.",
      "Do not use a switch to choose between two unrelated nouns like 'Monthly' and 'Annual'; use a segmented control or radio group.",
      "Do not use a switch for multi-item list selection; use checkboxes.",
    ],
    anatomy: [
      { id: "label", label: "Setting Label", role: "Visible <label> describing what turns on, staying stable rather than flipping wording on toggle." },
      { id: "track", label: "Switch Track", role: "Pill container carrying role='switch' and aria-checked, shifting fill color at >= 3:1 non-text contrast." },
      { id: "thumb", label: "Sliding Thumb", role: "Circular handle translating along translateX on the compositor with subtle elevation." },
    ],
    confusedWith: [
      { slug: "checkbox", difference: "Checkboxes stage selections or form agreements until submission; switch toggles activate or deactivate a setting immediately." },
      { slug: "segmented-control", difference: "Segmented controls pick one named mode from two or more peers; switch toggles flip one boolean capability on or off." },
      { slug: "radio-group", difference: "Radio groups present mutually exclusive labeled choices inside forms, whereas switches represent one independent on/off state." },
    ],
    agentPrompts: {
      vague: "Add a toggle switch for dark mode and email alerts.",
      precise:
        "Use Switch rendered as <button role='switch' aria-checked={checked}> paired with a visible label and helper text, 44x24px minimum track with >= 3:1 border/fill contrast in both off and on states, Space and Enter toggle support, compositor translateX thumb motion honoring prefers-reduced-motion, and immediate persistence.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Off-state switch track blends into light page background",
        expectedSignal: "Give the off-state track a distinct border or fill exceeding 3:1 non-text WCAG contrast.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Switch button lacks aria-labelledby or associated label",
        expectedSignal: "Bind every role='switch' control to its visible setting title.",
      },
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Mini toggle track drops below touch target height on phone",
        expectedSignal: "Ensure the interactive switch or its wrapping label hit area reaches at least 24px to 44px.",
      },
    ],
    specimenKind: "switch",
    uiComponent: "Switch",
    tokensUsed: ["--accent", "--accent-ink", "--rule", "--page", "--ink-dark"],
    cssPrimitives: ["border-radius: 999px", "transform: translateX()", "transition", "prefers-reduced-motion"],
    faq: [
      {
        q: "When should I use a switch toggle instead of a checkbox?",
        a: "Use a switch when toggling applies an immediate state change (like enabling Airplane Mode or live notifications) with no Save button. Use a checkbox when the user is selecting items in a list or filling out a form that submits later.",
      },
      {
        q: "Should the label next to a switch change text when toggled?",
        a: "Keep the label static (for example, 'Automatic backups') rather than rewriting it from 'Enable backups' to 'Disable backups'. Changing the label text creates confusion about whether the text describes the current state or the next click.",
      },
    ],
    primaryKeyword: "toggle switch ui",
    secondaryKeywords: ["toggle switch vs checkbox", "aria role switch", "accessible toggle switch css", "switch component ux"],
  },
  {
    slug: "checkbox",
    term: "Checkbox",
    aka: ["check box", "multi-select box", "tri-state checkbox", "tick box"],
    discipline: "design",
    pillar: "components",
    summary:
      "A checkbox is a native or ARIA form control that lets users toggle one independent boolean option, select zero or more items from a list, or represent partial parent selection via an indeterminate third state. Checkboxes pair with clickable labels and typically commit values when a form submits.",
    whenToUse: [
      "Allow selecting zero, one, or multiple independent options inside a form or filter sidebar.",
      "Enable bulk row selection in a data table with a tri-state Select All checkbox in the table header.",
      "Capture explicit opt-in consent or policy acknowledgment prior to form submission.",
    ],
    whenNotToUse: [
      "Do not use checkboxes when only one option may be chosen; use a radio group.",
      "Do not use a checkbox for an instant live setting toggle with no submit step; use a switch toggle.",
    ],
    anatomy: [
      { id: "input", label: "Checkbox Control", role: "Native <input type='checkbox'> supporting checked, unchecked, and DOM indeterminate states." },
      { id: "indicator", label: "State Glyph", role: "Checkmark or horizontal dash (indeterminate) rendered at high contrast inside the box." },
      { id: "label", label: "Clickable Label", role: "Associated <label> expanding the hit area across the entire label text." },
      { id: "fieldset", label: "Group Legend", role: "Optional <fieldset><legend> uniting related multi-select options for screen readers." },
    ],
    confusedWith: [
      { slug: "radio-group", difference: "Radio buttons enforce mutually exclusive single selection, whereas checkboxes allow independent zero-to-many selections." },
      { slug: "switch-toggle", difference: "Switch toggles apply live system settings immediately; checkboxes stage selections inside forms or batch tables." },
    ],
    agentPrompts: {
      vague: "Add checkboxes for selecting notification channels and table rows.",
      precise:
        "Use native <input type='checkbox'> wrapped in a <fieldset><legend> with clickable <label> targets, 20x20px visible indicator inside a 44px touch hit target, explicit aria-checked='mixed' / DOM indeterminate support for Select All headers, and >= 3:1 unchecked border contrast.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "14px bare checkbox without label padding triggers cramped touch target",
        expectedSignal: "Extend the clickable <label> hit box to at least 24px to 44px height with vertical row spacing.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Table row selection checkbox has no accessible name",
        expectedSignal: "Bind aria-label='Select <row title>' on every table row checkbox.",
      },
      {
        finding: "off-center",
        status: "enforced",
        defectLabel: "Checkbox box misaligns vertically with multi-line label first line",
        expectedSignal: "Align the checkbox control to the optical center of the first line of label text.",
      },
    ],
    specimenKind: "checkbox-radio",
    tokensUsed: ["--accent", "--accent-ink", "--ink-dark", "--rule", "--page"],
    cssPrimitives: ["appearance: none", "accent-color", "display: inline-flex", "align-items: start", ":checked", ":indeterminate"],
    faq: [
      {
        q: "How does an indeterminate checkbox work in HTML and ARIA?",
        a: "HTML has no indeterminate attribute in markup; you set input.indeterminate = true in JavaScript (or aria-checked='mixed' on a custom role='checkbox') when some but not all child rows are selected.",
      },
      {
        q: "Should a vertical list of checkboxes align to the middle or top of wrapped labels?",
        a: "Align the checkbox to the first line of text rather than vertically centering against a three-line paragraph, so the control stays directly beside the option's primary phrase.",
      },
    ],
    primaryKeyword: "checkbox ui design",
    secondaryKeywords: ["checkbox vs radio button", "indeterminate checkbox", "accessible checkbox css", "checkbox vs switch"],
  },
  {
    slug: "radio-group",
    term: "Radio Group",
    aka: ["radio buttons", "single-choice group", "mutually exclusive options", "radio cards"],
    discipline: "design",
    pillar: "components",
    summary:
      "A radio group presents two to seven mutually exclusive options where selecting one option automatically deselects all others in the shared group. Users Tab into the group as a single stop and move selection with arrow keys, making radio groups ideal when every choice should stay visible for comparison.",
    whenToUse: [
      "Ask the user to pick exactly one option from two to six choices where seeing all descriptions side by side aids comparison (such as shipping speed or billing tier).",
      "Present form choices with secondary helper text or pricing attached to each option.",
      "Ensure one safe default choice is visible without forcing an extra click to open a menu.",
    ],
    whenNotToUse: [
      "Do not use a radio group when more than seven options exist; switch to a native <select> or combobox.",
      "Do not use radio buttons when users can pick multiple items or deselect all items; use checkboxes.",
      "Do not place a single standalone radio button on a form, because once selected it cannot be unchecked.",
    ],
    anatomy: [
      { id: "fieldset", label: "Group Container", role: "Semantic <fieldset> with <legend> (or role='radiogroup' + aria-labelledby) naming the choice." },
      { id: "radio", label: "Radio Input", role: "Native <input type='radio'> sharing one name attribute so browser arrow navigation works natively." },
      { id: "label", label: "Option Label", role: "Concise choice title paired with optional muted helper copy or price." },
    ],
    confusedWith: [
      { slug: "checkbox", difference: "Checkboxes allow independent multi-select and unchecking; radio groups enforce exactly one active choice within the group." },
      { slug: "segmented-control", difference: "Segmented controls are compact horizontal view switchers in toolbars; radio groups support rich vertical descriptions inside forms." },
      { slug: "combobox", difference: "Comboboxes collapse long lists behind a searchable input, whereas radio groups display every option immediately." },
    ],
    agentPrompts: {
      vague: "Let users choose between Starter, Pro, and Enterprise plans with radio buttons.",
      precise:
        "Implement a semantic <fieldset><legend> RadioGroup with three native <input type='radio' name='plan'> cards, full-card clickable <label> areas, one preselected recommended default, arrow-key navigation across options, tabular-nums pricing, and 2px focus-visible outlines.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Radio group lacks a <legend> or aria-labelledby group prompt",
        expectedSignal: "Wrap sibling radio inputs in <fieldset><legend> so screen readers announce the question.",
      },
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Bare circular radio dots fail touch spacing on mobile",
        expectedSignal: "Wrap each radio and its description in a full-width clickable label at least 44px tall.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Selected radio border or muted option description fails WCAG contrast",
        expectedSignal: "Keep radio borders >= 3:1 and helper descriptions >= 4.5:1 against the card surface.",
      },
    ],
    specimenKind: "checkbox-radio",
    tokensUsed: ["--accent", "--ink-dark", "--muted", "--rule", "--page", "--font-mono"],
    cssPrimitives: ["fieldset", "legend", "accent-color", "display: grid", ":has(:checked)", ":focus-visible"],
    faq: [
      {
        q: "Should a radio group always have one option preselected by default?",
        a: "Preselect the safest or most common option when a sensible default exists, because native radio buttons cannot be unchecked once clicked. Leave all radios unselected only when an unreviewed default would cause legal, billing, or safety harm.",
      },
      {
        q: "Why should radio options stack vertically instead of horizontally?",
        a: "Vertical stacking makes scanning labels faster, prevents ambiguous horizontal alignment between a dot and neighboring labels, and adapts onto 375px phone viewports without awkward wrapping.",
      },
    ],
    primaryKeyword: "radio group ui",
    secondaryKeywords: ["radio buttons vs checkbox", "accessible radio group fieldset", "radio cards css", "radio vs select dropdown"],
  },
  {
    slug: "progress-bar",
    term: "Progress Bar",
    aka: ["progress indicator", "loading bar", "meter bar", "completion bar"],
    discipline: "design",
    pillar: "components",
    summary:
      "A progress bar communicates the completion status of an active, time-bounded operation such as a file upload, build job, or quota migration. Determinate bars report exact percentages with tabular numerals and aria-valuenow, while indeterminate bars signal ongoing work when total duration is unknown.",
    whenToUse: [
      "Report live determinate completion for file uploads, downloads, database migrations, or batch exports lasting more than two seconds.",
      "Signal indeterminate activity inside a button or bar when a workflow duration cannot yet be estimated.",
      "Show quota consumption or storage usage (using native <meter> when measuring a static gauge rather than an active workflow).",
    ],
    whenNotToUse: [
      "Do not use a progress bar to reserve page layout geometry during initial page data fetching; use a skeleton loader.",
      "Do not fake linear progress that stalls at 99% for thirty seconds; switch to indeterminate state when progress cannot be measured.",
    ],
    anatomy: [
      { id: "label-row", label: "Label and Percentage", role: "Visible workflow description paired with right-aligned tabular-nums percentage or byte counter." },
      { id: "track", label: "Progress Track", role: "Full-width container carrying role='progressbar', aria-valuemin, aria-valuemax, and aria-valuenow." },
      { id: "fill", label: "Active Fill", role: "Compositor-scaled fill bar (scaleX or width) meeting >= 3:1 non-text contrast against the track." },
    ],
    confusedWith: [
      { slug: "skeleton-loader", difference: "Skeleton loaders preview incoming page geometry before paint; progress bars measure active workflow completion." },
      { slug: "stepper", difference: "Steppers show discrete multi-stage user workflows, whereas progress bars show continuous numeric or automated progress." },
    ],
    agentPrompts: {
      vague: "Show a progress bar while the archive uploads.",
      precise:
        "Render ProgressBar with role='progressbar', aria-labelledby, aria-valuemin=0, aria-valuemax=100, aria-valuenow={pct}, visible tabular-nums label ('42% · 12.4 MB of 29.5 MB'), transform: scaleX() fill at >= 3:1 track contrast, and static indeterminate fallback under prefers-reduced-motion.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Progress track or percentage caption fails contrast on surface",
        expectedSignal: "Keep text labels at >= 4.5:1 and fill-to-track separation at >= 3:1.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Progressbar element lacks an accessible label describing what is loading",
        expectedSignal: "Bind aria-label or aria-labelledby naming the active operation.",
      },
      {
        finding: "reduced-motion",
        status: "planned",
        defectLabel: "Indeterminate striped bar loops rapidly under reduced motion",
        expectedSignal: "Slow or halt continuous indeterminate animation when prefers-reduced-motion: reduce is active.",
      },
    ],
    specimenKind: "progress-bar",
    uiComponent: "ProgressBar",
    tokensUsed: ["--accent", "--rule", "--ink-dark", "--muted", "--font-mono"],
    cssPrimitives: ["progress", "meter", "transform: scaleX()", "transform-origin: left", "font-variant-numeric: tabular-nums"],
    faq: [
      {
        q: "When should I use HTML <meter> instead of <progress>?",
        a: "Use <progress> (or role='progressbar') for an active workflow moving toward completion, like uploading a file. Use <meter> for a static scalar gauge within a known range, like disk usage, password strength, or quota consumed.",
      },
      {
        q: "How do I avoid noisy screen-reader updates on fast-changing progress bars?",
        a: "Do not wrap the percentage text in aria-live='assertive'. Update aria-valuenow on the progressbar directly and throttle polite status announcements to meaningful milestones (such as every 25% and completion).",
      },
    ],
    primaryKeyword: "progress bar ui",
    secondaryKeywords: ["determinate vs indeterminate progress", "html progress vs meter", "accessible progress bar aria", "progress bar vs skeleton"],
  },
  {
    slug: "pagination",
    term: "Pagination",
    aka: ["page navigation", "pager", "numbered pages", "cursor pager"],
    discipline: "design",
    pillar: "components",
    summary:
      "Pagination splits a large dataset or archive into discrete, URL-addressable pages navigated through Previous, Next, and numbered page controls. Compared with infinite scroll, pagination keeps page footers reachable, preserves browser Back history, and lets users jump directly to specific result ranges.",
    whenToUse: [
      "Navigate large tables, search results, audit logs, or blog archives where users return to specific items or share page URLs.",
      "Keep a site footer reachable and memory footprint bounded instead of appending thousands of DOM rows.",
      "Pair numbered pages with total result counts ('Showing 21-40 of 184') so users understand dataset size.",
    ],
    whenNotToUse: [
      "Do not paginate short lists under roughly twenty items that scan faster on one screen.",
      "Do not use pagination for a sequential multi-step wizard; use a stepper.",
    ],
    anatomy: [
      { id: "nav", label: "Pagination Landmark", role: "Semantic <nav aria-label='Pagination'> wrapping an ordered list of links or buttons." },
      { id: "prev-next", label: "Step Controls", role: "Previous and Next triggers disabled at the first and last pages." },
      { id: "pages", label: "Page Numbers", role: "Tabular-nums page links with aria-current='page' on the active page and collapsed ellipses." },
      { id: "summary", label: "Range Summary", role: "Optional text reporting visible range and total count." },
    ],
    confusedWith: [
      { slug: "breadcrumb", difference: "Breadcrumbs navigate vertically up a site hierarchy; pagination steps horizontally across sibling pages of one dataset." },
      { slug: "stepper", difference: "Steppers enforce sequential form completion across dependent steps; pagination slices peer items in an archive." },
    ],
    agentPrompts: {
      vague: "Add pagination to the bottom of the search results.",
      precise:
        "Render Pagination inside <nav aria-label='Pagination'> with Previous/Next links, tabular-nums page buttons capped at 7 visible slots via ellipses, aria-current='page' on the active page, URL query sync (?page=2), 36px+ touch targets, and compact 'Page 2 of 14' layout on mobile.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Tightly packed single-digit page links cause touch mis-taps",
        expectedSignal: "Give every page button at least 36px width and height with 6px gaps on mobile.",
      },
      {
        finding: "page-scroll",
        status: "enforced",
        defectLabel: "Uncapped row of 20 page numbers overflows phone viewport",
        expectedSignal: "Truncate middle page numbers with ellipses and show compact Prev / Page X of Y / Next on narrow screens.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Icon-only chevron pagination buttons lack accessible labels",
        expectedSignal: "Add explicit aria-label='Previous page' and aria-label='Next page' names.",
      },
    ],
    specimenKind: "pagination",
    tokensUsed: ["--ink-dark", "--accent", "--accent-ink", "--rule", "--font-mono"],
    cssPrimitives: ["display: flex", "align-items: center", "gap", "font-variant-numeric: tabular-nums"],
    faq: [
      {
        q: "When is pagination better than infinite scroll?",
        a: "Choose pagination for search results, tables, dashboards, and archives where users compare items, bookmark URLs, hit Back from detail pages, or need access to the page footer. Reserve infinite scroll for passive discovery feeds.",
      },
      {
        q: "Should pagination controls be <a> links or <button> elements?",
        a: "Use <a> links with real href query parameters (?page=3) whenever pages are URL-addressable so users can open pages in new tabs, copy links, and navigate reliably with browser history.",
      },
    ],
    primaryKeyword: "pagination ui design",
    secondaryKeywords: ["pagination vs infinite scroll", "accessible pagination nav", "mobile pagination pattern", "cursor pagination ui"],
  },
  {
    slug: "avatar",
    term: "Avatar",
    aka: ["user avatar", "profile picture", "initials badge", "identity thumbnail"],
    discipline: "design",
    pillar: "components",
    summary:
      "An avatar is a compact square or circular thumbnail representing a person, team, or organization alongside comments, assignees, or account menus. Resilient avatars reserve explicit aspect-ratio dimensions, apply object-fit: cover to prevent image stretching, and degrade deterministically to high-contrast initials when photos fail to load.",
    whenToUse: [
      "Identify authors, assignees, reviewers, or active collaborators quickly in dense lists, comments, and activity feeds.",
      "Represent the signed-in account trigger in a header menu or workspace switcher.",
      "Cluster overlapping collaborator avatars (capped at 3 to 5 plus a '+N' counter) on shared documents.",
    ],
    whenNotToUse: [
      "Do not render raw uncropped aspect-ratio photos without object-fit: cover, which distorts portraits.",
      "Do not rely on an avatar alone without adjacent visible text when identifying critical owners in audit tables.",
    ],
    anatomy: [
      { id: "frame", label: "Clipped Frame", role: "Fixed-size aspect-ratio: 1 container with border-radius and hairline border." },
      { id: "image", label: "Portrait Image", role: "<img> using object-fit: cover and appropriate alt text (empty alt='' when paired with adjacent visible name)." },
      { id: "fallback", label: "Initials Fallback", role: "Deterministic 1-to-2 character monogram displayed while loading or after image error." },
      { id: "presence", label: "Optional Presence Ring", role: "High-contrast indicator separated with a surface-colored ring when showing live status." },
    ],
    confusedWith: [
      { slug: "badge", difference: "Badges show status or counts; avatars identify a specific user, team, or organization." },
      { slug: "stretched-image", difference: "Stretched image is the visual defect caused when an avatar omits object-fit: cover or mismatches width and height attributes." },
    ],
    agentPrompts: {
      vague: "Show user profile pictures next to each comment.",
      precise:
        "Build an Avatar component sized at 32x32px with explicit width/height attributes, aspect-ratio: 1, object-fit: cover, flex-shrink: 0, deterministic high-contrast initials fallback on image error, and alt='' whenever the user's full name renders beside it.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "image",
        status: "enforced",
        defectLabel: "A broken avatar URL or a stretch of more than 8% under object-fit: fill",
        expectedSignal: "The stretch check skips SVG URLs and needs both content dimensions to exceed 24px. Use object-fit: cover for portraits and show initials if the image fails to load.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Initials monogram fails 4.5:1 contrast over hashed pastel background",
        expectedSignal: "Constrain fallback palette tokens so every initials color pair exceeds WCAG AA.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Standalone clickable avatar button has no accessible name",
        expectedSignal: "Add aria-label='Account menu for <name>' when an avatar acts as a button without visible text.",
      },
    ],
    specimenKind: "avatar",
    tokensUsed: ["--rule", "--page", "--ink-dark", "--ink-light", "--font-mono"],
    cssPrimitives: ["aspect-ratio: 1", "object-fit: cover", "border-radius: 999px", "flex-shrink: 0", "overflow: hidden"],
    faq: [
      {
        q: "What should the alt text of a user avatar be?",
        a: "When the user's name is already printed right next to the avatar (such as in a comment header), use alt='' so screen readers do not announce the name twice. When the avatar stands alone, set alt to the person's name.",
      },
      {
        q: "Why do avatars sometimes squish into ovals inside flex rows?",
        a: "Flex items default to flex-shrink: 1, so long sibling text compresses a fixed-width avatar horizontally. Always add flex-shrink: 0 alongside explicit width, height, and aspect-ratio: 1.",
      },
    ],
    primaryKeyword: "avatar ui component",
    secondaryKeywords: ["avatar fallback initials", "css avatar object fit", "overlapping avatar stack", "accessible avatar alt text"],
  },
  {
    slug: "file-dropzone",
    term: "File Dropzone",
    aka: ["upload dropzone", "drag-and-drop uploader", "file input zone", "drop target"],
    discipline: "design",
    pillar: "components",
    summary:
      "A file dropzone is a bordered upload region that accepts files via pointer drag-and-drop while backing every interaction with a standard keyboard-accessible file picker input. Production dropzones state accepted file types and size limits upfront, highlight active drag-over states distinctly, and report per-file progress and rejection reasons inline.",
    whenToUse: [
      "Collect documents, images, CSV imports, or archives where desktop users frequently drag files straight from Finder or Explorer.",
      "Accept multi-file batch uploads that need per-file validation, upload progress bars, and individual removal controls.",
      "Replace tiny default browser file inputs when uploading is the primary action of a modal or setup step.",
    ],
    whenNotToUse: [
      "Do not rely exclusively on drag-and-drop without an explicit Browse Files button; mobile and keyboard users cannot drag from a desktop file manager.",
      "Do not use a giant dropzone box for a single optional avatar field inside a long settings form; use a compact button.",
    ],
    anatomy: [
      { id: "zone", label: "Drop Target Frame", role: "Dashed-border container responding to dragenter, dragover, dragleave, and drop states." },
      { id: "picker", label: "Native File Input", role: "Visually hidden <input type='file'> activated via label or button for full keyboard and touch parity." },
      { id: "constraints", label: "Constraint Copy", role: "Upfront text listing accepted MIME extensions and maximum file size in MB." },
      { id: "queue", label: "File Queue List", role: "List of queued files showing name, byte size, progress bar, error message, and remove button." },
    ],
    confusedWith: [
      { slug: "progress-bar", difference: "Progress bars display upload completion inside individual file rows; the file dropzone is the enclosing input and validation surface." },
      { slug: "empty-state", difference: "Empty states explain zero-item collections; a file dropzone is an active form input waiting for file selection." },
    ],
    agentPrompts: {
      vague: "Build a drag and drop file uploader for CSV imports.",
      precise:
        "Implement a FileDropzone backed by a keyboard-focusable <input type='file' accept='.csv'> and visible 'Choose file' button, explicit upfront copy ('CSV up to 10 MB'), distinct drag-over border/tint highlight, inline per-file size/type rejection messages in an aria-live region, and removable queued file rows.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Hidden file input or remove-file icon lacks an accessible name",
        expectedSignal: "Connect the file input to a visible label and label every queued file's remove button with the filename.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Dashed border or accepted-format hint drops below contrast minimum",
        expectedSignal: "Keep dropzone border >= 3:1 and constraint text >= 4.5:1 against the surface.",
      },
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Long uploaded filename overflows queued file row on mobile",
        expectedSignal: "Set min-width: 0 and text-overflow: ellipsis on filename cells while keeping byte size and remove button flex-shrink: 0.",
      },
    ],
    specimenKind: "dropzone",
    tokensUsed: ["--rule", "--accent", "--ink-dark", "--muted", "--surface-hover", "--font-mono"],
    cssPrimitives: ["border-style: dashed", "display: flex", "min-width: 0", "text-overflow: ellipsis", ":focus-within"],
    faq: [
      {
        q: "How do I prevent flickering drag-leave events when dragging over child elements inside a dropzone?",
        a: "Track drag depth with an integer counter incremented on dragenter and decremented on dragleave (resetting to 0 on drop), or verify zone.contains(event.relatedTarget) === false before clearing the active drag highlight.",
      },
      {
        q: "Why must a drag-and-drop uploader always include a clickable file picker?",
        a: "Keyboard users, screen-reader users, and mobile touch users cannot drag files from a desktop window. Triggering a real <input type='file'> guarantees full accessibility and native OS photo/file pickers.",
      },
    ],
    primaryKeyword: "file dropzone ui",
    secondaryKeywords: ["drag and drop file upload ux", "accessible file input", "dropzone react component", "file upload validation ui"],
  },
  {
    slug: "card",
    term: "Card",
    aka: ["content card", "surface tile", "summary panel", "bento tile"],
    discipline: "design",
    pillar: "components",
    summary:
      "A card is a bounded rectangular surface grouping related information about a single subject, such as a preview thumbnail, title, metadata, and actions, inside a grid or list. Disciplined cards enforce optical border-radius nesting, consistent internal padding, flex truncation, and one unambiguous interactive pattern instead of nested clickable links.",
    whenToUse: [
      "Display heterogeneous collections (articles, templates, integrations, or media items) inside responsive multi-column grids.",
      "Group a self-contained dashboard metric, chart, or summary block with distinct surface separation.",
      "Give scan-heavy browse pages predictable visual boundaries and breathing room across breakpoints.",
    ],
    whenNotToUse: [
      "Do not wrap every form field or paragraph in nested cards inside cards, which wastes space and creates noisy border clutter.",
      "Do not use cards when users must compare five numeric columns rapidly across fifty records; use a data table.",
    ],
    anatomy: [
      { id: "container", label: "Card Surface", role: "Bordered or elevated container establishing padding, outer border radius, and surface tone." },
      { id: "media", label: "Optional Media Slot", role: "Fixed aspect-ratio visual with nested inner radius (outer radius minus padding)." },
      { id: "body", label: "Content Region", role: "Heading, concise description (line-clamped if needed), and muted metadata." },
      { id: "footer", label: "Action Footer", role: "Bottom-aligned action row pinned via margin-top: auto or CSS subgrid so grid rows align." },
    ],
    confusedWith: [
      { slug: "data-table", difference: "Data tables align uniform attributes across rows for numeric comparison; cards group varied media and copy per entity." },
      { slug: "bento-grid", difference: "Bento grid is an asymmetric multi-span layout system composed of cards; a card is the individual container unit." },
      { slug: "border-radius-nesting", difference: "Border-radius nesting is the geometric rule governing outer card radius versus inner element radius." },
    ],
    agentPrompts: {
      vague: "Make a grid of cards for the vocabulary terms.",
      precise:
        "Build a Card grid using grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr)), hairline 1px border (--rule), outer radius 12px with inner media radius matching outer minus padding, a single stretched heading <a> link (no nested interactive buttons inside <a>), line-clamp: 3 on descriptions, and margin-top: auto on card footers.",
      verifyCmd: "npx vlint look http://127.0.0.1:3000/ --at desktop,phone",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Card text or CTA button clips inside fixed-height tile",
        expectedSignal: "Let cards size to content height using grid stretch and subgrid alignment rather than fixed pixel heights.",
      },
      {
        finding: "image",
        status: "enforced",
        defectLabel: "Card thumbnail stretches past natural aspect ratio",
        expectedSignal: "Apply aspect-ratio and object-fit: cover on every card media image.",
      },
      {
        finding: "spill",
        status: "enforced",
        defectLabel: "Long unbroken slug or URL spills past card padding",
        expectedSignal: "Set min-width: 0 on card grid items and overflow-wrap: break-word on inline tokens.",
      },
    ],
    specimenKind: "card",
    tokensUsed: ["--page", "--ink-dark", "--muted", "--rule", "--surface-hover", "--gutter"],
    cssPrimitives: ["display: flex", "flex-direction: column", "grid-template-rows: subgrid", "border-radius", "aspect-ratio", "min-width: 0"],
    faq: [
      {
        q: "How should I make an entire card clickable without breaking accessibility?",
        a: "Avoid wrapping an entire multi-paragraph card inside a single <a> tag (which forces screen readers to read the entire card as one giant link). Place the <a> on the card's heading and stretch its ::after pseudo-element over the card, elevating any secondary buttons above it with position: relative and z-index.",
      },
      {
        q: "How do I keep card footers aligned horizontally across uneven descriptions in a grid?",
        a: "Set display: flex and flex-direction: column on the card container and apply margin-top: auto to the footer (or use CSS subgrid across card rows so headings, bodies, and footers align across sibling columns).",
      },
    ],
    primaryKeyword: "card ui component",
    secondaryKeywords: ["accessible clickable card", "css subgrid cards", "card vs table ux", "card border radius nesting"],
  },
];
