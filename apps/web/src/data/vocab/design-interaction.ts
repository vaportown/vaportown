// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";

export const DESIGN_INTERACTION_TERMS: readonly VocabTerm[] = [
  {
    slug: "affordance",
    term: "Affordance",
    aka: ["perceived affordance", "interactive affordance", "action possibility"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "An affordance is the action relationship between an interface element and a user, defining which operations the control supports such as pressing, dragging, toggling, or resizing. In web UI engineering, working affordances come from semantic HTML elements, pointer handlers, and keyboard bindings, while visual cues communicate those capabilities before interaction.",
    whenToUse: [
      "Audit every custom interactive surface so its DOM semantics match the physical action implied by its layout.",
      "Use native button, a, input, details, and dialog elements so browser focus, activation, and assistive-technology affordances ship by default.",
      "Pair custom drag handles, splitters, or sliders with explicit ARIA roles, keyboard increments, and pointer hit areas.",
    ],
    whenNotToUse: [
      "Do not style non-interactive cards or static badges with hover lifts, pointer cursors, or accent borders that promise a click action.",
      "Do not treat affordance as a synonym for decorative chrome; a button has a press affordance only when activation works.",
    ],
    anatomy: [
      { id: "control", label: "Semantic Control", role: "Native element or ARIA role backing the action" },
      { id: "trigger", label: "Input Binding", role: "Pointer, touch, and keyboard activation handlers" },
      { id: "boundary", label: "Hit Boundary", role: "Interactive box that receives click and tap events" },
      { id: "feedback", label: "State Response", role: "Visible and announced change on hover, press, or toggle" },
    ],
    confusedWith: [
      {
        slug: "signifier",
        difference: "An affordance is the action an element supports; a signifier is the visible or audible cue that tells the user where and how to act.",
      },
      {
        slug: "focus-ring",
        difference: "A focus ring signals current keyboard focus on an active element, whereas affordance describes the underlying capability of the control.",
      },
      {
        slug: "touch-target-size",
        difference: "Touch target size governs the physical dimensions of the hit box rather than which actions the control supports.",
      },
    ],
    agentPrompts: {
      vague: "Make these cards feel clickable and interactive.",
      precise:
        "Implement each action item as a native button or anchor with native keyboard activation, visible hover and focus-visible states, an accessible name, and an unobstructed hit area instead of attaching onClick to a div.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Interactive control lacks an accessible name",
        expectedSignal: "Every focusable button, link, and custom control exposes visible text or an ARIA label.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Overlay or sibling element blocks the control center",
        expectedSignal: "Hit-testing the center of every interactive control lands on that control itself.",
      },
    ],
    specimenKind: "affordance",
    tokensUsed: ["--accent", "--ink-dark", "--ink-light", "--rule-on-light", "--rule-on-dark"],
    cssPrimitives: ["cursor: pointer", ":hover", ":active", ":focus-visible", "touch-action"],
    faq: [
      {
        q: "What is the difference between an affordance and a signifier in UI design?",
        a: "An affordance is the possible action between a user and a control, such as pressing a button or dragging a splitter. A signifier is the perceptible cue, like a border, label, icon, or focus outline, that reveals where that action lives.",
      },
      {
        q: "Why do div click handlers break affordance in web apps?",
        a: "A generic div with an onClick handler lacks keyboard focusability, Enter and Space activation, and an interactive accessibility role. Screen-reader and keyboard users receive none of the behavior a native button provides automatically.",
      },
    ],
    primaryKeyword: "affordance in ui design",
    secondaryKeywords: ["ui affordance", "perceived affordance", "interactive affordance", "design affordance"],
  },
  {
    slug: "signifier",
    term: "Signifier",
    aka: ["visual cue", "interaction signifier", "perceived cue"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "A signifier is a perceptible visual, textual, or auditory cue that communicates where an interaction exists, what it will do, and which state it currently holds. Examples include button labels, underline styling on links, drag-handle grip dots, chevron disclosure indicators, cursor changes, and active selection borders.",
    whenToUse: [
      "Distinguish interactive controls from static text and surfaces using consistent border, fill, underline, or icon signifiers.",
      "Indicate direction and behavior before activation, such as a chevron for expandable sections or an external-link glyph for off-site navigation.",
      "Pair color changes with a second signifier like shape, underline, icon, or label text so color-vision differences never hide state.",
    ],
    whenNotToUse: [
      "Do not rely on hover-only signifiers for primary actions because touch screens and keyboard users never hover before discovering a control.",
      "Do not place interactive signifiers like underlines or chevrons on static headings or decorative summary tiles.",
    ],
    anatomy: [
      { id: "label", label: "Action Label", role: "Verb-first text naming what activation performs" },
      { id: "glyph", label: "Directional Glyph", role: "Chevron, grip, or icon indicating interaction mode" },
      { id: "surface", label: "Surface Contrast", role: "Border, fill, or underline separating control from ground" },
      { id: "state", label: "State Marker", role: "Pressed, selected, disabled, or expanded visual shift" },
    ],
    confusedWith: [
      {
        slug: "affordance",
        difference: "A signifier is the visible or audible cue pointing to an action, while an affordance is the capability itself.",
      },
      {
        slug: "focus-visible",
        difference: "Focus-visible renders a signifier specifically for keyboard navigation focus rather than resting discoverability.",
      },
      {
        slug: "tooltip",
        difference: "A tooltip exposes supplemental copy on hover or focus; a signifier must stay visible at rest so users recognize the control immediately.",
      },
    ],
    agentPrompts: {
      vague: "Make it more obvious that users can drag or click this row.",
      precise:
        "Add a resting grip-dot signifier on the left edge, a 1px hairline border shift on hover, a focus-visible outline using --accent, and a descriptive aria-label so interactive rows read differently from static rows.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at desktop",
    },
    raRules: [
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Text or label signifier falls below WCAG AA contrast",
        expectedSignal: "Painted text contrast meets at least 4.5:1 for normal text and 3:1 for large text.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Icon-only signifier has no accessible name",
        expectedSignal: "Every icon button or graphic trigger exposes an accessible label to assistive tech.",
      },
    ],
    specimenKind: "affordance",
    tokensUsed: ["--accent", "--ink-dark", "--ink-light", "--muted", "--rule-on-light"],
    cssPrimitives: ["text-decoration-thickness", "text-underline-offset", "border-color", "cursor"],
    faq: [
      {
        q: "How did Don Norman refine affordance versus signifier?",
        a: "Norman introduced signifiers in design writing because teams called visible cues affordances. An affordance exists whether or not it is visible; a signifier is the designed signal that makes the right action discoverable.",
      },
      {
        q: "Why should links avoid relying on color alone as a signifier?",
        a: "Inline links distinguished only by hue fail users with color-vision deficiency and drop below contrast on tinted surfaces. Keeping an underline or a 3:1 contrast difference plus a secondary hover and focus cue keeps links legible.",
      },
    ],
    primaryKeyword: "signifier in ui design",
    secondaryKeywords: ["ui signifiers", "affordance vs signifier", "visual signifier", "interaction cue"],
  },
  {
    slug: "focus-trap",
    term: "Focus Trap",
    aka: ["focus containment", "modal focus loop", "keyboard trap"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "A focus trap constrains Tab and Shift+Tab keyboard traversal inside an active modal surface such as a dialog, drawer, or command palette so focus cannot leak onto obscured background controls. When the overlay closes, the focus trap releases and restores focus to the exact trigger element that opened it.",
    whenToUse: [
      "Enforce a focus trap on every modal dialog, slide-over sheet, or command palette that blocks background interaction.",
      "Move initial focus inside the container on open, choosing the primary input, dialog heading, or first safe action rather than a destructive button.",
      "Save the previously focused element before opening and restore focus to it on close or cancellation.",
    ],
    whenNotToUse: [
      "Never trap focus inside non-modal popovers, inline accordions, banners, or toasts where background page controls must remain reachable.",
      "Never build a focus trap without an immediate keyboard exit such as Escape or a focusable Close button, or it violates WCAG 2.1.2 No Keyboard Trap.",
    ],
    anatomy: [
      { id: "sentinel-start", label: "Start Sentinel", role: "Wraps Shift+Tab from first control to last control" },
      { id: "initial-focus", label: "Initial Target", role: "Element focused immediately when the modal opens" },
      { id: "tab-ring", label: "Focusable Ring", role: "Ordered tabbable controls inside the modal container" },
      { id: "return-ref", label: "Return Trigger", role: "Invoker element restored when the modal closes" },
    ],
    confusedWith: [
      {
        slug: "inert-background",
        difference: "A focus trap loops Tab within the modal container; inert-background disables pointer, focus, and accessibility tree access on everything behind it.",
      },
      {
        slug: "modal-dialog",
        difference: "Modal dialog is the overlay component itself, whereas focus trap is the keyboard containment behavior required inside it.",
      },
      {
        slug: "escape-to-dismiss",
        difference: "Escape to dismiss is the keyboard exit gesture that closes the modal and releases the focus trap.",
      },
    ],
    agentPrompts: {
      vague: "Keep keyboard focus inside the modal when it opens.",
      precise:
        "Render the modal with native dialog.showModal() or ModalSheet from @vaportown/ui so Tab and Shift+Tab cycle strictly inside the dialog, Escape closes it, background siblings are inert, and focus returns to the opening trigger on unmount.",
      verifyCmd: "vlint check modal-open",
    },
    raRules: [
      {
        finding: "focus-trap",
        status: "planned",
        defectLabel: "Tab traversal escapes an open modal dialog into obscured background controls",
        expectedSignal: "Repeated Tab and Shift+Tab presses stay inside the active modal and restore trigger focus on Escape.",
      },
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Modal journey assertion failed on focus containment or focus restoration",
        expectedSignal: "Active element remains inside the modal across Tab cycles and returns to the invoker after close.",
      },
    ],
    specimenKind: "focus-trap",
    uiComponent: "ModalSheet",
    tokensUsed: ["--dark", "--black", "--accent", "--ink-light", "--rule-on-dark"],
    cssPrimitives: ["::backdrop", ":focus-visible", "overscroll-behavior: contain"],
    faq: [
      {
        q: "Does native HTML dialog.showModal() create a focus trap automatically?",
        a: "Yes. Opening a native dialog element with showModal() promotes it to the browser top layer, marks the rest of the document inert, traps Tab navigation inside the dialog, and handles Escape dismissal.",
      },
      {
        q: "Where should focus go when a modal focus trap closes?",
        a: "Return focus to the exact trigger control that opened the modal. If that trigger was removed by a destructive action, move focus to the next logical sibling, container heading, or main landmark.",
      },
    ],
    primaryKeyword: "focus trap accessibility",
    secondaryKeywords: ["modal focus trap", "keyboard focus trap", "aria modal focus", "dialog focus management"],
  },
  {
    slug: "roving-tabindex",
    term: "Roving Tabindex",
    aka: ["roving focus", "single tab stop pattern", "composite widget focus"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "Roving tabindex is a keyboard focus pattern for composite widgets such as tab lists, toolbars, radio groups, and tree views where only the active item carries tabindex=\"0\" and every sibling carries tabindex=\"-1\". Arrow keys move focus and update which element holds the single Tab stop.",
    whenToUse: [
      "Use roving tabindex for horizontal or vertical tab strips, segmented controls, radio groups, toolbars, and dense menu lists so Tab exits the widget in one press.",
      "Bind ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Home, and End to move tabindex=\"0\" and call focus() on the next enabled item.",
      "Preserve the last active child as the single tab stop so Shift+Tab returns to the selected item rather than resetting to item one.",
    ],
    whenNotToUse: [
      "Do not use roving tabindex on independent page links, top-level navigation anchors, or stacked form fields where users expect Tab to visit every control.",
      "Do not mix roving tabindex with aria-activedescendant on the same widget; pick one focus model and keep DOM focus consistent.",
    ],
    anatomy: [
      { id: "composite", label: "Composite Container", role: "Widget root with role=tablist, toolbar, or radiogroup" },
      { id: "active-stop", label: "Active Tab Stop", role: "Current item set to tabindex=0 in the page Tab order" },
      { id: "inactive-stops", label: "Sibling Items", role: "Peer items set to tabindex=-1 until arrow-selected" },
      { id: "arrow-handler", label: "Arrow Key Handler", role: "Moves tabindex=0 and DOM focus across enabled items" },
    ],
    confusedWith: [
      {
        slug: "keyboard-navigation",
        difference: "Keyboard navigation covers all focus, shortcut, and activation behavior across a page; roving tabindex is the specific single-tab-stop mechanism for composite widgets.",
      },
      {
        slug: "tabs",
        difference: "Tabs are a UI component that implements roving tabindex inside its tablist header.",
      },
      {
        slug: "focus-trap",
        difference: "Roving tabindex collapses a group into one Tab stop while letting Tab leave the widget freely, whereas a focus trap prevents Tab from leaving a modal.",
      },
    ],
    agentPrompts: {
      vague: "Make the tabs and toolbar work better with the keyboard.",
      precise:
        "Implement roving tabindex on the tablist so only the active tab has tabindex=0 and sibling tabs have tabindex=-1; bind ArrowLeft, ArrowRight, Home, and End to move focus and wrap across enabled tabs while keeping Tab as a single stop.",
      verifyCmd: "vlint check tabs-keyboard",
    },
    raRules: [
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Composite widget fails single-tab-stop or arrow-key roving expectation",
        expectedSignal: "Tab enters the active item once, Arrow keys shift tabindex=0 across siblings, and next Tab exits the group.",
      },
      {
        finding: "combobox",
        status: "enforced",
        defectLabel: "Expanded picker active option is missing or detached from popup",
        expectedSignal: "Highlighted option stays inside the accessible popup and remains exposed to assistive technology.",
      },
    ],
    specimenKind: "keyboard-roving",
    uiComponent: "Tabs",
    tokensUsed: ["--accent", "--ink-dark", "--ink-light", "--rule-on-light", "--paper"],
    cssPrimitives: [":focus-visible", "[aria-selected=\"true\"]", "[tabindex=\"0\"]"],
    faq: [
      {
        q: "When should you use roving tabindex instead of aria-activedescendant?",
        a: "Use roving tabindex when native DOM focus can move onto each item, such as tabs, radio groups, and toolbars. Use aria-activedescendant when DOM focus must stay inside a text input, such as an editable combobox or command palette.",
      },
      {
        q: "Why does roving tabindex improve keyboard ergonomics?",
        a: "Without roving tabindex, a 12-button toolbar or 40-row tree forces keyboard users to press Tab dozens of times to reach content below it. Collapsing the group to one Tab stop lets Tab skip the group and arrows inspect inside it.",
      },
    ],
    primaryKeyword: "roving tabindex",
    secondaryKeywords: ["roving tabindex pattern", "aria arrow key navigation", "composite widget focus", "tabindex 0 -1"],
  },
  {
    slug: "touch-target-size",
    term: "Touch Target Size",
    aka: ["tap target size", "pointer target area", "WCAG target size"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "Touch target size is the clickable and tappable area of an interactive control on touch and pointer viewports. WCAG 2.2 Level AA sets a 24x24 CSS pixel minimum with spacing exceptions, while mobile platform guidelines and WCAG AAA recommend 44x44 or 48x48 pixels to prevent mis-taps between adjacent controls.",
    whenToUse: [
      "Size primary touch buttons, nav triggers, and icon controls to at least 44x44 CSS pixels on phone and coarse-pointer viewports.",
      "Keep dense desktop toolbar icons at or above 24x24 CSS pixels with visible separation, or expand their hit box on touch breakpoints.",
      "Verify rendered bounding boxes and neighbor spacing in headless Chromium at phone widths with vlint.",
    ],
    whenNotToUse: [
      "Do not inflate inline text links inside body paragraphs with forced 44px heights, which breaks line rhythm and is exempted by WCAG 2.5.8.",
      "Do not visually enlarge a small icon graphic when invisible padding or hit slop can expand the clickable area without cluttering the layout.",
    ],
    anatomy: [
      { id: "glyph", label: "Visual Icon", role: "Visible glyph or label centered inside the control" },
      { id: "hit-box", label: "Hit Bounding Box", role: "Rendered clickable rectangle measured in CSS pixels" },
      { id: "spacing", label: "Neighbor Clearance", role: "Distance between adjacent control edges to prevent mis-taps" },
      { id: "breakpoint", label: "Coarse Pointer Rule", role: "Media query expanding targets on touch screens" },
    ],
    confusedWith: [
      {
        slug: "hit-slop",
        difference: "Touch target size is the total interactive dimension requirement; hit slop is the invisible padding technique used to reach that size without enlarging the visible icon.",
      },
      {
        slug: "cramped-touch-target",
        difference: "Touch target size is the interaction guideline, whereas cramped-touch-target is the visual defect reported by vlint's small-target finding.",
      },
      {
        slug: "affordance",
        difference: "Affordance defines what action a control supports; touch target size determines whether a finger can activate it accurately.",
      },
    ],
    agentPrompts: {
      vague: "Make the mobile buttons easier to tap.",
      precise:
        "Enforce a minimum 44x44px hit box on coarse-pointer viewports and at least 24x24px with 8px gap between adjacent icon buttons on desktop so no touch control triggers vlint small-target.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Control on a touch view is smaller than 24px and crowded by a neighbor",
        expectedSignal: "Every interactive control on touch views is at least 24x24px or has sufficient clearance around it.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Expanded hit target overlaps and blocks an adjacent control center",
        expectedSignal: "Adjacent controls keep non-overlapping center hit points.",
      },
    ],
    specimenKind: "touch-target",
    tokensUsed: ["--gutter", "--radius", "--accent", "--rule-on-light"],
    cssPrimitives: ["min-width: 44px", "min-height: 44px", "@media (pointer: coarse)", "gap"],
    faq: [
      {
        q: "What is the minimum touch target size under WCAG 2.2?",
        a: "WCAG 2.2 Success Criterion 2.5.8 (Level AA) requires targets to be at least 24 by 24 CSS pixels unless a 24px diameter circle centered on the target does not intersect any other target. Level AAA (2.5.5) requires 44 by 44 CSS pixels.",
      },
      {
        q: "How does vlint decide whether to report a small-target finding?",
        a: "On touch views, vlint flags a control only when it is smaller than tapTarget (24px by default) and another interactive control sits close enough to hit by mistake. Isolated small controls and inline paragraph links are left alone.",
      },
    ],
    primaryKeyword: "touch target size",
    secondaryKeywords: ["wcag target size", "minimum tap target size", "44px touch target", "24px target size minimum"],
  },
  {
    slug: "keyboard-navigation",
    term: "Keyboard Navigation",
    aka: ["keyboard accessibility", "tab order", "keyboard-only workflow"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "Keyboard navigation ensures every interactive feature in a web interface can be reached, operated, and dismissed using only the keyboard, without pointer hover or drag dependencies. Reliable keyboard support pairs logical DOM tab order with standard Enter, Space, Escape, and Arrow key bindings plus visible focus states.",
    whenToUse: [
      "Verify that DOM source order matches visual reading order so Tab moves predictably without positive tabindex hacks.",
      "Provide a skip-to-main-content link, standard button and link activation, Escape dismissal for overlays, and keyboard equivalents for drag or hover actions.",
      "Support command palettes and single-key or modifier shortcuts without hijacking browser defaults or text inputs.",
    ],
    whenNotToUse: [
      "Never set positive tabindex values (such as tabindex=\"1\" or \"2\"), which scramble tab order across the whole document.",
      "Never intercept single-character global shortcuts while focus sits inside an input, textarea, or contenteditable element.",
    ],
    anatomy: [
      { id: "tab-order", label: "DOM Tab Order", role: "Natural reading sequence of focusable controls" },
      { id: "activation", label: "Key Activation", role: "Enter for links and buttons; Space for buttons and toggles" },
      { id: "composite", label: "Composite Arrows", role: "Arrow, Home, and End bindings inside grouped widgets" },
      { id: "shortcuts", label: "Safe Shortcuts", role: "Global chords disabled while typing in form fields" },
    ],
    confusedWith: [
      {
        slug: "roving-tabindex",
        difference: "Roving tabindex is one pattern used inside composite widgets, whereas keyboard navigation covers end-to-end tabbing, activation, dismissal, and shortcuts.",
      },
      {
        slug: "focus-visible",
        difference: "Focus-visible renders the visual indicator for keyboard focus, while keyboard navigation defines how focus moves and triggers actions.",
      },
      {
        slug: "escape-to-dismiss",
        difference: "Escape to dismiss is one specific dismissal binding within a broader keyboard navigation contract.",
      },
    ],
    agentPrompts: {
      vague: "Make sure the page works with the keyboard.",
      precise:
        "Keep DOM source order aligned with visual order using zero positive tabindex attributes, add a skip link that becomes visible on focus, support Enter and Space activation on all custom triggers, and wire Escape plus arrow keys inside menus and comboboxes.",
      verifyCmd: "vlint check",
    },
    raRules: [
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Tab-reachable control has no accessible name",
        expectedSignal: "Every control reachable via Tab exposes a descriptive accessible name, including icons and aria-hidden checks.",
      },
      {
        finding: "combobox",
        status: "enforced",
        defectLabel: "Expanded combobox loses keyboard popup or highlighted option linkage",
        expectedSignal: "Arrow-key traversal inside an open combobox points aria-activedescendant to a visible option inside the popup.",
      },
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Keyboard walkthrough step failed to focus or activate target control",
        expectedSignal: "Every workflow in vlint.journeys.json completes via keyboard steps without pointer fallback.",
      },
    ],
    specimenKind: "keyboard-roving",
    uiComponent: "CommandMenu",
    tokensUsed: ["--accent", "--ink-dark", "--ink-light", "--code-ink"],
    cssPrimitives: [":focus-visible", ":focus-within", "scroll-margin-top"],
    faq: [
      {
        q: "Why should developers avoid positive tabindex values?",
        a: "Elements with tabindex greater than zero jump ahead of the entire document's natural Tab order. Maintaining source order with CSS layout and reserving tabindex for 0 and -1 keeps keyboard traversal predictable.",
      },
      {
        q: "How does vlint treat a focusable control inside aria-hidden=\"true\"?",
        a: "vlint reports a no-name finding if a control inside aria-hidden=\"true\" remains in the Tab order, because a keyboard and screen-reader user can land on it with nothing announced. Controls removed from Tab order with tabindex=\"-1\" are left alone.",
      },
    ],
    primaryKeyword: "keyboard navigation accessibility",
    secondaryKeywords: ["wcag keyboard accessible", "tab order accessibility", "arrow key navigation", "keyboard shortcuts ui"],
  },
  {
    slug: "aria-live-region",
    term: "ARIA Live Region",
    aka: ["live region", "screen reader status region", "aria-live container"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "An ARIA live region is a pre-mounted DOM container marked with aria-live=\"polite\", aria-live=\"assertive\", role=\"status\", or role=\"alert\" so assistive technologies automatically announce dynamic text updates without moving keyboard focus. Pre-mounting the region before content arrives ensures reliable screen-reader speech across browsers.",
    whenToUse: [
      "Announce asynchronous save confirmations, toast notifications, filter result counts, and background sync errors without stealing focus.",
      "Use aria-live=\"polite\" (or role=\"status\") for routine status updates and reserve aria-live=\"assertive\" (or role=\"alert\") for urgent failures.",
      "Mount the empty live region container on initial page load, then inject or update text inside it when the event occurs.",
    ],
    whenNotToUse: [
      "Do not wrap frequently ticking timers, streaming token outputs, or live progress percentages in an assertive live region, which floods screen-reader speech.",
      "Do not move DOM focus to a toast or status banner when a polite live region can announce the outcome without interrupting typing.",
    ],
    anatomy: [
      { id: "container", label: "Mounted Container", role: "Persistent DOM node present before updates fire" },
      { id: "politeness", label: "Politeness Mode", role: "polite waits for speech pause; assertive interrupts" },
      { id: "atomic", label: "Atomic Boundary", role: "aria-atomic=true reads the whole phrase on change" },
      { id: "payload", label: "Concise Message", role: "Short status string injected when state changes" },
    ],
    confusedWith: [
      {
        slug: "toast-notification",
        difference: "A toast notification is the visible transient UI surface; an ARIA live region is the semantic channel that announces its text to screen readers.",
      },
      {
        slug: "alert-banner",
        difference: "An alert banner is a persistent inline status strip in the layout, which may use role=alert or role=status depending on urgency.",
      },
      {
        slug: "optimistic-ui",
        difference: "Optimistic UI updates visual state immediately on user action; an ARIA live region announces confirmation or rollback when the network settles.",
      },
    ],
    agentPrompts: {
      vague: "Make screen readers announce when filters or saves finish.",
      precise:
        "Mount a persistent role=status container with aria-live=polite and aria-atomic=true on initial render, update its text with the filtered count or save result, and use role=alert only for blocking errors.",
      verifyCmd: "vlint check filter-updated",
    },
    raRules: [
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Live region container is missing or stays empty after async state transition",
        expectedSignal: "Mounted [aria-live] or [role=status] node updates its text content when the action completes.",
      },
      {
        finding: "no-name",
        status: "enforced",
        defectLabel: "Dismiss button inside a toast or live banner lacks an accessible name",
        expectedSignal: "Any interactive dismiss or undo control inside the notification exposes an accessible label.",
      },
    ],
    specimenKind: "toast",
    uiComponent: "ToastProvider",
    tokensUsed: ["--black", "--ink-light", "--ok", "--warn", "--err"],
    cssPrimitives: [".ui-sr-only", "position: fixed", "z-index"],
    faq: [
      {
        q: "Why should an ARIA live region exist in the DOM before text is inserted?",
        a: "Several screen-reader and browser combinations only observe mutations inside an already registered live region. Mounting the empty container on page load and mutating its children triggers announcements consistently.",
      },
      {
        q: "When should you choose aria-live=\"polite\" versus aria-live=\"assertive\"?",
        a: "Use polite for save confirmations, search counts, and background completions so the screen reader finishes its current sentence first. Reserve assertive for critical errors or session-expiry warnings that require immediate attention.",
      },
    ],
    primaryKeyword: "aria live region",
    secondaryKeywords: ["aria-live polite assertive", "role status vs alert", "screen reader announcements", "dynamic content accessibility"],
  },
  {
    slug: "optimistic-ui",
    term: "Optimistic UI",
    aka: ["optimistic update", "optimistic mutation", "speculative UI state"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "Optimistic UI updates rendered interface state immediately when the user triggers a mutation, assuming the network request will succeed, and rolls back with an explicit error notice if the server rejects it. It removes perceived latency on high-success actions like toggling flags, starring items, or posting comments.",
    whenToUse: [
      "Apply optimistic updates to frequent, low-risk mutations with high server success rates, such as toggles, votes, checklist items, and message sends.",
      "Store a deterministic pre-mutation snapshot or inverse patch so failed requests revert state without wiping concurrent edits.",
      "Expose subtle pending indicators and explicit failure notices when a request stays in flight beyond 300ms or rolls back.",
    ],
    whenNotToUse: [
      "Never fake success for irreversible financial charges, account deletions, permission revocations, or server-generated IDs that downstream steps need immediately.",
      "Do not silently swallow rollback errors; always tell the user what failed and offer a retry action.",
    ],
    anatomy: [
      { id: "intent", label: "User Mutation", role: "Immediate local state transition on trigger" },
      { id: "snapshot", label: "Rollback Snapshot", role: "Previous state retained until server acknowledges" },
      { id: "reconcile", label: "Server Reconcile", role: "Merges canonical server payload without layout jump" },
      { id: "fallback", label: "Failure Notice", role: "Reverts state and announces retry path on error" },
    ],
    confusedWith: [
      {
        slug: "undo-vs-confirm",
        difference: "Optimistic UI renders a server mutation before the network replies; undo-vs-confirm delays or reverses a destructive change after the user confirms intent.",
      },
      {
        slug: "skeleton-loader",
        difference: "Skeleton loaders hold layout space while waiting for read queries, whereas optimistic UI predicts write outcomes before the server responds.",
      },
      {
        slug: "aria-live-region",
        difference: "An ARIA live region is the accessibility channel used to announce optimistic failures or confirmed saves to assistive tech.",
      },
    ],
    agentPrompts: {
      vague: "Make toggling the bookmark feel instant.",
      precise:
        "Implement optimistic UI for the toggle mutation: flip the local pressed state immediately with aria-pressed, keep the previous value for rollback, reconcile with the server response, and surface a polite error toast with retry if the request returns 4xx or 5xx.",
      verifyCmd: "vlint check mutation-failed",
    },
    raRules: [
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Failed mutation leaves stale optimistic state or omits error feedback",
        expectedSignal: "Under a 500 world reply in vlint.config.ts, UI reverts to the prior value and shows a retry notice.",
      },
      {
        finding: "console",
        status: "enforced",
        defectLabel: "Unhandled promise rejection logged during optimistic rollback",
        expectedSignal: "Rejected mutation is caught and handled with zero uncaught console errors.",
      },
    ],
    specimenKind: "affordance",
    tokensUsed: ["--ok", "--warn", "--err", "--ink-dark", "--ink-light"],
    cssPrimitives: ["transition", "opacity", "[aria-busy=\"true\"]"],
    faq: [
      {
        q: "How do you test optimistic UI rollbacks deterministically?",
        a: "Configure a named state in vlint.config.ts whose world reply returns a 500 status for the mutation endpoint, trigger the control in state steps, and assert that the UI reverts to its original state without console errors.",
      },
      {
        q: "What causes flicker when reconciling an optimistic update?",
        a: "Replacing a local placeholder with differently sized server content or re-fetching a full list without stable keys shifts surrounding rows. Keep fixed dimensions and stable item identifiers across pending and settled states.",
      },
    ],
    primaryKeyword: "optimistic ui",
    secondaryKeywords: ["optimistic update", "optimistic rendering", "rollback ui state", "instant feedback ui"],
  },
  {
    slug: "progressive-disclosure",
    term: "Progressive Disclosure",
    aka: ["layered disclosure", "staged complexity", "reveal on demand"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "Progressive disclosure reveals primary actions and essential information first, deferring secondary options, diagnostics, or advanced settings behind an explicit trigger such as an accordion, disclosure button, or secondary panel. It reduces cognitive and visual load without removing expert capabilities from the interface.",
    whenToUse: [
      "Keep default forms, settings panes, and inspection views focused on the 80% workflow while placing rare overrides under an Advanced disclosure.",
      "Use native details and summary elements or aria-expanded triggers so disclosed content stays keyboard reachable and screen-reader discoverable.",
      "Preserve user input inside collapsed sections when toggling disclosure so values are never unexpectedly discarded.",
    ],
    whenNotToUse: [
      "Do not hide required form fields, destructive consequences, or validation errors inside collapsed panels where users cannot see why submission failed.",
      "Do not nest more than two disclosure layers deep; switch to a dedicated route, tabs, or split view instead.",
    ],
    anatomy: [
      { id: "primary", label: "Primary Layer", role: "Default controls and summary visible on initial load" },
      { id: "trigger", label: "Disclosure Trigger", role: "Button or summary with aria-expanded and chevron signifier" },
      { id: "region", label: "Disclosed Region", role: "Secondary controls revealed on demand in flow" },
      { id: "summary", label: "Collapsed Summary", role: "Compact indicator of non-default hidden settings" },
    ],
    confusedWith: [
      {
        slug: "accordion",
        difference: "An accordion is a stacked multi-section component; progressive disclosure is the broader interaction strategy that can use accordions, popovers, drawers, or secondary steps.",
      },
      {
        slug: "popover",
        difference: "A popover floats transient controls over the canvas, while progressive disclosure often expands secondary fields directly in document flow.",
      },
      {
        slug: "visual-density",
        difference: "Visual density controls how tightly visible information is packed; progressive disclosure decides what stays hidden until requested.",
      },
    ],
    agentPrompts: {
      vague: "This settings form is too overwhelming, hide the advanced stuff.",
      precise:
        "Apply progressive disclosure by keeping the three required fields visible at top level and moving optional headers and timeout overrides into an Accordion or native details block with aria-expanded, showing a count badge when any hidden field has a non-default value.",
      verifyCmd: "vlint check advanced-expanded",
    },
    raRules: [
      {
        finding: "cut-off",
        status: "enforced",
        defectLabel: "Expanded disclosure panel clips inner controls under fixed height overflow: hidden",
        expectedSignal: "Disclosed content expands to its full natural height with zero clipped text or controls.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Disclosed panel overlaps sibling buttons below it",
        expectedSignal: "Flowing disclosure pushes sibling elements down so every control remains unobstructed.",
      },
    ],
    specimenKind: "accordion",
    uiComponent: "Accordion",
    tokensUsed: ["--paper", "--dark", "--rule-on-light", "--rule-on-dark", "--muted"],
    cssPrimitives: ["details", "summary", "grid-template-rows", "[aria-expanded]"],
    faq: [
      {
        q: "How many levels deep should progressive disclosure go?",
        a: "Limit progressive disclosure to one or two levels inside a single view. Once users must open nested disclosures inside disclosures, split the workflow into tabs, a stepper, or dedicated sub-routes.",
      },
      {
        q: "What should happen if a validation error occurs inside a collapsed section?",
        a: "Automatically expand the collapsed disclosure on submit failure, move focus or scroll to the invalid field, and announce the error so users are never stuck on an invisible validation failure.",
      },
    ],
    primaryKeyword: "progressive disclosure",
    secondaryKeywords: ["progressive disclosure ux", "layered ui complexity", "expandable controls", "disclosure widget"],
  },
  {
    slug: "undo-vs-confirm",
    term: "Undo vs Confirm",
    aka: ["reversible undo pattern", "undo toast vs confirmation modal", "delayed commit"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "Undo vs Confirm is the interaction decision between executing a reversible action immediately with a time-boxed Undo toast versus blocking the user upfront with a confirmation dialog. Undo avoids confirmation fatigue on routine actions like archiving or dismissing, while confirmation guards irreversible or externally visible changes.",
    whenToUse: [
      "Prefer immediate execution plus an Undo toast for soft-deletes, email archiving, tab closing, and list removals that can be reversed for 5 to 10 seconds.",
      "Prefer an upfront confirmation dialog when an action cannot be rolled back, sends external messages, or affects shared team infrastructure.",
      "Keep the Undo button keyboard reachable and announce it via a polite ARIA live region with enough duration to read and activate.",
    ],
    whenNotToUse: [
      "Never use a confirmation modal for every low-stakes delete, because users build muscle memory and click Confirm without reading.",
      "Never offer an Undo toast after a hard database purge that has already destroyed the underlying records.",
    ],
    anatomy: [
      { id: "action", label: "Trigger Action", role: "User command evaluated for reversibility and blast radius" },
      { id: "undo-toast", label: "Undo Window", role: "Delayed commit or soft-delete with keyboard Undo button" },
      { id: "confirm-gate", label: "Confirm Gate", role: "Upfront modal interrupting irreversible operations" },
      { id: "restore", label: "State Restore", role: "Inverse operation restoring exact prior record and position" },
    ],
    confusedWith: [
      {
        slug: "destructive-action-guard",
        difference: "Destructive action guard covers high-friction safeguards like type-to-confirm for irreversible deletes, while undo-vs-confirm is the decision framework choosing between undo and confirmation.",
      },
      {
        slug: "toast-notification",
        difference: "A toast notification is the UI delivery container; Undo is the reversible interaction workflow hosted inside it.",
      },
      {
        slug: "modal-dialog",
        difference: "A modal dialog is the blocking surface used when you choose Confirm over Undo.",
      },
    ],
    agentPrompts: {
      vague: "Ask the user if they are sure before removing an item from the list.",
      precise:
        "Use the Undo pattern instead of a confirmation modal for soft-deleting list items: remove the row immediately, queue a 7-second ToastProvider banner with a focusable Undo button, and commit the server delete after the window expires.",
      verifyCmd: "vlint check item-undo-toast",
    },
    raRules: [
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Undo control fails to restore the deleted record or vanishes before activation",
        expectedSignal: "Activating Undo within the toast window restores the item in its original list slot.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Undo toast obscures a fixed footer button or primary submit control",
        expectedSignal: "Toast positioning clears fixed action bars and never blocks clickable controls.",
      },
    ],
    specimenKind: "destructive-guard",
    uiComponent: "ToastProvider",
    tokensUsed: ["--black", "--ink-light", "--accent", "--warn", "--err"],
    cssPrimitives: ["position: fixed", "inset-block-end", "z-index"],
    faq: [
      {
        q: "When should you use Undo instead of a confirmation dialog?",
        a: "Use Undo whenever the operation is reversible, local or soft-deleted, and repeated often enough that confirmation modals would train users to click through blindly.",
      },
      {
        q: "How long should an Undo toast stay visible?",
        a: "Keep Undo toasts visible for at least 5 to 8 seconds, pause the countdown while hovered or focused, and offer a keyboard shortcut or persistent trash view for recovery after timeout.",
      },
    ],
    primaryKeyword: "undo vs confirmation dialog",
    secondaryKeywords: ["undo toast pattern", "reversible action ux", "destructive confirmation", "delayed deletion ux"],
  },
  {
    slug: "destructive-action-guard",
    term: "Destructive Action Guard",
    aka: ["danger zone confirmation", "type-to-confirm guard", "irreversible action modal"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "A destructive action guard introduces deliberate friction before an irreversible, high-impact operation such as deleting a workspace, revoking production keys, or purging billing data. Effective guards name the exact target resource, state what cannot be recovered, default focus to Cancel, and use distinct danger styling plus typed verification for severe actions.",
    whenToUse: [
      "Require an explicit modal guard for permanent deletions, production resets, and actions that affect other collaborators or external systems.",
      "State the concrete resource name and blast radius in the dialog copy, and label the confirm button with a specific verb such as Delete workspace instead of OK.",
      "Add a type-to-confirm input matching the resource slug only for catastrophic, non-recoverable actions like deleting an organization or database.",
    ],
    whenNotToUse: [
      "Do not put a destructive guard in front of routine, reversible actions like closing a draft or archiving a message; use an Undo toast instead.",
      "Do not auto-focus the destructive confirm button when the dialog opens, because an accidental Enter press will trigger data loss.",
    ],
    anatomy: [
      { id: "consequence", label: "Impact Statement", role: "Names the exact resource and irreversible data lost" },
      { id: "challenge", label: "Typed Challenge", role: "Optional slug match enabling the final danger button" },
      { id: "safe-default", label: "Cancel Default", role: "Initial focus lands on Cancel or challenge input" },
      { id: "danger-cta", label: "Specific Danger CTA", role: "Verb-plus-noun button styled with --err semantics" },
    ],
    confusedWith: [
      {
        slug: "undo-vs-confirm",
        difference: "Undo vs confirm decides whether an action needs upfront confirmation at all; destructive action guard specifies how to build high-friction confirmation when confirmation is required.",
      },
      {
        slug: "modal-dialog",
        difference: "Modal dialog is a general blocking container, whereas a destructive action guard adds safe default focus, impact copy, and optional typed confirmation.",
      },
      {
        slug: "alert-banner",
        difference: "An alert banner warns passively inline; a destructive action guard actively intercepts and gates an irreversible command.",
      },
    ],
    agentPrompts: {
      vague: "Add a delete confirmation popup for removing a project.",
      precise:
        "Wrap project deletion in a ModalSheet destructive action guard: name the exact project slug and affected records, place initial focus on Cancel or the type-to-confirm input, disable the Delete project button until the slug matches, and style the danger button with --err at >= 4.5:1 text contrast.",
      verifyCmd: "vlint check delete-guard-open",
    },
    raRules: [
      {
        finding: "focus-trap",
        status: "planned",
        defectLabel: "Keyboard focus escapes the destructive guard modal onto background controls",
        expectedSignal: "Tab stays inside the guard modal and initial focus never lands directly on the destructive confirm button.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Danger button or warning text fails WCAG AA contrast ratio",
        expectedSignal: "Button label on --err surface and warning body text maintain at least 4.5:1 painted contrast.",
      },
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Destructive submit stays enabled before typed confirmation matches",
        expectedSignal: "Confirm action remains disabled until exact confirmation string matches and cancels on Escape.",
      },
    ],
    specimenKind: "destructive-guard",
    uiComponent: "ModalSheet",
    tokensUsed: ["--err", "--warn", "--dark", "--ink-light", "--rule-on-dark"],
    cssPrimitives: [":disabled", "[aria-describedby]", "role=\"alertdialog\""],
    faq: [
      {
        q: "Should a destructive confirmation modal use role=\"alertdialog\"?",
        a: "Yes. Use role=\"alertdialog\" with aria-labelledby and aria-describedby so screen readers immediately announce both the title and the irreversible consequence statement when the guard opens.",
      },
      {
        q: "Why should the confirm button say Delete workspace instead of Yes or OK?",
        a: "Generic Yes and OK labels force users to re-read the paragraph to remember which option is destructive. Verb-plus-object labels make the outcome unmistakable at a glance.",
      },
    ],
    primaryKeyword: "destructive action confirmation",
    secondaryKeywords: ["destructive action ux", "danger zone confirmation", "type to confirm dialog", "irreversible action guard"],
  },
  {
    slug: "focus-visible",
    term: "Focus Visible",
    aka: [":focus-visible pseudo-class", "keyboard-only focus ring", "modality-aware focus"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "Focus visible is the CSS pseudo-class (:focus-visible) and React Aria modality contract (data-focus-visible) that renders a high-contrast focus indicator when the user navigates by keyboard or assistive technology, while suppressing distracting focus outlines on ordinary mouse clicks for buttons and links.",
    whenToUse: [
      "Style keyboard focus indicators with :focus-visible (and [data-focus-visible=\"true\"] in React Aria primitives) using a 2px solid --accent outline and 2px outline-offset.",
      "Always show focus rings on text inputs and editable controls regardless of pointer or keyboard entry, because browsers match :focus-visible on text inputs automatically.",
      "Use outline rather than box-shadow alone so Windows Forced Colors and high-contrast modes keep the focus ring visible.",
    ],
    whenNotToUse: [
      "Never write outline: none or outline: 0 globally without providing an equally high-contrast :focus-visible replacement.",
      "Do not rely on border-color changes alone as a focus indicator when neighboring controls already have borders.",
    ],
    anatomy: [
      { id: "selector", label: "Modality Selector", role: ":focus-visible or [data-focus-visible=true] match" },
      { id: "outline", label: "2px Outline Stroke", role: "High-contrast --accent ring outside element box" },
      { id: "offset", label: "Outline Offset", role: "2px gap separating ring from filled button edge" },
      { id: "hc-safe", label: "Forced-Colors Safe", role: "Native outline preserved in OS high-contrast mode" },
    ],
    confusedWith: [
      {
        slug: "focus-ring",
        difference: "Focus ring is the visual ring geometry and token styling; focus-visible is the input-modality rule that decides when to show that ring.",
      },
      {
        slug: "keyboard-navigation",
        difference: "Keyboard navigation defines tab order and key bindings; focus-visible reveals where keyboard focus currently rests.",
      },
      {
        slug: "signifier",
        difference: "A signifier communicates affordance at rest, whereas focus-visible communicates active keyboard position during traversal.",
      },
    ],
    agentPrompts: {
      vague: "Remove the ugly blue outline when clicking buttons.",
      precise:
        "Never remove focus outlines with :focus { outline: none }; instead style :focus-visible and [data-focus-visible=\"true\"] with outline: 2px solid var(--accent) and outline-offset: 2px so pointer clicks stay quiet while keyboard focus stays high-contrast.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at desktop",
    },
    raRules: [
      {
        finding: "focus-ring",
        status: "planned",
        defectLabel: "Keyboard-focused element displays no visible focus indicator",
        expectedSignal: "Tabbing to any interactive control produces a visible >= 3:1 contrast focus indicator.",
      },
      {
        finding: "contrast",
        status: "enforced",
        defectLabel: "Focused button label drops below WCAG AA contrast on active fill",
        expectedSignal: "Text remains >= 4.5:1 against its background in resting, hover, and focus-visible states.",
      },
    ],
    specimenKind: "focus-ring",
    tokensUsed: ["--accent", "--page", "--dark", "--paper"],
    cssPrimitives: [":focus-visible", "outline", "outline-offset", "@media (forced-colors: active)"],
    faq: [
      {
        q: "How does :focus-visible differ from :focus in CSS?",
        a: ":focus matches whenever an element receives focus, including mouse clicks on buttons. :focus-visible uses browser heuristics to match during keyboard navigation, programmatic focus after keyboard input, and always on text inputs.",
      },
      {
        q: "Why should focus indicators use outline instead of box-shadow?",
        a: "CSS box-shadow is stripped in Windows Forced Colors mode, leaving keyboard users with no visible focus cue. A CSS outline (even a transparent one paired with a shadow) is preserved and recolored by the operating system.",
      },
    ],
    primaryKeyword: "focus visible css",
    secondaryKeywords: ["focus-visible vs focus", "keyboard focus indicator", "wcag focus appearance", "data-focus-visible"],
  },
  {
    slug: "inert-background",
    term: "Inert Background",
    aka: ["HTML inert attribute", "modal background isolation", "non-interactive backdrop"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "An inert background uses the HTML inert attribute or native dialog.showModal() top-layer isolation to make everything behind an open modal non-focusable, non-clickable, non-selectable, and hidden from the accessibility tree. It prevents screen readers, Find-in-Page, and Tab traversal from leaking behind an overlay.",
    whenToUse: [
      "Apply inert to sibling app roots when mounting a custom modal dialog or drawer outside the native dialog.showModal() top layer.",
      "Prefer native dialog.showModal() when possible so the browser marks the rest of the document inert automatically.",
      "Keep independent overlays that must remain active, such as a toast container, outside the inert subtree.",
    ],
    whenNotToUse: [
      "Never set inert on the parent container that holds the open modal itself, which locks the user out of the modal and breaks closing.",
      "Do not mark the background inert behind non-modal popovers, tooltips, or inline dropdown menus where outside clicks should interact directly with the page.",
    ],
    anatomy: [
      { id: "modal-root", label: "Active Modal Root", role: "Sibling portal or top-layer dialog kept interactive" },
      { id: "inert-tree", label: "Inert App Subtree", role: "Background DOM marked with HTML inert attribute" },
      { id: "scrim", label: "Visual Backdrop", role: "Dimmed scrim signaling background unavailability" },
      { id: "live-portal", label: "Toast Escape Hatch", role: "Optional un-inert region for critical announcements" },
    ],
    confusedWith: [
      {
        slug: "focus-trap",
        difference: "Focus trap intercepts Tab key events inside the modal; inert background removes background nodes from pointer events, focus, selection, and assistive tech in one attribute.",
      },
      {
        slug: "modal-dialog",
        difference: "Modal dialog is the foreground surface, while inert background is the isolation mechanism applied to the obscured page behind it.",
      },
      {
        slug: "drawer",
        difference: "A modal drawer uses an inert background when blocking the page, whereas a docked persistent drawer leaves the main canvas interactive.",
      },
    ],
    agentPrompts: {
      vague: "Disable the rest of the page while the modal is open.",
      precise:
        "Use native dialog.showModal() or set the HTML inert attribute on the background app container while the modal portal is mounted, keeping the modal itself in a sibling portal so pointer, Tab, and screen-reader traversal stay isolated.",
      verifyCmd: "vlint check modal-open",
    },
    raRules: [
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Un-inert background controls behind a custom overlay trigger false or broken hit-test coverage",
        expectedSignal: "Behind showModal(), aria-modal=true, or inert, vlint ignores shut-out background controls and checks only the active modal and open toasts.",
      },
      {
        finding: "focus-trap",
        status: "planned",
        defectLabel: "Background link receives keyboard focus while modal backdrop is visible",
        expectedSignal: "No control outside the active modal can receive focus while the background subtree is inert.",
      },
    ],
    specimenKind: "focus-trap",
    uiComponent: "ModalSheet",
    tokensUsed: ["--black", "--dark", "--ink-light", "--rule-on-dark"],
    cssPrimitives: ["[inert]", "::backdrop", "pointer-events: none", "overscroll-behavior"],
    faq: [
      {
        q: "How is HTML inert better than aria-hidden=\"true\" for modal backgrounds?",
        a: "aria-hidden=\"true\" hides content from screen readers but leaves links and buttons clickable and Tab-focusable. The HTML inert attribute disables pointer events, text selection, Find-in-Page, focus, and accessibility tree exposure all at once.",
      },
      {
        q: "How does vlint behave when a modal uses inert on the background?",
        a: "Per vlint's findings contract, nothing behind an open modal opened with showModal() or marked aria-modal=\"true\" is judged, and when a library shuts out the page with inert or aria-hidden=\"true\", shut-out elements are left alone while open siblings like toasts are still checked.",
      },
    ],
    primaryKeyword: "html inert attribute",
    secondaryKeywords: ["inert background modal", "aria-hidden vs inert", "modal backdrop isolation", "dialog inert attribute"],
  },
  {
    slug: "escape-to-dismiss",
    term: "Escape to Dismiss",
    aka: ["Esc key dismissal", "dismissible overlay contract", "layered Escape handling"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "Escape to dismiss is the keyboard contract requiring every transient overlay such as a modal dialog, popover, dropdown menu, tooltip, or command palette to close on a single Escape press and return focus to its invoker. When overlays stack, Escape closes only the topmost layer and stops propagation.",
    whenToUse: [
      "Wire Escape dismissal on every popover, dropdown menu, tooltip, drawer, modal dialog, and combobox popup.",
      "Close nested layers one at a time in strict LIFO order: pressing Escape inside a dropdown hosted inside a modal closes the dropdown first, then the modal on the second press.",
      "Respect IME composition events (event.isComposing) inside text inputs so pressing Escape to cancel character composition never closes the enclosing dialog.",
    ],
    whenNotToUse: [
      "Do not swallow Escape inside an open search input if the user expects the first Escape to dismiss a popup listbox and the second to close the palette.",
      "Do not disable Escape silently on a modal without an explicit recovery choice when unsaved changes exist; instead show an unsaved-changes prompt.",
    ],
    anatomy: [
      { id: "listener", label: "Topmost Listener", role: "Handles Escape only for the highest open overlay layer" },
      { id: "ime-guard", label: "IME Guard", role: "Ignores Escape while event.isComposing is true" },
      { id: "close", label: "Close Transition", role: "Unmounts overlay and stops event propagation" },
      { id: "focus-back", label: "Focus Restoration", role: "Returns focus to the trigger that opened the layer" },
    ],
    confusedWith: [
      {
        slug: "focus-trap",
        difference: "Focus trap keeps Tab inside a modal while open; Escape to dismiss provides the guaranteed keyboard exit out of that trap.",
      },
      {
        slug: "popover",
        difference: "Popover is a light-dismiss overlay primitive that requires Escape to dismiss as one of its standard interaction rules.",
      },
      {
        slug: "modal-dialog",
        difference: "Modal dialog is the blocking container component; Escape to dismiss is the universal keyboard exit shared across modals, menus, and popovers.",
      },
    ],
    agentPrompts: {
      vague: "Let users hit Escape to close menus and popups.",
      precise:
        "Implement layered Escape-to-dismiss across dialogs, popovers, and DropdownMenu instances: ignore events when event.isComposing is true, close only the topmost open layer, call stopPropagation(), and restore focus to the invoker button.",
      verifyCmd: "vlint check dropdown-dismiss",
    },
    raRules: [
      {
        finding: "expect",
        status: "journey-expect",
        defectLabel: "Pressing Escape leaves overlay open or fails to return focus to trigger",
        expectedSignal: "Escape closes the active topmost overlay and activeElement returns to its opening control.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Stale undismissed overlay remains mounted and blocks controls beneath it",
        expectedSignal: "After Escape dismissal, previously covered controls beneath the overlay pass hit-testing.",
      },
    ],
    specimenKind: "modal-dialog",
    uiComponent: "DropdownMenu",
    tokensUsed: ["--dark", "--ink-light", "--accent", "--rule-on-dark"],
    cssPrimitives: ["popover", "dialog", ":popover-open"],
    faq: [
      {
        q: "What should Escape do when a dropdown is open inside a modal dialog?",
        a: "Escape must close only the topmost layer: the first Escape closes the dropdown and returns focus to the dropdown trigger inside the modal; the second Escape closes the modal and returns focus to the page trigger.",
      },
      {
        q: "Why must Escape handlers check event.isComposing?",
        a: "Users typing Japanese, Chinese, or Korean with an Input Method Editor press Escape to cancel an active composition candidate. Checking event.isComposing prevents that keystroke from abruptly closing a modal or command palette.",
      },
    ],
    primaryKeyword: "escape key dismiss modal",
    secondaryKeywords: ["esc to close popover", "layered overlay dismissal", "dismissible surface keyboard", "wcag escape key"],
  },
  {
    slug: "hit-slop",
    term: "Hit Slop",
    aka: ["expanded hit area", "invisible touch padding", "pseudo-element hit box"],
    discipline: "design",
    pillar: "interaction",
    summary:
      "Hit slop is invisible interactive area extending beyond a control's visible icon or border so fingers and pointers can activate compact controls reliably without bloating visual spacing. On the web, developers build hit slop with inner padding or an absolutely positioned ::after pseudo-element anchored to a relatively positioned control.",
    whenToUse: [
      "Expand compact close buttons, icon triggers, checkboxes, and slider thumbs to a 44x44px touch box while keeping the visible glyph at 16px or 20px.",
      "Use negative margin paired with padding or a position: relative control with an inset ::after hit layer when visual alignment must lock tightly to a grid line.",
      "Audit adjacent hit slops so expanded invisible boxes never overlap a neighboring control's center.",
    ],
    whenNotToUse: [
      "Do not add wide hit slop to tightly packed icon rows without checking neighbor overlap, or taps on one icon will silently trigger its neighbor.",
      "Do not put a visible focus outline on the expanded pseudo-element if it collides visually with surrounding text; keep the focus ring aligned flush to the control box.",
    ],
    anatomy: [
      { id: "visible-mark", label: "Visible Control", role: "Compact 16px to 20px glyph or hairline button" },
      { id: "slop-box", label: "Expanded Hit Box", role: "Invisible ::after or padding zone reaching 44x44px" },
      { id: "anchor", label: "Relative Anchor", role: "position: relative host bounding the pseudo-element" },
      { id: "margin", label: "Neighbor Boundary", role: "Non-overlapping edge separating adjacent hit zones" },
    ],
    confusedWith: [
      {
        slug: "touch-target-size",
        difference: "Touch target size is the minimum interactive dimension standard; hit slop is the CSS geometry technique that satisfies it without enlarging the visible graphic.",
      },
      {
        slug: "cramped-touch-target",
        difference: "Cramped touch target is the defect when small targets sit too close together; hit slop helps fix small targets only when neighbor spacing allows it.",
      },
      {
        slug: "negative-space",
        difference: "Negative space is empty visual breathing room around content, while hit slop turns part of that quiet perimeter into active clickable area.",
      },
    ],
    agentPrompts: {
      vague: "Make the small close icon easier to click without making the icon bigger.",
      precise:
        "Keep the close glyph at 16px inside a position: relative button and add a ::after hit-slop layer with inset: -10px (or 44x44px min-size on coarse pointers) while confirming adjacent header controls stay separated so vlint reports zero small-target or covered findings.",
      verifyCmd: "vlint look http://127.0.0.1:4173/ --at phone",
    },
    raRules: [
      {
        finding: "small-target",
        status: "enforced",
        defectLabel: "Compact icon control on touch view stays below 24px next to a neighbor",
        expectedSignal: "Expanded hit box raises the control's measurable clickable area above 24px on touch views.",
      },
      {
        finding: "covered",
        status: "enforced",
        defectLabel: "Overly wide hit-slop ::after layer covers the center of an adjacent button",
        expectedSignal: "Each adjacent button's center point hit-tests to itself rather than a neighbor's hit slop.",
      },
    ],
    specimenKind: "touch-target",
    tokensUsed: ["--gutter", "--accent", "--ink-dark", "--ink-light"],
    cssPrimitives: ["position: relative", "::after", "inset: -10px", "@media (pointer: coarse)"],
    faq: [
      {
        q: "How do you implement hit slop in CSS without shifting layout?",
        a: "Set position: relative on the button and render an empty ::after pseudo-element with position: absolute and negative inset (for example inset: -10px). Because ::after is out of flow, the visual grid alignment stays unchanged while click events bubble to the button.",
      },
      {
        q: "Does vlint recognize a pseudo-element or overlay input as part of a control's tap area?",
        a: "vlint includes what a control holds in its measurable area, such as an input covering a label, while checking hit-testing at each neighbor's center so an oversized hit box that steals a neighbor's tap is caught as a covered finding.",
      },
    ],
    primaryKeyword: "hit slop ui",
    secondaryKeywords: ["expanded tap area", "invisible hit area css", "touch target padding", "pseudo element hit area"],
  },
];
