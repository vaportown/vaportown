// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import type { VocabTerm } from "@vaportown/contracts";
import { references } from "./references";

export const DESIGN_COMPONENT_TERMS: readonly VocabTerm[] = [
  {
    slug: "popover",
    term: "Popover",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A popover puts a small panel above the page while you keep working in it. A date filter can open a calendar that leaves the dates in the results visible.",
    whenToUse: ["Keep the panel near the question. Someone choosing a date may want to read an order number in the page beside it."],
    whenNotToUse: ["For a decision that must block work, open a modal dialog. For a sentence of optional help, try a tooltip."],
    anatomy: [
      {
        id: "trigger",
        label: "Trigger",
        role: "A button with popovertarget=\"dates\" opens the element with id=\"dates\".",
      },
      {
        id: "panel",
        label: "Panel",
        role: "The popover attribute puts the open panel in the browser’s top layer. Position it separately.",
      },
      {
        id: "dismissal",
        label: "Dismissal",
        role: "An auto popover closes on an outside click or Escape. A manual one needs an explicit way out.",
      },
    ],
    confusedWith: [
      {
        slug: "tooltip",
        difference: "A tooltip can describe the calendar button. The calendar itself needs a panel you can enter.",
      },
      {
        slug: "modal-dialog",
        difference: "A modal dialog prevents interaction with the page behind it.",
      },
    ],
    manualCheck: "Tab into both fields. Dismiss with Escape, open the panel again, and compare the range with the results. Repeat near the bottom of a short window.",
    vlintRules: [
      {
        finding: "cut-off",
        defectLabel: "An action disappears below the calendar",
        status: "enforced",
        expectedSignal: "A visible control clipped by an ancestor that hides overflow can trigger this finding. Open the calendar before the check.",
      },
    ],
    cssPrimitives: ["popover=\"auto\"", "popovertarget", "position-anchor"],
    agentPrompts: {
      vague: "Make a popup for dates.",
      precise: "Open an auto popover from Dates. Offer start and end fields, Apply, and Cancel. Keep the last applied range when someone presses Escape.",
    },
    faq: [
      {
        q: "Does the browser position a popover next to its button?",
        a: "The top layer lets a panel escape an ancestor’s clipping. To place it beside the button, use anchor positioning or calculate the position. Leave room for a shorter screen.",
      },
      {
        q: "Does popover give a list menu behavior?",
        a: "It controls visibility and stacking. A menu needs a name, menu items, and keyboard navigation. Ordinary form controls can keep their native behavior.",
      },
    ],
    primaryKeyword: "popover html",
    specimenKind: "popover",
    sources: [references["mdn-popover-api"], references["mdn-position-anchor"], references["apg-disclosure"]],
  },
  {
    slug: "tooltip",
    term: "Tooltip",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A tooltip is a short description that appears when a control gets focus or the pointer rests on it. Focus stays on the control. A Save button might reveal its keyboard shortcut.",
    whenToUse: ["Add a shortcut or explain an unfamiliar icon that already has an accessible name."],
    whenNotToUse: ["Leave required field instructions on the page. Put links, buttons, and inputs in a panel that can receive focus."],
    anatomy: [
      {
        id: "control",
        label: "Control",
        role: "Name the button Save. Reference the description by its ID with aria-describedby.",
      },
      {
        id: "hint",
        label: "Hint",
        role: "Keep the shortcut visible while the pointer rests over the control or the hint.",
      },
      {
        id: "dismissal",
        label: "Dismissal",
        role: "Escape hides the hint without taking focus away from Save.",
      },
    ],
    confusedWith: [
      {
        slug: "popover",
        difference: "A popover can hold a link to the shortcut list. A tooltip leaves focus on the control.",
      },
    ],
    manualCheck: "Use the keyboard alone, then the pointer alone. Move diagonally from the button to the hint. Check that the button makes sense on a touch screen with the hint absent.",
    vlintRules: [
      {
        finding: "no-name",
        defectLabel: "The icon has a description but no name",
        status: "enforced",
        expectedSignal: "An unnamed button can trigger this finding even with a tooltip present. Inspect the name and description separately.",
      },
    ],
    agentPrompts: {
      vague: "Add hover help.",
      precise: "Give Save a tooltip with the shortcut for this platform. Show it on focus and hover. Let the pointer cross into it, and let Escape dismiss it until the next visit.",
    },
    faq: [
      {
        q: "Can the title attribute do this by itself?",
        a: "Browser hints give authors little control over timing, touch access, or dismissal. If the shortcut matters, list it in the menu or in a keyboard reference too.",
      },
      {
        q: "Does every tooltip need a close button?",
        a: "A tooltip contains no focusable controls. Support Escape on the trigger. Use a panel with its own close control when the content needs interaction.",
      },
    ],
    primaryKeyword: "tooltip ui",
    specimenKind: "tooltip",
    sources: [references["apg-tooltip"], references["wcag-1-4-13"], references["wcag-4-1-2"]],
  },
  {
    slug: "modal-dialog",
    term: "Modal dialog",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A modal dialog holds the next decision. While “Discard draft?” is open, the editor behind it cannot receive input. Closing the dialog should leave the writer somewhere useful.",
    whenToUse: ["Pause navigation if leaving would throw away unsaved work. Name the draft and say what will happen to it."],
    whenNotToUse: ["A spelling suggestion belongs beside the word. The writer needs to keep editing while it is visible."],
    anatomy: [
      { id: "name", label: "Name", role: "Connect the heading to the dialog with aria-labelledby." },
      {
        id: "first-focus",
        label: "First focus",
        role: "For this destructive choice, put focus on Keep editing.",
      },
      {
        id: "return",
        label: "Return",
        role: "After cancellation, restore focus to the editor or the control that opened the dialog.",
      },
    ],
    confusedWith: [
      {
        slug: "drawer",
        difference: "A drawer describes where a panel comes from. A dialog in a drawer can be modal.",
      },
      {
        slug: "inert-background",
        difference: "Inert removes a region from interaction. A dialog also needs a name, focus handling, and a way out.",
      },
    ],
    manualCheck: "Cycle Tab and Shift+Tab past both ends. Press Escape. Type another word in the draft, then reopen the dialog and try the destructive path on disposable content.",
    vlintRules: [],
    cssPrimitives: ["dialog.showModal()", "::backdrop"],
    agentPrompts: {
      vague: "Show a confirmation.",
      precise: "Open a native dialog with showModal() before discarding the draft. Name the draft. Focus Keep editing, and make Escape take the same path as cancellation.",
    },
    faq: [
      {
        q: "Is a dialog always modal?",
        a: "No. Calling show() on an HTML dialog opens it without blocking the surrounding document. Calling showModal() makes other content in that document inert.",
      },
      {
        q: "Does aria-modal keep the keyboard inside?",
        a: "It communicates modality to assistive technology. The browser or your code must enforce that behavior. Test what Tab actually reaches.",
      },
    ],
    primaryKeyword: "modal dialog",
    specimenKind: "modal-dialog",
    sources: [references["apg-modal-dialog"], references["mdn-html-dialog"], references["mdn-inert"]],
  },
  {
    slug: "drawer",
    term: "Drawer",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A drawer opens along an edge of the workspace. A file inspector on the right can show the size, sharing settings, and history of the selected file while the list stays in view.",
    whenToUse: ["Let someone move down a list and inspect several files without opening a new page for each one."],
    whenNotToUse: ["Use a page for a long editing workflow that needs its own link and history. A permanent navigation column can stay in the layout."],
    anatomy: [
      {
        id: "edge",
        label: "Edge",
        role: "Keep the opening edge consistent as the selected file changes.",
      },
      {
        id: "selection",
        label: "Selection",
        role: "Update the heading and details together so the filename always identifies the visible values.",
      },
      {
        id: "narrow-layout",
        label: "Narrow layout",
        role: "Choose between a smaller in-flow panel and a modal drawer with a close button.",
      },
    ],
    confusedWith: [
      {
        slug: "bottom-sheet",
        difference: "A bottom sheet grows from the lower edge and often leaves something like a map visible above it.",
      },
      {
        slug: "modal-dialog",
        difference: "A drawer that blocks the list needs modal focus behavior. A persistent inspector can leave the list usable.",
      },
    ],
    manualCheck: "Select two files in succession and compare names. Shrink the window with the inspector open. Close it and check which file has focus.",
    vlintRules: [
      {
        finding: "page-scroll",
        defectLabel: "A hidden drawer widens the document",
        status: "enforced",
        expectedSignal: "Test the closed and open states separately. Sideways scrolling can reveal a panel parked beyond the document edge.",
      },
    ],
    agentPrompts: {
      vague: "Slide in the details.",
      precise: "Open a right-hand file inspector. On wide screens keep the file list operable. When the two columns cease to fit, switch to a modal with Close and restore focus to the selected file.",
    },
    faq: [
      {
        q: "Should a drawer cover the page or push it aside?",
        a: "Try changing the selection with the drawer open. If that is routine, keep the list visible and usable. If the drawer needs the whole screen, give it a modal interaction and a visible exit.",
      },
    ],
    primaryKeyword: "drawer ui",
    specimenKind: "drawer",
    sources: [
      references["jetpack-compose-navigation-drawer"],
      references["apg-modal-dialog"],
      references["wcag-1-4-10"],
    ],
  },
  {
    slug: "bottom-sheet",
    term: "Bottom sheet",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A bottom sheet brings controls up from the lower edge of a screen. A transit app can leave a map visible above the sheet while showing departures for one stop.",
    whenToUse: ["Offer a short list of actions for a selected point, with an expanded view for details."],
    whenNotToUse: ["Give a long form its own screen if the keyboard leaves too little room to see both the active field and the next action."],
    anatomy: [
      {
        id: "anchor",
        label: "Anchor",
        role: "Keep the selected stop visible above the collapsed sheet.",
      },
      {
        id: "resting-positions",
        label: "Resting positions",
        role: "One position shows the next departure. Another shows the timetable.",
      },
      {
        id: "controls",
        label: "Controls",
        role: "Offer Expand, Collapse, and Close so dragging is optional.",
      },
    ],
    confusedWith: [
      {
        slug: "drag-detents",
        difference: "A detent is one place the sheet comes to rest. The sheet is the panel itself.",
      },
      {
        slug: "drawer",
        difference: "A side drawer trades horizontal room for details. A bottom sheet trades vertical room.",
      },
    ],
    manualCheck: "Reach every position without a drag. Rotate the phone, open a field in the expanded sheet, and check that the keyboard leaves a route back to the map.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "A fixed control lands underneath the sheet",
        status: "enforced",
        expectedSignal: "Check for an unintended obstruction while the sheet is open. Controls behind an intentional modal overlay are outside this check.",
      },
    ],
    agentPrompts: {
      vague: "Add a swipe-up menu.",
      precise: "Show the next bus in a bottom sheet. Let Expand reveal later trips and Collapse return to the first row. Keep the pin visible, and provide Close even when dragging is available.",
    },
    faq: [
      {
        q: "Can the map move while the sheet is open?",
        a: "That depends on the interaction. Keep a map operable for browsing stops. A modal ticket purchase should prevent changes to the stop behind it.",
      },
    ],
    primaryKeyword: "bottom sheet ui",
    specimenKind: "bottom-sheet",
    sources: [
      references["jetpack-compose-bottom-sheets"],
      references["wcag-2-5-7"],
      references["apg-modal-dialog"],
    ],
  },
  {
    slug: "command-palette",
    term: "Command palette",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A command palette lets you find an action by typing part of its name. Type “rename” with a file selected and choose Rename file without hunting through menus.",
    whenToUse: ["Offer another route to commands spread across several menus. Include the object a command will affect."],
    whenNotToUse: ["For a short permanent choice such as the sort order, a visible control makes the available options easier to discover."],
    anatomy: [
      { id: "launcher", label: "Launcher", role: "Provide a visible entry as well as a shortcut." },
      {
        id: "search-field",
        label: "Search field",
        role: "Match the words people use, such as “move” for a command named Relocate file.",
      },
      {
        id: "result",
        label: "Result",
        role: "Show the action, the selected file, and any keyboard shortcut before the user commits.",
      },
    ],
    confusedWith: [
      {
        slug: "combobox",
        difference: "A combobox describes a field and a popup for choosing a value. It can supply the search control in a palette.",
      },
      {
        slug: "dropdown-menu",
        difference: "A menu usually starts with a known group of actions. A palette lets the reader start with a word.",
      },
    ],
    manualCheck: "Try a short query with several results. Move to the last, edit the query until none match, and press Enter. No command from the previous list should run.",
    vlintRules: [
      {
        finding: "combobox",
        defectLabel: "The active option points to a discarded result",
        status: "enforced",
        expectedSignal: "If the palette uses an expanded listbox combobox, check it immediately after filtering out the active option.",
      },
    ],
    agentPrompts: {
      vague: "Give it a keyboard shortcut.",
      precise: "Open a searchable command palette from Commands or a shortcut. Show which file Rename will affect. Arrow keys move the highlight, Enter opens the rename field, and Escape cancels.",
    },
    faq: [
      {
        q: "Should Enter run a destructive result?",
        a: "Let Enter open the same review step that the menu uses. A broad search can change which action is highlighted with each keystroke.",
      },
    ],
    primaryKeyword: "command palette",
    specimenKind: "command-palette",
    sources: [
      references["github-command-palette"],
      references["apg-modal-dialog"],
      references["apg-combobox"],
    ],
  },
  {
    slug: "segmented-control",
    term: "Segmented control",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A segmented control puts a few related choices side by side. In a calendar, choosing Week instead of Day changes how much time the same view shows.",
    whenToUse: ["Keep each choice in sight when people switch often and can understand the labels at a glance."],
    whenNotToUse: ["Give long translated choices a list that can wrap. Use tabs if each choice opens its own named panel."],
    anatomy: [
      { id: "group", label: "Group", role: "Give the set a name such as Calendar range." },
      {
        id: "segments",
        label: "Segments",
        role: "Day, Week, and Month share a boundary. Each label names one choice.",
      },
      {
        id: "selection",
        label: "Selection",
        role: "Show the current range with more than a color change. For a single choice, native radio buttons supply the selection behavior.",
      },
    ],
    confusedWith: [
      { slug: "tabs", difference: "Tabs own panels. A segmented control can set one value in a view." },
      {
        slug: "radio-group",
        difference: "Radio describes the single-choice behavior. Segments describe how the options look together.",
      },
    ],
    manualCheck: "Tab into the group and move with the arrow keys. Switch from a day at the end of a month to Week and back. Check the selected date.",
    vlintRules: [
      {
        finding: "small-target",
        defectLabel: "Neighboring choices crowd each other",
        status: "enforced",
        expectedSignal: "On a touch view, look for a small hit area close to another segment. Try the seam between the labels yourself.",
      },
    ],
    agentPrompts: {
      vague: "Make a button group.",
      precise: "Style three radio buttons as a segmented control for Day, Week, and Month. Keep the selected date when the range changes. Use a border for selection and a separate outline for focus.",
    },
    faq: [
      {
        q: "Can more than one segment be active?",
        a: "Yes. A formatting toolbar can offer independent Bold and Italic toggles. Expose the pressed state of each. Reserve the radio pattern for a single choice.",
      },
    ],
    primaryKeyword: "segmented control",
    specimenKind: "segmented-control",
    sources: [
      references["jetpack-compose-segmented-button"],
      references["apg-radio-group"],
      references["apg-tabs"],
    ],
  },
  {
    slug: "combobox",
    term: "Combobox",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A combobox is a field with a popup that helps set its value. In an airport picker, typing “Port” can narrow the options to Portland and Porto. Moving the highlight lets you inspect a result before you accept it.",
    whenToUse: ["Use an editable combobox when people know a fragment of a name but need help choosing the right record. Include the city and airport code when names repeat."],
    whenNotToUse: ["Try a native select for a short, closed list. A search field that updates the whole page can work without any popup."],
    anatomy: [
      {
        id: "field",
        label: "Field",
        role: "Expose its name, expanded state, and the ID of the popup with aria-controls.",
      },
      {
        id: "popup",
        label: "Popup",
        role: "For a listbox, give each option a stable ID that survives reordering.",
      },
      {
        id: "highlight",
        label: "Highlight",
        role: "When focus stays in the field, aria-activedescendant points to the active option. Clear the reference if filtering removes it.",
      },
    ],
    confusedWith: [
      {
        slug: "dropdown-menu",
        difference: "A menu offers actions. In an airport picker the result sets the value sent with the form.",
      },
      {
        slug: "tree-view",
        difference: "A tree can show several levels at once. An ordinary listbox offers one list of options.",
      },
    ],
    manualCheck: "Start with Porto selected. Type Port, highlight Portland, then press Escape. Submit the form and inspect the airport code. Repeat with Enter, then try a query with zero results.",
    vlintRules: [
      {
        finding: "combobox",
        defectLabel: "Filtering leaves a reference to a missing option",
        status: "enforced",
        expectedSignal: "Inspect the expanded listbox after one arrow press and again after a narrower query. A closed picker cannot demonstrate the failure.",
      },
    ],
    agentPrompts: {
      vague: "Add an autocomplete.",
      precise: "Let someone search by airport name or code. Keep the chosen airport until Enter or a click commits a replacement. Escape restores the previous choice. Show an empty result and remove any stale highlight.",
    },
    faq: [
      {
        q: "Does a combobox have to accept typing?",
        a: "No. A select-only combobox can let people choose without editing. Start with a native select and check what the custom version needs to add.",
      },
      {
        q: "What happens if yesterday’s query finishes last?",
        a: "Associate each response with the input that triggered it. Ignore responses for superseded queries. Test by holding the first response until the second list appears.",
      },
      {
        q: "How does a datalist differ?",
        a: "A datalist suggests entries for an input. Someone can type a different value unless other validation prevents it. An airport form needs to validate the submitted code too.",
      },
    ],
    primaryKeyword: "combobox",
    specimenKind: "combobox",
    sources: [
      references["apg-combobox"],
      references["mdn-html-select"],
      references["apg-listbox"],
      references["mdn-html-datalist"],
    ],
  },
  {
    slug: "accordion",
    term: "Accordion",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "An accordion divides a page into sections that open beneath their headings. A traveler can read the baggage rules for two fares at once if opening the second leaves the first open.",
    whenToUse: ["Use headings people can recognize before reading the details. Permit more than one open section when the reader needs to compare answers."],
    whenNotToUse: ["Put a cancellation deadline in view. A reader may never guess that the deadline sits under “Other terms.”"],
    anatomy: [
      {
        id: "heading",
        label: "Heading",
        role: "Put one button in the heading. Its label should make sense with the section closed.",
      },
      {
        id: "state",
        label: "State",
        role: "Keep aria-expanded in sync with visibility and point aria-controls to the panel.",
      },
      { id: "content", label: "Content", role: "Keep links in collapsed panels out of the tab order." },
    ],
    confusedWith: [
      {
        slug: "tabs",
        difference: "Tabs show one panel in a shared space. An accordion can show several sections in document order.",
      },
      {
        slug: "progressive-disclosure",
        difference: "Progressive disclosure describes the decision to defer some detail. An accordion is one implementation.",
      },
    ],
    manualCheck: "Open Saver, then Flex. Compare both fees. Close Saver and press Tab. Focus should skip the hidden calculator link and land on Flex. Its answer should stay open.",
    vlintRules: [
      {
        finding: "panel",
        defectLabel: "An expanded fare points to a hidden answer",
        status: "enforced",
        expectedSignal: "Choose Variation. Open Saver, then Flex. Saver keeps aria-expanded set to true while the panel named by aria-controls is hidden. vlint skips collapsed buttons and controls that name several panels.",
      },
      {
        finding: "cut-off",
        defectLabel: "A translated answer runs past an animated height",
        status: "enforced",
        expectedSignal: "Wait for expansion to finish and inspect the last line. A fixed maximum height can clip the answer after text wraps.",
      },
    ],
    agentPrompts: {
      vague: "Make each fare expandable.",
      precise: "Give each fare a heading button that toggles its own baggage rules. Leave other fares open. Include a link to the fee calculator inside each open panel.",
    },
    faq: [
      {
        q: "Could one details element do this?",
        a: "For one optional section, try a native details element with a useful summary. Build a coordinated set when the sections need shared controls or specific behavior.",
      },
    ],
    primaryKeyword: "accordion ui",
    specimenKind: "accordion",
    sources: [
      references["apg-accordion"],
      references["gov-uk-accordion"],
      references["apg-disclosure"],
      references["mdn-html-details"],
    ],
  },
  {
    slug: "tabs",
    term: "Tabs",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "Tabs switch between named panels in one place. On a project page, Files and Activity can occupy the same space while the project name stays in view.",
    whenToUse: ["Use tabs when people work in one panel at a time and can predict what each label contains."],
    whenNotToUse: ["Give separate destinations ordinary links when people need to open them in other windows. Put evidence side by side if the decision depends on seeing both."],
    anatomy: [
      { id: "tab-list", label: "Tab list", role: "Name the group, for example Project views." },
      {
        id: "tab",
        label: "Tab",
        role: "Expose the selected tab. Make it the way into the group from the surrounding tab order.",
      },
      {
        id: "panel",
        label: "Panel",
        role: "Connect the panel to its tab, and keep controls in inactive panels out of focus order.",
      },
    ],
    confusedWith: [
      {
        slug: "segmented-control",
        difference: "A segmented control can switch the file list between compact and roomy rows without changing panels.",
      },
      {
        slug: "accordion",
        difference: "Accordion headings stay next to their content. Two sections can be open together.",
      },
    ],
    manualCheck: "Slow down the response for Activity. Move right, then left without committing. Check which panel is visible and whether a request went out. Tab into the active panel.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "A scroll button covers the last tab",
        status: "enforced",
        expectedSignal: "Check a narrow tab strip at both ends. Verify with the keyboard that the focused label also scrolls into view.",
      },
    ],
    agentPrompts: {
      vague: "Use tabs here.",
      precise: "Show Files and Activity as tabs. Let arrow keys move focus. Load Activity after Enter or Space, preserve the Files scroll position, and keep focus on the tab while the panel loads.",
    },
    faq: [
      {
        q: "When should focus switch panels automatically?",
        a: "Automatic activation works when each panel is ready without noticeable delay. If activation fetches data, let people explore the labels before starting the request.",
      },
      {
        q: "What if a tab has no interactive content?",
        a: "Consider making its panel a tab stop so a keyboard reader can reach the content directly. Keep that choice consistent across the set.",
      },
    ],
    primaryKeyword: "tabs ui",
    specimenKind: "tabs",
    sources: [references["apg-tabs"], references["gov-uk-tabs"], references["apg-keyboard-interface-design"]],
  },
  {
    slug: "toast-notification",
    term: "Toast notification",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A toast is a brief message near the edge of the screen. “Link copied” confirms an action while focus stays on Copy. After it disappears, pressing Copy again is harmless.",
    whenToUse: ["Confirm a small, repeatable action. Keep the message short enough to recognize while looking at the control."],
    whenNotToUse: ["If a payment failed, keep the error and the next step where the person can find them. A disappearing message is a poor place for the only recovery action."],
    anatomy: [
      { id: "message", label: "Message", role: "Name the outcome in a few words." },
      {
        id: "announcement",
        label: "Announcement",
        role: "A status region present before the change can announce the new text without taking focus.",
      },
      {
        id: "lifetime",
        label: "Lifetime",
        role: "Let the message disappear only when the user can recover its information or repeat the action.",
      },
    ],
    confusedWith: [
      {
        slug: "alert-banner",
        difference: "A banner can keep the problem and its remedy visible across a whole form.",
      },
      {
        slug: "aria-live-region",
        difference: "A live region helps deliver an announcement. Its content may be visible anywhere on the page.",
      },
    ],
    manualCheck: "Trigger success twice in a row with a screen reader, then deny clipboard access. Verify the instructions remain available and the message never obscures Copy.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "Feedback lands over the next action",
        status: "enforced",
        expectedSignal: "Leave the toast visible while testing the control behind it. A fixed message can intercept a tap even when the label remains visible.",
      },
    ],
    agentPrompts: {
      vague: "Tell me that worked.",
      precise: "After Copy link succeeds, show Link copied near the edge of the window. Keep focus on Copy. If copying fails, leave the URL selected with instructions for copying it manually.",
    },
    faq: [
      {
        q: "Can a toast offer Undo?",
        a: "A temporary shortcut is useful if there is also a durable way to undo the action, such as a Trash folder. Avoid making recovery depend on catching a timer.",
      },
    ],
    primaryKeyword: "toast notification",
    specimenKind: "toast",
    sources: [
      references["web-dev-building-a-toast"],
      references["mdn-the-status-role"],
      references["wcag-4-1-3"],
    ],
  },
  {
    slug: "alert-banner",
    term: "Alert banner",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A banner places a message across the area it affects. “Uploads paused until you reconnect” belongs above the queue, where someone returning to the page can see why the files have stopped moving.",
    whenToUse: ["Explain a condition that affects several items or a whole workflow. Keep it visible while the condition persists."],
    whenNotToUse: ["Name a single invalid field beside the field. Repeating a page-wide alert on every keystroke obscures which value needs attention."],
    anatomy: [
      {
        id: "scope",
        label: "Scope",
        role: "Place a queue warning with the queue and a site outage near the top of the page.",
      },
      {
        id: "consequence",
        label: "Consequence",
        role: "Say what stopped and whether the work is saved.",
      },
      {
        id: "remedy",
        label: "Remedy",
        role: "Offer a specific next step such as Retry uploads when it can succeed.",
      },
    ],
    confusedWith: [
      {
        slug: "toast-notification",
        difference: "A toast can confirm that one upload finished. A persistent banner can explain why every other upload is waiting.",
      },
    ],
    manualCheck: "Disconnect and reconnect twice. Listen for repeated announcements, check the number of files remaining, and make sure an update never pulls focus away from a filename.",
    vlintRules: [
      {
        finding: "contrast",
        defectLabel: "Warning text fades into its tinted background",
        status: "enforced",
        expectedSignal: "Read the message against the rendered background in both color schemes. This check cannot decide how urgently to announce it.",
      },
    ],
    agentPrompts: {
      vague: "Make the warning stand out.",
      precise: "While offline, show Uploads paused above the queue and retain the filenames. When connectivity returns, offer Retry uploads. Update the count as files resume.",
    },
    faq: [
      {
        q: "Does a banner need the alert role?",
        a: "Use role=\"alert\" for a dynamically introduced message that needs immediate attention. A persistent informational notice can be a named region. The banner landmark describes a site header.",
      },
    ],
    primaryKeyword: "alert banner",
    specimenKind: "alert-banner",
    sources: [
      references["gov-uk-notification-banner"],
      references["apg-alert"],
      references["w3c-user-notifications"],
      references["mdn-the-alert-role"],
    ],
  },
  {
    slug: "skeleton-loader",
    term: "Skeleton loader",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A skeleton loader reserves the shapes of content while data arrives. In a results list, gray blocks can hold a thumbnail and two lines of text so the first result lands where someone expects it.",
    whenToUse: ["Reserve room when the result has a predictable shape, especially for a slow image above a control someone might press."],
    whenNotToUse: ["If you know the number of bytes sent, show progress. If the request fails, replace the placeholder with an explanation and Retry."],
    anatomy: [
      { id: "frame", label: "Frame", role: "Reserve the thumbnail’s intended aspect ratio." },
      {
        id: "placeholder",
        label: "Placeholder",
        role: "Keep decorative blocks out of the accessibility tree. Give the results area a loading status.",
      },
      {
        id: "replacement",
        label: "Replacement",
        role: "Remove the blocks when data, an empty result, or an error arrives.",
      },
    ],
    confusedWith: [
      {
        slug: "progress-bar",
        difference: "A progress bar can quantify work. A skeleton predicts the space the result will need.",
      },
      {
        slug: "skeleton-shimmer",
        difference: "Shimmer is an optional moving highlight on top of a placeholder.",
      },
    ],
    manualCheck: "Delay the cover images, then return a four-line title. Watch where the next row starts. Repeat with an empty response and a failed request.",
    vlintRules: [],
    agentPrompts: {
      vague: "Add gray boxes until it loads.",
      precise: "Reserve each cover and title while fetching the first page of books. Keep the blocks static. Replace them with books, a no-results message, or Retry, and end the busy state on all three paths.",
    },
    faq: [
      {
        q: "Will a skeleton prevent layout shift?",
        a: "Only to the extent that its shape matches the result. Reserve the image dimensions and measure what moves when a title wraps or the font changes.",
      },
    ],
    primaryKeyword: "skeleton loader",
    specimenKind: "skeleton",
    sources: [
      references["nng-skeleton-screens"],
      references["web-dev-reducing-cls"],
      references["wcag-2-2-2"],
    ],
  },
  {
    slug: "empty-state",
    term: "Empty state",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "An empty state explains why a view has nothing to show and what the reader can do next. An empty inbox can mean “You’re caught up.” An empty search may mean one filter excludes every message.",
    whenToUse: ["Distinguish a first visit from an empty result. Keep the query and active filters visible so the result makes sense."],
    whenNotToUse: ["A failed request tells you nothing about the number of records. Show the failure and a way to retry before suggesting that someone create a new record."],
    anatomy: [
      {
        id: "reason",
        label: "Reason",
        role: "Name the condition, such as no invoices issued this month.",
      },
      {
        id: "action",
        label: "Action",
        role: "Match the remedy to the cause. Offer another date range for a filter and Create invoice for a new workspace.",
      },
    ],
    confusedWith: [
      {
        slug: "skeleton-loader",
        difference: "A skeleton means the result has yet to arrive. An empty state follows a successful lookup.",
      },
    ],
    manualCheck: "Load a new workspace, filter a populated one to a quiet month, and interrupt the request. Compare the suggested action in each case.",
    vlintRules: [],
    agentPrompts: {
      vague: "Make the empty page nicer.",
      precise: "Use Create invoice for the first visit. For an empty month, keep the month selector in place and offer Show all dates. On a network failure, keep the selection and show Retry.",
    },
    faq: [
      {
        q: "Should an empty table keep its headers?",
        a: "Keep them if they help someone change a filter or understand the data that belongs there. A first-use explanation can take their place when every column would be empty.",
      },
    ],
    primaryKeyword: "empty state ui",
    specimenKind: "empty-state",
    sources: [references["nng-empty-states"], references["mdn-the-status-role"]],
  },
  {
    slug: "breadcrumb",
    term: "Breadcrumb trail",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A breadcrumb trail shows where the current page sits in a hierarchy. Someone who opened a deep link to a failed build can go straight to its project, even on their first visit.",
    whenToUse: ["Offer shortcuts to stable parents such as Organization, Project, and Builds when people often enter through a link."],
    whenNotToUse: ["Use a Back to results link to restore a filtered search. The reader’s path through the site may differ from the page’s parents."],
    anatomy: [
      {
        id: "landmark",
        label: "Landmark",
        role: "Name the navigation region Breadcrumb so it can be distinguished from the main menu.",
      },
      {
        id: "ancestors",
        label: "Ancestors",
        role: "Use links in order from the broadest parent to the closest.",
      },
      {
        id: "current-page",
        label: "Current page",
        role: "An unlinked label can end the trail. If the last item is a link to this page, mark it with aria-current=\"page\".",
      },
    ],
    confusedWith: [
      {
        slug: "stepper",
        difference: "Breadcrumbs describe location. A stepper describes progress through a sequence.",
      },
    ],
    manualCheck: "Open Build 42 in a new tab with no prior history. Follow Builds and confirm that the list belongs to the right project.",
    vlintRules: [
      {
        finding: "page-scroll",
        defectLabel: "A long project name pushes the trail past the edge",
        status: "enforced",
        expectedSignal: "Try the longest allowed name on a phone. Inspect the trail even when an inner container scrolls without widening the document.",
      },
    ],
    agentPrompts: {
      vague: "Put a back link at the top.",
      precise: "Above Build 42, link to the organization, the project, and Builds in that order. Keep the build number visible on a narrow screen. Keep separators out of the link names.",
    },
    faq: [
      {
        q: "Should the trail repeat the page heading?",
        a: "The final label can help readers locate themselves. If the heading already sits beside a short trail, ending with the parent may be enough.",
      },
    ],
    primaryKeyword: "breadcrumb navigation",
    specimenKind: "breadcrumb",
    sources: [references["apg-breadcrumb"]],
  },
  {
    slug: "stepper",
    term: "Step indicator",
    aka: ["Stepper", "Progress steps"],
    discipline: "design",
    pillar: "components",
    summary: "A step indicator tells you where you are in a process. In a release form, “2 of 3 · Review changes” says what you need to do and how much follows.",
    whenToUse: ["Show a sequence when the remaining stages are predictable and naming them helps someone prepare."],
    whenNotToUse: ["For a branching questionnaire, use section names or a history of completed sections. An exact count can become misleading when an answer opens another branch."],
    anatomy: [
      {
        id: "sequence",
        label: "Sequence",
        role: "List the steps in the order the person will take them.",
      },
      {
        id: "current-step",
        label: "Current step",
        role: "Use aria-current=\"step\" on one item. Repeat the current stage in the page heading.",
      },
      {
        id: "return-path",
        label: "Return path",
        role: "Make a completed step a link only if revisiting it preserves the work that follows.",
      },
    ],
    confusedWith: [
      {
        slug: "breadcrumb",
        difference: "A breadcrumb leads to an ancestor in the site. A step indicator can lead to an earlier stage of the same form.",
      },
      {
        slug: "progress-bar",
        difference: "A progress bar can measure bytes. A step indicator names decisions that may take very different amounts of time.",
      },
    ],
    manualCheck: "Edit a completed step and return. Verify that the current step and the review summary both reflect the edit and that returning did not publish anything.",
    vlintRules: [],
    agentPrompts: {
      vague: "Show progress through the release.",
      precise: "Name the steps Choose files, Review changes, and Publish. On Review changes, link back to Choose files, retain the selection, and leave Publish unavailable until review finishes.",
    },
    faq: [
      {
        q: "Can someone skip ahead?",
        a: "Only offer links to steps the person can use. If a required answer is missing, explain what is needed beside the relevant control.",
      },
      {
        q: "Is this the same as a numeric stepper?",
        a: "No. A numeric stepper increments a value such as the number of seats. This page covers steps in a workflow.",
      },
    ],
    primaryKeyword: "stepper ui",
    specimenKind: "stepper",
    sources: [references["w3c-multiple-page-forms"], references["w3c-user-notifications"]],
  },
  {
    slug: "chip",
    term: "Chip",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A chip is a compact item that can represent a filter, a selected value, or an action. In a search for open issues, a chip labeled “Owner · Lee” shows which restriction you can remove.",
    whenToUse: ["Keep a few active filters visible beside the list they change. Let someone remove one without reopening the filter form."],
    whenNotToUse: ["A read-only status can be text or a badge. A long condition with operators and several values belongs in a filter editor."],
    anatomy: [
      {
        id: "label",
        label: "Label",
        role: "Name the property and value when the value alone is ambiguous.",
      },
      {
        id: "behavior",
        label: "Behavior",
        role: "A filter toggle stays in place and changes state. A removable chip disappears.",
      },
      {
        id: "next-focus",
        label: "Next focus",
        role: "After removal, put focus on an adjacent chip or the control for adding a filter.",
      },
    ],
    confusedWith: [
      {
        slug: "badge",
        difference: "A badge can report the number of matching issues. A filter chip lets someone change which issues match.",
      },
      {
        slug: "tag",
        difference: "A tag classifies an item. A chip describes one way to display or manipulate that classification.",
      },
    ],
    manualCheck: "Remove the middle chip with a keyboard, then the last one. Listen for the filter name and check where the next Tab takes you.",
    vlintRules: [
      {
        finding: "no-name",
        defectLabel: "An × button has no accessible name",
        status: "enforced",
        expectedSignal: "An icon with an empty name can trigger this finding. Repeated names such as Remove need a separate check for context.",
      },
    ],
    agentPrompts: {
      vague: "Turn filters into pills.",
      precise: "Show removable chips for the current owner and state. Name the remove buttons Remove owner Lee and Remove state Open. Keep the query when the last chip goes away.",
    },
    faq: [
      {
        q: "Can a chip contain two actions?",
        a: "Keep them as separate interactive controls, with separate names and hit areas. Avoid placing a button inside another button.",
      },
    ],
    primaryKeyword: "chip ui",
    specimenKind: "chip",
    sources: [references["jetpack-compose-chip"], references["apg-button"], references["apg-radio-group"]],
  },
  {
    slug: "badge",
    term: "Badge",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A badge adds a small fact to something that already has a name. The number 3 beside Inbox can mean three unread messages. Without the word “unread,” it could also mean three messages in total.",
    whenToUse: ["Show a count or state that helps someone decide which destination to open."],
    whenNotToUse: ["If the number requires an explanation, put it in a labeled column. If pressing it changes a filter, give that action a control."],
    anatomy: [
      { id: "host", label: "Host", role: "Associate the badge with the inbox link." },
      {
        id: "meaning",
        label: "Meaning",
        role: "Expose the link name and the unit, such as “Inbox, 3 unread.”",
      },
      {
        id: "bounds",
        label: "Bounds",
        role: "Decide what to show at zero and when the count exceeds the room available.",
      },
    ],
    confusedWith: [
      {
        slug: "chip",
        difference: "A filter chip can change which messages appear. The badge describes the current count.",
      },
      {
        slug: "tag",
        difference: "A tag classifies the message itself. A badge often reports a changing condition.",
      },
    ],
    manualCheck: "Try 0, 1, and 107 unread messages. Inspect the link name and check that the count does not collide with the next item when text is enlarged.",
    vlintRules: [
      {
        finding: "contrast",
        defectLabel: "White digits fade into the badge",
        status: "enforced",
        expectedSignal: "Check the rendered number in both themes. A decorative dot alone gives a text contrast check nothing to measure.",
      },
    ],
    agentPrompts: {
      vague: "Put a red dot on Inbox.",
      precise: "Add an unread count to Inbox. Hide it at zero and show 99+ above 99. Expose the complete count once in the link name and keep the icon decorative.",
    },
    faq: [
      {
        q: "Should every count change be announced?",
        a: "A background inbox may change many times during a conversation. Keep the current count available on the link. Reserve unsolicited announcements for updates the reader needs immediately.",
      },
    ],
    primaryKeyword: "badge ui",
    specimenKind: "badge",
    sources: [references["jetpack-compose-badges"], references["wcag-1-4-1"], references["wcag-4-1-3"]],
  },
  {
    slug: "tag",
    term: "Tag",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A tag classifies an item. On a set of release notes, the tags Linux and Packaging let someone recognize a relevant change before opening the entry.",
    whenToUse: ["Use short, consistent names that can recur across many items. If a tag opens a filtered list, style and implement it as a link."],
    whenNotToUse: ["A button-shaped label that does nothing invites an unnecessary click. Keep a read-only label visually distinct from adjacent controls."],
    anatomy: [
      {
        id: "vocabulary",
        label: "Vocabulary",
        role: "Choose one label per category. Avoid splitting one filter between “macOS” and “Mac OS.”",
      },
      { id: "association", label: "Association", role: "Keep the tags beside the item they describe." },
      {
        id: "destination",
        label: "Destination",
        role: "If a tag is a link, give the destination the same visible category name.",
      },
    ],
    confusedWith: [
      {
        slug: "chip",
        difference: "The category can appear as a tag on a report and as a removable chip in a search.",
      },
      { slug: "badge", difference: "A badge might show how many reports have that tag." },
    ],
    manualCheck: "Follow a category from a release and compare the resulting filter with the original label. Return and inspect an entry with five long tags.",
    vlintRules: [
      {
        finding: "spill",
        defectLabel: "A long category escapes its label",
        status: "enforced",
        expectedSignal: "Try a compound word with no spaces. Text can extend beyond a badge even when the page itself fits.",
      },
    ],
    agentPrompts: {
      vague: "Add colorful tags.",
      precise: "Display each release category as a link to that category’s notes. Keep the name visible without color. Wrap long names onto another line before they reach the release date.",
    },
    faq: [
      {
        q: "Can a tag describe a status?",
        a: "Yes. Some systems use tags for states such as Pending. Document whether the label changes, links somewhere, or can be removed. Match the visual treatment to that behavior.",
      },
    ],
    primaryKeyword: "tag ui",
    specimenKind: "chip",
    sources: [references["gov-uk-tag"], references["wcag-1-4-1"]],
  },
  {
    slug: "split-view",
    term: "Split view",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A split view places two panes side by side, often with a movable divider. Select a file on the left and read its diff on the right without losing your place in the list.",
    whenToUse: ["Keep two related views visible when someone makes repeated trips between them. Save the divider position within the available space."],
    whenNotToUse: ["At a width where neither pane has room for its content, show one at a time and preserve a route back."],
    anatomy: [
      { id: "panes", label: "Panes", role: "Give the list and the preview recognizable names." },
      {
        id: "separator",
        label: "Separator",
        role: "For a keyboard-adjustable divider, expose its name, orientation, and current value.",
      },
      {
        id: "limits",
        label: "Limits",
        role: "Keep both panes usable at the ends of the range. Offer a reset.",
      },
    ],
    confusedWith: [
      {
        slug: "drawer",
        difference: "A drawer can temporarily cover the list. A split view allocates space to each side.",
      },
      {
        slug: "holy-grail-layout",
        difference: "A three-column page layout can be static. A split view often lets someone change the allocation.",
      },
    ],
    manualCheck: "Resize with the keyboard and then with a pointer. Set the divider near one edge, shrink the window, and reopen Files. Confirm the saved width fits.",
    vlintRules: [
      {
        finding: "page-scroll",
        defectLabel: "Saved widths exceed the available space",
        status: "enforced",
        expectedSignal: "Open the page with a wide saved pane on a narrow device. Look for overflow of the whole page as distinct from a scrollable diff.",
      },
    ],
    agentPrompts: {
      vague: "Make the sidebar resizable.",
      precise: "Put Files beside Diff. Let arrow keys, dragging, and width presets resize Files. Keep the selected line and file when the layout switches to a single pane.",
    },
    faq: [
      {
        q: "How can someone resize without dragging?",
        a: "Offer controls such as Narrow, Even, and Wide. A keyboard shortcut helps keyboard users. Separate clickable presets also work with a single tap.",
      },
    ],
    primaryKeyword: "split view ui",
    specimenKind: "split-view",
    sources: [references["apg-window-splitter"], references["wcag-2-5-7"], references["wcag-1-4-10"]],
  },
  {
    slug: "tree-view",
    term: "Tree view",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A tree view lets you move through a hierarchy without leaving the list. In a file explorer, Right Arrow can open a closed folder. A second press can move to its first child.",
    whenToUse: ["Use a tree for frequent navigation through several levels, especially when people need to expand one branch while keeping another visible."],
    whenNotToUse: ["For a short navigation menu with a few expandable groups, ordinary links and disclosure buttons are easier to operate."],
    anatomy: [
      {
        id: "nodes",
        label: "Nodes",
        role: "Name every file and folder. Only nodes with children expose an expanded state.",
      },
      {
        id: "focus",
        label: "Focus",
        role: "Arrow keys move between visible items. Closing a branch must leave focus on something visible.",
      },
      {
        id: "selection",
        label: "Selection",
        role: "A selected file can stay open in the editor while focus explores another folder.",
      },
    ],
    confusedWith: [
      {
        slug: "accordion",
        difference: "An accordion exposes sections under headings. A tree gives people directional navigation between parents, siblings, and children.",
      },
      {
        slug: "roving-tabindex",
        difference: "Roving tabindex is one way to move focus in a tree. It also works in other composite controls.",
      },
    ],
    manualCheck: "Open two folders. Move to a child, return to its parent, and collapse it. Arrow past it and confirm you skip its hidden children. Return from the editor.",
    vlintRules: [
      {
        finding: "cut-off",
        defectLabel: "Indentation consumes the filename",
        status: "enforced",
        expectedSignal: "Open a deep branch on a narrow screen. A clipped control can be detected, but an intentional ellipsis needs a separate check for access to the name.",
      },
    ],
    agentPrompts: {
      vague: "Show a folder tree.",
      precise: "Give Files one Tab stop. Right Arrow expands a folder or enters its first child. Left Arrow collapses or goes to the parent. Enter opens the focused file without changing other branches.",
    },
    faq: [
      {
        q: "Should moving focus open a file?",
        a: "If opening a file is expensive or moves focus into an editor, wait for a separate action. Distinguish the file being read from the item being explored.",
      },
    ],
    primaryKeyword: "tree view",
    specimenKind: "tree-view",
    sources: [
      references["apg-tree-view"],
      references["apg-keyboard-interface-design"],
      references["apg-disclosure"],
    ],
  },
  {
    slug: "data-table",
    term: "Data table",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A data table gives each value a row and a column. To interpret “12” in a build report, you need both the project name and the heading “Failed tests.”",
    whenToUse: ["Line up the same quantities across records. Use table headers so the relationship survives when someone reads one cell at a time."],
    whenNotToUse: ["For unrelated entries with different fields, a list of summaries can work better. An editable spreadsheet with arrow-key navigation needs its own interaction model."],
    anatomy: [
      {
        id: "caption",
        label: "Caption",
        role: "Identify what the table covers, including the reporting period.",
      },
      {
        id: "headers",
        label: "Headers",
        role: "Use th and scope for straightforward row and column relationships.",
      },
      {
        id: "sort",
        label: "Sort",
        role: "Put the action in a button in the heading and expose aria-sort on the sorted header.",
      },
    ],
    confusedWith: [
      {
        slug: "card",
        difference: "A card summarizes one record. A table keeps the same field aligned across many records.",
      },
      { slug: "split-view", difference: "A split view can open a detailed report beside the table." },
    ],
    manualCheck: "Sort rows containing 2 and 12 failures. Check numeric order, the announced direction, and the project associated with each value. Zoom until the table needs more width.",
    vlintRules: [
      {
        finding: "page-scroll",
        defectLabel: "The table widens the whole document",
        status: "enforced",
        expectedSignal: "A wide table can scroll within a named region. Check that the rest of the page fits and test the region with a keyboard.",
      },
    ],
    agentPrompts: {
      vague: "Make a sortable grid.",
      precise: "Build a table of projects, failed tests, and elapsed minutes for the latest run. Make Failed tests sortable. Put the units in the headers and keep a project link in each row.",
    },
    faq: [
      {
        q: "When should I use an ARIA grid?",
        a: "Consider it when the cells themselves form a keyboard-operated widget, such as a spreadsheet. A sortable table can use ordinary header buttons and native table structure.",
      },
      {
        q: "Will cards work on a phone?",
        a: "Read the same field across three projects. If cards force you to remember all three values, keep a table and make the relevant columns easy to reach.",
      },
    ],
    primaryKeyword: "data table ui",
    specimenKind: "data-table",
    sources: [references["apg-table"], references["apg-grid"], references["w3c-accessible-tables"]],
  },
  {
    slug: "context-menu",
    term: "Context menu",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A context menu lists actions for the object you invoked it on. Right-clicking a file can offer Rename for that file even while a different file is open in the editor.",
    whenToUse: ["Give frequent users a shortcut to familiar actions close to the item they affect. Offer the same commands from a visible button."],
    whenNotToUse: ["Preserve the browser’s own menu when people need commands such as Copy link address. An invisible gesture is a poor sole route to an action."],
    anatomy: [
      {
        id: "target",
        label: "Target",
        role: "Resolve the file or selection before displaying the menu.",
      },
      {
        id: "invocation",
        label: "Invocation",
        role: "Support a keyboard route and a visible actions button as well as a pointer gesture.",
      },
      {
        id: "return",
        label: "Return",
        role: "After dismissal, restore focus to a useful location even if the action removed its target.",
      },
    ],
    confusedWith: [
      {
        slug: "dropdown-menu",
        difference: "A dropdown usually opens from a visible button. A context menu can open at a pointer or the focused item.",
      },
      {
        slug: "command-palette",
        difference: "A command palette searches many actions. A context menu starts with one target.",
      },
    ],
    manualCheck: "Select the first file and invoke the menu on the second. Open Rename and read the name before cancelling. Repeat from the keyboard and a touch screen.",
    vlintRules: [
      {
        finding: "cut-off",
        defectLabel: "The last command falls outside the panel",
        status: "enforced",
        expectedSignal: "Open the menu in the bottom corner. Check whether the last item remains reachable when space runs out.",
      },
    ],
    agentPrompts: {
      vague: "Give files a right-click menu.",
      precise: "Expose Rename and Duplicate from each row’s Actions button and its context menu. Name the target file in the rename form. Escape returns to the row without changing the selection.",
    },
    faq: [
      {
        q: "Which file should a command change in a multi-selection?",
        a: "Set a rule before implementing the menu. One common choice applies an action to the selection when invoked inside it and to the individual item otherwise. Show the affected count before destructive actions.",
      },
    ],
    primaryKeyword: "context menu",
    specimenKind: "dropdown-menu",
    sources: [
      references["apg-menu-and-menubar"],
      references["apg-menu-button"],
      references["apg-keyboard-interface-design"],
    ],
  },
  {
    slug: "dropdown-menu",
    term: "Dropdown menu",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A dropdown menu opens a list of actions from a button. On an invoice, More actions might offer Duplicate, Download PDF, and Void.",
    whenToUse: ["Group related commands that act on the same item. Keep the most frequent action visible if people would open the menu for it every time."],
    whenNotToUse: ["A field that sets the payment currency can be a select. A navigation section that reveals ordinary links can be a disclosure."],
    anatomy: [
      {
        id: "button",
        label: "Button",
        role: "Expose the expanded state and identify the popup as a menu when it follows the menu pattern.",
      },
      {
        id: "items",
        label: "Items",
        role: "Move focus among commands with arrow keys. Use the visible text as each command’s name.",
      },
      { id: "close", label: "Close", role: "On Escape, close the menu and return focus to its button." },
    ],
    confusedWith: [
      {
        slug: "combobox",
        difference: "A combobox sets a field value. Choosing Download PDF starts an action.",
      },
      {
        slug: "context-menu",
        difference: "A context menu derives its target from the place it was invoked.",
      },
    ],
    manualCheck: "Open the last row’s menu with Enter. Move down, cancel, and check focus. Repeat using a pointer close to the right edge.",
    vlintRules: [
      {
        finding: "cut-off",
        defectLabel: "The list opens inside a clipped row",
        status: "enforced",
        expectedSignal: "Inspect the open state. The closed button can fit while every command below it is hidden.",
      },
    ],
    agentPrompts: {
      vague: "Add a dropdown.",
      precise: "Give each invoice a More actions menu with Duplicate and Download PDF. Move focus to the first command on opening. Support arrow keys and let Escape return to that invoice’s button.",
    },
    faq: [
      {
        q: "Do navigation links need menu roles?",
        a: "A button that expands a list of links can use ordinary Tab navigation. Adding menu roles creates an expectation of arrow-key operation, focus management, and dismissal.",
      },
    ],
    primaryKeyword: "dropdown menu",
    specimenKind: "dropdown-menu",
    sources: [references["apg-menu-button"], references["apg-menu-and-menubar"], references["apg-disclosure"]],
  },
  {
    slug: "switch-toggle",
    term: "Switch",
    aka: ["Toggle switch"],
    discipline: "design",
    pillar: "components",
    summary: "A switch controls a setting with two states. The label “Email reminders” stays the same whether reminders are on or off.",
    whenToUse: ["Use a switch when changing its state can apply the setting immediately and the person can reverse it from the same place."],
    whenNotToUse: ["If several choices take effect together on Save, use checkboxes and describe what Save will do."],
    anatomy: [
      {
        id: "label",
        label: "Label",
        role: "Keep the setting’s name stable so the state carries the difference.",
      },
      {
        id: "state",
        label: "State",
        role: "For role=\"switch\", update aria-checked and the visible position together.",
      },
      {
        id: "persistence",
        label: "Persistence",
        role: "Show a pending change if saving takes time. Restore the saved value and explain any failure.",
      },
    ],
    confusedWith: [
      {
        slug: "checkbox",
        difference: "A checkbox can collect a choice for later submission. A switch communicates the current state of a setting.",
      },
      {
        slug: "optimistic-ui",
        difference: "An optimistic switch shows the requested state while the server decides whether to accept it.",
      },
    ],
    manualCheck: "Toggle from the keyboard, reject the save, and reload. Compare the visible position, accessible state, and value from the server.",
    vlintRules: [
      {
        finding: "no-name",
        defectLabel: "The switch exposes only its state",
        status: "enforced",
        expectedSignal: "A switch with no accessible name can trigger a finding. Verify that the name stays stable across both positions.",
      },
    ],
    agentPrompts: {
      vague: "Add an on-off button.",
      precise: "Label the switch Email reminders. Let Space toggle it and save immediately. If the request fails, restore the last saved state and put Retry beside the error.",
    },
    faq: [
      {
        q: "Can a switch represent a mixed group?",
        a: "A switch has two states. Use a mixed-state checkbox for a group where some items are selected and others are clear.",
      },
    ],
    primaryKeyword: "toggle switch ui",
    specimenKind: "switch",
    sources: [references["apg-switch"], references["primer-toggle-switch"], references["wcag-4-1-3"]],
  },
  {
    slug: "checkbox",
    term: "Checkbox",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A checkbox lets someone choose an option independently of its neighbors. A newsletter form can accept Product news, Security updates, both, or neither.",
    whenToUse: ["Use a labeled checkbox for each choice in a group that permits several answers. A parent checkbox can summarize a partial selection."],
    whenNotToUse: ["Use radio buttons when choosing one answer must replace another. Use a switch when the person expects the setting to take effect immediately."],
    anatomy: [
      {
        id: "label",
        label: "Label",
        role: "Associate the visible text with the input so the label is a clickable target.",
      },
      {
        id: "group",
        label: "Group",
        role: "Give related answers a shared question with fieldset and legend.",
      },
      {
        id: "partial-selection",
        label: "Partial selection",
        role: "Set the parent’s indeterminate property when only some children are selected.",
      },
    ],
    confusedWith: [
      {
        slug: "radio-group",
        difference: "Checkboxes allow combinations. A radio group offers at most one selected value.",
      },
      {
        slug: "switch-toggle",
        difference: "A switch often saves as soon as it moves. A checkbox can wait for form submission.",
      },
    ],
    manualCheck: "Click each label and use Space on the input. Submit every combination, including neither, and inspect the received values. Try Select all from the mixed state.",
    vlintRules: [
      {
        finding: "small-target",
        defectLabel: "Only the square responds",
        status: "enforced",
        expectedSignal: "On touch screens, check close controls and test that pressing the visible label toggles the intended box.",
      },
    ],
    agentPrompts: {
      vague: "Let people select newsletters.",
      precise: "Group Product news and Security updates under Email preferences. Let readers choose either, both, or neither. Show a mixed state on Select all when one is selected.",
    },
    faq: [
      {
        q: "Does indeterminate send a third value?",
        a: "No. It changes how a native checkbox appears. Its checkedness determines whether the browser includes its name and value in a form submission.",
      },
    ],
    primaryKeyword: "checkbox ui",
    specimenKind: "checkbox-radio",
    sources: [
      references["apg-checkbox"],
      references["w3c-grouping-controls"],
      references["w3c-labeling-controls"],
      references["mdn-checkbox-inputs"],
    ],
  },
  {
    slug: "radio-group",
    term: "Radio group",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A radio group lets someone choose at most one answer to a question. Switching the delivery option from Standard to Express replaces the earlier choice.",
    whenToUse: ["Show a short set of alternatives with the cost or consequence beside each label. Leave the group empty initially when a deliberate choice matters."],
    whenNotToUse: ["Use checkboxes for compatible answers. If people need to clear a choice after selecting it, offer a meaningful option such as No preference."],
    anatomy: [
      { id: "question", label: "Question", role: "Use a fieldset and legend for the shared question." },
      {
        id: "options",
        label: "Options",
        role: "Give native radio inputs one name and distinct values. Associate each with its own label.",
      },
      {
        id: "selection",
        label: "Selection",
        role: "Keep any price summary consistent with the selected value.",
      },
    ],
    confusedWith: [
      {
        slug: "checkbox",
        difference: "A checkbox can be cleared by pressing it again. A selected radio option normally stays selected until another wins.",
      },
      {
        slug: "segmented-control",
        difference: "A segmented control can be a visual treatment for the same single-choice behavior.",
      },
    ],
    manualCheck: "Start with no value. Choose Express, then use the arrows to choose Standard. Submit and check for one delivery value and the matching total.",
    vlintRules: [
      {
        finding: "no-name",
        defectLabel: "The group has a question but an option lacks a label",
        status: "enforced",
        expectedSignal: "Inspect individual input names. A successful name check alone cannot verify that the choices belong to one group.",
      },
    ],
    agentPrompts: {
      vague: "Make the shipping options exclusive.",
      precise: "Group Standard and Express under Delivery speed. Include the price in each label. Require a choice before continuing and keep it when the person returns from review.",
    },
    faq: [
      {
        q: "What happens if two questions share a name?",
        a: "Native radio inputs with the same name, form owner, and tree can belong to one group. Selecting a delivery speed could then clear a payment choice. Give each question its own name.",
      },
    ],
    primaryKeyword: "radio group",
    specimenKind: "checkbox-radio",
    sources: [
      references["apg-radio-group"],
      references["w3c-grouping-controls"],
      references["w3c-labeling-controls"],
      references["mdn-radio-inputs"],
    ],
  },
  {
    slug: "progress-bar",
    term: "Progress bar",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A progress bar shows how much of an operation has finished. An uploader can report 12 of 20 MB sent. If it has to process the file afterward, 100% sent does not mean the file is ready.",
    whenToUse: ["Use a determinate bar when you know the total. For a wait with no reliable estimate, name the operation and leave the progress element’s value unset."],
    whenNotToUse: ["Skip a percentage based on elapsed time alone. It can approach 100% before a slow server has begun processing."],
    anatomy: [
      { id: "label", label: "Label", role: "Name the operation and file outside the bar." },
      {
        id: "range",
        label: "Range",
        role: "Use the same unit for the value and maximum. Put the human-readable amount beside the bar.",
      },
      {
        id: "completion",
        label: "Completion",
        role: "Mark the transition from sending to processing and then to ready, failed, or cancelled.",
      },
    ],
    confusedWith: [
      {
        slug: "skeleton-loader",
        difference: "A skeleton previews the shape of a result. A bar reports progress on the operation.",
      },
      {
        slug: "stepper",
        difference: "Each step in a form names a stage. The stages need not take equal time.",
      },
    ],
    manualCheck: "Hold the final response after all bytes arrive. Check the message, then return a failure. Verify that the interface offers recovery and never announces success.",
    vlintRules: [],
    cssPrimitives: ["accent-color"],
    agentPrompts: {
      vague: "Animate a loading bar.",
      precise: "Show the number of bytes sent out of the total for the upload. After the final byte, replace the percentage with Processing. Offer the file link only after the server confirms it is ready.",
    },
    faq: [
      {
        q: "How often should a screen reader announce progress?",
        a: "Use a separate status message for useful milestones such as the move to processing and the final result. Test while reading nearby text. An announcement for every chunk can overwhelm the reader.",
      },
    ],
    primaryKeyword: "progress bar",
    specimenKind: "progress-bar",
    sources: [references["mdn-html-progress-element"], references["wcag-4-1-3"], references["wcag-2-2-2"]],
  },
  {
    slug: "pagination",
    term: "Pagination",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "Pagination splits a collection into addressable pages. A support engineer can send a link to page three of a filtered issue list and return to it after opening a ticket.",
    whenToUse: ["Use pages when people compare results, return to a location, or need a stable link to their current view. Keep search and sort settings in that link."],
    whenNotToUse: ["For a short list, show it all. If records arrive constantly, choose a stable ordering and consider a cursor when page numbers would drift."],
    anatomy: [
      { id: "position", label: "Position", role: "Mark the current page with aria-current=\"page\"." },
      {
        id: "navigation",
        label: "Navigation",
        role: "Give previous and next links useful names and omit unavailable destinations.",
      },
      {
        id: "query",
        label: "Query",
        role: "Carry the filters, sort order, and page position through navigation.",
      },
    ],
    confusedWith: [
      {
        slug: "stepper",
        difference: "A stepper leads through a process. Visiting page three of a list need not involve pages one and two.",
      },
    ],
    manualCheck: "Bookmark a filtered page, open an issue, and use Back. Check the selected filters and position. Repeat after deleting the last result on the last page.",
    vlintRules: [
      {
        finding: "small-target",
        defectLabel: "Adjacent page numbers are hard to tap",
        status: "enforced",
        expectedSignal: "Inspect the space between numbered links on a touch screen. Check keyboard order separately.",
      },
    ],
    agentPrompts: {
      vague: "Break the list up.",
      precise: "Give the issue list Previous, Next, and numbered links. Preserve owner and sort order in the URL. When either filter changes, return to the first page and update the results heading.",
    },
    faq: [
      {
        q: "Does a page link freeze the results?",
        a: "No. Inserts and deletions can change membership. For an audit that must preserve the exact set, link to a saved snapshot or export the records.",
      },
    ],
    primaryKeyword: "pagination ui",
    specimenKind: "pagination",
    sources: [references["gov-uk-pagination"], references["wcag-1-4-10"]],
  },
  {
    slug: "avatar",
    term: "Avatar",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "An avatar is a compact visual identifier for a person or group. Beside a comment it can help a reader follow the speakers. The name carries the distinction when two people use the same picture.",
    whenToUse: ["Use an image to make a repeated identity easier to spot in a list. Provide a stable fallback for a missing picture."],
    whenNotToUse: ["Keep the full name or another distinguishing label when someone is granting access. Initials and photos can coincide."],
    anatomy: [
      {
        id: "image",
        label: "Image",
        role: "Preserve the image proportions when cropping into a square.",
      },
      {
        id: "fallback",
        label: "Fallback",
        role: "Leave space for initials or a neutral symbol if the image fails.",
      },
      {
        id: "name",
        label: "Name",
        role: "When the same link contains the person’s name, an empty alt can prevent repetition.",
      },
    ],
    confusedWith: [
      {
        slug: "badge",
        difference: "The avatar identifies the person. A presence badge can add a separate fact, such as Away.",
      },
    ],
    manualCheck: "Block the image request and compare two reviewers with identical initials. Read the link names with a screen reader, then load a wide photograph and inspect the crop.",
    vlintRules: [
      {
        finding: "image",
        defectLabel: "A portrait fails to load or stretches",
        status: "enforced",
        expectedSignal: "A 24px avatar can look distorted without a finding. The stretch check skips SVG URLs and needs both content dimensions to exceed 24px. Under object-fit: fill, the threshold is a change of more than 8% in aspect ratio. Check the crop separately when using cover.",
      },
    ],
    cssPrimitives: ["object-fit: cover", "object-position"],
    agentPrompts: {
      vague: "Add profile pictures.",
      precise: "Leave a square beside each reviewer’s name. Crop wide photos without stretching faces. Fall back to initials on failure. Name a picture-only profile link with the reviewer’s full name.",
    },
    faq: [
      {
        q: "What should a profile menu button say?",
        a: "Name the action and include the person if several profiles are available. A button named “Open Mira’s profile menu” can contain a decorative image.",
      },
    ],
    primaryKeyword: "avatar ui",
    specimenKind: "avatar",
    sources: [
      references["w3c-choosing-alternative-text"],
      references["primer-avatar"],
      references["mdn-object-fit"],
    ],
  },
  {
    slug: "file-dropzone",
    term: "File drop zone",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A file drop zone accepts files dragged from another window. A file input gives the same form a route through a keyboard or a phone’s file picker.",
    whenToUse: ["Offer a large landing area for people importing several documents. Send dropped and selected files through the same validation and preview."],
    whenNotToUse: ["Use a labeled file input on its own when there is little space. Keep a visible way to select files wherever you support dropping."],
    anatomy: [
      {
        id: "picker",
        label: "Picker",
        role: "Associate a visible label with the file input and list the accepted formats and size limit.",
      },
      {
        id: "drop-area",
        label: "Drop area",
        role: "Cancel the default dragover behavior for accepted file drags so the area can receive a drop.",
      },
      {
        id: "queue",
        label: "Queue",
        role: "List each file with its status, any error, and a way to remove it.",
      },
    ],
    confusedWith: [
      {
        slug: "progress-bar",
        difference: "A drop zone collects files. A progress bar can report a later upload, which may fail independently.",
      },
    ],
    manualCheck: "Use the keyboard to add two files, then drag the same files. Include one that exceeds the limit. Compare the error, focus position, and number of accepted files.",
    vlintRules: [
      {
        finding: "no-name",
        defectLabel: "The picker is present without a label",
        status: "enforced",
        expectedSignal: "Check the file input or the button that opens it. A name alone cannot verify the file chooser flow.",
      },
    ],
    agentPrompts: {
      vague: "Let people drag files in.",
      precise: "Accept PDF attachments by dropping or browsing. Show each filename and size before upload. Keep valid files when one is too large. Let someone remove an item and choose it again.",
    },
    faq: [
      {
        q: "Does the accept attribute enforce the file type?",
        a: "It guides the browser’s picker. Validate files received through both routes and enforce the same rules on the server.",
      },
    ],
    primaryKeyword: "file dropzone",
    specimenKind: "dropzone",
    sources: [references["mdn-file-drag-and-drop"], references["mdn-file-inputs"], references["wcag-2-5-7"]],
  },
  {
    slug: "card",
    term: "Card",
    aka: [],
    discipline: "design",
    pillar: "components",
    summary: "A card groups related information and actions around one item. A project card can show a name, a recent build, and a link to its repository.",
    whenToUse: ["Use a card when a reader can decide what to open from a short summary. Give the most common destination a descriptive link."],
    whenNotToUse: ["Use a table if the reader needs to compare build times across dozens of projects. A border around each value breaks the column."],
    anatomy: [
      {
        id: "heading",
        label: "Heading",
        role: "Identify the item even when the card moves within a grid.",
      },
      {
        id: "primary-link",
        label: "Primary link",
        role: "Make the destination explicit in the link text.",
      },
      {
        id: "other-controls",
        label: "Other controls",
        role: "Keep independent actions such as Pin outside the primary link so they have distinct keyboard stops.",
      },
    ],
    confusedWith: [
      {
        slug: "data-table",
        difference: "A table invites comparison across rows. A card keeps facts about one item together.",
      },
      {
        slug: "bento-grid",
        difference: "A bento grid arranges blocks of different sizes. One of those blocks might be a card.",
      },
    ],
    manualCheck: "Tab through three cards. Use Pin on the middle one and select some text with the pointer. Neither operation should follow the project link.",
    vlintRules: [
      {
        finding: "covered",
        defectLabel: "A stretched link intercepts another control",
        status: "enforced",
        expectedSignal: "Check the center of the secondary button and the hit area around it. A link covering the entire card can catch the click.",
      },
    ],
    agentPrompts: {
      vague: "Make the cards clickable.",
      precise: "Link each project heading to its repository. Put Pin beside the heading as a separate button. Let people select the build number without opening a new page.",
    },
    faq: [
      {
        q: "Can I wrap the whole card in one link?",
        a: "For a card with a single destination and no interactive descendants, one link can work. Check how long its accessible name becomes. A heading link is often easier to scan.",
      },
    ],
    primaryKeyword: "card ui",
    specimenKind: "card",
    sources: [references["jetpack-compose-card"], references["apg-button"], references["wcag-1-4-10"]],
  },
];
